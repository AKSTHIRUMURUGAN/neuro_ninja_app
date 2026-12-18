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
import { router, useLocalSearchParams } from 'expo-router';
import { socialService, type SocialRoom } from '@/services/social/social-service';
import type { NinjaThemeTokens } from '../../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../../context/theme-context';

export default function SocialRoomResultScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const [loading, setLoading] = useState(true);
  const [room, setRoom] = useState<SocialRoom | null>(null);
  const [standings, setStandings] = useState<
    { rank: number; userId: string; displayName: string; teamId: string | null; roomPoints: number; outcome: string }[]
  >([]);

  const load = useCallback(async () => {
    if (!roomId) return;
    try {
      const res = await socialService.getRoomResult(roomId);
      if (res.ok && res.data) {
        setRoom(res.data.room);
        setStandings(res.data.standings);
      }
    } finally {
      setLoading(false);
    }
  }, [roomId]);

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
            <Text style={styles.eyebrow}>FINAL SETTLEMENT</Text>
            <Text style={styles.title}>{room?.title ?? 'Room Result'}</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color="#F59E0B" style={{ marginTop: 32 }} />
        ) : (
          <>
            {standings.map((s) => (
              <View key={s.userId} style={[styles.card, s.rank === 1 && styles.winnerCard]}>
                <Text style={styles.rank}>#{s.rank}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{s.displayName}</Text>
                  <Text style={styles.sub}>
                    {s.outcome.toUpperCase()} {s.teamId ? `· ${s.teamId.toUpperCase()}` : ''}
                  </Text>
                </View>
                <Text style={styles.pts}>{s.roomPoints} RP</Text>
              </View>
            ))}

            <Pressable
              onPress={() => router.replace('/social/rooms/create' as never)}
              style={styles.rematchBtn}
            >
              <Text style={styles.rematchText}>Rematch in New Room</Text>
            </Pressable>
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
  winnerCard: { borderColor: theme.warning, backgroundColor: '#451A03' },
  rank: { color: theme.warning, fontWeight: '900', fontSize: 16 },
  name: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 12 },
  pts: { color: theme.primary, fontWeight: '800', fontSize: 15 },
  rematchBtn: { backgroundColor: theme.primary, paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  rematchText: { color: '#052E16', fontWeight: '800', fontSize: 15 },
});
