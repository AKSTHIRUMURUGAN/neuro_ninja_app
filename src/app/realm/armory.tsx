import React, { useCallback, useState } from 'react';
import {
  Alert,
  Image as RNImage,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import ChestOpeningModal from '../../components/gamification/ChestOpeningModal';
import {
  CHEST_COLLECTION_V2,
  COZY_CHEST_TIERS_6,
  getWeaponSpriteForId,
} from '../../assets/game-asset-registry';
import {
  COZY_WEAPON_COLLECTION,
  WEAPON_CATEGORY_TABS,
  type WeaponCategoryKey,
} from '../../services/gamification/cozy-weapon-catalog';
import { SpriteSheetAnimator } from '../../components/gamification/SpriteSheetAnimator';
import { COZY_DETAIL_ICONS } from '../../constants/cozy-icons';
import { unifiedGamificationEngine } from '../../services/gamification/unified-gamification-engine';
import { walletService } from '../../services/wallet/wallet-service';
import { realmEngine, type InventoryResponse } from '../../services/shinobi-realm/realm-engine';
import type { PlayerChest, WeaponItem } from '../../services/gamification/gamification-types';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

type ArmoryTab = 'weapons' | 'chests' | 'craft';

const PASSIVE_BADGE: Record<string, { label: string; color: string }> = {
  none: { label: 'Calm Spirit', color: '#94A3B8' },
  coin_boost: { label: '+5% Coins', color: '#F2B84B' },
  discipline_crit: { label: '+0.2× Discipline Crit', color: '#38BDF8' },
  morning_crit: { label: 'Morning Crit', color: '#A78BFA' },
  pomodoro_barrage: { label: 'Focus Barrage', color: '#10B981' },
  life_steal: { label: '+25 HP on Slay', color: '#E57373' },
  clan_raid_double: { label: 'Raid Titan Slayer', color: '#F59E0B' },
};

const TIER_COLORS = ['#94A3B8', '#10B981', '#38BDF8', '#A78BFA', '#6366F1', '#E57373', '#F59E0B'];

const CHEST_META: Record<PlayerChest['tier'], { title: string; rarityLabel: string; color: string; sprite: any; frames: any[] }> = {
  bamboo: { title: 'Bamboo Novice', rarityLabel: 'Common', color: '#10B981', sprite: COZY_CHEST_TIERS_6.bamboo.closed, frames: COZY_CHEST_TIERS_6.bamboo.frames },
  sakura: { title: 'Sakura Iron', rarityLabel: 'Normal', color: '#F472B6', sprite: COZY_CHEST_TIERS_6.sakura.closed, frames: COZY_CHEST_TIERS_6.sakura.frames },
  jade: { title: 'Jade Dragon', rarityLabel: 'Rare', color: '#00E699', sprite: COZY_CHEST_TIERS_6.jade.closed, frames: COZY_CHEST_TIERS_6.jade.frames },
  shadow: { title: 'Shadow Vault', rarityLabel: 'Epic', color: '#818CF8', sprite: COZY_CHEST_TIERS_6.shadow.closed, frames: COZY_CHEST_TIERS_6.shadow.frames },
  sun: { title: 'Celestial Sun', rarityLabel: 'Legendary', color: '#38BDF8', sprite: COZY_CHEST_TIERS_6.sun.closed, frames: COZY_CHEST_TIERS_6.sun.frames },
  mythic: { title: 'Mythic Akuma', rarityLabel: 'Mythic', color: '#F59E0B', sprite: COZY_CHEST_TIERS_6.mythic.closed, frames: COZY_CHEST_TIERS_6.mythic.frames },
};

const CRAFTABLE = [
  { itemId: 'wpn_kunai', name: 'Steel Kunai', stat: '+18 ATK · +4% Crit', cost: '20 Mat · 100c', color: '#38BDF8' },
  { itemId: 'helm_iron_mengu', name: 'Iron Mengu Mask', stat: '+16 DEF · +25 HP', cost: '25 Mat · 140c', color: '#94A3B8' },
  { itemId: 'arm_shadow_cloak', name: 'Shadow Weave Cloak', stat: '+22 DEF · +5% Evasion', cost: '35 Mat · 180c', color: '#818CF8' },
  { itemId: 'amulet_jade_seal', name: 'Jade Focus Seal', stat: '+14 ATK · +8% Crit', cost: '50 Mat · 300c', color: '#10B981' },
];

export default function UnifiedArmoryForgeScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();

  const [tab, setTab] = useState<ArmoryTab>('weapons');
  const [weapons, setWeapons] = useState<WeaponItem[]>([]);
  const [chests, setChests] = useState<PlayerChest[]>([]);
  const [coins, setCoins] = useState(0);
  const [stone, setStone] = useState(0);
  const [playerLevel, setPlayerLevel] = useState(1);
  const [busyWeaponId, setBusyWeaponId] = useState<string | null>(null);
  const [activeChest, setActiveChest] = useState<PlayerChest | null>(null);
  const [onlineInv, setOnlineInv] = useState<InventoryResponse | null>(null);
  const [weaponCat, setWeaponCat] = useState<'all' | WeaponCategoryKey>('all');
  const [previewTier, setPreviewTier] = useState<PlayerChest['tier'] | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [wList, cList, rpg, wallet, onlineRes] = await Promise.all([
        unifiedGamificationEngine.getWeapons(),
        unifiedGamificationEngine.getChests(),
        unifiedGamificationEngine.getPlayerRpgState(),
        walletService.getBalance(),
        realmEngine.getInventory().catch(() => ({ ok: false, data: null as InventoryResponse | null })),
      ]);
      setWeapons(wList);
      setChests(cList.filter((c) => c.status === 'unopened'));
      setStone(rpg.castleStone);
      setPlayerLevel(rpg.playerLevel);
      setCoins(wallet.coins);
      setOnlineInv(onlineRes.ok && onlineRes.data ? onlineRes.data : null);
    } catch (e) {
      console.warn('[ArmoryForge] load error:', e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  const handleEquipWeapon = async (weapon: WeaponItem) => {
    if (weapon.isEquipped) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const ok = await unifiedGamificationEngine.equipWeapon(weapon.weaponId);
    if (!ok) {
      Alert.alert('Weapon', 'Could not equip weapon.');
      return;
    }
    showToast({
      title: 'Weapon Equipped',
      message: `${weapon.name} (${weapon.multiplier}× Multiplier)`,
      type: 'success',
      icon: 'sword',
    });
    await loadAll();
  };

  const handleUnlockWeapon = async (weapon: WeaponItem) => {
    if (busyWeaponId) return;
    setBusyWeaponId(weapon.weaponId);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    try {
      const res = await unifiedGamificationEngine.unlockWeapon(weapon.weaponId);
      if (res.success) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast({
          title: 'Weapon Forged!',
          message: res.message,
          type: 'success',
          icon: 'anvil',
        });
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert('Not Ready to Forge', res.message);
      }
      await loadAll();
    } finally {
      setBusyWeaponId(null);
    }
  };

  const handleCraftOnline = async (itemId: string) => {
    const res = await realmEngine.craftItem(itemId);
    if (!res.ok) {
      Alert.alert('Craft', res.error || 'Connect Cloud Sync to craft online gear.');
      return;
    }
    showToast({
      title: 'Gear Crafted!',
      message: 'Added to your online Armory.',
      type: 'success',
      icon: 'hammer',
    });
    await loadAll();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#F2B84B" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <Image source={COZY_DETAIL_ICONS.forge} style={{ width: 34, height: 34 }} contentFit="contain" />
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>COZY FORGE &amp; VAULT</Text>
          <Text style={styles.title}>Armory &amp; Forge</Text>
        </View>
        <View style={styles.resPill}>
          <Text style={styles.resText}>{coins}c · {stone}st</Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        {([
          { id: 'weapons', label: 'Weapons' },
          { id: 'chests', label: `Chests (${chests.length})` },
          { id: 'craft', label: 'Craft' },
        ] as const).map((t) => {
          const active = tab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              style={[
                styles.tabBtn,
                active && {
                  backgroundColor: hexToRgba('#F2B84B', theme.isDark ? 0.25 : 0.18),
                  borderColor: '#F2B84B',
                },
              ]}
              onPress={() => {
                void Haptics.selectionAsync();
                setTab(t.id);
              }}
            >
              <Text style={[styles.tabText, active && { color: theme.textPrimary }]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {tab === 'weapons' &&
          weapons.map((w) => {
            const tierColor = TIER_COLORS[w.tier] ?? '#F2B84B';
            const passive = PASSIVE_BADGE[w.passiveEffectType] ?? PASSIVE_BADGE.none;
            const sprite = getWeaponSpriteForId(w.weaponId);
            const coinPct = w.costCoins > 0 ? Math.min(100, Math.round((coins / w.costCoins) * 100)) : 100;
            const needsLevel = playerLevel < w.minPlayerLevel;

            return (
              <CozyGlassCard
                key={w.weaponId}
                moduleColor={w.isEquipped ? tierColor : undefined}
                style={styles.card}
              >
                <View style={styles.weaponRow}>
                  <View
                    style={[
                      styles.spritePedestal,
                      {
                        backgroundColor: hexToRgba(tierColor, theme.isDark ? 0.2 : 0.14),
                        borderColor: hexToRgba(tierColor, 0.45),
                      },
                    ]}
                  >
                    <RNImage source={sprite} style={styles.weaponSprite} resizeMode="contain" />
                  </View>

                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.titleLine}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {w.name}
                      </Text>
                      <Text style={[styles.multText, { color: tierColor }]}>
                        {w.multiplier}×
                      </Text>
                    </View>
                    <View style={[styles.passivePill, { backgroundColor: hexToRgba(passive.color, 0.16) }]}>
                      <Text style={[styles.passiveText, { color: passive.color }]}>
                        {passive.label}
                      </Text>
                    </View>
                    <Text style={styles.cardSub} numberOfLines={2}>
                      {w.description}
                    </Text>

                    {!w.isUnlocked && (
                      <View style={styles.reqWrap}>
                        <View style={styles.progressTrack}>
                          <View
                            style={[
                              styles.progressFill,
                              { width: `${coinPct}%`, backgroundColor: tierColor },
                            ]}
                          />
                        </View>
                        <Text style={styles.reqText}>
                          {needsLevel
                            ? `Reach Lv ${w.minPlayerLevel} · `
                            : ''}
                          {w.costCoins}c / {w.costStone}st
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.weaponActionRow}>
                  {w.isEquipped ? (
                    <View style={styles.equippedPill}>
                      <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                      <Text style={styles.equippedText}>Equipped</Text>
                    </View>
                  ) : w.isUnlocked ? (
                    <Pressable style={styles.actionBtn} onPress={() => void handleEquipWeapon(w)}>
                      <Text style={styles.actionText}>Equip Blade</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      style={[
                        styles.forgeBtn,
                        { backgroundColor: needsLevel ? theme.cardBorder : tierColor },
                      ]}
                      disabled={busyWeaponId === w.weaponId}
                      onPress={() => void handleUnlockWeapon(w)}
                    >
                      <Text style={styles.forgeText}>
                        {busyWeaponId === w.weaponId
                          ? 'Forging...'
                          : needsLevel
                            ? `Locked (Lv ${w.minPlayerLevel})`
                            : 'Forge Weapon'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </CozyGlassCard>
            );
          })}

        {tab === 'chests' && (
          <>
            {chests.length === 0 ? (
              <CozyGlassCard style={styles.emptyCard}>
                <RNImage
                  source={CHEST_COLLECTION_V2.tiers.common}
                  style={{ width: 92, height: 92 }}
                  resizeMode="contain"
                />
                <Text style={styles.cardTitle}>No unopened chests yet</Text>
                <Text style={[styles.cardSub, { textAlign: 'center' }]}>
                  Defeat Daily Bosses, Weekly Titans, or level up to earn Bamboo, Sakura, Jade, Shadow, Sun &amp; Mythic chests!
                </Text>
              </CozyGlassCard>
            ) : (
              chests.map((c) => {
                const meta = CHEST_META[c.tier] ?? CHEST_META.bamboo;
                return (
                  <CozyGlassCard key={c.chestId} moduleColor={meta.color} style={styles.card}>
                    <View style={styles.weaponRow}>
                      <View
                        style={[
                          styles.spritePedestal,
                          {
                            backgroundColor: hexToRgba(meta.color, 0.16),
                            borderColor: hexToRgba(meta.color, 0.4),
                          },
                        ]}
                      >
                        <RNImage source={meta.sprite} style={styles.weaponSprite} resizeMode="contain" />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.cardTitle}>{meta.title}</Text>
                        <Text style={styles.cardSub}>{c.sourceAction || 'Earned reward'}</Text>
                      </View>
                      <Pressable
                        style={[styles.forgeBtn, { backgroundColor: meta.color }]}
                        onPress={() => {
                          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setActiveChest(c);
                        }}
                      >
                        <Text style={styles.forgeText}>Crack Open</Text>
                      </Pressable>
                    </View>
                  </CozyGlassCard>
                );
              })
            )}

            {/* All 6 Cozy Chest Tiers — Live Animation Preview */}
            <Text style={[styles.cardTitle, { marginTop: 10, marginBottom: 4 }]}>
              6 Chest Tiers &amp; Animations (Tap to Preview)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {(Object.keys(CHEST_META) as PlayerChest['tier'][]).map((tierKey) => {
                const meta = CHEST_META[tierKey];
                const isPlaying = previewTier === tierKey;
                return (
                  <TouchableOpacity
                    key={tierKey}
                    activeOpacity={0.82}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setPreviewTier(isPlaying ? null : tierKey);
                    }}
                    style={{
                      width: '48%',
                      backgroundColor: theme.glassSurface ?? theme.card,
                      borderRadius: 20,
                      borderWidth: 1,
                      borderColor: isPlaying ? meta.color : theme.cardBorder,
                      padding: 12,
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {isPlaying ? (
                      <SpriteSheetAnimator
                        frames={meta.frames}
                        fps={7}
                        loop
                        size={76}
                      />
                    ) : (
                      <RNImage
                        source={meta.sprite}
                        style={{ width: 76, height: 76 }}
                        resizeMode="contain"
                      />
                    )}
                    <Text style={[styles.cardTitle, { fontSize: 13 }]} numberOfLines={1}>
                      {meta.title}
                    </Text>
                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: meta.color }}>
                      {isPlaying ? 'Playing 8f…' : meta.rarityLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        {tab === 'craft' && (
          <>
            {/* Cozy 40-Weapon Forge Gallery */}
            <Text style={styles.cardTitle}>Cozy Forge Arsenal (40 Weapons)</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7, paddingVertical: 6 }}
            >
              {WEAPON_CATEGORY_TABS.map((wt) => {
                const active = weaponCat === wt.id;
                return (
                  <TouchableOpacity
                    key={wt.id}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setWeaponCat(wt.id);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? hexToRgba(wt.color, 0.2) : (theme.surface ?? theme.card),
                      borderWidth: 1,
                      borderColor: active ? wt.color : theme.cardBorder,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? wt.color : theme.textSecondary }}>
                      {wt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              {COZY_WEAPON_COLLECTION.filter((w) => weaponCat === 'all' || w.category === weaponCat).map((w) => (
                <View
                  key={w.id}
                  style={{
                    width: '48%',
                    backgroundColor: theme.glassSurface ?? theme.card,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: hexToRgba(w.color, theme.isDark ? 0.4 : 0.3),
                    padding: 10,
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <View
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: 16,
                      backgroundColor: hexToRgba(w.color, theme.isDark ? 0.16 : 0.1),
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <RNImage source={w.sprite} style={{ width: 58, height: 58 }} resizeMode="contain" />
                  </View>
                  <Text style={[styles.cardTitle, { fontSize: 12, textAlign: 'center' }]} numberOfLines={1}>
                    {w.name}
                  </Text>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: w.color }}>
                    {w.atkBonus} · {w.passive}
                  </Text>
                </View>
              ))}
            </View>

            {!onlineInv && (
              <TouchableOpacity
                style={styles.syncHint}
                onPress={() => router.push('/settings/cloud-sync' as any)}
              >
                <Ionicons name="cloud-outline" size={16} color="#38BDF8" />
                <Text style={styles.syncText}>
                  Previewing blueprints offline. Sign in to Cloud Sync to craft &amp; equip online PvP gear.
                </Text>
              </TouchableOpacity>
            )}
            {CRAFTABLE.map((item) => (
              <CozyGlassCard key={item.itemId} moduleColor={item.color} style={styles.card}>
                <View style={styles.weaponRow}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.cardTitle}>{item.name}</Text>
                    <Text style={[styles.passiveText, { color: item.color }]}>{item.stat}</Text>
                    <Text style={styles.cardSub}>{item.cost}</Text>
                  </View>
                  <Pressable
                    style={onlineInv ? [styles.forgeBtn, { backgroundColor: item.color }] : styles.actionBtn}
                    onPress={() => void handleCraftOnline(item.itemId)}
                  >
                    <Text style={onlineInv ? styles.forgeText : styles.actionText}>
                      {onlineInv ? 'Craft' : 'Sync'}
                    </Text>
                  </Pressable>
                </View>
              </CozyGlassCard>
            ))}
          </>
        )}
      </ScrollView>

      {/* Full Animated Chest Opening Sprint */}
      <ChestOpeningModal
        visible={Boolean(activeChest)}
        chest={activeChest}
        onClose={() => setActiveChest(null)}
        onOpened={() => {
          void loadAll();
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 8,
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: theme.textMuted },
    title: { fontSize: 19, fontWeight: '800', color: theme.textPrimary },
    resPill: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba('#F2B84B', 0.16),
    },
    resText: { fontSize: 11.5, fontWeight: '800', color: '#F2B84B' },
    tabRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 12 },
    tabBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 14,
      alignItems: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    tabText: { fontSize: 12.5, fontWeight: '700', color: theme.textSecondary },
    scroll: { paddingHorizontal: 16, paddingBottom: 40, gap: 10 },
    card: { padding: 14, gap: 10 },
    emptyCard: { padding: 24, alignItems: 'center', gap: 10 },
    weaponRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    spritePedestal: {
      width: 62,
      height: 62,
      borderRadius: 18,
      borderWidth: 1.2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    weaponSprite: { width: 48, height: 48 },
    titleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    multText: { fontSize: 13, fontWeight: '900' },
    passivePill: {
      alignSelf: 'flex-start',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    passiveText: { fontSize: 11, fontWeight: '800' },
    cardSub: { fontSize: 12, color: theme.textSecondary, lineHeight: 17 },
    reqWrap: { gap: 4, marginTop: 2 },
    progressTrack: {
      height: 5,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 999 },
    reqText: { fontSize: 11, fontWeight: '700', color: theme.textMuted },
    weaponActionRow: { flexDirection: 'row', justifyContent: 'flex-end' },
    equippedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba('#10B981', 0.16),
    },
    equippedText: { fontSize: 12, fontWeight: '800', color: '#10B981' },
    actionBtn: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    actionText: { fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
    forgeBtn: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 999,
    },
    forgeText: { fontSize: 12.5, fontWeight: '800', color: '#0B1215' },
    syncHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 12,
      borderRadius: 16,
      backgroundColor: hexToRgba('#38BDF8', 0.12),
      borderWidth: 1,
      borderColor: hexToRgba('#38BDF8', 0.3),
    },
    syncText: { flex: 1, fontSize: 12, color: theme.textSecondary, lineHeight: 17 },
  });
