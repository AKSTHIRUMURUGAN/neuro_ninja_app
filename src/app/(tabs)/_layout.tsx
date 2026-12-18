import { useCallback } from 'react';
import { Tabs, useRouter, usePathname, useFocusEffect } from 'expo-router';
import { BackHandler, Platform, View } from 'react-native';
import { MagicTabBar } from '../../components/navigation/MagicTabBar';
import { QuickAddFloatingPill } from '../../components/quickadd/QuickAddFloatingPill';

export default function TabLayout() {
  const router = useRouter();
  const pathname = usePathname();

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;

      const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
        const TAB_PATHS = new Set([
          '/',
          '/(tabs)',
          '/(tabs)/index',
          '/index',
          '/lifeos',
          '/(tabs)/lifeos',
          '/blocklist',
          '/(tabs)/blocklist',
          '/stats',
          '/(tabs)/stats',
          '/settings',
          '/(tabs)/settings',
        ]);

        if (!pathname || !TAB_PATHS.has(pathname)) {
          return false;
        }

        const isRootDojo =
          pathname === '/' ||
          pathname === '/(tabs)' ||
          pathname === '/(tabs)/index' ||
          pathname === '/index';

        if (isRootDojo) {
          router.replace('/focus/ghost-launcher' as any);
          return true;
        }

        router.replace('/(tabs)' as any);
        return true;
      });

      return () => backSub.remove();
    }, [pathname, router])
  );

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <MagicTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          sceneStyle: { backgroundColor: 'transparent' },
        }}
      >
        <Tabs.Screen name="lifeos" options={{ title: 'LifeOS' }} />
        <Tabs.Screen name="blocklist" options={{ title: 'Armory' }} />
        <Tabs.Screen name="index" options={{ title: 'Dojo' }} />
        <Tabs.Screen name="stats" options={{ title: 'Analytics' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
        {/* Gates tab removed from navbar; integrated into Armory, Wallet & Analytics */}
        <Tabs.Screen name="challenges" options={{ href: null }} />
      </Tabs>
      <QuickAddFloatingPill />
    </View>
  );
}
