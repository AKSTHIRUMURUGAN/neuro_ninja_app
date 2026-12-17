import { useCallback } from 'react';
import { Tabs, useRouter, usePathname, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BackHandler, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NinjaPalette } from '../../constants/theme';
import { useNinjaTheme } from '../../context/theme-context';

export default function TabLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { theme } = useNinjaTheme();
  const bottomPad = Math.max(insets.bottom, 10);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;

      const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
        // In NeuroNinja's architecture, Ghost Launcher is the logical home.
        // If the user is on the root Dojo screen, hardware back ALWAYS returns to Ghost Launcher!
        const isRootDojo =
          !pathname ||
          pathname === '/' ||
          pathname === '/(tabs)' ||
          pathname === '/(tabs)/index' ||
          pathname === '/index';

        if (isRootDojo) {
          router.replace('/focus/ghost-launcher' as any);
          return true;
        }

        // If on other sub-tabs (Armory, Gates, LifeOS, Analytics, Settings), return to Dojo
        router.replace('/(tabs)' as any);
        return true;
      });

      return () => backSub.remove();
    }, [pathname, router])
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: theme.tabActive,
        tabBarInactiveTintColor: theme.tabInactive,
        tabBarStyle: {
          backgroundColor: theme.tabBarBg,
          borderTopColor: theme.tabBorder,
          borderTopWidth: 1,
          height: 56 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dojo',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="sword"
              size={size}
              color={typeof color === 'string' ? color : NinjaPalette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="blocklist"
        options={{
          title: 'Armory',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="shield-lock"
              size={size}
              color={typeof color === 'string' ? color : NinjaPalette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="challenges"
        options={{
          title: 'Gates',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="brain"
              size={size}
              color={typeof color === 'string' ? color : NinjaPalette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="lifeos"
        options={{
          title: 'LifeOS',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="calendar-check-outline"
              size={size}
              color={typeof color === 'string' ? color : NinjaPalette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Analytics',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="chart-bell-curve-cumulative"
              size={size}
              color={typeof color === 'string' ? color : NinjaPalette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="cog"
              size={size}
              color={typeof color === 'string' ? color : NinjaPalette.textMuted}
            />
          ),
        }}
      />
    </Tabs>
  );
}
