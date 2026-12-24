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
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { CreateReminderModal } from '../../components/reminders/CreateReminderModal';
import { BirthdayCard } from '../../components/reminders/BirthdayCard';
import { AddBirthdaySheet } from '../../components/reminders/AddBirthdaySheet';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { CozyIcon } from '../../components/ui/CozyIcon';
import {
  buildDefaultWishMessage,
  deleteBirthday,
  formatBirthdayDate,
  getBirthdays,
  getDaysUntilBirthday,
  getTurningAge,
  markBirthdayWished,
  subscribeBirthdayChanges,
  toggleBirthdayMidnightAlarm,
  upsertBirthday,
  type BirthdayEntry,
  type UpsertBirthdayInput,
} from '../../services/reminders/birthday-service';
import {
  cancelBirthdayNotifications,
  scheduleBirthdayNotifications,
} from '../../services/reminders/birthday-notifications';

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

type FilterTab = 'all' | 'active' | 'health' | 'birthdays' | 'custom';

export default function RemindersScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { showToast } = useNinjaAlert();
  const [reminders, setReminders] = useState<SmartReminder[]>([]);
  const [filter, setFilter] = useState<FilterTab>(
    params.tab === 'birthdays' ? 'birthdays' : 'all'
  );
  const [birthdays, setBirthdays] = useState<BirthdayEntry[]>([]);
  const [bdaySheetOpen, setBdaySheetOpen] = useState(false);
  const [editingBday, setEditingBday] = useState<BirthdayEntry | null>(null);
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
      const [list, wLog, canDraw, qh, bdays] = await Promise.all([
        getReminders(),
        getTodayWaterLog(),
        canDrawMascotOverlay(),
        getQuietHoursConfig(),
        getBirthdays(),
      ]);
      setReminders(list);
      setWaterLog(wLog);
      setOverlayAllowed(canDraw);
      setQuietHours(qh);
      setBirthdays(bdays);
    })();
    return subscribeBirthdayChanges(() => {
      void getBirthdays().then(setBirthdays);
    });
  }, []);

  const nextBirthday = birthdays[0] ?? null;
  const nextBdayDays = nextBirthday
    ? getDaysUntilBirthday(nextBirthday.birthMonth, nextBirthday.birthDay)
    : null;
  const nextBdayAge = nextBirthday
    ? getTurningAge(nextBirthday.birthYear, nextBirthday.birthMonth, nextBirthday.birthDay)
    : null;

  const handleSaveBirthday = async (input: UpsertBirthdayInput) => {
    const saved = await upsertBirthday(input);
    await scheduleBirthdayNotifications(saved);
    showToast({
      title: input.id ? 'Birthday Updated' : 'Birthday Saved 🎂',
      message: saved.midnightAlarmEnabled
        ? `${saved.name}'s 12:00 AM wish alarm is armed!`
        : `We'll remind you 1 day before ${saved.name}'s birthday.`,
      type: 'success',
      icon: 'cake-variant',
    });
  };

  const handleDeleteBirthday = async (id: string) => {
    await cancelBirthdayNotifications(id);
    await deleteBirthday(id);
    showToast({
      title: 'Birthday Removed',
      message: 'Deleted birthday and cancelled alerts.',
      type: 'info',
      icon: 'delete-outline',
    });
  };

  const handleToggleMidnight = async (entry: BirthdayEntry) => {
    const nextVal = !entry.midnightAlarmEnabled;
    const updated = await toggleBirthdayMidnightAlarm(entry.id, nextVal);
    if (updated) {
      await scheduleBirthdayNotifications(updated);
    }
    showToast({
      title: nextVal ? '12:00 AM Alarm ON ⏰' : '12:00 AM Alarm OFF',
      message: nextVal
        ? `We'll ping you at midnight for ${entry.name}'s birthday!`
        : `Midnight alarm turned off for ${entry.name}.`,
      type: nextVal ? 'success' : 'info',
      icon: nextVal ? 'alarm-check' : 'alarm-off',
    });
  };

  const handleWish = async (entry: BirthdayEntry) => {
    const msg = buildDefaultWishMessage(entry);
    await Share.share({ message: msg, title: `Happy Birthday ${entry.name}!` });
  };

  const handleMarkWished = async (entry: BirthdayEntry) => {
    await markBirthdayWished(entry.id);
    await cancelBirthdayNotifications(entry.id);
    showToast({
      title: 'Wished! 🎉',
      message: `Marked ${entry.name}'s birthday as wished for this year.`,
      type: 'success',
      icon: 'check-circle-outline',
    });
  };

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
          <Ionicons name="add" size={22} color={theme.primaryText} />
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
              <Ionicons name="add" size={16} color={theme.isDark ? '#070A11' : '#FFFFFF'} />
              <Text style={styles.waterAddBtnText}>+250ml</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.waterBarBg}>
            <View style={[styles.waterBarFill, { width: `${waterProgressPct}%` }]} />
          </View>
        </View>

        {/* Cozy Birthday Reminder Card */}
        <CozyGlassCard
          moduleColor={theme.accent}
          onPress={() => {
            if (!nextBirthday) {
              setEditingBday(null);
              setBdaySheetOpen(true);
            } else {
              setFilter('birthdays');
            }
          }}
          style={{
            padding: 14,
            marginBottom: 14,
            borderColor:
              nextBdayDays === 0 ? theme.primary : theme.cardBorder,
            borderWidth: nextBdayDays === 0 ? 1.5 : 1,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <CozyIcon name="birthday" size={50} bare />
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '800' }}>
                {!nextBirthday
                  ? 'Birthday Reminders 🎂'
                  : nextBdayDays === 0
                    ? `Today is ${nextBirthday.name}'s Birthday!`
                    : nextBdayDays === 1
                      ? `Tomorrow: ${nextBirthday.name}'s Birthday`
                      : `Next: ${nextBirthday.name} · ${formatBirthdayDate(nextBirthday.birthMonth, nextBirthday.birthDay)}`}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 2 }}>
                {!nextBirthday
                  ? 'Add birthdays for 1-day-before nudge & 12 AM wish alarm.'
                  : nextBdayDays === 0
                    ? `${nextBdayAge != null && nextBdayAge > 0 ? `Turning ${nextBdayAge} · ` : ''}Send a warm wish right now!`
                    : nextBdayDays === 1
                      ? 'Set a 12:00 AM alarm to wish first tonight!'
                      : `In ${nextBdayDays} days${nextBdayAge != null && nextBdayAge > 0 ? ` · Turns ${nextBdayAge}` : ''} · ${birthdays.length} saved`}
              </Text>
            </View>
            <TouchableOpacity
              style={{
                backgroundColor: theme.primarySoft,
                borderWidth: 1,
                borderColor: theme.primary,
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
              onPress={() => {
                setEditingBday(null);
                setBdaySheetOpen(true);
              }}
            >
              <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '800' }}>+ Add</Text>
            </TouchableOpacity>
          </View>

          {nextBirthday && nextBdayDays === 1 && (
            <TouchableOpacity
              style={{
                marginTop: 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                backgroundColor: nextBirthday.midnightAlarmEnabled
                  ? theme.primarySoft
                  : theme.primary,
                borderRadius: 999,
                paddingVertical: 9,
              }}
              onPress={() => void handleToggleMidnight(nextBirthday)}
            >
              <MaterialCommunityIcons
                name={nextBirthday.midnightAlarmEnabled ? 'alarm-check' : 'alarm-plus'}
                size={16}
                color={nextBirthday.midnightAlarmEnabled ? theme.primary : theme.primaryText}
              />
              <Text
                style={{
                  color: nextBirthday.midnightAlarmEnabled ? theme.primary : theme.primaryText,
                  fontSize: 12.5,
                  fontWeight: '800',
                }}
              >
                {nextBirthday.midnightAlarmEnabled
                  ? '12:00 AM Wish Alarm Armed ✓'
                  : 'Set 12:00 AM Wish Alarm'}
              </Text>
            </TouchableOpacity>
          )}

          {nextBirthday && nextBdayDays === 0 && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  backgroundColor: theme.primary,
                  borderRadius: 999,
                  paddingVertical: 9,
                }}
                onPress={() => void handleWish(nextBirthday)}
              >
                <MaterialCommunityIcons name="send-outline" size={15} color={theme.primaryText} />
                <Text style={{ color: theme.primaryText, fontSize: 12.5, fontWeight: '800' }}>
                  Send Wish
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  backgroundColor: theme.glassChipBg,
                  borderRadius: 999,
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                }}
                onPress={() => void handleMarkWished(nextBirthday)}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '700' }}>
                  Wished ✓
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </CozyGlassCard>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {(['all', 'active', 'health', 'birthdays', 'custom'] as FilterTab[]).map((tab) => {
            const active = filter === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setFilter(tab)}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {tab === 'birthdays' ? `BIRTHDAYS (${birthdays.length})` : tab.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {filter === 'birthdays' && (
          <View style={{ marginBottom: 8 }}>
            {birthdays.length === 0 ? (
              <CozyGlassCard style={{ alignItems: 'center', paddingVertical: 28, gap: 8 }}>
                <CozyIcon name="birthday" size={76} variant="detail" bare />
                <Text style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '800' }}>
                  No birthdays saved yet
                </Text>
                <Text style={{ color: theme.textSecondary, fontSize: 12.5, textAlign: 'center' }}>
                  Add friends &amp; family for 1-day-before alerts and optional 12:00 AM wish alarms.
                </Text>
                <TouchableOpacity
                  style={{
                    marginTop: 6,
                    backgroundColor: theme.primary,
                    borderRadius: 999,
                    paddingHorizontal: 20,
                    paddingVertical: 11,
                  }}
                  onPress={() => {
                    setEditingBday(null);
                    setBdaySheetOpen(true);
                  }}
                >
                  <Text style={{ color: theme.primaryText, fontSize: 13.5, fontWeight: '800' }}>
                    + Add Birthday
                  </Text>
                </TouchableOpacity>
              </CozyGlassCard>
            ) : (
              birthdays.map((b) => (
                <BirthdayCard
                  key={b.id}
                  entry={b}
                  onPress={(entry) => {
                    setEditingBday(entry);
                    setBdaySheetOpen(true);
                  }}
                  onToggleMidnight={(entry) => void handleToggleMidnight(entry)}
                  onWish={(entry) => void handleWish(entry)}
                />
              ))
            )}
          </View>
        )}

        {filter !== 'birthdays' && filteredReminders.map((item) => (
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
                  <Ionicons name="checkmark" size={14} color={theme.primaryText} />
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
            style={[
              styles.overlayBanner,
              { borderColor: theme.cardBorder, backgroundColor: theme.glassSurface ?? theme.card, justifyContent: 'center' },
            ]}
            onPress={() => {
              void restoreDefaultReminders().then((list) => {
                setReminders(list);
                showToast({ title: 'Defaults Restored', message: 'Built-in reminders restored.', type: 'success', icon: 'restore' });
              });
            }}
          >
            <Ionicons name="refresh-outline" size={16} color={theme.primary} />
            <Text style={{ color: theme.primary, fontSize: 12.5, fontWeight: '800' }}>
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

      <AddBirthdaySheet
        visible={bdaySheetOpen}
        initial={editingBday}
        onClose={() => setBdaySheetOpen(false)}
        onSave={handleSaveBirthday}
        onDelete={handleDeleteBirthday}
      />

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
  overlayBannerTitle: { fontSize: 13, fontWeight: '800', color: theme.isDark ? '#FCD34D' : '#B45309' },
  overlayBannerSub: { fontSize: 11, color: theme.textSecondary, marginTop: 2 },
  waterCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 15,
    borderWidth: 1,
    borderColor: theme.isDark ? 'rgba(56, 189, 248, 0.35)' : 'rgba(14, 165, 233, 0.28)',
    borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
    borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  waterTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  waterLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  waterIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.isDark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(14, 165, 233, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waterTitle: { fontSize: 14, fontWeight: '800', color: theme.textPrimary },
  waterSub: { fontSize: 11, fontWeight: '600', color: theme.isDark ? theme.info : '#0284C7', marginTop: 2 },
  waterAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.info,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 4,
  },
  waterAddBtnText: { fontSize: 12, fontWeight: '800', color: theme.isDark ? '#070A11' : '#FFFFFF' },
  waterBarBg: {
    height: 6,
    borderRadius: 99,
    backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(14, 165, 233, 0.16)',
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
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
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
  doneBtnText: { fontSize: 11.5, fontWeight: '900', color: theme.primaryText },
  testBtn: {
    backgroundColor: theme.surface,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  testBtnText: { fontSize: 11, fontWeight: '700', color: theme.textPrimary },
  iconActionBtn: {
    padding: 5,
    borderRadius: 8,
    backgroundColor: theme.surface,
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
