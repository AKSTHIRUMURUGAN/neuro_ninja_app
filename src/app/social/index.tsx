import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { socialService, type SocialRoom } from '@/services/social/social-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function SocialRealmHomeScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState<SocialRoom[]>([]);
  const [invites, setInvites] = useState<{ roomId: string; title: string; template: string }[]>([]);
  const [joinCode, setJoinCode] = useState('');

  const load = useCallback(async () => {
    try {
      await socialService.flushSocialEvents();
      const [res, invRes] = await Promise.all([
        socialService.getRooms(),
        socialService.getRoomInvites(),
      ]);
      if (res.ok && res.data?.rooms) setRooms(res.data.rooms);
      if (invRes.ok && invRes.data?.invites) setInvites(invRes.data.invites);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleJoinCode = async () => {
    if (!joinCode.trim()) return;
    const res = await socialService.joinRoomByCode(joinCode.trim());
    if (!res.ok || !res.data?.roomId) {
      Alert.alert('Join Room', res.error || 'Invalid or expired room code');
      return;
    }
    setJoinCode('');
    router.push(`/social/rooms/${res.data.roomId}` as never);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>SOCIAL REALM</Text>
            <Text style={styles.title}>Become Better Together</Text>
          </View>
          <Pressable onPress={() => router.push('/social/settings' as never)} style={[styles.backBtn, { marginRight: 2 }]}>
            <MaterialCommunityIcons name="cog-outline" size={20} color="#94A3B8" />
          </Pressable>
          <Pressable onPress={() => router.push('/social/rooms/create' as never)} style={styles.createBtn}>
            <Text style={styles.createText}>+ Room</Text>
          </Pressable>
        </View>

        <View style={styles.navGrid}>
          <Pressable style={styles.navCard} onPress={() => router.push('/social/friends' as never)}>
            <MaterialCommunityIcons name="account-multiple" size={22} color="#10B981" />
            <Text style={styles.navLabel}>Friends</Text>
          </Pressable>
          <Pressable style={styles.navCard} onPress={() => router.push('/social/leagues' as never)}>
            <MaterialCommunityIcons name="trophy" size={22} color="#F59E0B" />
            <Text style={styles.navLabel}>Leagues</Text>
          </Pressable>
          <Pressable style={styles.navCard} onPress={() => router.push('/social/activity' as never)}>
            <MaterialCommunityIcons name="pulse" size={22} color="#38BDF8" />
            <Text style={styles.navLabel}>Activity</Text>
          </Pressable>
          <Pressable style={styles.navCard} onPress={() => router.push('/realm/raids' as never)}>
            <MaterialCommunityIcons name="skull-crossbones" size={22} color="#A855F7" />
            <Text style={styles.navLabel}>Raids</Text>
          </Pressable>
        </View>

        <View style={styles.joinRow}>
          <TextInput
            value={joinCode}
            onChangeText={setJoinCode}
            placeholder="Enter invite code (e.g. NINJA-A1B2C3)"
            placeholderTextColor="#64748B"
            autoCapitalize="characters"
            style={styles.input}
          />
          <Pressable onPress={() => void handleJoinCode()} style={styles.joinBtn}>
            <Text style={styles.joinText}>Join</Text>
          </Pressable>
        </View>

        {invites.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.sectionTitle}>Pending Invites</Text>
            {invites.map((inv) => (
              <View key={inv.roomId} style={styles.roomCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roomTitle}>{inv.title}</Text>
                  <Text style={styles.roomMeta}>{inv.template.toUpperCase()}</Text>
                </View>
                <Pressable
                  onPress={async () => {
                    const j = await socialService.joinRoom(inv.roomId);
                    if (j.ok) router.push(`/social/rooms/${inv.roomId}` as never);
                  }}
                  style={styles.createBtn}
                >
                  <Text style={styles.createText}>Accept</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Your Challenge Rooms</Text>
        {loading ? (
          <ActivityIndicator color="#10B981" style={{ marginTop: 24 }} />
        ) : rooms.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No Active Challenge Rooms</Text>
            <Text style={styles.emptySub}>
              Start an Async Habit War, Focus Duel, or Co-op Mission with friends—private task/habit titles are never shared.
            </Text>
          </View>
        ) : (
          rooms.map((r) => (
            <Pressable
              key={r.roomId}
              onPress={() => router.push(`/social/rooms/${r.roomId}` as never)}
              style={styles.roomCard}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.roomTitle}>{r.title}</Text>
                <Text style={styles.roomMeta}>
                  {r.template.replace('_', ' ').toUpperCase()} · {r.timing.toUpperCase()} · {r.status.toUpperCase()}
                </Text>
              </View>
              <Text style={styles.roomCount}>{r.participantIds?.length ?? 1}👥</Text>
            </Pressable>
          ))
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
  createBtn: { backgroundColor: theme.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  createText: { color: '#052E16', fontWeight: '800', fontSize: 13 },
  navGrid: { flexDirection: 'row', gap: 8 },
  navCard: { flex: 1, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderRadius: 24, paddingVertical: 12, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#1F2937',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  navLabel: { color: theme.textPrimary, fontSize: 12, fontWeight: '700' },
  joinRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderWidth: 1, borderColor: '#1F2937', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: theme.textPrimary, fontSize: 13 },
  joinBtn: { backgroundColor: '#2563EB', paddingHorizontal: 16, borderRadius: 12, justifyContent: 'center' },
  joinText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  sectionTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  emptyCard: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 18, borderRadius: 24, borderWidth: 1, borderColor: '#1F2937', gap: 6,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  emptyTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  emptySub: { color: theme.textSecondary, fontSize: 12, lineHeight: 18 },
  roomCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 14, borderRadius: 24, borderWidth: 1, borderColor: '#1F2937',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  roomTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  roomMeta: { color: theme.textSecondary, fontSize: 11, marginTop: 2 },
  roomCount: { color: theme.info, fontWeight: '800', fontSize: 14 },
});
