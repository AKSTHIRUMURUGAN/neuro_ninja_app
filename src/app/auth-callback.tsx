import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { authService } from '../services/auth/auth-service';
import {
  getLastOAuthReturnRoute,
  isWebBrowserOAuthActive,
  verifyAndConsumeOAuthState,
} from '../services/auth/oauth-state';
import { syncEngine } from '../services/sync/sync-engine';
import { useNinjaAlert } from '../context/ninja-alert-context';
import type { NinjaThemeTokens } from '../constants/theme';
import { useThemedStyles } from '../context/theme-context';

export default function AuthCallbackScreen() {
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ token?: string | string[]; state?: string | string[] }>();
  const router = useRouter();
  const { showToast } = useNinjaAlert();
  const handledRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const processAuth = useCallback(async () => {
    setErrorMessage(null);
    try {
      let token = Array.isArray(params.token) ? params.token[0] : params.token || '';
      let returnedState = Array.isArray(params.state) ? params.state[0] : params.state || '';

      if (!token || !returnedState) {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) {
          const parsed = Linking.parse(initialUrl);
          token = token || ((parsed.queryParams?.token as string) || '');
          returnedState = returnedState || ((parsed.queryParams?.state as string) || '');
        }
      }

      if (!token) {
        setErrorMessage('Missing authentication token in callback URL. Please try signing in again.');
        return;
      }

      if (isWebBrowserOAuthActive()) {
        // WebBrowser.openAuthSessionAsync in the caller is actively finishing this callback
        await new Promise((r) => setTimeout(r, 350));
        const activeStatus = await syncEngine.getStatus();
        if (activeStatus.isAuthenticated && activeStatus.user) {
          router.replace(getLastOAuthReturnRoute() as any);
          return;
        }
      }

      const stateOk = await verifyAndConsumeOAuthState(returnedState);
      if (!stateOk) {
        const existingStatus = await syncEngine.getStatus();
        if (existingStatus.isAuthenticated && existingStatus.user) {
          router.replace(getLastOAuthReturnRoute() as any);
          return;
        }
        setErrorMessage('Security check failed: unsolicited or expired authentication callback rejected.');
        return;
      }

      await authService.setExternalSession(token, { id: '', email: '', name: 'Ninja' });
      await syncEngine.refreshProfile();
      const status = await syncEngine.getStatus();
      if (!status.isAuthenticated || !status.user) {
        await syncEngine.logout();
        setErrorMessage('Received token, but could not verify your Ninja profile. Please sign in again.');
        return;
      }
      const user = status.user;

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast({
        title: 'Cloud Connected',
        message: `Welcome back, ${user.name || user.email}!`,
        type: 'success',
        icon: 'google',
      });

      router.replace(getLastOAuthReturnRoute() as any);
    } catch (err: any) {
      console.error('Auth callback processing error:', err);
      setErrorMessage(err?.message || 'Failed to complete authentication. Please try again.');
    } finally {
      setRetrying(false);
    }
  }, [params.token, params.state, router, showToast]);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;
    void processAuth();
  }, [processAuth]);

  const handleRetry = () => {
    setRetrying(true);
    void processAuth();
  };

  if (errorMessage) {
    return (
      <View style={styles.container}>
        <MaterialCommunityIcons name="alert-circle-outline" size={44} color="#F87171" />
        <Text style={styles.errorTitle}>Sign-In Could Not Complete</Text>
        <Text style={styles.errorText}>{errorMessage}</Text>
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => router.replace('/settings/cloud-sync' as any)}
          >
            <Text style={styles.primaryBtnText}>Back to Cloud Connect</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={handleRetry} disabled={retrying}>
            {retrying ? (
              <ActivityIndicator size="small" color="#E2E8F0" />
            ) : (
              <Text style={styles.secondaryBtnText}>Retry</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#00E699" />
      <Text style={styles.text}>Connecting to Cloud...</Text>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 14,
  },
  text: {
    color: theme.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  errorTitle: {
    color: theme.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  errorText: {
    color: theme.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  primaryBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: {
    color: theme.bg,
    fontWeight: '800',
    fontSize: 13,
  },
  secondaryBtn: {
    backgroundColor: theme.cardBorder,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    minWidth: 84,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: theme.textPrimary,
    fontWeight: '700',
    fontSize: 13,
  },
});
