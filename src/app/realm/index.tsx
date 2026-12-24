import React, { useCallback, useState } from 'react';
import {
  Pressable,
  RefreshControl,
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
import { unifiedGamificationEngine } from '../../services/gamification/unified-gamification-engine';
import { walletService } from '../../services/wallet/wallet-service';
import { villainEngine } from '../../services/villains/villain-engine';
import { realmSyncService } from '../../services/shinobi-realm/realm-sync-service';
import { resolveMascotSource } from '../../constants/mascots';
import { COZY_DETAIL_ICONS, type CozyIconName } from '../../constants/cozy-icons';
import {
  COZY_FORGE_ICONS,
  getBossMasterSprite,
  UI_GAME_ICONS,
} from '../../assets/game-asset-registry';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface RealmSnapshot {
  level: number;
  belt: string;
  coins: number;
  stone: number;
  shards: number;
  stamina: number;
  maxStamina: number;
  unopenedChests: number;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossEnraged: boolean;
  isOnline: boolean;
}

const PORTALS: {
  id: string;
  title: string;
  subtitle: string;
  clayIcon: CozyIconName;
  color: string;
  route: string;
}[] = [
  {
    id: 'village',
    title: 'My Village',
    subtitle: 'Buildings, passive Coins & defense',
    clayIcon: 'citadel',
    color: '#10B981',
    route: '/realm/land',
  },
  {
    id: 'bosses',
    title: 'Bosses & Raids',
    subtitle: 'Daily Boss, Titan & Co-op Raids',
    clayIcon: 'boss',
    color: '#E57373',
    route: '/lifeos/villains',
  },
  {
    id: 'armory',
    title: 'Armory & Forge',
    subtitle: '40 Weapons, 6 Chests & Forge',
    clayIcon: 'forge',
    color: '#F2B84B',
    route: '/realm/armory',
  },
  {
    id: 'training',
    title: 'Training & Quests',
    subtitle: '6 Attributes, Styles & Bounties',
    clayIcon: 'challenge',
    color: '#818CF8',
    route: '/realm/training',
  },
  {
    id: 'social',
    title: 'Social & Clan',
    subtitle: 'Friends, Duels, Clan Capital & PvP',
    clayIcon: 'clan',
    color: '#38BDF8',
    route: '/social',
  },
];

let cachedRealmSnap: RealmSnapshot | null = null;

export default function ShinobiRealmHomeScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [refreshing, setRefreshing] = useState(false);
  const [snap, setSnap] = useState<RealmSnapshot>(
    () =>
      cachedRealmSnap ?? {
        level: 1,
        belt: 'White Belt',
        coins: 0,
        stone: 0,
        shards: 0,
        stamina: 50,
        maxStamina: 100,
        unopenedChests: 0,
        bossName: 'Daily Boss',
        bossHp: 500,
        bossMaxHp: 500,
        bossEnraged: false,
        isOnline: false,
      }
  );

  const loadData = useCallback(async () => {
    try {
      // Phase 1: Instant local DB/state hydration (never blocked by network)
      const [local, wallet, chests, boss] = await Promise.all([
        unifiedGamificationEngine.getPlayerRpgState(),
        walletService.getBalance(),
        unifiedGamificationEngine.getChests(),
        villainEngine.getActiveDailyVillain(),
      ]);

      const unopened = chests.filter((c) => c.status === 'unopened').length;
      const localSnap: RealmSnapshot = {
        level: cachedRealmSnap?.isOnline ? cachedRealmSnap.level : local.playerLevel,
        belt: cachedRealmSnap?.isOnline ? cachedRealmSnap.belt : local.ninjaBelt,
        coins: wallet.coins,
        stone: local.castleStone,
        shards: local.soulShards,
        stamina: local.stamina,
        maxStamina: local.maxStamina,
        unopenedChests: unopened,
        bossName: boss?.name ?? 'Daily Boss',
        bossHp: boss?.currentHp ?? 500,
        bossMaxHp: boss?.maxHp ?? 500,
        bossEnraged: Boolean(boss?.isEnraged),
        isOnline: cachedRealmSnap?.isOnline ?? false,
      };
      cachedRealmSnap = localSnap;
      setSnap(localSnap);
      setRefreshing(false);

      // Phase 2: Non-blocking background sync
      void realmSyncService.flushPendingActions().catch(() => {});
      void realmSyncService
        .fetchBootstrap()
        .then((boot) => {
          if (!boot) return;
          setSnap((prev) => {
            const next: RealmSnapshot = {
              ...prev,
              level: boot.profile.playerLevel ?? prev.level,
              belt: boot.profile.ninjaBelt ?? prev.belt,
              isOnline: true,
            };
            cachedRealmSnap = next;
            return next;
          });
        })
        .catch(() => {});
    } catch (e) {
      console.warn('[ShinobiRealm] load error:', e);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const bossPct = Math.max(0, Math.min(100, Math.round((snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100)));
  const kageMessage =
    snap.unopenedChests > 0
      ? `${snap.unopenedChests} unopened chest${snap.unopenedChests === 1 ? '' : 's'} waiting in Armory & Forge!`
      : snap.bossEnraged
        ? `${snap.bossName} is enraged! Double bounties tonight.`
        : `${snap.bossName} is at ${bossPct}% HP. Keep up your rhythm!`;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#10B981" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>KAGE · UNIFIED WORLD</Text>
          <Text style={styles.title}>Shinobi Realm</Text>
        </View>
        <TouchableOpacity
          style={[
            styles.statusPill,
            {
              backgroundColor: hexToRgba(snap.isOnline ? '#10B981' : '#94A3B8', 0.16),
            },
          ]}
          onPress={() => router.push('/settings/cloud-sync' as any)}
        >
          <View
            style={[
              styles.statusDot,
              { backgroundColor: snap.isOnline ? '#10B981' : '#94A3B8' },
            ]}
          />
          <Text style={styles.statusText}>{snap.isOnline ? 'Synced' : 'Local'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData();
            }}
          />
        }
      >
        {/* Kage Hero Card */}
        <CozyGlassCard moduleColor="#10B981" style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.beltBadge}>
                LV {snap.level} · {snap.belt.toUpperCase()}
              </Text>
              <Text style={styles.heroMsg}>{kageMessage}</Text>
            </View>
            <View style={styles.mascotWrap}>
              <Image
                source={resolveMascotSource(snap.unopenedChests > 0 ? 'celebrating' : 'idle', 78)}
                style={styles.mascot}
                contentFit="contain"
              />
            </View>
          </View>

          {/* Unified Live Resources with Cozy 3D Clay Icons */}
          <View style={styles.resStrip}>
            <View style={styles.resItem}>
              <Image source={UI_GAME_ICONS.res_gold} style={styles.resIcon} contentFit="contain" />
              <Text style={[styles.resVal, { color: '#D97706' }]}>{snap.coins}</Text>
              <Text style={styles.resLbl}>Coins</Text>
            </View>
            <View style={styles.resItem}>
              <Image source={COZY_FORGE_ICONS.forge_stone} style={styles.resIcon} contentFit="contain" />
              <Text style={[styles.resVal, { color: theme.textPrimary }]}>{snap.stone}</Text>
              <Text style={styles.resLbl}>Stone</Text>
            </View>
            <View style={styles.resItem}>
              <Image source={COZY_FORGE_ICONS.soul_shard} style={styles.resIcon} contentFit="contain" />
              <Text style={[styles.resVal, { color: '#8B5CF6' }]}>{snap.shards}</Text>
              <Text style={styles.resLbl}>Shards</Text>
            </View>
            <View style={styles.resItem}>
              <Ionicons name="flash" size={18} color="#10B981" />
              <Text style={[styles.resVal, { color: '#10B981' }]}>
                {snap.stamina}/{snap.maxStamina}
              </Text>
              <Text style={styles.resLbl}>Stamina</Text>
            </View>
          </View>
        </CozyGlassCard>

        {/* Live Daily Boss Progress */}
        <CozyGlassCard
          moduleColor={snap.bossEnraged ? '#EF4444' : '#E57373'}
          style={styles.bossCard}
          onPress={() => router.push('/lifeos/villains' as any)}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Image
              source={getBossMasterSprite(snap.bossName, false) as any}
              style={{ width: 54, height: 54 }}
              contentFit="contain"
            />
            <View style={{ flex: 1, gap: 3 }}>
              <View style={styles.bossTop}>
                <Text style={styles.bossKicker}>
                  {snap.bossEnraged ? 'ENRAGED · 2× BOUNTY' : 'ACTIVE DAILY BOSS'}
                </Text>
                <Text style={styles.bossHp}>{snap.bossHp}/{snap.bossMaxHp} HP</Text>
              </View>
              <Text style={styles.bossName}>{snap.bossName}</Text>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${bossPct}%`,
                  backgroundColor: snap.bossEnraged ? '#EF4444' : '#E57373',
                },
              ]}
            />
          </View>
            </View>
          </View>
        </CozyGlassCard>

        {/* 5 Clean Zero-Duplicate Portals */}
        <Text style={styles.sectionTitle}>Explore Your Realm</Text>
        <View style={styles.portals}>
          {PORTALS.map((p) => (
            <Pressable
              key={p.id}
              style={styles.portalCard}
              onPress={() => {
                void Haptics.selectionAsync();
                router.push(p.route as any);
              }}
            >
              <View style={[styles.portalIcon, { backgroundColor: hexToRgba(p.color, 0.14) }]}>
                <Image
                  source={COZY_DETAIL_ICONS[p.clayIcon]}
                  style={{ width: 36, height: 36 }}
                  contentFit="contain"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.portalTitle}>{p.title}</Text>
                <Text style={styles.portalSub}>{p.subtitle}</Text>
              </View>
              {p.id === 'armory' && snap.unopenedChests > 0 ? (
                <View style={styles.chestBadge}>
                  <Text style={styles.chestBadgeText}>{snap.unopenedChests}</Text>
                </View>
              ) : (
                <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
              )}
            </Pressable>
          ))}
        </View>

        {/* Secondary Shortcuts */}
        <View style={styles.quickRow}>
          <TouchableOpacity
            style={styles.quickChip}
            onPress={() => router.push('/lifeos/challenges' as any)}
          >
            <Ionicons name="trophy-outline" size={14} color={theme.textSecondary} />
            <Text style={styles.quickText}>Quests</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickChip}
            onPress={() => router.push('/realm/clan' as any)}
          >
            <Ionicons name="shield-half-outline" size={14} color={theme.textSecondary} />
            <Text style={styles.quickText}>Clan Capital</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickChip}
            onPress={() => router.push('/realm/battle' as any)}
          >
            <Ionicons name="game-controller-outline" size={14} color={theme.textSecondary} />
            <Text style={styles.quickText}>Battle</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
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
      gap: 10,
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
    title: { fontSize: 21, fontWeight: '800', color: theme.textPrimary },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
    },
    statusDot: { width: 7, height: 7, borderRadius: 4 },
    statusText: { fontSize: 11.5, fontWeight: '700', color: theme.textPrimary },
    scroll: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
    heroCard: { padding: 18, gap: 14 },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    beltBadge: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8, color: '#10B981' },
    heroMsg: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: theme.textPrimary },
    mascotWrap: {
      width: 86,
      height: 86,
      borderRadius: 28,
      backgroundColor: 'rgba(16, 185, 129, 0.14)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    mascot: { width: 78, height: 78 },
    resStrip: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
    },
    resItem: { alignItems: 'center', gap: 2 },
    resIcon: { width: 20, height: 20, marginBottom: 1 },
    resVal: { fontSize: 15, fontWeight: '900' },
    resLbl: { fontSize: 10.5, fontWeight: '700', color: theme.textSecondary },
    bossCard: { padding: 16, gap: 6 },
    bossTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    bossKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, color: '#E57373' },
    bossHp: { fontSize: 12, fontWeight: '800', color: theme.textSecondary },
    bossName: { fontSize: 16.5, fontWeight: '800', color: theme.textPrimary },
    progressTrack: {
      height: 7,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
      marginTop: 4,
    },
    progressFill: { height: '100%', borderRadius: 999 },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary, marginTop: 2 },
    portals: { gap: 10 },
    portalCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 22,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    portalIcon: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    portalTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    portalSub: { fontSize: 12, color: theme.textSecondary, marginTop: 1 },
    chestBadge: {
      minWidth: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: '#F2B84B',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
    },
    chestBadgeText: { fontSize: 12, fontWeight: '900', color: '#0B1215' },
    quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
    quickChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    quickText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
  });
