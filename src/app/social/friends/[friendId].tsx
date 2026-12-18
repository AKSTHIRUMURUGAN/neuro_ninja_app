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
import { router, useLocalSearchParams } from 'expo-router';
import { socialService } from '@/services/social/social-service';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function FriendProfileScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { friendId } = useLocalSearchParams<{ friendId: string }>();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<{
    userId: string;
    displayName: string;
    ninjaTag: string;
    playerLevel: number;
    ninjaBelt: string;
    trophies: number;
    league: string;
    landId: string;
    badges: { title?: string }[];
  } | null>(null);

  const load = useCallback(async () => {
    if (!friendId) return;
    try {
      const res = await socialService.getFriendProfile(friendId);
      if (res.ok && res.data) setProfile(res.data);
    } finally {
      setLoading(false);
    }
  }, [friendId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRemove = () => {
    if (!friendId) return;
    Alert.alert('Remove Friend?', 'This revokes friend-only progress visibility.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await socialService.removeFriend(friendId);
          router.back();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View>
            <Text style={styles.eyebrow}>FRIEND PROFILE</Text>
            <Text style={styles.title}>{profile?.displayName ?? 'Shinobi'}</Text>
          </View>
        </View>

        {loading || !profile ? (
          <ActivityIndicator color="#10B981" style={{ marginTop: 32 }} />
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.name}>{profile.displayName}</Text>
              <Text style={styles.sub}>
                {profile.ninjaTag} · Lv.{profile.playerLevel} · {profile.ninjaBelt}
              </Text>
              <Text style={styles.league}>
                {profile.league} · {profile.trophies} Trophies
              </Text>
            </View>

            <Pressable
              onPress={() => router.push(`/realm/land?landId=${profile.landId}` as never)}
              style={styles.primaryBtn}
            >
              <Text style={styles.btnText}>Visit Personal Land (Read-Only)</Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/social/rooms/create' as never)}
              style={[styles.primaryBtn, { backgroundColor: '#10B981' }]}
            >
              <Text style={styles.btnText}>Challenge to Room</Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                await socialService.muteFriend(profile.userId, true);
                Alert.alert('Muted', 'Friend feed updates muted.');
              }}
              style={[styles.primaryBtn, { backgroundColor: '#334155' }]}
            >
              <Text style={styles.btnText}>Mute Feed Updates</Text>
            </Pressable>

            <Pressable onPress={handleRemove} style={[styles.primaryBtn, { backgroundColor: '#7F1D1D' }]}>
              <Text style={styles.btnText}>Remove Friend</Text>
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
  eyebrow: { color: theme.primary, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  card: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 18, borderRadius: 24, borderWidth: 1, borderColor: '#1F2937', gap: 6,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  name: { color: theme.textPrimary, fontSize: 18, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 13 },
  league: { color: theme.warning, fontSize: 13, fontWeight: '700' },
  primaryBtn: { backgroundColor: '#2563EB', paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
