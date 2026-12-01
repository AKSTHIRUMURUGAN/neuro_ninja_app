import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { socialService, type SocialLeagueEntry } from '@/services/social/social-service';

export default function SocialLeaguesScreen() {
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'league' | 'habits' | 'focus' | 'tasks'>('league');
  const [seasonKey, setSeasonKey] = useState('');
  const [board, setBoard] = useState<SocialLeagueEntry[]>([]);
  const [catBoard, setCatBoard] = useState<
    { rank: number; userId: string; displayName: string; ninjaBelt: string; completions: number; isSelf: boolean }[]
  >([]);

  const load = useCallback(async () => {
    try {
      if (tab === 'league') {
        const res = await socialService.getMyLeague();
        if (res.ok && res.data) {
          setSeasonKey(res.data.seasonKey);
          setBoard(res.data.leaderboard);
        }
      } else {
        const res = await socialService.getCategoryLeaderboard(tab);
        if (res.ok && res.data) {
          setCatBoard(res.data.leaderboard);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color="#F8FAFC" />
          </Pressable>
          <View>
            <Text style={styles.eyebrow}>WEEKLY FRIEND LEAGUE {seasonKey}</Text>
            <Text style={styles.title}>Friends Leaderboard</Text>
          </View>
        </View>

        <View style={styles.tabs}>
          {(
            [
              ['league', 'League LP'],
              ['habits', 'Habits'],
              ['focus', 'Focus'],
              ['tasks', 'Tasks'],
            ] as const
          ).map(([id, label]) => (
            <Pressable
              key={id}
              onPress={() => {
                setLoading(true);
                setTab(id);
              }}
              style={[styles.tabBtn, tab === id && styles.tabBtnActive]}
            >
              <Text style={styles.tabText}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator color="#F59E0B" style={{ marginTop: 32 }} />
        ) : tab === 'league' ? (
          board.map((row) => (
            <View key={row.userId} style={[styles.card, row.isSelf && styles.selfCard]}>
              <Text style={styles.rank}>#{row.rank}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>
                  {row.displayName} {row.isSelf ? '(You)' : ''}
                </Text>
                <Text style={styles.sub}>
                  {row.leagueTier.toUpperCase()} · {row.ninjaBelt} · {row.wins}W
                </Text>
              </View>
              <Text style={styles.lp}>{row.leaguePoints} LP</Text>
            </View>
          ))
        ) : (
          catBoard.map((row) => (
            <View key={row.userId} style={[styles.card, row.isSelf && styles.selfCard]}>
              <Text style={styles.rank}>#{row.rank}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>
                  {row.displayName} {row.isSelf ? '(You)' : ''}
                </Text>
                <Text style={styles.sub}>{row.ninjaBelt}</Text>
              </View>
              <Text style={styles.lp}>{row.completions} done</Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090D16' },
  container: { padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#131A2A', alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: '#F59E0B', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#F8FAFC', fontSize: 20, fontWeight: '800' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#111827', padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#1F2937' },
  selfCard: { borderColor: '#F59E0B' },
  rank: { color: '#F59E0B', fontWeight: '900', fontSize: 16 },
  name: { color: '#F8FAFC', fontSize: 15, fontWeight: '800' },
  sub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  lp: { color: '#FBBF24', fontWeight: '800', fontSize: 15 },
  tabs: { flexDirection: 'row', gap: 6 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: '#111827', alignItems: 'center', borderWidth: 1, borderColor: '#1F2937' },
  tabBtnActive: { borderColor: '#F59E0B', backgroundColor: '#451A03' },
  tabText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
});
