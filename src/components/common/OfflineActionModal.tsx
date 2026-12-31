import React from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNinjaTheme } from '@/context/theme-context';

interface OfflineActionModalProps {
  visible: boolean;
  featureLabel: string;
  checking?: boolean;
  onTurnOnInternet: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}

export function OfflineActionModal({
  visible,
  featureLabel,
  checking = false,
  onTurnOnInternet,
  onRetry,
  onDismiss,
}: OfflineActionModalProps) {
  const { theme } = useNinjaTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
          <View style={styles.iconCircle}>
            <Ionicons name="wifi-outline" size={28} color="#F59E0B" />
          </View>

          <Text style={[styles.title, { color: theme.textPrimary }]}>You&apos;re Offline</Text>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            {featureLabel
              ? `${featureLabel} needs an internet connection. Turn on Wi-Fi or mobile data and try again.`
              : 'This feature needs an internet connection. Your local data is still saved and ready.'}
          </Text>

          <View style={styles.actions}>
            <Pressable
              onPress={onTurnOnInternet}
              style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
            >
              <Ionicons name="settings-outline" size={16} color="#FFFFFF" />
              <Text style={styles.primaryText}>Turn On Internet</Text>
            </Pressable>

            <Pressable
              onPress={onRetry}
              disabled={checking}
              style={[styles.secondaryBtn, { borderColor: theme.cardBorder, backgroundColor: theme.surfaceElevated }]}
            >
              {checking ? (
                <ActivityIndicator size="small" color={theme.textPrimary} />
              ) : (
                <Ionicons name="refresh-outline" size={16} color={theme.textPrimary} />
              )}
              <Text style={[styles.secondaryText, { color: theme.textPrimary }]}>
                {checking ? 'Checking...' : 'Retry'}
              </Text>
            </Pressable>

            <Pressable onPress={onDismiss} style={styles.ghostBtn}>
              <Text style={[styles.ghostText, { color: theme.textMuted }]}>Continue Offline</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 26,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  body: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 6,
  },
  actions: {
    width: '100%',
    gap: 9,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 999,
    paddingVertical: 13,
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 12,
  },
  secondaryText: {
    fontSize: 14,
    fontWeight: '700',
  },
  ghostBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  ghostText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
