import React, { useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNinjaTheme } from '../../context/theme-context';

interface InlineGateUnlockPanelProps {
  appName: string;
  packageName: string;
  onUnlock5Min: (pkg: string, methodLabel: string) => void;
  onOpenConfig: () => void;
}

type ActiveGateMode = 'menu' | 'breath' | 'math' | 'intention' | 'pushups' | 'focus2m';

export function InlineGateUnlockPanel({
  appName,
  packageName,
  onUnlock5Min,
  onOpenConfig,
}: InlineGateUnlockPanelProps) {
  const { theme } = useNinjaTheme();
  const [mode, setMode] = useState<ActiveGateMode>('menu');
  const [breathSec, setBreathSec] = useState(12);
  const [focusSec, setFocusSec] = useState(120);
  const [pushups, setPushups] = useState(0);
  const [intention, setIntention] = useState('');
  const [mathError, setMathError] = useState(false);

  const mathProblem = useMemo(() => {
    const a = 12 + (packageName.length % 17);
    const b = 15 + (appName.length % 19);
    const ans = a + b;
    const opts = [ans - 3, ans, ans + 4];
    return { prompt: `${a} + ${b} = ?`, ans, opts };
  }, [appName.length, packageName.length]);

  useEffect(() => {
    if (mode !== 'breath') return;
    if (breathSec <= 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onUnlock5Min(packageName, 'Zen Breathwork');
      return;
    }
    const id = setTimeout(() => setBreathSec((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [breathSec, mode, onUnlock5Min, packageName]);

  useEffect(() => {
    if (mode !== 'focus2m') return;
    if (focusSec <= 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onUnlock5Min(packageName, '2-Min Focus');
      return;
    }
    const id = setTimeout(() => setFocusSec((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [focusSec, mode, onUnlock5Min, packageName]);

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: theme.surface,
          borderColor: theme.cardBorder,
        },
      ]}
    >
      <View style={styles.panelHeader}>
        <Text style={[styles.panelTitle, { color: theme.textPrimary }]}>
          Unlock {appName} for 5 min
        </Text>
        <TouchableOpacity
          onPress={onOpenConfig}
          style={[styles.configPill, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
        >
          <MaterialCommunityIcons name="tune-variant" size={13} color={theme.primary} />
          <Text style={[styles.configText, { color: theme.primary }]}>Limits</Text>
        </TouchableOpacity>
      </View>

      {mode === 'menu' ? (
        <>
          <Text style={[styles.groupLabel, { color: theme.textMuted }]}>UNLOCK CHALLENGES</Text>
          <View style={styles.chipRow}>
            <TouchableOpacity
              style={[styles.gateChip, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}
              onPress={() => {
                setBreathSec(12);
                setMode('breath');
              }}
            >
              <Text style={[styles.gateChipText, { color: theme.primary }]}>Zen Breathwork</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.gateChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
              onPress={() => {
                setMathError(false);
                setMode('math');
              }}
            >
              <Text style={[styles.gateChipText, { color: theme.textPrimary }]}>Math Sprint</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.gateChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
              onPress={() => setMode('intention')}
            >
              <Text style={[styles.gateChipText, { color: theme.textPrimary }]}>Intention</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.groupLabel, { color: theme.textMuted, marginTop: 8 }]}>
            LIFEOS QUICK UNLOCKS (5 MIN)
          </Text>
          <View style={styles.chipRow}>
            <TouchableOpacity
              style={[styles.gateChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
              onPress={() => {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onUnlock5Min(packageName, 'Drink Water');
              }}
            >
              <Text style={[styles.gateChipText, { color: theme.textPrimary }]}>Drink water</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.gateChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
              onPress={() => {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onUnlock5Min(packageName, 'Complete 1 Task');
              }}
            >
              <Text style={[styles.gateChipText, { color: theme.textPrimary }]}>Complete 1 task</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.gateChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
              onPress={() => {
                setPushups(0);
                setMode('pushups');
              }}
            >
              <Text style={[styles.gateChipText, { color: theme.textPrimary }]}>10 push-ups</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.gateChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
              onPress={() => {
                setFocusSec(120);
                setMode('focus2m');
              }}
            >
              <Text style={[styles.gateChipText, { color: theme.textPrimary }]}>2 min focus</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : null}

      {mode === 'breath' ? (
        <View style={styles.activeBox}>
          <Text style={[styles.activeTitle, { color: theme.primary }]}>
            {breathSec > 8 ? 'Inhale deeply...' : breathSec > 4 ? 'Hold gently...' : 'Exhale slowly...'}
          </Text>
          <Text style={[styles.timerText, { color: theme.textPrimary }]}>{breathSec}s</Text>
          <TouchableOpacity onPress={() => setMode('menu')}>
            <Text style={[styles.cancelText, { color: theme.textMuted }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {mode === 'math' ? (
        <View style={styles.activeBox}>
          <Text style={[styles.activeTitle, { color: theme.textPrimary }]}>
            Solve: {mathProblem.prompt}
          </Text>
          <View style={styles.chipRow}>
            {mathProblem.opts.map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[styles.gateChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}
                onPress={() => {
                  if (opt === mathProblem.ans) {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    onUnlock5Min(packageName, 'Math Sprint');
                  } else {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                    setMathError(true);
                  }
                }}
              >
                <Text style={[styles.gateChipText, { color: theme.textPrimary }]}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {mathError ? (
            <Text style={[styles.errorText, { color: theme.danger }]}>Try again</Text>
          ) : null}
          <TouchableOpacity onPress={() => setMode('menu')}>
            <Text style={[styles.cancelText, { color: theme.textMuted }]}>Back</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {mode === 'intention' ? (
        <View style={styles.activeBox}>
          <Text style={[styles.activeTitle, { color: theme.textPrimary }]}>
            What is your intention for {appName}?
          </Text>
          <TextInput
            value={intention}
            onChangeText={setIntention}
            placeholder="e.g. Reply to urgent message (min 5 chars)"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                color: theme.textPrimary,
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.cardBorder,
              },
            ]}
          />
          <View style={styles.chipRow}>
            <TouchableOpacity
              style={[
                styles.gateChip,
                {
                  backgroundColor: intention.trim().length >= 5 ? theme.primary : theme.surfaceElevated,
                  borderColor: theme.primary,
                },
              ]}
              onPress={() => {
                if (intention.trim().length >= 5) {
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  onUnlock5Min(packageName, 'Intention Reflection');
                }
              }}
            >
              <Text
                style={[
                  styles.gateChipText,
                  { color: intention.trim().length >= 5 ? theme.primaryText : theme.textMuted },
                ]}
              >
                Unlock 5m
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setMode('menu')}>
              <Text style={[styles.cancelText, { color: theme.textMuted }]}>Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {mode === 'pushups' ? (
        <View style={styles.activeBox}>
          <Text style={[styles.activeTitle, { color: theme.textPrimary }]}>
            Push-ups: {pushups} / 10
          </Text>
          <TouchableOpacity
            style={[styles.gateChip, { backgroundColor: theme.primary, borderColor: theme.primary }]}
            onPress={() => {
              const next = pushups + 1;
              setPushups(next);
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (next >= 10) {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                onUnlock5Min(packageName, '10 Push-ups');
              }
            }}
          >
            <Text style={[styles.gateChipText, { color: theme.primaryText }]}>
              Tap Each Rep (+1)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setMode('menu')}>
            <Text style={[styles.cancelText, { color: theme.textMuted }]}>Back</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {mode === 'focus2m' ? (
        <View style={styles.activeBox}>
          <Text style={[styles.activeTitle, { color: theme.primary }]}>
            Stay centered for 2 minutes
          </Text>
          <Text style={[styles.timerText, { color: theme.textPrimary }]}>
            {formatClock(focusSec)}
          </Text>
          <TouchableOpacity onPress={() => setMode('menu')}>
            <Text style={[styles.cancelText, { color: theme.textMuted }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginTop: 8,
    marginBottom: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  panelTitle: { fontSize: 13.5, fontWeight: '800' },
  configPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  configText: { fontSize: 11, fontWeight: '800' },
  groupLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  gateChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  gateChipText: { fontSize: 12, fontWeight: '700' },
  activeBox: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  activeTitle: { fontSize: 13.5, fontWeight: '800', textAlign: 'center' },
  timerText: { fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  cancelText: { fontSize: 12, fontWeight: '700', paddingVertical: 4 },
  errorText: { fontSize: 11.5, fontWeight: '700' },
  input: {
    width: '100%',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
});
