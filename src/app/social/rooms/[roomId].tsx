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
import {
  socialService,
  type SocialRoom,
  type SocialRoomEvent,
  type SocialRoomParticipant,
} from '@/services/social/social-service';
import { useRoomEventsPolling } from '@/hooks/use-room-events';
import type { NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

export default function SocialRoomDetailScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const [loading, setLoading] = useState(true);
  const [room, setRoom] = useState<SocialRoom | null>(null);
  const [participants, setParticipants] = useState<SocialRoomParticipant[]>([]);
  const [events, setEvents] = useState<SocialRoomEvent[]>([]);

  const load = useCallback(async () => {
    if (!roomId) return;
    try {
      const res = await socialService.getRoomDetail(roomId);
      if (res.ok && res.data) {
        setRoom(res.data.room);
        setParticipants(res.data.participants);
        setEvents(res.data.events);
      }
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void load();
  }, [load]);

  useRoomEventsPolling(roomId, room?.status === 'active' || room?.status === 'open', (newEvents) => {
    setEvents((prev) => [...prev, ...newEvents].slice(-30));
    void load();
  });

  const handleAction = async (action: 'ready' | 'start' | 'end' | 'leave') => {
    if (!roomId) return;
    const res = await socialService.roomAction(roomId, action);
    if (!res.ok) {
      Alert.alert('Room', res.error || 'Action failed');
      return;
    }
    if (action === 'leave') {
      router.back();
      return;
    }
    await load();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <MaterialCommunityIcons name="arrow-left" size={22} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>
              {room ? `${room.template.toUpperCase()} · ${room.status.toUpperCase()}` : 'ROOM'}
            </Text>
            <Text style={styles.title}>{room?.title ?? 'Challenge Room'}</Text>
          </View>
        </View>

        {loading || !room ? (
          <ActivityIndicator color="#10B981" style={{ marginTop: 32 }} />
        ) : (
          <>
            <View style={styles.controls}>
              {room.status === 'open' ? (
                <>
                  <Pressable onPress={() => void handleAction('ready')} style={styles.ctrlBtn}>
                    <Text style={styles.ctrlText}>Ready</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleAction('start')}
                    style={[styles.ctrlBtn, { backgroundColor: '#10B981' }]}
                  >
                    <Text style={styles.ctrlText}>Start</Text>
                  </Pressable>
                </>
              ) : null}
              {room.status === 'active' ? (
                <Pressable
                  onPress={() => void handleAction('end')}
                  style={[styles.ctrlBtn, { backgroundColor: '#F59E0B' }]}
                >
                  <Text style={styles.ctrlText}>Settle</Text>
                </Pressable>
              ) : null}
              {room.status === 'completed' ? (
                <Pressable
                  onPress={() => router.push(`/social/rooms/${roomId}/result` as never)}
                  style={[styles.ctrlBtn, { backgroundColor: '#10B981' }]}
                >
                  <Text style={styles.ctrlText}>View Result</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => void handleAction('leave')}
                style={[styles.ctrlBtn, { backgroundColor: '#7F1D1D' }]}
              >
                <Text style={styles.ctrlText}>Leave</Text>
              </Pressable>
            </View>

            <Text style={styles.secTitle}>Standings</Text>
            {participants.map((p, idx) => (
              <View key={p.userId} style={styles.rowCard}>
                <Text style={styles.rank}>#{idx + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{p.displayName}</Text>
                  <Text style={styles.sub}>
                    {p.score.acceptedEventCount} events · {p.status}
                  </Text>
                </View>
                <Text style={styles.pts}>{p.score.roomPoints} RP</Text>
              </View>
            ))}

            <Text style={styles.secTitle}>Privacy-Safe Timeline</Text>
            <View style={styles.timelineBox}>
              {events.map((ev) => (
                <Text key={ev.sequence} style={styles.evText}>
                  #{ev.sequence} · {ev.type}
                  {ev.publicPayload?.displayName ? ` (${String(ev.publicPayload.displayName)})` : ''}
                  {ev.publicPayload?.pointsAwarded ? ` +${ev.publicPayload.pointsAwarded} RP` : ''}
                </Text>
              ))}
            </View>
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
  title: { color: theme.textPrimary, fontSize: 19, fontWeight: '800' },
  controls: { flexDirection: 'row', gap: 8 },
  ctrlBtn: { flex: 1, backgroundColor: '#2563EB', paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  ctrlText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  secTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 14, borderRadius: 22, borderWidth: 1, borderColor: '#1F2937',
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  rank: { color: theme.warning, fontWeight: '900', fontSize: 16 },
  name: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  sub: { color: theme.textSecondary, fontSize: 12 },
  pts: { color: theme.primary, fontWeight: '800', fontSize: 15 },
  timelineBox: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, padding: 12, borderRadius: 12, gap: 4 },
  evText: { color: theme.textSecondary, fontSize: 12 },
});
