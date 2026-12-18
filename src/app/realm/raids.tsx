import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { realmEngine, type RaidData } from '@/services/shinobi-realm/realm-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function RealmRaidsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [raids, setRaids] = useState<RaidData[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [leaderboardByRaid, setLeaderboardByRaid] = useState<
    Record<string, { userId: string; userName: string; totalDamage: number; attacks: number }[]>
  >({});

  const loadLeaderboard = async (raidId: string) => {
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
        setErrorMsg(null);
      } else {
        setErrorMsg(res.error || 'Sign in to join Shadow Raids');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAttack = async (raidId: string) => {
    const res = await realmEngine.attackRaid(raidId);
    if (!res.ok) {
      Alert.alert('Raid Strike', res.error || 'Could not strike raid boss');
      return;
    }
    Alert.alert(
      'Raid Strike Landed!',
      `Dealt ${res.data?.contribution.damage ?? 0} DMG · +${res.data?.contribution.coinsEarned ?? 0} Coins`
    );
    await load();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View>
            <Text style={styles.eyebrow}>CO-OP SHADOW RAIDS</Text>
            <Text style={styles.title}>Persistent World Bosses</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color="#A855F7" style={{ marginTop: 40 }} />
        ) : errorMsg ? (
          <View style={styles.card}>
            <Text style={styles.bossName}>Sign In Required for Shadow Raids</Text>
            <Text style={styles.hpText}>
              {errorMsg === 'Unauthorized'
                ? 'Connect your account via Cloud Sync to join co-op Titan raids and claim server bounties.'
                : errorMsg}
            </Text>
            <Pressable
              onPress={() => router.push('/settings/cloud-sync' as any)}
              style={styles.atkBtn}
            >
              <Text style={styles.atkText}>Open Cloud Sync</Text>
            </Pressable>
          </View>
        ) : (
          raids.map((r) => {
            const pct = Math.max(0, Math.min(100, Math.round((r.hp / Math.max(1, r.maxHp)) * 100)));
            const phaseLabel = r.phaseNames?.[r.phase - 1] ?? `Phase ${r.phase}`;
            return (
              <View key={r.raidId} style={styles.card}>
                <Text style={styles.bossName}>{r.bossName}</Text>
                <Text style={styles.phaseText}>
                  {phaseLabel} · {r.status.toUpperCase()}
                </Text>
                <View style={styles.barBg}>
                  <View style={[styles.barFill, { width: `${pct}%` }]} />
                </View>
                <Text style={styles.hpText}>
                  {r.hp.toLocaleString()} / {r.maxHp.toLocaleString()} HP ({pct}%)
                </Text>
                <Pressable
                  disabled={r.status !== 'active'}
                  onPress={() => void handleAttack(r.raidId)}
                  style={[styles.atkBtn, r.status !== 'active' && { opacity: 0.5 }]}
                >
                  <Text style={styles.atkText}>Strike Boss (20 Stamina)</Text>
                </Pressable>
                <Pressable
                  onPress={() => void loadLeaderboard(r.raidId)}
                  style={[styles.atkBtn, { backgroundColor: '#1E293B', marginTop: 2 }]}
                >
                  <Text style={styles.atkText}>View Raid Leaderboard</Text>
                </Pressable>
                {leaderboardByRaid[r.raidId] ? (
                  <View style={{ marginTop: 6, gap: 4 }}>
                    {leaderboardByRaid[r.raidId].map((entry, idx) => (
                      <Text key={entry.userId} style={styles.hpText}>
                        #{idx + 1} {entry.userName} — {entry.totalDamage.toLocaleString()} DMG ({entry.attacks}x)
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgAlt },
  container: { padding: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#131A2A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { color: '#A855F7', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  errorText: { color: '#F87171', fontSize: 14 },
  card: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#4C1D95',
    gap: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  bossName: { color: theme.textPrimary, fontSize: 17, fontWeight: '800' },
  phaseText: { color: '#C084FC', fontSize: 12, fontWeight: '700' },
  barBg: { height: 10, backgroundColor: theme.cardBorder, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#A855F7' },
  hpText: { color: theme.textSecondary, fontSize: 12, fontWeight: '600' },
  atkBtn: {
    backgroundColor: '#9333EA',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  atkText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
