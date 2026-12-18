import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { NinjaPalette } from '../../constants/theme';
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
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}[] = [
  { key: 'villains', label: 'Bosses', route: '/lifeos/villains', icon: 'sword-cross' },
  { key: 'castle', label: 'Citadel', route: '/lifeos/castle', icon: 'castle' },
  { key: 'forge', label: 'Forge', route: '/lifeos/forge', icon: 'anvil' },
  { key: 'friends', label: 'Shadow Clan', route: '/lifeos/friends', icon: 'account-group' },
  { key: 'profile', label: 'Profile', route: '/lifeos/profile', icon: 'ninja' },
  { key: 'wallet', label: 'Wallet', route: '/lifeos/wallet', icon: 'cash-multiple' },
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
              <MaterialCommunityIcons
                name={item.icon}
                size={14}
                color={isActive ? '#06120E' : '#94A3B8'}
              />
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
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
    backgroundColor: theme.bgAlt,
  },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6,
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
    color: '#06120E',
    fontWeight: '800',
  },
});
