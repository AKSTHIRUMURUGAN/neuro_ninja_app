import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SetAppTimerModal } from '../../components/analytics/SetAppTimerModal';
import { WellbeingBarChart } from '../../components/analytics/WellbeingBarChart';
import { formatDigitalWellbeingDuration } from '../../components/analytics/WellbeingDonutChart';
import { AppIcon } from '../../components/ui/app-icon';
import { useNinja } from '../../context/ninja-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type MetricType = 'time' | 'notifications' | 'opens';
type GranularityType = 'daily' | 'hourly';

const METRIC_LABELS: Record<MetricType, string> = {
  time: 'Screen time',
  notifications: 'Notifications',
  opens: 'Times opened',
};

export default function AppDetailScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{
    pkg?: string;
    name?: string;
    todayMins?: string;
    todayOpens?: string;
    todayNotifs?: string;
  }>();
  const packageName = params.pkg || '';
  const appName = params.name || packageName.split('.').pop() || 'App';
  const paramMins = Number(params.todayMins ?? 0) || 0;
  const paramOpens = Number(params.todayOpens ?? 0) || 0;
  const paramNotifs = Number(params.todayNotifs ?? 0) || 0;

  const { settings, updateQuotaPolicy } = useNinja();
  const { showToast } = useNinjaAlert();

  const [metric, setMetric] = useState<MetricType>('time');
  const [granularity, setGranularity] = useState<GranularityType>('daily');
  const [openMenu, setOpenMenu] = useState<'metric' | 'granularity' | null>(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState(6);
  const [timerModalOpen, setTimerModalOpen] = useState(false);

  const [daily, setDaily] = useState<
    { dateKey: string; dayLabel: string; minutes: number; opens: number; notifications: number }[]
  >([]);
  const [hourlyToday, setHourlyToday] = useState<
    { hour: number; minutes: number; opens: number; notifications: number }[]
  >([]);

  useEffect(() => {
    if (!packageName) return;
    let active = true;
    void (async () => {
      const res = await blockerEngine.getAppDetailedStats(packageName);
      if (active && res && res.daily.length > 0) {
        setDaily(res.daily);
        setHourlyToday(res.hourlyToday ?? []);
        setSelectedDayIdx(Math.max(0, res.daily.length - 1));
        return;
      }
      // Fallback from getWeeklyUsageStats if native detail query returned empty
      const weekly = await blockerEngine.getWeeklyUsageStats();
      if (active && weekly.length > 0) {
        const mapped = weekly.map((d) => {
          const found = d.apps.find((a) => a.packageName === packageName);
          return {
            dateKey: d.dateKey,
            dayLabel: d.dayLabel,
            minutes: found?.minutes ?? 0,
            opens: found?.opens ?? 0,
            notifications: found?.notifications ?? 0,
          };
        });
        setDaily(mapped);
        setSelectedDayIdx(Math.max(0, mapped.length - 1));
      }
    })();
    return () => {
      active = false;
    };
  }, [packageName]);

  const activeTimerMins = settings.appQuotaPolicies?.[packageName]?.dailyLimitMinutes ?? 0;

  const activeDay = daily[selectedDayIdx];
  const isTodaySelected = daily.length === 0 || selectedDayIdx === daily.length - 1;

  const chartData =
    granularity === 'daily'
      ? daily.map((d) => ({
          key: d.dateKey,
          label: d.dayLabel.slice(0, 1),
          value:
            metric === 'time'
              ? d.minutes
              : metric === 'notifications'
              ? d.notifications
              : d.opens,
        }))
      : hourlyToday.map((h) => ({
          key: `h_${h.hour}`,
          label: `${h.hour}`,
          value:
            metric === 'time'
              ? h.minutes
              : metric === 'notifications'
              ? h.notifications
              : h.opens,
        }));

  const heroVal =
    metric === 'time'
      ? formatDigitalWellbeingDuration(activeDay?.minutes ?? paramMins)
      : metric === 'notifications'
      ? `${activeDay?.notifications ?? paramNotifs}`
      : `${activeDay?.opens ?? paramOpens}`;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/analytics/activity' as any))}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {appName}
        </Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* App Identity */}
        <View style={styles.identityBlock}>
          <AppIcon packageName={packageName} size={56} />
          <Text style={styles.appTitle}>{appName}</Text>
        </View>

        {/* Dual Dropdown Pills (Metric + Daily/Hourly) */}
        <View style={styles.pillsRow}>
          <View>
            <TouchableOpacity
              style={styles.dropdownPill}
              onPress={() => {
                void Haptics.selectionAsync();
                setOpenMenu((p) => (p === 'metric' ? null : 'metric'));
              }}
            >
              <Text style={styles.dropdownText}>{METRIC_LABELS[metric]}</Text>
              <Ionicons name="chevron-down" size={16} color="#10B981" />
            </TouchableOpacity>
            {openMenu === 'metric' && (
              <View style={styles.dropdownMenu}>
                {(['time', 'notifications', 'opens'] as MetricType[]).map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setMetric(m);
                      setOpenMenu(null);
                    }}
                    style={[styles.dropdownItem, metric === m && styles.dropdownItemActive]}
                  >
                    <Text style={styles.dropdownItemText}>{METRIC_LABELS[m]}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          <View>
            <TouchableOpacity
              style={styles.dropdownPill}
              onPress={() => {
                void Haptics.selectionAsync();
                setOpenMenu((p) => (p === 'granularity' ? null : 'granularity'));
              }}
            >
              <Text style={styles.dropdownText}>
                {granularity === 'daily' ? 'Daily' : 'Hourly'}
              </Text>
              <Ionicons name="chevron-down" size={16} color="#10B981" />
            </TouchableOpacity>
            {openMenu === 'granularity' && (
              <View style={styles.dropdownMenu}>
                {(['daily', 'hourly'] as GranularityType[]).map((g) => (
                  <TouchableOpacity
                    key={g}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setGranularity(g);
                      setOpenMenu(null);
                    }}
                    style={[styles.dropdownItem, granularity === g && styles.dropdownItemActive]}
                  >
                    <Text style={styles.dropdownItemText}>
                      {g === 'daily' ? 'Daily' : 'Hourly'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Day Total */}
        <View style={styles.usageHeaderRow}>
          <TouchableOpacity
            style={styles.prevDayBtn}
            disabled={granularity === 'hourly'}
            onPress={() => setSelectedDayIdx((i) => Math.max(0, i - 1))}
          >
            <Ionicons name="chevron-back" size={18} color="#CBD5E1" />
          </TouchableOpacity>
          <View style={styles.usageCenter}>
            <Text style={styles.usageSub}>
              {granularity === 'hourly' || isTodaySelected
                ? "Today's usage"
                : `${activeDay?.dayLabel ?? ''} usage`}
            </Text>
            <Text style={styles.usageBig}>{heroVal}</Text>
          </View>
          <View style={{ width: 38 }} />
        </View>

        {/* Bar Chart (Daily or Hourly) */}
        <View style={styles.chartCard}>
          <WellbeingBarChart
            data={chartData}
            selectedIndex={selectedDayIdx}
            onSelectIndex={granularity === 'daily' ? setSelectedDayIdx : undefined}
            unit={metric === 'time' ? 'minutes' : 'count'}
            hourly={granularity === 'hourly'}
          />
        </View>

        {/* Settings Rows (Set app timer + Manage notifications) */}
        <Text style={styles.settingsLabel}>Settings</Text>
        <View style={styles.settingsCard}>
          <TouchableOpacity
            style={styles.settingRow}
            onPress={() => setTimerModalOpen(true)}
            activeOpacity={0.75}
          >
            <Ionicons name="hourglass-outline" size={22} color="#10B981" />
            <View style={{ flex: 1 }}>
              <Text style={styles.settingTitle}>Set app timer</Text>
              <Text style={styles.settingSub}>
                {activeTimerMins > 0
                  ? `${activeTimerMins} mins daily limit active`
                  : 'No timer set'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#64748B" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.settingRow}
            onPress={() => blockerEngine.openAppNotificationSettings(packageName)}
            activeOpacity={0.75}
          >
            <Ionicons name="notifications-off-outline" size={22} color="#94A3B8" />
            <View style={{ flex: 1 }}>
              <Text style={styles.settingTitle}>Manage notifications</Text>
              <Text style={styles.settingSub}>Open Android notification preferences</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#64748B" />
          </TouchableOpacity>
        </View>
      </ScrollView>

      <SetAppTimerModal
        visible={timerModalOpen}
        packageName={packageName}
        appName={appName}
        initialMinutes={activeTimerMins}
        onClose={() => setTimerModalOpen(false)}
        onSave={async (mins) => {
          setTimerModalOpen(false);
          const existing = settings.appQuotaPolicies?.[packageName];
          await updateQuotaPolicy(packageName, {
            dailyLimitMinutes: mins,
            ...(existing
              ? {}
              : {
                  sessionLimitMinutes: 0,
                  dailyLaunchLimit: 0,
                  category: 'other',
                  escalatingDelayEnabled: false,
                }),
          });
          showToast({
            title: 'App Timer Saved',
            message: `${appName} limited to ${mins} mins/day.`,
            type: 'success',
            icon: 'timer-outline',
          });
        }}
        onRemove={async () => {
          setTimerModalOpen(false);
          const existing = settings.appQuotaPolicies?.[packageName];
          if (existing) {
            await updateQuotaPolicy(packageName, { ...existing, dailyLimitMinutes: 0 });
          }
          showToast({
            title: 'Timer Removed',
            message: `Daily timer cleared for ${appName}.`,
            type: 'info',
            icon: 'timer-off-outline',
          });
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bgAlt },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: { padding: 4 },
  headerTitle: { color: theme.textPrimary, fontSize: 17, fontWeight: '800', flex: 1, textAlign: 'center' },
  scroll: { padding: 18, paddingBottom: 48 },
  identityBlock: { alignItems: 'center', marginBottom: 18, gap: 8 },
  appTitle: { color: theme.textPrimary, fontSize: 21, fontWeight: '800' },
  pillsRow: {
    flexDirection: 'row',
    gap: 10,
    zIndex: 20,
    marginBottom: 8,
  },
  dropdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.surfaceElevated,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  dropdownText: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' },
  dropdownMenu: {
    position: 'absolute',
    top: 44,
    left: 0,
    width: 175,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 4,
    elevation: 8,
  },
  dropdownItem: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8 },
  dropdownItemActive: { backgroundColor: 'rgba(16,185,129,0.16)' },
  dropdownItemText: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '600' },
  usageHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 10,
  },
  prevDayBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.glassSurface ?? theme.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  usageCenter: { alignItems: 'center' },
  usageSub: { color: theme.textSecondary, fontSize: 12.5, fontWeight: '600' },
  usageBig: {
    color: theme.textPrimary,
    fontSize: 30,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  chartCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  settingsLabel: { color: theme.primary, fontSize: 12.5, fontWeight: '700', marginBottom: 8 },
  settingsCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    paddingHorizontal: 14,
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
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 15,
  },
  settingTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '700' },
  settingSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  divider: { height: 1, backgroundColor: theme.cardBorder },
});
