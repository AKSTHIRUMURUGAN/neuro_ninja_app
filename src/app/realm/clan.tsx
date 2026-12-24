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
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { realmSyncService } from '@/services/shinobi-realm/realm-sync-service';
import { realmEngine } from '@/services/shinobi-realm/realm-engine';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { COZY_DETAIL_ICONS } from '../../constants/cozy-icons';
import { COZY_FORGE_ICONS } from '../../assets/game-asset-registry';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

let cachedClanCapital: {
  clanId: string | null;
  capitalData: {
    clan: { clanId: string; name: string; tag: string; memberCount: number };
    capital: {
      treasuryStone: number;
      buildings: { buildingId: string; name: string; level: number; stoneRequired: number; stoneContributed: number }[];
      missions: { missionId: string; title: string; target: number; progress: number }[];
    };
  } | null;
} | null = null;

export default function RealmClanCapitalScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const [loading, setLoading] = useState(!cachedClanCapital);
  const [refreshing, setRefreshing] = useState(false);
  const [clanId, setClanId] = useState<string | null>(cachedClanCapital?.clanId ?? null);
  const [capitalData, setCapitalData] = useState(cachedClanCapital?.capitalData ?? null);

  const load = useCallback(async () => {
    try {
      const boot = await realmSyncService.fetchBootstrap().catch(() => null);
      const cid = boot?.profile.clanId ?? null;
      setClanId(cid);
      if (cid) {
        const res = await realmEngine.getClanCapital(cid);
        if (res.ok && res.data) {
          setCapitalData(res.data);
          cachedClanCapital = { clanId: cid, capitalData: res.data };
        }
      } else {
        cachedClanCapital = { clanId: null, capitalData: null };
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleContribute = async (buildingId: string) => {
    if (!clanId) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const res = await realmEngine.contributeClanStone(clanId, buildingId, 25);
    if (!res.ok) {
      showToast({ title: res.error || 'Could not contribute Stone', mood: 'sad' });
      return;
    }
    showToast({ title: '+25 Stone contributed to Clan Capital!', mood: 'happy' });
    await load();
  };

  const handleFinalizeUpgrade = async (buildingId: string) => {
    if (!clanId) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const res = await realmEngine.upgradeClanBuilding(clanId, buildingId);
    if (!res.ok) {
      showToast({ title: res.error || 'Could not upgrade building', mood: 'sad' });
      return;
    }
    showToast({ title: `Clan Building reached Level ${res.data?.newLevel}!`, mood: 'celebrate' });
    await load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#38BDF8" />

      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>CLAN REALM</Text>
          <Text style={styles.title}>Shared Clan Capital</Text>
        </View>
        <Image source={COZY_DETAIL_ICONS.clan} style={styles.headerIcon} contentFit="contain" />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
      >
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color="#38BDF8" />
            <Text style={styles.emptySub}>Opening your Clan Capital...</Text>
          </View>
        ) : !clanId || !capitalData ? (
          <CozyGlassCard moduleColor="#38BDF8" style={styles.emptyCard}>
            <Image source={COZY_DETAIL_ICONS.clan} style={styles.emptyIcon} contentFit="contain" />
            <Text style={styles.emptyTitle}>No Active Clan Yet</Text>
            <Text style={styles.emptySub}>
              Join or create a cozy Clan in Social & Clans to build a shared Capital and complete group missions together.
            </Text>
            <Pressable style={styles.joinBtn} onPress={() => router.push('/social' as never)}>
              <Text style={styles.joinText}>Explore Social & Clans</Text>
            </Pressable>
          </CozyGlassCard>
        ) : (
          <>
            <CozyGlassCard moduleColor="#38BDF8" style={styles.banner}>
              <Text style={styles.clanName}>
                {capitalData.clan.name} ({capitalData.clan.tag})
              </Text>
              <View style={styles.treasuryRow}>
                <Image source={COZY_FORGE_ICONS.forge_stone} style={{ width: 20, height: 20 }} contentFit="contain" />
                <Text style={styles.clanSub}>
                  {capitalData.clan.memberCount} Members · {capitalData.capital.treasuryStone} Treasury Stone
                </Text>
              </View>
            </CozyGlassCard>

            <Text style={styles.section}>Capital Buildings</Text>
            {capitalData.capital.buildings.map((b) => {
              const pct = Math.min(100, Math.round((b.stoneContributed / Math.max(1, b.stoneRequired)) * 100));
              const ready = b.stoneContributed >= b.stoneRequired;
              return (
                <CozyGlassCard key={b.buildingId} moduleColor={ready ? '#10B981' : '#38BDF8'} style={styles.card}>
                  <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.bName}>
                        {b.name} · Lv.{b.level}
                      </Text>
                      <Text style={styles.bSub}>
                        {b.stoneContributed} / {b.stoneRequired} Stone ({pct}%)
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => void handleContribute(b.buildingId)}
                      style={styles.contribBtn}
                    >
                      <Text style={styles.contribText}>+25</Text>
                    </Pressable>
                    {ready ? (
                      <Pressable
                        onPress={() => void handleFinalizeUpgrade(b.buildingId)}
                        style={[styles.contribBtn, { backgroundColor: '#10B981' }]}
                      >
                        <Text style={styles.contribText}>Upgrade</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: ready ? '#10B981' : '#38BDF8' }]} />
                  </View>
                </CozyGlassCard>
              );
            })}

            <Text style={styles.section}>Privacy-Safe Clan Missions</Text>
            {capitalData.capital.missions.map((m) => {
              const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
              return (
                <CozyGlassCard key={m.missionId} moduleColor="#818CF8" style={styles.card}>
                  <Text style={styles.bName}>{m.title}</Text>
                  <Text style={styles.bSub}>
                    {m.progress} / {m.target} aggregate completions ({pct}%)
                  </Text>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: '#818CF8' }]} />
                  </View>
                </CozyGlassCard>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    container: { padding: 16, paddingBottom: 40, gap: 12 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 6,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      backgroundColor: theme.glassSurface ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerIcon: { width: 34, height: 34 },
    eyebrow: { color: '#0284C7', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 },
    title: { color: theme.textPrimary, fontSize: 20, fontWeight: '900' },
    loadingWrap: { alignItems: 'center', paddingVertical: 40, gap: 10 },
    emptyCard: { padding: 22, borderRadius: 24, alignItems: 'center', gap: 10 },
    emptyIcon: { width: 64, height: 64 },
    emptyTitle: { color: theme.textPrimary, fontSize: 17, fontWeight: '900' },
    emptySub: { color: theme.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
    joinBtn: {
      backgroundColor: '#0284C7',
      paddingHorizontal: 22,
      paddingVertical: 12,
      borderRadius: 999,
      marginTop: 4,
    },
    joinText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    banner: { padding: 16, borderRadius: 22, gap: 6 },
    clanName: { color: theme.textPrimary, fontSize: 18, fontWeight: '900' },
    treasuryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    clanSub: { color: theme.textSecondary, fontSize: 12.5, fontWeight: '700' },
    section: { color: theme.textPrimary, fontSize: 15, fontWeight: '900', marginTop: 4 },
    card: { padding: 14, borderRadius: 22, gap: 8 },
    cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    bName: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
    bSub: { color: theme.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 2 },
    contribBtn: {
      backgroundColor: '#0284C7',
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    },
    contribText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
    progressTrack: {
      height: 7,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.textMuted, 0.16),
      overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 999 },
  });
