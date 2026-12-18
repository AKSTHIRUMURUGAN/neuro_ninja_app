import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';

import { CASTLE_ASSETS, NINJA_ANIMATIONS } from '../../assets/game-asset-registry';
import {
  onlineArenaService,
  type OnlinePlayerProfile,
} from '../../services/gamification/online-arena-service';
import { socialService } from '../../services/social/social-service';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

interface OnlinePlayerModalProps {
  visible: boolean;
  userId: string | null;
  onClose: () => void;
  onRaidCompleted?: () => void;
  onStartBrainDuel?: (profile: OnlinePlayerProfile) => void;
}

export function OnlinePlayerModal({
  visible,
  userId,
  onClose,
  onRaidCompleted,
  onStartBrainDuel,
}: OnlinePlayerModalProps) {
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const [loading, setLoading] = useState(false);
  const [raiding, setRaiding] = useState(false);
  const [profile, setProfile] = useState<OnlinePlayerProfile | null>(null);
  const [raidOutcome, setRaidOutcome] = useState<{
    won: boolean;
    stars: number;
    destructionPct: number;
    trophiesDelta: number;
    coinsLooted: number;
    stoneLooted: number;
  } | null>(null);

  useEffect(() => {
    if (!visible || !userId) return;
    let active = true;
    const t = setTimeout(() => {
      if (!active) return;
      setLoading(true);
      setRaidOutcome(null);
      void onlineArenaService.fetchPlayerProfile(userId).then((res) => {
        if (active) {
          setProfile(res);
          setLoading(false);
        }
      });
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [visible, userId]);

  const handleRaid = async () => {
    if (!profile || raiding) return;
    setRaiding(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    const res = await onlineArenaService.executeOnlineBaseRaid(profile.userId);
    setRaiding(false);
    if (!res.ok || !res.result) {
      showToast({
        title: 'Raid Blocked',
        message: res.error || 'Unable to raid this Citadel right now.',
        type: 'warning',
        icon: 'shield-lock',
      });
      return;
    }
    setRaidOutcome(res.result);
    void Haptics.notificationAsync(
      res.result.won ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning
    );
    onRaidCompleted?.();
  };

  const keepImg =
    (profile?.citadel.tenshuLevel ?? 1) >= 3
      ? CASTLE_ASSETS.keep_lv3
      : (profile?.citadel.tenshuLevel ?? 1) === 2
      ? CASTLE_ASSETS.keep_lv2
      : CASTLE_ASSETS.keep_lv1;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.topRow}>
            <Text style={styles.sheetTag}>LIVE SHINOBI SCOUT</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#CBD5E1" />
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color="#10B981" />
              <Text style={styles.loadingText}>Scouting rival Citadel...</Text>
            </View>
          ) : !profile ? (
            <View style={styles.centerBox}>
              <Text style={styles.loadingText}>Player profile unavailable.</Text>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Player Identity */}
              <View style={styles.heroRow}>
                <View style={styles.avatarCircle}>
                  <Image source={NINJA_ANIMATIONS.master} style={styles.avatarImg} resizeMode="contain" />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {profile.customName}
                    </Text>
                    <View
                      style={[
                        styles.onlineDot,
                        { backgroundColor: profile.isOnline ? '#10B981' : '#64748B' },
                      ]}
                    />
                  </View>
                  <Text style={styles.subMeta}>
                    {profile.ninjaTag} · {profile.ninjaBelt} · Lv.{profile.playerLevel}
                    {profile.clan ? ` · 🛡️ ${profile.clan.name} (${profile.clan.tag})` : ''}
                  </Text>
                  <Text style={styles.leagueText}>
                    🏆 {profile.trophies} Trophies · {profile.league}
                  </Text>
                </View>
              </View>

              {/* Citadel Base Preview */}
              <View style={styles.baseCard}>
                <Image source={keepImg} style={styles.keepImg} resizeMode="contain" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.baseTitle}>
                    Citadel Keep Tier {profile.citadel.tenshuLevel}
                  </Text>
                  <Text style={styles.baseSub}>
                    Defense Lv.{profile.citadel.defenseLevel} · Gate HP {profile.citadel.gateDurability}
                  </Text>
                  <Text style={styles.baseSub}>
                    Weapon: {profile.equippedWeapon.name} ({profile.equippedWeapon.multiplier}x)
                  </Text>
                  {profile.isShielded && (
                    <Text style={{ color: '#38BDF8', fontSize: 11, fontWeight: '800', marginTop: 4 }}>
                      🛡️ Peace Shield Active
                    </Text>
                  )}
                </View>
              </View>

              {/* Domain Mastery */}
              {profile.domains.length > 0 && (
                <View style={styles.domainsRow}>
                  {profile.domains.map((d) => (
                    <View key={d.domain} style={styles.domainPill}>
                      <Text style={styles.domainName}>{d.domain.toUpperCase()}</Text>
                      <Text style={styles.domainVal}>
                        Lv.{d.level} · {d.rankTitle}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Raid Outcome Banner */}
              {raidOutcome && (
                <View
                  style={[
                    styles.outcomeBox,
                    { borderColor: raidOutcome.won ? '#10B981' : '#EF4444' },
                  ]}
                >
                  <Text style={styles.outcomeTitle}>
                    {raidOutcome.won ? `VICTORY! ${'★'.repeat(raidOutcome.stars)}` : 'RAID REPELLED'} ·{' '}
                    {raidOutcome.destructionPct}% Destruction
                  </Text>
                  <Text style={styles.outcomeSub}>
                    🏆 {raidOutcome.trophiesDelta >= 0 ? `+${raidOutcome.trophiesDelta}` : raidOutcome.trophiesDelta} Trophies · 🪙 +{raidOutcome.coinsLooted} Coins · 🪨 +{raidOutcome.stoneLooted} Stone
                  </Text>
                </View>
              )}

              {/* Actions */}
              {!profile.isSelf && profile.userId !== 'current_player' && (
                <View style={{ gap: 10, marginTop: 14 }}>
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={[styles.raidBtn, (raiding || profile.isShielded) && { opacity: 0.55 }]}
                      onPress={handleRaid}
                      disabled={raiding || profile.isShielded}
                    >
                      <MaterialCommunityIcons name="sword-cross" size={18} color="#070A11" />
                      <Text style={styles.raidBtnText}>
                        {raiding ? 'Raiding...' : 'Raid Base (-20 ⚡)'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.duelBtn}
                      onPress={() => onStartBrainDuel?.(profile)}
                    >
                      <MaterialCommunityIcons name="brain" size={18} color="#38BDF8" />
                      <Text style={styles.duelBtnText}>1v1 Brain Duel</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={[styles.duelBtn, { borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.12)' }]}
                      onPress={() => {
                        onClose();
                        router.push(`/realm/battle?mode=friend_duel&defenderId=${encodeURIComponent(profile.userId)}` as never);
                      }}
                    >
                      <MaterialCommunityIcons name="fencing" size={18} color="#10B981" />
                      <Text style={[styles.duelBtnText, { color: '#10B981' }]}>Tactical Duel</Text>
                    </TouchableOpacity>

                    {!profile.isFriend && profile.ninjaTag ? (
                      <TouchableOpacity
                        style={[styles.duelBtn, { borderColor: '#A855F7', backgroundColor: 'rgba(168,85,247,0.12)' }]}
                        onPress={async () => {
                          const res = await socialService.sendFriendRequest(profile.ninjaTag);
                          showToast({
                            title: res.ok ? 'Friend Request Sent' : 'Request Notice',
                            message: res.ok ? `Sent friend request to ${profile.customName}` : (res.error || 'Could not send request'),
                            type: res.ok ? 'success' : 'info',
                            icon: 'account-plus',
                          });
                        }}
                      >
                        <Ionicons name="person-add" size={16} color="#C084FC" />
                        <Text style={[styles.duelBtnText, { color: '#C084FC' }]}>Add Friend</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4,7,13,0.85)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '84%',
    borderTopWidth: 1,
    borderColor: theme.primaryGlow,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sheetTag: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: { color: theme.textSecondary, fontSize: 13 },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.bg,
    borderWidth: 2,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 52, height: 52 },
  name: { color: theme.textPrimary, fontSize: 19, fontWeight: '900' },
  onlineDot: { width: 8, height: 8, borderRadius: 4 },
  subMeta: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  leagueText: { color: theme.warning, fontSize: 13, fontWeight: '800', marginTop: 4 },
  baseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: theme.bg,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    marginBottom: 14,
  },
  keepImg: { width: 72, height: 72 },
  baseTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  baseSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  domainsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  domainPill: {
    backgroundColor: theme.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.25)',
  },
  domainName: { color: theme.primary, fontSize: 10, fontWeight: '800' },
  domainVal: { color: theme.textPrimary, fontSize: 11, fontWeight: '600', marginTop: 1 },
  outcomeBox: {
    backgroundColor: theme.primarySoft,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    marginBottom: 14,
  },
  outcomeTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '900' },
  outcomeSub: { color: theme.textSecondary, fontSize: 12, marginTop: 4 },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
    marginBottom: 8,
  },
  raidBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    paddingVertical: 13,
    borderRadius: 14,
  },
  raidBtnText: { color: theme.bg, fontSize: 14, fontWeight: '900' },
  duelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(56,189,248,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.4)',
    paddingVertical: 13,
    borderRadius: 14,
  },
  duelBtnText: { color: theme.info, fontSize: 14, fontWeight: '800' },
});
