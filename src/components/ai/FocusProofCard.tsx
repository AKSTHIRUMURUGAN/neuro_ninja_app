import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import { getCozyCardStyle } from '../ui/CozyGlassKit';
import type { NinjaThemeTokens } from '../../constants/theme';

interface FocusProofSegment {
  minuteLabel: string;
  focusPct: number; // 0..100
  unlocked?: boolean;
}

interface FocusProofCardProps {
  segments: FocusProofSegment[];
  sessionTitle?: string;
}

export function FocusProofCard({
  segments,
  sessionTitle = 'Last Focus Session',
}: FocusProofCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { language } = usePersonalityLanguage();

  const caption =
    language === 'tanglish'
      ? 'Inga dhaan break aachu bro.'
      : language === 'ta'
        ? 'இங்க தான் கவனம் உடைஞ்சது.'
        : 'Right here is where focus broke.';

  return (
    <View style={[getCozyCardStyle(theme), styles.card]}>
      <View style={styles.headerRow}>
        <Text style={styles.kicker}>FOCUS PROOF · {sessionTitle.toUpperCase()}</Text>
        <Ionicons name="analytics-outline" size={16} color={theme.primary} />
      </View>

      <View style={styles.chartRow}>
        {segments.map((seg, idx) => (
          <View key={`${seg.minuteLabel}_${idx}`} style={styles.barCol}>
            {seg.unlocked && (
              <Ionicons
                name="lock-open"
                size={11}
                color={theme.warning}
                style={{ marginBottom: 2 }}
              />
            )}
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    height: `${Math.max(10, Math.min(100, seg.focusPct))}%`,
                    backgroundColor: seg.unlocked ? theme.warning : theme.primary,
                  },
                ]}
              />
            </View>
            <Text style={styles.tickLabel}>{seg.minuteLabel}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.caption}>{caption}</Text>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: { padding: 14, marginVertical: 8 },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7, color: theme.primary },
    chartRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      height: 82,
      gap: 6,
      marginBottom: 8,
    },
    barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
    barTrack: {
      width: '100%',
      flex: 1,
      borderRadius: 6,
      backgroundColor: `${theme.bg}`,
      justifyContent: 'flex-end',
      overflow: 'hidden',
    },
    barFill: { width: '100%', borderRadius: 6 },
    tickLabel: { fontSize: 9.5, fontWeight: '700', color: theme.textMuted, marginTop: 4 },
    caption: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
  });
