import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

const SOCIAL_PRIVACY_KEY = '@nn_social_privacy_v1';

export default function SocialSettingsScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [friendsOnly, setFriendsOnly] = useState(true);
  const [shareFeedEvents, setShareFeedEvents] = useState(true);
  const [allowRoomInvites, setAllowRoomInvites] = useState(true);
  const [socialNotifications, setSocialNotifications] = useState(true);

  useEffect(() => {
    void AsyncStorage.getItem(SOCIAL_PRIVACY_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        setFriendsOnly(parsed.friendsOnly ?? true);
        setShareFeedEvents(parsed.shareFeedEvents ?? true);
        setAllowRoomInvites(parsed.allowRoomInvites ?? true);
        setSocialNotifications(parsed.socialNotifications ?? true);
      } catch {
        // ignore
      }
    });
  }, []);

  const persist = (next: Record<string, boolean>) => {
    void AsyncStorage.setItem(SOCIAL_PRIVACY_KEY, JSON.stringify(next));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View>
            <Text style={styles.eyebrow}>PRIVACY & CONSENT</Text>
            <Text style={styles.title}>Social Settings</Text>
          </View>
        </View>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Friends-Only Profile Visibility</Text>
            <Text style={styles.sub}>Non-friends never see your profile or progress.</Text>
          </View>
          <Switch
            value={friendsOnly}
            onValueChange={(v) => {
              setFriendsOnly(v);
              persist({ friendsOnly: v, shareFeedEvents, allowRoomInvites, socialNotifications });
            }}
          />
        </View>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Share Milestone Feed Events</Text>
            <Text style={styles.sub}>Only generic completions; private titles stay local.</Text>
          </View>
          <Switch
            value={shareFeedEvents}
            onValueChange={(v) => {
              setShareFeedEvents(v);
              persist({ friendsOnly, shareFeedEvents: v, allowRoomInvites, socialNotifications });
            }}
          />
        </View>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Allow Friend Room Invites</Text>
            <Text style={styles.sub}>Let accepted friends invite you to Challenge Rooms.</Text>
          </View>
          <Switch
            value={allowRoomInvites}
            onValueChange={(v) => {
              setAllowRoomInvites(v);
              persist({ friendsOnly, shareFeedEvents, allowRoomInvites: v, socialNotifications });
            }}
          />
        </View>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Social Notifications</Text>
            <Text style={styles.sub}>Room invites, raid milestones, and league results.</Text>
          </View>
          <Switch
            value={socialNotifications}
            onValueChange={(v) => {
              setSocialNotifications(v);
              persist({ friendsOnly, shareFeedEvents, allowRoomInvites, socialNotifications: v });
            }}
          />
        </View>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#1F2937' },
  label: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
});
