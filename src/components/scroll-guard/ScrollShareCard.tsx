import React, { useState } from 'react';
import {
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource } from '../../constants/mascots';
import {
  buildScrollShareCaption,
  type ScrollRangeStats,
} from '../../services/doomscroll/scroll-analytics-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

type CardThemeId = 'dark' | 'mint' | 'clay';

const CARD_THEMES: Record<
  CardThemeId,
  { label: string; bg: string; accent: string; text: string; sub: string; border: string }
> = {
  dark: {
    label: 'Dojo Dark',
    bg: '#0C1220',
    accent: '#10B981',
    text: '#F8FAFC',
    sub: '#94A3B8',
    border: 'rgba(16, 185, 129, 0.45)',
  },
  mint: {
    label: 'Calm Mint',
    bg: '#EAF7F1',
    accent: '#059669',
    text: '#0E2921',
    sub: '#3A6355',
    border: 'rgba(5, 150, 105, 0.35)',
  },
  clay: {
    label: 'Warm Clay',
    bg: '#FAF0E6',
    accent: '#D97742',
    text: '#3A251B',
    sub: '#7B5B4A',
    border: 'rgba(217, 119, 66, 0.35)',
  },
};

interface ScrollShareCardProps {
  stats: ScrollRangeStats | null;
}

export function ScrollShareCard({ stats }: ScrollShareCardProps) {
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const [cardTheme, setCardTheme] = useState<CardThemeId>('dark');
  const pal = CARD_THEMES[cardTheme];

  const periodTitle =
    stats?.range === 'day'
      ? 'Today'
      : stats?.range === 'week'
        ? 'This Week'
        : 'This Month';

  const handleShare = async () => {
    if (!stats) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await Share.share({ message: buildScrollShareCaption(stats) });
    } catch {
      // dismissed
    }
  };

  const handleCopy = async () => {
    if (!stats) return;
    await Clipboard.setStringAsync(buildScrollShareCaption(stats));
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      title: 'Caption Copied',
      message: 'Ready to paste on IG Story, X, or WhatsApp.',
      type: 'success',
      icon: 'content-copy',
    });
  };

  return (
    <View style={styles.wrap}>
      {/* Theme Pills */}
      <View style={styles.themeRow}>
        {(['dark', 'mint', 'clay'] as const).map((id) => {
          const active = cardTheme === id;
          return (
            <TouchableOpacity
              key={id}
              style={[
                styles.themePill,
                active && { borderColor: CARD_THEMES[id].accent },
              ]}
              onPress={() => {
                void Haptics.selectionAsync();
                setCardTheme(id);
              }}
            >
              <View style={[styles.swatch, { backgroundColor: CARD_THEMES[id].bg, borderColor: CARD_THEMES[id].accent }]} />
              <Text style={styles.themeText}>{CARD_THEMES[id].label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Cozy Shareable Card Preview */}
      <View style={[styles.card, { backgroundColor: pal.bg, borderColor: pal.border }]}>
        <Text style={[styles.cardKicker, { color: pal.accent }]}>
          SCROLL GUARD · {periodTitle.toUpperCase()}
        </Text>
        <Image
          source={resolveMascotSource('kaval', 96)}
          style={styles.mascot}
          contentFit="contain"
        />
        <Text style={[styles.heroNum, { color: pal.text }]}>
          {stats?.timeReclaimedMinutes ?? 0}m reclaimed
        </Text>
        <Text style={[styles.heroSub, { color: pal.sub }]}>
          Mindful scrolling protected by Kaval
        </Text>

        <View style={styles.miniGrid}>
          <View style={styles.miniBox}>
            <Text style={[styles.miniVal, { color: pal.text }]}>{stats?.totalReels ?? 0}</Text>
            <Text style={[styles.miniLbl, { color: pal.sub }]}>Reels/Shorts</Text>
          </View>
          <View style={styles.miniBox}>
            <Text style={[styles.miniVal, { color: pal.accent }]}>{stats?.calmStreakDays ?? 0}d</Text>
            <Text style={[styles.miniLbl, { color: pal.sub }]}>Calm Streak</Text>
          </View>
          <View style={styles.miniBox}>
            <Text style={[styles.miniVal, { color: pal.text }]}>{stats?.avgBrainScore ?? 100}%</Text>
            <Text style={[styles.miniLbl, { color: pal.sub }]}>Focus Score</Text>
          </View>
        </View>

        <Text style={[styles.brandFoot, { color: pal.sub }]}>
          Guarded locally with NeuroNinja
        </Text>
      </View>

      {/* Actions */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[styles.shareBtn, { backgroundColor: pal.accent }]}
          onPress={() => void handleShare()}
        >
          <Ionicons name="share-social-outline" size={17} color="#06120E" />
          <Text style={styles.shareText}>Share Report</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.copyBtn} onPress={() => void handleCopy()}>
          <Ionicons name="copy-outline" size={17} color={styles.copyText.color} />
          <Text style={styles.copyText}>Copy</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    wrap: { gap: 14 },
    themeRow: { flexDirection: 'row', gap: 8 },
    themePill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
    },
    swatch: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
    themeText: { fontSize: 11.5, fontWeight: '700', color: theme.textPrimary },
    card: {
      borderRadius: 28,
      borderWidth: 1.8,
      paddingVertical: 26,
      paddingHorizontal: 20,
      alignItems: 'center',
      gap: 8,
    },
    cardKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
    mascot: { width: 96, height: 96, marginVertical: 4 },
    heroNum: { fontSize: 30, fontWeight: '900', letterSpacing: -0.6 },
    heroSub: { fontSize: 13, fontWeight: '600' },
    miniGrid: {
      flexDirection: 'row',
      width: '100%',
      marginTop: 12,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor: 'rgba(148, 163, 184, 0.22)',
      justifyContent: 'space-around',
    },
    miniBox: { alignItems: 'center', gap: 2 },
    miniVal: { fontSize: 18, fontWeight: '800' },
    miniLbl: { fontSize: 11, fontWeight: '600' },
    brandFoot: { fontSize: 11, fontWeight: '700', marginTop: 10, letterSpacing: 0.4 },
    actionsRow: { flexDirection: 'row', gap: 10 },
    shareBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 14,
      borderRadius: 18,
    },
    shareText: { fontSize: 14.5, fontWeight: '800', color: '#06120E' },
    copyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 18,
      borderRadius: 18,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    copyText: { fontSize: 13.5, fontWeight: '700', color: theme.textPrimary },
  });
