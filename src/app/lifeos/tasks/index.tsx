import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { TaskKageChatFab } from '../../../components/tasks/TaskKageChatFab';
import { NinjaMascotStage } from '../../../components/voice/NinjaMascotStage';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { voiceService } from '../../../services/voice/voice-service';
import { normalizeVoiceTranscript } from '../../../services/voice/voice-normalizer';

import {
  createTask,
  createTaskList,
  deleteTask,
  getAllTasks,
  getSharedListConfigs,
  getTaskAssignments,
  getTaskLists,
  getTaskStatsSummary,
  setSharedListConfig,
  toggleTaskComplete,
  updateTask,
  type LifeOSTask,
  type LifeOSTaskList,
  type SharedListConfig,
  type TaskPriority,
  type TaskStatsSummary,
  type TaskStatus,
} from '../../../services/tasks/task-engine';
import { parseTaskNaturalLanguage } from '../../../services/tasks/nlp-parser';
import { useNinja } from '../../../context/ninja-context';
import { telemetry } from '../../../services/telemetry/telemetry-service';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';

type ViewMode = 'list' | 'kanban' | 'matrix' | 'stats';
type ListFilter = 'inbox' | 'today' | 'upcoming' | 'completed' | string;

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  urgent: '#EF4444',
  high: '#F59E0B',
  normal: '#10B981',
  low: '#64748B',
};

export default function TasksScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();
  const { notifyLifeOSChanged } = useNinja();

  const [tasks, setTasks] = useState<LifeOSTask[]>([]);
  const [lists, setLists] = useState<LifeOSTaskList[]>([]);
  const [stats, setStats] = useState<TaskStatsSummary | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [listFilter, setListFilter] = useState<ListFilter>('inbox');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickInput, setQuickInput] = useState('');
  const [applyNlp, setApplyNlp] = useState(true);

  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [newListModalOpen, setNewListModalOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharedConfigs, setSharedConfigs] = useState<Record<string, SharedListConfig>>({});
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [shareMembersInput, setShareMembersInput] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'high'>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const quickInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const refresh = useCallback(() => {
    setNowMs(Date.now());
    void (async () => {
      const [allTasks, allLists, summary, sConfigs, assignMap] = await Promise.all([
        getAllTasks(),
        getTaskLists(),
        getTaskStatsSummary(),
        getSharedListConfigs(),
        getTaskAssignments(),
      ]);
      setTasks(allTasks);
      setLists(allLists);
      setStats(summary);
      setSharedConfigs(sConfigs);
      setAssignments(assignMap);
    })();
  }, []);

  useFocusEffect(refresh);

  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseTaskNaturalLanguage(quickInput);
  }, [quickInput]);

  const handleQuickAdd = async (
    rawText: string = quickInput,
    source: 'manual' | 'voice' = 'manual'
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    const parsed = parseTaskNaturalLanguage(trimmed);
    const useNlp = applyNlp && parsed.hasInterpretation;

    await createTask({
      title: useNlp ? parsed.cleanTitle : trimmed,
      priority: useNlp && parsed.priority ? parsed.priority : 'normal',
      dueAtUtc: useNlp ? parsed.dueAtUtc ?? null : null,
      dueLocal: useNlp ? parsed.dueLocal ?? null : null,
      estimatedMinutes: useNlp ? parsed.estimatedMinutes ?? null : null,
      recurrence: useNlp ? parsed.recurrence ?? null : null,
      tags: useNlp ? parsed.tags : [],
      listId:
        listFilter !== 'inbox' &&
        listFilter !== 'today' &&
        listFilter !== 'upcoming' &&
        listFilter !== 'completed'
          ? listFilter
          : 'list_inbox',
      source: useNlp ? 'nlp' : source,
    });
    telemetry.trackEvent('task_created', {
      source: useNlp ? 'nlp' : source,
      priority: useNlp && parsed.priority ? parsed.priority : 'normal',
    });

    setQuickInput('');
    setVoiceDraft('');
    setVoiceListening(false);
    setVoiceModalOpen(false);
    setVoiceModalOpen(false);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: 'Task added!',
      message: useNlp ? parsed.cleanTitle : trimmed,
      mood: 'happy',
    });
    notifyLifeOSChanged();
    refresh();
  };

  const handleToggleComplete = async (taskId: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const res = await toggleTaskComplete(taskId);
    if (res.nextOccurrence) {
      showToast({
        title: 'Nice! Next cycle scheduled',
        message: `Due ${res.nextOccurrence.dueLocal ?? 'next cycle'}.`,
        mood: 'celebrate',
      });
    } else if (res.updated?.status === 'completed') {
      showToast({
        title: 'Task crushed!',
        message: 'One more win logged today.',
        mood: 'celebrate',
      });
    }
    notifyLifeOSChanged();
    refresh();
  };

  const handleDelete = async (taskId: string) => {
    const target = tasks.find((t) => t.taskId === taskId);
    await deleteTask(taskId);
    showToast({
      title: 'Task dropped!',
      message: target ? `Removed "${target.title}" from your list.` : 'Task removed.',
      mood: 'angry',
    });
    notifyLifeOSChanged();
    refresh();
  };

  const handleMoveStatus = async (taskId: string, nextStatus: TaskStatus) => {
    await updateTask(taskId, { status: nextStatus });
    notifyLifeOSChanged();
    refresh();
  };

  const handleCreateList = async () => {
    if (!newListName.trim()) return;
    await createTaskList(newListName.trim());
    setNewListName('');
    setNewListModalOpen(false);
    refresh();
  };

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).getTime();

    return tasks.filter((t) => {
      if (
        searchQuery.trim() &&
        !t.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !t.tags.some((tg) => tg.includes(searchQuery.toLowerCase()))
      ) {
        return false;
      }
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;

      if (listFilter === 'completed') return t.status === 'completed';
      if (t.status === 'completed' || t.status === 'cancelled') return false;

      if (listFilter === 'inbox') return true;
      if (listFilter === 'today') {
        return Boolean(t.dueAtUtc && new Date(t.dueAtUtc).getTime() <= endOfToday);
      }
      if (listFilter === 'upcoming') {
        return Boolean(t.dueAtUtc && new Date(t.dueAtUtc).getTime() > endOfToday);
      }
      return t.listId === listFilter;
    });
  }, [tasks, searchQuery, listFilter, priorityFilter]);

  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled'),
    [tasks]
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.tasks} />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View>
          <Text style={styles.kicker}>NINJA LIFEOS</Text>
          <Text style={styles.headerTitle}>Tasks & Projects</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            onPress={() => {
              const targetList =
                listFilter !== 'inbox' &&
                listFilter !== 'today' &&
                listFilter !== 'upcoming' &&
                listFilter !== 'completed'
                  ? listFilter
                  : 'list_study';
              const cur = sharedConfigs[targetList];
              setShareMembersInput(cur ? cur.authorizedMembers.join(', ') : '');
              setShareModalOpen(true);
            }}
            style={styles.iconPill}
          >
            <Ionicons name="people-outline" size={18} color="#A855F7" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setVoiceModalOpen(true);
              setVoiceError(null);
              setVoiceListening(true);
              void voiceService
                .startListening({
                  onPartial: (p) => setVoiceDraft(normalizeVoiceTranscript(p)),
                })
                .then((res) => {
                  setVoiceListening(false);
                  if (res.text) setVoiceDraft(normalizeVoiceTranscript(res.text));
                })
                .catch((err: unknown) => {
                  setVoiceListening(false);
                  setVoiceError(err instanceof Error ? err.message : 'Microphone unavailable.');
                });
            }}
            style={styles.iconPill}
            accessibilityLabel="Voice add task"
          >
            <Ionicons name="mic-outline" size={18} color="#10B981" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setNewListModalOpen(true)} style={styles.iconPill}>
            <Ionicons name="folder-open-outline" size={18} color="#60A5FA" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Quick Capture Bar */}
      <View style={styles.quickCaptureBox}>
        <View style={styles.quickInputRow}>
          <TextInput
            ref={quickInputRef}
            style={styles.quickInput}
            value={quickInput}
            onChangeText={setQuickInput}
            placeholder='Add task (e.g. "Revise calculus tomorrow 4pm high #exam")'
            placeholderTextColor="#64748B"
            onSubmitEditing={() => void handleQuickAdd()}
            returnKeyType="done"
          />
          <TouchableOpacity
            style={styles.addCircle}
            onPress={() => void handleQuickAdd()}
            disabled={!quickInput.trim()}
          >
            <Ionicons name="add" size={22} color="#070A11" />
          </TouchableOpacity>
        </View>

        {/* Explicit NLP Interpretation Preview & Confirmation */}
        {parsedPreview && parsedPreview.hasInterpretation && (
          <View style={styles.nlpBar}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.nlpHeader}>
                NLP Preview ({parsedPreview.confidence} confidence):
              </Text>
              <Text style={styles.nlpDetails}>
                Title: &quot;{parsedPreview.cleanTitle}&quot;
                {parsedPreview.dueDateLabel ? ` · 📅 ${parsedPreview.dueDateLabel}` : ''}
                {parsedPreview.priority ? ` · ⚡ ${parsedPreview.priority.toUpperCase()}` : ''}
                {parsedPreview.estimatedMinutes ? ` · ⏱ ${parsedPreview.estimatedMinutes}m` : ''}
                {parsedPreview.recurrence ? ` · 🔁 ${parsedPreview.recurrence.frequency}` : ''}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.nlpToggle, applyNlp && styles.nlpToggleActive]}
              onPress={() => setApplyNlp((v) => !v)}
            >
              <Text style={[styles.nlpToggleText, applyNlp && { color: '#070A11' }]}>
                {applyNlp ? 'Confirm NLP' : 'Raw Text'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* View Switcher */}
      <View style={styles.viewTabs}>
        {(
          [
            { id: 'list', label: 'List', icon: 'format-list-bulleted' },
            { id: 'kanban', label: 'Kanban', icon: 'view-column-outline' },
            { id: 'matrix', label: 'Matrix', icon: 'grid' },
            { id: 'stats', label: 'Stats', icon: 'chart-box-outline' },
          ] as const
        ).map((tab) => {
          const active = viewMode === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.viewTab, active && styles.viewTabActive]}
              onPress={() => setViewMode(tab.id)}
            >
              <MaterialCommunityIcons
                name={tab.icon as any}
                size={15}
                color={active ? '#070A11' : '#94A3B8'}
              />
              <Text style={[styles.viewTabText, active && styles.viewTabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {viewMode === 'list' && (
        <>
          {(() => {
            const rank: Record<TaskPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
            const pending = tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');
            const nextUp = [...pending].sort((a, b) => (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2))[0];
            if (!nextUp) return null;
            return (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  marginHorizontal: 16,
                  marginBottom: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 14,
                  backgroundColor: hexToRgba(theme.primary, 0.14),
                  borderWidth: 1,
                  borderColor: hexToRgba(theme.primary, 0.35),
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.primary }}>
                    NEXT UP · {nextUp.priority.toUpperCase()}
                  </Text>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.textPrimary }} numberOfLines={1}>
                    {nextUp.title}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    void Haptics.selectionAsync();
                    router.push('/focus/pomodoro' as any);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: theme.primary,
                  }}
                >
                  <Ionicons name="play" size={12} color={theme.primaryText} />
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: theme.primaryText }}>
                    25m Focus
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })()}

          {tasks.length > 0 && (
            <>
              <TextInput
                style={styles.searchBar}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search tasks or #tags..."
                placeholderTextColor="#64748B"
              />
              <View style={styles.priorityFilterRow}>
                {(['all', 'urgent', 'high'] as const).map((pf) => (
                  <TouchableOpacity
                    key={pf}
                    style={[styles.filterChip, priorityFilter === pf && styles.filterChipActive]}
                    onPress={() => setPriorityFilter(pf)}
                  >
                    <Text style={[styles.filterText, priorityFilter === pf && styles.filterTextActive]}>
                      {pf === 'all' ? 'All Priorities' : pf.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterStrip}
                contentContainerStyle={styles.filterStripContent}
              >
                {[
                  { id: 'inbox', label: 'All Active' },
                  { id: 'today', label: 'Today' },
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'completed', label: 'Completed' },
                  ...lists.map((l) => ({ id: l.listId, label: l.title })),
                ].map((f) => {
                  const active = listFilter === f.id;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setListFilter(f.id)}
                    >
                      <Text style={[styles.filterText, active && styles.filterTextActive]}>
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          )}

          <ScrollView style={styles.listScrollOuter} contentContainerStyle={styles.listScroll}>
            {filteredTasks.length === 0 ? (
              <View style={styles.emptyBox}>
                <NinjaMascotStage mode="idle" size={124} transparent />
                <Text style={styles.emptyTitle}>
                  {tasks.length === 0 ? 'Add your first task' : 'Nothing in this view'}
                </Text>
                <Text style={styles.emptySub}>
                  {tasks.length === 0
                    ? 'Capture a goal or study item and Kage will keep you on track.'
                    : 'Try another filter or add a new task.'}
                </Text>
                <TouchableOpacity
                  style={styles.emptyCtaBtn}
                  onPress={() => {
                    if (tasks.length === 0) {
                      quickInputRef.current?.focus();
                    } else {
                      setSearchQuery('');
                      setPriorityFilter('all');
                      setListFilter('inbox');
                    }
                  }}
                >
                  <Ionicons
                    name={tasks.length === 0 ? 'add-circle-outline' : 'refresh-outline'}
                    size={16}
                    color="#070A11"
                  />
                  <Text style={styles.emptyCtaText}>
                    {tasks.length === 0 ? 'Add Task' : 'Show All Tasks'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              filteredTasks.map((t) => {
                const isOverdue = Boolean(
                  t.dueAtUtc &&
                    t.status !== 'completed' &&
                    new Date(t.dueAtUtc).getTime() < nowMs
                );
                return (
                  <View key={t.taskId} style={styles.taskCard}>
                    <TouchableOpacity
                      style={[
                        styles.checkBox,
                        { borderColor: PRIORITY_COLORS[t.priority] },
                        t.status === 'completed' && styles.checkBoxDone,
                      ]}
                      onPress={() => void handleToggleComplete(t.taskId)}
                    >
                      {t.status === 'completed' && (
                        <Ionicons name="checkmark" size={16} color="#070A11" />
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{ flex: 1 }}
                      onPress={() => router.push(`/lifeos/tasks/detail?id=${t.taskId}` as any)}
                    >
                      <Text
                        style={[
                          styles.taskTitle,
                          t.status === 'completed' && styles.taskTitleDone,
                        ]}
                      >
                        {t.title}
                      </Text>
                      <View style={styles.metaRow}>
                        {t.dueLocal && (
                          <Text style={[styles.metaTag, isOverdue && { color: '#EF4444' }]}>
                            {isOverdue ? 'Overdue · ' : ''}
                            {t.dueLocal}
                          </Text>
                        )}
                        {t.estimatedMinutes ? (
                          <Text style={styles.metaTag}>{t.estimatedMinutes}m</Text>
                        ) : null}
                        {t.recurrence && (
                          <Text style={[styles.metaTag, { color: '#818CF8' }]}>
                            🔁 {t.recurrence.frequency}
                          </Text>
                        )}
                        {(t.subtaskCount ?? 0) > 0 && (
                          <Text style={styles.metaTag}>
                            Subtasks {t.subtasksDone}/{t.subtaskCount}
                          </Text>
                        )}
                        {t.tags.map((tg) => (
                          <Text key={tg} style={[styles.metaTag, { color: '#06B6D4' }]}>
                            #{tg}
                          </Text>
                        ))}
                        {assignments[t.taskId] && (
                          <Text style={[styles.metaTag, { color: '#A855F7' }]}>
                            @{assignments[t.taskId]}
                          </Text>
                        )}
                        {t.verifierType && t.verifierType !== 'self' && (
                          <View style={styles.verifierTag}>
                            <Ionicons name="people" size={10} color="#00E699" />
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '700',
                                color:
                                  t.verificationStatus === 'rejected'
                                    ? '#EF4444'
                                    : t.verificationStatus === 'pending'
                                    ? '#F59E0B'
                                    : '#00E699',
                              }}
                            >
                              {t.verifierType.toUpperCase()}
                              {t.verificationStatus === 'pending'
                                ? ' (PENDING)'
                                : t.verificationStatus === 'verified'
                                ? ' (VERIFIED ✓)'
                                : t.verificationStatus === 'rejected'
                                ? ' (REJECTED)'
                                : ''}
                            </Text>
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>

                    <View style={styles.taskActions}>
                      {t.status !== 'completed' && (
                        <TouchableOpacity
                          style={styles.focusMiniBtn}
                          onPress={() =>
                            router.push(
                              `/focus/pomodoro?minutes=${t.estimatedMinutes || 25}&label=${encodeURIComponent(t.title)}` as any
                            )
                          }
                          accessibilityLabel={`Start focus timer for ${t.title}`}
                        >
                          <Ionicons name="play" size={15} color={theme.primary} style={{ marginLeft: 1 }} />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={styles.deleteMiniBtn}
                        onPress={() => void handleDelete(t.taskId)}
                        accessibilityLabel={`Delete ${t.title}`}
                      >
                        <Ionicons name="trash-outline" size={15} color="#E15B64" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </>
      )}

      {viewMode === 'kanban' && (
        <ScrollView horizontal contentContainerStyle={styles.kanbanContainer}>
          {(['inbox', 'planned', 'in_progress', 'completed'] as TaskStatus[]).map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            const nextMap: Record<TaskStatus, TaskStatus> = {
              inbox: 'planned',
              planned: 'in_progress',
              in_progress: 'completed',
              completed: 'inbox',
              cancelled: 'inbox',
            };
            const isWip = col === 'in_progress';
            const wipOver = isWip && colTasks.length > 3;
            return (
              <View key={col} style={styles.kanbanCol}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={[styles.kanbanColTitle, { marginBottom: 0 }]}>
                    {col.replace('_', ' ').toUpperCase()} ({colTasks.length})
                  </Text>
                  {isWip ? (
                    <View
                      style={{
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: wipOver ? 'rgba(239,68,68,0.18)' : hexToRgba(theme.primary, 0.16),
                      }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '800', color: wipOver ? '#EF4444' : theme.primary }}>
                        {colTasks.length}/3 WIP
                      </Text>
                    </View>
                  ) : null}
                </View>
                <ScrollView contentContainerStyle={{ gap: 8 }}>
                  {colTasks.map((t) => (
                    <View key={t.taskId} style={styles.kanbanCard}>
                      <TouchableOpacity
                        onPress={() => router.push(`/lifeos/tasks/detail?id=${t.taskId}` as any)}
                      >
                        <Text style={styles.kanbanTitle}>{t.title}</Text>
                        <Text style={{ color: PRIORITY_COLORS[t.priority], fontSize: 10, fontWeight: '800', marginTop: 4 }}>
                          {t.priority.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.kanbanMoveBtn}
                        onPress={() => void handleMoveStatus(t.taskId, nextMap[col])}
                      >
                        <Text style={styles.kanbanMoveText}>
                          Move → {nextMap[col].replace('_', ' ')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      )}

      {viewMode === 'matrix' && (
        <ScrollView contentContainerStyle={styles.matrixGrid}>
          {[
            {
              title: 'Q1: Urgent & Important',
              color: '#EF4444',
              targetPriority: 'urgent' as TaskPriority,
              items: activeTasks.filter((t) => t.priority === 'urgent'),
            },
            {
              title: 'Q2: Important (Schedule)',
              color: '#F59E0B',
              targetPriority: 'high' as TaskPriority,
              items: activeTasks.filter((t) => t.priority === 'high'),
            },
            {
              title: 'Q3: Normal / Delegate',
              color: '#10B981',
              targetPriority: 'normal' as TaskPriority,
              items: activeTasks.filter((t) => t.priority === 'normal'),
            },
            {
              title: 'Q4: Low / Defer',
              color: '#64748B',
              targetPriority: 'low' as TaskPriority,
              items: activeTasks.filter((t) => t.priority === 'low'),
            },
          ].map((quad) => (
            <View key={quad.title} style={[styles.quadCard, { borderColor: quad.color }]}>
              <Text style={[styles.quadTitle, { color: quad.color }]}>
                {quad.title} ({quad.items.length})
              </Text>
              {quad.items.length === 0 ? (
                <Text style={styles.emptySub}>Empty quadrant</Text>
              ) : (
                quad.items.map((t) => (
                  <View key={t.taskId} style={styles.quadItem}>
                    <TouchableOpacity
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}
                      onPress={() => void handleToggleComplete(t.taskId)}
                      onLongPress={() => router.push(`/lifeos/tasks/detail?id=${t.taskId}` as any)}
                    >
                      <Ionicons name="ellipse-outline" size={14} color={quad.color} />
                      <Text style={styles.quadItemText} numberOfLines={1}>
                        {t.title}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        const order: TaskPriority[] = ['urgent', 'high', 'normal', 'low'];
                        const nextP = order[(order.indexOf(t.priority) + 1) % order.length];
                        void updateTask(t.taskId, { priority: nextP }).then(refresh);
                      }}
                    >
                      <Ionicons name="swap-vertical-outline" size={16} color="#94A3B8" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          ))}
        </ScrollView>
      )}

      {viewMode === 'stats' && stats && (
        <ScrollView contentContainerStyle={styles.statsScroll}>
          <View style={styles.statsHero}>
            <Text style={styles.statsRate}>{stats.completionRatePercent}%</Text>
            <Text style={styles.statsSub}>Overall Task Completion Rate</Text>
          </View>
          <View style={styles.statsGrid}>
            {[
              { label: 'Active Backlog', val: stats.totalActive, color: '#60A5FA' },
              { label: 'Done Today', val: stats.completedToday, color: '#10B981' },
              { label: 'Done 7 Days', val: stats.completedThisWeek, color: '#818CF8' },
              { label: 'Overdue', val: stats.overdueCount, color: '#EF4444' },
            ].map((c) => (
              <View key={c.label} style={styles.statTile}>
                <Text style={[styles.statTileVal, { color: c.color }]}>{c.val}</Text>
                <Text style={styles.statTileLbl}>{c.label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.statsHero}>
            <Text style={[styles.statsSub, { marginBottom: 10, fontWeight: '800', color: '#F8FAFC' }]}>
              7-DAY COMPLETION TREND
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 90, width: '100%', justifyContent: 'space-around' }}>
              {stats.dailyCompletedCounts.map((pt, idx) => {
                const maxCnt = Math.max(1, ...stats.dailyCompletedCounts.map((x) => x.count));
                const h = Math.max(6, Math.round((pt.count / maxCnt) * 60));
                return (
                  <View key={`${pt.label}_${idx}`} style={{ alignItems: 'center', gap: 4 }}>
                    <Text style={{ color: '#94A3B8', fontSize: 10 }}>{pt.count}</Text>
                    <View style={{ width: 16, height: h, borderRadius: 6, backgroundColor: '#10B981' }} />
                    <Text style={{ color: '#64748B', fontSize: 10 }}>{pt.label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </ScrollView>
      )}

      {/* Voice Quick-Capture Modal */}
      <Modal
        visible={voiceModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          void voiceService.cancelListening();
          setVoiceListening(false);
          setVoiceModalOpen(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Voice Task Capture</Text>
            <Text style={styles.modalSub}>
              On-device speech recognition · zero audio retained. Say e.g. &quot;Submit report tomorrow 5pm high #work&quot;.
            </Text>
            <TouchableOpacity
              style={[
                styles.confirmBtn,
                {
                  backgroundColor: voiceListening ? '#EF4444' : '#0EA5E9',
                  flexDirection: 'row',
                  justifyContent: 'center',
                  gap: 8,
                },
              ]}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                if (voiceListening) {
                  void voiceService.stopListening();
                  setVoiceListening(false);
                  return;
                }
                setVoiceError(null);
                setVoiceListening(true);
                void voiceService
                  .startListening({
                    onPartial: (p) => setVoiceDraft(normalizeVoiceTranscript(p)),
                  })
                  .then((res) => {
                    setVoiceListening(false);
                    if (res.text) setVoiceDraft(normalizeVoiceTranscript(res.text));
                  })
                  .catch((err: unknown) => {
                    setVoiceListening(false);
                    setVoiceError(err instanceof Error ? err.message : 'Microphone unavailable.');
                  });
              }}
            >
              <Ionicons name={voiceListening ? 'stop-circle' : 'mic'} size={18} color="#070A11" />
              <Text style={styles.confirmBtnText}>
                {voiceListening ? 'Listening… Tap to Stop' : 'Tap to Speak Task'}
              </Text>
            </TouchableOpacity>
            {voiceError ? (
              <Text style={{ color: '#F87171', fontSize: 12 }}>{voiceError}</Text>
            ) : null}
            <TextInput
              style={styles.modalInput}
              value={voiceDraft}
              onChangeText={setVoiceDraft}
              placeholder="Speak or type task..."
              placeholderTextColor="#64748B"
              multiline
            />
            {voiceDraft.trim().length > 0 && (
              <Text style={{ color: '#38BDF8', fontSize: 11 }}>
                Parsed: {parseTaskNaturalLanguage(voiceDraft).cleanTitle}
                {parseTaskNaturalLanguage(voiceDraft).dueDateLabel
                  ? ` · ${parseTaskNaturalLanguage(voiceDraft).dueDateLabel}`
                  : ''}
                {parseTaskNaturalLanguage(voiceDraft).priority
                  ? ` · ${parseTaskNaturalLanguage(voiceDraft).priority?.toUpperCase()}`
                  : ''}
              </Text>
            )}
            <TouchableOpacity
              style={[styles.confirmBtn, !voiceDraft.trim() && { opacity: 0.5 }]}
              disabled={!voiceDraft.trim()}
              onPress={() => void handleQuickAdd(voiceDraft, 'voice')}
            >
              <Text style={styles.confirmBtnText}>Parse & Save Task</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                void voiceService.cancelListening();
                setVoiceListening(false);
                setVoiceModalOpen(false);
              }}
              style={styles.cancelLink}
            >
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* New List Modal */}
      <Modal visible={newListModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>New Project / List</Text>
            <TextInput
              style={styles.modalInput}
              value={newListName}
              onChangeText={setNewListName}
              placeholder="e.g. Exam Prep, Errands..."
              placeholderTextColor="#64748B"
            />
            <TouchableOpacity style={styles.confirmBtn} onPress={() => void handleCreateList()}>
              <Text style={styles.confirmBtnText}>Create List</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setNewListModalOpen(false)} style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Shared List Authorization Modal (FR-208) */}
      <Modal visible={shareModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Shared List & Collaboration</Text>
            <Text style={styles.modalSub}>
              Authorize members (e.g. Parent, Study Partner) to collaborate on this list. Open any task detail to assign owners.
            </Text>
            <TextInput
              style={styles.modalInput}
              value={shareMembersInput}
              onChangeText={setShareMembersInput}
              placeholder="Comma-separated names (e.g. Alex, Sensei)"
              placeholderTextColor="#64748B"
            />
            <TouchableOpacity
              style={styles.confirmBtn}
              onPress={() => {
                const targetList =
                  listFilter !== 'inbox' &&
                  listFilter !== 'today' &&
                  listFilter !== 'upcoming' &&
                  listFilter !== 'completed'
                    ? listFilter
                    : 'list_study';
                const members = shareMembersInput
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                void setSharedListConfig(targetList, {
                  isShared: members.length > 0,
                  authorizedMembers: members,
                  ownerRole: 'owner',
                }).then(() => {
                  setShareModalOpen(false);
                  refresh();
                });
              }}
            >
              <Text style={styles.confirmBtnText}>Save Collaboration Access</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShareModalOpen(false)} style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Fixed Bottom-Right Floating Kage Quick Chat */}
      <TaskKageChatFab
        tasks={tasks}
        onTasksChanged={() => {
          notifyLifeOSChanged();
          refresh();
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  iconBtn: { padding: 6 },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: { fontSize: 10, fontWeight: '800', color: theme.primary, letterSpacing: 1.4 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: theme.textPrimary },
  quickCaptureBox: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 8,
  },
  quickInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  quickInput: {
    flex: 1,
    backgroundColor: theme.surface,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: theme.textPrimary,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    fontSize: 14,
  },
  addCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nlpBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
    borderRadius: 12,
    padding: 10,
  },
  nlpHeader: { color: theme.primary, fontSize: 11, fontWeight: '800' },
  nlpDetails: { color: theme.textPrimary, fontSize: 11 },
  nlpToggle: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: theme.cardBorder,
  },
  nlpToggleActive: { backgroundColor: theme.primary },
  nlpToggleText: { color: theme.textSecondary, fontSize: 11, fontWeight: '800' },
  viewTabs: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  viewTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.surface,
  },
  viewTabActive: { backgroundColor: theme.primary },
  viewTabText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  viewTabTextActive: { color: theme.bg },
  searchBar: {
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: theme.surface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: theme.textPrimary,
    fontSize: 13,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  priorityFilterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  filterStrip: { flexGrow: 0, flexShrink: 0, maxHeight: 40, marginBottom: 6 },
  filterStripContent: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    minHeight: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterChipActive: { backgroundColor: theme.cardBorder, borderColor: theme.primary },
  filterText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700', includeFontPadding: false },
  filterTextActive: { color: theme.primary },
  listScrollOuter: { flex: 1 },
  listScroll: { paddingHorizontal: 16, paddingTop: 6, gap: 10, paddingBottom: 96 },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, paddingHorizontal: 24, gap: 10 },
  emptyTitle: { color: theme.textPrimary, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  emptySub: { color: theme.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: theme.primary,
  },
  emptyCtaText: { color: theme.primaryText, fontSize: 13, fontWeight: '800' },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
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
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxDone: { backgroundColor: theme.primary, borderColor: theme.primary },
  taskTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '700' },
  taskTitleDone: { textDecorationLine: 'line-through', color: theme.textMuted },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  metaTag: { color: theme.textSecondary, fontSize: 11, fontWeight: '600' },
  verifierTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: hexToRgba(theme.primary, 0.12),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  taskActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  focusMiniBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: hexToRgba(theme.primary, 0.28),
  },
  deleteMiniBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: hexToRgba('#EF4444', theme.isDark ? 0.16 : 0.08),
    borderWidth: 1,
    borderColor: hexToRgba('#EF4444', theme.isDark ? 0.28 : 0.18),
  },
  kanbanContainer: { padding: 16, gap: 12 },
  kanbanCol: {
    width: 240,
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  kanbanColTitle: { color: theme.primary, fontSize: 11, fontWeight: '800', marginBottom: 10 },
  kanbanCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 12,
    gap: 8,
  },
  kanbanTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  kanbanMoveBtn: {
    backgroundColor: theme.cardBorder,
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
  },
  kanbanMoveText: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  matrixGrid: { padding: 16, gap: 12 },
  quadCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    gap: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  quadTitle: { fontSize: 13, fontWeight: '900' },
  quadItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  quadItemText: { color: theme.textPrimary, fontSize: 13, fontWeight: '600', flex: 1 },
  statsScroll: { padding: 16, gap: 14 },
  statsHero: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  statsRate: { fontSize: 42, fontWeight: '800', fontVariant: ['tabular-nums'], color: theme.primary },
  statsSub: { color: theme.textSecondary, fontSize: 13, marginTop: 4 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  statTile: {
    width: '48%',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  statTileVal: { fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statTileLbl: { color: theme.textSecondary, fontSize: 12, fontWeight: '700', marginTop: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 12,
  },
  modalTitle: { color: theme.textPrimary, fontSize: 18, fontWeight: '900' },
  modalSub: { color: theme.textSecondary, fontSize: 12, lineHeight: 17 },
  modalInput: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    color: theme.textPrimary,
    borderWidth: 1,
    borderColor: '#334155',
    minHeight: 46,
  },
  confirmBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  confirmBtnText: { color: theme.bg, fontWeight: '900', fontSize: 14 },
  cancelLink: { alignItems: 'center', paddingVertical: 6 },
  cancelLinkText: { color: theme.textSecondary, fontSize: 13, fontWeight: '700' },
});

