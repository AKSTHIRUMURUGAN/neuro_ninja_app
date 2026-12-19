import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { goalService } from '../../../services/goals/goal-service';
import type {
  GoalItem,
  GoalCategory,
  GoalType,
  GoalMeasureType,
  GoalMilestone,
} from '../../../services/goals/goal-types';
import { getHabits, type HabitItemV3 } from '../../../services/habits/habit-service';
import { usePersonalityLanguage } from '../../../context/language-context';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { MountainGoalCard } from '../../../components/cozy-widgets/MountainGoalCard';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const CATEGORIES: { label: string; value: GoalCategory | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Personal', value: 'personal' },
  { label: 'Career', value: 'career' },
  { label: 'Health', value: 'health' },
  { label: 'Education', value: 'education' },
  { label: 'Financial', value: 'financial' },
];

export default function GoalsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { tPersona } = usePersonalityLanguage();
  const { showToast } = useNinjaAlert();
  const router = useRouter();
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [habits, setHabits] = useState<HabitItemV3[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCat, setSelectedCat] = useState<GoalCategory | 'all'>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Form state
  const [newTitle, setNewTitle] = useState('');
  const [newWhy, setNewWhy] = useState('');
  const [newMeasureType, setNewMeasureType] = useState<GoalMeasureType>('milestones');
  const [newTargetValue, setNewTargetValue] = useState('100');
  const [newUnit, setNewUnit] = useState('sessions');
  const [newMilestoneInput, setNewMilestoneInput] = useState('');
  const [newMilestones, setNewMilestones] = useState<GoalMilestone[]>([]);
  const [newLinkedHabits, setNewLinkedHabits] = useState<string[]>([]);
  const [newSetAsBoss, setNewSetAsBoss] = useState(true);
  const [newType, setNewType] = useState<GoalType>('short-term');
  const [newCat, setNewCat] = useState<GoalCategory>('personal');
  const [newTargetDays, setNewTargetDays] = useState('30');

  const loadGoals = useCallback(async () => {
    try {
      const data = await goalService.getGoals(
        selectedCat !== 'all' ? { category: selectedCat } : undefined
      );
      setGoals(data);
    } catch (e) {
      console.error('[GoalsScreen] load error:', e);
    } finally {
      setLoading(false);
    }
  }, [selectedCat]);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      goalService.getGoals(selectedCat !== 'all' ? { category: selectedCat } : undefined),
      getHabits(),
    ])
      .then(([data, habitRows]) => {
        if (isMounted) {
          setGoals(data);
          setHabits(habitRows);
          setLoading(false);
        }
      })
      .catch(e => {
        console.error('[GoalsScreen] load error:', e);
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedCat]);

  const handleAddMilestoneDraft = () => {
    const t = newMilestoneInput.trim();
    if (!t) return;
    setNewMilestones((prev) => [
      ...prev,
      { id: `ms_${Date.now()}_${prev.length}`, title: t, done: false },
    ]);
    setNewMilestoneInput('');
  };

  const handleCreate = async () => {
    if (!newTitle.trim()) {
      Alert.alert('Required', 'Please enter a goal title.');
      return;
    }
    if (!newWhy.trim()) {
      Alert.alert('Required', 'Please enter why this goal matters to you.');
      return;
    }

    const days = parseInt(newTargetDays, 10) || 30;
    const targetDate = new Date(Date.now() + days * 86400000).toISOString().split('T')[0];

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await goalService.createGoal({
      title: newTitle.trim(),
      whyText: newWhy.trim(),
      measureType: newMeasureType,
      targetValue: newMeasureType === 'number' ? Math.max(1, parseInt(newTargetValue, 10) || 100) : undefined,
      unit: newMeasureType === 'number' ? newUnit.trim() || 'times' : undefined,
      milestones: newMeasureType === 'milestones' ? newMilestones : [],
      linkedHabits: newLinkedHabits,
      isActiveBoss: newSetAsBoss,
      type: newType,
      category: newCat,
      targetDate,
      coinReward: newType === 'long-term' ? 300 : 150,
      xpReward: newType === 'long-term' ? 600 : 300,
    });

    setNewTitle('');
    setNewWhy('');
    setNewMilestones([]);
    setNewLinkedHabits([]);
    setShowCreateModal(false);
    loadGoals();
  };

  const handleStepProgress = async (goal: GoalItem) => {
    if (goal.status === 'completed') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const nextProgress = Math.min(100, goal.progress + 25);
    await goalService.updateGoalProgress(goal.id, nextProgress);

    if (nextProgress >= 100) {
      Alert.alert(
        '🎯 Goal Accomplished!',
        `Congratulations! You earned +${goal.coinReward} Focus Coins & +${goal.xpReward} Karma XP!`
      );
    }
    loadGoals();
  };

  const completedCount = goals.filter(g => g.status === 'completed').length;
  const overallAvg =
    goals.length > 0
      ? Math.round(goals.reduce((acc, curr) => acc + curr.progress, 0) / goals.length)
      : 0;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Goals & Objectives</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setShowCreateModal(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="add" size={22} color="#070A11" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Metric Progress Hero */}
        <View style={styles.heroCard}>
          <View style={styles.heroLeft}>
            <Text style={styles.heroBadge}>STRATEGIC OKR</Text>
            <Text style={styles.heroHeadline}>
              {completedCount} of {goals.length} Goals Complete
            </Text>
            <Text style={styles.heroSub}>Average completion momentum at {overallAvg}%</Text>
          </View>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillVal}>{overallAvg}%</Text>
          </View>
        </View>

        {/* Category Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {CATEGORIES.map(cat => {
            const active = selectedCat === cat.value;
            return (
              <TouchableOpacity
                key={cat.value}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setSelectedCat(cat.value)}
                activeOpacity={0.7}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Goal Items List */}
        {goals.length > 0 && (
          <MountainGoalCard
            title={goals[0].title}
            whyText={goals[0].whyText}
            progress={goals[0].progress}
          />
        )}
        {goals.map(goal => {
          const isDone = goal.status === 'completed';
          const doneMs = goal.milestones.filter(m => m.done).length;
          const countLabel =
            goal.measureType === 'number'
              ? `${Math.round(goal.currentValue)} / ${Math.round(goal.targetValue)} ${goal.unit || 'done'}`
              : goal.milestones.length > 0
                ? `${doneMs} / ${goal.milestones.length} milestones`
                : `${goal.progress}%`;

          return (
            <View key={goal.id} style={[styles.goalCard, isDone && styles.goalCardDone]}>
              <View style={styles.goalTopRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={styles.catBadge}>
                    <Text style={styles.catText}>{goal.category.toUpperCase()}</Text>
                  </View>
                  {goal.isActiveBoss && (
                    <View style={[styles.catBadge, { backgroundColor: `${theme.danger}22` }]}>
                      <Text style={[styles.catText, { color: theme.danger }]}>BOSS QUEST</Text>
                    </View>
                  )}
                </View>
                <View style={styles.rewardPill}>
                  <Text style={styles.rewardText}>+{goal.coinReward} Coins</Text>
                </View>
              </View>

              <Text style={[styles.goalTitle, isDone && styles.goalTitleDone]}>{goal.title}</Text>
              <Text style={styles.goalWhy}>
                {goal.whyText || 'Keep showing up for your future self.'}
              </Text>

              {goal.milestones.length > 0 && (
                <View style={{ gap: 6, marginBottom: 12 }}>
                  {goal.milestones.map(ms => (
                    <TouchableOpacity
                      key={ms.id}
                      activeOpacity={0.75}
                      onPress={async () => {
                        await Haptics.selectionAsync().catch(() => {});
                        const res = await goalService.toggleMilestone(goal.id, ms.id);
                        if (goal.isActiveBoss && res.damageDealt > 0) {
                          showToast({
                            title: 'Boss Damaged!',
                            message: tPersona('toast.goal_boss_hit', { count: res.damageDealt }),
                            type: 'success',
                            icon: 'sword-cross',
                          });
                        }
                        await loadGoals();
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                    >
                      <Ionicons
                        name={ms.done ? 'checkbox' : 'square-outline'}
                        size={18}
                        color={ms.done ? theme.primary : theme.textMuted}
                      />
                      <Text
                        style={{
                          fontSize: 13,
                          color: ms.done ? theme.textMuted : theme.textPrimary,
                          textDecorationLine: ms.done ? 'line-through' : 'none',
                          flex: 1,
                        }}
                      >
                        {ms.title}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Progress Bar */}
              <View style={styles.progressContainer}>
                <View style={styles.progressLabelRow}>
                  <Text style={styles.progressLabel}>PROGRESS</Text>
                  <Text style={styles.progressVal}>{countLabel}</Text>
                </View>
                <View style={styles.progressBarTrack}>
                  <View style={[styles.progressBarFill, { width: `${goal.progress}%` }]} />
                </View>
              </View>

              {/* Bottom Target Date & Action */}
              <View style={styles.goalBottomRow}>
                <View style={styles.targetDateBox}>
                  <Ionicons name="calendar-outline" size={14} color={theme.textMuted} />
                  <Text style={styles.targetDateText}>
                    {goal.targetDate || 'Continuous'}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {!goal.isActiveBoss && !isDone && (
                    <TouchableOpacity
                      onPress={async () => {
                        await goalService.setActiveBossGoal(goal.id);
                        await loadGoals();
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: theme.cardBorder,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary }}>
                        Set Boss
                      </Text>
                    </TouchableOpacity>
                  )}

                  {!isDone ? (
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={async () => {
                        if (goal.measureType === 'number') {
                          const res = await goalService.incrementNumericProgress(goal.id, 1);
                          if (goal.isActiveBoss && res.damageDealt > 0) {
                            showToast({
                              title: 'Boss Damaged!',
                              message: tPersona('toast.goal_boss_hit', { count: res.damageDealt }),
                              type: 'success',
                              icon: 'sword-cross',
                            });
                          }
                          await loadGoals();
                        } else {
                          await handleStepProgress(goal);
                        }
                      }}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="flash" size={14} color={theme.bg} style={{ marginRight: 4 }} />
                      <Text style={styles.stepBtnText}>
                        {goal.measureType === 'number' ? '+1 Log' : '+25% Step'}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.completedBadge}>
                      <Ionicons name="checkmark-circle" size={16} color={theme.primary} />
                      <Text style={styles.completedText}>Completed</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>
          );
        })}

        {goals.length === 0 && !loading && (
          <View style={styles.emptyBox}>
            <Ionicons name="flag-outline" size={48} color="#334155" />
            <Text style={styles.emptyTitle}>No goals found</Text>
            <Text style={styles.emptySub}>Set your first ambitious objective to conquer!</Text>
          </View>
        )}
      </ScrollView>

      {/* Create Goal Modal */}
      <Modal visible={showCreateModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Set New Objective</Text>

            <Text style={styles.inputLabel}>GOAL TITLE</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Meditate 100 times"
              placeholderTextColor={theme.textMuted}
              value={newTitle}
              onChangeText={setNewTitle}
            />

            <Text style={styles.inputLabel}>WHY IT MATTERS (REQUIRED)</Text>
            <TextInput
              style={[styles.input, { height: 66 }]}
              placeholder="Why do you really want this?"
              placeholderTextColor={theme.textMuted}
              multiline
              value={newWhy}
              onChangeText={setNewWhy}
            />

            <Text style={styles.inputLabel}>MEASURE TYPE</Text>
            <View style={[styles.pillRow, { marginBottom: 10 }]}>
              <TouchableOpacity
                style={[styles.smallPill, newMeasureType === 'milestones' && styles.smallPillActive]}
                onPress={() => setNewMeasureType('milestones')}
              >
                <Text style={[styles.pillText, newMeasureType === 'milestones' && styles.pillTextActive]}>
                  Milestones
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.smallPill, newMeasureType === 'number' && styles.smallPillActive]}
                onPress={() => setNewMeasureType('number')}
              >
                <Text style={[styles.pillText, newMeasureType === 'number' && styles.pillTextActive]}>
                  Number Target
                </Text>
              </TouchableOpacity>
            </View>

            {newMeasureType === 'milestones' ? (
              <View style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    placeholder="Add a small step..."
                    placeholderTextColor={theme.textMuted}
                    value={newMilestoneInput}
                    onChangeText={setNewMilestoneInput}
                    onSubmitEditing={handleAddMilestoneDraft}
                  />
                  <TouchableOpacity
                    onPress={handleAddMilestoneDraft}
                    style={[styles.stepBtn, { borderRadius: 12, paddingHorizontal: 14 }]}
                  >
                    <Text style={styles.stepBtnText}>Add</Text>
                  </TouchableOpacity>
                </View>
                {newMilestones.length > 0 && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {newMilestones.map(m => (
                      <TouchableOpacity
                        key={m.id}
                        onPress={() => setNewMilestones(prev => prev.filter(x => x.id !== m.id))}
                        style={[styles.smallPill, { flex: undefined, paddingHorizontal: 10 }]}
                      >
                        <Text style={styles.pillText}>{m.title} ×</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            ) : (
              <View style={[styles.rowInputs, { marginBottom: 8 }]}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="Target (e.g. 100)"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="numeric"
                  value={newTargetValue}
                  onChangeText={setNewTargetValue}
                />
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="Unit (e.g. sessions)"
                  placeholderTextColor={theme.textMuted}
                  value={newUnit}
                  onChangeText={setNewUnit}
                />
              </View>
            )}

            {habits.length > 0 && (
              <View style={{ marginBottom: 10 }}>
                <Text style={styles.inputLabel}>LINK HABITS (AUTO-PROGRESS)</Text>
                <View style={[styles.pillRow, { flexWrap: 'wrap' }]}>
                  {habits.slice(0, 8).map(h => {
                    const linked = newLinkedHabits.includes(h.id);
                    return (
                      <TouchableOpacity
                        key={h.id}
                        style={[
                          styles.smallPill,
                          linked && styles.smallPillActive,
                          { flex: undefined, paddingHorizontal: 10 },
                        ]}
                        onPress={() =>
                          setNewLinkedHabits(prev =>
                            linked ? prev.filter(id => id !== h.id) : [...prev, h.id]
                          )
                        }
                      >
                        <Text style={[styles.pillText, linked && styles.pillTextActive]}>
                          {h.title}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <TouchableOpacity
              onPress={() => setNewSetAsBoss(v => !v)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}
            >
              <Ionicons
                name={newSetAsBoss ? 'checkbox' : 'square-outline'}
                size={20}
                color={newSetAsBoss ? theme.primary : theme.textMuted}
              />
              <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary }}>
                Set as Dojo Boss Quest
              </Text>
            </TouchableOpacity>

            <Text style={styles.inputLabel}>CATEGORY</Text>
            <View style={[styles.pillRow, { flexWrap: 'wrap' }]}>
              {(['personal', 'career', 'health', 'education', 'financial'] as GoalCategory[]).map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.smallPill, newCat === cat && styles.smallPillActive, { flex: undefined, minWidth: 70, paddingHorizontal: 10 }]}
                  onPress={() => setNewCat(cat)}
                >
                  <Text style={[styles.pillText, newCat === cat && styles.pillTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.rowInputs}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>TIMEFRAME</Text>
                <View style={styles.pillRow}>
                  <TouchableOpacity
                    style={[styles.smallPill, newType === 'short-term' && styles.smallPillActive]}
                    onPress={() => setNewType('short-term')}
                  >
                    <Text style={[styles.pillText, newType === 'short-term' && styles.pillTextActive]}>
                      Short-Term
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.smallPill, newType === 'long-term' && styles.smallPillActive]}
                    onPress={() => setNewType('long-term')}
                  >
                    <Text style={[styles.pillText, newType === 'long-term' && styles.pillTextActive]}>
                      Long-Term
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={{ width: 100 }}>
                <Text style={styles.inputLabel}>DAYS TARGET</Text>
                <TextInput
                  style={styles.input}
                  placeholder="30"
                  keyboardType="numeric"
                  placeholderTextColor="#64748B"
                  value={newTargetDays}
                  onChangeText={setNewTargetDays}
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowCreateModal(false)}
                activeOpacity={0.7}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.createBtn} onPress={handleCreate} activeOpacity={0.8}>
                <Text style={styles.createText}>Create Goal</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: theme.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 60,
  },
  heroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.25)',
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  heroLeft: {
    flex: 1,
  },
  heroBadge: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  heroHeadline: {
    color: theme.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  heroSub: {
    color: theme.textSecondary,
    fontSize: 12,
  },
  heroPill: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: theme.primarySoft,
    borderWidth: 2,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  heroPillVal: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: '900',
  },
  filterRow: {
    gap: 8,
    marginBottom: 20,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  filterChipActive: {
    backgroundColor: theme.primarySoft,
    borderColor: theme.primary,
  },
  filterText: {
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTextActive: {
    color: theme.primary,
    fontWeight: '700',
  },
  goalCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 16,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  goalCardDone: {
    borderColor: theme.primaryGlow,
    opacity: 0.85,
  },
  goalTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  catBadge: {
    backgroundColor: 'rgba(129, 140, 248, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  catText: {
    color: '#818CF8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  rewardPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  rewardText: {
    color: theme.warning,
    fontSize: 11,
    fontWeight: '800',
  },
  goalTitle: {
    color: theme.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 22,
    marginBottom: 4,
  },
  goalTitleDone: {
    textDecorationLine: 'line-through',
    color: theme.textSecondary,
  },
  goalWhy: {
    color: theme.textSecondary,
    fontSize: 13,
    fontStyle: 'italic',
    lineHeight: 18,
    marginBottom: 12,
  },
  goalDesc: {
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  progressContainer: {
    marginBottom: 14,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  progressVal: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  progressBarTrack: {
    height: 10,
    backgroundColor: theme.bg,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: theme.primary,
    borderRadius: 999,
  },
  goalBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.04)',
  },
  targetDateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  targetDateText: {
    color: theme.textMuted,
    fontSize: 12,
  },
  stepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  stepBtnText: {
    color: theme.bg,
    fontSize: 12,
    fontWeight: '800',
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  completedText: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyBox: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
  },
  emptySub: {
    color: theme.textMuted,
    fontSize: 13,
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 10, 17, 0.85)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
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
  modalTitle: {
    color: theme.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 18,
  },
  inputLabel: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    backgroundColor: theme.bg,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: theme.textPrimary,
    fontSize: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 16,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 12,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 16,
  },
  smallPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.bg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  smallPillActive: {
    borderColor: theme.primary,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
  },
  pillText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  pillTextActive: {
    color: theme.primary,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
  },
  cancelText: {
    color: theme.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  createBtn: {
    flex: 1.5,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: theme.primary,
    alignItems: 'center',
  },
  createText: {
    color: theme.bg,
    fontSize: 14,
    fontWeight: '800',
  },
});
