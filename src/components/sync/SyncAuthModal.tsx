import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { authService } from '../../services/auth/auth-service';
import {
  issueOAuthState,
  setWebBrowserOAuthActive,
  verifyAndConsumeOAuthState,
} from '../../services/auth/oauth-state';
import { syncEngine } from '../../services/sync/sync-engine';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export interface SyncAuthModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

function parseUserJson(rawUser: string): any | null {
  if (!rawUser) return null;
  try {
    return JSON.parse(decodeURIComponent(rawUser));
  } catch {
    try {
      return JSON.parse(rawUser);
    } catch {
      return null;
    }
  }
}

export function SyncAuthModal({ visible, onClose, onSuccess }: SyncAuthModalProps) {
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [authMode, setAuthMode] = useState<'google' | 'email'>('google');
  const [emailSubMode, setEmailSubMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const emailInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const handleDismiss = () => {
    if (loading) return;
    setInlineError(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  };

  const handleGoogleSignIn = async () => {
    setInlineError(null);
    setLoading(true);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const oauthState = await issueOAuthState('/settings/cloud-sync');
      const baseUrl = await syncEngine.getApiUrl();
      const redirectUrl = 'neuroninja://auth-callback';
      const authUrl = `${baseUrl}/auth/mobile-connect?returnUrl=${encodeURIComponent(redirectUrl)}&state=${encodeURIComponent(oauthState)}`;

      // Open real Google OAuth popup via Chrome Custom Tabs
      setWebBrowserOAuthActive(true);
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
      setWebBrowserOAuthActive(false);

      if (result.type === 'success' && result.url) {
        const parsed = Linking.parse(result.url);
        const token = (parsed.queryParams?.token as string) || '';
        const returnedState = (parsed.queryParams?.state as string) || '';
        const stateOk = await verifyAndConsumeOAuthState(returnedState);
        if (!stateOk) {
          setInlineError('Security check failed: OAuth state mismatch or expired. Please try again.');
          return;
        }

        if (token) {
          await authService.setExternalSession(token, { id: '', email: '', name: 'Ninja' });
          await syncEngine.refreshProfile();
          const status = await syncEngine.getStatus();
          if (!status.isAuthenticated || !status.user) {
            await syncEngine.logout();
            setInlineError('Signed in with Google, but failed to verify your Ninja profile. Please try again.');
            return;
          }
          const user = status.user;

          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          showToast({
            title: 'Cloud Connected',
            message: `Signed in as ${user.name || user.email}`,
            type: 'success',
            icon: 'google',
          });
          onSuccess?.();
          onClose();
          return;
        }
      }

      if (result.type === 'dismiss' || result.type === 'cancel') {
        // On Android, deep-link routing to /auth-callback may have already completed auth before Custom Tab closed.
        const currentStatus = await syncEngine.getStatus();
        if (currentStatus.isAuthenticated && !currentStatus.authExpired) {
          onSuccess?.();
          onClose();
        }
        return;
      }

      setInlineError('Could not complete Google authentication. Please try again or use Email & Password.');
    } catch (err: any) {
      setInlineError(err?.message || 'Google Sign-In encountered an error.');
    } finally {
      setWebBrowserOAuthActive(false);
      setLoading(false);
    }
  };

  const handleEmailSubmit = async () => {
    setInlineError(null);
    if (!email.trim() || !password.trim()) {
      setInlineError('Please provide both email and password.');
      return;
    }

    if (emailSubMode === 'register' && !name.trim()) {
      setInlineError('Please provide your name or ninja moniker.');
      return;
    }

    setLoading(true);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const result =
        emailSubMode === 'login'
          ? await authService.signInWithEmail(email, password)
          : await authService.signUpWithEmail(email, password, name);

      if (result.success) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast({
          title: emailSubMode === 'login' ? 'Welcome Back!' : 'Account Created!',
          message: 'Synced with https://neuroninja.vercel.app',
          type: 'success',
          icon: 'cloud-check',
        });
        onSuccess?.();
        onClose();
      } else {
        setInlineError(result.error || 'Server error. Please verify credentials.');
      }
    } catch (err: any) {
      setInlineError(err?.message || 'Network communication error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleDismiss}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.headerBadgeText}>CLOUD SYNC</Text>
            </View>
            <TouchableOpacity
              onPress={handleDismiss}
              style={styles.closeBtn}
              disabled={loading}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="close" size={22} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>Connect Your Account</Text>
            <Text style={styles.subtitle}>
              Keep your habits, tasks, and finance synced seamlessly with{' '}
              <Text style={styles.urlHighlight}>neuroninja.vercel.app</Text>
            </Text>

            {inlineError && (
              <View style={styles.inlineErrorBanner}>
                <MaterialCommunityIcons name="alert-circle" size={18} color="#FCA5A5" />
                <Text style={styles.inlineErrorText}>{inlineError}</Text>
              </View>
            )}

            {/* Benefits Strip */}
            <View style={styles.benefitsGrid}>
              <View style={styles.benefitItem}>
                <MaterialCommunityIcons name="cellphone-link" size={16} color="#00E699" />
                <Text style={styles.benefitText}>Desktop Web & Mobile Sync</Text>
              </View>
              <View style={styles.benefitItem}>
                <MaterialCommunityIcons name="shield-check" size={16} color="#38BDF8" />
                <Text style={styles.benefitText}>Streak & Data Protection</Text>
              </View>
              <View style={styles.benefitItem}>
                <MaterialCommunityIcons name="sword-cross" size={16} color="#A855F7" />
                <Text style={styles.benefitText}>Multi-Device Boss Battles</Text>
              </View>
            </View>

            {/* Mode Switcher */}
            <View style={styles.modeTabs}>
              <TouchableOpacity
                style={[styles.modeTab, authMode === 'google' && styles.modeTabActive]}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setAuthMode('google');
                }}
              >
                <MaterialCommunityIcons
                  name="google"
                  size={16}
                  color={authMode === 'google' ? '#070A11' : '#94A3B8'}
                />
                <Text
                  style={[styles.modeTabText, authMode === 'google' && styles.modeTabTextActive]}
                >
                  Google
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modeTab, authMode === 'email' && styles.modeTabActive]}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setAuthMode('email');
                }}
              >
                <MaterialCommunityIcons
                  name="email-outline"
                  size={16}
                  color={authMode === 'email' ? '#070A11' : '#94A3B8'}
                />
                <Text
                  style={[styles.modeTabText, authMode === 'email' && styles.modeTabTextActive]}
                >
                  Email & Password
                </Text>
              </TouchableOpacity>
            </View>

            {/* Google Auth Body */}
            {authMode === 'google' ? (
              <View style={styles.authSection}>
                <View style={styles.firebaseInfoBadge}>
                  <MaterialCommunityIcons name="firebase" size={18} color="#FFCA28" />
                  <Text style={styles.firebaseInfoText}>Firebase Cloud Authentication</Text>
                </View>

                <Text style={styles.googleExplainerText}>
                  Connect with your genuine Google account to synchronize your habits, streak milestones, calendar logs, and tasks with neuroninja.vercel.app.
                </Text>

                <TouchableOpacity
                  style={[styles.primaryActionBtn, styles.googleBtn, loading && styles.btnDisabled]}
                  onPress={handleGoogleSignIn}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color="#070A11" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="google" size={22} color="#070A11" />
                      <Text style={styles.googleBtnText}>1-Tap Sign In with Google</Text>
                    </>
                  )}
                </TouchableOpacity>

                <Text style={styles.googleSecurityNotice}>
                  A secure Google account selector popup will open. Select your Gmail account to complete sign-in.
                </Text>
              </View>
            ) : (
              /* Email Auth Body */
              <View style={styles.authSection}>
                {/* Submode toggle */}
                <View style={styles.subModeRow}>
                  <TouchableOpacity
                    style={[styles.subModeBtn, emailSubMode === 'login' && styles.subModeBtnActive]}
                    onPress={() => setEmailSubMode('login')}
                  >
                    <Text
                      style={[
                        styles.subModeText,
                        emailSubMode === 'login' && styles.subModeTextActive,
                      ]}
                    >
                      Sign In
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.subModeBtn,
                      emailSubMode === 'register' && styles.subModeBtnActive,
                    ]}
                    onPress={() => setEmailSubMode('register')}
                  >
                    <Text
                      style={[
                        styles.subModeText,
                        emailSubMode === 'register' && styles.subModeTextActive,
                      ]}
                    >
                      Create Account
                    </Text>
                  </TouchableOpacity>
                </View>

                {emailSubMode === 'register' && (
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Full Name / Moniker</Text>
                    <View style={styles.inputRow}>
                      <MaterialCommunityIcons name="account" size={18} color="#64748B" />
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. Master Ryu"
                        placeholderTextColor="#475569"
                        value={name}
                        onChangeText={(text) => {
                          setName(text);
                          if (inlineError) setInlineError(null);
                        }}
                        returnKeyType="next"
                        onSubmitEditing={() => emailInputRef.current?.focus()}
                      />
                    </View>
                  </View>
                )}

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Email Address</Text>
                  <View style={styles.inputRow}>
                    <MaterialCommunityIcons name="email-outline" size={18} color="#64748B" />
                    <TextInput
                      ref={emailInputRef}
                      style={styles.input}
                      placeholder="ninja@example.com"
                      placeholderTextColor="#475569"
                      value={email}
                      onChangeText={(text) => {
                        setEmail(text);
                        if (inlineError) setInlineError(null);
                      }}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      textContentType="emailAddress"
                      returnKeyType="next"
                      onSubmitEditing={() => passwordInputRef.current?.focus()}
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Password</Text>
                  <View style={styles.inputRow}>
                    <MaterialCommunityIcons name="lock-outline" size={18} color="#64748B" />
                    <TextInput
                      ref={passwordInputRef}
                      style={styles.input}
                      placeholder="••••••••"
                      placeholderTextColor="#475569"
                      value={password}
                      onChangeText={(text) => {
                        setPassword(text);
                        if (inlineError) setInlineError(null);
                      }}
                      secureTextEntry={!showPassword}
                      textContentType="password"
                      returnKeyType="done"
                      onSubmitEditing={() => void handleEmailSubmit()}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword((prev) => !prev)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryActionBtn, loading && styles.btnDisabled]}
                  onPress={handleEmailSubmit}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#070A11" />
                  ) : (
                    <>
                      <MaterialCommunityIcons
                        name={emailSubMode === 'login' ? 'login' : 'account-plus'}
                        size={20}
                        color="#070A11"
                      />
                      <Text style={styles.primaryActionText}>
                        {emailSubMode === 'login' ? 'Sign In to Cloud' : 'Create Cloud Account'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* Offline Local Ninja Exit Option */}
            <TouchableOpacity style={styles.localOptionBtn} onPress={handleDismiss}>
              <MaterialCommunityIcons name="shield-off-outline" size={16} color="#64748B" />
              <Text style={styles.localOptionText}>Continue as Local Ninja (Offline Only)</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.glassSheetSurface ?? theme.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 32,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.primarySoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.25)',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.primary,
  },
  headerBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1.2,
  },
  closeBtn: {
    padding: 6,
    backgroundColor: theme.surface,
    borderRadius: 14,
  },
  scroll: {
    flexGrow: 0,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: theme.textPrimary,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: theme.textSecondary,
    lineHeight: 18,
    marginBottom: 16,
  },
  urlHighlight: {
    color: theme.info,
    fontWeight: '700',
  },
  benefitsGrid: {
    backgroundColor: theme.tabBarBg,
    borderRadius: 16,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: theme.surfaceElevated,
    marginBottom: 18,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  benefitText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.textPrimary,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 4,
    gap: 6,
    marginBottom: 18,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
  },
  modeTabActive: {
    backgroundColor: theme.primary,
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  modeTabTextActive: {
    color: theme.bg,
  },
  authSection: {
    gap: 12,
    marginBottom: 16,
  },
  subModeRow: {
    flexDirection: 'row',
    backgroundColor: theme.tabBarBg,
    borderRadius: 12,
    padding: 3,
    marginBottom: 6,
  },
  subModeBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
  },
  subModeBtnActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.4)',
  },
  subModeText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.textMuted,
  },
  subModeTextActive: {
    color: theme.info,
    fontWeight: '700',
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.tabBarBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
  },
  input: {
    flex: 1,
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '500',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    borderRadius: 16,
    height: 50,
    gap: 8,
    marginTop: 8,
    shadowColor: theme.primary,
    shadowOpacity: 0.35,
    shadowRadius: 10,
  },
  googleBtn: {
    backgroundColor: theme.textPrimary,
    shadowColor: theme.textPrimary,
  },
  googleBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.bg,
  },
  primaryActionText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.bg,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  localOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
    marginTop: 6,
  },
  localOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.textMuted,
  },
  firebaseInfoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 202, 40, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 202, 40, 0.25)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 4,
  },
  firebaseInfoText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFCA28',
  },
  googleExplainerText: {
    fontSize: 13,
    color: theme.textSecondary,
    lineHeight: 18,
    marginVertical: 4,
  },
  googleSecurityNotice: {
    fontSize: 11,
    color: theme.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 16,
  },
  inlineErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  inlineErrorText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
});
