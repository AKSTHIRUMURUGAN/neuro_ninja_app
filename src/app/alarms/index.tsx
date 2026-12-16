import React, { useState, useCallback } from 'react';
import {
  Alert,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { AlarmySetupWizard } from '../../components/alarms/AlarmySetupWizard';

import {
  addOrUpdateAlarm,
  canScheduleExactAlarms,
  computeNextAlarmDate,
  deleteAlarm,
  duplicateAlarm,
  getAlarms,
  openExactAlarmSettings,
  skipAlarmOnce,
  toggleAlarm,
  type MissionAlarm,
} from '../../services/alarms/alarm-engine';

function computeQuickNapTime(minutesFromNow: number): string {
  const target = new Date(Date.now() + minutesFromNow * 60_000);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export default function AlarmsScreen() {
  const router = useRouter();
  const [alarms, setAlarms] = useState<MissionAlarm[]>([]);
  const [exactOk, setExactOk] = useState(true);
  const [nextEnabledCountdown, setNextEnabledCountdown] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [subTab, setSubTab] = useState<'alarm' | 'sleep' | 'morning'>('alarm');
  const [morningFeeling, setMorningFeeling] = useState<'Energized' | 'Calm' | 'Tired' | null>(null);

  const computeCountdownText = (list: MissionAlarm[]) => {
    const enabled = list.filter((a) => a.isEnabled);
    if (enabled.length === 0) return null;
    let soonestMs = Infinity;
    for (const a of enabled) {
      const [h, m] = a.time.split(':').map(Number);
      const dt = computeNextAlarmDate(h || 0, m || 0, a.days);
      soonestMs = Math.min(soonestMs, dt.getTime());
    }
    if (!Number.isFinite(soonestMs)) return null;
    const diffMin = Math.max(1, Math.round((soonestMs - Date.now()) / 60000));
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    return `Next alarm in ${hrs > 0 ? `${hrs} hr ` : ''}${mins} min`;
  };

  const loadData = useCallback(() => {
    void getAlarms().then((list) => {
      setAlarms(list);
      setNextEnabledCountdown(computeCountdownText(list));
    });
    void canScheduleExactAlarms().then(setExactOk);
  }, []);

  useFocusEffect(loadData);

  const handleToggle = async (id: string) => {
    const updated = await toggleAlarm(id);
    setAlarms(updated);
  };

  const handleDelete = async (id: string) => {
    const updated = await deleteAlarm(id);
    setAlarms(updated);
  };

  const handleQuickNap = async (minutesFromNow: number) => {
    const time = computeQuickNapTime(minutesFromNow);
    await addOrUpdateAlarm({
      label: `Quick Nap (${minutesFromNow}m)`,
      time,
      days: [],
      isEnabled: true,
      mission: 'math',
      missionConfig: { difficulty: 'easy', questionCount: 2 },
      difficulty: 'easy',
      soundId: 'zen_bell',
      vibrate: true,
      snoozeLimit: 1,
      snoozeIntervalMinutes: 5,
      wakeCheckEnabled: false,
      wakeCheckDelayMinutes: 3,
    });
    loadData();
  };

  const handleSkipOnce = async (alarm: MissionAlarm) => {
    const nextDate = await skipAlarmOnce(alarm.id);
    Alert.alert(
      'Alarm Skipped Once',
      nextDate
        ? `Skipped today. Next ring: ${nextDate.toLocaleDateString()} at ${alarm.time}.`
        : 'One-time alarm disabled.'
    );
    loadData();
  };

  const handleDuplicate = async (id: string) => {
    await duplicateAlarm(id);
    loadData();
  };

  const formatDays = (days: number[]) => {
    const map = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    if (!days || days.length === 0) return 'Once';
    if (days.length === 7) return 'Every day';
    return days.map((d) => map[d]).join(' · ');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as any))}
        >
          <Ionicons name="arrow-back" size={24} color="#F8FAFC" />
        </TouchableOpacity>
        <View>
          <Text style={styles.badge}>SMART MISSION ALARMS</Text>
          <Text style={styles.title}>Mission Alarms</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => router.push('/alarms/create' as any)}
        >
          <Ionicons name="add" size={24} color="#070A11" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {!exactOk && (
          <TouchableOpacity style={styles.permWarning} onPress={openExactAlarmSettings}>
            <Ionicons name="warning-outline" size={20} color="#F59E0B" />
            <View style={{ flex: 1 }}>
              <Text style={styles.permTitle}>Exact Alarm Permission Disabled</Text>
              <Text style={styles.permSub}>
                Android may delay alarms in Doze mode. Tap to enable Exact Alarms.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#F59E0B" />
          </TouchableOpacity>
        )}

        {/* Next Alarm Countdown & Quick Nap Bar */}
        {nextEnabledCountdown && (
          <View style={{ backgroundColor: '#064E3B', borderRadius: 12, padding: 10, borderWidth: 1, borderColor: '#10B981', marginBottom: 10 }}>
            <Text style={{ color: '#ECFDF5', fontSize: 12.5, fontWeight: '800', textAlign: 'center' }}>
              ⏰ {nextEnabledCountdown}
            </Text>
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
          {[15, 30, 45, 60].map((mins) => (
            <TouchableOpacity
              key={mins}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: '#0F172A',
                borderWidth: 1,
                borderColor: '#1E293B',
                alignItems: 'center',
              }}
              onPress={() => void handleQuickNap(mins)}
            >
              <Text style={{ color: '#38BDF8', fontSize: 11.5, fontWeight: '800' }}>
                +{mins === 60 ? '1h' : `${mins}m`} Nap
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Quick Links Row */}
        <View style={styles.quickRow}>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => setWizardOpen(true)}
          >
            <Ionicons name="sparkles-outline" size={18} color="#F43F5E" />
            <Text style={styles.quickBtnText}>Guided Setup</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => router.push('/alarms/history' as any)}
          >
            <Ionicons name="stats-chart-outline" size={18} color="#10B981" />
            <Text style={styles.quickBtnText}>Report</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => router.push('/alarms/ring' as any)}
          >
            <Ionicons name="alarm-outline" size={18} color="#EF4444" />
            <Text style={styles.quickBtnText}>Test Ring</Text>
          </TouchableOpacity>
        </View>

        {subTab === 'sleep' && (
          <View style={styles.subTabCard}>
            <Text style={styles.subTabHero}>Discover your hidden{'\n'}sleep habits</Text>
            <Text style={styles.subTabDesc}>
              Track snoring, ambient soundspikes, and sleep consistency with NeuroNinja Sleep Shield.
            </Text>
            <TouchableOpacity
              style={styles.whiteActionBtn}
              onPress={() => router.push('/lifeos/sleep' as any)}
            >
              <Text style={styles.whiteActionTxt}>Track my sleep</Text>
            </TouchableOpacity>
          </View>
        )}

        {subTab === 'morning' && (
          <View style={styles.subTabCard}>
            <Text style={styles.subTabHero}>
              &ldquo;Your time is limited, so don&apos;t waste it living someone else&apos;s life.&rdquo;
            </Text>
            <Text style={styles.subTabDesc}>How are you feeling this morning?</Text>
            <View style={{ flexDirection: 'row', gap: 8, width: '100%' }}>
              {(['Energized', 'Calm', 'Tired'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.feelingPill, morningFeeling === f && styles.feelingPillActive]}
                  onPress={() => setMorningFeeling(f)}
                >
                  <Text style={[styles.feelingTxt, morningFeeling === f && { color: '#070A11' }]}>
                    {f}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {subTab === 'alarm' && alarms.map((alarm) => (
          <TouchableOpacity
            key={alarm.id}
            style={styles.alarmCard}
            onPress={() => router.push(`/alarms/create?id=${alarm.id}` as any)}
            activeOpacity={0.85}
          >
            <View style={styles.alarmMeta}>
              <Text style={styles.alarmTime}>{alarm.time}</Text>
              <Text style={styles.alarmLabel}>{alarm.label}</Text>
              <View style={styles.tagsRow}>
                <View style={styles.missionTag}>
                  <Ionicons name="flash" size={11} color="#00E699" />
                  <Text style={styles.missionTagText}>{alarm.mission.toUpperCase()}</Text>
                </View>
                {alarm.wakeCheckEnabled && (
                  <View style={styles.wakeTag}>
                    <Text style={styles.wakeTagText}>WAKE CHECK</Text>
                  </View>
                )}
              </View>
              <Text style={styles.alarmDays}>{formatDays(alarm.days)}</Text>
            </View>

            <View style={styles.alarmActions}>
              <Switch
                value={alarm.isEnabled}
                onValueChange={() => void handleToggle(alarm.id)}
                thumbColor={alarm.isEnabled ? '#00E699' : '#64748B'}
                trackColor={{ false: '#334155', true: '#0F291E' }}
              />
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  onPress={() => void handleSkipOnce(alarm)}
                  style={styles.iconSmall}
                >
                  <Ionicons name="play-skip-forward-outline" size={16} color="#F59E0B" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void handleDuplicate(alarm.id)}
                  style={styles.iconSmall}
                >
                  <Ionicons name="copy-outline" size={16} color="#38BDF8" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    router.push(
                      `/alarms/ring?alarmId=${encodeURIComponent(alarm.id)}&mission=${alarm.mission}&label=${encodeURIComponent(alarm.label)}&soundId=${alarm.soundId}` as any
                    )
                  }
                  style={styles.iconSmall}
                >
                  <Ionicons name="play-outline" size={17} color="#94A3B8" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconSmall}
                  onPress={() => void handleDelete(alarm.id)}
                >
                  <Ionicons name="trash-outline" size={17} color="#EF4444" />
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Alarmy-Style Bottom 4-Tab Bar */}
      <View style={styles.alarmBottomBar}>
        {[
          { id: 'alarm' as const, label: 'Alarm', icon: 'alarm' },
          { id: 'sleep' as const, label: 'Sleep', icon: 'moon' },
          { id: 'morning' as const, label: 'Morning', icon: 'sunny' },
          { id: 'report' as const, label: 'Report', icon: 'document-text-outline' },
        ].map((t) => {
          const active = subTab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={styles.alarmTabItem}
              onPress={() => {
                if (t.id === 'report') router.push('/alarms/history' as any);
                else setSubTab(t.id);
              }}
            >
              <Ionicons
                name={t.icon as any}
                size={20}
                color={active ? '#F8FAFC' : '#64748B'}
              />
              <Text style={[styles.alarmTabTxt, active && { color: '#F8FAFC' }]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <AlarmySetupWizard
        visible={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onSaveAlarm={async (alarmInput) => {
          const created = await addOrUpdateAlarm({
            ...alarmInput,
            id: `alarm_${Date.now()}`,
          });
          setAlarms(created);
          setNextEnabledCountdown(computeCountdownText(created));
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#070A11' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  backBtn: { padding: 6 },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: { fontSize: 10.5, fontWeight: '700', color: '#10B981' },
  title: { fontSize: 22, fontWeight: '800', color: '#F8FAFC' },
  scroll: { padding: 18, gap: 14, paddingBottom: 40 },
  permWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  permTitle: { color: '#FBBF24', fontWeight: '800', fontSize: 13 },
  permSub: { color: '#FDE68A', fontSize: 11, marginTop: 2 },
  quickRow: { flexDirection: 'row', gap: 10 },
  subTabCard: {
    backgroundColor: '#0F1829',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1E293B',
    alignItems: 'center',
    gap: 12,
  },
  subTabHero: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 28,
  },
  subTabDesc: { color: '#94A3B8', fontSize: 13, textAlign: 'center', lineHeight: 19 },
  whiteActionBtn: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  whiteActionTxt: { color: '#070A11', fontSize: 15, fontWeight: '900' },
  feelingPill: {
    flex: 1,
    backgroundColor: '#070A11',
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  feelingPillActive: { backgroundColor: '#00E699', borderColor: '#00E699' },
  feelingTxt: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '800' },
  alarmBottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    backgroundColor: '#0B1220',
    paddingVertical: 10,
  },
  alarmTabItem: { flex: 1, alignItems: 'center', gap: 4 },
  alarmTabTxt: { color: '#64748B', fontSize: 11, fontWeight: '700' },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0E1523',
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  quickBtnText: { color: '#F8FAFC', fontWeight: '700', fontSize: 13 },
  alarmCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0E1523',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  alarmMeta: { flex: 1 },
  alarmTime: {
    fontSize: 32,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  alarmLabel: { fontSize: 14, fontWeight: '600', color: '#E2E8F0', marginTop: 2 },
  tagsRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  missionTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  missionTagText: { fontSize: 10, fontWeight: '700', color: '#10B981' },
  wakeTag: {
    backgroundColor: '#162033',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  wakeTagText: { fontSize: 10, fontWeight: '700', color: '#94A3B8' },
  alarmDays: { fontSize: 12, color: '#64748B', marginTop: 8 },
  alarmActions: { alignItems: 'flex-end', gap: 12 },
  iconSmall: { padding: 6, borderRadius: 8, backgroundColor: '#162033' },
});
