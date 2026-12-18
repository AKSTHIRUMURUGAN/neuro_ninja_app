import React, { useState } from 'react';
import {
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
import { socialService } from '@/services/social/social-service';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const TEMPLATES = [
  { id: 'habit_war', label: 'Habit War', mode: 'competitive' as const },
  { id: 'focus_duel', label: 'Focus Duel', mode: 'competitive' as const },
  { id: 'task_rush', label: 'Task Rush', mode: 'competitive' as const },
  { id: 'coop_mission', label: 'Co-op Mission', mode: 'cooperative' as const },
  { id: 'team_vs_team', label: 'Team vs Team', mode: 'team_vs_team' as const },
  { id: 'team_tournament', label: 'Tournament', mode: 'competitive' as const },
];

export default function CreateSocialRoomScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [title, setTitle] = useState('7-Day Shinobi Discipline');
  const [template, setTemplate] = useState('habit_war');
  const [mode, setMode] = useState<'competitive' | 'cooperative' | 'team_vs_team'>('competitive');
  const [timing, setTiming] = useState<'async' | 'live'>('async');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async () => {
    setSubmitting(true);
    try {
      const res = await socialService.createRoom({
        title: title.trim() || 'Shinobi Challenge',
        template,
        mode,
        timing,
        durationDays: 7,
        durationMinutes: 25,
      });
      if (!res.ok || !res.data) {
        Alert.alert('Create Room', res.error || 'Could not create room');
        return;
      }
      Alert.alert(
        'Room Created!',
        `Invite Code: ${res.data.inviteCode}\nShare this code with accepted friends.`,
        [{ text: 'Open Room', onPress: () => router.replace(`/social/rooms/${res.data!.room.roomId}` as never) }]
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View>
            <Text style={styles.eyebrow}>NEW CHALLENGE ROOM</Text>
            <Text style={styles.title}>Create Room</Text>
          </View>
        </View>

        <Text style={styles.label}>Room Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          style={styles.input}
          placeholder="Room title"
          placeholderTextColor="#64748B"
        />

        <Text style={styles.label}>Template</Text>
        <View style={styles.grid}>
          {TEMPLATES.map((t) => {
            const active = template === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => {
                  setTemplate(t.id);
                  setMode(t.mode);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={styles.chipText}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Timing</Text>
        <View style={styles.grid}>
          {(['async', 'live'] as const).map((tm) => (
            <Pressable
              key={tm}
              onPress={() => setTiming(tm)}
              style={[styles.chip, timing === tm && styles.chipActive]}
            >
              <Text style={styles.chipText}>
                {tm === 'async' ? 'Async (7 Days)' : 'Live (25 Min)'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.privacyBox}>
          <Text style={styles.privTitle}>Privacy Preview</Text>
          <Text style={styles.privSub}>
            Friends see only normalized Room Points and generic completions (`habit_completed`). Private habit/task titles, health, finance, and blocker logs are never shared.
          </Text>
        </View>

        <Pressable
          disabled={submitting}
          onPress={() => void handleCreate()}
          style={styles.submitBtn}
        >
          <Text style={styles.submitText}>{submitting ? 'Creating...' : 'Create Challenge Room'}</Text>
        </Pressable>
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
  label: { color: theme.textPrimary, fontSize: 14, fontWeight: '700' },
  input: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderWidth: 1, borderColor: '#1F2937', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: theme.textPrimary, fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderWidth: 1, borderColor: '#1F2937' },
  chipActive: { borderColor: theme.primary, backgroundColor: '#064E3B' },
  chipText: { color: theme.textPrimary, fontWeight: '700', fontSize: 13 },
  privacyBox: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.cardBorder, gap: 4 },
  privTitle: { color: theme.info, fontWeight: '800', fontSize: 13 },
  privSub: { color: theme.textSecondary, fontSize: 12, lineHeight: 17 },
  submitBtn: { backgroundColor: theme.primary, paddingVertical: 14, borderRadius: 14, alignItems: 'center' },
  submitText: { color: '#052E16', fontWeight: '800', fontSize: 15 },
});
