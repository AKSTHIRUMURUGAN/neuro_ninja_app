import React, { useState, useCallback } from 'react';
import {
  Alert,
  Modal,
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
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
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
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [alarms, setAlarms] = useState<MissionAlarm[]>([]);
  const [exactOk, setExactOk] = useState(true);
  const [nextEnabledCountdown, setNextEnabledCountdown] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [subTab, setSubTab] = useState<'alarm' | 'sleep' | 'morning'>('alarm');
  const [morningFeeling, setMorningFeeling] = useState<'Energized' | 'Calm' | 'Tired' | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [cardMenuAlarm, setCardMenuAlarm] = useState<MissionAlarm | null>(null);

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

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as any))}
        >
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View>
          <Text style={styles.badge}>SMART MISSION ALARMS</Text>
          <Text style={styles.title}>Mission Alarms</Text>
        </View>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => setHeaderMenuOpen(true)}
        >
          <Ionicons name="ellipsis-vertical" size={20} color="#CBD5E1" />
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

        {/* Clean Alarmy Countdown */}
        {subTab === 'alarm' && nextEnabledCountdown && (
          <TouchableOpacity onPress={() => setWizardOpen(true)}>
            <Text style={styles.countdownHeadline}>{nextEnabledCountdown} ›</Text>
          </TouchableOpacity>
        )}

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

        {subTab === 'alarm' && alarms.map((alarm) => {
          const [hStr, mStr] = alarm.time.split(':');
          const h24 = parseInt(hStr || '7', 10) || 0;
          const ampm = h24 >= 12 ? 'pm' : 'am';
          const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
          const time12 = `${h12}:${mStr || '00'}`;
          return (
            <TouchableOpacity
              key={alarm.id}
              style={styles.alarmCard}
              onPress={() => router.push(`/alarms/create?id=${alarm.id}` as any)}
              activeOpacity={0.85}
            >
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.dayDotsRow}>
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((dLbl, dIdx) => {
                    const activeDay = alarm.days.includes(dIdx);
                    return (
                      <Text
                        key={`${alarm.id}_d_${dIdx}`}
                        style={[styles.dayDotTxt, activeDay && styles.dayDotTxtActive]}
                      >
                        {dLbl}
                      </Text>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <Text style={styles.alarmTime}>{time12}</Text>
                  <Text style={styles.alarmAmPm}>{ampm}</Text>
                  <View style={styles.missionTag}>
                    <Ionicons name="flash" size={11} color="#00E699" />
                    <Text style={styles.missionTagText}>{alarm.mission.toUpperCase()}</Text>
                  </View>
                </View>

                <Text style={styles.alarmLabel}>{alarm.label}</Text>
              </View>

              <View style={styles.alarmActions}>
                <Switch
                  value={alarm.isEnabled}
                  onValueChange={() => void handleToggle(alarm.id)}
                  thumbColor={alarm.isEnabled  ? theme.primary : theme.textMuted}
                  trackColor={{ false: '#334155', true: '#38BDF8' }}
                />
                <TouchableOpacity
                  style={styles.cardOverflowBtn}
                  onPress={() => setCardMenuAlarm(alarm)}
                >
                  <Ionicons name="ellipsis-vertical" size={18} color="#94A3B8" />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Alarmy Crimson + FAB */}
      {subTab === 'alarm' && (
        <TouchableOpacity
          style={styles.alarmFab}
          onPress={() => router.push('/alarms/create' as any)}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={28} color="#FFF" />
        </TouchableOpacity>
      )}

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

      {/* Header Overflow Menu Sheet (Guided Setup, Quick Nap, Test Ring) */}
      <Modal
        visible={headerMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHeaderMenuOpen(false)}
      >
        <TouchableOpacity
          style={styles.menuBackdrop}
          activeOpacity={1}
          onPress={() => setHeaderMenuOpen(false)}
        >
          <View style={styles.menuSheet}>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                setWizardOpen(true);
              }}
            >
              <Ionicons name="sparkles-outline" size={18} color="#F43F5E" />
              <Text style={styles.menuTxt}>Guided Alarm Setup</Text>
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[15, 30, 60].map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.menuRow, { flex: 1, justifyContent: 'center' }]}
                  onPress={() => {
                    setHeaderMenuOpen(false);
                    void handleQuickNap(m);
                  }}
                >
                  <Text style={[styles.menuTxt, { color: '#38BDF8' }]}>+{m === 60 ? '1h' : `${m}m`} Nap</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                router.push('/alarms/ring' as any);
              }}
            >
              <Ionicons name="alarm-outline" size={18} color="#EF4444" />
              <Text style={styles.menuTxt}>Test Ring Screen</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Per-Card Overflow Menu Sheet */}
      <Modal
        visible={Boolean(cardMenuAlarm)}
        transparent
        animationType="fade"
        onRequestClose={() => setCardMenuAlarm(null)}
      >
        <TouchableOpacity
          style={styles.menuBackdrop}
          activeOpacity={1}
          onPress={() => setCardMenuAlarm(null)}
        >
          <View style={styles.menuSheet}>
            {cardMenuAlarm && (
              <>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const target = cardMenuAlarm;
                    setCardMenuAlarm(null);
                    void handleSkipOnce(target);
                  }}
                >
                  <Ionicons name="play-skip-forward-outline" size={18} color="#38BDF8" />
                  <Text style={styles.menuTxt}>Skip Once</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const target = cardMenuAlarm;
                    setCardMenuAlarm(null);
                    void handleDuplicate(target.id);
                  }}
                >
                  <Ionicons name="copy-outline" size={18} color="#A78BFA" />
                  <Text style={styles.menuTxt}>Duplicate</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const target = cardMenuAlarm;
                    setCardMenuAlarm(null);
                    router.push(
                      `/alarms/ring?alarmId=${encodeURIComponent(target.id)}&mission=${target.mission}&label=${encodeURIComponent(target.label)}&soundId=${target.soundId}` as any
                    );
                  }}
                >
                  <Ionicons name="play-outline" size={18} color="#00E699" />
                  <Text style={styles.menuTxt}>Preview Ring</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    const id = cardMenuAlarm.id;
                    setCardMenuAlarm(null);
                    void handleDelete(id);
                  }}
                >
                  <Ionicons name="trash-outline" size={18} color="#EF4444" />
                  <Text style={[styles.menuTxt, { color: '#EF4444' }]}>Delete</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: theme.cardBorder,
    },
    backBtn: { padding: 6 },
    addBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badge: { fontSize: 10.5, fontWeight: '700', color: theme.primary },
    title: { fontSize: 22, fontWeight: '800', color: theme.textPrimary },
    scroll: { padding: 18, gap: 14, paddingBottom: 40 },
    permWarning: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: 'rgba(245, 158, 11, 0.12)',
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.warning,
    },
    permTitle: { color: theme.warning, fontWeight: '800', fontSize: 13 },
    permSub: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
    quickRow: { flexDirection: 'row', gap: 10 },
    subTabCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      padding: 20,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
      alignItems: 'center',
      gap: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
    subTabHero: {
      color: theme.textPrimary,
      fontSize: 20,
      fontWeight: '900',
      textAlign: 'center',
      lineHeight: 28,
    },
    subTabDesc: { color: theme.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
    whiteActionBtn: {
      width: '100%',
      backgroundColor: theme.textPrimary,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 4,
    },
    whiteActionTxt: { color: theme.bg, fontSize: 15, fontWeight: '900' },
    feelingPill: {
      flex: 1,
      backgroundColor: theme.bg,
      borderRadius: 999,
      paddingVertical: 10,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    feelingPillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    feelingTxt: { color: theme.textSecondary, fontSize: 12.5, fontWeight: '800' },
    alarmBottomBar: {
      flexDirection: 'row',
      borderTopWidth: 1,
      borderTopColor: theme.tabBorder,
      backgroundColor: theme.tabBarBg,
      paddingVertical: 10,
    },
    alarmTabItem: { flex: 1, alignItems: 'center', gap: 4 },
    alarmTabTxt: { color: theme.tabInactive, fontSize: 11, fontWeight: '700' },
    countdownHeadline: {
      color: theme.textPrimary,
      fontSize: 15,
      fontWeight: '800',
      marginBottom: 4,
    },
    dayDotsRow: { flexDirection: 'row', gap: 8 },
    dayDotTxt: { color: theme.textMuted, fontSize: 11, fontWeight: '800' },
    dayDotTxtActive: { color: theme.primary },
    alarmAmPm: { color: theme.textSecondary, fontSize: 15, fontWeight: '700' },
    cardOverflowBtn: { padding: 4, alignSelf: 'flex-end' },
    alarmFab: {
      position: 'absolute',
      right: 20,
      bottom: 74,
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: '#F43F5E',
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 6,
      shadowColor: '#F43F5E',
      shadowOpacity: 0.4,
      shadowRadius: 10,
    },
    menuBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(2, 6, 23, 0.8)',
      justifyContent: 'flex-end',
    },
    menuSheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 18,
      gap: 10,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.bg,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 13,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    menuTxt: { color: theme.textPrimary, fontSize: 14.5, fontWeight: '700' },
    quickBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 12,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    quickBtnText: { color: theme.textPrimary, fontWeight: '700', fontSize: 13 },
    alarmCard: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 24,
      padding: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
    alarmMeta: { flex: 1 },
    alarmTime: {
      fontSize: 32,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      color: theme.textPrimary,
      letterSpacing: 0.5,
    },
    alarmLabel: { fontSize: 14, fontWeight: '600', color: theme.textSecondary, marginTop: 2 },
    tagsRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
    missionTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.primarySoft,
      paddingVertical: 3,
      paddingHorizontal: 8,
      borderRadius: 6,
    },
    missionTagText: { fontSize: 10, fontWeight: '700', color: theme.primary },
    wakeTag: {
      backgroundColor: theme.surfaceElevated,
      paddingVertical: 3,
      paddingHorizontal: 8,
      borderRadius: 6,
    },
    wakeTagText: { fontSize: 10, fontWeight: '700', color: theme.textSecondary },
    alarmDays: { fontSize: 12, color: theme.textMuted, marginTop: 8 },
    alarmActions: { alignItems: 'flex-end', gap: 12 },
    iconSmall: { padding: 6, borderRadius: 8, backgroundColor: theme.surfaceElevated },
  });
