import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { MountainGoalCard } from '../cozy-widgets/MountainGoalCard';
import { computeGoalPace } from '../../services/goals/goal-pace';
import type { GoalItem } from '../../services/goals/goal-types';

interface GoalDetailSheetProps {
  goal: GoalItem | null;
  habitNames?: Record<string, string>;
  taskNames?: Record<string, string>;
  challengeNames?: Record<string, string>;
  onClose: () => void;
  onEdit: (goal: GoalItem) => void;
  onTogglePause: (goalId: string) => void;
  onToggleMilestone: (goalId: string, milestoneId: string) => void;
  onCheckInNumber: (goalId: string, delta: number) => void;
  onSetBoss: (goalId: string) => void;
  onComplete: (goalId: string) => void;
  onDelete: (goalId: string) => void;
  onNavigateModule?: (route: string) => void;
}

export function GoalDetailSheet({
  goal,
  habitNames = {},
  taskNames = {},
  challengeNames = {},
  onClose,
  onEdit,
  onTogglePause,
  onToggleMilestone,
  onCheckInNumber,
  onSetBoss,
  onComplete,
  onDelete,
  onNavigateModule,
}: GoalDetailSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [customDelta, setCustomDelta] = useState('1');

  if (!goal) return null;
  const pace = computeGoalPace(goal);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>
                {goal.type === 'short-term' ? 'SHORT-TERM' : 'LONG-TERM'} · {goal.category.toUpperCase()}
              </Text>
              <Text style={styles.title}>{goal.title}</Text>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => {
                  onClose();
                  onEdit(goal);
                }}
              >
                <Ionicons name="pencil-outline" size={17} color={theme.primary} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <MountainGoalCard
              title={goal.title}
              whyText={goal.whyText}
              progress={goal.progress}
              daysLeft={pace.daysLeft}
              paceLabel={pace.label}
              paceColor={pace.color}
              milestoneCount={goal.milestones.length}
            />

            {pace.expectedPct !== null && goal.status !== 'completed' && (
              <View style={styles.paceCard}>
                <Text style={styles.paceHead}>PACE CHECK</Text>
                <Text style={styles.paceSub}>
                  You are at <Text style={{ color: theme.primary, fontWeight: '900' }}>{goal.progress}%</Text> · expected <Text style={{ fontWeight: '800' }}>{pace.expectedPct}%</Text> ({pace.daysLeft}d remaining)
                </Text>
              </View>
            )}

            {goal.measureType === 'milestones' ? (
              <View style={styles.section}>
                <Text style={styles.sectionLbl}>
                  MILESTONES ({goal.milestones.filter((m) => m.done).length}/{goal.milestones.length})
                </Text>
                {goal.milestones.length === 0 ? (
                  <Text style={styles.emptyNote}>No milestones added yet.</Text>
                ) : (
                  goal.milestones.map((m) => (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.msRow, m.done && styles.msRowDone]}
                      onPress={() => onToggleMilestone(goal.id, m.id)}
                    >
                      <Ionicons
                        name={m.done ? 'checkmark-circle' : 'ellipse-outline'}
                        size={20}
                        color={m.done ? theme.primary : theme.textMuted}
                      />
                      <Text
                        style={[
                          styles.msText,
                          m.done && { textDecorationLine: 'line-through', opacity: 0.6 },
                        ]}
                      >
                        {m.title}
                      </Text>
                    </TouchableOpacity>
                  ))
                )}
              </View>
            ) : (
              <View style={styles.section}>
                <Text style={styles.sectionLbl}>
                  PROGRESS ({goal.currentValue} / {goal.targetValue} {goal.unit || 'units'})
                </Text>
                <View style={styles.checkInRow}>
                  {[1, 5, 10].map((d) => (
                    <TouchableOpacity
                      key={d}
                      style={styles.deltaPill}
                      onPress={() => onCheckInNumber(goal.id, d)}
                    >
                      <Text style={styles.deltaText}>+{d}</Text>
                    </TouchableOpacity>
                  ))}
                  <TextInput
                    style={styles.customInput}
                    keyboardType="numeric"
                    value={customDelta}
                    onChangeText={setCustomDelta}
                    placeholder="Qty"
                    placeholderTextColor={theme.textMuted}
                  />
                  <TouchableOpacity
                    style={styles.addBtn}
                    onPress={() => {
                      const val = parseFloat(customDelta);
                      if (Number.isFinite(val) && val > 0) onCheckInNumber(goal.id, val);
                    }}
                  >
                    <Text style={styles.addBtnText}>Log</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {(goal.linkedHabits.length > 0 ||
              goal.linkedTasks.length > 0 ||
              (goal.linkedChallenges?.length ?? 0) > 0) && (
              <View style={styles.section}>
                <Text style={styles.sectionLbl}>LINKED ITEMS</Text>
                <View style={styles.linkedWrap}>
                  {goal.linkedHabits.map((id) => (
                    <TouchableOpacity
                      key={`h_${id}`}
                      style={styles.linkedPill}
                      onPress={() => {
                        onClose();
                        onNavigateModule?.('/habits');
                      }}
                    >
                      <Ionicons name="repeat-outline" size={12} color={theme.primary} />
                      <Text style={styles.linkedText} numberOfLines={1}>
                        {habitNames[id] ?? 'Habit'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {goal.linkedTasks.map((id) => (
                    <TouchableOpacity
                      key={`t_${id}`}
                      style={styles.linkedPill}
                      onPress={() => {
                        onClose();
                        onNavigateModule?.('/lifeos/tasks');
                      }}
                    >
                      <Ionicons name="checkbox-outline" size={12} color="#0EA5E9" />
                      <Text style={styles.linkedText} numberOfLines={1}>
                        {taskNames[id] ?? 'Task'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {(goal.linkedChallenges ?? []).map((id) => (
                    <TouchableOpacity
                      key={`c_${id}`}
                      style={styles.linkedPill}
                      onPress={() => {
                        onClose();
                        onNavigateModule?.('/(tabs)/challenges');
                      }}
                    >
                      <Ionicons name="flame-outline" size={12} color="#F59E0B" />
                      <Text style={styles.linkedText} numberOfLines={1}>
                        {challengeNames[id] ?? 'Challenge'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.actionsRow}>
              {goal.status !== 'completed' && (
                <TouchableOpacity
                  style={styles.secBtn}
                  onPress={() => onTogglePause(goal.id)}
                >
                  <Ionicons
                    name={goal.status === 'paused' ? 'play-outline' : 'pause-outline'}
                    size={16}
                    color={goal.status === 'paused' ? theme.primary : '#E09F3E'}
                  />
                  <Text
                    style={[
                      styles.secBtnText,
                      { color: goal.status === 'paused' ? theme.primary : '#E09F3E' },
                    ]}
                  >
                    {goal.status === 'paused' ? 'Resume' : 'Pause'}
                  </Text>
                </TouchableOpacity>
              )}
              {!goal.isActiveBoss && goal.status !== 'completed' && (
                <TouchableOpacity style={styles.secBtn} onPress={() => onSetBoss(goal.id)}>
                  <Ionicons name="flag-outline" size={16} color={theme.primary} />
                  <Text style={[styles.secBtnText, { color: theme.primary }]}>Boss</Text>
                </TouchableOpacity>
              )}
              {goal.status !== 'completed' && (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => {
                    onComplete(goal.id);
                    onClose();
                  }}
                >
                  <Ionicons name="checkmark-done" size={17} color={theme.primaryText} />
                  <Text style={styles.primaryBtnText}>Complete</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.delBtn}
                onPress={() => {
                  onDelete(goal.id);
                  onClose();
                }}
              >
                <Ionicons name="trash-outline" size={17} color="#E15B64" />
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 28,
      maxHeight: '88%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    kicker: { fontSize: 9.5, fontWeight: '800', color: theme.primary, letterSpacing: 1.2 },
    title: { fontSize: 19, fontWeight: '900', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    linkedWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    linkedPill: {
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
    linkedText: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary, maxWidth: 140 },
    body: { gap: 12, paddingBottom: 16 },
    paceCard: {
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
      gap: 3,
    },
    paceHead: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    paceSub: { fontSize: 13, color: theme.textSecondary },
    section: { gap: 8 },
    sectionLbl: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: theme.textMuted },
    emptyNote: { fontSize: 12.5, color: theme.textMuted },
    msRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    msRowDone: { borderColor: hexToRgba(theme.primary, 0.35) },
    msText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: theme.textPrimary },
    checkInRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    deltaPill: {
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    deltaText: { fontSize: 12.5, fontWeight: '900', color: theme.primary },
    customInput: {
      flex: 1,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 8,
      textAlign: 'center',
      fontSize: 13,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    addBtn: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    addBtnText: { fontSize: 12.5, fontWeight: '900', color: theme.primaryText },
    actionsRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
    secBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    secBtnText: { fontSize: 13, fontWeight: '800' },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 12,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    primaryBtnText: { fontSize: 13.5, fontWeight: '900', color: theme.primaryText },
    delBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: hexToRgba('#EF4444', theme.isDark ? 0.16 : 0.08),
      borderWidth: 1,
      borderColor: hexToRgba('#EF4444', 0.25),
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
