import React, { useState, useEffect, useRef } from 'react';
import { BackHandler, Image, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaAlert } from '../../context/ninja-alert-context';

import {
  clearActiveMissionProgress,
  getAlarmById,
  getAlarmStatsAndCalendar,
  recordAlarmOccurrence,
  scheduleWakeUpCheckNotification,
  snoozeAlarm,
  startRingingAlarmAudio,
  stopRingingAlarmAudio,
  type MissionAlarm,
  type MissionType,
} from '../../services/alarms/alarm-engine';
import { MathMission } from '../../components/alarms/math-mission';
import { MemoryMission } from '../../components/alarms/memory-mission';
import { TypingMission } from '../../components/alarms/typing-mission';
import { ShakeMission } from '../../components/alarms/shake-mission';
import { MovementMission } from '../../components/alarms/movement-mission';
import { QRMission } from '../../components/alarms/qr-mission';
import { PhotoMission } from '../../components/alarms/photo-mission';
import { EmergencyDismiss } from '../../components/alarms/emergency-dismiss';
import { PostAlarmMorningCard } from '../../components/alarms/PostAlarmMorningCard';
import { getAlarmWallpaper } from '../../components/alarms/alarm-wallpapers';
import { getHabits, toggleHabitToday } from '../../services/habits/habit-service';
import { getTodayKey } from '../../services/storage';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export default function AlarmRingScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showAlert } = useNinjaAlert();
  const params = useLocalSearchParams<{
    alarmId?: string;
    mission?: string;
    label?: string;
    soundId?: string;
  }>();

  const [alarm, setAlarm] = useState<MissionAlarm | null>(null);
  const [activeMission, setActiveMission] = useState<MissionType>(
    (params.mission as MissionType) || 'math'
  );
  const [snoozesUsed, setSnoozesUsed] = useState(0);
  const [idleEscalated, setIdleEscalated] = useState(false);
  const [morningCard, setMorningCard] = useState<{
    visible: boolean;
    streakDays: number;
    fallbackUsed: boolean;
  }>({ visible: false, streakDays: 1, fallbackUsed: false });
  const isDismissedRef = useRef(false);
  const vibrateEnabledRef = useRef(true);
  const vibIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopAlarmVibrationAndAudio = () => {
    isDismissedRef.current = true;
    setIdleEscalated(false);
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (vibIntervalRef.current) {
      clearInterval(vibIntervalRef.current);
      vibIntervalRef.current = null;
    }
    stopRingingAlarmAudio();
  };

  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  useEffect(() => {
    let mounted = true;
    isDismissedRef.current = false;
    const soundToPlay = params.soundId || 'zen_bell';
    startRingingAlarmAudio(soundToPlay, 90, 30);

    if (params.alarmId) {
      void getAlarmById(params.alarmId).then((loaded) => {
        if (!mounted || !loaded || isDismissedRef.current) return;
        setAlarm(loaded);
        vibrateEnabledRef.current = loaded.vibrate !== false;
        if (!params.mission) setActiveMission(loaded.mission);
        if (!params.soundId) {
          startRingingAlarmAudio(
            loaded.soundId,
            loaded.volumePercent ?? 90,
            loaded.gentleWakeSeconds ?? 30
          );
        }
      });
    }

    vibIntervalRef.current = setInterval(() => {
      if (!isDismissedRef.current && vibrateEnabledRef.current) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    }, 1500);

    idleTimerRef.current = setTimeout(() => {
      if (mounted && !isDismissedRef.current) {
        setIdleEscalated(true);
      }
    }, 30000);

    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      return !isDismissedRef.current;
    });

    return () => {
      mounted = false;
      backSub.remove();
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      if (vibIntervalRef.current) {
        clearInterval(vibIntervalRef.current);
        vibIntervalRef.current = null;
      }
      stopRingingAlarmAudio();
    };
  }, [params.alarmId, params.mission, params.soundId]);

  const finishDismiss = async (fallbackUsed: boolean) => {
    stopAlarmVibrationAndAudio();
    await clearActiveMissionProgress();

    const alarmId = alarm?.id ?? params.alarmId ?? 'alarm_sim';
    const alarmLabel = alarm?.label ?? params.label ?? 'Ninja Morning Wakeup';

    await recordAlarmOccurrence({
      alarmId,
      missionStatus: fallbackUsed ? 'emergency' : 'completed',
      fallbackUsed,
    });

    if (alarm?.wakeCheckEnabled) {
      await scheduleWakeUpCheckNotification(alarmLabel, alarm.wakeCheckDelayMinutes || 3);
    }

    if (alarm?.linkedHabitId) {
      const habits = await getHabits();
      const target = habits.find((h) => h.id === alarm.linkedHabitId);
      const todayKey = getTodayKey();
      if (target && !target.completedDays.includes(todayKey)) {
        await toggleHabitToday(target.id);
      }
    }

    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const stats = await getAlarmStatsAndCalendar().catch(() => ({ currentStreak: 1 }));
    setMorningCard({
      visible: true,
      streakDays: Math.max(1, stats.currentStreak),
      fallbackUsed,
    });
  };

  const handleSnooze = async () => {
    const limit = alarm?.snoozeLimit ?? 3;
    if (snoozesUsed >= limit) {
      showAlert({
        title: 'Snooze Limit Reached',
        message: 'Complete the wake-up mission or use emergency dismiss.',
        type: 'warning',
        icon: 'alarm-snooze',
      });
      return;
    }
    stopAlarmVibrationAndAudio();
    const id = alarm?.id ?? params.alarmId;
    if (id) {
      await snoozeAlarm(id);
      await recordAlarmOccurrence({ alarmId: id, missionStatus: 'snoozed', fallbackUsed: false });
    }
    setSnoozesUsed((s) => s + 1);
    showAlert({
      title: 'Snoozed',
      message: `Alarm will ring again in ${alarm?.snoozeIntervalMinutes ?? 5} minutes.`,
      type: 'info',
      icon: 'alarm-snooze',
      buttons: [{ text: 'OK', onPress: () => router.back() }],
    });
  };

  const displayLabel = alarm?.label ?? params.label ?? 'Ninja Wakeup Mission';
  const maxSnoozes = alarm?.snoozeLimit ?? 3;
  const activeWallpaper = getAlarmWallpaper(alarm?.wallpaperId);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: activeWallpaper.bgColor }]}>
      {activeWallpaper.image && (
        <Image
          source={activeWallpaper.image}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.42 }}
          resizeMode="cover"
        />
      )}
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.alarmIconBox}>
            <Ionicons name="alarm" size={34} color="#EF4444" />
          </View>
          <Text style={styles.alarmTime}>{alarm?.time ?? nowStr}</Text>
          <Text style={styles.alarmTitle}>{displayLabel}</Text>
          <Text style={styles.alarmSub}>Complete {activeMission.toUpperCase()} mission to dismiss.</Text>
          {idleEscalated && (
            <View style={styles.escalationBanner}>
              <Ionicons name="flame" size={14} color="#FCA5A5" />
              <Text style={styles.escalationText}>
                Max Volume Active — Finish Mission to Silence
              </Text>
            </View>
          )}
        </View>

        <View style={styles.missionArea}>
          {activeMission === 'math' && (
            <MathMission
              alarmId={alarm?.id ?? params.alarmId}
              difficulty={alarm?.difficulty ?? 'medium'}
              questionCount={alarm?.missionConfig.questionCount ?? 3}
              onCompleted={() => void finishDismiss(false)}
            />
          )}
          {activeMission === 'memory' && (
            <MemoryMission
              alarmId={alarm?.id ?? params.alarmId}
              sequenceLength={alarm?.missionConfig.memoryLength ?? 4}
              mode={alarm?.missionConfig.memoryMode ?? 'sequence'}
              onCompleted={() => void finishDismiss(false)}
            />
          )}
          {activeMission === 'typing' && (
            <TypingMission
              phrase={alarm?.missionConfig.typingPhrase}
              onCompleted={() => void finishDismiss(false)}
            />
          )}
          {activeMission === 'shake' && (
            <ShakeMission
              targetShakes={alarm?.missionConfig.targetShakes ?? 20}
              sensitivity={alarm?.missionConfig.shakeSensitivity ?? 'medium'}
              onCompleted={() => void finishDismiss(false)}
            />
          )}
          {activeMission === 'movement' && (
            <MovementMission
              targetSteps={alarm?.missionConfig.targetSteps ?? 15}
              onCompleted={() => void finishDismiss(false)}
            />
          )}
          {activeMission === 'qr' && (
            <QRMission
              mode="verify"
              expectedHash={alarm?.missionConfig.qrHash}
              expectedLabel={alarm?.missionConfig.qrLabel}
              onCompleted={() => void finishDismiss(false)}
              onFallbackRequested={() => setActiveMission('math')}
            />
          )}
          {activeMission === 'photo' && (
            <PhotoMission
              mode="verify"
              referenceUri={alarm?.missionConfig.photoSignature}
              locationLabel={alarm?.missionConfig.photoLocationLabel}
              onCompleted={() => void finishDismiss(false)}
              onFallbackRequested={() => setActiveMission('math')}
            />
          )}
        </View>

        <View style={styles.bottomControls}>
          {maxSnoozes > 0 && (
            <TouchableOpacity style={styles.snoozeBtn} onPress={() => void handleSnooze()}>
              <Ionicons name="bed-outline" size={18} color="#CBD5E1" />
              <Text style={styles.snoozeText}>
                Snooze ({alarm?.snoozeIntervalMinutes ?? 5}m · {maxSnoozes - snoozesUsed} left)
              </Text>
            </TouchableOpacity>
          )}
          <EmergencyDismiss onEmergencyDismiss={() => void finishDismiss(true)} />
        </View>
      </View>

      <PostAlarmMorningCard
        visible={morningCard.visible}
        alarmLabel={displayLabel}
        streakDays={morningCard.streakDays}
        fallbackUsed={morningCard.fallbackUsed}
        hasLinkedRoutine={Boolean(alarm?.linkedRoutineId)}
        onStartRoutine={() => {
          setMorningCard((m) => ({ ...m, visible: false }));
          if (alarm?.linkedRoutineId) {
            router.replace(`/lifeos/routines/player?routineId=${alarm.linkedRoutineId}` as any);
          }
        }}
        onEnterDojo={() => {
          setMorningCard((m) => ({ ...m, visible: false }));
          router.replace('/(tabs)' as any);
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  container: { flex: 1, paddingHorizontal: 18, justifyContent: 'space-between', paddingBottom: 12 },
  header: { alignItems: 'center', marginTop: 10 },
  alarmIconBox: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 2,
    borderColor: theme.danger,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  alarmTime: { fontSize: 36, fontWeight: '900', color: theme.textPrimary, letterSpacing: 0.5, fontVariant: ['tabular-nums'] },
  alarmTitle: { fontSize: 17, fontWeight: '800', color: theme.danger, marginTop: 2 },
  alarmSub: { fontSize: 12, color: theme.textSecondary, textAlign: 'center', marginTop: 2 },
  missionArea: { flex: 1, justifyContent: 'center' },
  bottomControls: { gap: 8 },
  snoozeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.cardBorder,
    paddingVertical: 12,
    borderRadius: 12,
  },
  snoozeText: { color: theme.textSecondary, fontSize: 13, fontWeight: '700' },
  escalationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.22)',
    borderWidth: 1,
    borderColor: theme.danger,
  },
  escalationText: { color: '#FCA5A5', fontSize: 11.5, fontWeight: '800' },
});
