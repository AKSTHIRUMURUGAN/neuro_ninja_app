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
import { socialService, type SocialFeedItem } from '@/services/social/social-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const REACTIONS: { type: 'cheer' | 'clap' | 'fire'; label: string }[] = [
  { type: 'cheer', label: '🙌 Cheer' },
  { type: 'fire', label: '🔥 Fire' },
  { type: 'clap', label: '👏 Clap' },
];

export default function SocialActivityFeedScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<SocialFeedItem[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await socialService.getFeed();
      if (res.ok && res.data?.items) setItems(res.data.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const react = async (activityId: string, type: 'cheer' | 'clap' | 'fire') => {
    await socialService.sendReaction(activityId, type);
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
            <Text style={styles.eyebrow}>FRIEND ACTIVITY</Text>
            <Text style={styles.title}>Privacy-Safe Feed</Text>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color="#38BDF8" style={{ marginTop: 32 }} />
        ) : items.length === 0 ? (
          <Text style={styles.sub}>No friend activity yet. Reactions never farm score.</Text>
        ) : (
          items.map((it) => (
            <View key={it.activityId} style={styles.card}>
              <Text style={styles.actor}>{it.actorName}</Text>
              <Text style={styles.event}>
                Completed {it.eventType.replace(/_/g, ' ')} ({String(it.safePayload?.category ?? 'focus')})
              </Text>
              <View style={styles.reactRow}>
                {REACTIONS.map((r) => (
                  <Pressable
                    key={r.type}
                    onPress={() => void react(it.activityId, r.type)}
                    style={styles.reactBtn}
                  >
                    <Text style={styles.reactText}>
                      {r.label} ({it.reactions?.filter((x) => x.type === r.type).length ?? 0})
                    </Text>
                  </Pressable>
                ))}
              </View>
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
  eyebrow: { color: theme.info, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 13 },
  card: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 14, borderRadius: 24, borderWidth: 1, borderColor: '#1F2937', gap: 6,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  actor: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  event: { color: theme.textSecondary, fontSize: 13 },
  reactRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  reactBtn: { backgroundColor: theme.cardBorder, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  reactText: { color: theme.textPrimary, fontSize: 11, fontWeight: '700' },
});
