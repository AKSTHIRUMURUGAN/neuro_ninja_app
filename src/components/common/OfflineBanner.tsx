import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNinjaTheme } from '@/context/theme-context';

interface OfflineBannerProps {
  visible: boolean;
  onPress: () => void;
}

export function OfflineBanner({ visible, onPress }: OfflineBannerProps) {
  const { theme } = useNinjaTheme();
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  return (
    <View style={[styles.wrap, { paddingTop: Math.max(insets.top, 6) }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="You are offline. Tap to open network settings."
        style={[
          styles.pill,
          {
            backgroundColor: theme.surface,
            borderColor: 'rgba(245, 158, 11, 0.5)',
          },
        ]}
      >
        <Ionicons name="cloud-offline-outline" size={14} color="#F59E0B" />
        <Text style={[styles.text, { color: theme.textPrimary }]} numberOfLines={1}>
          Offline · Local data works, online features paused
        </Text>
        <Text style={styles.cta}>Settings</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 999,
    alignItems: 'center',
    paddingHorizontal: 14,
    pointerEvents: 'box-none',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  text: {
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  cta: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#F59E0B',
  },
});
