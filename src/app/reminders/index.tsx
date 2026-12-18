import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  TextInput,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { CreateReminderModal } from '../../components/reminders/CreateReminderModal';

import {
  completeReminderNow,
  createCustomReminder,
  DEFAULT_QUIET_HOURS,
  deleteCustomReminder,
  getQuietHoursConfig,
  getReminders,
  parseQuickReminderInput,
  restoreDefaultReminders,
  saveQuietHoursConfig,
  toggleReminder,
  updateReminder,
  type QuietHoursConfig,
  type SmartReminder,
} from '../../services/reminders/reminder-service';
import {
  triggerLiveReminderTestAlert,
  getTodayWaterLog,
  WATER_LOG_KEY,
  type WaterLog,
} from '../../services/reminders/smart-reminder-engine';
import {
  canDrawMascotOverlay,
  requestMascotOverlayPermission,
} from '../../services/ai/mascot-scheduler';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type FilterTab = 'all' | 'active' | 'health' | 'custom';

export default function RemindersScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();
  const [reminders, setReminders] = useState<SmartReminder[]>([]);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [quickInput, setQuickInput] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<SmartReminder | null>(null);
  const [overlayAllowed, setOverlayAllowed] = useState(true);
  const [quietHours, setQuietHours] = useState<QuietHoursConfig>(DEFAULT_QUIET_HOURS);
  const [quietModalOpen, setQuietModalOpen] = useState(false);
  const [waterLog, setWaterLog] = useState<WaterLog>({
    date: new Date().toISOString().split('T')[0],
    glasses: 0,
    totalMl: 0,
    lastDrankAt: '',
  });

  useEffect(() => {
    void (async () => {
      const [list, wLog, canDraw, qh] = await Promise.all([
        getReminders(),
        getTodayWaterLog(),
        canDrawMascotOverlay(),
        getQuietHoursConfig(),
      ]);
      setReminders(list);
      setWaterLog(wLog);
      setOverlayAllowed(canDraw);
      setQuietHours(qh);
    })();
  }, []);

  const filteredReminders = useMemo(() => {
    if (filter === 'active') return reminders.filter((r) => r.isEnabled);
    if (filter === 'health') {
      return reminders.filter((r) => ['water', 'break', 'sleep', 'movement', 'medicine'].includes(r.category));
    }
    if (filter === 'custom') return reminders.filter((r) => r.isCustom);
    return reminders;
  }, [reminders, filter]);

  const handleToggle = async (id: string) => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const updated = await toggleReminder(id);
    setReminders(updated);
    const item = updated.find((r) => r.id === id);
    showToast({
      title: item?.isEnabled ? 'Reminder Active' : 'Reminder Paused',
      message: item?.isEnabled
        ? `Scheduled alerts for ${item.title}`
        : `Cancelled alerts for ${item?.title}`,
      type: item?.isEnabled ? 'success' : 'info',
      icon: item?.isEnabled ? 'bell-ring' : 'bell-off',
    });
  };

  const handleQuickAdd = async () => {
    if (!quickInput.trim()) return;
    const parsed = parseQuickReminderInput(quickInput);
    const updated = await createCustomReminder({
      title: parsed.title,
      category: parsed.category,
      time: parsed.time,
      intervalMinutes: parsed.intervalMinutes,
      icon: parsed.icon,
      description: parsed.time
        ? `Daily Ninja reminder at ${parsed.time}`
        : `Every ${parsed.intervalMinutes} minutes`,
      isEnabled: true,
      delivery: 'both',
      nagMinutes: 0,
      quietHoursRespect: true,
    });
    setReminders(updated);
    setQuickInput('');
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: 'Reminder Scheduled',
      message: `"${parsed.title}" (${parsed.time ? `at ${parsed.time}` : `every ${parsed.intervalMinutes}m`})`,
      type: 'success',
      icon: 'bell-plus',
    });
  };

  const handleSaveModal = async (
    payload: Omit<SmartReminder, 'id' | 'isCustom' | 'streakCount'>,
    editId?: string
  ) => {
    const updated = editId
      ? await updateReminder(editId, payload)
      : await createCustomReminder(payload);
    setReminders(updated);
    showToast({
      title: editId ? 'Reminder Updated' : 'Reminder Created',
      message: `${payload.title} saved with ${payload.delivery === 'both' ? 'Mascot + Alert' : payload.delivery}.`,
      type: 'success',
      icon: 'check-circle',
    });
  };

  const handleCompleteNow = async (item: SmartReminder) => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const res = await completeReminderNow(item.id);
    setReminders(res.reminders);
    if (item.category === 'water') {
      await handleQuickAddWater();
      return;
    }
    showToast({
      title: `✓ ${item.title} Done!`,
      message: `Streak: ${res.streak} day(s). +10 Focus XP awarded!`,
      type: 'success',
      icon: 'check-decagram',
    });
  };

  const handleDelete = async (item: SmartReminder) => {
    const updated = await deleteCustomReminder(item.id);
    setReminders(updated);
    showToast({
      title: 'Reminder Deleted',
      message: `Removed "${item.title}"`,
      type: 'info',
      icon: 'trash-can-outline',
    });
  };

  const handleTestAlert = async (r: SmartReminder, mode: 'notification' | 'mascot') => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    if (mode === 'mascot' && !overlayAllowed) {
      await requestMascotOverlayPermission();
      return;
    }
    await triggerLiveReminderTestAlert(r, mode);
    showToast({
      title: mode === 'mascot' ? '🥷 Mascot Summoned!' : '⚡ System Notification Sent!',
      message:
        mode === 'mascot'
          ? `NeuroNinja Mascot popped up for "${r.title}".`
          : `Check your Android notification bar for "${r.title}".`,
      type: 'success',
      icon: 'bell-ring',
    });
  };

  const handleQuickAddWater = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const updated: WaterLog = {
      date: new Date().toISOString().split('T')[0],
      glasses: waterLog.glasses + 1,
      totalMl: (waterLog.glasses + 1) * 250,
      lastDrankAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    await AsyncStorage.setItem(WATER_LOG_KEY, JSON.stringify(updated));
    setWaterLog(updated);
    showToast({
      title: '💧 +250ml Logged!',
      message: `Today's total: ${updated.totalMl}ml (${updated.glasses} glasses). +10 XP awarded!`,
      type: 'success',
      icon: 'water',
    });
  };

  const waterProgressPct = Math.min(100, Math.round((waterLog.totalMl / 2000) * 100));

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as any))}
        >
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.badge}>PROACTIVE NINJA ALERTS</Text>
          <Text style={styles.title}>Smart Reminders</Text>
        </View>
        <TouchableOpacity style={styles.headerIconBtn} onPress={() => setQuietModalOpen(true)}>
          <Ionicons
            name={quietHours.enabled ? 'moon' : 'moon-outline'}
            size={18}
            color={quietHours.enabled ? '#818CF8' : '#94A3B8'}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            setEditingReminder(null);
            setEditorOpen(true);
          }}
        >
          <Ionicons name="add" size={22} color="#070A11" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Natural Language Quick-Add Bar */}
        <View style={styles.quickAddBar}>
          <Ionicons name="sparkles-outline" size={18} color="#00E699" />
          <TextInput
            style={styles.quickAddInput}
            value={quickInput}
            onChangeText={setQuickInput}
            placeholder='Try "Take vitamin at 8:30am" or "Stretch every 2h"'
            placeholderTextColor="#64748B"
            onSubmitEditing={() => void handleQuickAdd()}
            returnKeyType="done"
          />
          <TouchableOpacity
            style={[styles.quickAddBtn, !quickInput.trim() && { opacity: 0.4 }]}
            onPress={() => void handleQuickAdd()}
            disabled={!quickInput.trim()}
          >
            <Text style={styles.quickAddBtnText}>Add</Text>
          </TouchableOpacity>
        </View>

        {!overlayAllowed && (
          <TouchableOpacity
            style={styles.overlayBanner}
            onPress={() => void requestMascotOverlayPermission()}
          >
            <Ionicons name="layers-outline" size={18} color="#F59E0B" />
            <View style={{ flex: 1 }}>
              <Text style={styles.overlayBannerTitle}>Enable Mascot Overlay Permission</Text>
              <Text style={styles.overlayBannerSub}>
                Allow &quot;Display over other apps&quot; so the Ninja Mascot can pop up with 1-tap Done.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#F59E0B" />
          </TouchableOpacity>
        )}

        {/* Real Hydration Tracker Card */}
        <View style={styles.waterCard}>
          <View style={styles.waterTopRow}>
            <View style={styles.waterLeft}>
              <View style={styles.waterIconCircle}>
                <Ionicons name="water" size={22} color="#38BDF8" />
              </View>
              <View>
                <Text style={styles.waterTitle}>Daily Hydration Goal</Text>
                <Text style={styles.waterSub}>
                  {waterLog.totalMl}ml / 2000ml ({waterLog.glasses} glasses · {waterProgressPct}%)
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.waterAddBtn}
              onPress={() => void handleQuickAddWater()}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={16} color="#070A11" />
              <Text style={styles.waterAddBtnText}>+250ml</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.waterBarBg}>
            <View style={[styles.waterBarFill, { width: `${waterProgressPct}%` }]} />
          </View>
        </View>

        {/* Filter Chips */}
        <View style={styles.filterRow}>
          {(['all', 'active', 'health', 'custom'] as FilterTab[]).map((tab) => {
            const active = filter === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(tab)}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {tab.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {filteredReminders.map((item) => (
          <View key={item.id} style={styles.reminderCard}>
            <View style={styles.iconCircle}>
              <Ionicons name={item.icon as any} size={22} color="#00E699" />
            </View>

            <View style={{ flex: 1 }}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                </View>
                <Switch
                  value={item.isEnabled}
                  onValueChange={() => void handleToggle(item.id)}
                  thumbColor={item.isEnabled ? '#00E699' : '#64748B'}
                  trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
                />
              </View>

              <Text style={styles.cardDesc}>{item.description}</Text>

              <View style={styles.badgeRow}>
                <View style={styles.metaPill}>
                  <Text style={styles.intervalText}>
                    {item.intervalMinutes ? `Every ${item.intervalMinutes}m` : `At ${item.time}`}
                  </Text>
                </View>
                <View style={styles.metaPill}>
                  <Text style={styles.deliveryText}>
                    {item.delivery === 'both'
                      ? '⚡ Mascot + Alert'
                      : item.delivery === 'mascot'
                        ? '🥷 Mascot'
                        : '🔔 Alert'}
                  </Text>
                </View>
                {((item.nagMinutes ?? 0) > 0) && (
                  <View style={[styles.metaPill, { borderColor: 'rgba(245, 158, 11, 0.45)' }]}>
                    <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#F59E0B' }}>
                      🔁 Nag {item.nagMinutes}m
                    </Text>
                  </View>
                )}
                {(item.streakCount ?? 0) > 0 && (
                  <View style={[styles.metaPill, { borderColor: 'rgba(16, 185, 129, 0.45)' }]}>
                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#10B981' }}>
                      🔥 {item.streakCount}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.cardFooter}>
                <TouchableOpacity
                  style={styles.doneBtn}
                  onPress={() => void handleCompleteNow(item)}
                >
                  <Ionicons name="checkmark" size={14} color="#070A11" />
                  <Text style={styles.doneBtnText}>Done</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.testBtn}
                  onPress={() => void handleTestAlert(item, 'mascot')}
                >
                  <Text style={styles.testBtnText}>🥷 Mascot</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.testBtn}
                  onPress={() => void handleTestAlert(item, 'notification')}
                >
                  <Text style={styles.testBtnText}>🔔 Alert</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconActionBtn}
                  onPress={() => {
                    setEditingReminder(item);
                    setEditorOpen(true);
                  }}
                >
                  <Ionicons name="create-outline" size={16} color="#94A3B8" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconActionBtn}
                  onPress={() => void handleDelete(item)}
                >
                  <Ionicons name="trash-outline" size={16} color="#EF4444" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ))}

        {reminders.length < 4 && (
          <TouchableOpacity
            style={[styles.overlayBanner, { borderColor: '#334155', backgroundColor: '#0F1829', justifyContent: 'center' }]}
            onPress={() => {
              void restoreDefaultReminders().then((list) => {
                setReminders(list);
                showToast({ title: 'Defaults Restored', message: 'Built-in reminders restored.', type: 'success', icon: 'restore' });
              });
            }}
          >
            <Ionicons name="refresh-outline" size={16} color="#00E699" />
            <Text style={{ color: '#00E699', fontSize: 12.5, fontWeight: '800' }}>
              Restore Default Reminders
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {editorOpen && (
        <CreateReminderModal
          visible={editorOpen}
          editingReminder={editingReminder}
          onClose={() => setEditorOpen(false)}
          onSave={handleSaveModal}
          onDelete={handleDelete}
        />
      )}

      <Modal visible={quietModalOpen} transparent animationType="fade" onRequestClose={() => setQuietModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Quiet Hours</Text>
            <Text style={styles.modalSub}>
              Mascot overlays marked &quot;Respect Quiet Hours&quot; pause during {quietHours.startTime} – {quietHours.endTime}.
            </Text>
            <View style={styles.quietRow}>
              <Text style={styles.cardTitle}>Enable Quiet Hours</Text>
              <Switch
                value={quietHours.enabled}
                onValueChange={(v) => {
                  const next = { ...quietHours, enabled: v };
                  setQuietHours(next);
                  void saveQuietHoursConfig(next);
                }}
                thumbColor={quietHours.enabled ? '#818CF8' : '#64748B'}
                trackColor={{ false: '#334155', true: '#1E1B4B' }}
              />
            </View>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setQuietModalOpen(false)}
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
    gap: 8,
  },
  backBtn: { padding: 4 },
  badge: { fontSize: 10, fontWeight: '800', color: theme.primary, letterSpacing: 1.4 },
  title: { fontSize: 21, fontWeight: '900', color: theme.textPrimary },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { padding: 18, gap: 14, paddingBottom: 36 },
  quickAddBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  quickAddInput: { flex: 1, color: theme.textPrimary, fontSize: 13, paddingVertical: 4 },
  quickAddBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
  },
  quickAddBtnText: { fontSize: 12, fontWeight: '800', color: theme.bg },
  overlayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  overlayBannerTitle: { fontSize: 13, fontWeight: '800', color: '#FCD34D' },
  overlayBannerSub: { fontSize: 11, color: theme.textSecondary, marginTop: 2 },
  waterCard: {
    backgroundColor: '#0F1E36',
    borderRadius: 24,
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    gap: 10,
  },
  waterTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  waterLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  waterIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waterTitle: { fontSize: 14, fontWeight: '800', color: theme.textPrimary },
  waterSub: { fontSize: 11, fontWeight: '600', color: theme.info, marginTop: 2 },
  waterAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.info,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 4,
  },
  waterAddBtnText: { fontSize: 12, fontWeight: '800', color: theme.bg },
  waterBarBg: {
    height: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    overflow: 'hidden',
  },
  waterBarFill: { height: '100%', backgroundColor: theme.info, borderRadius: 99 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  filterChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  filterChipText: { fontSize: 11, fontWeight: '800', color: theme.textSecondary },
  filterChipTextActive: { color: theme.bg },
  reminderCard: {
    flexDirection: 'row',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 15,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  cardDesc: { fontSize: 12, color: theme.textSecondary, lineHeight: 17, marginTop: 3, marginBottom: 8 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  metaPill: {
    backgroundColor: theme.tabBarBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  intervalText: { fontSize: 10.5, fontWeight: '700', color: '#60A5FA' },
  deliveryText: { fontSize: 10.5, fontWeight: '700', color: theme.textSecondary },
  cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  doneBtnText: { fontSize: 11.5, fontWeight: '900', color: theme.bg },
  testBtn: {
    backgroundColor: theme.cardBorder,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  testBtnText: { fontSize: 11, fontWeight: '700', color: theme.textPrimary },
  iconActionBtn: {
    padding: 5,
    borderRadius: 8,
    backgroundColor: theme.cardBorder,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.8)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '900', color: theme.textPrimary },
  modalSub: { fontSize: 12.5, color: theme.textSecondary, lineHeight: 18 },
  quietRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.cardBorder,
    padding: 12,
    borderRadius: 12,
  },
  modalCloseBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
});
