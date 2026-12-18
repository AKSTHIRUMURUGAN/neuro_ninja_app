import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  socialService,
  type SocialFriend,
  type SocialFriendRequest,
} from '@/services/social/social-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export default function SocialFriendsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [friends, setFriends] = useState<SocialFriend[]>([]);
  const [requests, setRequests] = useState<SocialFriendRequest[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [editingFriend, setEditingFriend] = useState<SocialFriend | null>(null);

  const load = useCallback(async () => {
    try {
      const [fList, rRes] = await Promise.all([
        socialService.getFriends(),
        socialService.getFriendRequests(),
      ]);
      setFriends(fList);
      if (rRes.ok && rRes.data?.requests) setRequests(rRes.data.requests);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSend = async () => {
    if (!tagInput.trim()) return;
    const res = await socialService.sendFriendRequest(tagInput.trim());
    if (!res.ok) {
      Alert.alert('Friend Request', res.error || 'Could not send request');
      return;
    }
    setTagInput('');
    Alert.alert('Sent!', 'Friend request sent.');
    await load();
  };

  const handleRespond = async (requestId: string, action: 'accept' | 'decline') => {
    await socialService.respondFriendRequest(requestId, action);
    await load();
  };

  const handleBlock = (friendId: string, name: string) => {
    Alert.alert('Block User?', `Blocking ${name} immediately hides your profile and blocks room invites.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: async () => {
          await socialService.blockFriend(friendId);
          await load();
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
            <Text style={styles.eyebrow}>FRIENDS & PRIVACY</Text>
            <Text style={styles.title}>Accepted Shinobi Friends</Text>
          </View>
        </View>

        <View style={styles.addRow}>
          <TextInput
            value={tagInput}
            onChangeText={setTagInput}
            placeholder="Add by Ninja Tag (#NINJA-XXXX)"
            placeholderTextColor="#64748B"
            autoCapitalize="characters"
            style={styles.input}
          />
          <Pressable onPress={() => void handleSend()} style={styles.addBtn}>
            <Text style={styles.btnText}>Add</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color="#10B981" style={{ marginTop: 24 }} />
        ) : (
          <>
            {requests.filter((r) => r.direction === 'incoming').length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.secTitle}>Incoming Requests</Text>
                {requests
                  .filter((r) => r.direction === 'incoming')
                  .map((r) => (
                    <View key={r.requestId} style={styles.card}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{r.displayName}</Text>
                        <Text style={styles.sub}>{r.ninjaTag} · Lv.{r.playerLevel}</Text>
                      </View>
                      <Pressable
                        onPress={() => void handleRespond(r.requestId, 'accept')}
                        style={[styles.smallBtn, { backgroundColor: '#10B981' }]}
                      >
                        <Text style={styles.btnText}>Accept</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => void handleRespond(r.requestId, 'decline')}
                        style={[styles.smallBtn, { backgroundColor: theme.glassChipBg }]}
                      >
                        <Text style={styles.btnText}>Decline</Text>
                      </Pressable>
                    </View>
                  ))}
              </View>
            ) : null}

            <Text style={styles.secTitle}>Friends ({friends.length})</Text>
            {friends.length === 0 ? (
              <Text style={styles.sub}>No accepted friends yet. Progress is private by default.</Text>
            ) : (
              friends.map((f) => (
                <View key={f.friendId} style={styles.card}>
                  <Pressable
                    style={{ flex: 1 }}
                    onPress={() => router.push(`/social/friends/${f.friendId}` as never)}
                  >
                    <Text style={styles.name}>{f.displayName}</Text>
                    <Text style={styles.sub}>
                      {f.ninjaTag} · Lv.{f.playerLevel} · {f.ninjaBelt}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setEditingFriend(f)}
                    style={[styles.smallBtn, { backgroundColor: theme.glassChipBg }]}
                  >
                    <Text style={styles.btnText}>Privacy</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => router.push(`/realm/land?landId=land_${f.friendId}` as never)}
                    style={[styles.smallBtn, { backgroundColor: '#2563EB' }]}
                  >
                    <Text style={styles.btnText}>Visit</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleBlock(f.friendId, f.displayName)}
                    style={[styles.smallBtn, { backgroundColor: '#7F1D1D' }]}
                  >
                    <Text style={styles.btnText}>Block</Text>
                  </Pressable>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={Boolean(editingFriend)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.name}>Permissions: {editingFriend?.displayName}</Text>
            {(
              [
                ['canViewProfile', 'View Profile'],
                ['canViewSharedProgress', 'View Activity Feed'],
                ['canInviteToRoom', 'Invite to Rooms'],
                ['canVisitWorld', 'Visit Personal Land'],
                ['canSendReaction', 'Send Reactions'],
              ] as const
            ).map(([key, label]) => (
              <View key={key} style={styles.permRow}>
                <Text style={styles.sub}>{label}</Text>
                <Switch
                  value={editingFriend?.permissions?.[key] !== false}
                  onValueChange={async (val) => {
                    if (!editingFriend) return;
                    const prevPerms = editingFriend.permissions;
                    const nextPerms = { ...prevPerms, [key]: val };
                    setEditingFriend({ ...editingFriend, permissions: nextPerms });
                    const res = await socialService.updateFriendPermissions(editingFriend.friendId, nextPerms);
                    if (!res.ok) {
                      setEditingFriend({ ...editingFriend, permissions: prevPerms });
                      Alert.alert('Update Failed', res.error || 'Could not save permission changes.');
                      return;
                    }
                    await load();
                  }}
                />
              </View>
            ))}
            <Pressable
              onPress={() => setEditingFriend(null)}
              style={[styles.addBtn, { paddingVertical: 10, alignItems: 'center' }]}
            >
              <Text style={styles.btnText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.bgAlt },
  container: { padding: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.glassChipBg, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: theme.primary, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  addRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderWidth: 1, borderColor: '#1F2937', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: theme.textPrimary, fontSize: 13 },
  addBtn: { backgroundColor: theme.primary, paddingHorizontal: 16, borderRadius: 12, justifyContent: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  section: { gap: 8 },
  secTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 14, borderRadius: 24, borderWidth: 1, borderColor: '#1F2937',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  name: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderRadius: 24, padding: 18, borderWidth: 1, borderColor: '#1F2937', gap: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  permRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
