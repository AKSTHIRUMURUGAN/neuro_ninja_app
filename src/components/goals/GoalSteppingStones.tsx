import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme } from '../../context/theme-context';

interface GoalSteppingStonesProps {
  progress: number; // 0..100
}

const STONES = [25, 50, 75, 100] as const;

export function GoalSteppingStones({ progress }: GoalSteppingStonesProps) {
  const { theme } = useNinjaTheme();
  const clamped = Math.max(0, Math.min(100, progress));
  const activeIdx = STONES.findIndex((s) => clamped < s);
  const kageIdx = activeIdx === -1 ? STONES.length - 1 : activeIdx;

  return (
    <View style={styles.row}>
      {STONES.map((pct, idx) => {
        const done = clamped >= pct;
        const isCurrent = idx === kageIdx;
        return (
          <React.Fragment key={pct}>
            <View style={styles.stoneCol}>
              {isCurrent ? (
                <Image
                  source={resolveMascotSource(done ? 'celebrating' : 'idle', 24)}
                  style={styles.miniKage}
                  contentFit="contain"
                />
              ) : (
                <View style={styles.kageSpacer} />
              )}
              <View
                style={[
                  styles.stone,
                  {
                    backgroundColor: done ? theme.primary : theme.surface,
                    borderColor: done || isCurrent ? theme.primary : theme.cardBorder,
                  },
                ]}
              >
                <Text style={[styles.stoneText, { color: done ? theme.primaryText : theme.textMuted }]}>
                  {pct}%
                </Text>
              </View>
            </View>
            {idx < STONES.length - 1 ? (
              <View
                style={[
                  styles.connector,
                  { backgroundColor: clamped >= STONES[idx] ? theme.primary : theme.cardBorder },
                ]}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8, marginBottom: 4 },
  stoneCol: { alignItems: 'center', gap: 2 },
  miniKage: { width: 20, height: 20 },
  kageSpacer: { height: 20 },
  stone: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  stoneText: { fontSize: 9.5, fontWeight: '800' },
  connector: { flex: 1, height: 2, marginBottom: 9, marginHorizontal: 2, borderRadius: 1 },
});
