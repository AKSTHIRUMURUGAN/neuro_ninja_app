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
import { realmSyncService } from '@/services/shinobi-realm/realm-sync-service';
import { realmEngine } from '@/services/shinobi-realm/realm-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function RealmClanCapitalScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [clanId, setClanId] = useState<string | null>(null);
  const [capitalData, setCapitalData] = useState<{
    clan: { clanId: string; name: string; tag: string; memberCount: number };
    capital: {
      treasuryStone: number;
      buildings: { buildingId: string; name: string; level: number; stoneRequired: number; stoneContributed: number }[];
      missions: { missionId: string; title: string; target: number; progress: number }[];
    };
  } | null>(null);

  const load = useCallback(async () => {
    try {
      const boot = await realmSyncService.fetchBootstrap();
      const cid = boot?.profile.clanId ?? null;
      setClanId(cid);
      if (cid) {
        const res = await realmEngine.getClanCapital(cid);
        if (res.ok && res.data) {
          setCapitalData(res.data);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleContribute = async (buildingId: string) => {
    if (!clanId) return;
    const res = await realmEngine.contributeClanStone(clanId, buildingId, 25);
    if (!res.ok) {
      Alert.alert('Clan Contribution', res.error || 'Could not contribute Stone');
      return;
    }
    Alert.alert('Contributed!', 'Added 25 Castle Stone to your Clan Capital.');
    await load();
  };

  const handleFinalizeUpgrade = async (buildingId: string) => {
    if (!clanId) return;
    const res = await realmEngine.upgradeClanBuilding(clanId, buildingId);
    if (!res.ok) {
      Alert.alert('Clan Upgrade', res.error || 'Could not upgrade building');
      return;
    }
    Alert.alert('Clan Building Upgraded!', `Reached Level ${res.data?.newLevel}`);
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
            <Text style={styles.eyebrow}>CLAN REALM</Text>
            <Text style={styles.title}>Shared Clan Capital</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color="#06B6D4" style={{ marginTop: 40 }} />
        ) : !clanId || !capitalData ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No Active Clan</Text>
            <Text style={styles.emptySub}>
              Join or create a Clan in Friends & Clans to build a shared Clan Capital together.
            </Text>
            <Pressable style={styles.joinBtn} onPress={() => router.push('/lifeos/friends' as never)}>
              <Text style={styles.joinText}>Open Clans & Friends</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.banner}>
              <Text style={styles.clanName}>
                {capitalData.clan.name} ({capitalData.clan.tag})
              </Text>
              <Text style={styles.clanSub}>
                {capitalData.clan.memberCount} Members · Treasury: {capitalData.capital.treasuryStone} Stone
              </Text>
            </View>

            <Text style={styles.section}>Capital Buildings</Text>
            {capitalData.capital.buildings.map((b) => (
              <View key={b.buildingId} style={styles.card}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bName}>
                    {b.name} (Lv.{b.level})
                  </Text>
                  <Text style={styles.bSub}>
                    {b.stoneContributed} / {b.stoneRequired} Stone
                  </Text>
                </View>
                <Pressable
                  onPress={() => void handleContribute(b.buildingId)}
                  style={styles.contribBtn}
                >
                  <Text style={styles.contribText}>+25 Stone</Text>
                </Pressable>
                {b.stoneContributed >= b.stoneRequired ? (
                  <Pressable
                    onPress={() => void handleFinalizeUpgrade(b.buildingId)}
                    style={[styles.contribBtn, { backgroundColor: '#10B981' }]}
                  >
                    <Text style={styles.contribText}>Upgrade</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}

            <Text style={styles.section}>Privacy-Safe Clan Missions</Text>
            {capitalData.capital.missions.map((m) => (
              <View key={m.missionId} style={styles.card}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bName}>{m.title}</Text>
                  <Text style={styles.bSub}>
                    {m.progress} / {m.target} aggregate completions
                  </Text>
                </View>
              </View>
            ))}
          </>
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
  eyebrow: { color: '#06B6D4', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  emptyCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    padding: 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  emptyTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  emptySub: { color: theme.textSecondary, fontSize: 13 },
  joinBtn: { backgroundColor: '#0891B2', paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  joinText: { color: '#FFFFFF', fontWeight: '800' },
  banner: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#0891B2',
  },
  clanName: { color: theme.textPrimary, fontSize: 17, fontWeight: '800' },
  clanSub: { color: theme.info, fontSize: 12, marginTop: 4 },
  section: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    padding: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 10,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  bName: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  bSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  contribBtn: { backgroundColor: '#0891B2', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  contribText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
