import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';

import { resolveMascotSource, type MascotPose } from '../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { requireNetworkBeforeAction } from '../../services/network/network-guard';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { authService } from '../../services/auth/auth-service';
import {
  issueOAuthState,
  setWebBrowserOAuthActive,
  verifyAndConsumeOAuthState,
} from '../../services/auth/oauth-state';
import { syncEngine } from '../../services/sync/sync-engine';
import { guardianService } from '../../services/guardian/guardian-service';

type AuthMode = 'login' | 'register';

export default function CozyAuthScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showToast } = useNinjaAlert();
  const params = useLocalSearchParams<{ next?: string }>();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'name' | 'email' | 'password' | null>(null);
  const [loading, setLoading] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [successCelebrate, setSuccessCelebrate] = useState(false);

  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [heroAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(heroAnim, {
      toValue: 1,
      duration: 300,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [heroAnim]);

  const mascotPose: MascotPose = successCelebrate
    ? 'celebrating'
    : inlineError
    ? 'sad'
    : focusedField === 'password'
    ? 'shy'
    : focusedField === 'email' || focusedField === 'name'
    ? 'curious'
    : 'waving';

  const kageBubble = successCelebrate
    ? 'Welcome to the Dojo! Syncing your Chrome & mobile progress now.'
    : inlineError
    ? inlineError
    : mode === 'login'
    ? 'Sign in once—your streaks, wallet, and Pro plan stay synced across Chrome and your phone.'
    : 'Create your Dojo account in 10 seconds. Everything backs up securely to the cloud.';

  const completeNavigation = async () => {
    await guardianService.syncSubscriptionFromCloud().catch(() => null);
    setSuccessCelebrate(true);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => {
      if (params.next) {
        router.replace(params.next as any);
      } else if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)' as any);
      }
    }, 450);
  };

  const handleGoogleSignIn = async () => {
    const online = await requireNetworkBeforeAction('Google Sign In', () => {
      void handleGoogleSignIn();
    });
    if (!online) return;
    if (loading) return;
    setInlineError(null);
    setLoading(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const oauthState = await issueOAuthState('/(tabs)');
      const baseUrl = await syncEngine.getApiUrl();
      const redirectUrl = 'neuroninja://auth-callback';
      const authUrl = `${baseUrl}/auth/mobile-connect?returnUrl=${encodeURIComponent(
        redirectUrl
      )}&state=${encodeURIComponent(oauthState)}`;

      setWebBrowserOAuthActive(true);
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
      setWebBrowserOAuthActive(false);

      if (result.type === 'success' && result.url) {
        const parsed = Linking.parse(result.url);
        const token = (parsed.queryParams?.token as string) || '';
        const returnedState = (parsed.queryParams?.state as string) || '';
        const stateOk = await verifyAndConsumeOAuthState(returnedState);

        if (!stateOk) {
          setInlineError('Security check failed (state mismatch). Please try again.');
          return;
        }

        if (token) {
          await authService.setExternalSession(token, { id: '', email: '', name: 'Ninja' });
          await syncEngine.refreshProfile();
          const status = await syncEngine.getStatus();
          if (!status.isAuthenticated || !status.user) {
            await syncEngine.logout();
            setInlineError('Could not verify your Ninja profile. Please try again.');
            return;
          }
          showToast({
            title: 'Cloud Connected',
            message: `Signed in as ${status.user.name || status.user.email}`,
            type: 'success',
            icon: 'google',
          });
          await completeNavigation();
          return;
        }
      }

      if (result.type === 'dismiss' || result.type === 'cancel') {
        const status = await syncEngine.getStatus();
        if (status.isAuthenticated && !status.authExpired) {
          await completeNavigation();
          return;
        }
      }
    } catch (err: any) {
      setInlineError(err?.message || 'Google sign-in failed. Please try again.');
    } finally {
      setWebBrowserOAuthActive(false);
      setLoading(false);
    }
  };

  const handleEmailSubmit = async () => {
    const online = await requireNetworkBeforeAction('Sign In', () => {
      void handleEmailSubmit();
    });
    if (!online) return;
    if (loading) return;
    setInlineError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setInlineError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setInlineError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setInlineError('Please enter your name (at least 2 characters).');
      return;
    }

    setLoading(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const res =
        mode === 'login'
          ? await syncEngine.login(trimmedEmail, password)
          : await syncEngine.register(trimmedEmail, password, name.trim());

      if (!res.success) {
        setInlineError(res.error || 'Authentication failed. Please check your details.');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }

      showToast({
        title: mode === 'login' ? 'Welcome back!' : 'Account created!',
        message: `Synced with Chrome & Cloud as ${res.user?.name || trimmedEmail}`,
        mood: 'celebrate',
      });
      await completeNavigation();
    } catch (err: any) {
      setInlineError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as any))}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.syncPill}>
          <Image
            source={resolveMascotSource('kaval', 20)}
            style={{ width: 18, height: 18 }}
            contentFit="contain"
          />
          <Text style={styles.syncPillText}>Chrome + Mobile Sync</Text>
        </View>
        <View style={{ width: 38 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Mascot Hero */}
          <Animated.View
            style={[
              styles.heroWrap,
              {
                opacity: heroAnim,
                transform: [
                  {
                    translateY: heroAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [12, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <Image
              source={resolveMascotSource(mascotPose, 112)}
              style={styles.heroMascot}
              contentFit="contain"
            />
            <View style={[styles.speechBubble, inlineError ? styles.speechBubbleError : null]}>
              <Text style={[styles.speechText, inlineError ? styles.speechTextError : null]}>
                {kageBubble}
              </Text>
            </View>
          </Animated.View>

          {/* Segmented Mode Switcher */}
          <View style={styles.segmentWrap}>
            {(['login', 'register'] as AuthMode[]).map((m) => {
              const active = mode === m;
              return (
                <TouchableOpacity
                  key={m}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setMode(m);
                    setInlineError(null);
                  }}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {m === 'login' ? 'Sign In' : 'Create Account'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Google OAuth Primary Card */}
          <TouchableOpacity
            style={styles.googleBtn}
            onPress={() => void handleGoogleSignIn()}
            disabled={loading}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons name="google" size={20} color="#EA4335" />
            <Text style={styles.googleBtnText}>Continue with Google</Text>
            <Text style={styles.googleSyncBadge}>Fastest</Text>
          </TouchableOpacity>

          <View style={styles.orRow}>
            <View style={styles.orLine} />
            <Text style={styles.orText}>or with email</Text>
            <View style={styles.orLine} />
          </View>

          {/* Email Form Card */}
          <View style={styles.formCard}>
            {mode === 'register' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Your Name</Text>
                <TextInput
                  style={[styles.input, focusedField === 'name' && styles.inputFocused]}
                  value={name}
                  onChangeText={setName}
                  placeholder="Ninja Name"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="words"
                  returnKeyType="next"
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField(null)}
                  onSubmitEditing={() => emailRef.current?.focus()}
                />
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Email Address</Text>
              <TextInput
                ref={emailRef}
                style={[styles.input, focusedField === 'email' && styles.inputFocused]}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={theme.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Password</Text>
              <View style={[styles.passwordWrap, focusedField === 'password' && styles.inputFocused]}>
                <TextInput
                  ref={passwordRef}
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 6 characters"
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry={!showPassword}
                  returnKeyType="done"
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  onSubmitEditing={() => void handleEmailSubmit()}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((p) => !p)}
                  style={styles.eyeBtn}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={19}
                    color={theme.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.submitBtn, loading && { opacity: 0.7 }]}
              onPress={() => void handleEmailSubmit()}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator size="small" color={theme.primaryText} />
              ) : (
                <Text style={styles.submitBtnText}>
                  {mode === 'login' ? 'Sign In & Sync' : 'Create Account & Sync'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.footerNote}>
            Same account works seamlessly on NeuroNinja Web (Chrome) and Android.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.bg,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    syncPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, 0.1),
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.28),
    },
    syncPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.primary,
    },
    scrollContent: {
      paddingHorizontal: 20,
      paddingBottom: 36,
      gap: 16,
    },
    heroWrap: {
      alignItems: 'center',
      marginTop: 4,
      gap: 10,
    },
    heroMascot: {
      width: 104,
      height: 104,
    },
    speechBubble: {
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      borderRadius: 18,
      paddingHorizontal: 16,
      paddingVertical: 12,
      maxWidth: '94%',
    },
    speechBubbleError: {
      backgroundColor: hexToRgba('#EF4444', 0.08),
      borderColor: hexToRgba('#EF4444', 0.35),
    },
    speechText: {
      fontSize: 13.5,
      lineHeight: 19,
      color: theme.textPrimary,
      textAlign: 'center',
      fontWeight: '500',
    },
    speechTextError: {
      color: '#EF4444',
      fontWeight: '600',
    },
    segmentWrap: {
      flexDirection: 'row',
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 4,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 12,
      alignItems: 'center',
    },
    segmentBtnActive: {
      backgroundColor: theme.primary,
    },
    segmentText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    segmentTextActive: {
      color: theme.primaryText,
    },
    googleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: theme.card,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
      borderRadius: 18,
      paddingVertical: 14,
      paddingHorizontal: 16,
    },
    googleBtnText: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    googleSyncBadge: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.primary,
      backgroundColor: hexToRgba(theme.primary, 0.12),
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    orRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    orLine: {
      flex: 1,
      height: 1,
      backgroundColor: theme.cardBorder,
    },
    orText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textMuted,
    },
    formCard: {
      backgroundColor: theme.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 16,
      gap: 14,
    },
    fieldGroup: {
      gap: 6,
    },
    label: {
      fontSize: 12.5,
      fontWeight: '700',
      color: theme.textSecondary,
      marginLeft: 2,
    },
    input: {
      height: 48,
      borderRadius: 14,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 14,
      fontSize: 14.5,
      color: theme.textPrimary,
    },
    inputFocused: {
      borderColor: theme.primary,
    },
    passwordWrap: {
      height: 48,
      borderRadius: 14,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 14,
      paddingRight: 8,
    },
    passwordInput: {
      flex: 1,
      fontSize: 14.5,
      color: theme.textPrimary,
    },
    eyeBtn: {
      padding: 6,
    },
    submitBtn: {
      height: 50,
      borderRadius: 16,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    submitBtnText: {
      fontSize: 15,
      fontWeight: '800',
      color: theme.primaryText,
    },
    footerNote: {
      fontSize: 12,
      color: theme.textMuted,
      textAlign: 'center',
      marginTop: 2,
    },
  });
