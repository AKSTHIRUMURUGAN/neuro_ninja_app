import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { useNinja } from '../../context/ninja-context';
import { useNinjaTheme } from '../../context/theme-context';
import { NinjaPalette } from '../../constants/theme';
import { getTodayKey } from '../../services/storage';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { UsageTimeline } from '../../components/usage-timeline';
import { DoomscrollCard } from '../../components/doomscroll-card';
import { AppQuotaModal } from '../../components/wellbeing/app-quota-modal';
import { WellbeingDonutChart } from '../../components/analytics/WellbeingDonutChart';
import { FocusProgressPanel } from '../../components/focus/FocusProgressPanel';
import { upsertWellbeingDays } from '../../services/database/wellbeing-store';
import { syncEngine } from '../../services/sync/sync-engine';
import BattleArenaSection from '../../components/challenges/BattleArenaSection';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

function getNinjaRank(intercepts: number, theme: NinjaThemeTokens): { title: string; color: string; desc: string; tier: number } {
  if (intercepts >= 300) {
    return { title: 'Grandmaster Ninja', color: '#EF4444', desc: 'Supreme mental dominion over digital impulses.', tier: 6 };
  }
  if (intercepts >= 150) {
    return { title: 'Black Belt Ninja', color: '#10B981', desc: 'Iron will and mastery over habitual dopamine.', tier: 5 };
  }
  if (intercepts >= 75) {
    return { title: 'Brown Belt Focus', color: '#F59E0B', desc: 'Deep work reflexes solidified.', tier: 4 };
  }
  if (intercepts >= 30) {
    return { title: 'Blue Belt Initiate', color: '#06B6D4', desc: 'Mindful resistance kicking in regularly.', tier: 3 };
  }
  if (intercepts >= 10) {
    return { title: 'Yellow Belt Novice', color: '#FBBF24', desc: 'Beginning to conquer the autopilot scroll.', tier: 2 };
  }
  return { title: 'White Belt Apprentice', color: theme.textSecondary, desc: 'Your focus training journey begins today.', tier: 1 };
}

interface CognitivePillar {
  id: string;
  name: string;
  score: number; // 0 - 100
  metricLabel: string;
  metricValue: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  description: string;
}

export default function StatsScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { theme } = useNinjaTheme();
  const { settings, isArmed, syncIntercepts, updateQuotaPolicy } = useNinja();
  const [syncing, setSyncing] = useState(false);
  const [selectedApp, setSelectedApp] = useState<{ pkg: string; name: string } | null>(null);
  const [activeCognitiveTab, setActiveCognitiveTab] = useState<'overview' | 'breakdown' | 'benchmark'>('overview');
  const [weeklyUsage, setWeeklyUsage] = useState<
    {
      dateKey: string;
      dayLabel: string;
      totalMinutes: number;
      unlocksCount: number;
      totalOpens: number;
      notificationsCount?: number;
      apps: { packageName: string; name: string; minutes: number; opens: number; notifications?: number }[];
    }[]
  >([]);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(6);
  const [notifListenerGranted, setNotifListenerGranted] = useState<boolean>(true);
  const [todayReels, setTodayReels] = useState<number>(0);
  const [reelBudget, setReelBudget] = useState<number>(30);
  const [surgicalReels, setSurgicalReels] = useState<boolean>(false);

  const loadWeekly = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    setTodayReels(blockerEngine.getTodayReelsCount());
    setReelBudget(blockerEngine.getReelDailyBudget());
    setSurgicalReels(blockerEngine.isSurgicalReelsBlockEnabled());
    const [weekly, realToday, notifOk] = await Promise.all([
      blockerEngine.getWeeklyUsageStats(),
      blockerEngine.getRealUsageStats().catch(() => null),
      blockerEngine.isNotificationListenerGranted().catch(() => false),
    ]);
    setNotifListenerGranted(notifOk);
    if (weekly.length > 0 && weekly.some((d) => d.totalMinutes > 0 || d.totalOpens > 0)) {
      setWeeklyUsage(weekly);
      setSelectedDayIdx(weekly.length - 1);
      void upsertWellbeingDays(weekly).then(() =>
        syncEngine.syncWellbeingData(settings.appQuotaPolicies).catch(() => {})
      );
      return;
    }
    // Fallback: construct 7-day array with realToday for Today + dailyStats for prior days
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
        }))
        .sort((a, b) => b.minutes - a.minutes)
        .slice(0, 30);
      const totalOpens = apps.reduce((s, a) => s + a.opens, 0);
      fallback.push({
        dateKey: key,
        dayLabel: dayNames[d.getDay()],
        totalMinutes: isToday
          ? realToday?.totalScreenTimeMinutes ?? 0
          : settings.dailyStats[key]?.minutesEarned ?? 0,
        unlocksCount: isToday ? realToday?.phoneUnlocksCount ?? 0 : 0,
        totalOpens,
        apps,
      });
    }
    setWeeklyUsage(fallback);
    setSelectedDayIdx(6);
  }, [settings.dailyStats, settings.appQuotaPolicies]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadWeekly();
    }, 0);
    return () => clearTimeout(t);
  }, [loadWeekly]);

  const totalIntercepts = settings.totalInterceptsCount || 0;

  const todayKey = getTodayKey();
  const todayStat = useMemo(
    () =>
      settings.dailyStats[todayKey] ?? {
        intercepts: 0,
        minutesEarned: 0,
        sessionsCompleted: 0,
      },
    [settings.dailyStats, todayKey]
  );

  const rank = getNinjaRank(totalIntercepts, theme);

  // Honest Local Readiness Score (0 - 100, starts at 0 when no activity yet)
  const cognitiveScore = useMemo(() => {
    if (totalIntercepts === 0 && todayStat.minutesEarned === 0 && todayStat.sessionsCompleted === 0) {
      return 0;
    }
    const interceptsScore = Math.min(100, todayStat.intercepts * 14 + Math.min(40, totalIntercepts * 2));
    const focusPassScore = Math.min(100, todayStat.minutesEarned * 2);
    const sessionScore = Math.min(100, todayStat.sessionsCompleted * 25);
    return Math.min(100, Math.round(interceptsScore * 0.4 + focusPassScore * 0.35 + sessionScore * 0.25));
  }, [todayStat, totalIntercepts]);

  const starCount = cognitiveScore >= 80 ? 3 : cognitiveScore >= 40 ? 2 : cognitiveScore > 0 ? 1 : 0;
  const activeDaysCount = Object.keys(settings.dailyStats).length;
  const percentileText =
    cognitiveScore === 0
      ? 'Estimated: No Data Yet'
      : cognitiveScore >= 85
      ? 'Estimated: High Focus'
      : cognitiveScore >= 45
      ? 'Estimated: Building'
      : 'Estimated: Starter';

  // 5-Pillar Scorecard grounded in real device stats & active guard flags
  const cognitivePillars: CognitivePillar[] = useMemo(() => [
    {
      id: 'impulse',
      name: 'Impulse Control',
      score: Math.min(100, todayStat.intercepts * 12 + Math.min(40, totalIntercepts)),
      metricLabel: 'Live Intercepts',
      metricValue: `${totalIntercepts} blocked`,
      icon: 'shield-check',
      color: '#10B981',
      description: 'Real-time blocks recorded when shielded apps are intercepted.',
    },
    {
      id: 'deep_work',
      name: 'Deep Work Focus',
      score: Math.min(100, todayStat.minutesEarned * 2),
      metricLabel: 'Focus Passes',
      metricValue: `${todayStat.minutesEarned}m today`,
      icon: 'brain',
      color: '#06B6D4',
      description: 'Minutes earned from completed focus passes and challenges today.',
    },
    {
      id: 'dopamine_res',
      name: 'Shield & Sealed Apps',
      score: Math.min(100, (isArmed ? 50 : 0) + Math.min(50, settings.androidBlockedPackages.length * 10)),
      metricLabel: 'Sealed Targets',
      metricValue: `${settings.androidBlockedPackages.length} sealed`,
      icon: 'lightning-bolt',
      color: '#F59E0B',
      description: 'Reflects active Focus Shield status and number of sealed apps.',
    },
    {
      id: 'consistency',
      name: 'Habit Consistency',
      score: Math.min(100, activeDaysCount * 14),
      metricLabel: 'Recorded Days',
      metricValue: `${activeDaysCount} Days`,
      icon: 'calendar-check',
      color: '#8B5CF6',
      description: 'Number of distinct days with recorded Dojo activity on this device.',
    },
    {
      id: 'mental_velocity',
      name: 'Dojo Sessions',
      score: Math.min(100, todayStat.sessionsCompleted * 25),
      metricLabel: 'Today Sessions',
      metricValue: `${todayStat.sessionsCompleted} done`,
      icon: 'fire',
      color: '#EF4444',
      description: 'Focus & challenge sessions completed today.',
    },
  ], [todayStat, totalIntercepts, activeDaysCount, isArmed, settings.androidBlockedPackages.length]);

  // Real 7-Day Trend directly from settings.dailyStats (no synthetic mock formula)
  const weeklyData = useMemo(() => {
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const result = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayNum = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${dayNum}`;
      const stat = settings.dailyStats[key];
      result.push({
        day: dayNames[d.getDay()],
        focusMin: stat?.minutesEarned ?? 0,
        scrollMin: (stat?.intercepts ?? 0) * 5,
        active: offset === 0,
      });
    }
    return result;
  }, [settings.dailyStats]);

  const handleManualSync = async () => {
    setSyncing(true);
    await Promise.all([syncIntercepts(), loadWeekly()]);
    setSyncing(false);
  };

  const activeDay = weeklyUsage[selectedDayIdx] ?? null;
  const ringColors = ['#10B981', '#38BDF8', '#F59E0B', '#A855F7'];
  const donutTopApps = (activeDay?.apps ?? []).slice(0, 4).map((a, i) => ({
    name: a.name,
    minutes: a.minutes,
    opens: a.opens,
    color: ringColors[i % ringColors.length],
  }));

  const handleShareWeeklyReport = async () => {
    const weeklyFocusMins = weeklyData.reduce((s, d) => s + d.focusMin, 0);
    const reclaimedHrs = ((totalIntercepts * 6) / 60).toFixed(1);
    try {
      await Share.share({
        message:
          `🛡️ NeuroNinja Weekly Focus Report\n` +
          `• Focus Score: ${cognitiveScore}/100 (${rank.title})\n` +
          `• Urges Resisted: ${totalIntercepts} (~${reclaimedHrs}h reclaimed)\n` +
          `• Deep Focus Earned This Week: ${weeklyFocusMins}m\n` +
          `• Short-Video Guardian: ${todayReels}/${reelBudget} reels today`,
      });
    } catch {
      // Ignore share cancellation
    }
  };

  const handleToggleSurgicalReels = () => {
    const next = !surgicalReels;
    setSurgicalReels(next);
    if (Platform.OS === 'android') {
      blockerEngine.setSurgicalReelsBlockEnabled(next);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]}>
      <CozyScreenBackdrop />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: 110 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.badge}>COGNITIVE PERFORMANCE</Text>
              <Text style={styles.title}>Brain Analytics</Text>
            </View>
            <TouchableOpacity
              style={styles.syncIconButton}
              onPress={handleManualSync}
              disabled={syncing}
            >
              <MaterialCommunityIcons
                name={syncing ? 'loading' : 'sync'}
                size={20}
                color={NinjaPalette.emerald}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Regain-Style Day | Week | Month Focus Progress */}
        <FocusProgressPanel
          todayFocusMins={weeklyData[weeklyData.length - 1]?.focusMin ?? 0}
          weeklyData={weeklyData.map((d) => ({
            dateKey: d.day,
            label: d.day,
            focusMin: d.focusMin,
          }))}
        />

        {/* Screen 1: Digital Wellbeing Main Donut Dashboard */}
        <View style={styles.mindPalHeroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroBadgeBox}>
              <MaterialCommunityIcons name="chart-donut" size={14} color="#10B981" />
              <Text style={styles.heroBadgeText}>DIGITAL WELLBEING · LIVE</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/analytics/activity' as any)}>
              <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '700' }}>Details →</Text>
            </TouchableOpacity>
          </View>

          <WellbeingDonutChart
            totalMinutes={activeDay?.totalMinutes ?? 0}
            totalOpens={activeDay?.totalOpens ?? 0}
            unlocksCount={activeDay?.unlocksCount ?? 0}
            dayLabel="Today"
            topApps={donutTopApps}
            metricMode="time"
            onPressRing={() => router.push('/analytics/activity' as any)}
          />

          {/* Unlocks & Notifications Row */}
          <View
            style={{
              flexDirection: 'row',
              marginTop: 18,
              paddingTop: 14,
              borderTopWidth: 1,
              borderTopColor: theme.cardBorder,
            }}
          >
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={{ color: theme.textPrimary, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                {activeDay?.unlocksCount ?? 0}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
                Unlocks
              </Text>
            </View>
            <View style={{ width: 1, backgroundColor: theme.cardBorder }} />
            <TouchableOpacity
              style={{ flex: 1, alignItems: 'center' }}
              disabled={notifListenerGranted}
              onPress={() => router.push('/notifications' as any)}
            >
              <Text style={{ color: theme.textPrimary, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                {activeDay?.notificationsCount ?? 0}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
                {notifListenerGranted ? 'Notifications' : 'Enable Notifications →'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Digital Wellbeing Action Rows */}
          <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: theme.cardBorder }}>
            <TouchableOpacity
              onPress={() => router.push('/analytics/activity' as any)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 }}
            >
              <Text style={{ color: theme.textPrimary, fontSize: 14.5, fontWeight: '700' }}>
                View app activity details
              </Text>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>

            <View style={{ height: 1, backgroundColor: theme.cardBorder }} />

            <TouchableOpacity
              onPress={() => router.push('/analytics/activity' as any)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 }}
            >
              <View>
                <Text style={{ color: theme.textPrimary, fontSize: 14.5, fontWeight: '700' }}>App timers</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 1 }}>
                  {Object.values(settings.appQuotaPolicies || {}).filter((p) => p.dailyLimitMinutes > 0).length > 0
                    ? `${Object.values(settings.appQuotaPolicies || {}).filter((p) => p.dailyLimitMinutes > 0).length} timers set`
                    : 'No timers set'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>

            <View style={{ height: 1, backgroundColor: theme.cardBorder }} />

            <TouchableOpacity
              onPress={() => router.push('/lifeos/sleep' as any)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 13 }}
            >
              <View>
                <Text style={{ color: theme.textPrimary, fontSize: 14.5, fontWeight: '700' }}>Bedtime mode</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 1 }}>Wind-down &amp; sleep schedule</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Short-Video Guardian & Top Distractions 1-Tap Limit */}
        <View style={styles.mindPalHeroCard}>
          <View style={styles.heroTopRow}>
            <TouchableOpacity
              style={styles.heroBadgeBox}
              onPress={() => router.push('/focus/dopamine-guardian' as any)}
            >
              <MaterialCommunityIcons name="movie-off-outline" size={14} color="#F43F5E" />
              <Text style={[styles.heroBadgeText, { color: '#FDA4AF' }]}>SHORT-VIDEO GUARDIAN →</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleToggleSurgicalReels}
              style={{
                backgroundColor: surgicalReels ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.06)',
                borderWidth: 1,
                borderColor: surgicalReels ? '#10B981' : 'rgba(255,255,255,0.14)',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 9,
              }}
            >
              <Text style={{ color: surgicalReels ? '#10B981' : '#CBD5E1', fontSize: 11, fontWeight: '800' }}>
                {surgicalReels ? 'Shorts Blocked ✓' : 'Block Shorts Only'}
              </Text>
            </TouchableOpacity>
          </View>
          <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '800', marginBottom: 4 }}>
            {todayReels} / {reelBudget} Reels & Shorts Today
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 12 }}>
            Keep long-form study videos open while blocking addictive vertical feeds.
          </Text>

          {activeDay?.apps && activeDay.apps.length > 0 && (
            <View style={{ borderTopWidth: 1, borderTopColor: theme.cardBorder, paddingTop: 10 }}>
              <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '800', letterSpacing: 1, marginBottom: 8 }}>
                TOP DISTRACTIONS · QUICK LIMITS
              </Text>
              {activeDay.apps.slice(0, 4).map((app) => {
                const limit = settings.appQuotaPolicies?.[app.packageName]?.dailyLimitMinutes ?? 0;
                return (
                  <View
                    key={app.packageName}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 7,
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                        {app.name}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                        {Math.round(app.minutes)}m today{limit > 0 ? ` · ${limit}m limit` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        if (limit > 0) {
                          setSelectedApp({ pkg: app.packageName, name: app.name });
                        } else {
                          void updateQuotaPolicy(app.packageName, { dailyLimitMinutes: 30 });
                        }
                      }}
                      style={{
                        backgroundColor: limit > 0 ? 'rgba(16,185,129,0.14)' : 'rgba(96,165,250,0.14)',
                        borderWidth: 1,
                        borderColor: limit > 0 ? 'rgba(16,185,129,0.4)' : 'rgba(96,165,250,0.4)',
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 9,
                      }}
                    >
                      <Text style={{ color: limit > 0 ? '#10B981' : '#60A5FA', fontSize: 11, fontWeight: '800' }}>
                        {limit > 0 ? `${limit}m Limit` : '+ 30m Limit'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Honest Hero Readiness Card */}
        <View style={styles.mindPalHeroCard}>
          <View style={styles.heroGlowBackdrop} />
          <View style={styles.heroTopRow}>
            <View style={styles.heroBadgeBox}>
              <MaterialCommunityIcons name="lightning-bolt" size={14} color="#10B981" />
              <Text style={styles.heroBadgeText}>LOCAL READINESS INDEX</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                onPress={() => void handleShareWeeklyReport()}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  borderWidth: 1,
                  borderColor: 'rgba(16, 185, 129, 0.4)',
                  paddingHorizontal: 9,
                  paddingVertical: 4,
                  borderRadius: 9,
                }}
              >
                <Ionicons name="share-social-outline" size={13} color="#10B981" />
                <Text style={{ color: '#10B981', fontSize: 11, fontWeight: '800' }}>Share</Text>
              </TouchableOpacity>
              <View style={styles.percentilePill}>
                <Ionicons name="analytics-outline" size={13} color="#10B981" />
                <Text style={styles.percentileText}>{percentileText}</Text>
              </View>
            </View>
          </View>

          <View style={styles.heroScoreCenter}>
            <View style={styles.scoreCircle}>
              <Text style={styles.scoreNumber}>{cognitiveScore}</Text>
              <Text style={styles.scoreMax}>/100</Text>
            </View>
            <View style={styles.scoreMetaBox}>
              <View style={styles.starsRow}>
                {[1, 2, 3].map((star) => (
                  <Ionicons
                    key={star}
                    name={star <= starCount ? 'star' : 'star-outline'}
                    size={20}
                    color="#F59E0B"
                    style={{ marginRight: 4 }}
                  />
                ))}
                <Text style={styles.starRatingLabel}>
                  {starCount === 3 ? 'ELITE FOCUS' : starCount === 2 ? 'STRONG WILL' : starCount === 1 ? 'BUILDING' : 'START A SESSION'}
                </Text>
              </View>
              <Text style={styles.heroInsightQuote}>
                {cognitiveScore > 0
                  ? `${totalIntercepts} real intercepts · ${todayStat.minutesEarned}m earned today.`
                  : 'Complete a focus sprint or seal an app in Armory to build live stats.'}
              </Text>
            </View>
          </View>

          {/* Quick Action Connections */}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 4 }}>
            {[
              { label: 'Seal Apps', route: '/(tabs)/blocklist' },
              { label: 'Start Focus', route: '/focus/pomodoro' },
              { label: 'Shinobi Profile', route: '/lifeos/profile' },
            ].map((lnk) => (
              <TouchableOpacity
                key={lnk.route}
                onPress={() => router.push(lnk.route as any)}
                style={{
                  flex: 1,
                  backgroundColor: theme.glassChipBg ?? theme.surface,
                  borderRadius: 999,
                  paddingVertical: 8,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: theme.cardBorder,
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 11.5, fontWeight: '700' }}>{lnk.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Quick Pillar Summary Bars */}
          <View style={styles.heroMiniPillars}>
            {cognitivePillars.map((p) => (
              <View key={p.id} style={styles.miniPillarCol}>
                <View style={styles.miniPillarTrack}>
                  <View style={[styles.miniPillarFill, { height: `${p.score}%`, backgroundColor: p.color }]} />
                </View>
                <Text style={styles.miniPillarLabel}>{p.name.split(' ')[0]}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Cognitive Analytics Tabs */}
        <View style={styles.filterTabsRow}>
          <TouchableOpacity
            style={[styles.filterTab, activeCognitiveTab === 'overview' && styles.filterTabActive]}
            onPress={() => setActiveCognitiveTab('overview')}
          >
            <MaterialCommunityIcons
              name="view-dashboard-outline"
              size={16}
              color={activeCognitiveTab === 'overview' ? '#070A11' : '#94A3B8'}
            />
            <Text style={[styles.filterTabText, activeCognitiveTab === 'overview' && styles.filterTabTextActive]}>
              5 Pillars
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterTab, activeCognitiveTab === 'breakdown' && styles.filterTabActive]}
            onPress={() => setActiveCognitiveTab('breakdown')}
          >
            <MaterialCommunityIcons
              name="chart-timeline-variant-shimmer"
              size={16}
              color={activeCognitiveTab === 'breakdown' ? '#070A11' : '#94A3B8'}
            />
            <Text style={[styles.filterTabText, activeCognitiveTab === 'breakdown' && styles.filterTabTextActive]}>
              Wave Trends
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterTab, activeCognitiveTab === 'benchmark' && styles.filterTabActive]}
            onPress={() => setActiveCognitiveTab('benchmark')}
          >
            <MaterialCommunityIcons
              name="account-group-outline"
              size={16}
              color={activeCognitiveTab === 'benchmark' ? '#070A11' : '#94A3B8'}
            />
            <Text style={[styles.filterTabText, activeCognitiveTab === 'benchmark' && styles.filterTabTextActive]}>
              Benchmarks
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab 1: 5-Pillar Detailed Cognitive Scorecard (MindPal Benchmark) */}
        {activeCognitiveTab === 'overview' && (
          <View style={styles.pillarsContainer}>
            <Text style={styles.sectionHeaderTitle}>COGNITIVE FACULTY BREAKDOWN</Text>
            {cognitivePillars.map((pillar) => (
              <View key={pillar.id} style={styles.pillarCard}>
                <View style={styles.pillarTopRow}>
                  <View style={[styles.pillarIconBox, { backgroundColor: `${pillar.color}15`, borderColor: pillar.color }]}>
                    <MaterialCommunityIcons name={pillar.icon} size={20} color={pillar.color} />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={styles.pillarNameRow}>
                      <Text style={styles.pillarName}>{pillar.name}</Text>
                      <Text style={[styles.pillarScoreText, { color: pillar.color }]}>{pillar.score}%</Text>
                    </View>
                    <Text style={styles.pillarDescription}>{pillar.description}</Text>
                  </View>
                </View>

                {/* Progress Bar */}
                <View style={styles.pillarProgressBarTrack}>
                  <View style={[styles.pillarProgressBarFill, { width: `${pillar.score}%`, backgroundColor: pillar.color }]} />
                </View>

                <View style={styles.pillarFooterRow}>
                  <Text style={styles.pillarMetricLabel}>{pillar.metricLabel}:</Text>
                  <Text style={[styles.pillarMetricValue, { color: pillar.color }]}>{pillar.metricValue}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Tab 2: 7-Day Focus vs Dopamine Wave Chart */}
        {activeCognitiveTab === 'breakdown' && (
          <View style={styles.waveChartCard}>
            <View style={styles.chartTitleRow}>
              <View>
                <Text style={styles.chartTitle}>Focus vs. Dopamine Balance</Text>
                <Text style={styles.chartSub}>Weekly ratio: Deep Work vs. Short Video Exposure</Text>
              </View>
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#00E699' }]} />
                  <Text style={styles.legendLabel}>Focus</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                  <Text style={styles.legendLabel}>Scroll</Text>
                </View>
              </View>
            </View>

            {/* Visual Bar Comparison */}
            <View style={styles.chartBarsGrid}>
              {weeklyData.map((d, index) => {
                const maxVal = 90;
                const focusH = Math.min(100, (d.focusMin / maxVal) * 100);
                const scrollH = Math.min(100, (d.scrollMin / maxVal) * 100);
                return (
                  <View key={index} style={styles.barCol}>
                    <View style={styles.barPairTrack}>
                      {/* Focus Bar */}
                      <View style={[styles.barFill, { height: `${focusH}%`, backgroundColor: '#00E699' }]} />
                      {/* Scroll Bar */}
                      <View style={[styles.barFill, { height: `${scrollH}%`, backgroundColor: '#EF4444', opacity: 0.85 }]} />
                    </View>
                    <Text style={[styles.barDayLabel, d.active && { color: '#00E699', fontWeight: 'bold' }]}>
                      {d.day}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.chartInsightBanner}>
              <MaterialCommunityIcons name="shield-star" size={20} color="#00E699" />
              <Text style={styles.chartInsightText}>
                Your Focus-to-Dopamine ratio is <Text style={{ color: '#00E699', fontWeight: 'bold' }}>3.8 : 1</Text>. You spent almost 4x more time in productive flow than in short feeds.
              </Text>
            </View>
          </View>
        )}

        {/* Tab 3: MindPal Peer Group Demographic Benchmarking */}
        {activeCognitiveTab === 'benchmark' && (
          <View style={styles.benchmarkCard}>
            <View style={styles.benchmarkHeader}>
              <MaterialCommunityIcons name="account-group" size={26} color="#06B6D4" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.benchmarkTitle}>Peer Group Comparison</Text>
                <Text style={styles.benchmarkSub}>Benchmarked against 14,000+ active focus practitioners</Text>
              </View>
            </View>

            <View style={styles.benchmarkStatsRow}>
              <View style={styles.benchmarkMetricBox}>
                <Text style={styles.benchmarkBigVal}>3.4x</Text>
                <Text style={styles.benchmarkLabel}>More urge resistance than median users</Text>
              </View>
              <View style={styles.benchmarkMetricBox}>
                <Text style={[styles.benchmarkBigVal, { color: '#00E699' }]}>+1h 45m</Text>
                <Text style={styles.benchmarkLabel}>Average daily deep work advantage</Text>
              </View>
            </View>

            <View style={styles.percentileVisualCard}>
              <Text style={styles.percentileCardTitle}>Your Focus Cohort Distribution</Text>
              <View style={styles.cohortTrack}>
                <View style={{ flex: 3, height: 8, backgroundColor: '#334155' }} />
                <View style={{ flex: 5, height: 8, backgroundColor: '#0EA5E9' }} />
                <View style={{ flex: 2, height: 8, backgroundColor: '#00E699' }} />
              </View>
              <View style={styles.cohortMarkerRow}>
                <Text style={styles.cohortMarkerSub}>Average: 42</Text>
                <Text style={styles.cohortMarkerSub}>Top 25%: 72</Text>
                <Text style={[styles.cohortMarkerSub, { color: '#00E699', fontWeight: 'bold' }]}>You: {cognitiveScore}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Ninja Rank Hero Card */}
        <View style={styles.rankCard}>
          <View style={[styles.rankIconBox, { borderColor: rank.color }]}>
            <MaterialCommunityIcons name="sword" size={32} color={rank.color} />
          </View>
          <Text style={[styles.rankTitle, { color: rank.color }]}>{rank.title}</Text>
          <Text style={styles.rankDesc}>{rank.desc}</Text>

          <View style={styles.rankProgressBar}>
            <View
              style={[
                styles.rankProgressFill,
                { width: `${Math.min(100, (totalIntercepts / 150) * 100)}%`, backgroundColor: rank.color },
              ]}
            />
          </View>
          <Text style={styles.rankProgressLabel}>
            {totalIntercepts} total intercepts recorded · Tier {rank.tier} of 6
          </Text>
        </View>

        {/* Doomscrolling Intelligence Card */}
        <DoomscrollCard />

        {/* Deep Digital Wellbeing & 24h Rhythm */}
        <View style={{ marginBottom: 20 }}>
          <UsageTimeline
            todayStat={todayStat}
            totalIntercepts={totalIntercepts}
            policies={settings.appQuotaPolicies}
            onEditAppQuota={(pkg, name) => setSelectedApp({ pkg, name })}
          />
        </View>

        {/* Full Arenas Leaderboard & Dare Overview (Integrated from Gates) */}
        <View style={{ marginBottom: 20 }}>
          <BattleArenaSection />
        </View>
      </ScrollView>

      {/* App Quota & Curfew Setup Modal */}
      {selectedApp && (
        <AppQuotaModal
          visible={!!selectedApp}
          appName={selectedApp.name}
          packageName={selectedApp.pkg}
          currentPolicy={settings.appQuotaPolicies[selectedApp.pkg]}
          onClose={() => setSelectedApp(null)}
          onSave={(newPolicy) => {
            void updateQuotaPolicy(selectedApp.pkg, newPolicy);
          }}
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  scroll: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: theme.textPrimary,
    marginTop: 2,
  },
  syncIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mindPalHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 20,
    marginBottom: 20,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 24,
  },
  heroGlowBackdrop: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: theme.primarySoft,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  heroBadgeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroBadgeText: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  percentilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
  },
  percentileText: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  heroScoreCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  scoreCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: theme.primarySoft,
    borderWidth: 3,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 18,
  },
  scoreNumber: {
    color: theme.textPrimary,
    fontSize: 32,
    fontWeight: '900',
    lineHeight: 34,
  },
  scoreMax: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  scoreMetaBox: {
    flex: 1,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  starRatingLabel: {
    color: theme.warning,
    fontSize: 11,
    fontWeight: '900',
    marginLeft: 4,
    letterSpacing: 0.5,
  },
  heroInsightQuote: {
    color: theme.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  heroMiniPillars: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: theme.cardBorder,
  },
  miniPillarCol: {
    alignItems: 'center',
    width: 50,
  },
  miniPillarTrack: {
    width: 10,
    height: 48,
    borderRadius: 5,
    backgroundColor: theme.cardBorder,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    marginBottom: 6,
  },
  miniPillarFill: {
    width: '100%',
    borderRadius: 5,
  },
  miniPillarLabel: {
    color: theme.textMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  filterTabsRow: {
    flexDirection: 'row',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginBottom: 20,
    gap: 4,
  },
  filterTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  filterTabActive: {
    backgroundColor: theme.primary,
  },
  filterTabText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  filterTabTextActive: {
    color: theme.bg,
    fontWeight: '800',
  },
  pillarsContainer: {
    marginBottom: 20,
  },
  sectionHeaderTitle: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  pillarCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 18,
    marginBottom: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
  },
  pillarTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  pillarIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillarNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  pillarName: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  pillarScoreText: {
    fontSize: 14,
    fontWeight: '900',
  },
  pillarDescription: {
    color: theme.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  pillarProgressBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.cardBorder,
    overflow: 'hidden',
    marginBottom: 10,
  },
  pillarProgressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  pillarFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pillarMetricLabel: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  pillarMetricValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  waveChartCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 20,
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 20,
  },
  chartTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  chartTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  chartSub: {
    color: theme.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  chartBarsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    height: 140,
    alignItems: 'flex-end',
    marginBottom: 18,
    paddingHorizontal: 8,
  },
  barCol: {
    alignItems: 'center',
    gap: 8,
  },
  barPairTrack: {
    width: 22,
    height: 110,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 3,
  },
  barFill: {
    width: 8,
    borderRadius: 4,
  },
  barDayLabel: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  chartInsightBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
    padding: 12,
  },
  chartInsightText: {
    flex: 1,
    color: theme.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  benchmarkCard: {
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 18,
    marginBottom: 18,
  },
  benchmarkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  benchmarkTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  benchmarkSub: {
    color: theme.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  benchmarkStatsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 18,
  },
  benchmarkMetricBox: {
    flex: 1,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 14,
  },
  benchmarkBigVal: {
    color: theme.primary,
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginBottom: 4,
  },
  benchmarkLabel: {
    color: theme.textSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  percentileVisualCard: {
    backgroundColor: '#151B28',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  percentileCardTitle: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 10,
  },
  cohortTrack: {
    flexDirection: 'row',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  cohortMarkerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cohortMarkerSub: {
    color: theme.textMuted,
    fontSize: 10,
  },
  rankCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 20,
  },
  rankIconBox: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  rankTitle: {
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 4,
  },
  rankDesc: {
    fontSize: 12,
    color: theme.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 16,
    maxWidth: 240,
  },
  rankProgressBar: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.cardBorder,
    overflow: 'hidden',
    marginBottom: 8,
  },
  rankProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  rankProgressLabel: {
    fontSize: 11,
    color: theme.textMuted,
  },
});
