import React, { useState, useCallback, useMemo } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  ROUTINE_TEMPLATES,
  createRoutine,
  createRoutineFromTemplate,
  deleteRoutine,
  duplicateRoutine,
  getActiveRoutineRun,
  getAllRoutines,
  getEstimatedFinishClock,
  getRoutineStreakMap,
  toggleRoutineEnabled,
  updateRoutine,
  type RoutineDefinition,
  type RoutineRunState,
  type RoutineStreakSummary,
} from '../../../services/routines/routine-engine';
import { useNinja } from '../../../context/ninja-context';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { RoutineEditorModal } from '../../../components/routines/RoutineEditorModal';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

type HubFilter = 'all' | 'morning' | 'focus' | 'evening' | 'templates';

export default function RoutinesScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();
  const { notifyLifeOSChanged } = useNinja();

  const [routines, setRoutines] = useState<RoutineDefinition[]>([]);
  const [streaks, setStreaks] = useState<Record<string, RoutineStreakSummary>>({});
  const [activeRun, setActiveRun] = useState<RoutineRunState | null>(null);
  const [filter, setFilter] = useState<HubFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<RoutineDefinition | null>(null);

  const refresh = useCallback(() => {
    void (async () => {
      const [all, run, stMap] = await Promise.all([
        getAllRoutines(),
        getActiveRoutineRun(),
        getRoutineStreakMap(),
      ]);
      setRoutines(all);
      setActiveRun(run);
      setStreaks(stMap);
    })();
  }, []);

  useFocusEffect(refresh);

  const filteredRoutines = useMemo(() => {
    if (filter === 'all') return routines;
    if (filter === 'morning') return routines.filter((r) => r.category === 'morning' || r.category === 'exercise');
    if (filter === 'focus') return routines.filter((r) => r.category === 'study' || r.category === 'work');
    if (filter === 'evening') return routines.filter((r) => r.category === 'evening' || r.category === 'sleep');
    return [];
  }, [routines, filter]);

  const totalMinutesAll = useMemo(
    () =>
      Math.round(
        routines
          .filter((r) => r.enabled)
          .reduce((acc, r) => acc + r.steps.reduce((a, s) => a + s.durationSeconds, 0), 0) / 60
      ),
    [routines]
  );

  const bestStreak = useMemo(
    () => Math.max(0, ...Object.values(streaks).map((s) => s.currentStreak)),
    [streaks]
  );

  const handleSaveRoutine = async (payload: Parameters<React.ComponentProps<typeof RoutineEditorModal>['onSave']>[0]) => {
    if (payload.routineId) {
      await updateRoutine(payload.routineId, payload);
      showToast({
        title: 'Routine updated!',
        message: payload.title,
        mood: 'celebrate',
      });
    } else {
      await createRoutine(payload);
      showToast({
        title: 'Routine created!',
        message: payload.title,
        mood: 'celebrate',
      });
    }
    notifyLifeOSChanged();
    refresh();
  };

  const handleDelete = async (r: RoutineDefinition) => {
    await deleteRoutine(r.routineId);
    showToast({
      title: 'Routine dropped!',
      message: `Removed "${r.title}".`,
      mood: 'angry',
    });
    notifyLifeOSChanged();
    refresh();
  };

  const handleDuplicate = async (r: RoutineDefinition) => {
    await duplicateRoutine(r.routineId);
    showToast({
      title: 'Routine duplicated!',
      message: `Created a copy of "${r.title}".`,
      mood: 'happy',
    });
    refresh();
  };

  const handleToggle = async (r: RoutineDefinition) => {
    void Haptics.selectionAsync();
    await toggleRoutineEnabled(r.routineId);
    refresh();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.habits} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconPill}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>DAILY RITUALS</Text>
          <Text style={styles.headerTitle}>Routines</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            setEditingRoutine(null);
            setEditorOpen(true);
          }}
        >
          <Ionicons name="add" size={20} color={theme.primaryText} />
          <Text style={styles.addBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      {/* Summary Strip */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryChip}>
          <Ionicons name="layers-outline" size={14} color={theme.primary} />
          <Text style={styles.summaryText}>{routines.filter((r) => r.enabled).length} active</Text>
        </View>
        <View style={styles.summaryChip}>
          <Ionicons name="time-outline" size={14} color={theme.primary} />
          <Text style={styles.summaryText}>{totalMinutesAll}m total</Text>
        </View>
        <View style={styles.summaryChip}>
          <Ionicons name="flame-outline" size={14} color="#E09F3E" />
          <Text style={styles.summaryText}>{bestStreak}d streak</Text>
        </View>
      </View>

      {/* Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterStrip}
        contentContainerStyle={styles.filterContent}
      >
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'morning', label: 'Morning' },
            { id: 'focus', label: 'Focus' },
            { id: 'evening', label: 'Evening' },
            { id: 'templates', label: 'Templates' },
          ] as { id: HubFilter; label: string }[]
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setFilter(tab.id)}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
        {/* Active Run Resume Card */}
        {activeRun && (
          <TouchableOpacity
            style={styles.resumeCard}
            activeOpacity={0.9}
            onPress={() =>
              router.push(`/lifeos/routines/player?routineId=${activeRun.routineId}` as any)
            }
          >
            <Image
              source={resolveMascotSource('motivating', 48)}
              style={{ width: 46, height: 46 }}
              contentFit="contain"
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.resumeKicker}>IN PROGRESS</Text>
              <Text style={styles.resumeTitle}>
                {routines.find((r) => r.routineId === activeRun.routineId)?.title ?? 'Active Routine'}
              </Text>
              <Text style={styles.resumeSub}>
                {activeRun.status === 'paused' ? 'Paused' : 'Running'} · Tap to resume
              </Text>
            </View>
            <View style={styles.resumeBtn}>
              <Text style={styles.resumeBtnText}>Resume</Text>
            </View>
          </TouchableOpacity>
        )}

        {filter === 'templates' ? (
          <View style={styles.listGap}>
            <Text style={styles.sectionLabel}>STARTER RITUAL PACKS</Text>
            {ROUTINE_TEMPLATES.map((tpl) => {
              const mins = Math.round(
                tpl.steps.reduce((a, s) => a + s.durationSeconds, 0) / 60
              );
              return (
                <View key={tpl.title} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.catLabel}>{tpl.category.toUpperCase()}</Text>
                      <Text style={styles.cardTitle}>{tpl.title}</Text>
                      <Text style={styles.cardSub}>
                        {tpl.steps.length} steps · {mins}m
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.startPill}
                      onPress={async () => {
                        await createRoutineFromTemplate(tpl);
                        showToast({
                          title: 'Template added!',
                          message: tpl.title,
                          mood: 'celebrate',
                        });
                        setFilter('all');
                        refresh();
                      }}
                    >
                      <Ionicons name="add" size={16} color={theme.primaryText} />
                      <Text style={styles.startPillText}>Add</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        ) : filteredRoutines.length === 0 ? (
          <View style={styles.emptyBox}>
            <Image
              source={resolveMascotSource('waving', 96)}
              style={{ width: 92, height: 92 }}
              contentFit="contain"
            />
            <Text style={styles.emptyTitle}>No routines here yet</Text>
            <Text style={styles.emptySub}>Create a custom ritual or pick a starter template.</Text>
            <TouchableOpacity
              style={styles.startPill}
              onPress={() => {
                setEditingRoutine(null);
                setEditorOpen(true);
              }}
            >
              <Text style={styles.startPillText}>+ Create Routine</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.listGap}>
            {filteredRoutines.map((r) => {
              const accent = r.color ?? theme.primary;
              const totalMin = Math.round(
                r.steps.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
              );
              const finishBy = getEstimatedFinishClock(r.steps);
              const st = streaks[r.routineId];
              const isExpanded = expandedId === r.routineId;
              const dots = st?.last7Days ?? [false, false, false, false, false, false, false];

              return (
                <View
                  key={r.routineId}
                  style={[styles.card, !r.enabled && { opacity: 0.56 }]}
                >
                  <View style={styles.cardTop}>
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: hexToRgba(accent, theme.isDark ? 0.22 : 0.14) },
                      ]}
                    >
                      <Ionicons
                        name={(r.icon ?? 'sparkles-outline') as any}
                        size={20}
                        color={accent}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.catLabel, { color: accent }]}>
                        {r.category.toUpperCase()}
                        {r.scheduleTime ? ` · ${r.scheduleTime}` : ''}
                      </Text>
                      <Text style={styles.cardTitle}>{r.title}</Text>
                      <Text style={styles.cardSub}>
                        {r.steps.length} steps · {totalMin}m · Finish by {finishBy}
                      </Text>
                    </View>
                    <Switch
                      value={r.enabled}
                      onValueChange={() => void handleToggle(r)}
                      thumbColor={r.enabled ? accent : theme.textMuted}
                      trackColor={{ false: theme.cardBorder, true: hexToRgba(accent, 0.35) }}
                    />
                  </View>

                  {/* 7-Day Streak Dots */}
                  <View style={styles.streakRow}>
                    <View style={styles.dotGroup}>
                      {dots.map((hit, i) => (
                        <View
                          key={i}
                          style={[
                            styles.streakDot,
                            hit && { backgroundColor: accent, borderColor: accent },
                          ]}
                        />
                      ))}
                    </View>
                    <Text style={styles.streakLabel}>
                      {st?.currentStreak ? `${st.currentStreak}d streak` : 'Start today'}
                    </Text>
                    <TouchableOpacity
                      style={styles.expandBtn}
                      onPress={() => setExpandedId(isExpanded ? null : r.routineId)}
                    >
                      <Text style={styles.expandText}>{isExpanded ? 'Hide' : 'Steps'}</Text>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={14}
                        color={theme.textSecondary}
                      />
                    </TouchableOpacity>
                  </View>

                  {isExpanded && (
                    <View style={styles.stepPreview}>
                      {r.steps.map((s, idx) => (
                        <View key={s.stepId} style={styles.stepPreviewRow}>
                          <Text style={[styles.stepPreviewNum, { color: accent }]}>{idx + 1}</Text>
                          <Text style={styles.stepPreviewTitle}>{s.title}</Text>
                          <Text style={styles.stepPreviewDur}>
                            {Math.round(s.durationSeconds / 60)}m
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {/* Actions */}
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.startPill, { backgroundColor: accent }]}
                      onPress={() =>
                        router.push(`/lifeos/routines/player?routineId=${r.routineId}` as any)
                      }
                    >
                      <Ionicons name="play" size={14} color={theme.primaryText} />
                      <Text style={styles.startPillText}>Start</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.smallBtn}
                      onPress={() => {
                        setEditingRoutine(r);
                        setEditorOpen(true);
                      }}
                    >
                      <Ionicons name="create-outline" size={16} color={theme.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.smallBtn}
                      onPress={() => void handleDuplicate(r)}
                    >
                      <Ionicons name="copy-outline" size={15} color={theme.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.smallBtnDanger}
                      onPress={() => void handleDelete(r)}
                    >
                      <Ionicons name="trash-outline" size={15} color="#E15B64" />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <RoutineEditorModal
        visible={editorOpen}
        editing={editingRoutine}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveRoutine}
      />
      <LifeOSMascotChatFab buddy="kage" domain="Daily Routines" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 12,
    },
    iconPill: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    headerTitle: { fontSize: 22, fontWeight: '900', color: theme.textPrimary },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    addBtnText: { fontSize: 13, fontWeight: '800', color: theme.primaryText },
    summaryRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      gap: 8,
      marginBottom: 8,
    },
    summaryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    summaryText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    filterStrip: { flexGrow: 0, flexShrink: 0, maxHeight: 40, marginBottom: 6 },
    filterContent: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
    filterPill: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    filterPillActive: { backgroundColor: theme.primary, borderColor: theme.primary },
    filterText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    filterTextActive: { color: theme.primaryText, fontWeight: '800' },
    scroll: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 40, gap: 12 },
    listGap: { gap: 12 },
    sectionLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    resumeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.primarySoft,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.38),
      padding: 12,
    },
    resumeKicker: { fontSize: 9.5, fontWeight: '900', color: theme.primary, letterSpacing: 0.8 },
    resumeTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    resumeSub: { fontSize: 11.5, color: theme.textSecondary },
    resumeBtn: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    resumeBtnText: { fontSize: 12, fontWeight: '800', color: theme.primaryText },
    card: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 10,
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    badge: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    catLabel: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.8, color: theme.primary },
    cardTitle: { fontSize: 16, fontWeight: '800', color: theme.textPrimary },
    cardSub: { fontSize: 12, color: theme.textMuted, marginTop: 1 },
    streakRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingTop: 2,
    },
    dotGroup: { flexDirection: 'row', gap: 4 },
    streakDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: 'transparent',
    },
    streakLabel: { fontSize: 11, fontWeight: '700', color: theme.textSecondary, flex: 1 },
    expandBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    expandText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary },
    stepPreview: {
      backgroundColor: theme.surface,
      borderRadius: 14,
      padding: 10,
      gap: 6,
    },
    stepPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    stepPreviewNum: { fontSize: 11, fontWeight: '900', width: 16 },
    stepPreviewTitle: { flex: 1, fontSize: 12.5, fontWeight: '600', color: theme.textPrimary },
    stepPreviewDur: { fontSize: 11.5, fontWeight: '700', color: theme.textMuted },
    actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    startPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 16,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    startPillText: { fontSize: 12.5, fontWeight: '800', color: theme.primaryText },
    smallBtn: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smallBtnDanger: {
      width: 34,
      height: 34,
      borderRadius: 12,
      backgroundColor: hexToRgba('#EF4444', theme.isDark ? 0.16 : 0.08),
      borderWidth: 1,
      borderColor: hexToRgba('#EF4444', 0.22),
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyBox: { alignItems: 'center', paddingVertical: 42, gap: 8 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: theme.textPrimary },
    emptySub: { fontSize: 13, color: theme.textMuted, textAlign: 'center', marginBottom: 6 },
  });
