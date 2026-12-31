import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CuteIcon } from '../ui/CuteIcon';
import { womensHealthEngine } from '../../services/body/womens-health-engine';
import { useNinjaTheme } from '../../context/theme-context';
import { getCyclePalette } from './cycle-theme';

export function CycleInsightsCard() {
  const { theme } = useNinjaTheme();
  const c = getCyclePalette(theme);
  const [history, setHistory] = useState<{
    cyclesCount: number;
    avgCycleLength: number;
    avgPeriodLength: number;
    minCycle: number;
    maxCycle: number;
    variation: number;
    isIrregular: boolean;
  } | null>(null);
  const [patterns, setPatterns] = useState<{ symptom: string; count: number; tip: string }[]>([]);

  useEffect(() => {
    void Promise.all([
      womensHealthEngine.getCycleHistoryAndStats(),
      womensHealthEngine.getSymptomPatterns(),
    ]).then(([h, p]) => {
      setHistory(h);
      setPatterns(p);
    });
  }, []);

  if (!history) return null;

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.topRow}>
        <Text style={[styles.title, { color: c.ink }]}>Cycle Insights &amp; Patterns</Text>
        <View
          style={[
            styles.regBadge,
            {
              backgroundColor: history.isIrregular ? '#FFE8D1' : '#E2F5E9',
            },
          ]}
        >
          <Text
            style={[
              styles.regText,
              { color: history.isIrregular ? '#D46E2A' : '#2B9B64' },
            ]}
          >
            {history.isIrregular ? 'Variable' : 'Regular'}
          </Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: theme.isDark ? theme.surface : '#FFF8F0', borderColor: c.border }]}>
          <Text style={[styles.statVal, { color: c.ink }]}>{history.avgCycleLength}d</Text>
          <Text style={[styles.statLbl, { color: c.muted }]}>Avg Cycle</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: theme.isDark ? theme.surface : '#FFF8F0', borderColor: c.border }]}>
          <Text style={[styles.statVal, { color: c.ink }]}>{history.avgPeriodLength}d</Text>
          <Text style={[styles.statLbl, { color: c.muted }]}>Avg Period</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: theme.isDark ? theme.surface : '#FFF8F0', borderColor: c.border }]}>
          <Text style={[styles.statVal, { color: c.ink }]}>±{Math.round(history.variation / 2)}d</Text>
          <Text style={[styles.statLbl, { color: c.muted }]}>Variation</Text>
        </View>
      </View>

      {patterns.length > 0 ? (
        <View style={{ gap: 6 }}>
          {patterns.map((p) => (
            <View
              key={p.symptom}
              style={[
                styles.patternRow,
                { backgroundColor: theme.isDark ? theme.surface : '#FFFBF6', borderColor: c.border },
              ]}
            >
              <CuteIcon name="sparkle" size={15} color="#E06478" accentColor="#FDE047" animated />
              <View style={{ flex: 1 }}>
                <Text style={[styles.pTitle, { color: c.ink }]}>
                  {p.symptom.charAt(0).toUpperCase() + p.symptom.slice(1)} · {p.count}x logged
                </Text>
                <Text style={[styles.pTip, { color: c.muted }]}>{p.tip}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[styles.emptyText, { color: c.muted }]}>
          Keep logging symptoms for personalized Flo &amp; Clue style cycle insights.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 11,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 16, fontWeight: '800' },
  regBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  regText: { fontSize: 10.5, fontWeight: '800' },
  statsRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  statVal: { fontSize: 17, fontWeight: '900' },
  statLbl: { fontSize: 10, fontWeight: '700' },
  patternRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  pTitle: { fontSize: 12.5, fontWeight: '800' },
  pTip: { fontSize: 11, lineHeight: 15 },
  emptyText: { fontSize: 12, fontStyle: 'italic' },
});
