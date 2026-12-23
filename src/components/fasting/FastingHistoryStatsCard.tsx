import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNinjaTheme } from '../../context/theme-context';
import type { FastingSession } from '../../services/body/body-types';
import { getFastingPalette } from './fasting-theme';

interface FastingHistoryStatsCardProps {
  stats: {
    totalCompleted: number;
    currentStreak: number;
    avgHours: number;
    longestHours: number;
    last7Days: { label: string; hours: number }[];
  };
  history: FastingSession[];
}

export function FastingHistoryStatsCard({ stats, history }: FastingHistoryStatsCardProps) {
  const { theme } = useNinjaTheme();
  const c = getFastingPalette(theme);
  const maxBar = Math.max(16, ...stats.last7Days.map((d) => d.hours));

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.heading, { color: c.ink }]}>Fasting Streaks &amp; History</Text>

      <View style={styles.statRow}>
        {[
          { label: 'Streak', val: `${stats.currentStreak}d` },
          { label: 'Avg Fast', val: `${stats.avgHours}h` },
          { label: 'Longest', val: `${stats.longestHours}h` },
          { label: 'Done', val: `${stats.totalCompleted}` },
        ].map((st) => (
          <View
            key={st.label}
            style={[
              styles.statBox,
              { backgroundColor: theme.isDark ? theme.surface : '#FFFBF6', borderColor: c.border },
            ]}
          >
            <Text style={[styles.statVal, { color: c.ink }]}>{st.val}</Text>
            <Text style={[styles.statLbl, { color: c.muted }]}>{st.label}</Text>
          </View>
        ))}
      </View>

      {/* 7-Day Bar Chart */}
      <View style={styles.barsRow}>
        {stats.last7Days.map((d, idx) => {
          const hPct = Math.max(6, Math.round((d.hours / maxBar) * 100));
          return (
            <View key={`${d.label}_${idx}`} style={styles.barCol}>
              <View style={[styles.barTrack, { backgroundColor: theme.isDark ? theme.surface : '#E8F4EF' }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${hPct}%`,
                      backgroundColor: d.hours > 0 ? '#14B8A6' : 'transparent',
                    },
                  ]}
                />
              </View>
              <Text style={[styles.barDay, { color: c.muted }]}>{d.label}</Text>
            </View>
          );
        })}
      </View>

      {history.length === 0 ? (
        <Text style={[styles.empty, { color: c.muted }]}>
          Complete your first fast to start tracking history &amp; streaks.
        </Text>
      ) : (
        <View style={{ gap: 6 }}>
          {history.slice(0, 5).map((s) => {
            const hrs = s.endTime
              ? ((new Date(s.endTime).getTime() - new Date(s.startTime).getTime()) / 3600_000).toFixed(1)
              : '0.0';
            return (
              <View
                key={s.sessionId}
                style={[
                  styles.histRow,
                  { backgroundColor: theme.isDark ? theme.surface : '#FFFBF6', borderColor: c.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.histTitle, { color: c.ink }]}>
                    {s.protocol} · {hrs} hrs
                    {s.mood ? ` · ${s.mood}` : ''}
                  </Text>
                  <Text style={[styles.histSub, { color: c.muted }]}>
                    {(s.endTime || s.startTime).slice(0, 10)}
                    {s.notes ? ` — ${s.notes}` : ''}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.histBadge,
                    { color: s.status === 'completed' ? '#10B981' : '#F59E0B' },
                  ]}
                >
                  {s.status === 'completed' ? 'DONE' : 'ENDED'}
                </Text>
              </View>
            );
          })}
        </View>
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
  heading: { fontSize: 16.5, fontWeight: '900' },
  statRow: { flexDirection: 'row', gap: 7 },
  statBox: {
    flex: 1,
    borderRadius: 15,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: 'center',
    gap: 1,
  },
  statVal: { fontSize: 15.5, fontWeight: '900' },
  statLbl: { fontSize: 9.5, fontWeight: '700' },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 62,
    paddingHorizontal: 4,
    gap: 6,
  },
  barCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  barTrack: {
    flex: 1,
    width: '68%',
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: { width: '100%', borderRadius: 6 },
  barDay: { fontSize: 10, fontWeight: '800' },
  empty: { fontSize: 12, fontStyle: 'italic' },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  histTitle: { fontSize: 12.5, fontWeight: '800' },
  histSub: { fontSize: 11 },
  histBadge: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.7 },
});
