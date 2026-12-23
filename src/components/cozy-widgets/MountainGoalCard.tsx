import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';

interface MountainGoalCardProps {
  title: string;
  whyText?: string;
  progress: number; // 0..100
  daysLeft?: number | null;
  paceLabel?: string;
  paceColor?: string;
  milestoneCount?: number;
  onPress?: () => void;
}

export function MountainGoalCard({
  title,
  whyText,
  progress,
  daysLeft,
  paceLabel,
  paceColor,
  milestoneCount = 0,
  onPress,
}: MountainGoalCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  const t = pct / 100;
  // Climb along left slope from (28, 92) to peak (145, 22)
  const kageX = 28 + t * 117;
  const kageY = 92 - t * 70;

  const pipCount = Math.min(6, Math.max(0, milestoneCount));
  const pipColor = paceColor ?? theme.primary;

  const Content = (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <View style={styles.kickerRow}>
            <Text style={styles.kicker}>MOUNTAIN BOSS</Text>
            {paceLabel ? (
              <View
                style={[
                  styles.pacePill,
                  { backgroundColor: hexToRgba(pipColor, theme.isDark ? 0.22 : 0.14) },
                ]}
              >
                <Text style={[styles.paceText, { color: pipColor }]}>{paceLabel}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {whyText ? (
            <Text style={styles.why} numberOfLines={1}>
              &ldquo;{whyText}&rdquo;
            </Text>
          ) : null}
        </View>
        <View style={styles.pctWrap}>
          <Text style={styles.pctBadge}>{pct}%</Text>
          {daysLeft !== null && daysLeft !== undefined ? (
            <Text style={styles.daysLbl}>{daysLeft}d left</Text>
          ) : null}
        </View>
      </View>

      <View style={styles.sceneWrap}>
        <Svg width="100%" height={108} viewBox="0 0 290 108">
          <Polygon points="122,98 208,36 280,98" fill={hexToRgba(theme.accent, 0.22)} />
          <Polygon points="14,98 145,18 244,98" fill={hexToRgba(theme.primary, 0.24)} />
          <Polygon points="118,35 145,18 168,36 145,30" fill="#FFFFFF" opacity={0.78} />
          <Line x1="145" y1="18" x2="145" y2="2" stroke={theme.textPrimary} strokeWidth={2.5} />
          <Polygon points="145,2 167,8 145,14" fill="#E09F3E" />

          {/* Milestone pips along the climbing path */}
          {pipCount > 0 &&
            Array.from({ length: pipCount }, (_, i) => {
              const frac = (i + 1) / (pipCount + 1);
              const px = 28 + frac * 117;
              const py = 92 - frac * 70;
              const reached = pct >= Math.round(frac * 100);
              return (
                <Circle
                  key={i}
                  cx={px}
                  cy={py}
                  r={3.5}
                  fill={reached ? theme.primary : theme.surface}
                  stroke={theme.primary}
                  strokeWidth={1.4}
                />
              );
            })}
        </Svg>

        {/* Real clay Kage climber anchored cleanly on the slope */}
        <Image
          source={resolveMascotSource(pct >= 100 ? 'celebrating' : 'determined', 36)}
          style={[
            styles.climberImg,
            {
              left: `${(kageX / 290) * 100}%`,
              top: `${(kageY / 108) * 100}%`,
            },
          ]}
          contentFit="contain"
        />
      </View>

      <Text style={styles.foot}>
        {pct >= 100
          ? 'Summit reached! You crushed this goal!'
          : `${pct}% of the way to the summit flag`}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.9} onPress={onPress}>
        {Content}
      </TouchableOpacity>
    );
  }
  return Content;
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 14, marginBottom: 10 },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    kicker: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.9, color: theme.primary },
    pacePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    paceText: { fontSize: 9.5, fontWeight: '800' },
    title: { fontSize: 16.5, fontWeight: '900', color: theme.textPrimary, marginTop: 2 },
    why: { fontSize: 12, fontStyle: 'italic', color: theme.textSecondary, marginTop: 1 },
    pctWrap: { alignItems: 'flex-end' },
    pctBadge: { fontSize: 20, fontWeight: '900', color: theme.primary },
    daysLbl: { fontSize: 10.5, fontWeight: '700', color: theme.textMuted },
    sceneWrap: { position: 'relative', height: 108, justifyContent: 'center' },
    climberImg: {
      position: 'absolute',
      width: 34,
      height: 34,
      marginLeft: -17,
      marginTop: -24,
    },
    foot: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textSecondary,
      textAlign: 'center',
      marginTop: 2,
    },
  });
