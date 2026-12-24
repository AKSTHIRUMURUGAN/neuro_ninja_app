import React, { useCallback, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import {
  DEFAULT_SCROLL_EXTRA_RULES,
  getScrollExtraRules,
  getScrollRangeStats,
  saveScrollExtraRules,
  syncTodayScrollSnapshot,
  type ScrollGuardExtraRules,
  type ScrollRange,
  type ScrollRangeStats,
} from '../../services/doomscroll/scroll-analytics-service';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { ScrollAnalyticsView } from '../../components/scroll-guard/ScrollAnalyticsView';
import { ScrollShareCard } from '../../components/scroll-guard/ScrollShareCard';
import { resolveMascotSource } from '../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type GuardTab = 'today' | 'analytics' | 'rules' | 'share';

export default function ScrollGuardScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/lifeos' });

  const [tab, setTab] = useState<GuardTab>('today');
  const [range, setRange] = useState<ScrollRange>('week');
  const [stats, setStats] = useState<ScrollRangeStats | null>(null);

  const [hudEnabled, setHudEnabled] = useState(true);
  const [showScrollCounter, setShowScrollCounter] = useState(true);
  const [surgicalReels, setSurgicalReels] = useState(false);
  const [reelBudget, setReelBudget] = useState(30);
  const [todayReels, setTodayReels] = useState(0);
  const [brainState, setBrainState] = useState(100);
  const [customCap, setCustomCap] = useState('30');
  const [accEnabled, setAccEnabled] = useState(true);

  const [eyeEnabled, setEyeEnabled] = useState(false);
  const [eyeMode, setEyeMode] = useState<'EYE_SAFE' | 'LOW_DOPAMINE'>('EYE_SAFE');
  const [eyeIntensity, setEyeIntensity] = useState(35);
  const [allAppChild, setAllAppChild] = useState(false);
  const [autoOnScroll, setAutoOnScroll] = useState(true);
  const [scrollLimit, setScrollLimit] = useState(10);

  const [extraRules, setExtraRules] = useState<ScrollGuardExtraRules>(
    DEFAULT_SCROLL_EXTRA_RULES
  );

  const refreshAnalytics = useCallback(async (targetRange: ScrollRange) => {
    try {
      await syncTodayScrollSnapshot();
      const s = await getScrollRangeStats(targetRange);
      setStats(s);
    } catch {
      // safe offline fallback
    }
  }, []);

  const loadState = useCallback(() => {
    if (Platform.OS === 'android') {
      setHudEnabled(blockerEngine.isFloatingHudEnabled());
      setShowScrollCounter(blockerEngine.isHudShowScrollCounterEnabled());
      setSurgicalReels(blockerEngine.isSurgicalReelsBlockEnabled());
      const budget = blockerEngine.getReelDailyBudget();
      setReelBudget(budget);
      setCustomCap(String(budget));
      setTodayReels(blockerEngine.getTodayReelsCount());
      setBrainState(blockerEngine.getBrainStateScore());
      try {
        const eng = blockerEngine as unknown as {
          isAccessibilityServiceEnabled?: () => boolean;
        };
        if (typeof eng.isAccessibilityServiceEnabled === 'function') {
          setAccEnabled(eng.isAccessibilityServiceEnabled());
        }
      } catch {
        setAccEnabled(false);
      }

      const eye = blockerEngine.getEyeShieldConfig();
      setEyeEnabled(eye.enabled);
      setEyeMode(eye.mode);
      setEyeIntensity(eye.intensity);
      setAllAppChild(eye.allAppChildMode);
      setAutoOnScroll(eye.autoOnScrollLimit);
      setScrollLimit(eye.scrollLimit);
    }
    void getScrollExtraRules().then(setExtraRules);
    void refreshAnalytics(range);
  }, [range, refreshAnalytics]);

  useFocusEffect(
    useCallback(() => {
      loadState();
    }, [loadState])
  );

  const applyEye = (
    overrides: Partial<Parameters<typeof blockerEngine.setEyeShieldConfig>[0]>
  ) => {
    try {
      blockerEngine.setEyeShieldConfig({
        enabled: overrides.enabled ?? eyeEnabled,
        mode: overrides.mode ?? eyeMode,
        intensity: overrides.intensity ?? eyeIntensity,
        allAppChildMode: overrides.allAppChildMode ?? allAppChild,
        autoOnScrollLimit: overrides.autoOnScrollLimit ?? autoOnScroll,
        scrollLimit: overrides.scrollLimit ?? scrollLimit,
        limitScope: 'session',
      });
    } catch {
      // safe guard
    }
  };

  const budgetPct =
    reelBudget > 0 ? Math.min(100, Math.round((todayReels / reelBudget) * 100)) : 0;
  const accent = budgetPct >= 100 ? '#E57373' : budgetPct >= 70 ? '#F2B84B' : '#10B981';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <CozyScreenBackdrop moduleColor={accent} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>KAVAL · REELS &amp; SHORTS SHIELD</Text>
          <Text style={styles.title}>Scroll Guard</Text>
        </View>
        <TouchableOpacity
          style={styles.calmBtn}
          onPress={() => router.push('/lifeos/health/calm' as any)}
        >
          <Ionicons name="leaf-outline" size={16} color="#6AB592" />
        </TouchableOpacity>
      </View>

      {/* 4 Tabs */}
      <View style={styles.tabsRow}>
        {([
          { id: 'today', label: 'Today' },
          { id: 'analytics', label: 'Analytics' },
          { id: 'rules', label: 'Rules' },
          { id: 'share', label: 'Share' },
        ] as const).map((t) => {
          const active = tab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={[
                styles.tabBtn,
                active && {
                  backgroundColor: hexToRgba(accent, theme.isDark ? 0.28 : 0.2),
                  borderColor: accent,
                },
              ]}
              onPress={() => {
                void Haptics.selectionAsync();
                setTab(t.id);
              }}
            >
              <Text style={[styles.tabText, active && { color: theme.textPrimary }]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {tab === 'today' && (
          <View style={styles.stack}>
            {/* Companion Hero Gauge */}
            <CozyGlassCard moduleColor={accent} style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.heroKicker, { color: accent }]}>
                    {accEnabled ? 'GUARD ACTIVE' : 'RE-BIND ACCESSIBILITY'}
                  </Text>
                  <Text style={styles.heroCount}>
                    {todayReels}
                    <Text style={styles.heroCap}> / {reelBudget}</Text>
                  </Text>
                  <Text style={styles.heroSub}>
                    Reels &amp; Shorts today · {brainState}% Focus
                  </Text>
                </View>
                <View style={[styles.mascotWrap, { backgroundColor: hexToRgba(accent, 0.16) }]}>
                  <Image
                    source={resolveMascotSource('kaval', 78)}
                    style={styles.mascot}
                    contentFit="contain"
                  />
                </View>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${budgetPct}%`, backgroundColor: accent },
                  ]}
                />
              </View>
            </CozyGlassCard>

            {/* Quick Accessibility Status Banner */}
            {!accEnabled && (
              <TouchableOpacity
                style={styles.warnBanner}
                onPress={() => router.push('/(tabs)/settings' as any)}
              >
                <Ionicons name="warning-outline" size={18} color="#F59E0B" />
                <Text style={styles.warnText}>
                  Enable NeuroNinja Reels Guardian in Accessibility Settings to count live swipes.
                </Text>
              </TouchableOpacity>
            )}

            {/* Instant Toggles */}
            <CozyGlassCard style={styles.card}>
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Floating HUD (Dojo Pill)</Text>
                  <Text style={styles.rowSub}>Live icon pill over Reels &amp; Shorts</Text>
                </View>
                <Switch
                  value={hudEnabled}
                  onValueChange={(v) => {
                    setHudEnabled(v);
                    if (Platform.OS === 'android') blockerEngine.setFloatingHudEnabled(v);
                  }}
                  thumbColor={accent}
                />
              </View>
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Show Scroll Counter</Text>
                  <Text style={styles.rowSub}>Display today’s count inside the pill</Text>
                </View>
                <Switch
                  value={showScrollCounter}
                  onValueChange={(v) => {
                    setShowScrollCounter(v);
                    if (Platform.OS === 'android') blockerEngine.setHudShowScrollCounter(v);
                  }}
                  thumbColor={accent}
                />
              </View>
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Surgical Reels Block</Text>
                  <Text style={styles.rowSub}>Blocks Reels/Shorts · keeps DMs &amp; Search safe</Text>
                </View>
                <Switch
                  value={surgicalReels}
                  onValueChange={(v) => {
                    setSurgicalReels(v);
                    if (Platform.OS === 'android') blockerEngine.setSurgicalReelsBlockEnabled(v);
                  }}
                  thumbColor={accent}
                />
              </View>
            </CozyGlassCard>

            {/* Quick Link to Real-Money Dare */}
            <TouchableOpacity
              style={styles.dareCard}
              onPress={() => router.push('/lifeos/wallet' as any)}
            >
              <Ionicons name="shield-checkmark-outline" size={20} color="#F2B84B" />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Want Real Accountability?</Text>
                <Text style={styles.rowSub}>Back your daily budget with a Dare in Wallet.</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
        )}

        {tab === 'analytics' && (
          <ScrollAnalyticsView
            range={range}
            stats={stats}
            onChangeRange={(r) => {
              setRange(r);
              void refreshAnalytics(r);
            }}
          />
        )}

        {tab === 'rules' && (
          <View style={styles.stack}>
            {/* Daily Budget */}
            <CozyGlassCard style={styles.card}>
              <Text style={styles.cardHead}>DAILY REEL BUDGET</Text>
              <View style={styles.chipRow}>
                {[10, 20, 30, 50].map((cap) => (
                  <TouchableOpacity
                    key={cap}
                    style={[
                      styles.chip,
                      reelBudget === cap && {
                        borderColor: accent,
                        backgroundColor: hexToRgba(accent, 0.2),
                      },
                    ]}
                    onPress={() => {
                      setReelBudget(cap);
                      setCustomCap(String(cap));
                      if (Platform.OS === 'android') blockerEngine.setReelDailyBudget(cap);
                    }}
                  >
                    <Text style={styles.chipText}>{cap}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.customRow}>
                <TextInput
                  style={styles.input}
                  value={customCap}
                  onChangeText={setCustomCap}
                  keyboardType="number-pad"
                  placeholder="Custom limit"
                  placeholderTextColor={theme.textMuted}
                />
                <TouchableOpacity
                  style={[styles.saveCapBtn, { backgroundColor: accent }]}
                  onPress={() => {
                    const parsed = Math.max(1, parseInt(customCap, 10) || 30);
                    setReelBudget(parsed);
                    if (Platform.OS === 'android') blockerEngine.setReelDailyBudget(parsed);
                  }}
                >
                  <Text style={styles.saveCapText}>Set</Text>
                </TouchableOpacity>
              </View>
            </CozyGlassCard>

            {/* Mindful Pause (ScreenZen-style) */}
            <CozyGlassCard style={styles.card}>
              <Text style={styles.cardHead}>MINDFUL PAUSE (FRICTION)</Text>
              <Text style={styles.rowSub}>Gentle pause before Reels or Shorts open.</Text>
              <View style={styles.chipRow}>
                {([0, 5, 15, 30] as const).map((sec) => (
                  <TouchableOpacity
                    key={sec}
                    style={[
                      styles.chip,
                      extraRules.mindfulPauseSec === sec && {
                        borderColor: accent,
                        backgroundColor: hexToRgba(accent, 0.2),
                      },
                    ]}
                    onPress={() =>
                      void saveScrollExtraRules({ mindfulPauseSec: sec }).then(setExtraRules)
                    }
                  >
                    <Text style={styles.chipText}>{sec === 0 ? 'Off' : `${sec}s`}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </CozyGlassCard>

            {/* Recall Check (ScrollGuard-style) */}
            <CozyGlassCard style={styles.card}>
              <Text style={styles.cardHead}>RECALL CHECK (ANTI-AUTOPILOT)</Text>
              <Text style={styles.rowSub}>Ask “Remember the last reel you saw?” every N swipes.</Text>
              <View style={styles.chipRow}>
                {([0, 10, 20, 30] as const).map((n) => (
                  <TouchableOpacity
                    key={n}
                    style={[
                      styles.chip,
                      extraRules.recallCheckEvery === n && {
                        borderColor: accent,
                        backgroundColor: hexToRgba(accent, 0.2),
                      },
                    ]}
                    onPress={() =>
                      void saveScrollExtraRules({ recallCheckEvery: n }).then(setExtraRules)
                    }
                  >
                    <Text style={styles.chipText}>{n === 0 ? 'Off' : `Every ${n}`}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </CozyGlassCard>

            {/* Eye Care & Low-Dopamine Shield */}
            <CozyGlassCard style={styles.card}>
              <Text style={styles.cardHead}>EYE SHIELD &amp; GRAYSCALE</Text>
              <View style={styles.toggleRow}>
                <Text style={styles.rowTitle}>Enable Eye Shield</Text>
                <Switch
                  value={eyeEnabled}
                  onValueChange={(v) => {
                    setEyeEnabled(v);
                    applyEye({ enabled: v });
                  }}
                  thumbColor={accent}
                />
              </View>
              <View style={styles.chipRow}>
                {(['EYE_SAFE', 'LOW_DOPAMINE'] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    style={[
                      styles.chip,
                      eyeMode === m && {
                        borderColor: accent,
                        backgroundColor: hexToRgba(accent, 0.2),
                      },
                    ]}
                    onPress={() => {
                      setEyeMode(m);
                      applyEye({ mode: m });
                    }}
                  >
                    <Text style={styles.chipText}>
                      {m === 'EYE_SAFE' ? 'Warm Eye Safe' : 'Low Dopamine'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.rowTitle}>Auto-on after {scrollLimit} scrolls</Text>
                <Switch
                  value={autoOnScroll}
                  onValueChange={(v) => {
                    setAutoOnScroll(v);
                    applyEye({ autoOnScrollLimit: v });
                  }}
                  thumbColor={accent}
                />
              </View>
            </CozyGlassCard>
          </View>
        )}

        {tab === 'share' && <ScrollShareCard stats={stats} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 10,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    calmBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: hexToRgba('#6AB592', 0.16),
      borderWidth: 1,
      borderColor: hexToRgba('#6AB592', 0.35),
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: theme.textMuted },
    title: { fontSize: 21, fontWeight: '800', color: theme.textPrimary, letterSpacing: -0.3 },
    tabsRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      gap: 8,
      marginBottom: 12,
    },
    tabBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 14,
      alignItems: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    tabText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    scroll: { paddingHorizontal: 16, paddingBottom: 42 },
    stack: { gap: 12 },
    heroCard: { padding: 18, gap: 14 },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    heroKicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
    heroCount: { fontSize: 38, fontWeight: '900', color: theme.textPrimary, letterSpacing: -1 },
    heroCap: { fontSize: 20, fontWeight: '700', color: theme.textMuted },
    heroSub: { fontSize: 12.5, fontWeight: '600', color: theme.textSecondary },
    mascotWrap: {
      width: 88,
      height: 88,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mascot: { width: 78, height: 78 },
    progressTrack: {
      height: 8,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 999 },
    warnBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 16,
      backgroundColor: hexToRgba('#F59E0B', 0.12),
      borderWidth: 1,
      borderColor: hexToRgba('#F59E0B', 0.35),
    },
    warnText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#F59E0B', lineHeight: 16 },
    card: { padding: 16, gap: 12 },
    cardHead: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8, color: theme.textMuted },
    toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    rowTitle: { fontSize: 14, fontWeight: '700', color: theme.textPrimary },
    rowSub: { fontSize: 12, color: theme.textSecondary, marginTop: 1 },
    dareCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 20,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1.2,
      borderColor: hexToRgba('#F2B84B', 0.35),
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    chipText: { fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
    customRow: { flexDirection: 'row', gap: 8 },
    input: {
      flex: 1,
      height: 44,
      borderRadius: 14,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      paddingHorizontal: 12,
      fontSize: 14,
      color: theme.textPrimary,
    },
    saveCapBtn: {
      paddingHorizontal: 20,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveCapText: { fontSize: 13.5, fontWeight: '800', color: '#06120E' },
  });
