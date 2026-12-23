import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme } from '../../context/theme-context';
import { AUTOPHAGY_STAGES, getFastingPalette } from './fasting-theme';

interface AutophagyStageTimelineProps {
  elapsedHours: number;
  isActive: boolean;
}

export function AutophagyStageTimeline({
  elapsedHours,
  isActive,
}: AutophagyStageTimelineProps) {
  const { theme } = useNinjaTheme();
  const c = getFastingPalette(theme);

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.heading, { color: c.ink }]}>Biological Autophagy Stages</Text>

      <View style={{ gap: 9 }}>
        {AUTOPHAGY_STAGES.map((stage) => {
          const completed = isActive && elapsedHours >= stage.maxHours;
          const active =
            isActive && elapsedHours >= stage.minHours && elapsedHours < stage.maxHours;
          const locked = !completed && !active;

          return (
            <View
              key={stage.id}
              style={[
                styles.stageRow,
                {
                  backgroundColor: active
                    ? `${stage.accent}18`
                    : theme.isDark
                      ? theme.surface
                      : '#FFFBF6',
                  borderColor: active ? stage.accent : c.border,
                  opacity: completed ? 0.72 : locked && isActive ? 0.62 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: `${stage.accent}22` },
                ]}
              >
                <Ionicons name={stage.icon} size={18} color={stage.accent} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: c.ink }]}>
                  {stage.rangeLabel}: {stage.title}
                </Text>
                <Text style={[styles.sub, { color: c.muted }]}>{stage.subtitle}</Text>
              </View>

              {completed ? (
                <Ionicons name="checkmark-circle" size={20} color="#10B981" />
              ) : active ? (
                <View style={[styles.livePill, { backgroundColor: stage.accent }]}>
                  <Text style={styles.liveText}>NOW</Text>
                </View>
              ) : (
                <Ionicons name="lock-closed-outline" size={16} color={c.muted} />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 11,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  heading: { fontSize: 17, fontWeight: '900' },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 14, fontWeight: '800' },
  sub: { fontSize: 12, lineHeight: 16, marginTop: 1 },
  livePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  liveText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.7 },
});
