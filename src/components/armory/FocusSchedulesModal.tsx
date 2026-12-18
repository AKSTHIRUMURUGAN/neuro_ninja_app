import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { WheelTimePicker } from '../alarms/WheelTimePicker';
import {
  FocusScheduleRule,
  getFocusSchedules,
  upsertFocusSchedule,
  deleteFocusSchedule,
  isScheduleActiveNow,
  syncActiveFocusSchedules,
} from '../../services/blocker/focus-schedule-service';
import { NinjaPalette } from '../../constants/theme';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface FocusSchedulesModalProps {
  visible: boolean;
  onClose: () => void;
  defaultPackages: string[];
}

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function parseTime(hhmm: string): { h: number; m: number } {
  const [hStr, mStr] = hhmm.split(':');
  return {
    h: Math.max(0, Math.min(23, parseInt(hStr || '9', 10) || 0)),
    m: Math.max(0, Math.min(59, parseInt(mStr || '0', 10) || 0)),
  };
}

function fmtTime(h: number, m: number): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function format12h(hhmm: string): string {
  const { h, m } = parseTime(hhmm);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function FocusSchedulesModal({
  visible,
  onClose,
  defaultPackages,
}: FocusSchedulesModalProps) {
  const styles = useThemedStyles(createStyles);
  const [schedules, setSchedules] = useState<FocusScheduleRule[]>([]);
  const [editing, setEditing] = useState<FocusScheduleRule | null>(null);
  const [pickingSide, setPickingSide] = useState<'start' | 'end'>('start');

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void getFocusSchedules().then((list) => {
      if (active) {
        setSchedules(list);
        setEditing(null);
      }
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const handleToggle = async (rule: FocusScheduleRule) => {
    const updated = { ...rule, isEnabled: !rule.isEnabled };
    const next = await upsertFocusSchedule(updated);
    setSchedules(next);
    await syncActiveFocusSchedules(defaultPackages);
  };

  const handleCreateNew = () => {
    setEditing({
      id: `sched_${Date.now()}`,
      name: 'Deep Focus Block',
      days: [1, 2, 3, 4, 5],
      startTime: '09:00',
      endTime: '12:00',
      packages: [],
      strictMode: false,
      isEnabled: true,
    });
    setPickingSide('start');
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const cleaned: FocusScheduleRule = {
      ...editing,
      name: editing.name.trim() || 'Focus Schedule',
    };
    const next = await upsertFocusSchedule(cleaned);
    setSchedules(next);
    setEditing(null);
    await syncActiveFocusSchedules(defaultPackages);
  };

  const handleDelete = async (id: string) => {
    const next = await deleteFocusSchedule(id);
    setSchedules(next);
    if (editing?.id === id) setEditing(null);
  };

  const toggleDay = (dayIdx: number) => {
    if (!editing) return;
    const has = editing.days.includes(dayIdx);
    const days = has
      ? editing.days.filter((d) => d !== dayIdx)
      : [...editing.days, dayIdx].sort((a, b) => a - b);
    setEditing({ ...editing, days });
  };

  const activeTime = editing
    ? parseTime(pickingSide === 'start' ? editing.startTime : editing.endTime)
    : { h: 9, m: 0 };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.topRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="calendar-clock" size={20} color="#10B981" />
              <Text style={styles.title}>
                {editing ? 'Edit Focus Schedule' : 'Recurring Focus Schedules'}
              </Text>
            </View>
            <TouchableOpacity onPress={editing ? () => setEditing(null) : onClose}>
              <Ionicons name={editing ? 'arrow-back' : 'close'} size={22} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {editing ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
              <Text style={styles.fieldLabel}>SCHEDULE NAME</Text>
              <TextInput
                value={editing.name}
                onChangeText={(name) => setEditing({ ...editing, name })}
                placeholder="e.g. Work / Study Hours"
                placeholderTextColor="#64748B"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>REPEAT DAYS</Text>
              <View style={styles.daysRow}>
                {DAY_LABELS.map((lbl, idx) => {
                  const selected = editing.days.includes(idx);
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[styles.dayChip, selected && styles.dayChipActive]}
                      onPress={() => toggleDay(idx)}
                    >
                      <Text style={[styles.dayChipText, selected && styles.dayChipTextActive]}>
                        {lbl}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>TIME WINDOW</Text>
              <View style={styles.timeTabsRow}>
                <TouchableOpacity
                  style={[styles.timeTab, pickingSide === 'start' && styles.timeTabActive]}
                  onPress={() => setPickingSide('start')}
                >
                  <Text style={styles.timeTabLabel}>Starts</Text>
                  <Text style={styles.timeTabValue}>{format12h(editing.startTime)}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.timeTab, pickingSide === 'end' && styles.timeTabActive]}
                  onPress={() => setPickingSide('end')}
                >
                  <Text style={styles.timeTabLabel}>Ends</Text>
                  <Text style={styles.timeTabValue}>{format12h(editing.endTime)}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.pickerWrap}>
                <WheelTimePicker
                  hour24={activeTime.h}
                  minute={activeTime.m}
                  onChange={(h, m) => {
                    const nextVal = fmtTime(h, m);
                    setEditing(
                      pickingSide === 'start'
                        ? { ...editing, startTime: nextVal }
                        : { ...editing, endTime: nextVal }
                    );
                  }}
                />
              </View>

              <View style={styles.strictRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.strictTitle}>Strict Shield Lock</Text>
                  <Text style={styles.strictSub}>
                    Locks all sealed apps during this window without skip passes
                  </Text>
                </View>
                <Switch
                  value={editing.strictMode}
                  onValueChange={(strictMode) => setEditing({ ...editing, strictMode })}
                  trackColor={{ false: '#334155', true: 'rgba(16,185,129,0.45)' }}
                  thumbColor={editing.strictMode ? '#10B981' : '#94A3B8'}
                />
              </View>

              <TouchableOpacity style={styles.saveBtn} onPress={() => void handleSaveEdit()}>
                <Text style={styles.saveBtnText}>Save Schedule</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : (
            <>
              <Text style={styles.subtitle}>
                Auto-engage Focus Shield on recurring days & times — just like Regain & Opal.
              </Text>
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
                {schedules.map((rule) => {
                  const activeNow = isScheduleActiveNow(rule);
                  return (
                    <TouchableOpacity
                      key={rule.id}
                      style={[styles.ruleCard, activeNow && styles.ruleCardActive]}
                      activeOpacity={0.8}
                      onPress={() => setEditing(rule)}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.ruleName}>{rule.name}</Text>
                          {activeNow && (
                            <View style={styles.livePill}>
                              <Text style={styles.livePillText}>ACTIVE NOW</Text>
                            </View>
                          )}
                          {rule.strictMode && (
                            <MaterialCommunityIcons name="lock" size={13} color="#F59E0B" />
                          )}
                        </View>
                        <Text style={styles.ruleMeta}>
                          {format12h(rule.startTime)} – {format12h(rule.endTime)} ·{' '}
                          {rule.days.length === 7
                            ? 'Every day'
                            : rule.days.map((d) => DAY_LABELS[d]).join(' ')}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <TouchableOpacity
                          onPress={() => void handleDelete(rule.id)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <MaterialCommunityIcons name="trash-can-outline" size={18} color="#64748B" />
                        </TouchableOpacity>
                        <Switch
                          value={rule.isEnabled}
                          onValueChange={() => void handleToggle(rule)}
                          trackColor={{ false: '#334155', true: 'rgba(16,185,129,0.45)' }}
                          thumbColor={rule.isEnabled ? '#10B981' : '#94A3B8'}
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TouchableOpacity style={styles.addBtn} onPress={handleCreateNew}>
                <Ionicons name="add-circle" size={18} color="#070A11" />
                <Text style={styles.addBtnText}>Create Focus Schedule</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.tabBarBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    maxHeight: '88%',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  title: {
    color: theme.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  subtitle: {
    color: theme.textSecondary,
    fontSize: 12,
    marginBottom: 14,
  },
  ruleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111A2E',
    borderRadius: 20,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  ruleCardActive: {
    borderColor: 'rgba(16, 185, 129, 0.5)',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  ruleName: {
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  ruleMeta: {
    color: theme.textSecondary,
    fontSize: 11.5,
    marginTop: 4,
  },
  livePill: {
    backgroundColor: 'rgba(16,185,129,0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  livePillText: {
    color: theme.primary,
    fontSize: 9,
    fontWeight: '900',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 12,
  },
  addBtnText: {
    color: theme.bg,
    fontWeight: '900',
    fontSize: 14,
  },
  fieldLabel: {
    color: theme.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#111A2E',
    color: theme.textPrimary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayChip: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#111A2E',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  dayChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderColor: theme.primary,
  },
  dayChipText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '800',
  },
  dayChipTextActive: {
    color: theme.primary,
  },
  timeTabsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timeTab: {
    flex: 1,
    backgroundColor: '#111A2E',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  timeTabActive: {
    borderColor: theme.primary,
    backgroundColor: theme.primarySoft,
  },
  timeTabLabel: {
    color: theme.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  timeTabValue: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  pickerWrap: {
    marginTop: 8,
    alignItems: 'center',
  },
  strictRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#111A2E',
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },
  strictTitle: {
    color: theme.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  strictSub: {
    color: theme.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  saveBtn: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  saveBtnText: {
    color: theme.bg,
    fontSize: 14.5,
    fontWeight: '900',
  },
});
