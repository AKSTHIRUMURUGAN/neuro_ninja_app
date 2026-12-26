import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';

import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { guardianService } from '../../services/guardian/guardian-service';

export default function BillingCallbackScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();
  const params = useLocalSearchParams<{ status?: string; planId?: string; error?: string }>();

  useEffect(() => {
    let active = true;
    void (async () => {
      if (params.status === 'success') {
        await guardianService.syncSubscriptionFromCloud();
        if (!active) return;
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast({
          title: 'Membership Active!',
          message: 'Synced across Chrome and your Android device.',
          mood: 'celebrate',
        });
      } else if (params.status === 'failed') {
        showToast({
          title: 'Payment Not Completed',
          message: params.error || 'Please try again.',
          mood: 'sad',
        });
      }
      if (active) {
        router.replace('/lifeos/billing' as any);
      }
    })();
    return () => {
      active = false;
    };
  }, [params.error, params.status, router, showToast]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={theme.primary} />
      <Text style={styles.text}>Syncing your Razorpay membership...</Text>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.bg,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 14,
    },
    text: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.textSecondary,
    },
  });
