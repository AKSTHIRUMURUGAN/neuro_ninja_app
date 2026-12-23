import React from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { CloudUserProfile } from '../../services/sync/sync-engine';

interface AccountSyncCardProps {
  isAuthenticated: boolean;
  user: CloudUserProfile | null;
  pendingCount: number;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onConnectPress: () => void;
  onSyncNow: () => void;
  onManagePress: () => void;
  onSignOut: () => void;
}

function formatLastSynced(iso: string | null): string {
  if (!iso) return 'Ready to sync';
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Synced just now';
  if (diffMin < 60) return `Synced ${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `Synced ${hrs}h ago`;
  return `Synced ${Math.round(hrs / 24)}d ago`;
}

export function AccountSyncCard({
  isAuthenticated,
  user,
  pendingCount,
  lastSyncedAt,
  isSyncing,
  onConnectPress,
  onSyncNow,
  onManagePress,
  onSignOut,
}: AccountSyncCardProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  if (!isAuthenticated || !user) {
    return (
      <View style={styles.card}>
        <View style={styles.guestHead}>
          <View
            style={[
              styles.googleBadge,
              { backgroundColor: hexToRgba('#4285F4', theme.isDark ? 0.22 : 0.12) },
            ]}
          >
            <Ionicons name="logo-google" size={18} color="#4285F4" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Back up &amp; sync your life</Text>
            <Text style={styles.sub}>
              Sign in with Google or Email to keep your goals, health, finance &amp; XP safe across devices.
            </Text>
          </View>
        </View>
        <TouchableOpacity style={styles.connectBtn} onPress={onConnectPress} activeOpacity={0.85}>
          <Ionicons name="logo-google" size={16} color={theme.primaryText} />
          <Text style={styles.connectText}>Continue with Google</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.signedRow}>
        {user.photoURL ? (
          <Image source={{ uri: user.photoURL }} style={styles.photo} />
        ) : (
          <View style={styles.photoFallback}>
            <Text style={styles.initial}>
              {(user.name || user.email || 'N').charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {user.name || 'NeuroNinja Member'}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {user.email}
          </Text>
          <View style={styles.syncLine}>
            <View
              style={[
                styles.dot,
                { backgroundColor: pendingCount > 0 ? '#F59E0B' : '#10B981' },
              ]}
            />
            <Text style={styles.syncText}>
              {pendingCount > 0
                ? `${pendingCount} pending · ${formatLastSynced(lastSyncedAt)}`
                : formatLastSynced(lastSyncedAt)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={styles.syncBtn}
          onPress={onSyncNow}
          disabled={isSyncing}
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <Ionicons name="cloud-upload-outline" size={15} color={theme.primary} />
          )}
          <Text style={styles.syncBtnText}>{isSyncing ? 'Syncing...' : 'Sync Now'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.ghostBtn} onPress={onManagePress}>
          <Ionicons name="settings-outline" size={14} color={theme.textSecondary} />
          <Text style={styles.ghostText}>Manage</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut}>
          <Ionicons name="log-out-outline" size={15} color="#E15B64" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 14,
      gap: 11,
    },
    guestHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    googleBadge: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { fontSize: 14.5, fontWeight: '800', color: theme.textPrimary },
    sub: { fontSize: 11.5, color: theme.textMuted, lineHeight: 16 },
    connectBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingVertical: 11,
    },
    connectText: { fontSize: 13.5, fontWeight: '800', color: theme.primaryText },
    signedRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    photo: { width: 42, height: 42, borderRadius: 21 },
    photoFallback: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initial: { fontSize: 17, fontWeight: '900', color: theme.primary },
    syncLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
    dot: { width: 7, height: 7, borderRadius: 3.5 },
    syncText: { fontSize: 10.5, fontWeight: '700', color: theme.textSecondary },
    actionsRow: { flexDirection: 'row', gap: 8 },
    syncBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, theme.isDark ? 0.18 : 0.1),
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.3),
    },
    syncBtnText: { fontSize: 12.5, fontWeight: '800', color: theme.primary },
    ghostBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    ghostText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
    signOutBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: hexToRgba('#EF4444', theme.isDark ? 0.16 : 0.08),
      borderWidth: 1,
      borderColor: hexToRgba('#EF4444', 0.25),
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
