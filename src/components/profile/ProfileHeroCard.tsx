import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { PlayerRpgState } from '../../services/gamification/gamification-types';
import type { CloudUserProfile } from '../../services/sync/sync-engine';
import { NINJA_ANIMATIONS } from '../../assets/game-asset-registry';

export const PROFILE_AVATAR_OPTIONS = [
  { id: 'google_photo', label: 'Google Photo', source: null as any },
  { id: 'ninja_master', label: 'Shadow Shinobi', source: NINJA_ANIMATIONS.master },
  {
    id: 'ninja_avatar',
    label: 'Dojo Ronin',
    source: require('../../../assets/game/characters/ninja_avatar.png'),
  },
  {
    id: 'wpn_golden',
    label: 'Golden Blade',
    source: require('../../../assets/game/v2/weapons/wpn_golden_katana_sparkle.png'),
  },
  {
    id: 'wpn_dragon',
    label: 'Dragon Spirit',
    source: require('../../../assets/game/v2/weapons/wpn_dragon_katana.png'),
  },
];

interface ProfileHeroCardProps {
  player: PlayerRpgState | null;
  authUser: CloudUserProfile | null;
  ninjaTag: string;
  streakDays: number;
  onEditPress: () => void;
  onCopyTag: () => void;
  onGuestPress: () => void;
}

export function ProfileHeroCard({
  player,
  authUser,
  ninjaTag,
  streakDays,
  onEditPress,
  onCopyTag,
  onGuestPress,
}: ProfileHeroCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const selectedAvatarId = player?.customAvatar || (authUser?.photoURL ? 'google_photo' : 'ninja_master');
  const useGooglePhoto =
    selectedAvatarId === 'google_photo' && Boolean(authUser?.photoURL);
  const localOption =
    PROFILE_AVATAR_OPTIONS.find((a) => a.id === selectedAvatarId && a.source) ??
    PROFILE_AVATAR_OPTIONS[1];

  const displayName =
    player?.customName?.trim() || authUser?.name?.trim() || 'Shadow Disciple';
  const hpCurrent = player?.currentHp ?? 100;
  const hpMax = Math.max(1, player?.maxHp ?? 100);
  const hpPct = Math.min(100, Math.round((hpCurrent / hpMax) * 100));

  const xpCurrent = player?.currentXp ?? 0;
  const xpNext = Math.max(1, player?.xpToNextLevel ?? 500);
  const xpPct = Math.min(100, Math.round((xpCurrent / xpNext) * 100));

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <TouchableOpacity
          style={styles.avatarWrap}
          activeOpacity={0.85}
          onPress={onEditPress}
        >
          <View style={styles.avatarRing}>
            {useGooglePhoto && authUser?.photoURL ? (
              <Image
                source={{ uri: authUser.photoURL }}
                style={styles.avatarImg}
                resizeMode="cover"
              />
            ) : (
              <Image
                source={localOption.source}
                style={styles.avatarImg}
                resizeMode="contain"
              />
            )}
          </View>
          <View style={styles.editBadge}>
            <Ionicons name="pencil" size={11} color={theme.primaryText} />
          </View>
        </TouchableOpacity>

        <View style={styles.identityCol}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {displayName}
            </Text>
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {player?.equippedTitle || 'Dojo Initiate'}
          </Text>

          <View style={styles.metaPills}>
            <TouchableOpacity
              style={styles.tagPill}
              activeOpacity={0.75}
              onPress={onCopyTag}
            >
              <Text style={styles.tagText}>{ninjaTag}</Text>
              <MaterialCommunityIcons name="content-copy" size={11} color={theme.primary} />
            </TouchableOpacity>

            {authUser?.email ? (
              <View style={styles.emailPill}>
                <Ionicons name="checkmark-circle" size={11} color="#10B981" />
                <Text style={styles.emailText} numberOfLines={1}>
                  {authUser.email}
                </Text>
              </View>
            ) : (
              <TouchableOpacity style={styles.guestPill} onPress={onGuestPress}>
                <Ionicons name="person-outline" size={11} color={theme.textMuted} />
                <Text style={styles.guestText}>Local Guest</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      {/* Rank Chips */}
      <View style={styles.chipRow}>
        <View style={styles.rankChip}>
          <MaterialCommunityIcons name="karate" size={14} color="#F59E0B" />
          <Text style={styles.rankText}>{player?.ninjaBelt || 'White Belt'}</Text>
        </View>
        <View style={styles.rankChip}>
          <Ionicons name="shield-checkmark-outline" size={13} color="#818CF8" />
          <Text style={styles.rankText}>Lv. {player?.playerLevel || 1}</Text>
        </View>
        <View style={styles.rankChip}>
          <Ionicons name="flame-outline" size={13} color="#F97316" />
          <Text style={styles.rankText}>{streakDays}d streak</Text>
        </View>
      </View>

      {/* Dual Warm Bars */}
      <View style={styles.barsWrap}>
        <View style={styles.barBlock}>
          <View style={styles.barLabelRow}>
            <Text style={styles.barLbl}>HEALTH</Text>
            <Text
              style={[
                styles.barVal,
                { color: hpPct < 30 ? '#E15B64' : theme.primary },
              ]}
            >
              {hpCurrent}/{hpMax} HP
            </Text>
          </View>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${hpPct}%`,
                  backgroundColor: hpPct < 30 ? '#E15B64' : theme.primary,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.barBlock}>
          <View style={styles.barLabelRow}>
            <Text style={styles.barLbl}>
              XP → LV. {(player?.playerLevel || 1) + 1}
            </Text>
            <Text style={[styles.barVal, { color: '#818CF8' }]}>
              {xpCurrent}/{xpNext} ({xpPct}%)
            </Text>
          </View>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                { width: `${xpPct}%`, backgroundColor: '#818CF8' },
              ]}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 26,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 16,
      gap: 13,
    },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    avatarWrap: { position: 'relative' },
    avatarRing: {
      width: 78,
      height: 78,
      borderRadius: 39,
      padding: 3,
      borderWidth: 2,
      borderColor: hexToRgba(theme.primary, 0.55),
      backgroundColor: theme.surface,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarImg: { width: 70, height: 70, borderRadius: 35 },
    editBadge: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: theme.primary,
      borderWidth: 2,
      borderColor: theme.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    identityCol: { flex: 1, gap: 3 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    name: { fontSize: 20, fontWeight: '900', color: theme.textPrimary, flexShrink: 1 },
    title: { fontSize: 12.5, fontWeight: '600', color: theme.textMuted },
    metaPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
    tagPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.2 : 0.12),
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.35),
    },
    tagText: { fontSize: 10.5, fontWeight: '800', color: theme.primary },
    emailPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      maxWidth: 165,
    },
    emailText: { fontSize: 10.5, fontWeight: '600', color: theme.textSecondary, flexShrink: 1 },
    guestPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    guestText: { fontSize: 10.5, fontWeight: '700', color: theme.textMuted },
    chipRow: { flexDirection: 'row', gap: 8 },
    rankChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    rankText: { fontSize: 11.5, fontWeight: '800', color: theme.textPrimary },
    barsWrap: { flexDirection: 'row', gap: 10 },
    barBlock: { flex: 1, gap: 4 },
    barLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    barLbl: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.7, color: theme.textMuted },
    barVal: { fontSize: 9.5, fontWeight: '800' },
    barTrack: {
      height: 7,
      borderRadius: 4,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    barFill: { height: '100%', borderRadius: 4 },
  });
