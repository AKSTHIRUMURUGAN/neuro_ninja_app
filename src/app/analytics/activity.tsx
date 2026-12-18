import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WellbeingBarChart } from '../../components/analytics/WellbeingBarChart';
import { formatDigitalWellbeingDuration } from '../../components/analytics/WellbeingDonutChart';
import { AppIcon } from '../../components/ui/app-icon';
import { useNinja } from '../../context/ninja-context';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type MetricType = 'time' | 'notifications' | 'opens';

const METRIC_LABELS: Record<MetricType, string> = {
  time: 'Screen time',
  notifications: 'Notifications',
  opens: 'Times opened',
};

export default function AppActivityDetailsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { settings } = useNinja();
  const [metric, setMetric] = useState<MetricType>('time');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedDayIdx, setSelectedDayIdx] = useState(6);
  const [weeklyUsage, setWeeklyUsage] = useState<
    {
      dateKey: string;
      dayLabel: string;
      totalMinutes: number;
      unlocksCount: number;
      totalOpens: number;
      notificationsCount?: number;
      apps: {
        packageName: string;
        name: string;
        minutes: number;
        opens: number;
        notifications?: number;
      }[];
    }[]
  >([]);

  const loadData = useCallback(() => {
    let active = true;
    if (Platform.OS !== 'android') return;
    void (async () => {
      const [weekly, realToday] = await Promise.all([
        blockerEngine.getWeeklyUsageStats(),
        blockerEngine.getRealUsageStats().catch(() => null),
      ]);
      if (!active) return;
      if (weekly.length > 0 && weekly.some((d) => d.totalMinutes > 0 || d.totalOpens > 0)) {
        setWeeklyUsage(weekly);
        setSelectedDayIdx(weekly.length - 1);
        return;
      }
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const fallback = [];
      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const dn = String(d.getDate()).padStart(2, '0');
        const key = `${y}-${m}-${dn}`;
        const isToday = offset === 0;
        const appMap = isToday ? realToday?.appUsageMinutes ?? {} : {};
        const labelMap = isToday ? realToday?.appLabels ?? {} : {};
        const launchMap = isToday ? realToday?.appLaunchCounts ?? {} : {};
        const apps = Object.entries(appMap)
          .filter(([pkg]) => pkg !== 'com.neuroninja.app' && pkg !== 'com.android.systemui')
          .map(([pkg, mins]) => ({
            packageName: pkg,
            name: labelMap[pkg] || pkg.split('.').pop() || pkg,
            minutes: Number(mins) || 0,
            opens: Number(launchMap[pkg]) || 0,
            notifications: 0,
          }))
          .sort((a, b) => b.minutes - a.minutes)
          .slice(0, 25);
        fallback.push({
          dateKey: key,
          dayLabel: dayNames[d.getDay()],
          totalMinutes: isToday ? realToday?.totalScreenTimeMinutes ?? 0 : 0,
          unlocksCount: isToday ? realToday?.phoneUnlocksCount ?? 0 : 0,
          totalOpens: apps.reduce((s, a) => s + a.opens, 0),
          notificationsCount: 0,
          apps,
        });
      }
      setWeeklyUsage(fallback);
      setSelectedDayIdx(6);
    })();
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(loadData);

  const activeDay = weeklyUsage[selectedDayIdx];
  const isTodaySelected = selectedDayIdx === weeklyUsage.length - 1;

  const barData = weeklyUsage.map((d) => ({
    key: d.dateKey,
    label: d.dayLabel.slice(0, 1),
    value:
      metric === 'time'
        ? d.totalMinutes
        : metric === 'notifications'
        ? d.notificationsCount ?? 0
        : d.totalOpens,
  }));

  const heroVal =
    metric === 'time'
      ? formatDigitalWellbeingDuration(activeDay?.totalMinutes ?? 0)
      : metric === 'notifications'
      ? `${activeDay?.notificationsCount ?? 0}`
      : `${activeDay?.totalOpens ?? 0}`;

  const sortedApps = [...(activeDay?.apps ?? [])].sort((a, b) => {
    if (metric === 'notifications') return (b.notifications ?? 0) - (a.notifications ?? 0);
    if (metric === 'opens') return b.opens - a.opens;
    return b.minutes - a.minutes;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/stats' as any))}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>App activity details</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Metric Dropdown Pill */}
        <View style={{ zIndex: 20 }}>
          <TouchableOpacity
            style={styles.dropdownPill}
            onPress={() => {
              void Haptics.selectionAsync();
              setDropdownOpen((p) => !p);
            }}
          >
            <Text style={styles.dropdownText}>{METRIC_LABELS[metric]}</Text>
            <Ionicons name="chevron-down" size={16} color="#10B981" />
          </TouchableOpacity>

          {dropdownOpen && (
            <View style={styles.dropdownMenu}>
              {(['time', 'notifications', 'opens'] as MetricType[]).map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setMetric(m);
                    setDropdownOpen(false);
                  }}
                  style={[styles.dropdownItem, metric === m && styles.dropdownItemActive]}
                >
                  <Text style={styles.dropdownItemText}>{METRIC_LABELS[m]}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Day Total + Previous Day Arrow */}
        <View style={styles.usageHeaderRow}>
          <TouchableOpacity
            style={styles.prevDayBtn}
            onPress={() => {
              void Haptics.selectionAsync();
              setSelectedDayIdx((i) => Math.max(0, i - 1));
            }}
          >
            <Ionicons name="chevron-back" size={18} color="#CBD5E1" />
          </TouchableOpacity>
          <View style={styles.usageCenter}>
            <Text style={styles.usageSub}>
              {isTodaySelected ? "Today's usage" : `${activeDay?.dayLabel ?? ''} usage`}
            </Text>
            <Text style={styles.usageBig}>{heroVal}</Text>
          </View>
          <TouchableOpacity
            style={[styles.prevDayBtn, isTodaySelected && { opacity: 0.35 }]}
            disabled={isTodaySelected}
            onPress={() => {
              void Haptics.selectionAsync();
              setSelectedDayIdx((i) => Math.min(weeklyUsage.length - 1, i + 1));
            }}
          >
            <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
          </TouchableOpacity>
        </View>

        {/* 7-Day Bar Chart */}
        <View style={styles.chartCard}>
          <WellbeingBarChart
            data={barData}
            selectedIndex={selectedDayIdx}
            onSelectIndex={(idx) => {
              void Haptics.selectionAsync();
              setSelectedDayIdx(idx);
            }}
            unit={metric === 'time' ? 'minutes' : 'count'}
          />
        </View>

        {/* Per-App List */}
        <View style={styles.appsList}>
          {sortedApps.map((app) => {
            const valText =
              metric === 'time'
                ? formatDigitalWellbeingDuration(app.minutes, true)
                : metric === 'notifications'
                ? `${app.notifications ?? 0} notifications`
                : `${app.opens} times opened`;
            const timerMins = settings.appQuotaPolicies?.[app.packageName]?.dailyLimitMinutes ?? 0;
            return (
              <TouchableOpacity
                key={app.packageName}
                style={styles.appRow}
                activeOpacity={0.75}
                onPress={() =>
                  router.push({
                    pathname: '/analytics/app-detail',
                    params: {
                      pkg: app.packageName,
                      name: app.name,
                      todayMins: String(app.minutes),
                      todayOpens: String(app.opens),
                      todayNotifs: String(app.notifications ?? 0),
                    },
                  } as any)
                }
              >
                <AppIcon packageName={app.packageName} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.appName} numberOfLines={1}>
                    {app.name}
                  </Text>
                  <Text style={styles.appMeta}>{valText}</Text>
                </View>
                {timerMins > 0 && (
                  <View style={styles.timerBadge}>
                    <Ionicons name="hourglass-outline" size={12} color="#10B981" />
                    <Text style={styles.timerBadgeText}>{timerMins}m</Text>
                  </View>
                )}
                <Ionicons name="chevron-forward" size={18} color="#64748B" />
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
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
  headerTitle: { color: theme.textPrimary, fontSize: 18, fontWeight: '800' },
  scroll: { padding: 18, paddingBottom: 48 },
  dropdownPill: {
    alignSelf: 'flex-start',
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
    width: 190,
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
    marginTop: 18,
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
    marginBottom: 18,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  appsList: { gap: 10 },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  appName: { color: theme.textPrimary, fontSize: 15, fontWeight: '700' },
  appMeta: {
    color: theme.textSecondary,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16,185,129,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  timerBadgeText: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
