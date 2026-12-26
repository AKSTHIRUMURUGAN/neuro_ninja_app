import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CozyIcon } from '../ui/CozyIcon';
import type { CozyIconName } from '../../constants/cozy-icons';
import { NinjaPressable } from '../ui/ninja-pressable';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export type ShinobiRealmKey =
  | 'villains'
  | 'castle'
  | 'forge'
  | 'friends'
  | 'profile'
  | 'wallet';

const REALM_ITEMS: {
  key: ShinobiRealmKey;
  label: string;
  route: string;
  icon: CozyIconName;
}[] = [
  { key: 'villains', label: 'Bosses', route: '/lifeos/villains', icon: 'boss' },
  { key: 'castle', label: 'Citadel', route: '/lifeos/castle', icon: 'citadel' },
  { key: 'forge', label: 'Forge', route: '/lifeos/forge', icon: 'forge' },
  { key: 'friends', label: 'Shadow Clan', route: '/lifeos/friends', icon: 'clan' },
  { key: 'profile', label: 'Profile', route: '/lifeos/profile', icon: 'belt' },
  { key: 'wallet', label: 'Wallet', route: '/lifeos/wallet', icon: 'wallet' },
];

export function ShinobiRealmNav({ active }: { active: ShinobiRealmKey }) {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {REALM_ITEMS.map((item) => {
          const isActive = item.key === active;
          return (
            <NinjaPressable
              key={item.key}
              style={[styles.pill, isActive && styles.pillActive]}
              onPress={() => {
                if (!isActive) {
                  router.replace(item.route as any);
                }
              }}
            >
              <CozyIcon name={item.icon} size={18} bare />
              <Text style={[styles.label, isActive && styles.labelActive]}>{item.label}</Text>
            </NinjaPressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  wrapper: {
    marginTop: 8,
    marginBottom: 4,
  },
  row: {
    paddingHorizontal: 4,
    paddingVertical: 6,
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  pillActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  label: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  labelActive: {
    color: theme.primaryText,
    fontWeight: '800',
  },
});
