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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { NinjaPalette } from '../../constants/theme';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function DopamineGuardianScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { handleSmartBack } = useNinjaBack({ fallbackRoute: '/(tabs)/settings' });

  const [hudEnabled, setHudEnabled] = useState(true);
  const [showScrollCounter, setShowScrollCounter] = useState(true);
  const [surgicalReels, setSurgicalReels] = useState(false);
  const [reelBudget, setReelBudget] = useState(30);
  const [todayReels, setTodayReels] = useState(0);
  const [brainState, setBrainState] = useState(100);
  const [customCap, setCustomCap] = useState('30');

  const [eyeEnabled, setEyeEnabled] = useState(false);
  const [eyeMode, setEyeMode] = useState<'EYE_SAFE' | 'LOW_DOPAMINE'>('EYE_SAFE');
  const [eyeIntensity, setEyeIntensity] = useState(35);
  const [allAppChild, setAllAppChild] = useState(false);
  const [autoOnScroll, setAutoOnScroll] = useState(true);
  const [scrollLimit, setScrollLimit] = useState(10);

  const loadState = useCallback(() => {
    if (Platform.OS !== 'android') return;
    setHudEnabled(blockerEngine.isFloatingHudEnabled());
    setShowScrollCounter(blockerEngine.isHudShowScrollCounterEnabled());
    setSurgicalReels(blockerEngine.isSurgicalReelsBlockEnabled());
    const budget = blockerEngine.getReelDailyBudget();
    setReelBudget(budget);
    setCustomCap(String(budget));
    setTodayReels(blockerEngine.getTodayReelsCount());
    setBrainState(blockerEngine.getBrainStateScore());

    const eye = blockerEngine.getEyeShieldConfig();
    setEyeEnabled(eye.enabled);
    setEyeMode(eye.mode);
    setEyeIntensity(eye.intensity);
    setAllAppChild(eye.allAppChildMode);
    setAutoOnScroll(eye.autoOnScrollLimit);
    setScrollLimit(eye.scrollLimit);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      loadState();
    }, [loadState])
  );

  const applyEye = (overrides: Partial<Parameters<typeof blockerEngine.setEyeShieldConfig>[0]>) => {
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
    } catch (e) {
      console.warn('[DopamineGuardian] setEyeShieldConfig failed:', e);
    }
  };

  const budgetPct = reelBudget > 0 ? Math.min(100, Math.round((todayReels / reelBudget) * 100)) : 0;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.badge}>REGAIN &amp; BRAINPAL PARITY</Text>
          <Text style={styles.title}>Dopamine &amp; HUD Guardian</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero Brain State & Reels Gauge */}
        <View style={styles.heroCard}>
          <View style={styles.heroStatsRow}>
            <View style={styles.heroStat}>
              <Text style={[styles.heroNum, { color: '#38BDF8' }]}>{brainState}%</Text>
              <Text style={styles.heroLabel}>Brain State</Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroStat}>
              <Text style={[styles.heroNum, { color: '#F59E0B' }]}>{todayReels}</Text>
              <Text style={styles.heroLabel}>Reels Today</Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroStat}>
              <Text style={[styles.heroNum, { color: '#10B981' }]}>{reelBudget}</Text>
              <Text style={styles.heroLabel}>Daily Target</Text>
            </View>
          </View>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                {
                  width: `${budgetPct}%`,
                  backgroundColor: budgetPct >= 90 ? '#EF4444' : budgetPct >= 65 ? '#F59E0B' : '#10B981',
                },
              ]}
            />
          </View>
          <Text style={styles.heroSub}>
            {todayReels <= reelBudget
              ? `${Math.max(0, reelBudget - todayReels)} reels remaining in your mindful budget`
              : 'Daily reel cap exceeded — Grayscale & Lock protection active'}
          </Text>
        </View>

        {/* Floating HUD & Scroll Counter */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>FLOATING HUD &amp; SCROLL COUNTER</Text>

          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.rowTitle}>Floating Focus Pill</Text>
              <Text style={styles.rowSub}>
                Shows live timer &amp; status over distracting apps
              </Text>
            </View>
            <Switch
              value={hudEnabled}
              onValueChange={(v) => {
                setHudEnabled(v);
                blockerEngine.setFloatingHudEnabled(v);
              }}
              thumbColor={hudEnabled ? NinjaPalette.emerald : '#64748B'}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          <View style={[styles.switchRow, { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', paddingTop: 12, marginTop: 12 }]}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.rowTitle}>Show Scroll Counter on HUD</Text>
              <Text style={styles.rowSub}>
                Turn off for a minimal timer-only pill without reel count
              </Text>
            </View>
            <Switch
              value={showScrollCounter}
              disabled={!hudEnabled}
              onValueChange={(v) => {
                setShowScrollCounter(v);
                blockerEngine.setHudShowScrollCounter(v);
              }}
              thumbColor={showScrollCounter ? '#38BDF8' : '#64748B'}
              trackColor={{ false: '#334155', true: '#0C4A6E' }}
            />
          </View>
        </View>

        {/* Short-Video & Reels Guardian */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>REELS &amp; SHORTS GUARDIAN</Text>

          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.rowTitle}>Block Reels &amp; Shorts Only</Text>
              <Text style={styles.rowSub}>
                Exits Instagram Reels &amp; YouTube Shorts while keeping DMs &amp; study videos open
              </Text>
            </View>
            <Switch
              value={surgicalReels}
              onValueChange={(v) => {
                setSurgicalReels(v);
                blockerEngine.setSurgicalReelsBlockEnabled(v);
              }}
              thumbColor={surgicalReels  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          <Text style={styles.subLabel}>DAILY REELS CAP</Text>
          <View style={styles.chipRow}>
            {[15, 30, 50, 100].map((cap) => {
              const active = reelBudget === cap;
              return (
                <TouchableOpacity
                  key={cap}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => {
                    setReelBudget(cap);
                    setCustomCap(String(cap));
                    blockerEngine.setReelDailyBudget(cap);
                  }}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{cap}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={customCap}
              onChangeText={(t) => setCustomCap(t.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="Custom cap"
              placeholderTextColor="#64748B"
            />
            <TouchableOpacity
              style={styles.applyBtn}
              onPress={() => {
                const parsed = parseInt(customCap, 10);
                const val = Number.isFinite(parsed) ? Math.max(1, Math.min(500, parsed)) : 30;
                setReelBudget(val);
                setCustomCap(String(val));
                blockerEngine.setReelDailyBudget(val);
              }}
            >
              <Text style={styles.applyBtnText}>Apply</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Eye & Low-Dopamine Shield */}
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardHeading}>EYE &amp; GRAYSCALE SHIELD</Text>
              <Text style={styles.rowSub}>Warm blue-light filter or low-dopamine monochrome</Text>
            </View>
            <Switch
              value={eyeEnabled}
              onValueChange={(v) => {
                setEyeEnabled(v);
                applyEye({ enabled: v });
              }}
              thumbColor={eyeEnabled ? theme.warning : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          <View style={[styles.chipRow, { marginTop: 12 }]}>
            {(
              [
                { id: 'EYE_SAFE', label: 'Warm Eye-Safe' },
                { id: 'LOW_DOPAMINE', label: 'Low-Dopamine Gray' },
              ] as const
            ).map((m) => (
              <TouchableOpacity
                key={m.id}
                style={[styles.chip, { flex: 1 }, eyeMode === m.id && styles.chipActive]}
                onPress={() => {
                  setEyeMode(m.id);
                  applyEye({ mode: m.id });
                }}
              >
                <Text style={[styles.chipText, eyeMode === m.id && styles.chipTextActive]}>
                  {m.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.chipRow, { marginTop: 10 }]}>
            {[
              { val: 25, label: 'Gentle 25%' },
              { val: 35, label: 'Study 35%' },
              { val: 55, label: 'Night 55%' },
            ].map((opt) => (
              <TouchableOpacity
                key={opt.val}
                style={[styles.chip, { flex: 1 }, eyeIntensity === opt.val && styles.chipActive]}
                onPress={() => {
                  setEyeIntensity(opt.val);
                  applyEye({ intensity: opt.val });
                }}
              >
                <Text style={[styles.chipText, eyeIntensity === opt.val && styles.chipTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.switchRow, { marginTop: 14 }]}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.rowTitle}>Auto-Grayscale After Scroll Limit</Text>
              <Text style={styles.rowSub}>Turns screen monochrome after {scrollLimit} reels/session</Text>
            </View>
            <Switch
              value={autoOnScroll}
              onValueChange={(v) => {
                setAutoOnScroll(v);
                applyEye({ autoOnScrollLimit: v });
              }}
              thumbColor={autoOnScroll  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          <View style={[styles.switchRow, { marginTop: 12 }]}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.rowTitle}>All-App Child &amp; Student Eye Shield</Text>
              <Text style={styles.rowSub}>Keep filter active across apps (pauses on UPI/banks)</Text>
            </View>
            <Switch
              value={allAppChild}
              onValueChange={(v) => {
                setAllAppChild(v);
                applyEye({ allAppChildMode: v });
              }}
              thumbColor={allAppChild ? '#F59E0B' : '#64748B'}
              trackColor={{ false: '#334155', true: 'rgba(245,158,11,0.35)' }}
            />
          </View>

          <TouchableOpacity
            style={styles.sysGrayBtn}
            onPress={() => blockerEngine.openSystemGrayscaleSettings()}
          >
            <MaterialCommunityIcons name="invert-colors" size={16} color="#CBD5E1" />
            <Text style={styles.sysGrayText}>Open Android System Grayscale Settings</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 19, fontWeight: '900' },
  scroll: { padding: 16, paddingBottom: 40 },
  heroCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.28)',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  heroStatsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  heroStat: { alignItems: 'center' },
  heroNum: { fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  heroLabel: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  heroDivider: { width: 1, height: 28, backgroundColor: theme.cardBorder },
  track: {
    height: 6,
    borderRadius: 999,
    backgroundColor: theme.cardBorder,
    marginTop: 14,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 999 },
  heroSub: { color: theme.textSecondary, fontSize: 11.5, marginTop: 8, textAlign: 'center' },
  card: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    marginBottom: 14,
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
  cardHeading: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowTitle: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' },
  rowSub: { color: theme.textSecondary, fontSize: 11.5, marginTop: 2 },
  subLabel: {
    color: theme.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 14,
    marginBottom: 8,
  },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: 'rgba(16,185,129,0.16)',
    borderColor: theme.primary,
  },
  chipText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: theme.primary },
  input: {
    backgroundColor: theme.bg,
    color: theme.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
  },
  applyBtn: {
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  applyBtnText: { color: theme.bg, fontSize: 12.5, fontWeight: '900' },
  sysGrayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.bg,
    borderRadius: 11,
    paddingVertical: 11,
    marginTop: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  sysGrayText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
});
