import React, { useState, useEffect, useCallback, useRef } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Animated,
  Easing,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CozyIcon } from '../../../components/ui/CozyIcon';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyPressScale } from '../../../components/ui/CozyMotionKit';
import { CyclePhaseHeroRing } from '../../../components/cycle/CyclePhaseHeroRing';
import { FlowVolumeSelector } from '../../../components/cycle/FlowVolumeSelector';
import { CycleCalendarView } from '../../../components/cycle/CycleCalendarView';
import { SymptomReliefKit } from '../../../components/cycle/SymptomReliefKit';
import { BBTAnimatedChart } from '../../../components/cycle/BBTAnimatedChart';
import { CycleInsightsCard } from '../../../components/cycle/CycleInsightsCard';
import { CycleSettingsSheet } from '../../../components/cycle/CycleSettingsSheet';
import { getCyclePalette, resolveCozyPhase } from '../../../components/cycle/cycle-theme';
import { FastingHeroRing } from '../../../components/fasting/FastingHeroRing';
import { AutophagyStageTimeline } from '../../../components/fasting/AutophagyStageTimeline';
import { BreakFastSummarySheet } from '../../../components/fasting/BreakFastSummarySheet';
import { FastingHistoryStatsCard } from '../../../components/fasting/FastingHistoryStatsCard';
import {
  cancelFastingNotifications,
  scheduleFastingMilestones,
} from '../../../services/body/fasting-notifications';
import type { FastingSession } from '../../../services/body/body-types';
import { getFastingPalette, FASTING_MODES, type FastingModeId } from '../../../components/fasting/fasting-theme';
import { CrystalWaterGlass } from '../../../components/hydration/CrystalWaterGlass';
import { HydrationTimelineCard } from '../../../components/hydration/HydrationTimelineCard';
import { HydrationStatsCard } from '../../../components/hydration/HydrationStatsCard';
import { CozyMacroFuelCard } from '../../../components/nutrition/CozyMacroFuelCard';
import { CozyLoggedFuelCard } from '../../../components/nutrition/CozyLoggedFuelCard';
import { QuickFoodSearchSheet } from '../../../components/nutrition/QuickFoodSearchSheet';
import { MacroTrendStatsCard } from '../../../components/nutrition/MacroTrendStatsCard';
import { CozyAnthropometricLabCard } from '../../../components/vitals/CozyAnthropometricLabCard';
import { WeightTrendHistoryCard } from '../../../components/vitals/WeightTrendHistoryCard';
import type { BodyMetric } from '../../../services/body/body-types';
import type { MealItem } from '../../../services/body/body-types';
import { healthConnectService } from '../../../services/health/health-connect-service';
import type { WaterEntry } from '../../../services/body/body-types';
import { resolveMascotSource } from '../../../constants/mascots';
import { Image as ExpoImage } from 'expo-image';
import { useNinjaTheme } from '../../../context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaBack } from '../../../hooks/use-ninja-back';
import { neuroBodyEngine } from '../../../services/body/neurobody-engine';
import { womensHealthEngine } from '../../../services/body/womens-health-engine';
import { neuroHealthEngine } from '../../../services/health/neurohealth-engine';
import type {
  BodyDaySummary,
  MealType,
  FastingProtocol,
  FluidType,
  WomensHealthMode,
  FlowLevel,
  CervicalMucus,
} from '../../../services/body/body-types';
import {
  FASTING_BIO_STAGES,
  FASTING_PROTOCOLS,
  FLUID_TYPES,
  HEALTH_MODES,
  FLOW_LEVELS,
  CYCLE_SYMPTOMS,
  CYCLE_MOODS,
} from '../../../services/body/body-types';
import type {
  MoodRating,
  BreathingPattern,
} from '../../../services/health/health-types';
import {
  MOOD_RATING_META,
  BREATHING_PATTERNS,
} from '../../../services/health/health-types';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useThemedStyles } from '../../../context/theme-context';

type BodyTab = 'cycle' | 'fasting' | 'hydration' | 'nutrition' | 'metrics';

let cachedBodySummary: BodyDaySummary | null = null;

function createInstantDefaultSummary(): BodyDaySummary {
  const today = new Date().toISOString().split('T')[0];
  return {
    date: today,
    vitalityScore: {
      total: 0,
      hydration: 0,
      fasting: 0,
      nutrition: 0,
      bodycare: 0,
      mindfulness: 0,
      status: 'moderate',
      statusLabel: 'SYNCING VITALITY...',
      statusColor: '#38BDF8',
      buffDescription: 'Updating your live stats in the background',
    },
    waterTotalMl: 0,
    waterTargetMl: 2500,
    waterPercentage: 0,
    activeFast: null,
    fastingElapsedHours: 0,
    fastingBioStage: FASTING_BIO_STAGES[0],
    totalCalories: 0,
    calorieGoal: 1950,
    totalProtein: 0,
    proteinGoal: 120,
    totalCarbs: 0,
    totalFats: 0,
    meals: [],
    latestMetric: null,
    profile: {
      userId: 'default_user',
      gender: 'female',
      age: 26,
      heightCm: 165,
      targetWeightKg: 58,
      defaultWaterTargetMl: 2500,
      preferredFastingProtocol: '16:8',
      calorieGoal: 1950,
      proteinGoal: 120,
      carbsGoal: 200,
      fatsGoal: 60,
      activityLevel: 'moderately_active',
      updatedAt: new Date().toISOString(),
    },
  };
}

export default function NeuroBodyScreen() {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const [activeTab, setActiveTab] = useState<BodyTab>('cycle');
  const loadedTabsRef = useRef<Set<BodyTab>>(new Set());
  const [isSyncing, setIsSyncing] = useState<boolean>(!cachedBodySummary);
  const [vitalityPulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(vitalityPulse, {
          toValue: 1.06,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(vitalityPulse, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [vitalityPulse]);
  const [cycleSubTab, setCycleSubTab] = useState<'today' | 'calendar' | 'care'>('today');
  const [cycleSettingsOpen, setCycleSettingsOpen] = useState(false);
  const [bbtHistory, setBbtHistory] = useState<number[]>([]);
  const [fastModeId, setFastModeId] = useState<FastingModeId>('16:8');
  const [fastSummaryOpen, setFastSummaryOpen] = useState(false);
  const [lastFastHours, setLastFastHours] = useState(0);
  const [waterPourTrigger, setWaterPourTrigger] = useState(0);
  const waterWriteChainRef = React.useRef<Promise<void>>(Promise.resolve());
  const [lastWaterLabel, setLastWaterLabel] = useState('+250ml');
  const [waterEntries, setWaterEntries] = useState<WaterEntry[]>([]);
  const [waterStats, setWaterStats] = useState({
    streak: 0,
    avgMl: 0,
    bestDayMl: 0,
    last7Days: [] as { label: string; totalMl: number; targetMl: number }[],
  });
  const [customWaterOpen, setCustomWaterOpen] = useState(false);
  const [customWaterDraft, setCustomWaterDraft] = useState('330');
  const [foodSearchOpen, setFoodSearchOpen] = useState(false);
  const [recentFavMeals, setRecentFavMeals] = useState<MealItem[]>([]);
  const [nutriStats, setNutriStats] = useState({
    avgCalories: 0,
    avgProtein: 0,
    daysOnTarget: 0,
    last7Days: [] as { label: string; calories: number; protein: number }[],
  });
  const [metricHistory, setMetricHistory] = useState<BodyMetric[]>([]);
  const [weightTrend, setWeightTrend] = useState<{
    movingAvgKg: number | null;
    deltaKg: number | null;
    weeklyRateKg: number | null;
    whr: number | null;
    points: { date: string; raw: number; ema: number }[];
  }>({
    movingAvgKg: null,
    deltaKg: null,
    weeklyRateKg: null,
    whr: null,
    points: [],
  });

  const refreshMetricExtras = useCallback(() => {
    void Promise.all([
      neuroBodyEngine.getMetricHistory(20),
      neuroBodyEngine.getWeightTrendStats(),
    ]).then(([hist, tr]) => {
      setMetricHistory(hist);
      setWeightTrend(tr);
    });
  }, []);

  const refreshNutritionExtras = useCallback(() => {
    void Promise.all([
      neuroBodyEngine.getRecentFavoriteMeals(6),
      neuroBodyEngine.getNutritionHistoryStats(7),
    ]).then(([favs, st]) => {
      setRecentFavMeals(favs);
      setNutriStats(st);
    });
  }, []);

  const refreshWaterExtras = useCallback(() => {
    void Promise.all([
      neuroBodyEngine.getWaterLog(),
      neuroBodyEngine.getWaterHistoryStats(7),
    ]).then(([log, stats]) => {
      setWaterEntries(log.logs ?? []);
      setWaterStats(stats);
    });
  }, []);
  const [fastHistory, setFastHistory] = useState<FastingSession[]>([]);
  const [fastStats, setFastStats] = useState({
    totalCompleted: 0,
    currentStreak: 0,
    avgHours: 0,
    longestHours: 0,
    last7Days: [] as { label: string; hours: number }[],
  });

  const refreshFastHistory = useCallback(() => {
    void Promise.all([
      neuroBodyEngine.getFastingHistory(15),
      neuroBodyEngine.getFastingStats(),
    ]).then(([h, s]) => {
      setFastHistory(h);
      setFastStats(s);
    });
  }, []);

  // Lazy-load heavy history extras only when the user opens that tab
  useEffect(() => {
    if (loadedTabsRef.current.has(activeTab)) return;
    loadedTabsRef.current.add(activeTab);
    const timer = setTimeout(() => {
      if (activeTab === 'cycle') {
        void womensHealthEngine.getRecentBbtHistory(14).then((rows) => {
          setBbtHistory(rows.map((r) => r.temp));
        });
      } else if (activeTab === 'fasting') {
        refreshFastHistory();
      } else if (activeTab === 'hydration') {
        refreshWaterExtras();
      } else if (activeTab === 'nutrition') {
        refreshNutritionExtras();
      } else if (activeTab === 'metrics') {
        refreshMetricExtras();
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [activeTab, refreshFastHistory, refreshWaterExtras, refreshNutritionExtras, refreshMetricExtras]);

  const [summary, setSummary] = useState<BodyDaySummary>(
    () => cachedBodySummary ?? createInstantDefaultSummary()
  );

  // Modals
  const [showMealModal, setShowMealModal] = useState(false);
  const [showMetricModal, setShowMetricModal] = useState(false);
  const [showFastModal, setShowFastModal] = useState(false);
  const [showModeModal, setShowModeModal] = useState(false);

  const { handleSmartBack } = useNinjaBack({
    onBackOverride: () => {
      if (showMealModal) {
        setShowMealModal(false);
        return true;
      }
      if (showMetricModal) {
        setShowMetricModal(false);
        return true;
      }
      if (showFastModal) {
        setShowFastModal(false);
        return true;
      }
      if (showModeModal) {
        setShowModeModal(false);
        return true;
      }
      return false;
    },
    fallbackRoute: '/focus/ghost-launcher',
  });

  // Women's Health Form State
  const [selectedFlow, setSelectedFlow] = useState<FlowLevel | undefined>(undefined);
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);
  const [periodStartActive, setPeriodStartActive] = useState(false);
  const [bbtInput, setBbtInput] = useState('36.6');
  const [selectedMucus, setSelectedMucus] = useState<CervicalMucus>('creamy');

  // Fasting Form State
  const [selectedProtocol, setSelectedProtocol] = useState<FastingProtocol>('16:8');

  // Hydration State
  const [selectedFluid, setSelectedFluid] = useState<FluidType>('water');

  // Meal Form State
  const [mealName, setMealName] = useState('');
  const [mealCalories, setMealCalories] = useState('450');
  const [mealProtein, setMealProtein] = useState('35');
  const [mealCarbs, setMealCarbs] = useState('45');
  const [mealFats, setMealFats] = useState('15');
  const [mealType] = useState<MealType>('lunch');

  // Metric Form State
  const [metricWeight, setMetricWeight] = useState('58');
  const [metricHeight, setMetricHeight] = useState('165');
  const [metricWaist, setMetricWaist] = useState('68');
  const [metricChest, setMetricChest] = useState('86');
  const [metricHips, setMetricHips] = useState('92');

  // Breathwork & Mind State
  const [selectedMood, setSelectedMood] = useState<MoodRating>('good');
  const [breathPattern, setBreathPattern] = useState<BreathingPattern>('box');
  const [isBreathingActive, setIsBreathingActive] = useState(false);
  const [breathPhase, setBreathPhase] = useState<'Inhale' | 'Hold' | 'Exhale' | 'Rest'>('Inhale');
  const [breathAnim] = useState(() => new Animated.Value(1));

  // ────────── Data Loading ──────────
  const loadData = useCallback(async () => {
    setIsSyncing(true);
    try {
      const data = await neuroBodyEngine.getDaySummary();
      cachedBodySummary = data;
      setSummary(data);

      if (data.womensHealth?.todayLog) {
        const log = data.womensHealth.todayLog;
        setSelectedFlow(log.flowLevel);
        setSelectedSymptoms(log.symptoms || []);
        setSelectedMoods(log.moods || []);
        setPeriodStartActive(log.isPeriodStart);
        if (log.bbtCelsius) setBbtInput(String(log.bbtCelsius));
        if (log.cervicalMucus) setSelectedMucus(log.cervicalMucus);
      }
    } catch (e) {
      console.warn('[NeuroBodyScreen] load error:', e);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  // ────────── Breathwork Animation Engine ──────────
  useEffect(() => {
    if (!isBreathingActive) {
      breathAnim.setValue(1);
      const resetTimer = setTimeout(() => {
        setBreathPhase('Inhale');
      }, 0);
      return () => clearTimeout(resetTimer);
    }

    const cfg = BREATHING_PATTERNS[breathPattern];
    let isCancelled = false;

    const runCycle = () => {
      if (isCancelled) return;
      setBreathPhase('Inhale');
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      Animated.timing(breathAnim, {
        toValue: 1.6,
        duration: cfg.inhale * 1000,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        if (isCancelled) return;

        if (cfg.holdIn > 0) {
          setBreathPhase('Hold');
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setTimeout(() => {
            if (isCancelled) return;
            startExhale();
          }, cfg.holdIn * 1000);
        } else {
          startExhale();
        }
      });
    };

    const startExhale = () => {
      setBreathPhase('Exhale');
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      Animated.timing(breathAnim, {
        toValue: 1,
        duration: cfg.exhale * 1000,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        if (isCancelled) return;

        if (cfg.holdOut > 0) {
          setBreathPhase('Rest');
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setTimeout(() => {
            if (isCancelled) return;
            runCycle();
          }, cfg.holdOut * 1000);
        } else {
          runCycle();
        }
      });
    };

    runCycle();

    return () => {
      isCancelled = true;
      breathAnim.stopAnimation();
    };
  }, [isBreathingActive, breathPattern, breathAnim]);

  // ────────── Women's Health Handlers ──────────
  const handleToggleSymptom = (id: string) => {
    void Haptics.selectionAsync();
    setSelectedSymptoms((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleToggleMood = (id: string) => {
    void Haptics.selectionAsync();
    setSelectedMoods((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const handleSaveCycleLog = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      await womensHealthEngine.saveTodayLog({
        isPeriodStart: periodStartActive,
        isPeriodEnd: false,
        flowLevel: selectedFlow,
        symptoms: selectedSymptoms,
        moods: selectedMoods,
        bbtCelsius: parseFloat(bbtInput) || 36.6,
        cervicalMucus: selectedMucus,
      });
      await loadData();
      Alert.alert('🌸 Vitality Check-in Saved', 'Hormonal insights updated & +30 Focus Coins awarded!');
    } catch (err) {
      console.warn('[handleSaveCycleLog] error:', err);
    }
  };

  const handleSelectMode = async (mode: WomensHealthMode) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowModeModal(false);
    try {
      await womensHealthEngine.saveProfile({ mode });
      await loadData();
    } catch (err) {
      console.warn('[handleSelectMode] error:', err);
    }
  };

  // ────────── Fasting Handlers ──────────
  const handleStartFast = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowFastModal(false);
    try {
      await neuroBodyEngine.startFast(selectedProtocol);
      await loadData();
    } catch (err) {
      console.warn('[handleStartFast] error:', err);
    }
  };

  const handleEndFast = async () => {
    if (!summary?.activeFast) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    try {
      await neuroBodyEngine.endFast(summary.activeFast.sessionId, 'good', 'Completed fast via NeuroBody OS');
      await loadData();
    } catch (err) {
      console.warn('[handleEndFast] error:', err);
    }
  };

  // ────────── Hydration Handlers ──────────
  const handleAddWater = async (ml: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await neuroBodyEngine.addWater(ml, selectedFluid);
      await loadData();
    } catch (err) {
      console.warn('[handleAddWater] error:', err);
    }
  };

  // ────────── Meal Handlers ──────────
  const handleAddMeal = async () => {
    if (!mealName.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowMealModal(false);
    try {
      await neuroBodyEngine.addMeal({
        date: summary?.date || new Date().toISOString().split('T')[0],
        mealType,
        name: mealName.trim(),
        calories: parseInt(mealCalories, 10) || 0,
        protein: parseFloat(mealProtein) || 0,
        carbs: parseFloat(mealCarbs) || 0,
        fats: parseFloat(mealFats) || 0,
      });
      setMealName('');
      await loadData();
    } catch (err) {
      console.warn('[handleAddMeal] error:', err);
    }
  };

  const handleDeleteMeal = async (mealId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await neuroBodyEngine.deleteMeal(mealId);
      await loadData();
    } catch (err) {
      console.warn('[handleDeleteMeal] error:', err);
    }
  };

  // ────────── Metric Handlers ──────────
  const handleLogMetric = async () => {
    const weight = parseFloat(metricWeight);
    if (!weight) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowMetricModal(false);
    try {
      await neuroBodyEngine.logMetric({
        date: summary?.date || new Date().toISOString().split('T')[0],
        weightKg: weight,
        heightCm: parseFloat(metricHeight) || undefined,
        waistCm: parseFloat(metricWaist) || undefined,
        chestCm: parseFloat(metricChest) || undefined,
        hipsCm: parseFloat(metricHips) || undefined,
      });
      await loadData();
    } catch (err) {
      console.warn('[handleLogMetric] error:', err);
    }
  };

  // ────────── Mental Health Handlers ──────────
  const handleSaveMentalCheckin = async (mood: MoodRating) => {
    setSelectedMood(mood);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await neuroHealthEngine.saveLog(
        mood,
        MOOD_RATING_META[mood].score,
        {
          stress: 3,
          anxiety: 2,
          energy: 8,
          motivation: 8,
          focus: 9,
          happiness: 8,
        },
        ['Deep Focus', 'Centered Mind'],
        undefined,
        ['Mindful Breathing', 'Ninja Energy', 'Physical Health']
      );
      await loadData();
    } catch (err) {
      console.warn('[handleSaveMentalCheckin] error:', err);
    }
  };

  const { theme } = useNinjaTheme();
  const { vitalityScore, womensHealth, activeFast, fastingBioStage } = summary;

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.water} />
      {/* ────────── Top Bar ────────── */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={handleSmartBack}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={[styles.titleContainer, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
          <CozyIcon name="body" size={30} bare />
          <View>
            <Text style={styles.headerTitle}>NEUROBODY OS</Text>
            <Text style={styles.headerSubtitle}>
              {isSyncing ? 'SYNCING IN BACKGROUND…' : 'VITALITY SYSTEM'}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            void loadData();
          }}
          style={styles.refreshButton}
        >
          <Ionicons name="refresh" size={20} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ────────── 1. The Cozy Vitality Core (Animated Hero Card) ────────── */}
        <View style={styles.vitalityHeroCard}>
          <View style={styles.vitalityTopRow}>
            <View style={styles.vitalityRingWrap}>
              <Animated.View
                style={[
                  styles.vitalityRingHalo,
                  {
                    backgroundColor: hexToRgba(vitalityScore.statusColor, theme.isDark ? 0.16 : 0.12),
                    transform: [{ scale: vitalityPulse }],
                  },
                ]}
              />
              <View
                style={[
                  styles.vitalityScoreRing,
                  { borderColor: vitalityScore.statusColor },
                ]}
              >
                <Text style={[styles.vitalityScoreNumber, { color: vitalityScore.statusColor }]}>
                  {vitalityScore.total}
                </Text>
                <Text style={styles.vitalityScoreMax}>/100</Text>
              </View>
            </View>
            <View style={styles.vitalityHeroInfo}>
              <View
                style={[
                  styles.statusBadge,
                  {
                    borderColor: hexToRgba(vitalityScore.statusColor, 0.45),
                    backgroundColor: hexToRgba(vitalityScore.statusColor, theme.isDark ? 0.14 : 0.10),
                  },
                ]}
              >
                <View style={[styles.statusDot, { backgroundColor: vitalityScore.statusColor }]} />
                <Text
                  style={[
                    styles.statusBadgeText,
                    { color: theme.isDark ? vitalityScore.statusColor : theme.textPrimary },
                  ]}
                >
                  {vitalityScore.statusLabel}
                </Text>
              </View>
              <Text style={styles.buffDescriptionText}>{vitalityScore.buffDescription}</Text>
              <Text style={styles.vitalitySubtext}>
                {isSyncing ? 'Updating your live body stats…' : 'Tap any pillar below to jump right in.'}
              </Text>
            </View>
          </View>

          {/* 5 Interactive Cozy Pillar Progress Bars */}
          <View style={styles.scorePillsRow}>
            {(
              [
                { key: 'hydration', emoji: '💧', label: 'Hydro', val: vitalityScore.hydration, color: '#38BDF8', targetTab: 'hydration' as BodyTab },
                { key: 'fasting', emoji: '⏳', label: 'Fast', val: vitalityScore.fasting, color: '#F59E0B', targetTab: 'fasting' as BodyTab },
                { key: 'nutrition', emoji: '🥗', label: 'Fuel', val: vitalityScore.nutrition, color: '#10B981', targetTab: 'nutrition' as BodyTab },
                { key: 'bodycare', emoji: '⚖️', label: 'Vitals', val: vitalityScore.bodycare, color: '#8B5CF6', targetTab: 'metrics' as BodyTab },
                { key: 'mindfulness', emoji: '🌸', label: 'Mind ↗', val: vitalityScore.mindfulness, color: '#EC4899', targetTab: null },
              ] as const
            ).map((p) => {
              const pct = Math.max(8, Math.min(100, Math.round((p.val / 20) * 100)));
              const isSelected = p.targetTab !== null && activeTab === p.targetTab;
              return (
                <TouchableOpacity
                  key={p.key}
                  style={[
                    styles.scorePill,
                    isSelected && {
                      backgroundColor: hexToRgba(p.color, theme.isDark ? 0.16 : 0.11),
                      borderColor: hexToRgba(p.color, 0.45),
                    },
                  ]}
                  activeOpacity={0.75}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    if (p.targetTab) {
                      setActiveTab(p.targetTab);
                    } else {
                      router.push('/lifeos/health' as any);
                    }
                  }}
                >
                  <Text style={styles.scorePillEmoji}>{p.emoji}</Text>
                  <Text style={styles.scorePillLabel}>{p.label}</Text>
                  <Text style={styles.scorePillVal}>{p.val}/20</Text>
                  <View style={styles.miniBarTrack}>
                    <View
                      style={[
                        styles.miniBarFill,
                        { width: `${pct}%`, backgroundColor: p.color },
                      ]}
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ────────── 2. Horizontal Tab Bar ────────── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBarContainer}
        >
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'cycle' && styles.tabButtonActive]}
            onPress={() => {
              void Haptics.selectionAsync();
              setActiveTab('cycle');
            }}
          >
            <Text style={styles.tabEmoji}>🌸</Text>
            <Text style={[styles.tabButtonText, activeTab === 'cycle' && styles.tabButtonTextActive]}>
              Cycle & Period
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'fasting' && styles.tabButtonActive]}
            onPress={() => {
              void Haptics.selectionAsync();
              setActiveTab('fasting');
            }}
          >
            <Text style={styles.tabEmoji}>⏳</Text>
            <Text style={[styles.tabButtonText, activeTab === 'fasting' && styles.tabButtonTextActive]}>
              Bio-Fasting
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'hydration' && styles.tabButtonActive]}
            onPress={() => {
              void Haptics.selectionAsync();
              setActiveTab('hydration');
            }}
          >
            <Text style={styles.tabEmoji}>💧</Text>
            <Text style={[styles.tabButtonText, activeTab === 'hydration' && styles.tabButtonTextActive]}>
              Hydration
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'nutrition' && styles.tabButtonActive]}
            onPress={() => {
              void Haptics.selectionAsync();
              setActiveTab('nutrition');
            }}
          >
            <Text style={styles.tabEmoji}>🥗</Text>
            <Text style={[styles.tabButtonText, activeTab === 'nutrition' && styles.tabButtonTextActive]}>
              MacroFuel
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'metrics' && styles.tabButtonActive]}
            onPress={() => {
              void Haptics.selectionAsync();
              setActiveTab('metrics');
            }}
          >
            <Text style={styles.tabEmoji}>⚖️</Text>
            <Text style={[styles.tabButtonText, activeTab === 'metrics' && styles.tabButtonTextActive]}>
              Vitals & BMI
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* ────────── TAB 1: COZY PERIOD & CYCLE HUB ────────── */}
        {activeTab === 'cycle' && womensHealth && (() => {
          const cp = getCyclePalette(theme);
          const cozyPhase = resolveCozyPhase(womensHealth.phaseMeta?.name);
          const activeReaction =
            selectedSymptoms[selectedSymptoms.length - 1] ??
            selectedMoods[selectedMoods.length - 1] ??
            null;
          return (
            <View style={[styles.tabContentContainer, { gap: 12 }]}>
              {/* Cozy Sub-Tabs: Today · Calendar · Care */}
              <View
                style={{
                  flexDirection: 'row',
                  padding: 4,
                  borderRadius: 999,
                  backgroundColor: cp.card,
                  borderWidth: 1,
                  borderColor: cp.border,
                  gap: 4,
                }}
              >
                {(
                  [
                    { id: 'today', label: 'Today' },
                    { id: 'calendar', label: 'Calendar' },
                    { id: 'care', label: 'Care Kit' },
                  ] as const
                ).map((st) => {
                  const isAct = cycleSubTab === st.id;
                  return (
                    <TouchableOpacity
                      key={st.id}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setCycleSubTab(st.id);
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 999,
                        alignItems: 'center',
                        backgroundColor: isAct ? '#FF7E87' : 'transparent',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: isAct ? '900' : '700',
                          color: isAct ? '#FFFFFF' : cp.ink,
                        }}
                      >
                        {st.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {cycleSubTab === 'today' && (
                <>
                  <CyclePhaseHeroRing
                    phase={cozyPhase}
                    currentDay={womensHealth.currentCycleDay}
                    totalDays={womensHealth.totalCycleDays}
                    daysUntilNext={womensHealth.daysUntilNextPeriod}
                    isLate={womensHealth.isLate}
                    daysLate={womensHealth.daysLate}
                    hasConfirmedHistory={womensHealth.hasConfirmedHistory}
                    activeReaction={activeReaction}
                    onOpenMode={() => setCycleSettingsOpen(true)}
                  />

                  <FlowVolumeSelector
                    periodStartActive={periodStartActive}
                    selectedFlow={selectedFlow ?? 'light'}
                    onTogglePeriodStart={() => setPeriodStartActive((p) => !p)}
                    onSelectFlow={(id) => setSelectedFlow(id)}
                  />

                  {/* Cozy Symptoms Matrix */}
                  <View
                    style={{
                      backgroundColor: cp.card,
                      borderRadius: 24,
                      borderWidth: 1,
                      borderColor: cp.border,
                      padding: 16,
                      gap: 10,
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '800', color: cp.ink }}>
                      Daily Symptoms ({selectedSymptoms.length})
                    </Text>
                    <View style={styles.chipsWrap}>
                      {CYCLE_SYMPTOMS.map((s) => {
                        const isSelected = selectedSymptoms.includes(s.id);
                        return (
                          <TouchableOpacity
                            key={s.id}
                            style={[
                              styles.symptomChip,
                              {
                                backgroundColor: isSelected
                                  ? '#FFE3E6'
                                  : theme.isDark
                                    ? theme.surface
                                    : '#FFF8F0',
                                borderColor: isSelected ? '#FF7E87' : cp.border,
                              },
                            ]}
                            onPress={() => handleToggleSymptom(s.id)}
                          >
                            <Text style={styles.chipEmoji}>{s.emoji}</Text>
                            <Text
                              style={[
                                styles.chipText,
                                { color: isSelected ? '#4A3B52' : cp.ink },
                              ]}
                            >
                              {s.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* Cozy Mood Matrix */}
                  <View
                    style={{
                      backgroundColor: cp.card,
                      borderRadius: 24,
                      borderWidth: 1,
                      borderColor: cp.border,
                      padding: 16,
                      gap: 10,
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '800', color: cp.ink }}>
                      Mind &amp; Emotional State ({selectedMoods.length})
                    </Text>
                    <View style={styles.chipsWrap}>
                      {CYCLE_MOODS.map((m) => {
                        const isSelected = selectedMoods.includes(m.id);
                        return (
                          <TouchableOpacity
                            key={m.id}
                            style={[
                              styles.moodChip,
                              {
                                backgroundColor: isSelected
                                  ? `${m.color}22`
                                  : theme.isDark
                                    ? theme.surface
                                    : '#FFF8F0',
                                borderColor: isSelected ? m.color : cp.border,
                              },
                            ]}
                            onPress={() => handleToggleMood(m.id)}
                          >
                            <Text style={styles.chipEmoji}>{m.emoji}</Text>
                            <Text
                              style={[
                                styles.chipText,
                                { color: isSelected ? m.color : cp.ink, fontWeight: isSelected ? '800' : '600' },
                              ]}
                            >
                              {m.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* Cozy BBT & Cervical Mucus Card */}
                  <View
                    style={{
                      backgroundColor: cp.card,
                      borderRadius: 24,
                      borderWidth: 1,
                      borderColor: cp.border,
                      padding: 16,
                      gap: 11,
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '800', color: cp.ink }}>
                      Basal Body Temp &amp; Mucus
                    </Text>
                    <BBTAnimatedChart
                      currentTemp={parseFloat(bbtInput) || 36.6}
                      currentDay={womensHealth.currentCycleDay}
                      historyTemps={bbtHistory}
                    />
                    <View style={styles.bbtRow}>
                      <View style={styles.bbtInputWrapper}>
                        <Text style={[styles.inputFieldLabel, { color: cp.muted }]}>BBT (°C)</Text>
                        <TextInput
                          style={[
                            styles.textInput,
                            {
                              backgroundColor: theme.isDark ? theme.surface : '#FFF8F0',
                              borderColor: cp.border,
                              color: cp.ink,
                            },
                          ]}
                          value={bbtInput}
                          onChangeText={setBbtInput}
                          keyboardType="numeric"
                          placeholder="36.6"
                          placeholderTextColor={cp.muted}
                        />
                      </View>
                      <View style={styles.mucusInputWrapper}>
                        <Text style={[styles.inputFieldLabel, { color: cp.muted }]}>Cervical Mucus</Text>
                        <View style={styles.mucusChipsRow}>
                          {(['dry', 'sticky', 'creamy', 'egg_white'] as CervicalMucus[]).map((muc) => {
                            const active = selectedMucus === muc;
                            return (
                              <TouchableOpacity
                                key={muc}
                                style={[
                                  styles.mucusChip,
                                  {
                                    backgroundColor: active
                                      ? '#FFE3E6'
                                      : theme.isDark
                                        ? theme.surface
                                        : '#FFF8F0',
                                    borderColor: active ? '#FF7E87' : cp.border,
                                  },
                                ]}
                                onPress={() => {
                                  void Haptics.selectionAsync();
                                  setSelectedMucus(muc);
                                }}
                              >
                                <Text
                                  style={[
                                    styles.mucusChipText,
                                    { color: active ? '#4A3B52' : cp.ink },
                                  ]}
                                >
                                  {muc.replace('_', ' ')}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    </View>

                    <TouchableOpacity
                      style={{
                        backgroundColor: '#FF7E87',
                        borderRadius: 999,
                        paddingVertical: 13,
                        alignItems: 'center',
                      }}
                      onPress={handleSaveCycleLog}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>
                        Save Cycle &amp; Vitality Log (+30 Coins)
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {cycleSubTab === 'calendar' && (
                <CycleCalendarView
                  currentCycleDay={womensHealth.currentCycleDay}
                  totalCycleDays={womensHealth.totalCycleDays}
                  daysUntilNextPeriod={womensHealth.daysUntilNextPeriod}
                  averagePeriodLength={womensHealth.averagePeriodLength}
                  lastPeriodStartDate={womensHealth.lastConfirmedPeriodStart}
                  hasConfirmedHistory={womensHealth.hasConfirmedHistory}
                  isLate={womensHealth.isLate}
                  daysLate={womensHealth.daysLate}
                  onCycleUpdated={() => void loadData()}
                />
              )}

              {cycleSubTab === 'care' && (
                <>
                  <SymptomReliefKit
                    selectedSymptoms={selectedSymptoms}
                    onUseRelief={(label) => {
                      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      Alert.alert('Cozy Care Logged', `${label} added to your wellness streak!`);
                    }}
                  />
                  <CycleInsightsCard />
                </>
              )}

              <CycleSettingsSheet
                visible={cycleSettingsOpen}
                onClose={() => setCycleSettingsOpen(false)}
                onEndPeriodToday={() => {
                  void womensHealthEngine.markPeriodEnded().then(() => {
                    void loadData();
                    Alert.alert('Period Ended', 'Logged today as the end of your period.');
                  });
                }}
              />
            </View>
          );
        })()}

        {/* ────────── TAB 2: COZY BIO-FASTING & AUTOPHAGY ────────── */}
        {activeTab === 'fasting' && (() => {
          const fp = getFastingPalette(theme);
          const selectedMode =
            FASTING_MODES.find((m) => m.id === fastModeId) ?? FASTING_MODES[0];
          const targetHrs = activeFast?.targetHours ?? selectedMode.hours;
          return (
            <View style={[styles.tabContentContainer, { gap: 12 }]}>
              {/* 3 Fasting Modes: 16:8 Beginner · 18:6 Fat Burn · 24h Autophagy */}
              <View
                style={{
                  flexDirection: 'row',
                  padding: 4,
                  borderRadius: 999,
                  backgroundColor: fp.card,
                  borderWidth: 1,
                  borderColor: fp.border,
                  gap: 4,
                }}
              >
                {FASTING_MODES.map((m) => {
                  const active = fastModeId === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setFastModeId(m.id);
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 999,
                        alignItems: 'center',
                        backgroundColor: active ? m.accent : 'transparent',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: active ? '900' : '700',
                          color: active ? '#FFFFFF' : fp.ink,
                        }}
                      >
                        {m.label} · {m.tag}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <FastingHeroRing
                elapsedHours={summary.fastingElapsedHours}
                startTimeIso={activeFast?.startTime}
                lastEndedFastIso={fastHistory[0]?.endTime}
                targetHours={targetHrs}
                isActive={Boolean(activeFast)}
                protocolLabel={activeFast?.protocol}
                selectedMode={selectedMode}
                onStartFast={() => {
                  const proto = (selectedMode.id === '24h' ? 'custom' : selectedMode.id) as FastingProtocol;
                  void neuroBodyEngine.startFast(proto, selectedMode.hours).then((s) => {
                    void scheduleFastingMilestones(s.startTime, s.targetHours);
                    void loadData();
                    refreshFastHistory();
                  });
                }}
                onShiftStart={(deltaMin) => {
                  if (!activeFast) return;
                  const shifted = new Date(
                    new Date(activeFast.startTime).getTime() + deltaMin * 60_000
                  ).toISOString();
                  void neuroBodyEngine.updateFastStartTime(activeFast.sessionId, shifted).then((ok) => {
                    if (ok) {
                      void scheduleFastingMilestones(shifted, activeFast.targetHours);
                      void loadData();
                    }
                  });
                }}
                onBreakFast={() => {
                  const liveHrs = activeFast
                    ? Math.max(0, (Date.now() - new Date(activeFast.startTime).getTime()) / 3600_000)
                    : summary.fastingElapsedHours;
                  setLastFastHours(liveHrs);
                  setFastSummaryOpen(true);
                }}
              />

              {/* Hourly Hydration Nudge */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  void neuroBodyEngine.addWater(250, 'water');
                  Alert.alert('Hydrated!', '+250ml water logged for your fast.');
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: fp.card,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: fp.border,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                }}
              >
                <Ionicons name="water-outline" size={20} color="#0EA5E9" />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: fp.ink }}>
                    Hourly Hydration Check-In
                  </Text>
                  <Text style={{ fontSize: 11, color: fp.muted }}>
                    Tap to log +250ml water while fasting
                  </Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: '900', color: '#0EA5E9' }}>
                  +250ml
                </Text>
              </TouchableOpacity>

              <AutophagyStageTimeline
                elapsedHours={summary.fastingElapsedHours}
                isActive={Boolean(activeFast)}
              />

              <FastingHistoryStatsCard stats={fastStats} history={fastHistory} />

              <BreakFastSummarySheet
                visible={fastSummaryOpen}
                elapsedHours={lastFastHours}
                onClose={() => setFastSummaryOpen(false)}
                onConfirmEnd={(mood, note) => {
                  if (activeFast) {
                    void neuroBodyEngine
                      .endFast(activeFast.sessionId, mood, note || undefined)
                      .then(() => {
                        void cancelFastingNotifications();
                        void loadData();
                        refreshFastHistory();
                      });
                  }
                }}
              />
            </View>
          );
        })()}

        {/* ────────── TAB 3: COZY HYDRATION & MULTI-FLUIDS ────────── */}
        {activeTab === 'hydration' && (() => {
          const isDark = theme.isDark;
          const cardBg = isDark ? theme.glassSurface ?? theme.card : '#FFFFFF';
          const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
          const ink = isDark ? theme.textPrimary : '#4A3B52';
          const muted = isDark ? theme.textSecondary : '#6B5B73';
          const overGoal = summary.waterPercentage >= 100;
          const bevColors: Record<string, { top: string; mid: string; deep: string }> = {
            water: { top: '#C4E7FF', mid: '#A8D8FF', deep: '#60A5FA' },
            electrolytes: { top: '#FFF5CC', mid: '#FFE89A', deep: '#FACC15' },
            green_tea: { top: '#DCF5D8', mid: '#B8E6B0', deep: '#4ADE80' },
            coffee: { top: '#8C6239', mid: '#5C3A21', deep: '#3E2514' },
            herbal_tea: { top: '#FFE3E8', mid: '#FFC9D1', deep: '#F472B6' },
            tea: { top: '#DCF5D8', mid: '#B8E6B0', deep: '#4ADE80' },
          };
          const activeColors = bevColors[selectedFluid] ?? bevColors.water;

          return (
            <View style={[styles.tabContentContainer, { gap: 12 }]}>
              <View
                style={{
                  backgroundColor: cardBg,
                  borderRadius: 24,
                  borderWidth: 1,
                  borderColor: borderCol,
                  padding: 16,
                  gap: 12,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 8 },
                  shadowOpacity: 0.06,
                  shadowRadius: 20,
                  elevation: 3,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 18, fontWeight: '900', color: ink }}>
                      Fluid Intake Matrix
                    </Text>
                    <Text style={{ fontSize: 15.5, fontWeight: '800', color: isDark ? '#C4B5FD' : '#6D28D9' }}>
                      {summary.waterTotalMl} / {summary.waterTargetMl} ml ({summary.waterPercentage}%)
                    </Text>
                    {overGoal && (
                      <View
                        style={{
                          alignSelf: 'flex-start',
                          marginTop: 4,
                          paddingHorizontal: 10,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: '#FEF3C7',
                          borderWidth: 1,
                          borderColor: '#F59E0B',
                        }}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: '900', color: '#B45309' }}>
                          Over Goal! Amazing ✨
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Existing Glass Animated + Kage Companion Beside It */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    backgroundColor: isDark ? theme.surface : '#FFF8F0',
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: borderCol,
                    paddingVertical: 8,
                    gap: 6,
                  }}
                >
                  <CrystalWaterGlass
                    level={Math.max(0.06, Math.min(1, summary.waterPercentage / 100))}
                    variant={overGoal ? 'morning' : 'workout'}
                    width={120}
                    height={148}
                    pourTrigger={waterPourTrigger}
                    popLabel={lastWaterLabel}
                    goalReached={overGoal}
                    liquidColorOverride={activeColors}
                  />
                  <ExpoImage
                    source={resolveMascotSource(overGoal ? 'proud' : 'cheering', 100)}
                    style={{ width: 64, height: 64, marginBottom: 14 }}
                    contentFit="contain"
                  />
                </View>

                {/* Gold-at-100% Progress Track */}
                <View
                  style={{
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: isDark ? theme.cardBorder : '#EFE7FA',
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      height: '100%',
                      borderRadius: 5,
                      width: `${Math.min(100, summary.waterPercentage)}%`,
                      backgroundColor: overGoal ? '#F59E0B' : '#60A5FA',
                    }}
                  />
                </View>

                {/* Fluid Type Selector */}
                <Text style={{ fontSize: 14.5, fontWeight: '800', color: ink, marginTop: 2 }}>
                  Select Fluid Beverage
                </Text>
                <View style={styles.fluidTypeRow}>
                  {(Object.keys(FLUID_TYPES) as FluidType[]).map((f) => {
                    const meta = FLUID_TYPES[f];
                    const isSelected = selectedFluid === f;
                    return (
                      <TouchableOpacity
                        key={f}
                        style={[
                          styles.fluidChip,
                          {
                            backgroundColor: isSelected
                              ? `${meta.color}22`
                              : isDark
                                ? theme.surface
                                : '#FFF8F0',
                            borderColor: isSelected ? meta.color : borderCol,
                          },
                        ]}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setSelectedFluid(f);
                        }}
                      >
                        <Text style={styles.fluidChipEmoji}>{meta.emoji}</Text>
                        <Text
                          style={[
                            styles.fluidChipText,
                            {
                              color: isSelected ? (isDark ? meta.color : ink) : muted,
                              fontWeight: isSelected ? '800' : '600',
                            },
                          ]}
                        >
                          {meta.label} ({meta.multiplier}x)
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Quick Tap Increment Buttons */}
                <Text style={{ fontSize: 14.5, fontWeight: '800', color: ink, marginTop: 4 }}>
                  Quick Add Intake
                </Text>
                <View style={styles.quickWaterRow}>
                  {[
                    { ml: 250, label: '+250ml Glass' },
                    { ml: 500, label: '+500ml Bottle' },
                    { ml: 750, label: '+750ml Flask' },
                  ].map((btn) => (
                    <TouchableOpacity
                      key={btn.ml}
                      activeOpacity={0.82}
                      style={[
                        styles.quickWaterBtn,
                        {
                          backgroundColor: isDark ? theme.primarySoft : '#E0F2FE',
                          borderColor: '#60A5FA',
                        },
                      ]}
                      onPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setLastWaterLabel(`+${btn.ml}ml`);
                        setWaterPourTrigger((c) => c + 1);
                        void healthConnectService.pushHydration(btn.ml);
                        void handleAddWater(btn.ml).then(() => refreshWaterExtras());
                      }}
                    >
                      <Text
                        style={[
                          styles.quickWaterBtnText,
                          { color: isDark ? '#7DD3FC' : '#0369A1', fontWeight: '800' },
                        ]}
                      >
                        {btn.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Prominent Pour a Glass + Minus/Undo Row (Fitts's Law + Rapid-Tap Queue) */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
                  <TouchableOpacity
                    disabled={waterEntries.length === 0}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 18,
                      backgroundColor: isDark ? 'rgba(239,68,68,0.16)' : '#FFE3E6',
                      borderWidth: 1,
                      borderColor: waterEntries.length > 0 ? '#FF7E87' : borderCol,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: waterEntries.length > 0 ? 1 : 0.45,
                    }}
                    accessibilityLabel="Remove last glass"
                    onPress={() => {
                      const last = waterEntries[waterEntries.length - 1];
                      if (!last) return;
                      void Haptics.selectionAsync();
                      waterWriteChainRef.current = waterWriteChainRef.current.then(async () => {
                        await neuroBodyEngine.removeWaterEntry(last.time);
                        refreshWaterExtras();
                        await loadData();
                      });
                    }}
                  >
                    <Ionicons name="remove" size={22} color="#E15B64" />
                  </TouchableOpacity>

                  <View style={{ flex: 1 }}>
                    <CozyPressScale
                      onPress={() => {
                        const pourMl = 250;
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        setLastWaterLabel(`+${pourMl}ml`);
                        setWaterPourTrigger((c) => c + 1);
                        void healthConnectService.pushHydration(pourMl);
                        waterWriteChainRef.current = waterWriteChainRef.current.then(async () => {
                          await handleAddWater(pourMl);
                          refreshWaterExtras();
                        });
                      }}
                      style={{
                        height: 56,
                        borderRadius: 18,
                        backgroundColor: '#0EA5E9',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <Ionicons name="water" size={20} color="#FFFFFF" />
                      <Text style={{ fontSize: 15, fontWeight: '900', color: '#FFFFFF' }}>
                        Pour a glass (+250ml)
                      </Text>
                    </CozyPressScale>
                  </View>
                </View>

                {/* Custom ml & Undo Last Row */}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <TouchableOpacity
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      paddingVertical: 9,
                      borderRadius: 999,
                      backgroundColor: isDark ? theme.surface : '#FFF8F0',
                      borderWidth: 1,
                      borderColor: borderCol,
                    }}
                    onPress={() => setCustomWaterOpen((p) => !p)}
                  >
                    <Ionicons name="add-circle-outline" size={15} color={ink} />
                    <Text style={{ fontSize: 12, fontWeight: '800', color: ink }}>
                      Custom ml
                    </Text>
                  </TouchableOpacity>

                  {waterEntries.length > 0 && (
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: isDark ? 'rgba(239,68,68,0.16)' : '#FFE3E6',
                        borderWidth: 1,
                        borderColor: '#FF7E87',
                      }}
                      onPress={() => {
                        const last = waterEntries[waterEntries.length - 1];
                        if (!last) return;
                        void Haptics.selectionAsync();
                        void neuroBodyEngine.removeWaterEntry(last.time).then(() => {
                          refreshWaterExtras();
                          void loadData();
                        });
                      }}
                    >
                      <Ionicons name="arrow-undo-outline" size={14} color="#E15B64" />
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#E15B64' }}>
                        Undo
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {customWaterOpen && (
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <TextInput
                      style={{
                        flex: 1,
                        backgroundColor: isDark ? theme.surface : '#FFF8F0',
                        borderWidth: 1,
                        borderColor: borderCol,
                        borderRadius: 12,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        color: ink,
                        fontWeight: '800',
                      }}
                      value={customWaterDraft}
                      onChangeText={setCustomWaterDraft}
                      keyboardType="number-pad"
                      placeholder="e.g. 330"
                      placeholderTextColor={muted}
                    />
                    <TouchableOpacity
                      style={{
                        backgroundColor: '#0EA5E9',
                        borderRadius: 999,
                        paddingHorizontal: 16,
                        paddingVertical: 9,
                      }}
                      onPress={() => {
                        const val = Math.max(10, Math.min(3000, parseInt(customWaterDraft, 10) || 250));
                        setLastWaterLabel(`+${val}ml`);
                        setWaterPourTrigger((c) => c + 1);
                        setCustomWaterOpen(false);
                        void healthConnectService.pushHydration(val);
                        void handleAddWater(val).then(() => refreshWaterExtras());
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 12.5 }}>
                        Add ml
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              <HydrationStatsCard
                stats={waterStats}
                currentTargetMl={summary.waterTargetMl || 2500}
                onApplyTarget={(nextMl) => {
                  void neuroBodyEngine.updateWaterTargetMl(nextMl).then(() => {
                    refreshWaterExtras();
                    void loadData();
                  });
                }}
              />

              <HydrationTimelineCard
                entries={waterEntries}
                onDelete={(id) => {
                  void Haptics.selectionAsync();
                  void neuroBodyEngine.removeWaterEntry(id).then(() => {
                    refreshWaterExtras();
                    void loadData();
                  });
                }}
              />
            </View>
          );
        })()}

        {/* ────────── TAB 4: COZY NUTRITION & MACROS ────────── */}
        {activeTab === 'nutrition' && (
          <View style={[styles.tabContentContainer, { gap: 12 }]}>
            <CozyMacroFuelCard
              totalCalories={summary.totalCalories}
              calorieGoal={summary.calorieGoal}
              totalProtein={summary.totalProtein}
              proteinGoal={summary.proteinGoal}
              totalCarbs={summary.totalCarbs}
              totalFats={summary.totalFats}
              onLogMeal={() => setFoodSearchOpen(true)}
            />

            <MacroTrendStatsCard
              stats={nutriStats}
              calorieGoal={summary.calorieGoal}
              onApplyGoals={(goals) => {
                void neuroBodyEngine.updateMacroGoals(goals).then(() => {
                  refreshNutritionExtras();
                  void loadData();
                });
              }}
            />

            <CozyLoggedFuelCard
              meals={summary.meals}
              onDeleteMeal={(id) =>
                void handleDeleteMeal(id).then(() => refreshNutritionExtras())
              }
              onRepeatMeal={(meal) => {
                const today = new Date().toISOString().slice(0, 10);
                void neuroBodyEngine
                  .addMeal({
                    date: today,
                    mealType: meal.mealType,
                    name: meal.name,
                    calories: meal.calories,
                    protein: meal.protein,
                    carbs: meal.carbs,
                    fats: meal.fats,
                  })
                  .then(() => {
                    refreshNutritionExtras();
                    void loadData();
                  });
              }}
            />

            <QuickFoodSearchSheet
              visible={foodSearchOpen}
              recentMeals={recentFavMeals}
              onClose={() => setFoodSearchOpen(false)}
              onAddMeal={(meal) => {
                const today = new Date().toISOString().slice(0, 10);
                void neuroBodyEngine
                  .addMeal({ ...meal, date: today })
                  .then(() => {
                    refreshNutritionExtras();
                    void loadData();
                  });
              }}
            />
          </View>
        )}

        {/* ────────── TAB 5: COZY VITALS & COMPOSITION ────────── */}
        {activeTab === 'metrics' && (
          <View style={[styles.tabContentContainer, { gap: 12 }]}>
            <CozyAnthropometricLabCard
              metric={summary.latestMetric}
              onLogVitals={() => setShowMetricModal(true)}
            />
            <WeightTrendHistoryCard
              history={metricHistory}
              trend={weightTrend}
              onDeleteMetric={(id) => {
                void neuroBodyEngine.deleteMetric(id).then(() => {
                  refreshMetricExtras();
                  void loadData();
                });
              }}
            />
          </View>
        )}

      </ScrollView>

      {/* ────────── MODAL 1: WOMEN'S HEALTH MODE ────────── */}
      <Modal visible={showModeModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Select Life Stage Mode</Text>
              <TouchableOpacity onPress={() => setShowModeModal(false)}>
                <Ionicons name="close" size={24} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>
            {HEALTH_MODES.map((mode) => (
              <TouchableOpacity
                key={mode.id}
                style={[
                  styles.modeOptionBtn,
                  womensHealth?.phaseMeta && styles.modeOptionBtnActive,
                ]}
                onPress={() => handleSelectMode(mode.id)}
              >
                <Text style={styles.modeOptionEmoji}>{mode.emoji}</Text>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.modeOptionLabel}>{mode.label}</Text>
                  <Text style={styles.modeOptionDesc}>{mode.desc}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* ────────── MODAL 2: FASTING PROTOCOL ────────── */}
      <Modal visible={showFastModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Choose Fasting Protocol</Text>
              <TouchableOpacity onPress={() => setShowFastModal(false)}>
                <Ionicons name="close" size={24} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>
            {(Object.keys(FASTING_PROTOCOLS) as FastingProtocol[]).map((p) => {
              const proto = FASTING_PROTOCOLS[p];
              return (
                <TouchableOpacity
                  key={p}
                  style={[styles.protoOptionBtn, selectedProtocol === p && styles.protoOptionBtnActive]}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelectedProtocol(p);
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.protoOptionTitle}>{proto.label}</Text>
                    <Text style={styles.protoOptionDesc}>{proto.description}</Text>
                  </View>
                  <Text style={styles.protoOptionHours}>{proto.fastHours}h</Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.confirmModalBtn} onPress={handleStartFast}>
              <Text style={styles.confirmModalBtnText}>Start Fasting Session</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ────────── MODAL 3: ADD MEAL ────────── */}
      <Modal visible={showMealModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Log Nutritional Fuel</Text>
              <TouchableOpacity onPress={() => setShowMealModal(false)}>
                <Ionicons name="close" size={24} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.textInput}
              placeholder="Meal Name (e.g. Grilled Chicken & Quinoa)"
              placeholderTextColor="#64748B"
              value={mealName}
              onChangeText={setMealName}
            />

            <View style={styles.modalInputGrid}>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Calories (kcal)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={mealCalories}
                  onChangeText={setMealCalories}
                />
              </View>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Protein (g)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={mealProtein}
                  onChangeText={setMealProtein}
                />
              </View>
            </View>

            <View style={styles.modalInputGrid}>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Carbs (g)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={mealCarbs}
                  onChangeText={setMealCarbs}
                />
              </View>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Fats (g)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={mealFats}
                  onChangeText={setMealFats}
                />
              </View>
            </View>

            <TouchableOpacity style={styles.confirmModalBtn} onPress={handleAddMeal}>
              <Text style={styles.confirmModalBtnText}>Log Meal & Update Fuel (+40 Coins)</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ────────── MODAL 4: LOG VITALS ────────── */}
      <Modal visible={showMetricModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Log Anthropometrics</Text>
              <TouchableOpacity onPress={() => setShowMetricModal(false)}>
                <Ionicons name="close" size={24} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalInputGrid}>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Weight (kg)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={metricWeight}
                  onChangeText={setMetricWeight}
                />
              </View>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Height (cm)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={metricHeight}
                  onChangeText={setMetricHeight}
                />
              </View>
            </View>

            <View style={styles.modalInputGrid}>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Waist (cm)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={metricWaist}
                  onChangeText={setMetricWaist}
                />
              </View>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Chest (cm)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={metricChest}
                  onChangeText={setMetricChest}
                />
              </View>
              <View style={styles.gridField}>
                <Text style={styles.inputFieldLabel}>Hips (cm)</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={metricHips}
                  onChangeText={setMetricHips}
                />
              </View>
            </View>

            <TouchableOpacity style={styles.confirmModalBtn} onPress={handleLogMetric}>
              <Text style={styles.confirmModalBtnText}>Save Anthropometrics</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <LifeOSMascotChatFab buddy="uyir" domain="Body & Fitness" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: theme.primary,
    fontSize: 16,
    fontFamily: 'monospace',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: theme.cardBorder,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleContainer: {
    alignItems: 'center',
  },
  headerTitle: {
    color: theme.isDark ? theme.textPrimary : '#4A3B52',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  headerSubtitle: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },

  // Vitality Hero Card
  vitalityHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 26,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
    borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 16,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: theme.isDark ? 0.55 : 0.9,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  vitalityTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  vitalityRingWrap: {
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vitalityRingHalo: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
  },
  vitalityScoreRing: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: theme.bg,
    borderWidth: 3.5,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vitalityScoreNumber: {
    fontSize: 26,
    fontWeight: '900',
    lineHeight: 30,
  },
  vitalityScoreMax: {
    fontSize: 10,
    color: theme.textMuted,
    fontWeight: '700',
  },
  vitalityHeroInfo: {
    flex: 1,
    marginLeft: 14,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  buffDescriptionText: {
    color: theme.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  vitalitySubtext: {
    color: theme.textSecondary,
    fontSize: 11.5,
    lineHeight: 15,
  },
  scorePillsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  scorePill: {
    alignItems: 'center',
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 14,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 2,
  },
  scorePillEmoji: {
    fontSize: 15,
  },
  scorePillLabel: {
    color: theme.textMuted,
    fontSize: 9.5,
    fontWeight: '700',
  },
  scorePillVal: {
    color: theme.textPrimary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  miniBarTrack: {
    width: '82%',
    height: 4,
    borderRadius: 99,
    backgroundColor: theme.cardBorder,
    overflow: 'hidden',
    marginTop: 2,
  },
  miniBarFill: {
    height: '100%',
    borderRadius: 99,
  },

  // Tab Bar
  tabBarContainer: {
    paddingBottom: 14,
    gap: 8,
  },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    marginRight: 8,
  },
  tabButtonActive: {
    borderColor: theme.primary,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
  },
  tabEmoji: {
    fontSize: 15,
    marginRight: 6,
  },
  tabButtonText: {
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  tabButtonTextActive: {
    color: theme.primary,
  },

  // Tab Content
  tabContentContainer: {
    gap: 14,
  },

  // Cycle Hub
  cycleHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cycleHeroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cyclePhaseTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cyclePhaseEmoji: {
    fontSize: 30,
    marginRight: 10,
  },
  cyclePhaseTitle: {
    fontSize: 17,
    fontWeight: '900',
  },
  cyclePhaseDays: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  modePickerTrigger: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
  },
  modePickerTriggerText: {
    color: theme.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  cycleBarContainer: {
    marginBottom: 12,
  },
  cycleBarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  cycleDayText: {
    color: theme.textPrimary,
    fontSize: 12,
  },
  daysToPeriodText: {
    color: theme.textSecondary,
    fontSize: 12,
  },
  cycleProgressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.cardBorder,
    overflow: 'hidden',
  },
  cycleProgressFill: {
    height: '100%',
    borderRadius: 4,
  },
  conceptionRow: {
    marginBottom: 12,
  },
  conceptionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: theme.bg,
  },
  conceptionPillEmoji: {
    fontSize: 14,
    marginRight: 6,
  },
  conceptionPillLabel: {
    color: theme.textSecondary,
    fontSize: 11,
  },
  neuroTipBox: {
    backgroundColor: theme.bg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  neuroTipTitle: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  neuroTipBody: {
    color: theme.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },

  // Action Cards
  actionCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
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
  sectionHeaderTitle: {
    color: theme.isDark ? theme.textPrimary : '#4A3B52',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
  },
  subSectionTitle: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  periodToggleRow: {
    marginBottom: 12,
  },
  periodToggleBtn: {
    backgroundColor: theme.cardBorder,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  periodToggleBtnActive: {
    backgroundColor: 'rgba(244, 63, 94, 0.2)',
    borderColor: '#F43F5E',
  },
  periodToggleBtnText: {
    color: theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  flowRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  flowChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  flowChipEmoji: {
    fontSize: 14,
    marginBottom: 2,
  },
  flowChipText: {
    color: theme.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  symptomChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  symptomChipActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: theme.danger,
  },
  moodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  chipEmoji: {
    fontSize: 13,
    marginRight: 6,
  },
  chipText: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  chipTextActive: {
    color: theme.danger,
    fontWeight: '800',
  },
  bbtRow: {
    gap: 12,
    marginBottom: 14,
  },
  bbtInputWrapper: {
    flex: 1,
  },
  mucusInputWrapper: {
    flex: 1,
  },
  inputFieldLabel: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  textInput: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    color: theme.textPrimary,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  mucusChipsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  mucusChip: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  mucusChipActive: {
    borderColor: '#8B5CF6',
    backgroundColor: 'rgba(139, 92, 246, 0.15)',
  },
  mucusChipText: {
    color: theme.textSecondary,
    fontSize: 10,
  },
  mucusChipTextActive: {
    color: '#8B5CF6',
    fontWeight: '700',
  },
  saveCheckinButton: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  saveCheckinButtonText: {
    color: theme.bg,
    fontSize: 13,
    fontWeight: '900',
  },

  // Fasting Card
  fastingHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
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
  fastingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  fastingStageEmoji: {
    fontSize: 34,
  },
  fastingStageTitle: {
    fontSize: 16,
    fontWeight: '900',
  },
  fastingStageDesc: {
    color: theme.textSecondary,
    fontSize: 11,
  },
  fastingTimerDisplay: {
    alignItems: 'center',
    marginVertical: 14,
  },
  fastingElapsedBig: {
    color: theme.textPrimary,
    fontSize: 42,
    fontWeight: '900',
  },
  fastingTargetSub: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  fastActionsRow: {
    marginTop: 8,
  },
  startFastBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  startFastBtnText: {
    color: theme.bg,
    fontSize: 13,
    fontWeight: '900',
  },
  endFastBtn: {
    backgroundColor: theme.danger,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  endFastBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  bioStageList: {
    gap: 10,
  },
  bioStageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  bioStageEmoji: {
    fontSize: 20,
    marginRight: 10,
  },
  bioStageName: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  bioStageSub: {
    color: theme.textMuted,
    fontSize: 10,
  },

  // Hydration Card
  hydrationHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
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
  hydrationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  hydrationTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  hydrationSubtitle: {
    color: theme.info,
    fontSize: 12,
    fontWeight: '700',
  },
  waterTrack: {
    height: 12,
    borderRadius: 6,
    backgroundColor: theme.bg,
    overflow: 'hidden',
    marginBottom: 16,
  },
  waterFill: {
    height: '100%',
    backgroundColor: theme.info,
    borderRadius: 6,
  },
  fluidTypeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  fluidChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  fluidChipEmoji: {
    fontSize: 13,
    marginRight: 4,
  },
  fluidChipText: {
    color: theme.textSecondary,
    fontSize: 11,
  },
  quickWaterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  quickWaterBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.info,
    alignItems: 'center',
  },
  quickWaterBtnText: {
    color: theme.info,
    fontSize: 11,
    fontWeight: '700',
  },

  // Macro Card
  macroHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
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
  macroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  macroTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  macroSubtitle: {
    color: theme.warning,
    fontSize: 12,
    fontWeight: '700',
  },
  addMealTrigger: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.primary,
  },
  addMealTriggerText: {
    color: theme.bg,
    fontSize: 11,
    fontWeight: '900',
  },
  macroBarsContainer: {
    gap: 10,
  },
  macroBarItem: {},
  macroBarLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  macroLabel: {
    color: theme.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  macroValue: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  macroTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.bg,
    overflow: 'hidden',
  },
  macroFill: {
    height: '100%',
    borderRadius: 4,
  },
  mealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: theme.cardBorder,
  },
  mealNameText: {
    color: theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  mealMacroDetails: {
    color: theme.textSecondary,
    fontSize: 11,
  },
  emptyNoticeText: {
    color: theme.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 12,
  },

  // Vitals Card
  vitalsHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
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
  vitalsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  vitalsTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  vitalsSubtitle: {
    color: theme.textSecondary,
    fontSize: 12,
  },
  logVitalsTrigger: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.primary,
  },
  logVitalsTriggerText: {
    color: theme.bg,
    fontSize: 11,
    fontWeight: '900',
  },
  vitalsBadgesRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  vitalBadgePill: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  vitalBadgeLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 2,
  },
  vitalBadgeValue: {
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  circumferenceGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  circItem: {
    alignItems: 'center',
    flex: 1,
  },
  circLabel: {
    color: theme.textMuted,
    fontSize: 10,
  },
  circVal: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },

  // Breathwork & Mind
  moodsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  moodRatingBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  moodRatingEmoji: {
    fontSize: 18,
    marginBottom: 2,
  },
  moodRatingText: {
    color: theme.textSecondary,
    fontSize: 9,
    fontWeight: '600',
  },
  breathworkHeroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    alignItems: 'center',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  breathworkTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  breathworkSubtitle: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 12,
  },
  breathPatternRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  breathPatternChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  breathPatternChipActive: {
    borderColor: theme.primary,
    backgroundColor: theme.primarySoft,
  },
  breathPatternChipText: {
    color: theme.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  breathPatternChipTextActive: {
    color: theme.primary,
  },
  sphereContainer: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 16,
  },
  breathSphere: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    backgroundColor: 'rgba(0, 230, 153, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  breathPhaseText: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  breathActionBtn: {
    width: '100%',
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  breathActionBtnActive: {
    backgroundColor: theme.danger,
  },
  breathActionBtnText: {
    color: theme.bg,
    fontSize: 13,
    fontWeight: '900',
  },

  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: theme.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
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
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  modalTitle: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  modeOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  modeOptionBtnActive: {
    borderColor: theme.primary,
  },
  modeOptionEmoji: {
    fontSize: 22,
  },
  modeOptionLabel: {
    color: theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  modeOptionDesc: {
    color: theme.textMuted,
    fontSize: 11,
  },
  protoOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  protoOptionBtnActive: {
    borderColor: theme.primary,
  },
  protoOptionTitle: {
    color: theme.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  protoOptionDesc: {
    color: theme.textMuted,
    fontSize: 11,
  },
  protoOptionHours: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: '900',
  },
  modalInputGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  gridField: {
    flex: 1,
  },
  confirmModalBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  confirmModalBtnText: {
    color: theme.bg,
    fontSize: 13,
    fontWeight: '900',
  },
});
