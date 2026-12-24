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
import { realmEngine, type RaidData } from '@/services/shinobi-realm/realm-engine';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../components/ui/CozyGlassKit';
import { COZY_DETAIL_ICONS } from '../../constants/cozy-icons';
import { getBossMasterSprite } from '../../assets/game-asset-registry';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';

let cachedRaids: RaidData[] | null = null;

export default function RealmRaidsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();
  const [loading, setLoading] = useState(!cachedRaids);
  const [refreshing, setRefreshing] = useState(false);
  const [raids, setRaids] = useState<RaidData[]>(cachedRaids ?? []);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [leaderboardByRaid, setLeaderboardByRaid] = useState<
    Record<string, { userId: string; userName: string; totalDamage: number; attacks: number }[]>
  >({});

  const loadLeaderboard = async (raidId: string) => {
    void Haptics.selectionAsync();
    const res = await realmEngine.getRaidDetail(raidId);
    if (res.ok && res.data) {
      setLeaderboardByRaid((prev) => ({ ...prev, [raidId]: res.data!.leaderboard }));
    }
  };

  const load = useCallback(async () => {
    try {
      const res = await realmEngine.getRaids();
      if (res.ok && res.data) {
        setRaids(res.data);
        cachedRaids = res.data;
        setErrorMsg(null);
      } else {
        setErrorMsg(res.error || 'Sign in to join Shadow Raids');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAttack = async (raidId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const res = await realmEngine.attackRaid(raidId);
    if (!res.ok) {
      showToast({ title: res.error || 'Could not strike raid boss', mood: 'sad' });
      return;
    }
    showToast({
      title: `Dealt ${res.data?.contribution.damage ?? 0} DMG · +${res.data?.contribution.coinsEarned ?? 0} Coins!`,
      mood: 'celebrate',
    });
    await load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CozyScreenBackdrop moduleColor="#A855F7" />

      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>CO-OP SHADOW RAIDS</Text>
          <Text style={styles.title}>World Titan Raids</Text>
        </View>
        <Image source={COZY_DETAIL_ICONS.boss} style={styles.headerIcon} contentFit="contain" />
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
            <ActivityIndicator color="#A855F7" />
            <Text style={styles.hpText}>Summoning active Titans...</Text>
          </View>
        ) : errorMsg ? (
          <CozyGlassCard moduleColor="#A855F7" style={styles.card}>
            <Image source={COZY_DETAIL_ICONS.boss} style={{ width: 58, height: 58, alignSelf: 'center' }} contentFit="contain" />
            <Text style={[styles.bossName, { textAlign: 'center' }]}>Sign In for Co-op Raids</Text>
            <Text style={[styles.hpText, { textAlign: 'center', lineHeight: 19 }]}>
              {errorMsg === 'Unauthorized'
                ? 'Connect your account via Cloud Sync to battle Titan raids with your clan and earn shared bounties.'
                : errorMsg}
            </Text>
            <Pressable
              onPress={() => router.push('/settings/cloud-sync' as any)}
              style={styles.atkBtn}
            >
              <Text style={styles.atkText}>Open Cloud Sync</Text>
            </Pressable>
          </CozyGlassCard>
        ) : (
          raids.map((r) => {
            const pct = Math.max(0, Math.min(100, Math.round((r.hp / Math.max(1, r.maxHp)) * 100)));
            const phaseLabel = r.phaseNames?.[r.phase - 1] ?? `Phase ${r.phase}`;
            return (
              <CozyGlassCard key={r.raidId} moduleColor="#A855F7" style={styles.card}>
                <View style={styles.bossTopRow}>
                  <Image
                    source={getBossMasterSprite(r.bossName, false) as any}
                    style={styles.bossSprite}
                    contentFit="contain"
                  />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.bossName}>{r.bossName}</Text>
                    <Text style={styles.phaseText}>
                      {phaseLabel} · {r.status.toUpperCase()}
                    </Text>
                    <Text style={styles.hpText}>
                      {r.hp.toLocaleString()} / {r.maxHp.toLocaleString()} HP ({pct}%)
                    </Text>
                  </View>
                </View>
                <View style={styles.barBg}>
                  <View style={[styles.barFill, { width: `${pct}%` }]} />
                </View>
                <View style={styles.btnRow}>
                  <Pressable
                    disabled={r.status !== 'active'}
                    onPress={() => void handleAttack(r.raidId)}
                    style={[styles.atkBtn, { flex: 1.4 }, r.status !== 'active' && { opacity: 0.5 }]}
                  >
                    <Text style={styles.atkText}>Strike (20 Stamina)</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void loadLeaderboard(r.raidId)}
                    style={[styles.secBtn, { flex: 1 }]}
                  >
                    <Text style={styles.secText}>Leaderboard</Text>
                  </Pressable>
                </View>
                {leaderboardByRaid[r.raidId] ? (
                  <View style={styles.leaderBox}>
                    {leaderboardByRaid[r.raidId].map((entry, idx) => (
                      <View key={entry.userId} style={styles.leaderRow}>
                        <Text style={styles.leaderRank}>#{idx + 1}</Text>
                        <Text style={styles.leaderName} numberOfLines={1}>{entry.userName}</Text>
                        <Text style={styles.leaderDmg}>{entry.totalDamage.toLocaleString()} DMG</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </CozyGlassCard>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    container: { padding: 16, paddingBottom: 40, gap: 14 },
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
    eyebrow: { color: '#9333EA', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 },
    title: { color: theme.textPrimary, fontSize: 20, fontWeight: '900' },
    loadingWrap: { alignItems: 'center', paddingVertical: 40, gap: 10 },
    card: { borderRadius: 24, padding: 16, gap: 10 },
    bossTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    bossSprite: { width: 64, height: 64 },
    bossName: { color: theme.textPrimary, fontSize: 17, fontWeight: '900' },
    phaseText: { color: '#9333EA', fontSize: 11.5, fontWeight: '800' },
    barBg: {
      height: 9,
      backgroundColor: hexToRgba(theme.textMuted, 0.16),
      borderRadius: 999,
      overflow: 'hidden',
    },
    barFill: { height: '100%', backgroundColor: '#A855F7', borderRadius: 999 },
    hpText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
    btnRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    atkBtn: {
      backgroundColor: '#9333EA',
      paddingVertical: 12,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    atkText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    secBtn: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingVertical: 12,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secText: { color: theme.textPrimary, fontWeight: '800', fontSize: 13 },
    leaderBox: {
      marginTop: 4,
      padding: 10,
      borderRadius: 14,
      backgroundColor: hexToRgba(theme.surface, 0.72),
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 6,
    },
    leaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    leaderRank: { fontSize: 12, fontWeight: '900', color: '#9333EA', width: 24 },
    leaderName: { flex: 1, fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
    leaderDmg: { fontSize: 12, fontWeight: '800', color: theme.textSecondary },
  });
