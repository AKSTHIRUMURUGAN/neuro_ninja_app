import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LifeOSMascotChatFab } from '../../components/lifeos/LifeOSMascotChatFab';
import {
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinja } from '../../context/ninja-context';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { CozyIcon } from '../../components/ui/CozyIcon';
import { MedicineDoseCard, resolveMedColor } from '../../components/lifeos/MedicineDoseCard';
import { AddMedicineSheet } from '../../components/lifeos/AddMedicineSheet';
import {
  buildDoctorReportText,
  deleteMedication,
  formatDosage,
  formatTime12h,
  getAdherenceStats,
  getMedications,
  getTodaySchedule,
  logDose,
  refillMedication,
  subscribeMedicineChanges,
  undoDoseLog,
  upsertMedication,
} from '../../services/medicine/medicine-service';
import {
  cancelFollowUpForSlot,
  cancelMedicationNotifications,
  ensureMedicinePermissions,
  getMedicineNotificationHealth,
  scheduleMedicationNotifications,
  scheduleRefillAlertNotification,
  scheduleSnoozeNotification,
  sendTestMedicineNotification,
  syncAllMedicineNotifications,
  type MedicineNotificationHealth,
} from '../../services/medicine/medicine-notifications';
import {
  FOOD_TIMING_LABELS,
  MEDICATION_FORM_META,
  TIME_BUCKET_META,
  type CreateMedicationInput,
  type Medication,
  type MedicineAdherenceStats,
  type ScheduledDoseSlot,
  type TimeBucket,
} from '../../services/medicine/medicine-types';

type TabMode = 'today' | 'cabinet' | 'report';

export default function MedicineScreen() {
  const router = useRouter();
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const { notifyLifeOSChanged } = useNinja();

  const [tab, setTab] = useState<TabMode>('today');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [allMeds, setAllMeds] = useState<Medication[]>([]);
  const [slots, setSlots] = useState<ScheduledDoseSlot[]>([]);
  const [prnMeds, setPrnMeds] = useState<
    { medication: Medication; lastLog: any; todayCount: number }[]
  >([]);
  const [lowStockMeds, setLowStockMeds] = useState<Medication[]>([]);
  const [takenCount, setTakenCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [stats, setStats] = useState<MedicineAdherenceStats | null>(null);
  const [notifHealth, setNotifHealth] = useState<MedicineNotificationHealth>({
    permissionGranted: true,
    status: 'granted',
    scheduledCount: 0,
  });

  const loadAll = useCallback(async () => {
    const [todayData, medsList, adherence, health] = await Promise.all([
      getTodaySchedule(),
      getMedications(true),
      getAdherenceStats(30),
      getMedicineNotificationHealth(),
    ]);
    setSlots(todayData.slots);
    setPrnMeds(todayData.prnMeds);
    setLowStockMeds(todayData.lowStockMeds);
    setTakenCount(todayData.takenCount);
    setTotalCount(todayData.totalCount);
    setAllMeds(medsList);
    setStats(adherence);
    setNotifHealth(health);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadAll();
    }, 0);
    const unsub = subscribeMedicineChanges(() => {
      void loadAll();
      notifyLifeOSChanged();
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [loadAll, notifyLifeOSChanged]);

  const groupedSlots = useMemo(() => {
    const buckets: TimeBucket[] = ['morning', 'afternoon', 'evening', 'night'];
    return buckets
      .map((bucket) => ({
        bucket,
        meta: TIME_BUCKET_META[bucket],
        items: slots.filter((s) => s.bucket === bucket),
      }))
      .filter((g) => g.items.length > 0);
  }, [slots]);

  const progressPct = totalCount > 0 ? Math.min(100, Math.round((takenCount / totalCount) * 100)) : 0;

  const handleSaveMed = async (input: CreateMedicationInput) => {
    const saved = await upsertMedication(input);
    const res = await scheduleMedicationNotifications(saved, true);
    if (!res.permissionGranted) {
      showToast({
        title: 'Notifications Disabled',
        message: 'Saved, but enable notifications so your medicine reminders can ring.',
        type: 'warning',
        icon: 'bell-off-outline',
      });
    } else {
      showToast({
        title: input.id ? 'Updated' : 'Added to Cabinet',
        message:
          res.scheduledCount > 0 && res.nextTriggerLabel
            ? `${saved.name}: ${res.scheduledCount} alerts set · Next at ${res.nextTriggerLabel}`
            : `${saved.name} (${formatDosage(saved)}) saved.`,
        type: 'success',
        icon: 'pill',
      });
    }
    void getMedicineNotificationHealth().then(setNotifHealth);
  };

  const handleEnableReminders = async () => {
    const perm = await ensureMedicinePermissions(true);
    if (!perm.granted) {
      void Linking.openSettings();
      return;
    }
    await syncAllMedicineNotifications();
    const health = await getMedicineNotificationHealth();
    setNotifHealth(health);
    showToast({
      title: 'Reminders Enabled!',
      message: `${health.scheduledCount} medicine alerts synced.`,
      type: 'success',
      icon: 'bell-check-outline',
    });
  };

  const handleTestReminder = async () => {
    void Haptics.selectionAsync();
    const ok = await sendTestMedicineNotification();
    if (!ok) {
      showToast({
        title: 'Permission Needed',
        message: 'Allow notifications first to receive the 5s test alert.',
        type: 'warning',
        icon: 'bell-off-outline',
      });
      return;
    }
    showToast({
      title: 'Test Alert Scheduled',
      message: 'A sample medicine reminder will arrive in 5 seconds.',
      type: 'info',
      icon: 'bell-ring-outline',
    });
  };

  const handleDeleteMed = async (id: string) => {
    await cancelMedicationNotifications(id);
    await deleteMedication(id);
    showToast({
      title: 'Removed',
      message: 'Medicine and linked reminders deleted.',
      type: 'info',
      icon: 'delete-outline',
    });
  };

  const handleTake = async (slot: ScheduledDoseSlot) => {
    const res = await logDose({
      medicationId: slot.medication.id,
      scheduledTime: slot.scheduledTime,
      status: 'taken',
      dateKey: slot.dateKey,
    });
    await cancelFollowUpForSlot(slot.medication.id, slot.scheduledTime);
    if (res.triggeredLowStock && res.medication) {
      await scheduleRefillAlertNotification(res.medication);
    }
    showToast({
      title: `Taken: ${slot.medication.name}`,
      message: 'Logged gently. Tap Undo on card if needed.',
      type: 'success',
      icon: 'check-circle-outline',
    });
  };

  const handleSkip = async (slot: ScheduledDoseSlot) => {
    await logDose({
      medicationId: slot.medication.id,
      scheduledTime: slot.scheduledTime,
      status: 'skipped',
      dateKey: slot.dateKey,
    });
    await cancelFollowUpForSlot(slot.medication.id, slot.scheduledTime);
    showToast({
      title: 'Skipped gently',
      message: 'No worries — follow your doctor’s guidance for the next dose.',
      type: 'info',
      icon: 'skip-next-circle-outline',
    });
  };

  const handleSnooze = async (slot: ScheduledDoseSlot) => {
    await logDose({
      medicationId: slot.medication.id,
      scheduledTime: slot.scheduledTime,
      status: 'snoozed',
      dateKey: slot.dateKey,
      snoozeUntilIso: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });
    await scheduleSnoozeNotification(slot.medication.id, slot.scheduledTime, 15);
    showToast({
      title: 'Snoozed 15m',
      message: `We'll gently remind you for ${slot.medication.name}.`,
      type: 'info',
      icon: 'bell-sleep-outline',
    });
  };

  const handleUndo = async (slot: ScheduledDoseSlot) => {
    if (!slot.log) return;
    await undoDoseLog(slot.log.id);
    showToast({
      title: 'Undone',
      message: `${slot.medication.name} restored to pending.`,
      type: 'info',
      icon: 'undo-variant',
    });
  };

  const handleLogPrn = async (med: Medication) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const res = await logDose({
      medicationId: med.id,
      scheduledTime: null,
      status: 'taken',
    });
    if (res.triggeredLowStock && res.medication) {
      await scheduleRefillAlertNotification(res.medication);
    }
    showToast({
      title: `Logged ${med.name}`,
      message: 'As-needed dose saved with timestamp.',
      type: 'success',
      icon: 'check-circle-outline',
    });
  };

  const handleRefill = async (med: Medication, amount = 30) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await refillMedication(med.id, amount);
    showToast({
      title: 'Refilled!',
      message: `Added +${amount} to ${med.name}.`,
      type: 'success',
      icon: 'package-variant-closed-check',
    });
  };

  const handleShareReport = async () => {
    const text = await buildDoctorReportText(30);
    await Share.share({ message: text, title: 'NeuroNinja Medicine Summary' });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.primary} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={10}
        >
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>Medicine Cabinet</Text>
          <Text style={styles.subtitle}>
            {totalCount > 0 ? `${takenCount} of ${totalCount} taken today` : 'Cozy daily med reminders'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.headerIconBtn}
          onPress={() => router.push('/lifeos/health-records' as any)}
          hitSlop={8}
        >
          <Ionicons name="folder-open-outline" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.headerIconBtn}
          onPress={() => void handleShareReport()}
          hitSlop={8}
        >
          <Ionicons name="share-outline" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.addHeaderBtn}
          onPress={() => {
            void Haptics.selectionAsync();
            setEditingMed(null);
            setSheetOpen(true);
          }}
        >
          <Ionicons name="add" size={18} color={theme.primaryText} />
          <Text style={styles.addHeaderText}>Add</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Reminder Health Banner */}
        {!notifHealth.permissionGranted ? (
          <TouchableOpacity
            onPress={() => void handleEnableReminders()}
            activeOpacity={0.85}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 12,
              borderRadius: 16,
              backgroundColor: hexToRgba(theme.warning, 0.16),
              borderWidth: 1,
              borderColor: hexToRgba(theme.warning, 0.45),
              marginBottom: 12,
            }}
          >
            <MaterialCommunityIcons name="bell-off-outline" size={20} color={theme.warning} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.textPrimary }}>
                Medicine Reminders Are Off
              </Text>
              <Text style={{ fontSize: 11.5, color: theme.textSecondary }}>
                Tap here to allow notifications so your doses ring on time.
              </Text>
            </View>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: theme.warning,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#070A11' }}>Enable</Text>
            </View>
          </TouchableOpacity>
        ) : (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 14,
              backgroundColor: hexToRgba(theme.primary, 0.12),
              borderWidth: 1,
              borderColor: hexToRgba(theme.primary, 0.28),
              marginBottom: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: theme.primary,
                }}
              />
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textPrimary }}>
                {notifHealth.scheduledCount} reminder{notifHealth.scheduledCount === 1 ? '' : 's'} active
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => void handleTestReminder()}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: theme.card,
                borderWidth: 1,
                borderColor: theme.cardBorder,
              }}
            >
              <MaterialCommunityIcons name="bell-ring-outline" size={13} color={theme.primary} />
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary }}>
                Test Alert (5s)
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Hero Progress Card */}
        <CozyGlassCard blurred style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <CozyIcon name="medicine" size={64} variant="detail" bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.heroHeadline}>
                {totalCount === 0
                  ? 'Ready when you are'
                  : takenCount >= totalCount
                    ? 'All doses done today!'
                    : `${totalCount - takenCount} dose${totalCount - takenCount === 1 ? '' : 's'} left today`}
              </Text>
              <Text style={styles.heroSub}>
                {stats ? `${stats.adherenceRate}% 30-day adherence · ${stats.currentStreak}d gentle streak` : 'Private offline log'}
              </Text>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${progressPct}%`, backgroundColor: theme.primary },
                  ]}
                />
              </View>
            </View>
          </View>
          <Text style={styles.disclaimer}>
            Reminder tool only — not medical advice. Always follow your doctor’s instructions.
          </Text>
        </CozyGlassCard>

        {/* Low Stock Banner */}
        {lowStockMeds.length > 0 && (
          <View style={styles.refillBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={20} color={theme.warning} />
            <View style={{ flex: 1 }}>
              <Text style={styles.refillTitle}>Low Stock: {lowStockMeds[0].name}</Text>
              <Text style={styles.refillSub}>
                {lowStockMeds[0].inventoryCount ?? 0} left
                {lowStockMeds.length > 1 ? ` · +${lowStockMeds.length - 1} more` : ''}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.refillBtn}
              onPress={() => void handleRefill(lowStockMeds[0], 30)}
            >
              <Text style={styles.refillBtnText}>+30 Refill</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Segmented Tabs */}
        <View style={styles.tabsBar}>
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'cabinet', label: `Cabinet (${allMeds.filter((m) => m.isActive).length})` },
              { id: 'report', label: 'Report' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setTab(item.id);
                }}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* TAB 1: TODAY */}
        {tab === 'today' && (
          <>
            {groupedSlots.length === 0 && prnMeds.length === 0 ? (
              <View style={styles.emptyWrap}>
                <CozyIcon name="medicine" size={96} variant="detail" bare />
                <Text style={styles.emptyTitle}>Your Cabinet is empty</Text>
                <Text style={styles.emptySub}>
                  Add vitamins, prescriptions, or supplements for gentle food-timed reminders.
                </Text>
                <TouchableOpacity
                  style={styles.emptyCta}
                  onPress={() => {
                    setEditingMed(null);
                    setSheetOpen(true);
                  }}
                >
                  <Text style={styles.emptyCtaText}>+ Add First Medicine</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {groupedSlots.map((group) => (
                  <View key={group.bucket} style={styles.section}>
                    <View style={styles.sectionHeader}>
                      <MaterialCommunityIcons
                        name={group.meta.icon as any}
                        size={16}
                        color={theme.primary}
                      />
                      <Text style={styles.sectionTitle}>{group.meta.label}</Text>
                    </View>
                    {group.items.map((slot) => (
                      <MedicineDoseCard
                        key={slot.slotKey}
                        slot={slot}
                        onTake={(s) => void handleTake(s)}
                        onSkip={(s) => void handleSkip(s)}
                        onSnooze={(s) => void handleSnooze(s)}
                        onUndo={(s) => void handleUndo(s)}
                        onEdit={(s) => {
                          setEditingMed(s.medication);
                          setSheetOpen(true);
                        }}
                      />
                    ))}
                  </View>
                ))}

                {prnMeds.length > 0 && (
                  <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                      <MaterialCommunityIcons
                        name="lightning-bolt-outline"
                        size={16}
                        color={theme.secondary}
                      />
                      <Text style={styles.sectionTitle}>As Needed (PRN)</Text>
                    </View>
                    <View style={styles.prnGrid}>
                      {prnMeds.map(({ medication, todayCount }) => {
                        const c = resolveMedColor(theme, medication.colorKey);
                        return (
                          <TouchableOpacity
                            key={medication.id}
                            style={[styles.prnChip, { borderColor: hexToRgba(c, 0.45) }]}
                            onPress={() => void handleLogPrn(medication)}
                            onLongPress={() => {
                              setEditingMed(medication);
                              setSheetOpen(true);
                            }}
                          >
                            <MaterialCommunityIcons
                              name={(MEDICATION_FORM_META[medication.form]?.icon ?? 'pill') as any}
                              size={16}
                              color={c}
                            />
                            <View>
                              <Text style={styles.prnName}>{medication.name}</Text>
                              <Text style={styles.prnSub}>
                                {formatDosage(medication)} · {todayCount} today
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}
              </>
            )}
          </>
        )}

        {/* TAB 2: CABINET */}
        {tab === 'cabinet' && (
          <View style={styles.section}>
            {allMeds.length === 0 ? (
              <Text style={styles.emptySub}>No medicines added yet.</Text>
            ) : (
              allMeds.map((med) => {
                const c = resolveMedColor(theme, med.colorKey);
                const meta = MEDICATION_FORM_META[med.form] ?? MEDICATION_FORM_META.other;
                return (
                  <CozyGlassCard
                    key={med.id}
                    moduleColor={c}
                    onPress={() => {
                      setEditingMed(med);
                      setSheetOpen(true);
                    }}
                    style={styles.cabinetRow}
                  >
                    <View style={[styles.cabinetIcon, { backgroundColor: hexToRgba(c, 0.16) }]}>
                      <MaterialCommunityIcons name={meta.icon as any} size={22} color={c} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.medRowTitle}>{med.name}</Text>
                      <Text style={styles.medRowSub}>
                        {formatDosage(med)} · {FOOD_TIMING_LABELS[med.foodTiming]} ·{' '}
                        {med.scheduleType === 'as_needed'
                          ? 'PRN'
                          : med.times.map(formatTime12h).join(', ')}
                      </Text>
                      {med.inventoryCount != null && (
                        <Text style={styles.stockText}>Stock: {med.inventoryCount} left</Text>
                      )}
                    </View>
                    <TouchableOpacity
                      style={styles.miniRefill}
                      onPress={() => void handleRefill(med, 30)}
                    >
                      <Text style={styles.miniRefillText}>+30</Text>
                    </TouchableOpacity>
                  </CozyGlassCard>
                );
              })
            )}
          </View>
        )}

        {/* TAB 3: REPORT */}
        {tab === 'report' && stats && (
          <View style={styles.section}>
            <CozyGlassCard style={styles.reportCard}>
              <Text style={styles.reportTitle}>30-Day Adherence</Text>
              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statNum}>{stats.adherenceRate}%</Text>
                  <Text style={styles.statLbl}>Rate</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNum}>
                    {stats.totalTaken}/{stats.totalScheduled}
                  </Text>
                  <Text style={styles.statLbl}>Taken</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statNum}>{stats.currentStreak}d</Text>
                  <Text style={styles.statLbl}>Streak</Text>
                </View>
              </View>

              <Text style={[styles.reportSubTitle, { marginTop: 14 }]}>Last 30 Days (Pixels)</Text>
              <View style={styles.pixelsGrid}>
                {stats.dailyHistory.map((d) => {
                  const bg =
                    d.rate < 0
                      ? theme.glassChipBg
                      : d.rate >= 100
                        ? theme.primary
                        : d.rate >= 50
                          ? hexToRgba(theme.primary, 0.45)
                          : hexToRgba(theme.warning, 0.45);
                  return (
                    <View
                      key={d.dateKey}
                      style={[styles.pixelDot, { backgroundColor: bg }]}
                    />
                  );
                })}
              </View>
            </CozyGlassCard>

            {stats.perMedication.length > 0 && (
              <CozyGlassCard style={styles.reportCard}>
                <Text style={styles.reportSubTitle}>By Medication</Text>
                {stats.perMedication.map((p) => (
                  <View key={p.medicationId} style={styles.perMedRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.perMedName}>{p.name}</Text>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${p.rate}%`, backgroundColor: theme.primary },
                          ]}
                        />
                      </View>
                    </View>
                    <Text style={styles.perMedRate}>{p.rate}%</Text>
                  </View>
                ))}
              </CozyGlassCard>
            )}

            <TouchableOpacity style={styles.shareReportBtn} onPress={() => void handleShareReport()}>
              <Ionicons name="share-outline" size={18} color={theme.primaryText} />
              <Text style={styles.shareReportText}>Share Doctor Summary</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <AddMedicineSheet
        visible={sheetOpen}
        initial={editingMed}
        existingMeds={allMeds}
        onClose={() => setSheetOpen(false)}
        onSave={handleSaveMed}
        onDelete={handleDeleteMed}
      />
      <LifeOSMascotChatFab buddy="uyir" domain="Medicine & Supplements" />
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
      paddingHorizontal: 18,
      paddingVertical: 12,
      gap: 10,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerCenter: {
      flex: 1,
    },
    title: {
      color: theme.textPrimary,
      fontSize: 20,
      fontWeight: '800',
    },
    subtitle: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    headerIconBtn: {
      width: 38,
      height: 38,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addHeaderBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.primary,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 999,
    },
    addHeaderText: {
      color: theme.primaryText,
      fontSize: 13,
      fontWeight: '800',
    },
    scroll: {
      paddingHorizontal: 18,
      paddingBottom: 60,
      gap: 14,
    },
    heroCard: {
      padding: 16,
      gap: 10,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    heroHeadline: {
      color: theme.textPrimary,
      fontSize: 17,
      fontWeight: '800',
    },
    heroSub: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '600',
      marginTop: 2,
    },
    progressTrack: {
      height: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg,
      overflow: 'hidden',
      marginTop: 8,
    },
    progressFill: {
      height: '100%',
      borderRadius: 999,
    },
    disclaimer: {
      color: theme.textMuted,
      fontSize: 11,
      fontStyle: 'italic',
    },
    refillBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 20,
      backgroundColor: hexToRgba(theme.warning, 0.14),
      borderWidth: 1,
      borderColor: hexToRgba(theme.warning, 0.35),
    },
    refillTitle: {
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '800',
    },
    refillSub: {
      color: theme.textSecondary,
      fontSize: 11.5,
    },
    refillBtn: {
      backgroundColor: theme.warning,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
    },
    refillBtnText: {
      color: theme.bg,
      fontSize: 12,
      fontWeight: '800',
    },
    tabsBar: {
      flexDirection: 'row',
      backgroundColor: theme.glassChipBg,
      borderRadius: 999,
      padding: 4,
      gap: 4,
    },
    tabPill: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 999,
      alignItems: 'center',
    },
    tabPillActive: {
      backgroundColor: theme.primary,
    },
    tabText: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '700',
    },
    tabTextActive: {
      color: theme.primaryText,
      fontWeight: '800',
    },
    section: {
      gap: 8,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 4,
    },
    sectionTitle: {
      color: theme.textPrimary,
      fontSize: 14,
      fontWeight: '800',
    },
    emptyWrap: {
      alignItems: 'center',
      paddingVertical: 32,
      gap: 10,
    },
    emptyTitle: {
      color: theme.textPrimary,
      fontSize: 18,
      fontWeight: '800',
    },
    emptySub: {
      color: theme.textSecondary,
      fontSize: 13.5,
      textAlign: 'center',
      paddingHorizontal: 18,
    },
    emptyCta: {
      marginTop: 8,
      backgroundColor: theme.primary,
      paddingHorizontal: 22,
      paddingVertical: 14,
      borderRadius: 999,
    },
    emptyCtaText: {
      color: theme.primaryText,
      fontSize: 14.5,
      fontWeight: '800',
    },
    prnGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    prnChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 18,
      borderWidth: 1,
      backgroundColor: theme.glassSurface,
    },
    prnName: {
      color: theme.textPrimary,
      fontSize: 13,
      fontWeight: '800',
    },
    prnSub: {
      color: theme.textMuted,
      fontSize: 11,
    },
    cabinetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      gap: 12,
    },
    cabinetIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    medRowTitle: {
      color: theme.textPrimary,
      fontSize: 15,
      fontWeight: '800',
    },
    medRowSub: {
      color: theme.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    stockText: {
      color: theme.textMuted,
      fontSize: 11,
      marginTop: 3,
      fontWeight: '700',
    },
    miniRefill: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.primary,
    },
    miniRefillText: {
      color: theme.primary,
      fontSize: 12,
      fontWeight: '800',
    },
    reportCard: {
      padding: 16,
      gap: 10,
    },
    reportTitle: {
      color: theme.textPrimary,
      fontSize: 16,
      fontWeight: '800',
    },
    reportSubTitle: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '800',
    },
    statsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    statBox: {
      flex: 1,
      backgroundColor: theme.glassChipBg,
      borderRadius: 16,
      paddingVertical: 12,
      alignItems: 'center',
    },
    statNum: {
      color: theme.textPrimary,
      fontSize: 18,
      fontWeight: '900',
    },
    statLbl: {
      color: theme.textMuted,
      fontSize: 11,
      fontWeight: '700',
      marginTop: 2,
    },
    pixelsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    pixelDot: {
      width: 22,
      height: 22,
      borderRadius: 7,
    },
    perMedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    perMedName: {
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '700',
    },
    perMedRate: {
      color: theme.primary,
      fontSize: 13.5,
      fontWeight: '800',
      width: 42,
      textAlign: 'right',
    },
    shareReportBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.primary,
      height: 52,
      borderRadius: 999,
      marginTop: 4,
    },
    shareReportText: {
      color: theme.primaryText,
      fontSize: 14.5,
      fontWeight: '800',
    },
  });
