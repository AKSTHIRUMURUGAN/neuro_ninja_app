import React, { useEffect, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../../components/ui/CozyGlassKit';
import { BreathOrb, type BreathPhase } from '../../../components/mind/BreathOrb';
import {
  BREATHING_PATTERNS,
  type BreathingPattern,
} from '../../../services/health/health-types';
import { GROUNDING_STEPS } from '../../../services/health/mind-catalog';
import {
  recordMindSession,
  type PostSessionFeel,
} from '../../../services/health/mind-engine';
import {
  SLEEP_SOUND_TRACKS,
  startSleepSound,
  stopSleepSound,
} from '../../../services/sleep/sleep-engine';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

type CalmMode = 'breathe' | 'ground' | 'sounds';

const PATTERN_KEYS: BreathingPattern[] = ['sigh', 'box', 'relax', 'resonance'];

export default function CalmStudioScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; pattern?: string }>();

  const [mode, setMode] = useState<CalmMode>(
    params.mode === 'ground' || params.mode === 'sounds' ? params.mode : 'breathe'
  );

  // Breathwork state
  const initialPattern: BreathingPattern =
    params.pattern && PATTERN_KEYS.includes(params.pattern as BreathingPattern)
      ? (params.pattern as BreathingPattern)
      : 'sigh';
  const [patternKey, setPatternKey] = useState<BreathingPattern>(initialPattern);
  const [targetCycles, setTargetCycles] = useState<number>(5);
  const [breathActive, setBreathActive] = useState(false);
  const [phase, setPhase] = useState<BreathPhase>('Ready');
  const [secondsLeft, setSecondsLeft] = useState(BREATHING_PATTERNS[initialPattern].inhale);
  const [cycleCount, setCycleCount] = useState(0);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [showFeedback, setShowFeedback] = useState(false);
  const [sessionSaved, setSessionSaved] = useState(false);

  // Grounding state
  const [groundIdx, setGroundIdx] = useState(0);
  const [groundDone, setGroundDone] = useState(false);

  // Sounds state
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [soundTimerMin, setSoundTimerMin] = useState<number>(15);

  const config = BREATHING_PATTERNS[patternKey];

  const getPhaseDuration = (p: BreathPhase): number => {
    if (p === 'Inhale') return config.inhale;
    if (p === 'Hold') return Math.max(1, config.holdIn);
    if (p === 'Exhale') return config.exhale;
    if (p === 'Rest') return Math.max(1, config.holdOut);
    return config.inhale;
  };

  useEffect(() => {
    return () => {
      stopSleepSound();
    };
  }, []);

  useEffect(() => {
    if (!breathActive) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        if (phase === 'Inhale') {
          if (hapticsOn) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          if (config.holdIn > 0) {
            setPhase('Hold');
            return config.holdIn;
          }
          setPhase('Exhale');
          return config.exhale;
        }
        if (phase === 'Hold') {
          if (hapticsOn) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setPhase('Exhale');
          return config.exhale;
        }
        if (phase === 'Exhale') {
          if (hapticsOn) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          if (config.holdOut > 0) {
            setPhase('Rest');
            return config.holdOut;
          }
          const nextCycle = cycleCount + 1;
          setCycleCount(nextCycle);
          if (nextCycle >= targetCycles) {
            setBreathActive(false);
            setPhase('Ready');
            setShowFeedback(true);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            return config.inhale;
          }
          setPhase('Inhale');
          return config.inhale;
        }

        const nextCycle = cycleCount + 1;
        setCycleCount(nextCycle);
        if (nextCycle >= targetCycles) {
          setBreathActive(false);
          setPhase('Ready');
          setShowFeedback(true);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          return config.inhale;
        }
        if (hapticsOn) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setPhase('Inhale');
        return config.inhale;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [breathActive, phase, config, cycleCount, targetCycles, hapticsOn]);

  const handleStartPause = () => {
    void Haptics.selectionAsync();
    if (breathActive) {
      setBreathActive(false);
      return;
    }
    setShowFeedback(false);
    setSessionSaved(false);
    if (phase === 'Ready') {
      setCycleCount(0);
      setPhase('Inhale');
      setSecondsLeft(config.inhale);
    }
    setBreathActive(true);
  };

  const handleSelectPattern = (key: BreathingPattern) => {
    void Haptics.selectionAsync();
    setBreathActive(false);
    setPatternKey(key);
    setPhase('Ready');
    setCycleCount(0);
    setSecondsLeft(BREATHING_PATTERNS[key].inhale);
    setShowFeedback(false);
  };

  const handleSaveFeedback = async (feel: PostSessionFeel) => {
    const cycleSec = config.inhale + config.holdIn + config.exhale + config.holdOut;
    await recordMindSession({
      kind: 'breath',
      patternOrTrack: config.name,
      durationSec: Math.max(cycleSec, Math.max(1, cycleCount) * cycleSec),
      cycles: Math.max(1, cycleCount),
      postFeel: feel,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setSessionSaved(true);
  };

  const handleFinishGrounding = async () => {
    setGroundDone(true);
    await recordMindSession({
      kind: 'ground',
      patternOrTrack: '5-4-3-2-1 Grounding',
      durationSec: 90,
      cycles: 5,
      postFeel: 'lighter',
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleToggleTrack = async (track: (typeof SLEEP_SOUND_TRACKS)[number]) => {
    void Haptics.selectionAsync();
    if (playingTrackId === track.id) {
      stopSleepSound();
      setPlayingTrackId(null);
      return;
    }
    await startSleepSound(track, soundTimerMin);
    setPlayingTrackId(track.id);
    await recordMindSession({
      kind: 'sound',
      patternOrTrack: track.title,
      durationSec: Math.max(60, soundTimerMin * 60),
    });
  };

  const activeAccent = mode === 'breathe' ? config.color : mode === 'ground' ? '#6AB592' : '#38BDF8';
  const currentGround = GROUNDING_STEPS[groundIdx];

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={activeAccent} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>CALM STUDIO</Text>
          <Text style={styles.headerTitle}>Breathe & Ground</Text>
        </View>
        {mode === 'breathe' && (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => {
              void Haptics.selectionAsync();
              setHapticsOn((v) => !v);
            }}
          >
            <Ionicons
              name={hapticsOn ? 'phone-portrait' : 'phone-portrait-outline'}
              size={18}
              color={hapticsOn ? activeAccent : theme.textMuted}
            />
          </TouchableOpacity>
        )}
      </View>

      {/* Mode Switcher */}
      <View style={styles.modeRow}>
        {([
          { id: 'breathe', label: 'Breathe', icon: 'leaf-outline' },
          { id: 'ground', label: '5-4-3-2-1', icon: 'hand-left-outline' },
          { id: 'sounds', label: 'Sounds', icon: 'musical-notes-outline' },
        ] as const).map((tab) => {
          const active = mode === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[
                styles.modeBtn,
                active && {
                  backgroundColor: hexToRgba(activeAccent, theme.isDark ? 0.28 : 0.2),
                  borderColor: activeAccent,
                },
              ]}
              onPress={() => {
                void Haptics.selectionAsync();
                setMode(tab.id);
              }}
            >
              <Ionicons
                name={tab.icon as any}
                size={15}
                color={active ? activeAccent : theme.textSecondary}
              />
              <Text style={[styles.modeText, active && { color: theme.textPrimary }]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {mode === 'breathe' && (
          <View style={styles.block}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {PATTERN_KEYS.map((key) => {
                const p = BREATHING_PATTERNS[key];
                const isSel = key === patternKey;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.patternChip,
                      isSel && {
                        borderColor: p.color,
                        backgroundColor: hexToRgba(p.color, theme.isDark ? 0.24 : 0.16),
                      },
                    ]}
                    onPress={() => handleSelectPattern(key)}
                  >
                    <Text style={[styles.patternName, isSel && { color: p.color }]}>
                      {key === 'sigh' ? 'Sigh 2+1-6' : key === 'box' ? 'Box 4-4-4-4' : key === 'relax' ? '4-7-8' : 'HRV 5-5'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <CozyGlassCard moduleColor={config.color} style={styles.orbCard}>
              <Text style={styles.patternTitle}>{config.name}</Text>
              <Text style={styles.patternSub}>{config.subtitle}</Text>

              <BreathOrb
                phase={phase}
                secondsLeft={secondsLeft}
                phaseDurationSec={getPhaseDuration(phase)}
                color={config.color}
                active={breathActive}
                cycleCount={cycleCount}
                targetCycles={targetCycles}
              />

              <View style={styles.cycleSelectRow}>
                {[3, 5, 10].map((cnt) => (
                  <TouchableOpacity
                    key={cnt}
                    style={[
                      styles.cycleBtn,
                      targetCycles === cnt && {
                        borderColor: config.color,
                        backgroundColor: hexToRgba(config.color, 0.2),
                      },
                    ]}
                    onPress={() => setTargetCycles(cnt)}
                  >
                    <Text style={styles.cycleBtnText}>{cnt} cycles</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: config.color }]}
                onPress={handleStartPause}
              >
                <Ionicons name={breathActive ? 'pause' : 'play'} size={18} color="#0A1410" />
                <Text style={styles.primaryBtnText}>
                  {breathActive ? 'Pause gently' : phase === 'Ready' ? 'Start Breathing' : 'Resume'}
                </Text>
              </TouchableOpacity>
            </CozyGlassCard>

            {showFeedback && (
              <CozyGlassCard moduleColor={config.color} style={styles.feedbackCard}>
                <Text style={styles.feedbackTitle}>
                  {sessionSaved ? 'Logged with care.' : 'How does your body feel now?'}
                </Text>
                {!sessionSaved ? (
                  <View style={styles.feedbackRow}>
                    {([
                      { id: 'lighter', label: 'Lighter' },
                      { id: 'same', label: 'Steady' },
                      { id: 'heavier', label: 'Still tense' },
                    ] as const).map((opt) => (
                      <TouchableOpacity
                        key={opt.id}
                        style={styles.feedbackPill}
                        onPress={() => void handleSaveFeedback(opt.id)}
                      >
                        <Text style={styles.feedbackPillText}>{opt.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.feedbackSub}>
                    Thank you for pausing. That calm stays with you.
                  </Text>
                )}
              </CozyGlassCard>
            )}
          </View>
        )}

        {mode === 'ground' && (
          <View style={styles.block}>
            {!groundDone ? (
              <CozyGlassCard moduleColor="#6AB592" style={styles.groundCard}>
                <View style={styles.groundDots}>
                  {GROUNDING_STEPS.map((s, idx) => (
                    <View
                      key={s.count}
                      style={[
                        styles.groundDot,
                        idx <= groundIdx && { backgroundColor: '#6AB592', width: idx === groundIdx ? 28 : 12 },
                      ]}
                    />
                  ))}
                </View>

                <View style={styles.groundIconWrap}>
                  <Ionicons name={currentGround.icon as any} size={32} color="#6AB592" />
                </View>
                <Text style={styles.groundCount}>
                  {currentGround.count} · {currentGround.sense}
                </Text>
                <Text style={styles.groundPrompt}>{currentGround.prompt}</Text>
                <Text style={styles.groundTip}>{currentGround.tip}</Text>

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: '#6AB592', width: '100%' }]}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    if (groundIdx < GROUNDING_STEPS.length - 1) setGroundIdx((i) => i + 1);
                    else void handleFinishGrounding();
                  }}
                >
                  <Text style={styles.primaryBtnText}>
                    {groundIdx < GROUNDING_STEPS.length - 1 ? 'I noticed them' : 'Finish Grounding'}
                  </Text>
                  <Ionicons name="arrow-forward" size={16} color="#0A1410" />
                </TouchableOpacity>
              </CozyGlassCard>
            ) : (
              <CozyGlassCard moduleColor="#6AB592" style={styles.groundCard}>
                <Ionicons name="checkmark-circle" size={44} color="#6AB592" />
                <Text style={styles.groundPrompt}>You are right here, right now.</Text>
                <Text style={styles.groundTip}>Grounding session saved to your calm rhythm.</Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: '#6AB592', width: '100%' }]}
                  onPress={() => {
                    setGroundIdx(0);
                    setGroundDone(false);
                  }}
                >
                  <Text style={styles.primaryBtnText}>Practice Again</Text>
                </TouchableOpacity>
              </CozyGlassCard>
            )}
          </View>
        )}

        {mode === 'sounds' && (
          <View style={styles.block}>
            <View style={styles.chipRow}>
              {[15, 30, 60, 0].map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[
                    styles.patternChip,
                    soundTimerMin === m && {
                      borderColor: '#38BDF8',
                      backgroundColor: hexToRgba('#38BDF8', theme.isDark ? 0.24 : 0.16),
                    },
                  ]}
                  onPress={() => setSoundTimerMin(m)}
                >
                  <Text style={[styles.patternName, soundTimerMin === m && { color: '#38BDF8' }]}>
                    {m === 0 ? 'Loop' : `${m}m`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {SLEEP_SOUND_TRACKS.map((track) => {
              const playing = playingTrackId === track.id;
              return (
                <TouchableOpacity
                  key={track.id}
                  style={[
                    styles.soundRow,
                    playing && {
                      borderColor: '#38BDF8',
                      backgroundColor: hexToRgba('#38BDF8', theme.isDark ? 0.16 : 0.1),
                    },
                  ]}
                  onPress={() => void handleToggleTrack(track)}
                >
                  <MaterialCommunityIcons
                    name={track.icon as any}
                    size={24}
                    color={playing ? '#38BDF8' : theme.textSecondary}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.soundTitle}>{track.title}</Text>
                    <Text style={styles.soundSub}>{track.subtitle}</Text>
                  </View>
                  <Ionicons
                    name={playing ? 'pause-circle' : 'play-circle'}
                    size={30}
                    color={playing ? '#38BDF8' : theme.textMuted}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
      <LifeOSMascotChatFab buddy="amaidhi" domain="Calm & Breathing" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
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
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: theme.textMuted },
    headerTitle: { fontSize: 20, fontWeight: '800', color: theme.textPrimary },
    modeRow: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      gap: 8,
      marginBottom: 12,
    },
    modeBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 10,
      borderRadius: 16,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    modeText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    scroll: { paddingHorizontal: 16, paddingBottom: 40 },
    block: { gap: 12 },
    chipRow: { flexDirection: 'row', gap: 8 },
    patternChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    patternName: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    orbCard: { padding: 18, alignItems: 'center', gap: 6 },
    patternTitle: { fontSize: 18, fontWeight: '800', color: theme.textPrimary, textAlign: 'center' },
    patternSub: { fontSize: 12.5, color: theme.textSecondary, textAlign: 'center' },
    cycleSelectRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
    cycleBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
    },
    cycleBtnText: { fontSize: 11.5, fontWeight: '700', color: theme.textPrimary },
    primaryBtn: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 14,
      borderRadius: 18,
    },
    primaryBtnText: { fontSize: 14.5, fontWeight: '800', color: '#0A1410' },
    feedbackCard: { padding: 16, gap: 10 },
    feedbackTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary, textAlign: 'center' },
    feedbackSub: { fontSize: 13, color: theme.textSecondary, textAlign: 'center' },
    feedbackRow: { flexDirection: 'row', gap: 8 },
    feedbackPill: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 14,
      alignItems: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    feedbackPillText: { fontSize: 13, fontWeight: '700', color: theme.textPrimary },
    groundCard: { padding: 24, alignItems: 'center', gap: 12 },
    groundDots: { flexDirection: 'row', gap: 6 },
    groundDot: { height: 5, width: 12, borderRadius: 999, backgroundColor: theme.cardBorder },
    groundIconWrap: {
      width: 68,
      height: 68,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(106, 181, 146, 0.16)',
      marginTop: 4,
    },
    groundCount: { fontSize: 13, fontWeight: '800', letterSpacing: 1, color: '#6AB592' },
    groundPrompt: { fontSize: 20, fontWeight: '800', color: theme.textPrimary, textAlign: 'center' },
    groundTip: { fontSize: 13.5, lineHeight: 20, color: theme.textSecondary, textAlign: 'center', marginBottom: 6 },
    soundRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 20,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    soundTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    soundSub: { fontSize: 12, color: theme.textSecondary, marginTop: 1 },
  });
