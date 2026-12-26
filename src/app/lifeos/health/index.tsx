import React, { useCallback, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../../components/ui/CozyGlassKit';
import { YearInPixelsCard } from '../../../components/cozy-widgets/YearInPixelsCard';
import { AmaidhiHeroCard } from '../../../components/mind/AmaidhiHeroCard';
import { BrainWorkoutCard } from '../../../components/mind/BrainWorkoutCard';
import {
  MOOD_QUADRANTS,
  getTimeOfDayGreeting,
  type MoodQuadrant,
} from '../../../services/health/mind-catalog';
import {
  getMindInsightsSummary,
  getRecentMindSessions,
  getTodayMindCheckIns,
  type MindCheckIn,
  type MindInsightsSummary,
} from '../../../services/health/mind-engine';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

interface MindToolTile {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  route: string;
}

const MIND_TOOLS: MindToolTile[] = [
  {
    id: 'mood',
    title: 'Mood Meter',
    subtitle: '4-quadrant check-in',
    icon: 'happy-outline',
    color: '#F2B84B',
    route: '/lifeos/health/check-in',
  },
  {
    id: 'calm',
    title: 'Calm Studio',
    subtitle: 'Breath, ground & audio',
    icon: 'leaf-outline',
    color: '#6AB592',
    route: '/lifeos/health/calm',
  },
  {
    id: 'meditate',
    title: 'Mind Courses',
    subtitle: 'Timers, NSDR & tracks',
    icon: 'moon-outline',
    color: '#818CF8',
    route: '/lifeos/health/meditate',
  },
  {
    id: 'reflect',
    title: 'CBT Reframe',
    subtitle: 'Untangle heavy thoughts',
    icon: 'sparkles-outline',
    color: '#E58FA8',
    route: '/lifeos/health/reflect',
  },
  {
    id: 'insights',
    title: 'Mind Insights',
    subtitle: 'Pixels & mood patterns',
    icon: 'analytics-outline',
    color: '#38BDF8',
    route: '/lifeos/health/insights',
  },
  {
    id: 'sleep',
    title: 'Sleep Sanctuary',
    subtitle: 'Bedtime, sounds & diary',
    icon: 'bed-outline',
    color: '#7C93C3',
    route: '/lifeos/sleep',
  },
];

export default function AmaidhiSanctuaryScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [todayCheckIns, setTodayCheckIns] = useState<MindCheckIn[]>([]);
  const [insights, setInsights] = useState<MindInsightsSummary | null>(null);
  const [calmToday, setCalmToday] = useState(false);

  const loadData = useCallback(() => {
    void (async () => {
      try {
        const [todayRows, summary, sessions] = await Promise.all([
          getTodayMindCheckIns(),
          getMindInsightsSummary(84),
          getRecentMindSessions(1),
        ]);
        setTodayCheckIns(todayRows);
        setInsights(summary);
        setCalmToday(sessions.length > 0);
      } catch (e) {
        console.warn('[AmaidhiSanctuary] load error:', e);
      }
    })();
  }, []);

  useFocusEffect(loadData);

  const timeGreeting = getTimeOfDayGreeting();
  const latestCheckIn = todayCheckIns[0] ?? null;
  const activeQuadrant: MoodQuadrant | null = latestCheckIn?.quadrant ?? null;
  const quadMeta = activeQuadrant ? MOOD_QUADRANTS[activeQuadrant] : null;

  const heroTitle = quadMeta
    ? `Feeling ${latestCheckIn?.emotions[0] ?? quadMeta.title}`
    : 'Amaidhi Sanctuary';
  const heroMessage = quadMeta ? quadMeta.amaidhiLine : timeGreeting.greeting;
  const heroPose = quadMeta ? quadMeta.mascotPose : timeGreeting.defaultPose;
  const heroTint = quadMeta ? quadMeta.color : theme.moduleColors?.health ?? '#6AB592';

  const rituals = [
    {
      id: 'checkin',
      label: 'Check-In',
      done: todayCheckIns.length > 0,
      icon: 'happy-outline',
      route: '/lifeos/health/check-in',
    },
    {
      id: 'breath',
      label: '2m Calm',
      done: calmToday,
      icon: 'leaf-outline',
      route: '/lifeos/health/calm',
    },
    {
      id: 'brain',
      label: 'Brain Boost',
      done: false,
      icon: 'flash-outline',
      route: '/lifeos/arena',
    },
    {
      id: 'journal',
      label: 'Gratitude',
      done: false,
      icon: 'journal-outline',
      route: '/lifeos/journal',
    },
  ];

  const handleOpen = (route: string) => {
    void Haptics.selectionAsync();
    router.push(route as any);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={heroTint} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.back()}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTitleCol}>
          <Text style={styles.headerKicker}>NEUROHEALTH MIND</Text>
          <Text style={styles.headerTitle}>Amaidhi</Text>
        </View>
        <TouchableOpacity
          style={[
            styles.sosPill,
            { backgroundColor: hexToRgba('#E57373', theme.isDark ? 0.24 : 0.16) },
          ]}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            router.push('/lifeos/health/calm?mode=breathe&pattern=sigh' as any);
          }}
        >
          <Ionicons name="heart" size={13} color="#E57373" />
          <Text style={styles.sosText}>SOS Calm</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Companion Hero */}
        <AmaidhiHeroCard
          badge={quadMeta ? `TODAY · ${todayCheckIns.length} CHECK-IN` : timeGreeting.badge}
          title={heroTitle}
          message={heroMessage}
          pose={heroPose}
          accentColor={heroTint}
          streakDays={insights?.gentleStreakDays ?? 0}
          ctaLabel={quadMeta ? 'Check In Again' : 'Quick Check-In'}
          onPressCta={() => handleOpen('/lifeos/health/check-in')}
          secondaryLabel="Breathe"
          onPressSecondary={() => handleOpen('/lifeos/health/calm')}
        />

        {/* Daily Gentle Rituals */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Gentle Daily Rhythm</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.ritualRow}
          >
            {rituals.map((r) => (
              <TouchableOpacity
                key={r.id}
                activeOpacity={0.8}
                style={[
                  styles.ritualPill,
                  r.done && {
                    borderColor: theme.primary,
                    backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.2 : 0.14),
                  },
                ]}
                onPress={() => handleOpen(r.route)}
              >
                <Ionicons
                  name={(r.done ? 'checkmark-circle' : r.icon) as any}
                  size={16}
                  color={r.done ? theme.primary : theme.textSecondary}
                />
                <Text
                  style={[
                    styles.ritualLabel,
                    r.done && { color: theme.primary },
                  ]}
                >
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Quiet Stats Strip */}
        <View style={styles.statsStrip}>
          <CozyGlassCard style={styles.statCard} onPress={() => handleOpen('/lifeos/health/insights')}>
            <Text style={styles.statVal}>{insights?.calmMinutes7d ?? 0}m</Text>
            <Text style={styles.statLbl}>Calm · 7d</Text>
          </CozyGlassCard>
          <CozyGlassCard style={styles.statCard} onPress={() => handleOpen('/lifeos/health/insights')}>
            <Text style={styles.statVal}>{insights?.totalCheckIns ?? 0}</Text>
            <Text style={styles.statLbl}>Check-Ins</Text>
          </CozyGlassCard>
          <CozyGlassCard style={styles.statCard} onPress={() => handleOpen('/lifeos/health/reflect')}>
            <Text style={styles.statVal}>{insights?.totalReframes ?? 0}</Text>
            <Text style={styles.statLbl}>Reframes</Text>
          </CozyGlassCard>
        </View>

        {/* Mind Tools Bento Grid */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Mind Sanctuary</Text>
          <View style={styles.grid}>
            {MIND_TOOLS.map((tool) => (
              <TouchableOpacity
                key={tool.id}
                activeOpacity={0.84}
                style={[
                  styles.toolTile,
                  {
                    backgroundColor: theme.glassSurface ?? theme.card,
                    borderColor: theme.cardBorder,
                  },
                ]}
                onPress={() => handleOpen(tool.route)}
              >
                <View
                  style={[
                    styles.toolIconWrap,
                    { backgroundColor: hexToRgba(tool.color, theme.isDark ? 0.22 : 0.16) },
                  ]}
                >
                  <Ionicons name={tool.icon as any} size={20} color={tool.color} />
                </View>
                <Text style={styles.toolTitle}>{tool.title}</Text>
                <Text style={styles.toolSub}>{tool.subtitle}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Daily 3-Game Brain Workout (Arena Bridge) */}
        <BrainWorkoutCard
          quadrant={activeQuadrant}
          onLaunchGame={(slug) => handleOpen(`/lifeos/arena/${slug}`)}
          onOpenArena={() => handleOpen('/lifeos/arena')}
        />

        {/* Real Year in Pixels Preview */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => handleOpen('/lifeos/health/insights')}
        >
          <YearInPixelsCard
            moods={insights?.pixelMoods.map((p) => p.mood)}
            onTapPixel={() => handleOpen('/lifeos/health/insights')}
          />
        </TouchableOpacity>

        {/* Gentle Cross-Links */}
        <View style={styles.linksRow}>
          <TouchableOpacity
            style={styles.linkChip}
            onPress={() => handleOpen('/lifeos/journal')}
          >
            <Ionicons name="journal-outline" size={15} color={theme.textSecondary} />
            <Text style={styles.linkText}>Neuro Journal</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.linkChip}
            onPress={() => handleOpen('/focus/dopamine-guardian')}
          >
            <Ionicons name="shield-checkmark-outline" size={15} color={theme.textSecondary} />
            <Text style={styles.linkText}>Dopamine Shield</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.linkChip}
            onPress={() => handleOpen('/lifeos/body')}
          >
            <Ionicons name="water-outline" size={15} color={theme.textSecondary} />
            <Text style={styles.linkText}>Body & Water</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      <LifeOSMascotChatFab buddy="uyir" domain="Health Hub" />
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
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 10,
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    headerTitleCol: {
      flex: 1,
    },
    headerKicker: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.9,
      color: theme.textMuted,
    },
    headerTitle: {
      fontSize: 21,
      fontWeight: '800',
      color: theme.textPrimary,
      letterSpacing: -0.3,
    },
    sosPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: 'rgba(229, 115, 115, 0.35)',
    },
    sosText: {
      fontSize: 12,
      fontWeight: '800',
      color: '#E57373',
    },
    scroll: {
      paddingHorizontal: 16,
      paddingBottom: 40,
      gap: 16,
    },
    sectionBlock: {
      gap: 10,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: theme.textPrimary,
      letterSpacing: -0.2,
    },
    ritualRow: {
      gap: 8,
      paddingRight: 8,
    },
    ritualPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    ritualLabel: {
      fontSize: 12.5,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    statsStrip: {
      flexDirection: 'row',
      gap: 10,
    },
    statCard: {
      flex: 1,
      padding: 12,
      alignItems: 'center',
      borderRadius: 20,
      gap: 2,
    },
    statVal: {
      fontSize: 19,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    statLbl: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    toolTile: {
      width: '48%',
      flexGrow: 1,
      borderRadius: 22,
      borderWidth: 1.2,
      padding: 14,
      gap: 6,
    },
    toolIconWrap: {
      width: 38,
      height: 38,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    toolTitle: {
      fontSize: 14.5,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    toolSub: {
      fontSize: 11.5,
      color: theme.textSecondary,
    },
    linksRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: -6,
    },
    linkChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    linkText: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.textSecondary,
    },
  });
