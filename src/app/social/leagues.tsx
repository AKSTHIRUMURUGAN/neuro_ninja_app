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
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function SocialLeaguesScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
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
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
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

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgAlt },
  container: { padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#131A2A', alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: theme.warning, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 14, borderRadius: 24, borderWidth: 1, borderColor: '#1F2937',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  selfCard: { borderColor: theme.warning },
  rank: { color: theme.warning, fontWeight: '900', fontSize: 16 },
  name: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  lp: { color: theme.warning, fontWeight: '800', fontSize: 15 },
  tabs: { flexDirection: 'row', gap: 6 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, alignItems: 'center', borderWidth: 1, borderColor: '#1F2937' },
  tabBtnActive: { borderColor: theme.warning, backgroundColor: '#451A03' },
  tabText: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
});
