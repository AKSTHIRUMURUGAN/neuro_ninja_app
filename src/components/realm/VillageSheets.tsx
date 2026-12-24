import React from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { COZY_FORGE_ICONS, UI_GAME_ICONS } from '../../assets/game-asset-registry';
import type { LandBuildingPlacement } from '../../services/shinobi-realm/realm-engine';
import {
  getBuildingSprite,
  getBuildingStatsAtLevel,
  getUpgradeCost,
  type VillageBuildingMeta,
} from './village-catalog';
import {
  getBuildingMaxLevelForKeep,
  VILLAGE_MILESTONES,
  type VillageMilestone,
  type VillageStatsSummary,
} from './village-economy';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface VillageOverviewSheetProps {
  visible: boolean;
  onClose: () => void;
  stats: VillageStatsSummary;
  claimedMilestoneIds: Set<string>;
  totalHarvestCount: number;
  onClaimMilestone: (milestone: VillageMilestone) => void;
}

export function VillageOverviewSheet({
  visible,
  onClose,
  stats,
  claimedMilestoneIds,
  totalHarvestCount,
  onClaimMilestone,
}: VillageOverviewSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const buffs = [
    {
      label: 'Dojo Forge',
      value: stats.forgeLevel > 0 ? `+${Math.min(20, stats.forgeLevel * 2)}% Crit` : 'Not built',
      active: stats.forgeLevel > 0,
      color: '#F59E0B',
    },
    {
      label: 'Ninja Barracks',
      value: `Squad Cap ${stats.maxSquadCap}`,
      active: stats.barracksLevel > 0,
      color: '#EF4444',
    },
    {
      label: 'Dojo Academy',
      value: stats.academyLevel > 0 ? `${Math.min(4, 1 + Math.floor(stats.academyLevel / 2))} Skill Slots` : 'Not built',
      active: stats.academyLevel > 0,
      color: '#818CF8',
    },
    {
      label: 'Library',
      value: stats.libraryLevel > 0 ? `+${stats.libraryLevel * 3}% Intellect` : 'Not built',
      active: stats.libraryLevel > 0,
      color: '#38BDF8',
    },
    {
      label: 'Hot Springs',
      value: stats.springsLevel > 0 ? `+${Math.min(20, stats.springsLevel * 2)}% Stamina` : 'Not built',
      active: stats.springsLevel > 0,
      color: '#10B981',
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>VALLEY OVERVIEW</Text>
              <Text style={styles.title}>Keep Lv.{stats.keepLevel} · {stats.totalBuildings} Buildings</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textPrimary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            {/* Core KPIs */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <MaterialCommunityIcons name="shield-home" size={18} color="#38BDF8" />
                <Text style={styles.kpiVal}>{stats.defenseRating}</Text>
                <Text style={styles.kpiLbl}>Defense</Text>
              </View>
              <View style={styles.kpiCard}>
                <Ionicons name="leaf" size={18} color="#10B981" />
                <Text style={styles.kpiVal}>+{stats.serenityBonusPct}%</Text>
                <Text style={styles.kpiLbl}>Serenity ({stats.serenityPoints})</Text>
              </View>
              <View style={styles.kpiCard}>
                <Image source={UI_GAME_ICONS.res_gold} style={{ width: 18, height: 18 }} resizeMode="contain" />
                <Text style={styles.kpiVal}>+{stats.coinsPerHr}/h</Text>
                <Text style={styles.kpiLbl}>Coins</Text>
              </View>
            </View>

            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Image source={COZY_FORGE_ICONS.forge_stone} style={{ width: 18, height: 18 }} resizeMode="contain" />
                <Text style={styles.kpiVal}>+{stats.stonePerHr}/h</Text>
                <Text style={styles.kpiLbl}>Stone</Text>
              </View>
              <View style={styles.kpiCard}>
                <Image source={COZY_FORGE_ICONS.soul_shard} style={{ width: 18, height: 18 }} resizeMode="contain" />
                <Text style={styles.kpiVal}>+{stats.shardsPerDay}/d</Text>
                <Text style={styles.kpiLbl}>Shards</Text>
              </View>
              <View style={styles.kpiCard}>
                <Ionicons name="flower-outline" size={18} color="#EC4899" />
                <Text style={styles.kpiVal}>{stats.decorCount}</Text>
                <Text style={styles.kpiLbl}>Decor</Text>
              </View>
            </View>

            {/* Realm Buffs */}
            <Text style={styles.section}>Connected Realm Buffs</Text>
            <View style={styles.buffGrid}>
              {buffs.map((b) => (
                <View key={b.label} style={styles.buffPill}>
                  <View style={[styles.buffDot, { backgroundColor: b.active ? b.color : theme.cardBorder }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.buffName}>{b.label}</Text>
                    <Text style={[styles.buffVal, b.active && { color: b.color }]}>{b.value}</Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Cozy Milestones */}
            <Text style={styles.section}>Village Milestones</Text>
            <View style={{ gap: 8 }}>
              {VILLAGE_MILESTONES.map((m) => {
                const claimed = claimedMilestoneIds.has(m.id);
                const complete = m.isComplete(stats, totalHarvestCount);
                return (
                  <View key={m.id} style={styles.milestoneCard}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.mTitle}>{m.title}</Text>
                      <Text style={styles.mDesc}>{m.description}</Text>
                      <View style={styles.rewardRow}>
                        <Image source={UI_GAME_ICONS.res_gold} style={styles.miniIcon} resizeMode="contain" />
                        <Text style={styles.rewardText}>+{m.coinReward}</Text>
                        <Image source={COZY_FORGE_ICONS.forge_stone} style={[styles.miniIcon, { marginLeft: 8 }]} resizeMode="contain" />
                        <Text style={styles.rewardText}>+{m.stoneReward}</Text>
                      </View>
                    </View>
                    {claimed ? (
                      <View style={styles.claimedBadge}>
                        <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                        <Text style={styles.claimedText}>Done</Text>
                      </View>
                    ) : complete ? (
                      <Pressable
                        style={styles.claimBtn}
                        onPress={() => {
                          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                          onClaimMilestone(m);
                        }}
                      >
                        <Text style={styles.claimText}>Claim</Text>
                      </Pressable>
                    ) : (
                      <View style={styles.lockedBadge}>
                        <Text style={styles.lockedText}>In Progress</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

interface BuildingInfoSheetProps {
  visible: boolean;
  onClose: () => void;
  building: LandBuildingPlacement | null;
  meta: VillageBuildingMeta | null;
  keepLevel: number;
  coins: number;
  stone: number;
  isOwner: boolean;
  onUpgrade: () => void;
}

export function BuildingInfoSheet({
  visible,
  onClose,
  building,
  meta,
  keepLevel,
  coins,
  stone,
  isOwner,
  onUpgrade,
}: BuildingInfoSheetProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  if (!building || !meta) return null;

  const cur = getBuildingStatsAtLevel(meta, building.level);
  const next = getBuildingStatsAtLevel(meta, building.level + 1);
  const cost = getUpgradeCost(building.definitionId, building.level);
  const maxForKeep = getBuildingMaxLevelForKeep(meta, keepLevel);
  const isMaxed = building.level >= meta.maxLevel;
  const keepGated = !isMaxed && building.level >= maxForKeep;
  const canAfford = coins >= cost.coins && stone >= cost.stone;

  const rows: { label: string; from: string; to: string }[] = [
    { label: 'Structure HP', from: `${cur.hp}`, to: `${next.hp}` },
  ];
  if (meta.producesCoinsPerHr) {
    rows.push({ label: 'Coins / hr', from: `+${cur.coinsPerHr}`, to: `+${next.coinsPerHr}` });
  }
  if (meta.producesStonePerHr) {
    rows.push({ label: 'Stone / hr', from: `+${cur.stonePerHr}`, to: `+${next.stonePerHr}` });
  }
  if (meta.producesShardsPer4Hr) {
    rows.push({ label: 'Shards / day', from: `+${cur.shardsPerDay}`, to: `+${next.shardsPerDay}` });
  }
  if (meta.defenseDps) {
    rows.push({ label: 'Defense DPS', from: `${cur.defenseDps}`, to: `${next.defenseDps}` });
  }
  if (meta.serenityPoints) {
    rows.push({ label: 'Serenity', from: `+${cur.serenity}`, to: `+${next.serenity}` });
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.infoHero}>
            <Image
              source={getBuildingSprite(building.definitionId, building.level)}
              style={styles.infoSprite}
              resizeMode="contain"
            />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.eyebrow}>{meta.category.toUpperCase()} · {meta.statLabel.toUpperCase()}</Text>
              <Text style={styles.title}>{meta.name} · Lv.{building.level}</Text>
              <Text style={styles.mDesc}>{meta.description}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.statTable}>
            {rows.map((r) => (
              <View key={r.label} style={styles.statRow}>
                <Text style={styles.statLbl}>{r.label}</Text>
                <Text style={styles.statFrom}>{r.from}</Text>
                {!isMaxed ? (
                  <>
                    <Ionicons name="arrow-forward" size={13} color={theme.textMuted} />
                    <Text style={styles.statTo}>{r.to}</Text>
                  </>
                ) : null}
              </View>
            ))}
          </View>

          {isOwner && !isMaxed ? (
            <View style={{ gap: 10 }}>
              <View style={styles.costBar}>
                <View style={styles.costChip}>
                  <Image source={UI_GAME_ICONS.res_gold} style={styles.miniIcon} resizeMode="contain" />
                  <Text style={[styles.costChipText, coins < cost.coins && { color: '#EF4444' }]}>
                    {cost.coins} Coins
                  </Text>
                </View>
                <View style={styles.costChip}>
                  <Image source={COZY_FORGE_ICONS.forge_stone} style={styles.miniIcon} resizeMode="contain" />
                  <Text style={[styles.costChipText, stone < cost.stone && { color: '#EF4444' }]}>
                    {cost.stone} Stone
                  </Text>
                </View>
              </View>

              <Pressable
                disabled={keepGated || !canAfford}
                onPress={() => {
                  onClose();
                  onUpgrade();
                }}
                style={[
                  styles.upgradeBtn,
                  (keepGated || !canAfford) && styles.upgradeBtnDisabled,
                ]}
              >
                <Text style={styles.upgradeBtnText}>
                  {keepGated
                    ? `Requires Keep Lv.${building.level}`
                    : canAfford
                      ? `Upgrade to Lv.${building.level + 1}`
                      : 'Need More Resources'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.45)',
      justifyContent: 'flex-end',
    },
    dismissArea: { flex: 1 },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 28,
      maxHeight: '80%',
      gap: 12,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    eyebrow: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
    title: { color: theme.textPrimary, fontSize: 18, fontWeight: '900' },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scroll: { gap: 10, paddingBottom: 12 },
    kpiRow: { flexDirection: 'row', gap: 8 },
    kpiCard: {
      flex: 1,
      alignItems: 'center',
      gap: 3,
      paddingVertical: 11,
      borderRadius: 18,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    kpiVal: { color: theme.textPrimary, fontSize: 14, fontWeight: '900' },
    kpiLbl: { color: theme.textMuted, fontSize: 10.5, fontWeight: '700' },
    section: { color: theme.textPrimary, fontSize: 14, fontWeight: '900', marginTop: 4 },
    buffGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    buffPill: {
      width: '48%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
      borderRadius: 16,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    buffDot: { width: 8, height: 8, borderRadius: 4 },
    buffName: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
    buffVal: { color: theme.textMuted, fontSize: 12, fontWeight: '800' },
    milestoneCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 18,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    mTitle: { color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' },
    mDesc: { color: theme.textSecondary, fontSize: 11.5, lineHeight: 16 },
    rewardRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
    miniIcon: { width: 14, height: 14, marginRight: 4 },
    rewardText: { color: theme.warning, fontSize: 11.5, fontWeight: '800' },
    claimBtn: {
      backgroundColor: theme.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    },
    claimText: { color: theme.primaryText, fontSize: 12, fontWeight: '900' },
    claimedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    claimedText: { color: '#10B981', fontSize: 11.5, fontWeight: '800' },
    lockedBadge: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.textMuted, 0.12),
    },
    lockedText: { color: theme.textMuted, fontSize: 10.5, fontWeight: '800' },
    infoHero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    infoSprite: { width: 64, height: 64 },
    statTable: {
      borderRadius: 18,
      padding: 12,
      gap: 8,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    statRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    statLbl: { flex: 1, color: theme.textSecondary, fontSize: 12.5, fontWeight: '700' },
    statFrom: { color: theme.textPrimary, fontSize: 13, fontWeight: '800' },
    statTo: { color: '#10B981', fontSize: 13, fontWeight: '900' },
    costBar: { flexDirection: 'row', gap: 8 },
    costChip: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 9,
      borderRadius: 14,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    costChipText: { color: theme.textPrimary, fontSize: 12.5, fontWeight: '800' },
    upgradeBtn: {
      backgroundColor: theme.primary,
      paddingVertical: 13,
      borderRadius: 999,
      alignItems: 'center',
    },
    upgradeBtnDisabled: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    upgradeBtnText: { color: theme.primaryText, fontSize: 14, fontWeight: '900' },
  });
