import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface MountainGoalCardProps {
  title: string;
  whyText?: string;
  progress: number; // 0..100
}

export function MountainGoalCard({ title, whyText, progress }: MountainGoalCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  const t = pct / 100;
  // Climb along left slope from (30, 92) to peak (145, 22)
  const kageX = 30 + t * 115;
  const kageY = 92 - t * 70;

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.kicker}>CLIMB YOUR GOAL</Text>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {whyText ? (
            <Text style={styles.why} numberOfLines={1}>{whyText}</Text>
          ) : null}
        </View>
        <Text style={styles.pctBadge}>{pct}%</Text>
      </View>

      <Svg width="100%" height={104} viewBox="0 0 290 104">
        {/* Background peak */}
        <Polygon points="120,96 205,36 278,96" fill={`${theme.accent}35`} />
        {/* Main mountain */}
        <Polygon points="16,96 145,18 242,96" fill={`${theme.primary}38`} />
        {/* Snow cap */}
        <Polygon points="118,35 145,18 168,36 145,30" fill="#FFFFFF" opacity={0.7} />
        {/* Flag at summit */}
        <Line x1="145" y1="18" x2="145" y2="2" stroke={theme.textPrimary} strokeWidth={2.5} />
        <Polygon points="145,2 165,8 145,14" fill={theme.warning} />
        {/* Climber dot (Kage) */}
        <Circle cx={kageX} cy={kageY} r={8.5} fill={theme.primary} />
        <Circle cx={kageX} cy={kageY} r={3.5} fill={theme.primaryText} />
      </Svg>

      <Text style={styles.foot}>{pct}% of the way to the summit flag</Text>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 14, marginBottom: 12 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    title: { fontSize: 16, fontWeight: '800', color: theme.textPrimary, marginTop: 2 },
    why: { fontSize: 12, fontStyle: 'italic', color: theme.textSecondary, marginTop: 1 },
    pctBadge: { fontSize: 18, fontWeight: '900', color: theme.primary },
    foot: { fontSize: 11.5, fontWeight: '700', color: theme.textSecondary, textAlign: 'center', marginTop: 2 },
  });
