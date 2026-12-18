import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { NinjaPalette } from '@/constants/theme';
import { unifiedGamificationEngine } from '@/services/gamification/unified-gamification-engine';
import { walletService } from '@/services/wallet/wallet-service';
import { realmSyncService, type RealmBootstrapResponse } from '@/services/shinobi-realm/realm-sync-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const REALM_PORTALS = [
  {
    title: 'Personal Land',
    subtitle: '2D Isometric village, buildings & defense',
    icon: 'castle' as const,
    color: '#10B981',
    route: '/realm/land',
  },
  {
    title: 'Training & Skills',
    subtitle: '6 Attributes, Fighting Styles & Skill Tree',
    icon: 'sword-cross' as const,
    color: '#3B82F6',
    route: '/realm/training',
  },
  {
    title: 'Armory & Chests',
    subtitle: 'Gear slots, Server Chests & Crafting',
    icon: 'treasure-chest' as const,
    color: '#F59E0B',
    route: '/realm/armory',
  },
  {
    title: 'Tactical Battle',
    subtitle: 'Turn-based PvE, Ranked PvP & Replays',
    icon: 'shield-sword' as const,
    color: '#EF4444',
    route: '/realm/battle',
  },
  {
    title: 'Shadow Raids',
    subtitle: 'Co-op persistent Titan boss & phases',
    icon: 'skull-crossbones' as const,
    color: '#A855F7',
    route: '/realm/raids',
  },
  {
    title: 'Clan Capital',
    subtitle: 'Shared buildings, Stone & Clan Missions',
    icon: 'account-group' as const,
    color: '#06B6D4',
    route: '/realm/clan',
  },
  {
    title: 'Social Realm',
    subtitle: 'Habit Wars, Focus Duels, Feed & Leagues',
    icon: 'trophy-variant' as const,
    color: '#22C55E',
    route: '/social',
  },
];

export default function ShinobiRealmHomeScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bootstrap, setBootstrap] = useState<RealmBootstrapResponse | null>(null);
  const [localStats, setLocalStats] = useState<{
    level: number;
    belt: string;
    coins: number;
    stone: number;
    shards: number;
    stamina: number;
    maxStamina: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      await realmSyncService.flushPendingActions();
      const [boot, local, wallet] = await Promise.all([
        realmSyncService.fetchBootstrap(),
        unifiedGamificationEngine.getPlayerRpgState(),
        walletService.getBalance(),
      ]);
      setBootstrap(boot);
      setLocalStats({
        level: boot?.profile.playerLevel ?? local.playerLevel,
        belt: boot?.profile.ninjaBelt ?? local.ninjaBelt,
        coins: boot?.profile.coins ?? wallet.coins,
        stone: boot?.profile.castleStone ?? local.castleStone,
        shards: boot?.profile.soulShards ?? local.soulShards,
        stamina: boot?.profile.stamina ?? local.stamina,
        maxStamina: boot?.profile.maxStamina ?? local.maxStamina,
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData();
            }}
            tintColor={NinjaPalette.emerald}
          />
        }
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>SHINOBI REALM</Text>
            <Text style={styles.title}>Build Your Discipline</Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)')}
            style={styles.lifeosBtn}
          >
            <Text style={styles.lifeosBtnText}>Dojo</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={NinjaPalette.emerald} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={styles.heroCard}>
              <View style={styles.heroRow}>
                <View style={styles.avatarBadge}>
                  <MaterialCommunityIcons name="ninja" size={30} color="#F8FAFC" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroName}>
                    {bootstrap?.profile.customName ?? 'Shadow Disciple'}
                  </Text>
                  <Text style={styles.heroSub}>
                    Level {localStats?.level ?? 1} · {localStats?.belt ?? 'White Belt'}
                  </Text>
                </View>
                <View style={styles.syncPill}>
                  <Text style={styles.syncText}>
                    {bootstrap ? 'Server Synced' : 'Offline Cache'}
                  </Text>
                </View>
              </View>

              <View style={styles.resourceRow}>
                <View style={styles.resChip}>
                  <Text style={styles.resLabel}>Coins</Text>
                  <Text style={styles.resVal}>{localStats?.coins ?? 0}</Text>
                </View>
                <View style={styles.resChip}>
                  <Text style={styles.resLabel}>Stone</Text>
                  <Text style={styles.resVal}>{localStats?.stone ?? 0}</Text>
                </View>
                <View style={styles.resChip}>
                  <Text style={styles.resLabel}>Shards</Text>
                  <Text style={styles.resVal}>{localStats?.shards ?? 0}</Text>
                </View>
                <View style={styles.resChip}>
                  <Text style={styles.resLabel}>Stamina</Text>
                  <Text style={styles.resVal}>
                    {localStats?.stamina ?? 0}/{localStats?.maxStamina ?? 100}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.grid}>
              {REALM_PORTALS.map((p) => (
                <Pressable
                  key={p.route}
                  style={styles.portalCard}
                  onPress={() => router.push(p.route as never)}
                >
                  <View style={[styles.iconBox, { backgroundColor: `${p.color}22` }]}>
                    <MaterialCommunityIcons name={p.icon} size={24} color={p.color} />
                  </View>
                  <Text style={styles.portalTitle}>{p.title}</Text>
                  <Text style={styles.portalSub}>{p.subtitle}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgAlt },
  container: { padding: 16, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#131A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { color: theme.info, fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: theme.textPrimary, fontSize: 22, fontWeight: '800' },
  lifeosBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.cardBorder,
  },
  lifeosBtnText: { color: theme.textPrimary, fontWeight: '700', fontSize: 12 },
  heroCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 14,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#312E81',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroName: { color: theme.textPrimary, fontSize: 17, fontWeight: '800' },
  heroSub: { color: theme.textSecondary, fontSize: 13, marginTop: 2 },
  syncPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderWidth: 1,
    borderColor: '#334155',
  },
  syncText: { color: theme.info, fontSize: 11, fontWeight: '700' },
  resourceRow: { flexDirection: 'row', gap: 8 },
  resChip: {
    flex: 1,
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  resLabel: { color: theme.textMuted, fontSize: 11, fontWeight: '600' },
  resVal: { color: theme.textPrimary, fontSize: 15, fontWeight: '800', marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  portalCard: {
    width: '48%',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portalTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  portalSub: { color: theme.textSecondary, fontSize: 12, lineHeight: 16 },
});
