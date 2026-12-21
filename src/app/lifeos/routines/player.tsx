import React, { useState, useEffect, useCallback } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import {
  advanceRoutineRun,
  getActiveRoutineRun,
  getEstimatedFinishClock,
  getRoutineById,
  startRoutineRun,
  stopRoutineRun,
  togglePauseRoutineRun,
  type RoutineDefinition,
  type RoutineRunState,
} from '../../../services/routines/routine-engine';
import { previewSound, stopPreviewSound } from '../../../services/alarms/alarm-engine';
import { useNinja } from '../../../context/ninja-context';
import { useNinjaAlert } from '../../../context/ninja-alert-context';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const RING_SIZE = 248;
const STROKE = 14;
const RADIUS = (RING_SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.abs(Math.floor(sec)));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export default function RoutinePlayerScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const router = useRouter();
  const { routineId } = useLocalSearchParams<{ routineId?: string }>();
  const { notifyLifeOSChanged, isArmed, toggleShield } = useNinja();

  const [routine, setRoutine] = useState<RoutineDefinition | null>(null);
  const [run, setRun] = useState<RoutineRunState | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [adjustSec, setAdjustSec] = useState(0); // live +1m / +5m / -1m per step
  const [peekOpen, setPeekOpen] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const existingActive = await getActiveRoutineRun();
      if (!active) return;
      if (existingActive && (!routineId || existingActive.routineId === routineId)) {
        const rtn = await getRoutineById(existingActive.routineId);
        if (!active) return;
        setRoutine(rtn);
        setRun(existingActive);
        return;
      }
      if (routineId) {
        const rtn = await getRoutineById(routineId);
        const started = await startRoutineRun(routineId);
        if (!active) return;
        setRoutine(rtn);
        setRun(started);
        notifyLifeOSChanged();
      }
    })();
    return () => {
      active = false;
      stopPreviewSound();
      void Speech.stop();
    };
  }, [routineId, notifyLifeOSChanged]);

  const currentStep = routine?.steps.find((s) => s.stepId === run?.currentStepId) ?? null;
  const currentIdx =
    routine && currentStep
      ? routine.steps.findIndex((s) => s.stepId === currentStep.stepId)
      : -1;
  const nextStep =
    routine && currentIdx >= 0 && currentIdx + 1 < routine.steps.length
      ? routine.steps[currentIdx + 1]
      : null;

  const targetSec = currentStep ? Math.max(30, currentStep.durationSeconds + adjustSec) : 60;

  // Optional gentle voice cue when entering a new step
  useEffect(() => {
    if (!routine?.voiceCuesEnabled || !currentStep || completed) return;
    Speech.speak(`Next step: ${currentStep.title}. ${Math.round(currentStep.durationSeconds / 60)} minutes.`);
  }, [routine?.voiceCuesEnabled, currentStep, completed]);

  const handleAdvance = useCallback(
    async (action: 'complete' | 'skip') => {
      if (!run) return;
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (routine?.chimeEnabled !== false) {
        void previewSound('zen_bell', false);
      }
      setAdjustSec(0);
      setElapsedSec(0);
      const updated = await advanceRoutineRun(run.runId, action);
      setRun(updated);
      notifyLifeOSChanged();
      if (updated?.status === 'completed') {
        setCompleted(true);
        showToast({
          title: 'Routine complete!',
          message: routine?.title ?? 'Disciplined execution recorded.',
          mood: 'celebrate',
        });
      }
    },
    [run, routine, notifyLifeOSChanged, showToast]
  );

  useEffect(() => {
    if (!run || run.status !== 'running' || !currentStep || completed) return;
    const tick = () => {
      const totalMs =
        run.progress.pausedElapsedMs + Math.max(0, Date.now() - run.progress.stepStartedAtMs);
      const secs = Math.floor(totalMs / 1000);
      setElapsedSec(secs);
      if (routine?.autoAdvanceDefault && secs >= targetSec) {
        void handleAdvance('complete');
      }
    };
    const init = setTimeout(tick, 0);
    const id = setInterval(tick, 500);
    return () => {
      clearTimeout(init);
      clearInterval(id);
    };
  }, [run, currentStep, targetSec, completed, routine?.autoAdvanceDefault, handleAdvance]);

  const handlePauseToggle = async () => {
    if (!run) return;
    void Haptics.selectionAsync();
    const updated = await togglePauseRoutineRun(run.runId);
    setRun(updated);
  };

  const handleStop = async () => {
    if (!run) {
      router.back();
      return;
    }
    await stopRoutineRun(run.runId);
    notifyLifeOSChanged();
    router.back();
  };

  const accent = routine?.color ?? theme.primary;
  const displayedElapsed =
    run?.status === 'paused' ? Math.floor(run.progress.pausedElapsedMs / 1000) : elapsedSec;
  const remainingSec = targetSec - displayedElapsed;
  const isOvertime = remainingSec < 0;
  const pct = Math.max(0, Math.min(1, remainingSec / Math.max(1, targetSec)));
  const dashOffset = CIRCUMFERENCE * (1 - pct);
  const finishClock =
    routine && currentIdx >= 0
      ? getEstimatedFinishClock(routine.steps, currentIdx, displayedElapsed)
      : '';

  if (completed) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <CozyScreenBackdrop moduleColor={accent} />
        <View style={styles.doneWrap}>
          <Image
            source={resolveMascotSource('celebrating', 150)}
            style={{ width: 150, height: 150 }}
            contentFit="contain"
          />
          <Text style={[styles.doneKicker, { color: accent }]}>RITUAL COMPLETE</Text>
          <Text style={styles.doneTitle}>{routine?.title ?? 'Awesome work!'}</Text>
          <Text style={styles.doneSub}>
            Every small step builds unstoppable momentum. See you tomorrow!
          </Text>
          <TouchableOpacity
            style={[styles.doneBtn, { backgroundColor: accent }]}
            onPress={() => router.back()}
          >
            <Text style={styles.doneBtnText}>Back to Routines</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={accent} />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.iconPill} onPress={() => void handleStop()}>
          <Ionicons name="close" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.routineName} numberOfLines={1}>
            {routine?.title ?? 'Routine'}
          </Text>
          <Text style={styles.finishMeta}>Finish by {finishClock}</Text>
        </View>
        <TouchableOpacity style={styles.iconPill} onPress={() => setPeekOpen(true)}>
          <Ionicons name="list-outline" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Progress Dots */}
      <View style={styles.dotsRow}>
        {routine?.steps.map((s, idx) => {
          const done = idx < currentIdx;
          const active = idx === currentIdx;
          return (
            <View
              key={s.stepId}
              style={[
                styles.progressDot,
                done && { backgroundColor: accent, opacity: 0.7 },
                active && { backgroundColor: accent, width: 22 },
              ]}
            />
          );
        })}
      </View>

      {/* Hero SVG Countdown Ring */}
      <View style={styles.stage}>
        <View style={{ width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={RING_SIZE} height={RING_SIZE} style={{ transform: [{ rotate: '-90deg' }] }}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={hexToRgba(accent, theme.isDark ? 0.22 : 0.16)}
              strokeWidth={STROKE}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke={isOvertime ? '#E09F3E' : accent}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              fill="none"
            />
          </Svg>
          <View style={styles.ringCenter}>
            <Text style={[styles.stepCounter, { color: accent }]}>
              STEP {Math.max(1, currentIdx + 1)} OF {routine?.steps.length ?? 1}
            </Text>
            <Text style={[styles.clockText, isOvertime && { color: '#E09F3E' }]}>
              {isOvertime ? `+${formatMMSS(remainingSec)}` : formatMMSS(remainingSec)}
            </Text>
            <Text style={styles.clockLabel}>
              {isOvertime ? 'overtime' : run?.status === 'paused' ? 'paused' : 'remaining'}
            </Text>
          </View>
        </View>

        <Text style={styles.stepTitle}>{currentStep?.title ?? 'Loading...'}</Text>

        {/* Live Quick Adjust Pills (Routinery signature) */}
        <View style={styles.adjustRow}>
          <TouchableOpacity
            style={styles.adjustPill}
            onPress={() => {
              void Haptics.selectionAsync();
              setAdjustSec((v) => v - 60);
            }}
          >
            <Text style={styles.adjustText}>−1m</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.adjustPill}
            onPress={() => {
              void Haptics.selectionAsync();
              setAdjustSec((v) => v + 60);
            }}
          >
            <Text style={styles.adjustText}>+1m</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.adjustPill}
            onPress={() => {
              void Haptics.selectionAsync();
              setAdjustSec((v) => v + 300);
            }}
          >
            <Text style={styles.adjustText}>+5m</Text>
          </TouchableOpacity>
        </View>

        {/* Linked Action Pill */}
        {currentStep?.linkedAction && (
          <TouchableOpacity
            style={[styles.linkPill, { borderColor: hexToRgba(accent, 0.45), backgroundColor: hexToRgba(accent, 0.12) }]}
            onPress={() => {
              if (currentStep.linkedAction === 'start_focus') {
                router.push(`/focus/pomodoro?minutes=${Math.max(1, Math.round(currentStep.durationSeconds / 60))}&label=${encodeURIComponent(currentStep.title)}` as any);
              } else if (currentStep.linkedAction === 'activate_profile') {
                if (!isArmed) void toggleShield();
                showToast({
                  title: isArmed ? 'Shield already active' : 'Shield enabled!',
                  mood: 'protective',
                });
              } else if (currentStep.linkedAction === 'show_task') {
                router.push('/lifeos/tasks' as any);
              }
            }}
          >
            <Ionicons name="flash-outline" size={14} color={accent} />
            <Text style={[styles.linkPillText, { color: accent }]}>
              {currentStep.linkedAction === 'start_focus'
                ? 'Open Focus Timer'
                : currentStep.linkedAction === 'activate_profile'
                  ? 'Engage Shield'
                  : 'Open Tasks'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Bottom Controls + Up Next */}
      <View style={styles.bottomArea}>
        {nextStep && (
          <View style={styles.upNextPill}>
            <Text style={styles.upNextLabel}>UP NEXT</Text>
            <Text style={styles.upNextTitle} numberOfLines={1}>
              {nextStep.title} · {Math.round(nextStep.durationSeconds / 60)}m
            </Text>
          </View>
        )}

        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={styles.skipBtn}
            onPress={() => void handleAdvance('skip')}
          >
            <Ionicons name="play-skip-forward-outline" size={20} color={theme.textSecondary} />
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.pauseCircle, { backgroundColor: theme.surface, borderColor: hexToRgba(accent, 0.45) }]}
            onPress={() => void handlePauseToggle()}
          >
            <Ionicons
              name={run?.status === 'paused' ? 'play' : 'pause'}
              size={28}
              color={accent}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.doneStepBtn, { backgroundColor: accent }]}
            onPress={() => void handleAdvance('complete')}
          >
            <Text style={styles.doneStepText}>Done</Text>
            <Ionicons name="arrow-forward" size={18} color={theme.primaryText} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Step Peek Modal */}
      <Modal visible={peekOpen} transparent animationType="slide" onRequestClose={() => setPeekOpen(false)}>
        <View style={styles.sheetOverlay}>
          <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={() => setPeekOpen(false)} />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>All Steps</Text>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {routine?.steps.map((s, idx) => (
                <View
                  key={s.stepId}
                  style={[
                    styles.peekRow,
                    idx === currentIdx && { borderColor: accent, backgroundColor: hexToRgba(accent, 0.1) },
                  ]}
                >
                  <Text style={[styles.peekNum, { color: accent }]}>{idx + 1}</Text>
                  <Text style={[styles.peekTitle, idx < currentIdx && { textDecorationLine: 'line-through', opacity: 0.55 }]}>
                    {s.title}
                  </Text>
                  <Text style={styles.peekDur}>{Math.round(s.durationSeconds / 60)}m</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 10,
    },
    iconPill: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    routineName: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    finishMeta: { fontSize: 11.5, fontWeight: '600', color: theme.textMuted },
    dotsRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 6,
    },
    progressDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.cardBorder,
    },
    stage: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 22,
      gap: 18,
    },
    ringCenter: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepCounter: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
    clockText: {
      fontSize: 48,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
      color: theme.textPrimary,
      marginVertical: 2,
    },
    clockLabel: { fontSize: 12, fontWeight: '600', color: theme.textMuted },
    stepTitle: {
      fontSize: 22,
      fontWeight: '900',
      color: theme.textPrimary,
      textAlign: 'center',
    },
    adjustRow: { flexDirection: 'row', gap: 10 },
    adjustPill: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    adjustText: { fontSize: 13, fontWeight: '800', color: theme.textPrimary },
    linkPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1,
    },
    linkPillText: { fontSize: 12.5, fontWeight: '800' },
    bottomArea: { paddingHorizontal: 18, paddingBottom: 24, gap: 14 },
    upNextPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    upNextLabel: { fontSize: 9.5, fontWeight: '900', color: theme.textMuted, letterSpacing: 1 },
    upNextTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: theme.textPrimary },
    controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    skipBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    skipText: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
    pauseCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    doneStepBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 22,
      paddingVertical: 14,
      borderRadius: 999,
    },
    doneStepText: { fontSize: 14.5, fontWeight: '900', color: theme.primaryText },
    doneWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 28,
      gap: 12,
    },
    doneKicker: { fontSize: 11, fontWeight: '900', letterSpacing: 1.4 },
    doneTitle: { fontSize: 26, fontWeight: '900', color: theme.textPrimary, textAlign: 'center' },
    doneSub: { fontSize: 14, color: theme.textSecondary, textAlign: 'center', lineHeight: 20 },
    doneBtn: {
      marginTop: 10,
      paddingHorizontal: 28,
      paddingVertical: 14,
      borderRadius: 999,
    },
    doneBtnText: { fontSize: 15, fontWeight: '900', color: theme.primaryText },
    sheetOverlay: { flex: 1, justifyContent: 'flex-end' },
    sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.34)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      padding: 18,
      maxHeight: '65%',
      gap: 12,
    },
    sheetTitle: { fontSize: 17, fontWeight: '900', color: theme.textPrimary },
    peekRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    peekNum: { fontSize: 12, fontWeight: '900', width: 18 },
    peekTitle: { flex: 1, fontSize: 13.5, fontWeight: '700', color: theme.textPrimary },
    peekDur: { fontSize: 12, fontWeight: '700', color: theme.textMuted },
  });
