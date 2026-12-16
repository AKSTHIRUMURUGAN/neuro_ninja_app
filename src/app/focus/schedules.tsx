import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import type { AndroidBlockableApp } from 'expo-app-blocker';
import { WheelTimePicker } from '../../components/alarms/WheelTimePicker';
import {
  FOCUS_SCHEDULE_TEMPLATES,
  type FocusScheduleRule,
  deleteFocusSchedule,
  getFocusSchedules,
  getMinutesUntilScheduleStart,
  isScheduleActiveNow,
  scheduleFocusAlarmReminder,
  syncActiveFocusSchedules,
  upsertFocusSchedule,
} from '../../services/blocker/focus-schedule-service';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { loadNinjaSettings } from '../../services/storage';

const DAY_PILLS = [
  { label: 'M', day: 1 },
  { label: 'T', day: 2 },
  { label: 'W', day: 3 },
  { label: 'T', day: 4 },
  { label: 'F', day: 5 },
  { label: 'S', day: 6 },
  { label: 'S', day: 0 },
];

interface AlarmTemplate {
  id: string;
  quote: string;
  image?: any;
  bg?: string;
}

const ALARM_TEMPLATES: AlarmTemplate[] = [
  {
    id: 'track',
    quote: "Keep going,\nyou know\nyou're\ngonna\nmake it.",
    image: require('../../../assets/schedule-alarms/alarm_track.png'),
  },
  {
    id: 'bro_study',
    quote: 'Bro, lock in\n& study!!',
    bg: '#1E3A5F',
  },
  {
    id: 'ninja_sunset',
    quote: 'TIME TO PROVE\nTHEM WRONG',
    image: require('../../../assets/schedule-alarms/alarm_ninja_sunset.png'),
  },
  {
    id: 'dojo_sprint',
    quote: 'Stay locked in.\nZero excuses.',
    image: require('../../../assets/schedule-alarms/alarm_dojo_sprint.png'),
  },
  {
    id: 'desk_night',
    quote: "Study hard, so you don't have\nto worry about results.",
    image: require('../../../assets/schedule-alarms/alarm_desk_night.png'),
  },
  {
    id: 'always_win',
    quote: '"I Always Win"',
    bg: '#334155',
  },
];

function parseHHmm(hhmm: string): { h: number; m: number } {
  const [hStr, mStr] = hhmm.split(':');
  return {
    h: Math.max(0, Math.min(23, parseInt(hStr || '19', 10) || 0)),
    m: Math.max(0, Math.min(59, parseInt(mStr || '0', 10) || 0)),
  };
}

function fmt24(h: number, m: number): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function fmt12(hhmm: string): string {
  const { h, m } = parseHHmm(hhmm);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
}

function fmtDaysSummary(days: number[]): string {
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return 'Mon - Fri';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days.map((d) => names[d]).join(', ') || 'No days';
}

export default function FocusSchedulesScreen() {
  const router = useRouter();
  const [schedules, setSchedules] = useState<FocusScheduleRule[]>([]);
  const [defaultPackages, setDefaultPackages] = useState<string[]>([]);
  const [installedApps, setInstalledApps] = useState<AndroidBlockableApp[]>([]);
  const [summaryRule, setSummaryRule] = useState<FocusScheduleRule | null>(null);
  const [editing, setEditing] = useState<FocusScheduleRule | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [pickingSide, setPickingSide] = useState<'start' | 'end' | null>(null);

  // Sub-modals inside Editor
  const [alarmGalleryOpen, setAlarmGalleryOpen] = useState(false);
  const [alarmPreviewOpen, setAlarmPreviewOpen] = useState(false);
  const [breaksSheetOpen, setBreaksSheetOpen] = useState(false);
  const [appsModalOpen, setAppsModalOpen] = useState(false);
  const [appSearch, setAppSearch] = useState('');
  const [distractingOpen, setDistractingOpen] = useState(true);

  const playerRef = useRef<AudioPlayer | null>(null);
  const nextIdRef = useRef(1);

  useEffect(() => {
    void Promise.all([
      getFocusSchedules(),
      loadNinjaSettings(),
      Platform.OS === 'android' ? blockerEngine.getInstalledApps(false) : Promise.resolve([]),
    ]).then(([list, settings, apps]) => {
      setSchedules(list);
      setDefaultPackages(settings.androidBlockedPackages ?? []);
      setInstalledApps(apps);
    });
    return () => {
      try {
        playerRef.current?.pause();
        playerRef.current?.release();
      } catch {}
    };
  }, []);

  const enabledOrCustom = useMemo(
    () => schedules.filter((s) => s.isEnabled || !s.id.startsWith('tpl_')),
    [schedules]
  );

  const handleToggleRule = async (rule: FocusScheduleRule) => {
    void Haptics.selectionAsync();
    const updated = { ...rule, isEnabled: !rule.isEnabled };
    const next = await upsertFocusSchedule(updated);
    setSchedules(next);
    await syncActiveFocusSchedules(defaultPackages);
    if (updated.isEnabled && updated.alarmEnabled) {
      await scheduleFocusAlarmReminder(updated);
    }
  };

  const handleOpenNew = (tpl?: Omit<FocusScheduleRule, 'id' | 'packages'>) => {
    void Haptics.selectionAsync();
    const seq = nextIdRef.current++;
    setEditing({
      id: `sched_${seq}_${schedules.length + 1}`,
      name: tpl?.name || 'Study Schedule',
      tag: tpl?.tag || 'Study',
      days: tpl?.days || [1, 2, 3, 4, 5],
      startTime: tpl?.startTime || '19:00',
      endTime: tpl?.endTime || '21:00',
      packages: defaultPackages,
      strictMode: tpl?.strictMode ?? false,
      ultraFocus: tpl?.ultraFocus ?? false,
      isEnabled: true,
      alarmEnabled: tpl?.alarmEnabled ?? true,
      alarmTemplateId: tpl?.alarmTemplateId || 'track',
      breaksCount: tpl?.breaksCount ?? 4,
      breakMinutes: tpl?.breakMinutes ?? 5,
      youtubeSurgical: { blockShorts: true, blockHomepage: false, studyMode: true },
      browserSurgical: { blockAdult: true, studyMode: false },
    });
    setEditingTitle(false);
  };

  const handleSaveEditing = async () => {
    if (!editing) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const next = await upsertFocusSchedule(editing);
    setSchedules(next);
    await syncActiveFocusSchedules(defaultPackages);
    if (editing.isEnabled && editing.alarmEnabled) {
      await scheduleFocusAlarmReminder(editing);
    }
    setEditing(null);
    setSummaryRule(null);
  };

  const handleDeleteRule = async (id: string) => {
    const next = await deleteFocusSchedule(id);
    setSchedules(next);
    setSummaryRule(null);
    setEditing(null);
  };

  const playAlarmSoundPreview = () => {
    try {
      playerRef.current?.pause();
      playerRef.current?.release();
      const player = createAudioPlayer(require('../../../assets/sounds/zen_bell.wav'));
      player.volume = 0.85;
      player.play();
      playerRef.current = player;
    } catch {}
  };

  const selectedTemplate = useMemo(
    () => ALARM_TEMPLATES.find((t) => t.id === editing?.alarmTemplateId) || ALARM_TEMPLATES[0],
    [editing?.alarmTemplateId]
  );

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    const list = q
      ? installedApps.filter(
          (a) => (a.name || '').toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q)
        )
      : installedApps;
    return list;
  }, [appSearch, installedApps]);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#F8FAFC" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Focus Schedules</Text>
        </View>
        <TouchableOpacity
          style={styles.progressPill}
          onPress={() => router.push('/(tabs)/stats' as any)}
        >
          <MaterialCommunityIcons name="chart-donut" size={14} color="#CBD5E1" />
          <Text style={styles.progressPillText}>Progress</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {enabledOrCustom.length === 0 ? (
          <View style={styles.emptyHero}>
            <Text style={styles.emptyHeroTitle}>Create your{'\n'}study schedule</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {enabledOrCustom.map((rule) => {
              const activeNow = isScheduleActiveNow(rule);
              const minsUntil = getMinutesUntilScheduleStart(rule);
              return (
                <TouchableOpacity
                  key={rule.id}
                  style={styles.scheduleCard}
                  onPress={() => setSummaryRule(rule)}
                >
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ fontSize: 16 }}>⏳</Text>
                      <Text style={styles.scheduleTitle}>{rule.name}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {rule.isEnabled && (activeNow || minsUntil !== null) && (
                        <View style={styles.startsBadge}>
                          <Text style={styles.startsBadgeText}>
                            {activeNow ? 'Active now' : `Starts in ${minsUntil}m`}
                          </Text>
                        </View>
                      )}
                      <Text style={styles.scheduleTime}>
                        {fmt12(rule.startTime)} - {fmt12(rule.endTime)}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={rule.isEnabled}
                    onValueChange={() => void handleToggleRule(rule)}
                    thumbColor={rule.isEnabled ? '#00E699' : '#94A3B8'}
                    trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.35)' }}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Suggested Schedule Carousel */}
        <Text style={styles.suggestedLabel}>Suggested schedule</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.suggestedRow}
        >
          {FOCUS_SCHEDULE_TEMPLATES.map((tpl) => (
            <View key={tpl.name} style={styles.suggestedCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.suggestedTitle}>{tpl.name}</Text>
                <Text style={styles.suggestedSub}>
                  {fmt12(tpl.startTime)} - {fmt12(tpl.endTime)} | {fmtDaysSummary(tpl.days)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.suggestedAddBtn}
                onPress={() => handleOpenNew(tpl)}
              >
                <Ionicons name="add" size={20} color="#070A11" />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: -4 }}>
          {FOCUS_SCHEDULE_TEMPLATES.map((t, i) => (
            <View
              key={t.name}
              style={{
                width: i === 0 ? 14 : 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: i === 0 ? '#F8FAFC' : '#334155',
              }}
            />
          ))}
        </View>

        {/* Quick Ecosystem Links */}
        <View style={styles.crossLinkRow}>
          <TouchableOpacity
            style={styles.crossLinkCard}
            onPress={() => router.push('/(tabs)/blocklist' as any)}
          >
            <Ionicons name="ban-outline" size={16} color="#F59E0B" />
            <Text style={styles.crossLinkText}>App Blocks</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.crossLinkCard}
            onPress={() => router.push('/focus/pomodoro' as any)}
          >
            <Ionicons name="timer-outline" size={16} color="#00E699" />
            <Text style={styles.crossLinkText}>Deep Focus</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.crossLinkCard}
            onPress={() => router.push('/focus/study-rooms' as any)}
          >
            <Ionicons name="people-outline" size={16} color="#A78BFA" />
            <Text style={styles.crossLinkText}>Groups</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Bottom Create Schedule CTA */}
      <View style={styles.bottomFooter}>
        <TouchableOpacity style={styles.createPillBtn} onPress={() => handleOpenNew()}>
          <Text style={styles.createPillText}>Create Schedule</Text>
        </TouchableOpacity>
      </View>

      {/* Schedule Summary Bottom Sheet */}
      <Modal
        visible={Boolean(summaryRule)}
        transparent
        animationType="slide"
        onRequestClose={() => setSummaryRule(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setSummaryRule(null)}
        >
          <View style={styles.summarySheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.summaryTitle}>{summaryRule?.name}</Text>
            <Text style={styles.summaryTime}>
              {summaryRule ? `${fmt12(summaryRule.startTime)} - ${fmt12(summaryRule.endTime)}` : ''}
            </Text>

            <View style={styles.summaryTable}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Active days</Text>
                <Text style={styles.summaryVal}>
                  {summaryRule ? fmtDaysSummary(summaryRule.days) : ''}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Tag</Text>
                <Text style={styles.summaryVal}>{summaryRule?.tag || 'Untagged'}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Break</Text>
                <Text style={styles.summaryVal}>{summaryRule?.breakMinutes ?? 5} m</Text>
              </View>
              <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.summaryKey}>Blocked Apps</Text>
                <Text style={styles.summaryVal}>
                  {summaryRule?.packages.length ?? 0} apps
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.editWhiteBtn}
              onPress={() => {
                if (summaryRule) {
                  setEditing(summaryRule);
                  setSummaryRule(null);
                }
              }}
            >
              <Text style={styles.editWhiteText}>Edit</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Full Schedule Editor Modal */}
      <Modal
        visible={Boolean(editing)}
        animationType="slide"
        onRequestClose={() => setEditing(null)}
      >
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <TouchableOpacity onPress={() => setEditing(null)} style={styles.backBtn}>
                <Ionicons name="chevron-back" size={24} color="#F8FAFC" />
              </TouchableOpacity>
              {editingTitle && editing ? (
                <TextInput
                  style={styles.titleInput}
                  value={editing.name}
                  onChangeText={(txt) => setEditing({ ...editing, name: txt })}
                  onBlur={() => setEditingTitle(false)}
                  autoFocus
                />
              ) : (
                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                  onPress={() => setEditingTitle(true)}
                >
                  <Text style={styles.headerTitle}>{editing?.name || 'Study Schedule'}</Text>
                  <Ionicons name="pencil" size={16} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>
            {editing && !editing.id.startsWith('tpl_') && (
              <TouchableOpacity onPress={() => void handleDeleteRule(editing.id)}>
                <Ionicons name="trash-outline" size={20} color="#EF4444" />
              </TouchableOpacity>
            )}
          </View>

          {editing && (
            <ScrollView contentContainerStyle={styles.editorScroll} showsVerticalScrollIndicator={false}>
              {/* From / To & Active Days Card */}
              <View style={styles.editorCard}>
                <View style={styles.timeLineRow}>
                  <View style={styles.timeNodeCol}>
                    <View style={styles.dotFilled} />
                    <View style={styles.dashedLine} />
                    <View style={styles.dotHollow} />
                  </View>
                  <View style={{ flex: 1, gap: 14 }}>
                    <View style={styles.timeLabelRow}>
                      <Text style={styles.timeLabel}>From</Text>
                      <TouchableOpacity
                        style={styles.timeDropPill}
                        onPress={() => setPickingSide('start')}
                      >
                        <Text style={styles.timeDropText}>{fmt12(editing.startTime)}</Text>
                        <Ionicons name="chevron-down" size={14} color="#94A3B8" />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.timeLabelRow}>
                      <Text style={styles.timeLabel}>To</Text>
                      <TouchableOpacity
                        style={styles.timeDropPill}
                        onPress={() => setPickingSide('end')}
                      >
                        <Text style={styles.timeDropText}>{fmt12(editing.endTime)}</Text>
                        <Ionicons name="chevron-down" size={14} color="#94A3B8" />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                <Text style={styles.activeDaysLabel}>Tag</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {['Study', 'Deep Work', 'Coding', 'Exam Prep', 'Reading'].map((tagItem) => {
                    const active = editing.tag === tagItem;
                    return (
                      <TouchableOpacity
                        key={tagItem}
                        style={[styles.durPill, active && styles.durPillActive]}
                        onPress={() => setEditing({ ...editing, tag: tagItem })}
                      >
                        <Text style={[styles.durPillText, active && { color: '#070A11' }]}>
                          {tagItem}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.activeDaysLabel}>Active days</Text>
                <View style={styles.daysRow}>
                  {DAY_PILLS.map((dp, idx) => {
                    const active = editing.days.includes(dp.day);
                    return (
                      <TouchableOpacity
                        key={`${dp.label}_${idx}`}
                        style={[styles.dayCircle, active && styles.dayCircleActive]}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          const nextDays = active
                            ? editing.days.filter((d) => d !== dp.day)
                            : [...editing.days, dp.day];
                          setEditing({ ...editing, days: nextDays });
                        }}
                      >
                        <Text style={[styles.dayCircleText, active && styles.dayCircleTextActive]}>
                          {dp.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Alarm Reminder Card */}
              <View style={styles.editorCardRow}>
                <TouchableOpacity
                  style={styles.alarmThumbBox}
                  onPress={() => setAlarmGalleryOpen(true)}
                >
                  {selectedTemplate.image ? (
                    <Image source={selectedTemplate.image} style={styles.alarmThumbImg} />
                  ) : (
                    <View style={[styles.alarmThumbImg, { backgroundColor: selectedTemplate.bg || '#1E3A5F' }]} />
                  )}
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardRowTitle}>Alarm Reminder</Text>
                  <TouchableOpacity onPress={() => setAlarmGalleryOpen(true)}>
                    <Text style={styles.changeLink}>Change</Text>
                  </TouchableOpacity>
                </View>
                <Switch
                  value={Boolean(editing.alarmEnabled)}
                  onValueChange={(v) => setEditing({ ...editing, alarmEnabled: v })}
                  thumbColor={editing.alarmEnabled ? '#00E699' : '#94A3B8'}
                  trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.35)' }}
                />
              </View>

              {/* Breaks Row */}
              <TouchableOpacity
                style={styles.editorCardRow}
                onPress={() => setBreaksSheetOpen(true)}
              >
                <Text style={styles.cardRowTitle}>Breaks</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.breaksSub}>
                    {editing.breakMinutes ?? 5} min · {editing.breaksCount ?? 4} breaks
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
                </View>
              </TouchableOpacity>

              {/* 2-Column Blocked Apps & Ultra Focus Grid */}
              <View style={styles.twoColGrid}>
                <TouchableOpacity
                  style={styles.blockedAppsTile}
                  onPress={() => setAppsModalOpen(true)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="shield-checkmark" size={18} color="#00E699" />
                    <Ionicons name="apps" size={16} color="#38BDF8" />
                  </View>
                  <View style={styles.appsCountBadge}>
                    <Text style={styles.appsCountText}>{editing.packages.length} apps</Text>
                  </View>
                  <Text style={styles.tileTitle}>Blocked apps</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.ultraFocusTile,
                    editing.ultraFocus && { borderWidth: 2, borderColor: '#FFF' },
                  ]}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setEditing({
                      ...editing,
                      ultraFocus: !editing.ultraFocus,
                      strictMode: !editing.ultraFocus,
                    });
                  }}
                >
                  <View style={styles.ultraProBadge}>
                    <Text style={styles.ultraProText}>
                      {editing.ultraFocus ? 'ON' : 'ULTRA'}
                    </Text>
                  </View>
                  <Text style={styles.ultraTitle}>Ultra focus</Text>
                  <Text style={styles.ultraSub}>Achieve non stop focus</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}

          <View style={styles.bottomFooter}>
            <TouchableOpacity style={styles.createPillBtn} onPress={() => void handleSaveEditing()}>
              <Text style={styles.createPillText}>Save</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* WheelTimePicker Modal */}
      {pickingSide && editing && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setPickingSide(null)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.pickerSheet}>
              <Text style={styles.summaryTitle}>
                Select {pickingSide === 'start' ? 'Start' : 'End'} Time
              </Text>
              <WheelTimePicker
                hour24={parseHHmm(pickingSide === 'start' ? editing.startTime : editing.endTime).h}
                minute={parseHHmm(pickingSide === 'start' ? editing.startTime : editing.endTime).m}
                onChange={(h, m) => {
                  const val = fmt24(h, m);
                  if (pickingSide === 'start') setEditing({ ...editing, startTime: val });
                  else setEditing({ ...editing, endTime: val });
                }}
              />
              <TouchableOpacity style={styles.createPillBtn} onPress={() => setPickingSide(null)}>
                <Text style={styles.createPillText}>Confirm Time</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Breaks Bottom Sheet */}
      <Modal
        visible={breaksSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBreaksSheetOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setBreaksSheetOpen(false)}
        >
          <View style={styles.summarySheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.summaryTitle}>Break</Text>
            {editing && (
              <View style={{ width: '100%', gap: 10 }}>
                <View style={styles.editorCardRow}>
                  <Text style={styles.cardRowTitle}>No. of breaks</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() =>
                        setEditing({
                          ...editing,
                          breaksCount: Math.max(0, (editing.breaksCount ?? 4) - 1),
                        })
                      }
                    >
                      <Ionicons name="remove" size={16} color="#F8FAFC" />
                    </TouchableOpacity>
                    <Text style={styles.cardRowTitle}>{editing.breaksCount ?? 4}</Text>
                    <TouchableOpacity
                      style={styles.stepperBtn}
                      onPress={() =>
                        setEditing({
                          ...editing,
                          breaksCount: Math.min(8, (editing.breaksCount ?? 4) + 1),
                        })
                      }
                    >
                      <Ionicons name="add" size={16} color="#F8FAFC" />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.editorCardRow}>
                  <Text style={styles.cardRowTitle}>Break duration</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[5, 10, 15].map((mins) => {
                      const active = (editing.breakMinutes ?? 5) === mins;
                      return (
                        <TouchableOpacity
                          key={mins}
                          style={[styles.durPill, active && styles.durPillActive]}
                          onPress={() => setEditing({ ...editing, breakMinutes: mins })}
                        >
                          <Text style={[styles.durPillText, active && { color: '#070A11' }]}>
                            {mins}m
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Alarm Reminder 6-Poster Gallery */}
      <Modal
        visible={alarmGalleryOpen}
        animationType="slide"
        onRequestClose={() => setAlarmGalleryOpen(false)}
      >
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Alarm Reminder</Text>
            <TouchableOpacity onPress={() => setAlarmGalleryOpen(false)}>
              <Ionicons name="close" size={24} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.galleryGrid}>
            {ALARM_TEMPLATES.map((tpl) => {
              const selected = editing?.alarmTemplateId === tpl.id;
              return (
                <TouchableOpacity
                  key={tpl.id}
                  style={[styles.posterCard, selected && styles.posterCardSelected]}
                  onPress={() => {
                    if (editing) setEditing({ ...editing, alarmTemplateId: tpl.id, alarmEnabled: true });
                  }}
                >
                  {tpl.image ? (
                    <Image source={tpl.image} style={styles.posterImg} resizeMode="cover" />
                  ) : (
                    <View style={[styles.posterImg, { backgroundColor: tpl.bg }]} />
                  )}
                  <View style={styles.posterOverlay}>
                    <Text style={styles.posterQuote}>{tpl.quote}</Text>
                  </View>
                  {selected && (
                    <View style={styles.posterCheck}>
                      <Ionicons name="checkmark-circle" size={22} color="#F8FAFC" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.bottomFooter}>
            <TouchableOpacity
              style={styles.createPillBtn}
              onPress={() => setAlarmPreviewOpen(true)}
            >
              <Text style={styles.createPillText}>Preview</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Full-Screen Alarm Poster Preview */}
      <Modal
        visible={alarmPreviewOpen}
        animationType="fade"
        onRequestClose={() => setAlarmPreviewOpen(false)}
      >
        <View style={styles.fullPreviewWrap}>
          {selectedTemplate.image ? (
            <Image source={selectedTemplate.image} style={styles.fullPreviewBg} resizeMode="cover" />
          ) : (
            <View style={[styles.fullPreviewBg, { backgroundColor: selectedTemplate.bg || '#1E3A5F' }]} />
          )}
          <SafeAreaView style={styles.fullPreviewOverlay}>
            <View style={styles.previewTopBar}>
              <TouchableOpacity onPress={() => setAlarmPreviewOpen(false)} style={styles.backBtn}>
                <Ionicons name="chevron-back" size={24} color="#FFF" />
              </TouchableOpacity>
              <TouchableOpacity onPress={playAlarmSoundPreview} style={styles.backBtn}>
                <Ionicons name="volume-high" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>

            <View style={{ alignItems: 'center', marginTop: 12 }}>
              <Text style={styles.previewTime}>
                {editing ? `${fmt12(editing.startTime)} to ${fmt12(editing.endTime)}` : '07:00 PM to 09:00 PM'}
              </Text>
              <Text style={styles.previewName}>{editing?.name || 'Study Schedule'} ⏳</Text>
            </View>

            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 26 }}>
              <Text style={styles.previewQuote}>{selectedTemplate.quote}</Text>
            </View>

            <View style={styles.previewDots}>
              {ALARM_TEMPLATES.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => editing && setEditing({ ...editing, alarmTemplateId: t.id })}
                  style={[
                    styles.previewDot,
                    selectedTemplate.id === t.id && styles.previewDotActive,
                  ]}
                />
              ))}
            </View>

            <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
              <TouchableOpacity
                style={styles.createPillBtn}
                onPress={() => {
                  setAlarmPreviewOpen(false);
                  setAlarmGalleryOpen(false);
                }}
              >
                <Text style={styles.createPillText}>Set an Alarm</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Select Apps to Block Modal (with Surgical YouTube & Browser Sub-Toggles) */}
      <Modal
        visible={appsModalOpen}
        animationType="slide"
        onRequestClose={() => setAppsModalOpen(false)}
      >
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Select Apps to Block</Text>
            <TouchableOpacity onPress={() => setAppsModalOpen(false)}>
              <Ionicons name="close" size={24} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <View style={{ paddingHorizontal: 18, gap: 12, flex: 1 }}>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                value={appSearch}
                onChangeText={setAppSearch}
                placeholder="Search apps"
                placeholderTextColor="#64748B"
              />
            </View>

            {editing && (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
                {/* YouTube Surgical Card */}
                <View style={styles.surgicalCard}>
                  <View style={styles.surgicalRow}>
                    <Ionicons name="logo-youtube" size={24} color="#EF4444" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardRowTitle}>YouTube</Text>
                      <Text style={styles.breaksSub}>
                        {editing.packages.includes('com.google.android.youtube')
                          ? 'Blocked completely'
                          : 'Surgical Study Filters'}
                      </Text>
                    </View>
                    <Switch
                      value={editing.packages.includes('com.google.android.youtube')}
                      onValueChange={() => {
                        const pkg = 'com.google.android.youtube';
                        const has = editing.packages.includes(pkg);
                        setEditing({
                          ...editing,
                          packages: has
                            ? editing.packages.filter((p) => p !== pkg)
                            : [...editing.packages, pkg],
                        });
                      }}
                      thumbColor="#00E699"
                      trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.35)' }}
                    />
                  </View>

                  {[
                    { key: 'blockShorts' as const, label: 'Block Shorts', icon: 'flash-outline' },
                    { key: 'blockHomepage' as const, label: 'Block homepage', icon: 'home-outline' },
                    { key: 'studyMode' as const, label: 'Study Mode', icon: 'school-outline' },
                  ].map((sub) => {
                    const val = editing.youtubeSurgical?.[sub.key] ?? false;
                    return (
                      <View key={sub.key} style={styles.surgicalSubRow}>
                        <Ionicons name={sub.icon as any} size={17} color="#94A3B8" />
                        <Text style={styles.surgicalSubLabel}>{sub.label}</Text>
                        <Switch
                          value={val}
                          onValueChange={(v) =>
                            setEditing({
                              ...editing,
                              youtubeSurgical: {
                                blockShorts: editing.youtubeSurgical?.blockShorts ?? false,
                                blockHomepage: editing.youtubeSurgical?.blockHomepage ?? false,
                                studyMode: editing.youtubeSurgical?.studyMode ?? false,
                                [sub.key]: v,
                              },
                            })
                          }
                          thumbColor={val ? '#00E699' : '#64748B'}
                          trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.35)' }}
                        />
                      </View>
                    );
                  })}
                </View>

                {/* Browser Surgical Card */}
                <View style={styles.surgicalCard}>
                  <View style={styles.surgicalRow}>
                    <Ionicons name="globe-outline" size={24} color="#38BDF8" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardRowTitle}>Browser apps</Text>
                      <Text style={styles.breaksSub}>Chrome, Brave, Edge &amp; Web</Text>
                    </View>
                    <Switch
                      value={editing.packages.includes('com.android.chrome')}
                      onValueChange={() => {
                        const pkg = 'com.android.chrome';
                        const has = editing.packages.includes(pkg);
                        setEditing({
                          ...editing,
                          packages: has
                            ? editing.packages.filter((p) => p !== pkg)
                            : [...editing.packages, pkg],
                        });
                      }}
                      thumbColor="#00E699"
                      trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.35)' }}
                    />
                  </View>
                  {[
                    { key: 'blockAdult' as const, label: 'Block adult content', icon: 'shield-outline' },
                    { key: 'studyMode' as const, label: 'Study Mode', icon: 'book-outline' },
                  ].map((sub) => {
                    const val = editing.browserSurgical?.[sub.key] ?? false;
                    return (
                      <View key={sub.key} style={styles.surgicalSubRow}>
                        <Ionicons name={sub.icon as any} size={17} color="#94A3B8" />
                        <Text style={styles.surgicalSubLabel}>{sub.label}</Text>
                        <Switch
                          value={val}
                          onValueChange={(v) =>
                            setEditing({
                              ...editing,
                              browserSurgical: {
                                blockAdult: editing.browserSurgical?.blockAdult ?? false,
                                studyMode: editing.browserSurgical?.studyMode ?? false,
                                [sub.key]: v,
                              },
                            })
                          }
                          thumbColor={val ? '#00E699' : '#64748B'}
                          trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.35)' }}
                        />
                      </View>
                    );
                  })}
                </View>

                {/* All Installed Apps (A-Z) */}
                <View style={styles.surgicalCard}>
                  <TouchableOpacity
                    style={styles.surgicalRow}
                    onPress={() => setDistractingOpen((v) => !v)}
                  >
                    <Ionicons name={distractingOpen ? 'chevron-down' : 'chevron-forward'} size={18} color="#94A3B8" />
                    <Text style={[styles.cardRowTitle, { flex: 1 }]}>
                      All Installed Apps ({filteredApps.length})
                    </Text>
                  </TouchableOpacity>
                  {distractingOpen &&
                    filteredApps.map((app) => {
                      const active = editing.packages.includes(app.packageName);
                      return (
                        <View key={app.packageName} style={styles.surgicalSubRow}>
                          <Text style={[styles.surgicalSubLabel, { color: '#F8FAFC' }]} numberOfLines={1}>
                            {app.name || app.packageName}
                          </Text>
                          <Switch
                            value={active}
                            onValueChange={() =>
                              setEditing({
                                ...editing,
                                packages: active
                                  ? editing.packages.filter((p) => p !== app.packageName)
                                  : [...editing.packages, app.packageName],
                              })
                            }
                            thumbColor={active ? '#00E699' : '#64748B'}
                            trackColor={{ false: '#1E293B', true: 'rgba(0, 230, 153, 0.35)' }}
                          />
                        </View>
                      );
                    })}
                </View>
              </ScrollView>
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#070A11' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  backBtn: { padding: 4 },
  headerTitle: { color: '#F8FAFC', fontSize: 20, fontWeight: '900' },
  titleInput: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 19,
    fontWeight: '900',
    borderBottomWidth: 1,
    borderBottomColor: '#00E699',
    paddingVertical: 2,
  },
  progressPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F1829',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  progressPillText: { color: '#CBD5E1', fontSize: 12, fontWeight: '800' },
  scrollBody: { paddingHorizontal: 18, paddingBottom: 100, gap: 14 },
  emptyHero: { paddingVertical: 56, alignItems: 'center' },
  emptyHeroTitle: {
    color: '#F8FAFC',
    fontSize: 25,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 33,
  },
  scheduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F1829',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 12,
  },
  scheduleTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  startsBadge: {
    backgroundColor: '#162238',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#26354F',
  },
  startsBadgeText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  scheduleTime: { color: '#94A3B8', fontSize: 12.5, fontWeight: '600' },
  suggestedLabel: { color: '#94A3B8', fontSize: 13, fontWeight: '700', marginTop: 8 },
  suggestedRow: { gap: 10, paddingVertical: 2 },
  suggestedCard: {
    width: 295,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F1829',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 12,
  },
  suggestedTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  suggestedSub: { color: '#94A3B8', fontSize: 12, marginTop: 3 },
  suggestedAddBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ECFCCB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crossLinkRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  crossLinkCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F1829',
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  crossLinkText: { color: '#CBD5E1', fontSize: 12, fontWeight: '800' },
  bottomFooter: { paddingHorizontal: 22, paddingBottom: 20, paddingTop: 8 },
  createPillBtn: {
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  createPillText: { color: '#070A11', fontSize: 15.5, fontWeight: '900' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.84)', justifyContent: 'flex-end' },
  summarySheet: {
    backgroundColor: '#0F1829',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderColor: '#1E293B',
  },
  sheetHandle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#334155', marginBottom: 4 },
  summaryTitle: { color: '#F8FAFC', fontSize: 19, fontWeight: '900' },
  summaryTime: { color: '#94A3B8', fontSize: 13.5 },
  summaryTable: {
    width: '100%',
    backgroundColor: '#070A11',
    borderRadius: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  summaryKey: { color: '#CBD5E1', fontSize: 13.5, fontWeight: '700' },
  summaryVal: { color: '#94A3B8', fontSize: 13.5, fontWeight: '700' },
  editWhiteBtn: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  editWhiteText: { color: '#070A11', fontSize: 15, fontWeight: '900' },
  editorScroll: { paddingHorizontal: 18, paddingBottom: 30, gap: 12 },
  editorCard: {
    backgroundColor: '#0F1829',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 14,
  },
  timeLineRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  timeNodeCol: { alignItems: 'center', gap: 4 },
  dotFilled: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#94A3B8' },
  dashedLine: { width: 1, height: 26, backgroundColor: '#334155' },
  dotHollow: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: '#94A3B8' },
  timeLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timeLabel: { color: '#94A3B8', fontSize: 14, fontWeight: '700' },
  timeDropPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#162238',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  timeDropText: { color: '#F8FAFC', fontSize: 14, fontWeight: '800' },
  activeDaysLabel: { color: '#CBD5E1', fontSize: 13, fontWeight: '800' },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#162238',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleActive: { backgroundColor: '#14532D', borderWidth: 1, borderColor: '#00E699' },
  dayCircleText: { color: '#94A3B8', fontSize: 13, fontWeight: '800' },
  dayCircleTextActive: { color: '#86EFAC' },
  editorCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F1829',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 12,
  },
  alarmThumbBox: { width: 38, height: 50, borderRadius: 8, overflow: 'hidden' },
  alarmThumbImg: { width: '100%', height: '100%' },
  cardRowTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '800' },
  changeLink: { color: '#94A3B8', fontSize: 12.5, textDecorationLine: 'underline', marginTop: 2 },
  breaksSub: { color: '#94A3B8', fontSize: 12.5 },
  twoColGrid: { flexDirection: 'row', gap: 12 },
  blockedAppsTile: {
    flex: 1,
    backgroundColor: '#0B1D16',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.28)',
    gap: 12,
  },
  appsCountBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0, 230, 153, 0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  appsCountText: { color: '#86EFAC', fontSize: 11.5, fontWeight: '800' },
  tileTitle: { color: '#F8FAFC', fontSize: 15.5, fontWeight: '800' },
  ultraFocusTile: {
    flex: 1,
    backgroundColor: '#FDE047',
    borderRadius: 18,
    padding: 16,
    gap: 8,
    justifyContent: 'space-between',
  },
  ultraProBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#070A11',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  ultraProText: { color: '#FDE047', fontSize: 10.5, fontWeight: '900' },
  ultraTitle: { color: '#070A11', fontSize: 16, fontWeight: '900' },
  ultraSub: { color: '#422006', fontSize: 11.5, fontWeight: '700' },
  pickerSheet: {
    backgroundColor: '#0F1829',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 14,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  durPill: {
    backgroundColor: '#162238',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  durPillActive: { backgroundColor: '#00E699' },
  durPillText: { color: '#CBD5E1', fontSize: 12, fontWeight: '800' },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 10,
    paddingBottom: 90,
  },
  posterCard: {
    width: '48%',
    height: 220,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  posterCardSelected: { borderColor: '#F8FAFC' },
  posterImg: { width: '100%', height: '100%' },
  posterOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.28)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 10,
  },
  posterQuote: { color: '#FFF', fontSize: 14, fontWeight: '900', textAlign: 'center' },
  posterCheck: { position: 'absolute', top: 8, right: 8 },
  fullPreviewWrap: { flex: 1, backgroundColor: '#070A11', position: 'relative' },
  fullPreviewBg: { position: 'absolute', inset: 0, width: '100%', height: '100%' },
  fullPreviewOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  previewTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  previewTime: { color: '#FFF', fontSize: 22, fontWeight: '900' },
  previewName: { color: '#E2E8F0', fontSize: 15, fontWeight: '700', marginTop: 4 },
  previewQuote: {
    color: '#FFF',
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 36,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 8,
  },
  previewDots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 16 },
  previewDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: 'rgba(255,255,255,0.4)' },
  previewDotActive: { backgroundColor: '#FFF', width: 16 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0F1829',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  searchInput: { flex: 1, color: '#F8FAFC', fontSize: 14 },
  surgicalCard: {
    backgroundColor: '#0F1829',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
    gap: 10,
  },
  surgicalRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  surgicalSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 10,
    paddingTop: 4,
  },
  surgicalSubLabel: { flex: 1, color: '#CBD5E1', fontSize: 13.5, fontWeight: '600' },
});
