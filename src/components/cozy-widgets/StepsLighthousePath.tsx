import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface StepsLighthousePathProps {
  steps: number;
  goalSteps?: number;
}

export function StepsLighthousePath({
  steps,
  goalSteps = 8000,
}: StepsLighthousePathProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const pct = Math.max(0, Math.min(1, steps / Math.max(1, goalSteps)));
  const walkerX = 24 + pct * 228;
  const walkerY = 58 - Math.sin(pct * Math.PI) * 18;

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.kicker}>STEPS TO LIGHTHOUSE</Text>
          <Text style={styles.title}>
            {steps.toLocaleString()} / {goalSteps.toLocaleString()} steps
          </Text>
        </View>
        <Text style={styles.pct}>{Math.round(pct * 100)}%</Text>
      </View>

      <Svg width="100%" height={78} viewBox="0 0 290 78">
        {/* Path */}
        <Path
          d="M 24 58 Q 138 22 252 54"
          stroke={`${theme.textMuted}40`}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray="8,6"
          fill="none"
        />
        {/* Active progress trail */}
        <Path
          d={`M 24 58 Q ${(24 + walkerX) / 2} ${58 - Math.sin(pct * Math.PI) * 20} ${walkerX} ${walkerY}`}
          stroke={theme.primary}
          strokeWidth={6}
          strokeLinecap="round"
          fill="none"
        />
        {/* Lighthouse at goal */}
        <Rect x="256" y="28" width="14" height="32" rx="3" fill={theme.textPrimary} />
        <Polygon points="254,28 263,16 272,28" fill={theme.warning} />
        <Circle cx="263" cy="24" r="3" fill="#FFF" />
        {/* Kage walker marker */}
        <Circle cx={walkerX} cy={walkerY} r={10} fill={theme.primary} />
        <Circle cx={walkerX} cy={walkerY} r={4} fill={theme.primaryText} />
      </Svg>

      <Text style={styles.hint}>
        {pct >= 1 ? 'Flag reached! Kage made it to the lighthouse!' : 'Keep walking — Kage gets closer with every step.'}
      </Text>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 14, marginBottom: 12 },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    title: { fontSize: 16, fontWeight: '800', color: theme.textPrimary, marginTop: 2 },
    pct: { fontSize: 15, fontWeight: '900', color: theme.primary },
    hint: { fontSize: 11.5, color: theme.textSecondary, marginTop: 2 },
  });
