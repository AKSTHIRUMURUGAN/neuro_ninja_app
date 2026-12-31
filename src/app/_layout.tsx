import { DarkTheme, ThemeProvider, Stack, usePathname, useRouter } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { Baloo2_500Medium, Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito';
import { Lora_400Regular } from '@expo-google-fonts/lora';
import { Caveat_400Regular } from '@expo-google-fonts/caveat';
import { CourierPrime_400Regular } from '@expo-google-fonts/courier-prime';
import { preloadInitialGridIcons } from '../constants/cozy-icons';
import { bootstrapCoreVoicePacks } from '../services/voice/core-voice-bootstrap';
import { LivingKageCompanion } from '../components/ai/LivingKageCompanion';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform, AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { hideFloatingHud } from 'expo-app-blocker';
import { handleReminderActionResponse } from '../services/reminders/smart-reminder-engine';
import {
  ACTION_MED_SKIP,
  ACTION_MED_SNOOZE_15,
  ACTION_MED_TAKEN,
  handleMedicineNotificationAction,
  syncAllMedicineNotifications,
} from '../services/medicine/medicine-notifications';
import {
  ACTION_BDAY_MARK_WISHED,
  ACTION_BDAY_SET_MIDNIGHT,
  handleBirthdayNotificationAction,
} from '../services/reminders/birthday-notifications';
import { syncAllActiveReminders } from '../services/reminders/reminder-service';

import { NinjaProvider } from '../context/ninja-context';
import { NinjaAlertProvider } from '../context/ninja-alert-context';
import { NetworkProvider } from '../context/network-context';
import { ScreenAgentProvider } from '../context/screen-agent-context';
import { NinjaThemeProvider, useNinjaTheme } from '../context/theme-context';
import { PersonalityLanguageProvider } from '../context/language-context';
import { QuickAddProvider } from '../context/quickadd-context';
import { QuickAddSheet } from '../components/quickadd/QuickAddSheet';
import { blockerEngine } from '../services/blocker/blocker-engine';
import { NinjaAssistantOverlay } from '../components/voice/NinjaAssistantOverlay';
import { CozyScreenBackdrop } from '../components/ui/CozyScreenBackdrop';
import { CozyUpdateModal } from '../components/ui/CozyUpdateModal';
import { Sentry, telemetry } from '../services/telemetry/telemetry-service';
import { fcmService } from '../services/telemetry/fcm-service';
import { RootErrorBoundary } from '../components/telemetry/RootErrorBoundary';

telemetry.init();

SplashScreen.preventAutoHideAsync().catch(() => {});

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

function RootNavigator() {
  const router = useRouter();
  const pathname = usePathname();
  const { theme } = useNinjaTheme();

  useEffect(() => {
    if (pathname) {
      telemetry.trackScreen(pathname);
    }
  }, [pathname]);

  useEffect(() => {
    // Hide Floating HUD overlay immediately inside NeuroNinja
    hideFloatingHud();
    void syncAllActiveReminders();
    void syncAllMedicineNotifications();
    void fcmService.init();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        hideFloatingHud();
      }
    });

    // Hide splash screen immediately with error catch
    SplashScreen.hideAsync().catch(() => {});
    const hideTimer = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 500);

    if (Platform.OS === 'ios' && blockerEngine.checkAndClearPendingUnlock()) {
      router.push('/blocked?reason=opened' as any);
    }

    const sub = Platform.OS === 'ios' ? blockerEngine.addPendingUnlockListener(() => {
      router.push('/blocked?reason=opened' as any);
    }) : null;

    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const actionId = response.actionIdentifier;
      const data = response.notification.request.content.data as Record<string, string | undefined>;
      if (
        actionId === ACTION_MED_TAKEN ||
        actionId === ACTION_MED_SNOOZE_15 ||
        actionId === ACTION_MED_SKIP
      ) {
        void handleMedicineNotificationAction(actionId, data);
        return;
      }
      if (actionId === ACTION_BDAY_SET_MIDNIGHT || actionId === ACTION_BDAY_MARK_WISHED) {
        void handleBirthdayNotificationAction(actionId, data);
        return;
      }
      if (actionId && actionId !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
        void handleReminderActionResponse(actionId);
      }

      if (data?.type === 'alarm' && data.alarmId) {
        router.push(
          `/alarms/ring?alarmId=${encodeURIComponent(data.alarmId)}&mission=${data.mission ?? 'math'}` as any
        );
      } else if (data?.type === 'task_reminder' && data.taskId) {
        router.push(`/lifeos/tasks/detail?id=${data.taskId}` as any);
      } else if (data?.type === 'routine_start' && data.routineId) {
        router.push(`/lifeos/routines/player?routineId=${data.routineId}` as any);
      } else if (data?.type === 'bedtime_winddown') {
        router.push('/lifeos/sleep' as any);
      } else if (data?.type === 'medicine_reminder' || data?.type === 'medicine_refill') {
        router.push('/lifeos/medicine' as any);
      } else if (data?.type === 'birthday_reminder') {
        router.push('/reminders?tab=birthdays' as any);
      }
    });

    return () => {
      clearTimeout(hideTimer);
      appStateSub.remove();
      sub?.remove();
      notifSub.remove();
    };
  }, [router]);

  return (
    <ThemeProvider value={DarkTheme}>
      <StatusBar style={theme.statusBarStyle === 'dark' ? 'dark' : 'light'} />
      <CozyScreenBackdrop />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
          animation: 'fade',
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="blocked"
          options={{
            headerShown: false,
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="safe-blocked"
          options={{
            headerShown: false,
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="onboarding"
          options={{
            headerShown: false,
            presentation: 'card',
          }}
        />
      </Stack>
      <NinjaAssistantOverlay />
      <QuickAddSheet />
      <CozyUpdateModal />
    </ThemeProvider>
  );
}

function RootLayout() {
  const [fontsLoaded] = useFonts({
    Baloo2_500Medium,
    Baloo2_700Bold,
    Nunito_600SemiBold,
    Lora_400Regular,
    Caveat_400Regular,
    CourierPrime_400Regular,
  });

  useEffect(() => {
    void preloadInitialGridIcons();
    const timer = setTimeout(() => {
      void bootstrapCoreVoicePacks();
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <RootErrorBoundary>
        <NinjaThemeProvider>
          <PersonalityLanguageProvider>
            <QuickAddProvider>
              <NinjaProvider>
                <NinjaAlertProvider>
                  <NetworkProvider>
                    <ScreenAgentProvider>
                      <RootNavigator />
                      {Platform.OS === 'ios' ? <LivingKageCompanion /> : null}
                    </ScreenAgentProvider>
                  </NetworkProvider>
                </NinjaAlertProvider>
              </NinjaProvider>
            </QuickAddProvider>
          </PersonalityLanguageProvider>
        </NinjaThemeProvider>
      </RootErrorBoundary>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
