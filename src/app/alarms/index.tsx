import React, { useState, useCallback, useEffect, useMemo } from 'react';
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
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { NinjaMascotStage } from '../../components/voice/NinjaMascotStage';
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

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function computeQuickNapTime(minutesFromNow: number): string {
  const target = new Date(Date.now() + minutesFromNow * 60_000);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatTime12(time24: string): { main: string; ampm: string } {
  const [hStr, mStr] = time24.split(':');
  const h24 = parseInt(hStr || '7', 10) || 0;
  const ampm = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { main: `${h12}:${(mStr || '00').padStart(2, '0')}`, ampm };
}

function formatRepeatLabel(days: number[]): string {
  if (!days || days.length === 0) return 'Once';
  if (days.length === 7) return 'Every day';
  const sorted = [...days].sort((a, b) => a - b).join(',');
  if (sorted === '1,2,3,4,5') return 'Weekdays';
  if (sorted === '0,6') return 'Weekends';
  return days.map((d) => DAY_NAMES[d] ?? '').filter(Boolean).join(', ');
}

export default function AlarmsScreen() {
  const router = useRouter();
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [alarms, setAlarms] = useState<MissionAlarm[]>([]);
  const [exactOk, setExactOk] = useState(true);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [subTab, setSubTab] = useState<'alarm' | 'sleep' | 'morning'>('alarm');
  const [morningFeeling, setMorningFeeling] = useState<'Energized' | 'Calm' | 'Tired' | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [cardMenuAlarm, setCardMenuAlarm] = useState<MissionAlarm | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadData = useCallback(() => {
    void getAlarms().then((list) => {
      setAlarms(list);
      setNowMs(Date.now());
    });
    void canScheduleExactAlarms().then(setExactOk);
  }, []);

  useFocusEffect(loadData);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 60000);
    return () => clearInterval(id);
  }, []);

  const nextAlarmInfo = useMemo(() => {
    const enabled = alarms.filter((a) => a.isEnabled);
    if (enabled.length === 0) return null;
    let soonestMs = Infinity;
    let soonest: MissionAlarm | null = null;
    for (const a of enabled) {
      const [h, m] = a.time.split(':').map(Number);
      const dt = computeNextAlarmDate(h || 0, m || 0, a.days);
      if (dt.getTime() < soonestMs) {
        soonestMs = dt.getTime();
        soonest = a;
      }
    }
    if (!soonest || !Number.isFinite(soonestMs)) return null;
    const diffMin = Math.max(1, Math.round((soonestMs - nowMs) / 60000));
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    const countdown = `in ${hrs > 0 ? `${hrs} hr ` : ''}${mins} min`;
    return { alarm: soonest, countdown, time12: formatTime12(soonest.time) };
  }, [alarms, nowMs]);

  const handleToggle = async (id: string) => {
    void Haptics.selectionAsync();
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
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.primary} />

      {/* Minimal Floating Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as any))}
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mission Alarms</Text>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => setHeaderMenuOpen(true)}
          accessibilityLabel="Alarm Tools"
        >
          <Ionicons name="menu" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {!exactOk && (
          <TouchableOpacity style={styles.permWarning} onPress={openExactAlarmSettings}>
            <Ionicons name="warning-outline" size={18} color={theme.warning} />
            <View style={{ flex: 1 }}>
              <Text style={styles.permTitle}>Exact Alarm Permission Off</Text>
              <Text style={styles.permSub}>Tap to prevent Android Doze delays.</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.warning} />
          </TouchableOpacity>
        )}

        {/* Calm Pomodoro-Style Focal Hero */}
        <TouchableOpacity
          style={styles.heroWrap}
          activeOpacity={0.85}
          onPress={() => setWizardOpen(true)}
        >
          {nextAlarmInfo ? (
            <>
              <View style={styles.heroPill}>
                <Ionicons name="flash" size={12} color={theme.primary} />
                <Text style={styles.heroPillText}>
                  NEXT · {nextAlarmInfo.alarm.mission.toUpperCase()}
                </Text>
              </View>
              <View style={styles.heroTimeRow}>
                <Text style={styles.heroTime}>{nextAlarmInfo.time12.main}</Text>
                <Text style={styles.heroAmPm}>{nextAlarmInfo.time12.ampm}</Text>
              </View>
              <Text style={styles.heroSub}>
                {nextAlarmInfo.countdown} · {nextAlarmInfo.alarm.label}
              </Text>
            </>
          ) : (
            <>
              <NinjaMascotStage buddy="uyir" pose="sleepy" size={68} transparent />
              <Text style={styles.heroEmptyTitle}>No alarms armed</Text>
              <Text style={styles.heroSub}>Tap here for Guided Setup or add one below</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Minimal Segmented Pill Switcher */}
        <View style={styles.segmentTrack}>
          {(
            [
              { id: 'alarm' as const, label: 'Alarm', icon: 'alarm-outline' },
              { id: 'sleep' as const, label: 'Sleep', icon: 'moon-outline' },
              { id: 'morning' as const, label: 'Morning', icon: 'sunny-outline' },
            ] as const
          ).map((t) => {
            const active = subTab === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSubTab(t.id);
                }}
              >
                <Ionicons
                  name={t.icon as any}
                  size={14}
                  color={active ? theme.primaryText : theme.textSecondary}
                />
                <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* SLEEP TAB */}
        {subTab === 'sleep' && (
          <CozyGlassCard style={styles.subTabCard}>
            <NinjaMascotStage buddy="amaidhi" pose="dreaming" size={70} transparent />
            <Text style={styles.subTabHero}>Discover your hidden sleep habits</Text>
            <Text style={styles.subTabDesc}>
              Track snoring, ambient sound spikes, and sleep consistency with Sleep Shield.
            </Text>
            <TouchableOpacity
              style={styles.primaryCta}
              onPress={() => router.push('/lifeos/sleep' as any)}
            >
              <Text style={styles.primaryCtaTxt}>Track my sleep</Text>
            </TouchableOpacity>
          </CozyGlassCard>
        )}

        {/* MORNING TAB */}
        {subTab === 'morning' && (
          <CozyGlassCard style={styles.subTabCard}>
            <Text style={styles.subTabHero}>
              &ldquo;Start calm, move first, own the morning.&rdquo;
            </Text>
            <Text style={styles.subTabDesc}>How are you feeling this morning?</Text>
            <View style={{ flexDirection: 'row', gap: 8, width: '100%' }}>
              {(['Energized', 'Calm', 'Tired'] as const).map((f) => {
                const active = morningFeeling === f;
                return (
                  <TouchableOpacity
                    key={f}
                    style={[styles.feelingPill, active && styles.feelingPillActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setMorningFeeling(f);
                    }}
                  >
                    <Text style={[styles.feelingTxt, active && { color: theme.primaryText }]}>
                      {f}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </CozyGlassCard>
        )}

        {/* ALARM TAB — Single De-Boxed Cozy Glass List */}
        {subTab === 'alarm' && alarms.length > 0 && (
          <CozyGlassCard style={styles.listContainer}>
            {alarms.map((alarm, idx) => {
              const t = formatTime12(alarm.time);
              const isLast = idx === alarms.length - 1;
              return (
                <View key={alarm.id}>
                  <TouchableOpacity
                    style={[styles.alarmRow, !alarm.isEnabled && styles.alarmRowDimmed]}
                    onPress={() => router.push(`/alarms/create?id=${alarm.id}` as any)}
                    activeOpacity={0.78}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.timeLine}>
                        <Text style={styles.alarmTime}>{t.main}</Text>
                        <Text style={styles.alarmAmPm}>{t.ampm}</Text>
                      </View>
                      <Text style={styles.alarmSub} numberOfLines={1}>
                        {formatRepeatLabel(alarm.days)} · {alarm.label}
                      </Text>
                      <View style={styles.missionInline}>
                        <Ionicons name="flash" size={11} color={theme.primary} />
                        <Text style={styles.missionInlineText}>
                          {alarm.mission.toUpperCase()}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.rowRight}>
                      <Switch
                        value={alarm.isEnabled}
                        onValueChange={() => void handleToggle(alarm.id)}
                        thumbColor={alarm.isEnabled ? theme.primaryText : theme.textMuted}
                        trackColor={{ false: theme.glassChipBg, true: theme.primary }}
                      />
                      <TouchableOpacity
                        style={styles.overflowBtn}
                        onPress={() => setCardMenuAlarm(alarm)}
                        hitSlop={8}
                      >
                        <Ionicons name="ellipsis-vertical" size={16} color={theme.textMuted} />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                  {!isLast && <View style={styles.hairline} />}
                </View>
              );
            })}
          </CozyGlassCard>
        )}

        {subTab === 'alarm' && alarms.length === 0 && (
          <View style={styles.emptyList}>
            <Text style={styles.emptyText}>No mission alarms yet — add your first wake-up alarm below.</Text>
          </View>
        )}
      </ScrollView>

      {/* Cozy Floating Bottom Dock (Report + New Alarm) */}
      <View style={styles.bottomDock}>
        <TouchableOpacity
          style={styles.reportPill}
          onPress={() => router.push('/alarms/history' as any)}
          activeOpacity={0.82}
        >
          <Ionicons name="document-text-outline" size={16} color={theme.textPrimary} />
          <Text style={styles.reportPillTxt}>Report</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.newAlarmPill}
          onPress={() => router.push('/alarms/create' as any)}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={20} color={theme.primaryText} />
          <Text style={styles.newAlarmTxt}>New Alarm</Text>
        </TouchableOpacity>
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
        }}
      />

      {/* Header Tools Sheet (Guided Setup, Quick Nap, Test Ring) */}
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
            <View style={styles.sheetHandle} />
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setHeaderMenuOpen(false);
                setWizardOpen(true);
              }}
            >
              <Ionicons name="sparkles-outline" size={18} color={theme.primary} />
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
                  <Text style={[styles.menuTxt, { color: theme.info }]}>
                    +{m === 60 ? '1h' : `${m}m`} Nap
                  </Text>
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
              <Ionicons name="alarm-outline" size={18} color={theme.warning} />
              <Text style={styles.menuTxt}>Test Ring Screen</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Per-Alarm Overflow Menu Sheet */}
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
            <View style={styles.sheetHandle} />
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
                  <Ionicons name="play-skip-forward-outline" size={18} color={theme.info} />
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
                  <Ionicons name="copy-outline" size={18} color={theme.secondary ?? theme.primary} />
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
                  <Ionicons name="play-outline" size={18} color={theme.primary} />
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
                  <Ionicons name="trash-outline" size={18} color={theme.danger} />
                  <Text style={[styles.menuTxt, { color: theme.danger }]}>Delete</Text>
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
    safeArea: {
      flex: 1,
      backgroundColor: theme.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 6,
    },
    circleBtn: {
      width: 40,
      height: 40,
      borderRadius: 999,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    scroll: {
      paddingHorizontal: 18,
      paddingBottom: 96,
      gap: 16,
    },
    permWarning: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: hexToRgba(theme.warning, 0.14),
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderWidth: 1,
      borderColor: hexToRgba(theme.warning, 0.38),
    },
    permTitle: {
      color: theme.warning,
      fontWeight: '800',
      fontSize: 12.5,
    },
    permSub: {
      color: theme.textSecondary,
      fontSize: 11,
      marginTop: 1,
    },
    heroWrap: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 18,
      gap: 4,
    },
    heroPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: theme.primarySoft,
      paddingHorizontal: 11,
      paddingVertical: 4,
      borderRadius: 999,
      marginBottom: 4,
    },
    heroPillText: {
      color: theme.primary,
      fontSize: 10.5,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    heroTimeRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 6,
    },
    heroTime: {
      fontSize: 52,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      color: theme.textPrimary,
      letterSpacing: 0.5,
    },
    heroAmPm: {
      fontSize: 18,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    heroEmptyTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: theme.textPrimary,
      marginTop: 4,
    },
    heroSub: {
      fontSize: 13,
      fontWeight: '600',
      color: theme.textSecondary,
      textAlign: 'center',
    },
    segmentTrack: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 9,
      borderRadius: 999,
    },
    segmentBtnActive: {
      backgroundColor: theme.primary,
    },
    segmentTxt: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '700',
    },
    segmentTxtActive: {
      color: theme.primaryText,
      fontWeight: '800',
    },
    listContainer: {
      paddingHorizontal: 16,
      paddingVertical: 4,
    },
    alarmRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      gap: 10,
    },
    alarmRowDimmed: {
      opacity: 0.48,
    },
    timeLine: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 5,
    },
    alarmTime: {
      fontSize: 30,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
      color: theme.textPrimary,
    },
    alarmAmPm: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    alarmSub: {
      fontSize: 12.5,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    missionInline: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 2,
    },
    missionInlineText: {
      fontSize: 10,
      fontWeight: '800',
      color: theme.primary,
      letterSpacing: 0.6,
    },
    rowRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    overflowBtn: {
      padding: 4,
    },
    hairline: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.cardBorder,
    },
    emptyList: {
      paddingVertical: 28,
      alignItems: 'center',
    },
    emptyText: {
      color: theme.textMuted,
      fontSize: 13,
      textAlign: 'center',
    },
    subTabCard: {
      padding: 22,
      alignItems: 'center',
      gap: 12,
    },
    subTabHero: {
      color: theme.textPrimary,
      fontSize: 19,
      fontWeight: '800',
      textAlign: 'center',
      lineHeight: 26,
    },
    subTabDesc: {
      color: theme.textSecondary,
      fontSize: 13,
      textAlign: 'center',
      lineHeight: 19,
    },
    primaryCta: {
      width: '100%',
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 4,
    },
    primaryCtaTxt: {
      color: theme.primaryText,
      fontSize: 15,
      fontWeight: '800',
    },
    feelingPill: {
      flex: 1,
      backgroundColor: theme.glassChipBg,
      borderRadius: 999,
      paddingVertical: 10,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    feelingPillActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    feelingTxt: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '800',
    },
    bottomDock: {
      position: 'absolute',
      left: 18,
      right: 18,
      bottom: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    reportPill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 50,
      paddingHorizontal: 18,
      borderRadius: 999,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    reportPillTxt: {
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '800',
    },
    newAlarmPill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 50,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    newAlarmTxt: {
      color: theme.primaryText,
      fontSize: 15,
      fontWeight: '800',
    },
    menuBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(2, 6, 23, 0.55)',
      justifyContent: 'flex-end',
    },
    menuSheet: {
      backgroundColor: theme.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      padding: 18,
      gap: 10,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
    },
    sheetHandle: {
      width: 40,
      height: 4,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      alignSelf: 'center',
      marginBottom: 4,
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.glassChipBg,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 13,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    menuTxt: {
      color: theme.textPrimary,
      fontSize: 14,
      fontWeight: '700',
    },
  });
