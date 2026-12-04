import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { telemetry } from './telemetry-service';

const FCM_TOKEN_KEY = '@nn_fcm_token_v1';

class FcmService {
  private initialized = false;
  private cachedToken: string | null = null;

  getTokenSync(): string | null {
    return this.cachedToken;
  }

  async init(): Promise<string | null> {
    if (Platform.OS === 'web') return null;
    if (this.initialized) return this.cachedToken;
    this.initialized = true;

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const messagingMod = require('@react-native-firebase/messaging');
      const messaging = typeof messagingMod?.default === 'function' ? messagingMod.default() : null;
      if (!messaging) return null;

      await messaging.registerDeviceForRemoteMessages().catch(() => {});
      const token = (await messaging.getToken().catch(() => null)) as string | null;
      if (token) {
        this.cachedToken = token;
        await AsyncStorage.setItem(FCM_TOKEN_KEY, token);
        telemetry.trackEvent('fcm_token_registered', { platform: Platform.OS });
      }

      // Subscribe to free FCM broadcast topics for Firebase Messaging console
      void messaging.subscribeToTopic('all_users').catch(() => {});
      if (Platform.OS === 'android') {
        void messaging.subscribeToTopic('android_users').catch(() => {});
      }

      messaging.onTokenRefresh((nextToken: string) => {
        this.cachedToken = nextToken;
        void AsyncStorage.setItem(FCM_TOKEN_KEY, nextToken);
      });

      messaging.onMessage(async (remoteMessage: {
        notification?: { title?: string; body?: string };
        data?: Record<string, string>;
      }) => {
        const title = remoteMessage.notification?.title;
        const body = remoteMessage.notification?.body;
        if (title || body) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: title || 'NeuroNinja',
              body: body || '',
              data: remoteMessage.data || {},
            },
            trigger: null,
          });
        }
      });

      return token;
    } catch (e) {
      telemetry.captureError(e, { subsystem: 'fcm_init' });
      return null;
    }
  }
}

export const fcmService = new FcmService();
