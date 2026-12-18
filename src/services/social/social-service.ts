import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDatabase } from '../database/database';
import { realmApiClient } from '../shinobi-realm/realm-api-client';
import type { GameActionEvent } from '../shinobi-realm/realm-types';

export interface SocialFriend {
  friendId: string;
  displayName: string;
  ninjaTag: string;
  avatar: string;
  playerLevel: number;
  ninjaBelt: string;
  trophies: number;
  permissions: Record<string, boolean>;
}

export interface SocialFriendRequest {
  requestId: string;
  direction: 'incoming' | 'outgoing';
  userId: string;
  displayName: string;
  ninjaTag: string;
  playerLevel: number;
  createdAt: string;
}

export interface SocialRoom {
  roomId: string;
  title: string;
  template: string;
  mode: string;
  timing: 'async' | 'live';
  status: string;
  startsAt: string;
  endsAt: string;
  participantIds: string[];
  currentRevision: number;
}

export interface SocialRoomParticipant {
  roomId: string;
  userId: string;
  displayName: string;
  role: string;
  status: string;
  score: { roomPoints: number; acceptedEventCount: number };
}

export interface SocialRoomEvent {
  roomId: string;
  sequence: number;
  type: string;
  publicPayload: Record<string, unknown>;
  createdAt: string;
}

export interface SocialFeedItem {
  activityId: string;
  actorId: string;
  actorName: string;
  eventType: string;
  safePayload: Record<string, unknown>;
  reactions: { userId: string; type: string }[];
  createdAt: string;
}

export interface SocialLeagueEntry {
  rank: number;
  userId: string;
  displayName: string;
  ninjaBelt: string;
  leagueTier: string;
  leaguePoints: number;
  wins: number;
  isSelf: boolean;
}

function mapEventType(source: string): string | null {
  switch (source) {
    case 'habit':
      return 'habit_completed';
    case 'task':
      return 'task_completed';
    case 'pomodoro':
      return 'focus_session_completed';
    case 'brain_game':
      return 'brain_game_completed';
    case 'vitality_log':
      return 'wellness_goal_completed';
    default:
      return null;
  }
}

class SocialService {
  async getFriends(): Promise<SocialFriend[]> {
    const res = await realmApiClient.request<{ friends: SocialFriend[] }>('GET', '/api/realm/friends');
    if (res.ok && res.data?.friends) {
      const db = await getDatabase();
      const now = new Date().toISOString();
      for (const f of res.data.friends) {
        await db.runAsync(
          `INSERT INTO realm_friend_cache (friend_id, display_name, ninja_tag, player_level, permissions_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(friend_id) DO UPDATE SET
             display_name = excluded.display_name,
             player_level = excluded.player_level,
             permissions_json = excluded.permissions_json,
             updated_at = excluded.updated_at`,
          [f.friendId, f.displayName, f.ninjaTag, f.playerLevel, JSON.stringify(f.permissions ?? {}), now]
        );
      }
      return res.data.friends;
    }

    const db = await getDatabase();
    const cached = await db.getAllAsync<{
      friend_id: string;
      display_name: string;
      ninja_tag: string;
      player_level: number;
      permissions_json: string;
    }>('SELECT * FROM realm_friend_cache');
    return cached.map((c) => ({
      friendId: c.friend_id,
      displayName: c.display_name,
      ninjaTag: c.ninja_tag || '',
      avatar: 'ninja_master',
      playerLevel: c.player_level,
      ninjaBelt: 'White Belt',
      trophies: 100,
      permissions: JSON.parse(c.permissions_json || '{}'),
    }));
  }

  async getFriendRequests() {
    return realmApiClient.request<{ requests: SocialFriendRequest[] }>('GET', '/api/realm/friends/requests');
  }

  async sendFriendRequest(ninjaTag: string) {
    return realmApiClient.request('POST', '/api/realm/friends/requests', { ninjaTag });
  }

  async respondFriendRequest(requestId: string, action: 'accept' | 'decline') {
    return realmApiClient.request(
      'POST',
      `/api/realm/friends/requests/${encodeURIComponent(requestId)}/respond`,
      { action }
    );
  }

  async blockFriend(friendId: string) {
    return realmApiClient.request('POST', `/api/realm/friends/${encodeURIComponent(friendId)}/block`);
  }

  async updateFriendPermissions(friendId: string, permissions: Record<string, boolean>) {
    return realmApiClient.request(
      'PATCH',
      `/api/realm/friends/${encodeURIComponent(friendId)}/permissions`,
      { permissions }
    );
  }

  async getRoomInvites() {
    return realmApiClient.request<{
      invites: { roomId: string; title: string; template: string; mode: string; timing: string }[];
    }>('GET', '/api/realm/rooms/invites');
  }

  async joinRoom(roomId: string) {
    return realmApiClient.request<{ roomId: string }>('POST', `/api/realm/rooms/${encodeURIComponent(roomId)}/join`);
  }

  async getRooms() {
    return realmApiClient.request<{ rooms: SocialRoom[] }>('GET', '/api/realm/rooms');
  }

  async createRoom(input: {
    title: string;
    template: string;
    mode: 'competitive' | 'cooperative' | 'team_vs_team';
    timing: 'async' | 'live';
    durationDays?: number;
    durationMinutes?: number;
    inviteeIds?: string[];
  }) {
    return realmApiClient.request<{ room: SocialRoom; inviteCode: string }>(
      'POST',
      '/api/realm/rooms',
      input
    );
  }

  async joinRoomByCode(code: string) {
    return realmApiClient.request<{ roomId: string }>('POST', '/api/realm/rooms/join-by-code', { code });
  }

  async getRoomDetail(roomId: string) {
    return realmApiClient.request<{
      room: SocialRoom;
      participants: SocialRoomParticipant[];
      events: SocialRoomEvent[];
    }>('GET', `/api/realm/rooms/${encodeURIComponent(roomId)}`);
  }

  async pollRoomEvents(roomId: string, afterSequence: number) {
    return realmApiClient.request<{
      events: SocialRoomEvent[];
      nextSequence: number;
      revision: number;
    }>('GET', `/api/realm/rooms/${encodeURIComponent(roomId)}/events?afterSequence=${afterSequence}`);
  }

  async roomAction(roomId: string, action: 'ready' | 'start' | 'end' | 'leave') {
    return realmApiClient.request('POST', `/api/realm/rooms/${encodeURIComponent(roomId)}`, { action });
  }

  async getFeed() {
    return realmApiClient.request<{ items: SocialFeedItem[] }>('GET', '/api/realm/feed');
  }

  async sendReaction(activityId: string, type: 'cheer' | 'clap' | 'fire' | 'support' | 'congrats') {
    return realmApiClient.request(
      'POST',
      `/api/realm/feed/${encodeURIComponent(activityId)}/reactions`,
      { type }
    );
  }

  async getFriendProfile(friendId: string) {
    return realmApiClient.request<{
      userId: string;
      displayName: string;
      ninjaTag: string;
      avatar: string;
      playerLevel: number;
      ninjaBelt: string;
      trophies: number;
      league: string;
      badges: { title?: string }[];
      landId: string;
    }>('GET', `/api/realm/friends/${encodeURIComponent(friendId)}`);
  }

  async removeFriend(friendId: string) {
    return realmApiClient.request('DELETE', `/api/realm/friends/${encodeURIComponent(friendId)}`);
  }

  async muteFriend(friendId: string, muted: boolean = true) {
    return realmApiClient.request('POST', `/api/realm/friends/${encodeURIComponent(friendId)}/mute`, { muted });
  }

  async getRoomResult(roomId: string) {
    return realmApiClient.request<{
      room: SocialRoom;
      standings: { rank: number; userId: string; displayName: string; teamId: string | null; roomPoints: number; outcome: string }[];
    }>('GET', `/api/realm/rooms/${encodeURIComponent(roomId)}/result`);
  }

  async reportRoom(roomId: string, reason: string) {
    return realmApiClient.request('POST', `/api/realm/rooms/${encodeURIComponent(roomId)}/report`, { reason });
  }

  async removeReaction(activityId: string, type: string) {
    return realmApiClient.request(
      'DELETE',
      `/api/realm/feed/${encodeURIComponent(activityId)}/reactions/${encodeURIComponent(type)}`
    );
  }

  async getMyLeague() {
    return realmApiClient.request<{
      seasonKey: string;
      me: SocialLeagueEntry | null;
      leaderboard: SocialLeagueEntry[];
    }>('GET', '/api/realm/leagues/me');
  }

  async getCategoryLeaderboard(category: 'habits' | 'focus' | 'tasks') {
    return realmApiClient.request<{
      category: string;
      leaderboard: { rank: number; userId: string; displayName: string; ninjaBelt: string; completions: number; isSelf: boolean }[];
    }>('GET', `/api/realm/leaderboards/category/${category}`);
  }

  /**
   * Maps queued local `realm_action_events` into privacy-safe ProductivityEvents
   * and submits them to `/api/realm/events/batch`. Never credits personal wallet/XP again.
   */
  async flushSocialEvents(): Promise<{ accepted: number }> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ event_id: string; payload_json: string }>(
      `SELECT event_id, payload_json FROM realm_action_events
       WHERE social_sync_status = 'pending'
       ORDER BY created_at ASC
       LIMIT 30`
    );
    if (rows.length === 0) return { accepted: 0 };

    const batch: Record<string, unknown>[] = [];
    const skippedIds: string[] = [];

    for (const r of rows) {
      const evt = JSON.parse(r.payload_json) as GameActionEvent;
      const mappedType = mapEventType(evt.source);
      if (!mappedType) {
        skippedIds.push(r.event_id);
        continue;
      }
      batch.push({
        eventId: evt.eventId,
        source: evt.source === 'vitality_log' ? 'wellness' : evt.source,
        sourceRecordId: evt.sourceEntityId ?? evt.eventId,
        eventType: mappedType,
        occurredAt: evt.occurredAt,
        localDay: evt.occurredAt.slice(0, 10),
        durationMinutes:
          typeof evt.metadata?.minutes === 'number' ? evt.metadata.minutes : undefined,
        category: evt.domain ?? 'habits',
        sourceVersion: '1',
      });
    }

    for (const id of skippedIds) {
      await db.runAsync(
        "UPDATE realm_action_events SET social_sync_status = 'skipped' WHERE event_id = ?",
        [id]
      );
    }

    if (batch.length === 0) return { accepted: 0 };

    let shareToFeed = true;
    try {
      const privRaw = await AsyncStorage.getItem('@nn_social_privacy_v1');
      if (privRaw) {
        const priv = JSON.parse(privRaw) as { shareFeedEvents?: boolean };
        if (priv.shareFeedEvents === false) shareToFeed = false;
      }
    } catch {
      // default true
    }

    const res = await realmApiClient.request<{
      receipts: { eventId: string; status: string }[];
    }>('POST', '/api/realm/events/batch', { events: batch, shareToFeed });

    if (!res.ok || !res.data?.receipts) return { accepted: 0 };

    let accepted = 0;
    for (const rec of res.data.receipts) {
      await db.runAsync(
        'UPDATE realm_action_events SET social_sync_status = ? WHERE event_id = ?',
        [rec.status === 'rejected' ? 'rejected' : 'synced', rec.eventId]
      );
      if (rec.status === 'accepted') accepted += 1;
    }

    return { accepted };
  }
}

export const socialService = new SocialService();
