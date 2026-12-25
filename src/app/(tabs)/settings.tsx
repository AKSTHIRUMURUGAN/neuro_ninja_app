import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Switch,
  Modal,
  TextInput,
  Keyboard,
  Linking,
  Alert,
  DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';

import { useNinja } from '../../context/ninja-context';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { BrandLogo } from '../../components/ui/brand-logo';
import { PermissionHealthBanner } from '../../components/ui/PermissionHealthBanner';
import { NinjaPalette } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { getCozyCardStyle } from '../../components/ui/CozyGlassKit';
import { NinjaThemePickerCard } from '../../components/common/NinjaThemePickerCard';
import { usePersonalityLanguage } from '../../context/language-context';
import { CozyIcon } from '../../components/ui/CozyIcon';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { getIntruderLogs, clearIntruderLogs, type IntruderLogEntry } from '../../services/intruder-audit';
import { PrivacyVault } from '../../components/privacy-vault';
import { PatternSetupModal } from '../../components/pattern-setup-modal';
import { PinSetupModal } from '../../components/pin-setup-modal';
import { StealthCalculator } from '../../components/vault/stealth-calculator';
import { ProminentDisclosureModal } from '../../components/ProminentDisclosureModal';
import { OemBackgroundGuideModal } from '../../components/OemBackgroundGuideModal';
import {
  loadVaultConfig,
  saveVaultConfig,
  DISGUISE_PROFILES,
  type DisguiseMode,
  type VaultConfig,
} from '../../services/vault/vault-service';
import type { LockType } from '../../services/storage';
import type { NinjaThemeTokens } from '../../constants/theme';

export default function SettingsScreen() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useNinjaTheme();
  const { language } = usePersonalityLanguage();
  const router = useRouter();
  const { showAlert, showToast } = useNinjaAlert();
  const {
    settings,
    permissions,
    refreshPermissions,
    relockNow,
    setLockType,
    setBiometricsEnabled,
    setDecoyEnabled,
    setAutoLockDelay,
    setMasterPin,
    setMasterPattern,
    setPatternVisible,
    setPatternHaptics,
    setScramblePinKeypad,
  } = useNinja();

  const [intruderLogs, setIntruderLogs] = useState<IntruderLogEntry[]>([]);
  const [expandedSection, setExpandedSection] = useState<'permissions' | 'locker' | 'disguise' | 'eye' | 'reels' | null>('permissions');
  const [showVault, setShowVault] = useState(false);
  const [showPatternModal, setShowPatternModal] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [vaultConfig, setVaultConfig] = useState<VaultConfig | null>(null);
  const [showCalculatorModal, setShowCalculatorModal] = useState(false);
  const [showDisclosureModal, setShowDisclosureModal] = useState(false);
  const [showOemGuideModal, setShowOemGuideModal] = useState(false);
  const [floatingHudEnabled, setFloatingHudEnabled] = useState(true);
  const [accessibilityRunning, setAccessibilityRunning] = useState(false);
  const [hudAlertMins, setHudAlertMins] = useState(5);
  const [surgicalReelsBlockEnabled, setSurgicalReelsBlockEnabled] = useState(false);
  const [reelDailyBudget, setReelDailyBudget] = useState(30);
  const [todayReels, setTodayReels] = useState(0);
  const [brainStateScore, setBrainStateScore] = useState(100);
  const [eyeShieldEnabled, setEyeShieldEnabled] = useState(false);
  const [eyeShieldMode, setEyeShieldMode] = useState<'EYE_SAFE' | 'LOW_DOPAMINE'>('EYE_SAFE');
  const [eyeShieldIntensity, setEyeShieldIntensity] = useState(35);
  const [eyeShieldColorHex, setEyeShieldColorHex] = useState('#DA7C22');
  const [allAppChildShield, setAllAppChildShield] = useState(false);
  const [autoShieldOnScroll, setAutoShieldOnScroll] = useState(true);
  const [autoShieldLimit, setAutoShieldLimit] = useState(10);
  const [autoShieldLimitScope, setAutoShieldLimitScope] = useState<'session' | 'daily'>('session');
  const [customLimitInput, setCustomLimitInput] = useState('10');

  const applyEyeShield = useCallback(
    (overrides: Partial<{
      enabled: boolean;
      mode: 'EYE_SAFE' | 'LOW_DOPAMINE';
      intensity: number;
      colorHex: string;
      allAppChildMode: boolean;
      autoOnScrollLimit: boolean;
      scrollLimit: number;
      limitScope: 'session' | 'daily';
    }>) => {
      try {
        blockerEngine.setEyeShieldConfig({
          enabled: overrides.enabled ?? eyeShieldEnabled,
          mode: overrides.mode ?? eyeShieldMode,
          intensity: overrides.intensity ?? eyeShieldIntensity,
          colorHex: overrides.colorHex ?? eyeShieldColorHex,
          allAppChildMode: overrides.allAppChildMode ?? allAppChildShield,
          autoOnScrollLimit: overrides.autoOnScrollLimit ?? autoShieldOnScroll,
          scrollLimit: overrides.scrollLimit ?? autoShieldLimit,
          limitScope: overrides.limitScope ?? autoShieldLimitScope,
        });
      } catch (e) {
        console.warn('[Settings] setEyeShieldConfig failed:', e);
      }
    },
    [
      eyeShieldEnabled,
      eyeShieldMode,
      eyeShieldIntensity,
      eyeShieldColorHex,
      allAppChildShield,
      autoShieldOnScroll,
      autoShieldLimit,
      autoShieldLimitScope,
    ]
  );

  const refreshReelsState = useCallback(() => {
    if (Platform.OS === 'android') {
      setAccessibilityRunning(blockerEngine.isAccessibilityServiceRunning());
      setFloatingHudEnabled(blockerEngine.isFloatingHudEnabled());
      setSurgicalReelsBlockEnabled(blockerEngine.isSurgicalReelsBlockEnabled());
      setReelDailyBudget(blockerEngine.getReelDailyBudget());
      setTodayReels(blockerEngine.getTodayReelsCount());
      setBrainStateScore(blockerEngine.getBrainStateScore());
      const eye = blockerEngine.getEyeShieldConfig();
      setEyeShieldEnabled(eye.enabled);
      setEyeShieldMode(eye.mode);
      setEyeShieldIntensity(eye.intensity);
      setAllAppChildShield(eye.allAppChildMode);
      setAutoShieldOnScroll(eye.autoOnScrollLimit);
      setAutoShieldLimit(eye.scrollLimit);
      setCustomLimitInput(String(eye.scrollLimit));
      setAutoShieldLimitScope(eye.limitScope === 'daily' ? 'daily' : 'session');
    }
  }, [
    setAccessibilityRunning,
    setFloatingHudEnabled,
    setSurgicalReelsBlockEnabled,
    setReelDailyBudget,
    setTodayReels,
    setBrainStateScore,
  ]);

  useEffect(() => {
    void (async () => {
      const logs = await getIntruderLogs();
      setIntruderLogs(logs);
      const vc = await loadVaultConfig();
      setVaultConfig(vc);
      refreshReelsState();
    })();
  }, [refreshReelsState]);

  useFocusEffect(
    useCallback(() => {
      refreshReelsState();
    }, [refreshReelsState])
  );

  const handleToggleSurgicalReels = (val: boolean) => {
    setSurgicalReelsBlockEnabled(val);
    blockerEngine.setSurgicalReelsBlockEnabled(val);
    showToast({
      title: val ? 'Surgical Reels Blocker Armed' : 'Surgical Reels Blocker Off',
      message: val
        ? 'Instagram Reels & YouTube Shorts auto-back out. Chats & normal videos remain open!'
        : 'Reels and Shorts will not be blocked.',
      type: val ? 'shield' : 'info',
      icon: 'movie-off-outline',
    });
  };

  const handleSelectReelBudget = (budget: number) => {
    setReelDailyBudget(budget);
    blockerEngine.setReelDailyBudget(budget);
    showToast({
      title: 'Daily Reel Cap Updated',
      message: `Daily target set to ${budget} Reels before critical alert.`,
      type: 'info',
      icon: 'bullseye-arrow',
    });
  };

  const handleToggleFloatingHud = (val: boolean) => {
    setFloatingHudEnabled(val);
    blockerEngine.setFloatingHudEnabled(val);
    showToast({
      title: val ? 'Floating HUD Armed' : 'Floating HUD Lowered',
      message: val
        ? 'Live scroll capsule will float over Instagram and YouTube.'
        : 'Floating overlay disabled.',
      type: val ? 'shield' : 'warning',
      icon: 'television-guide',
    });
  };

  const handleSelectHudAlertMins = (mins: number) => {
    setHudAlertMins(mins);
    blockerEngine.setDoomscrollAlertThresholds(mins, mins * 4);
    showToast({
      title: 'Doomscroll Nudge Set',
      message: `Alert triggered after ${mins} minutes or ${mins * 4} continuous scrolls.`,
      type: 'info',
      icon: 'timer-sand',
    });
  };

  const handleSelectDisguise = async (mode: DisguiseMode) => {
    const updated = await saveVaultConfig({ disguiseMode: mode });
    setVaultConfig(updated);
    showToast({
      title: 'Disguise Active',
      message: `App camouflage updated to ${DISGUISE_PROFILES[mode].name}.`,
      type: 'success',
      icon: 'incognito',
    });
  };

  const isIOS = Platform.OS === 'ios';
  const androidDetails = permissions?.details?.platform === 'android' ? permissions.details : null;

  const handleEmergencyRelock = async () => {
    await relockNow();
    showToast({
      title: 'Shields Armed',
      message: 'All active temporary passes have been terminated.',
      type: 'shield',
      icon: 'shield-lock',
    });
  };

  const handleClearIntruders = async () => {
    await clearIntruderLogs();
    setIntruderLogs([]);
    showToast({
      title: 'Audit Cleared',
      message: 'Intruder log history has been wiped.',
      type: 'info',
      icon: 'delete-sweep',
    });
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]}>
      <CozyScreenBackdrop />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <BrandLogo size={44} borderColor={theme.primary} />
            <View>
              <Text style={[styles.badge, { color: theme.primary }]}>SYSTEM CONFIG</Text>
              <Text style={[styles.title, { color: theme.textPrimary }]}>Settings</Text>
            </View>
          </View>
        </View>

        <NinjaThemePickerCard />

        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => router.push('/settings/language' as any)}
          style={[
            getCozyCardStyle(theme),
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 14,
              marginBottom: 14,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: `${theme.primary}1F`,
              }}
            >
              <Ionicons name="language" size={20} color={theme.primary} />
            </View>
            <View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.textPrimary }}>
                Language
              </Text>
              <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                Kage Vibe: {language === 'tanglish' ? 'Tanglish' : language === 'ta' ? 'Tamil' : 'English'}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => router.push('/settings/personality' as any)}
          style={[
            getCozyCardStyle(theme),
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 14,
              marginBottom: 14,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: `${theme.warning}22`,
              }}
            >
              <Ionicons name="flame-outline" size={20} color={theme.warning} />
            </View>
            <View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.textPrimary }}>
                Kage Personality
              </Text>
              <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                Soft, Roast, or Savage (behavior only)
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
        </TouchableOpacity>

        <PermissionHealthBanner />

        {/* Quick Status Summary Strip */}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 14,
          }}
        >
          {[
            {
              label: permissions?.allGranted ? 'Shields Ready' : 'Fix Perms',
              color: permissions?.allGranted ? '#10B981' : '#F59E0B',
              section: 'permissions' as const,
            },
            {
              label: `Lock: ${settings.lockType.toUpperCase()}`,
              color: '#60A5FA',
              section: 'locker' as const,
            },
            {
              label: eyeShieldEnabled ? 'Eye Shield: ON' : 'Eye Shield: OFF',
              color: eyeShieldEnabled ? '#10B981' : '#94A3B8',
              section: 'eye' as const,
            },
            {
              label: floatingHudEnabled ? `Reels Guard: ${todayReels}/${reelDailyBudget}` : 'Reels Guard: OFF',
              color: floatingHudEnabled ? '#A78BFA' : '#94A3B8',
              section: 'reels' as const,
            },
          ].map((pill) => (
            <TouchableOpacity
              key={pill.section}
              onPress={() => {
                if (pill.section === 'eye' || pill.section === 'reels') {
                  router.push('/focus/dopamine-guardian' as any);
                } else {
                  setExpandedSection(pill.section);
                }
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: theme.glassChipBg ?? theme.surface,
                borderWidth: 1,
                borderColor: `${pill.color}44`,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: pill.color }} />
              <Text style={{ color: theme.textPrimary, fontSize: 11, fontWeight: '700' }}>{pill.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Permissions Diagnostics (Collapsible) */}
        <View style={styles.card}>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            onPress={() => setExpandedSection((prev) => (prev === 'permissions' ? null : 'permissions'))}
            activeOpacity={0.75}
          >
            <Text style={[styles.cardHeading, { marginBottom: 0 }]}>ESSENTIAL PERMISSIONS</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  backgroundColor: permissions?.allGranted ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)',
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 8,
                }}
              >
                <Text
                  style={{
                    fontSize: 10.5,
                    fontWeight: '700',
                    color: permissions?.allGranted ? NinjaPalette.emerald : NinjaPalette.amber,
                  }}
                >
                  {permissions?.allGranted ? 'All Ready' : 'Setup Needed'}
                </Text>
              </View>
              <Ionicons
                name={expandedSection === 'permissions' ? 'chevron-up' : 'chevron-down'}
                size={16}
                color="#94A3B8"
              />
            </View>
          </TouchableOpacity>

          {expandedSection === 'permissions' && (
            <View style={{ marginTop: 12 }}>

          {isIOS ? (
            <View style={styles.row}>
              <MaterialCommunityIcons
                name={permissions?.allGranted ? 'check-circle' : 'alert-circle'}
                size={22}
                color={permissions?.allGranted ? NinjaPalette.emerald : NinjaPalette.amber}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Apple Screen Time</Text>
                <Text style={styles.rowSub}>
                  {permissions?.allGranted ? 'Authorized' : 'Authorization Required'}
                </Text>
              </View>
              {!permissions?.allGranted && (
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={async () => {
                    await blockerEngine.requestPermissions();
                    await refreshPermissions();
                  }}
                >
                  <Text style={styles.actionBtnText}>Request</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <>
              {/* Permission 1: Reels & Shorts Guardian (Accessibility) */}
              <View style={styles.row}>
                <MaterialCommunityIcons
                  name={androidDetails?.accessibility ? 'check-circle' : 'alert-circle'}
                  size={22}
                  color={androidDetails?.accessibility ? NinjaPalette.emerald : '#60A5FA'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Reels &amp; Shorts Guardian</Text>
                  <Text style={styles.rowSub}>
                    {androidDetails?.accessibility ? 'Active & Monitoring' : 'Accessibility Required'}
                  </Text>
                </View>
                {!androidDetails?.accessibility && (
                  <TouchableOpacity
                    style={[styles.actionBtn, { borderColor: '#60A5FA', backgroundColor: 'rgba(96, 165, 250, 0.15)' }]}
                    onPress={() => setShowDisclosureModal(true)}
                  >
                    <Text style={[styles.actionBtnText, { color: '#60A5FA' }]}>Enable</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Permission 2: Display Over Other Apps */}
              <View style={styles.row}>
                <MaterialCommunityIcons
                  name={androidDetails?.overlay ? 'check-circle' : 'alert-circle'}
                  size={22}
                  color={androidDetails?.overlay ? NinjaPalette.emerald : NinjaPalette.amber}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Display Over Other Apps</Text>
                  <Text style={styles.rowSub}>
                    {androidDetails?.overlay ? 'Granted' : 'Permission Missing'}
                  </Text>
                </View>
                {!androidDetails?.overlay && (
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => blockerEngine.openOverlaySettings()}
                  >
                    <Text style={styles.actionBtnText}>Grant</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Permission 3: Usage Access */}
              <View style={styles.row}>
                <MaterialCommunityIcons
                  name={androidDetails?.usageStats ? 'check-circle' : 'alert-circle'}
                  size={22}
                  color={androidDetails?.usageStats ? NinjaPalette.emerald : NinjaPalette.amber}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Usage Access</Text>
                  <Text style={styles.rowSub}>
                    {androidDetails?.usageStats ? 'Granted' : 'Permission Missing'}
                  </Text>
                </View>
                {!androidDetails?.usageStats && (
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => {
                      Alert.alert(
                        'Usage Access Disclosure',
                        'NeuroNinja uses Android Usage Access solely on-device to measure app screen time and enforce your personal app timers and quotas. App usage records are never sold.',
                        [
                          { text: 'Not Now', style: 'cancel' },
                          { text: 'Continue to Settings', onPress: () => blockerEngine.openUsageStatsSettings() },
                        ]
                      );
                    }}
                  >
                    <Text style={styles.actionBtnText}>Grant</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Permission 4: Notification Guard */}
              <View style={styles.row}>
                <MaterialCommunityIcons
                  name={androidDetails?.notificationListener ? 'check-circle' : 'alert-circle'}
                  size={22}
                  color={androidDetails?.notificationListener ? NinjaPalette.emerald : '#EC4899'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Notification Guard</Text>
                  <Text style={styles.rowSub}>
                    {androidDetails?.notificationListener ? 'Shielding Active' : 'Listener Disabled'}
                  </Text>
                </View>
                {!androidDetails?.notificationListener && (
                  <TouchableOpacity
                    style={[styles.actionBtn, { borderColor: '#EC4899', backgroundColor: 'rgba(236, 72, 153, 0.15)' }]}
                    onPress={() => {
                      Alert.alert(
                        'Notification Access Disclosure',
                        'NeuroNinja uses Android Notification Access locally on-device to hold distracting alerts in your quiet vault. Notification text is never uploaded or sold.',
                        [
                          { text: 'Not Now', style: 'cancel' },
                          { text: 'Continue to Settings', onPress: () => blockerEngine.openNotificationListenerSettings() },
                        ]
                      );
                    }}
                  >
                    <Text style={[styles.actionBtnText, { color: '#EC4899' }]}>Enable</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Permission 5: Background Battery Exemption */}
              <View style={styles.row}>
                <MaterialCommunityIcons
                  name={androidDetails?.batteryOptimization ? 'check-circle' : 'alert-circle'}
                  size={22}
                  color={androidDetails?.batteryOptimization ? NinjaPalette.emerald : '#38BDF8'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Background Protection</Text>
                  <Text style={styles.rowSub}>
                    {androidDetails?.batteryOptimization ? 'Unrestricted / Safe' : 'Optimized (May be killed)'}
                  </Text>
                </View>
                {!androidDetails?.batteryOptimization && (
                  <TouchableOpacity
                    style={[styles.actionBtn, { borderColor: '#38BDF8', backgroundColor: 'rgba(56, 189, 248, 0.15)' }]}
                    onPress={() => blockerEngine.requestIgnoreBatteryOptimization()}
                  >
                    <Text style={[styles.actionBtnText, { color: '#38BDF8' }]}>Allow</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* OEM Autostart Guide Button */}
              <TouchableOpacity
                style={styles.oemGuideBtn}
                onPress={() => setShowOemGuideModal(true)}
              >
                <MaterialCommunityIcons name="cellphone-cog" size={18} color="#60A5FA" />
                <Text style={styles.oemGuideBtnText}>
                  OEM Background Protection Guide ({blockerEngine.getDeviceManufacturer().toUpperCase()})
                </Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            style={styles.recheckBtn}
            onPress={() => refreshPermissions()}
          >
            <MaterialCommunityIcons name="refresh" size={16} color={NinjaPalette.textSecondary} />
            <Text style={styles.recheckBtnText}>Re-check Permissions</Text>
          </TouchableOpacity>
            </View>
          )}
        </View>

        {/* App Locker 2.0 & Camouflage Controls (Collapsible) */}
        <View style={styles.card}>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            onPress={() => setExpandedSection((prev) => (prev === 'locker' ? null : 'locker'))}
            activeOpacity={0.75}
          >
            <Text style={[styles.cardHeading, { marginBottom: 0 }]}>APP LOCKER &amp; VAULT</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: NinjaPalette.emerald }}>
                {settings.lockType.toUpperCase()}
              </Text>
              <Ionicons
                name={expandedSection === 'locker' ? 'chevron-up' : 'chevron-down'}
                size={16}
                color="#94A3B8"
              />
            </View>
          </TouchableOpacity>

          {expandedSection === 'locker' && (
            <View style={{ marginTop: 12 }}>

          {/* Master Lock Type Selector */}
          <Text style={styles.subHeading}>PRIMARY LOCK MECHANISM</Text>
          <View style={styles.lockTypeGrid}>
            {[
              { id: 'pattern' as LockType, label: 'Pattern', icon: 'gesture-tap', desc: 'Gesture trace' },
              { id: 'pin' as LockType, label: 'PIN Lock', icon: 'dialpad', desc: '4-digit code' },
              { id: 'biometric' as LockType, label: 'Fingerprint', icon: 'fingerprint', desc: 'Biometric' },
              { id: 'gate' as LockType, label: 'Mindful Gate', icon: 'leaf', desc: 'Friction challenge' },
            ].map((item) => {
              const isSelected =
                settings.lockType === item.id ||
                (item.id === 'pin' && settings.lockType === 'scramble_pin');
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.lockTypeCard, isSelected && styles.lockTypeCardActive]}
                  onPress={() => setLockType(item.id)}
                  activeOpacity={0.8}
                >
                  <MaterialCommunityIcons
                    name={item.icon as any}
                    size={24}
                    color={isSelected ? NinjaPalette.emerald : '#94A3B8'}
                  />
                  <Text style={[styles.lockTypeLabel, isSelected && styles.lockTypeLabelActive]}>
                    {item.label}
                  </Text>
                  <Text style={styles.lockTypeDesc}>{item.desc}</Text>
                  {isSelected && (
                    <View style={styles.lockTypeCheck}>
                      <MaterialCommunityIcons name="check" size={12} color="#070A11" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Pattern Lock Configuration Sub-section */}
          <View style={styles.configSubCard}>
            <View style={styles.configSubCardHeader}>
              <MaterialCommunityIcons name="dots-grid" size={20} color={NinjaPalette.emerald} />
              <View style={{ flex: 1 }}>
                <Text style={styles.configSubCardTitle}>Pattern Lock Settings</Text>
                <Text style={styles.configSubCardSub}>
                  {settings.masterPattern?.length
                    ? `Configured (${settings.masterPattern.length} nodes connected)`
                    : 'Default pattern active ([0, 1, 2, 5, 8])'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.configActionBtn}
                onPress={() => setShowPatternModal(true)}
              >
                <Text style={styles.configActionBtnText}>Change</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.subCardRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.subRowTitle}>Show Connecting Trace</Text>
                <Text style={styles.subRowSub}>Display glowing lines between pattern dots</Text>
              </View>
              <Switch
                value={settings.patternVisible ?? true}
                onValueChange={setPatternVisible}
                thumbColor={settings.patternVisible  ? theme.primary : theme.textMuted}
                trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
              />
            </View>

            <View style={[styles.subCardRow, { borderBottomWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.subRowTitle}>Haptic Feedback on Dots</Text>
                <Text style={styles.subRowSub}>Vibrate whenever a pattern node is touched</Text>
              </View>
              <Switch
                value={settings.patternHaptics ?? true}
                onValueChange={setPatternHaptics}
                thumbColor={settings.patternHaptics  ? theme.primary : theme.textMuted}
                trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
              />
            </View>
          </View>

          {/* PIN Lock Configuration Sub-section */}
          <View style={styles.configSubCard}>
            <View style={styles.configSubCardHeader}>
              <MaterialCommunityIcons name="numeric" size={20} color="#60A5FA" />
              <View style={{ flex: 1 }}>
                <Text style={styles.configSubCardTitle}>PIN Lock Settings</Text>
                <Text style={styles.configSubCardSub}>
                  Master PIN: {settings.masterPin ? '••••' : '1234 (Default)'}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.configActionBtn, { borderColor: '#60A5FA', backgroundColor: 'rgba(96, 165, 250, 0.15)' }]}
                onPress={() => setShowPinModal(true)}
              >
                <Text style={[styles.configActionBtnText, { color: '#60A5FA' }]}>Change</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.subCardRow, { borderBottomWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.subRowTitle}>Scramble Keypad Layout</Text>
                <Text style={styles.subRowSub}>
                  Randomizes digit positions to prevent screen smudge reading
                </Text>
              </View>
              <Switch
                value={settings.scramblePinKeypad ?? false}
                onValueChange={setScramblePinKeypad}
                thumbColor={settings.scramblePinKeypad  ? theme.primary : theme.textMuted}
                trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
              />
            </View>
          </View>

          {/* Biometrics */}
          <View style={styles.row}>
            <Ionicons name="finger-print" size={20} color="#34D399" />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Biometric Fast-Unlock</Text>
              <Text style={styles.rowSub}>Auto-prompts fingerprint sensor immediately on lock</Text>
            </View>
            <Switch
              value={settings.biometricsEnabled}
              onValueChange={setBiometricsEnabled}
              thumbColor={settings.biometricsEnabled  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          {/* Camouflage Fake Crash */}
          <View style={styles.row}>
            <Ionicons name="eye-off-outline" size={20} color="#F59E0B" />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Camouflage Fake Crash</Text>
              <Text style={styles.rowSub}>Disguises lock screen as fake Android app crash</Text>
            </View>
            <Switch
              value={settings.decoyEnabled}
              onValueChange={setDecoyEnabled}
              thumbColor={settings.decoyEnabled  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          {/* Auto-Lock Delay Selector (AppLock Parity) */}
          <View style={styles.delayConfigBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <MaterialCommunityIcons name="timer-sand" size={18} color="#00E699" />
              <Text style={styles.delayTitle}>Auto-Lock Delay</Text>
            </View>
            <Text style={styles.delaySub}>
              How quickly sealed applications re-lock after switching out.
            </Text>
            <View style={styles.delayTabs}>
              {[
                { label: 'Immediate', sec: 0 },
                { label: '1 Minute', sec: 60 },
                { label: '5 Minutes', sec: 300 },
              ].map((opt) => {
                const isSelected = (settings.autoLockDelaySeconds ?? 0) === opt.sec;
                return (
                  <TouchableOpacity
                    key={opt.sec}
                    style={[styles.delayTab, isSelected && styles.delayTabActive]}
                    onPress={() => setAutoLockDelay(opt.sec)}
                  >
                    <Text style={[styles.delayTabText, isSelected && styles.delayTabTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Intruder Audit Log Count */}
          <TouchableOpacity style={styles.actionRow} onPress={handleClearIntruders}>
            <MaterialCommunityIcons name="shield-alert-outline" size={22} color="#EF4444" />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Intruder Security Audit</Text>
              <Text style={styles.actionRowSub}>
                {intruderLogs.length} failed unlock incidents logged (Tap to wipe)
              </Text>
            </View>
          </TouchableOpacity>

          {/* Privacy Vault */}
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => setShowVault(true)}
          >
            <MaterialCommunityIcons name="safe" size={22} color="#F59E0B" />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Encrypted Privacy Vault</Text>
              <Text style={styles.actionRowSub}>Private notes and secret data protected in sandbox</Text>
            </View>
          </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Modal for Pattern Setup */}
        <PatternSetupModal
          visible={showPatternModal}
          onClose={() => setShowPatternModal(false)}
          onSave={async (newPattern) => {
            await setMasterPattern(newPattern);
            setShowPatternModal(false);
            showToast({
              title: 'Pattern Saved',
              message: 'Your new master unlock pattern has been recorded.',
              type: 'success',
              icon: 'gesture-tap',
            });
          }}
        />

        {/* Modal for PIN Setup */}
        <PinSetupModal
          visible={showPinModal}
          onClose={() => setShowPinModal(false)}
          onSave={async (newPin) => {
            await setMasterPin(newPin);
            setShowPinModal(false);
            showToast({
              title: 'PIN Saved',
              message: 'Your new master unlock PIN has been saved.',
              type: 'success',
              icon: 'dialpad',
            });
          }}
        />

        {/* Modal for Privacy Vault */}
        <Modal visible={showVault} animationType="slide">
          <PrivacyVault onClose={() => setShowVault(false)} />
        </Modal>

        {/* Modal for Stealth Calculator Camouflage */}
        <Modal visible={showCalculatorModal} animationType="slide">
          <StealthCalculator
            secretPin={settings.masterPin || '1234'}
            onUnlockVault={() => {
              setShowCalculatorModal(false);
              showAlert({
                title: 'Vault Breached',
                message: 'Secret PIN accepted. Stealth Vault unlocked.',
                type: 'shield',
                icon: 'shield-key',
              });
            }}
            onExit={() => setShowCalculatorModal(false)}
          />
        </Modal>

        {/* Vault Disguise & Camouflage Card (Collapsible) */}
        <View style={styles.card}>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            onPress={() => setExpandedSection((prev) => (prev === 'disguise' ? null : 'disguise'))}
            activeOpacity={0.75}
          >
            <Text style={[styles.cardHeading, { marginBottom: 0, flex: 1, marginRight: 8 }]} numberOfLines={1}>VAULT CAMOUFLAGE &amp; DISGUISE</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted }}>
                {DISGUISE_PROFILES[vaultConfig?.disguiseMode ?? 'none'].name}
              </Text>
              <Ionicons
                name={expandedSection === 'disguise' ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={theme.textMuted}
              />
            </View>
          </TouchableOpacity>

          {expandedSection === 'disguise' && (
            <View style={{ marginTop: 10 }}>
          <Text style={styles.delaySub}>
            Disguise your protected apps and vault behind common stealth covers.
          </Text>

          <View style={styles.lockTypeGrid}>
            {(['none', 'calculator', 'game_vault', 'notes'] as DisguiseMode[]).map((mode) => {
              const profile = DISGUISE_PROFILES[mode];
              const isSelected = (vaultConfig?.disguiseMode ?? 'none') === mode;

              return (
                <TouchableOpacity
                  key={mode}
                  style={[styles.lockTypeCard, isSelected && styles.lockTypeCardActive]}
                  onPress={() => void handleSelectDisguise(mode)}
                >
                  <MaterialCommunityIcons
                    name={profile.icon as any}
                    size={24}
                    color={isSelected ? NinjaPalette.emerald : '#94A3B8'}
                  />
                  <Text style={[styles.lockTypeLabel, isSelected && styles.lockTypeLabelActive]}>
                    {profile.name}
                  </Text>
                  <Text style={styles.lockTypeDesc}>{profile.subtitle}</Text>
                  {isSelected && (
                    <View style={styles.lockTypeCheck}>
                      <MaterialCommunityIcons name="check" size={12} color="#070A11" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Test Stealth Calculator Button */}
          <TouchableOpacity
            style={[styles.actionRow, { borderBottomWidth: 0, marginTop: 8 }]}
            onPress={() => setShowCalculatorModal(true)}
          >
            <MaterialCommunityIcons name="calculator-variant" size={22} color="#06B6D4" />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Test Stealth Calculator Keypad</Text>
              <Text style={styles.actionRowSub}>
                Type PIN ({settings.masterPin || '1234'}) and press &apos;=&apos; to unlock vault
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color="#64748B" />
          </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Unified Dopamine, HUD & Reels Guardian Summary Card */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CozyIcon name="focus" size={24} bare />
              <Text style={[styles.cardHeading, { marginBottom: 0 }]}>DOPAMINE, HUD &amp; REELS GUARDIAN</Text>
            </View>
            <Switch
              value={floatingHudEnabled}
              onValueChange={handleToggleFloatingHud}
              thumbColor={floatingHudEnabled  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>
          <Text style={styles.delaySub}>
            Brain State: {brainStateScore}% · Reels Today: {todayReels}/{reelDailyBudget} · Eye Shield: {eyeShieldEnabled ? 'ON' : 'OFF'}
          </Text>
          <TouchableOpacity
            style={[styles.actionRow, { borderBottomWidth: 0, marginTop: 8 }]}
            onPress={() => router.push('/focus/dopamine-guardian' as any)}
          >
            <MaterialCommunityIcons name="tune-variant" size={20} color={theme.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Open Dopamine &amp; HUD Guardian Hub</Text>
              <Text style={styles.actionRowSub}>
                Toggle HUD Scroll Counter, Block Reels Only, Daily Cap &amp; Grayscale Eye Shield
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Eye Protection & Low-Dopamine Grayscale Shield (Student & Child-Safe) */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CozyIcon name="eye_care" size={24} bare />
              <Text style={styles.cardHeading}>EYE PROTECTION &amp; LOW-DOPAMINE SHIELD</Text>
            </View>
            <Switch
              value={eyeShieldEnabled}
              onValueChange={(val) => {
                setEyeShieldEnabled(val);
                applyEyeShield({ enabled: val });
              }}
              thumbColor={eyeShieldEnabled  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>
          <Text style={styles.delaySub}>
            Reduces harsh bright colors &amp; blue light across all apps (safe for students &amp; small children) or auto-dims after scroll limits to curb doomscrolling.
          </Text>

          {/* Mode Selector */}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {[
              { id: 'EYE_SAFE' as const, label: '👁️ Warm Eye-Safe' },
              { id: 'LOW_DOPAMINE' as const, label: '🖤 Low-Dopamine Gray' },
            ].map((m) => (
              <TouchableOpacity
                key={m.id}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  borderRadius: 999,
                  alignItems: 'center',
                  backgroundColor: eyeShieldMode === m.id ? theme.primary : theme.glassChipBg ?? theme.surfaceElevated,
                  borderWidth: 1,
                  borderColor: eyeShieldMode === m.id ? theme.primary : theme.cardBorder,
                }}
                onPress={() => {
                  setEyeShieldMode(m.id);
                  applyEyeShield({ mode: m.id });
                }}
              >
                <Text style={{ color: eyeShieldMode === m.id ? theme.primaryText : theme.textPrimary, fontSize: 12, fontWeight: '800' }}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Color Tint Setter */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }} contentContainerStyle={{ gap: 6 }}>
            {[
              { label: 'Warm Amber', hex: '#DA7C22', mode: 'EYE_SAFE' as const },
              { label: 'Soft Sepia', hex: '#B48246', mode: 'EYE_SAFE' as const },
              { label: 'Paper Cream', hex: '#EBDEB9', mode: 'EYE_SAFE' as const },
              { label: 'Deep Night', hex: '#C32A1E', mode: 'EYE_SAFE' as const },
              { label: 'Grayscale', hex: '#26221C', mode: 'LOW_DOPAMINE' as const },
            ].map((tint) => {
              const active = eyeShieldColorHex.toUpperCase() === tint.hex;
              return (
                <TouchableOpacity
                  key={tint.label}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingVertical: 6,
                    paddingHorizontal: 10,
                    borderRadius: 999,
                    backgroundColor: active ? theme.primarySoft : theme.glassChipBg ?? theme.surfaceElevated,
                    borderWidth: 1,
                    borderColor: active ? theme.primary : theme.cardBorder,
                  }}
                  onPress={() => {
                    setEyeShieldColorHex(tint.hex);
                    setEyeShieldMode(tint.mode);
                    applyEyeShield({ colorHex: tint.hex, mode: tint.mode, enabled: true });
                    setEyeShieldEnabled(true);
                  }}
                >
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tint.hex }} />
                  <Text style={{ color: theme.textPrimary, fontSize: 11, fontWeight: '700' }}>{tint.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Smooth Intensity Stepper & Presets */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
            <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '800' }}>
              OVERLAY OPACITY: {eyeShieldIntensity}%
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity
                style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: theme.surfaceElevated }}
                onPress={() => {
                  const next = Math.max(5, eyeShieldIntensity - 5);
                  setEyeShieldIntensity(next);
                  applyEyeShield({ intensity: next });
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '800' }}>-5%</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: theme.surfaceElevated }}
                onPress={() => {
                  const next = Math.min(85, eyeShieldIntensity + 5);
                  setEyeShieldIntensity(next);
                  applyEyeShield({ intensity: next });
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '800' }}>+5%</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
            {[15, 30, 45, 65, 80].map((val) => (
              <TouchableOpacity
                key={val}
                style={{
                  flex: 1,
                  paddingVertical: 6,
                  borderRadius: 999,
                  alignItems: 'center',
                  backgroundColor: eyeShieldIntensity === val ? theme.primary : theme.surfaceElevated,
                }}
                onPress={() => {
                  setEyeShieldIntensity(val);
                  applyEyeShield({ intensity: val });
                }}
              >
                <Text
                  style={{
                    color: eyeShieldIntensity === val ? theme.primaryText : theme.textMuted,
                    fontSize: 11,
                    fontWeight: '800',
                  }}
                >
                  {val}%
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Child / Student All-App Toggle */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ color: theme.textPrimary, fontSize: 12.5, fontWeight: '700' }}>
                All-App Child &amp; Student Eye Shield
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                Keep filter active across all apps (auto-pauses on banking/UPI)
              </Text>
            </View>
            <Switch
              value={allAppChildShield}
              onValueChange={(val) => {
                setAllAppChildShield(val);
                applyEyeShield({ enabled: eyeShieldEnabled || val, allAppChildMode: val });
                if (val) setEyeShieldEnabled(true);
              }}
              thumbColor={allAppChildShield ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.surfaceElevated, true: theme.primarySoft }}
            />
          </View>

          {/* Auto-Activate on Scroll Limit */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ color: theme.textPrimary, fontSize: 12.5, fontWeight: '700' }}>
                Auto-Grayscale After Scroll Limit
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                Automatically enables Low-Dopamine Shield after {autoShieldLimit} reels/shorts{' '}
                {autoShieldLimitScope === 'daily' ? 'per day' : 'per session'}
              </Text>
            </View>
            <Switch
              value={autoShieldOnScroll}
              onValueChange={(val) => {
                setAutoShieldOnScroll(val);
                applyEyeShield({ autoOnScrollLimit: val });
              }}
              thumbColor={autoShieldOnScroll  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          {autoShieldOnScroll ? (
            <View style={{ marginTop: 8, gap: 8 }}>
              {/* Per-Session vs Daily Total Scope */}
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {[
                  { id: 'session' as const, label: 'Per Session' },
                  { id: 'daily' as const, label: 'Daily Total' },
                ].map((sc) => (
                  <TouchableOpacity
                    key={sc.id}
                    style={{
                      flex: 1,
                      paddingVertical: 6,
                      borderRadius: 8,
                      alignItems: 'center',
                      backgroundColor: autoShieldLimitScope === sc.id ? '#1E293B' : '#0F172A',
                      borderWidth: 1,
                      borderColor: autoShieldLimitScope === sc.id ? '#38BDF8' : 'rgba(255,255,255,0.06)',
                    }}
                    onPress={() => {
                      setAutoShieldLimitScope(sc.id);
                      applyEyeShield({ limitScope: sc.id });
                    }}
                  >
                    <Text
                      style={{
                        color: autoShieldLimitScope === sc.id ? '#38BDF8' : '#94A3B8',
                        fontSize: 11,
                        fontWeight: '800',
                      }}
                    >
                      {sc.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Quick Presets */}
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {[5, 10, 15, 25].map((lim) => (
                  <TouchableOpacity
                    key={lim}
                    style={{
                      flex: 1,
                      paddingVertical: 6,
                      borderRadius: 8,
                      alignItems: 'center',
                      backgroundColor: autoShieldLimit === lim ? '#38BDF8' : '#0F172A',
                    }}
                    onPress={() => {
                      setAutoShieldLimit(lim);
                      setCustomLimitInput(String(lim));
                      applyEyeShield({ scrollLimit: lim });
                    }}
                  >
                    <Text
                      style={{
                        color: autoShieldLimit === lim ? '#070A11' : '#94A3B8',
                        fontSize: 11,
                        fontWeight: '800',
                      }}
                    >
                      {lim} Reels
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Custom Number Input */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  value={customLimitInput}
                  onChangeText={(txt) => setCustomLimitInput(txt.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  maxLength={3}
                  placeholder="Custom (1-500)"
                  placeholderTextColor={theme.textMuted}
                  style={{
                    flex: 1,
                    backgroundColor: theme.surfaceElevated,
                    color: theme.textPrimary,
                    fontSize: 12.5,
                    fontWeight: '700',
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: theme.cardBorder,
                  }}
                />
                <TouchableOpacity
                  style={{
                    backgroundColor: theme.primary,
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                    borderRadius: 999,
                  }}
                  onPress={() => {
                    const parsed = parseInt(customLimitInput, 10);
                    const clamped = Number.isFinite(parsed) ? Math.min(500, Math.max(1, parsed)) : autoShieldLimit;
                    setAutoShieldLimit(clamped);
                    setCustomLimitInput(String(clamped));
                    applyEyeShield({ scrollLimit: clamped });
                    Keyboard.dismiss();
                  }}
                >
                  <Text style={{ color: theme.primaryText, fontSize: 12, fontWeight: '800' }}>Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.actionRow, { marginTop: 10, marginBottom: 0 }]}
            onPress={() => blockerEngine.openSystemGrayscaleSettings()}
          >
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.surfaceElevated,
                marginRight: 10,
              }}
            >
              <MaterialCommunityIcons name="invert-colors" size={18} color={theme.textSecondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Open Android System Grayscale</Text>
              <Text style={styles.actionRowSub}>
                Optional: Enable OS-level Color Correction / Monochrome in Accessibility
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color="#64748B" />
          </TouchableOpacity>
        </View>

        {/* Floating Reels & Short-Video Guardian (Competitor Parity: Doomy, Brainrot, SaneScroll) */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="movie-outline" size={20} color="#00E699" />
              <Text style={styles.cardHeading}>REELS & SHORT-VIDEO GUARDIAN</Text>
            </View>
            <Switch
              value={floatingHudEnabled}
              onValueChange={handleToggleFloatingHud}
              thumbColor={floatingHudEnabled  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>
          <Text style={styles.delaySub}>
            Floats a draggable edge-snapping pill with reactive Kage mascot, 2-second view threshold, Brain State meter, and mindful breath interruptions.
          </Text>

          {/* Live Reel Tracker Metrics Strip */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: theme.surfaceElevated,
            borderRadius: 20,
            padding: 12,
            marginTop: 10,
            borderWidth: 1,
            borderColor: theme.cardBorder,
            justifyContent: 'space-around'
          }}>
            <View style={{ alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Ionicons name="flame" size={15} color={theme.warning} />
                <Text style={{ fontSize: 16, fontWeight: '800', color: theme.warning }}>{todayReels}</Text>
              </View>
              <Text style={{ fontSize: 10, color: theme.textMuted, marginTop: 2 }}>Reels Today</Text>
            </View>
            <View style={{ width: 1, height: 24, backgroundColor: theme.cardBorder }} />
            <View style={{ alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Ionicons name="speedometer-outline" size={15} color={theme.info} />
                <Text style={{ fontSize: 16, fontWeight: '800', color: theme.info }}>{brainStateScore}%</Text>
              </View>
              <Text style={{ fontSize: 10, color: theme.textMuted, marginTop: 2 }}>Brain State</Text>
            </View>
            <View style={{ width: 1, height: 24, backgroundColor: theme.cardBorder }} />
            <View style={{ alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Ionicons name="flag-outline" size={15} color={theme.primary} />
                <Text style={{ fontSize: 16, fontWeight: '800', color: theme.primary }}>{reelDailyBudget}</Text>
              </View>
              <Text style={{ fontSize: 10, color: theme.textMuted, marginTop: 2 }}>Daily Target</Text>
            </View>
          </View>

          {/* Feature 1: Surgical Reels & Shorts Auto-Block (Sane Scrolling & StopScroll Parity) */}
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: theme.surfaceElevated,
            borderRadius: 20,
            padding: 12,
            marginTop: 12,
            borderWidth: 1,
            borderColor: theme.cardBorder
          }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <MaterialCommunityIcons name="movie-off-outline" size={16} color={theme.info} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary }}>
                  Surgically Block Reels & Shorts
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 2 }}>
                Instantly exits Reels & Shorts into home feed. Instagram DMs, posts, and regular YouTube videos remain 100% accessible!
              </Text>
            </View>
            <Switch
              value={surgicalReelsBlockEnabled}
              onValueChange={handleToggleSurgicalReels}
              thumbColor={surgicalReelsBlockEnabled  ? theme.primary : theme.textMuted}
              trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
            />
          </View>

          {/* Feature 2: Daily Reel Cap Targets (ReelCounter Parity) */}
          <View style={[styles.delayConfigBox, { marginTop: 12 }]}>
            <Text style={styles.delayTitle}>Daily Reel Target Cap</Text>
            <Text style={styles.delaySub}>
              Sets daily boundary before critical dopamine shield fracture warning.
            </Text>
            <View style={styles.delayTabs}>
              {[
                { label: '15 Reels', count: 15 },
                { label: '30 Reels', count: 30 },
                { label: '45 Reels', count: 45 },
                { label: '60 Reels', count: 60 },
              ].map((opt) => {
                const isSelected = reelDailyBudget === opt.count;
                return (
                  <TouchableOpacity
                    key={opt.count}
                    style={[styles.delayTab, isSelected && styles.delayTabActive]}
                    onPress={() => handleSelectReelBudget(opt.count)}
                  >
                    <Text style={[styles.delayTabText, isSelected && styles.delayTabTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Feature 3: Periodic Break Nudge Alerts */}
          <View style={[styles.delayConfigBox, { marginTop: 12 }]}>
            <Text style={styles.delayTitle}>Periodic Break Nudges</Text>
            <Text style={styles.delaySub}>
              Tactile pulse & mindful reality check after continuous scrolling.
            </Text>
            <View style={styles.delayTabs}>
              {[
                { label: '3m (12 reels)', mins: 3 },
                { label: '5m (20 reels)', mins: 5 },
                { label: '10m (40 reels)', mins: 10 },
              ].map((opt) => {
                const isSelected = hudAlertMins === opt.mins;
                return (
                  <TouchableOpacity
                    key={opt.mins}
                    style={[styles.delayTab, isSelected && styles.delayTabActive]}
                    onPress={() => handleSelectHudAlertMins(opt.mins)}
                  >
                    <Text style={[styles.delayTabText, isSelected && styles.delayTabTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Accessibility Service Status & 2-Second Filter Intimation */}
          <TouchableOpacity
            style={[styles.actionRow, { borderBottomWidth: 0, marginTop: 8 }]}
            onPress={() => setShowDisclosureModal(true)}
          >
            <MaterialCommunityIcons
              name={accessibilityRunning ? 'check-decagram' : 'gesture-swipe-vertical'}
              size={22}
              color={accessibilityRunning ? NinjaPalette.emerald : '#38BDF8'}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>
                {accessibilityRunning
                  ? 'Precision Reel Guardian Active (2s Threshold)'
                  : 'Enable Exact Scroll Counter'}
              </Text>
              <Text style={styles.actionRowSub}>
                {accessibilityRunning
                  ? 'Scoped to Instagram, YouTube & locked apps only. Auto-pauses on GPay/UPI.'
                  : 'Optional: enable for Instagram Reels & YouTube Shorts tracking (auto-pauses on GPay/UPI).'}
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color="#64748B" />
          </TouchableOpacity>

          {accessibilityRunning && (
            <TouchableOpacity
              style={[styles.actionRow, { borderBottomWidth: 0, marginTop: 4 }]}
              onPress={() => {
                blockerEngine.pauseAccessibilityForPayment();
                setAccessibilityRunning(false);
              }}
            >
              <MaterialCommunityIcons name="credit-card-check-outline" size={22} color="#F59E0B" />
              <View style={{ flex: 1 }}>
                <Text style={styles.actionRowTitle}>Pause Guard for GPay / UPI</Text>
                <Text style={styles.actionRowSub}>
                  1-tap disable Accessibility for safe payments (or use Quick Settings tile).
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>

        {/* Neuro AI, Safety & Wellbeing Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>NEURO AI, SAFETY &amp; WELLBEING</Text>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/lifeos/ai?tab=journey' as any)}
          >
            <CozyIcon name="ai" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Neuro AI &amp; Voice Hub</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Voice chat, local brain &amp; playground
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/lifeos/ai/notifications' as any)}
          >
            <CozyIcon name="notification" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Notification Intelligence</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Smart triage &amp; OTP guard
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/notifications' as any)}
          >
            <CozyIcon name="notification" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Notification Vault</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Held alerts &amp; VIP inbox
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/lifeos/ai/eye-care' as any)}
          >
            <CozyIcon name="eye_care" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Eye Protection &amp; Comfort</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Warm tint &amp; 20-20-20 breaks
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/lifeos/ai/safe-search' as any)}
          >
            <CozyIcon name="safe_internet" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Safe Search &amp; Research</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Filtered search &amp; quick notes
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/social/settings' as any)}
          >
            <CozyIcon name="room" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Social Privacy &amp; Rooms</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Room invites &amp; leaderboard privacy
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionRow, { borderBottomWidth: 0 }]}
            onPress={() => router.push('/lifeos/guardian/parental-controls' as any)}
          >
            <CozyIcon name="curfew" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Guardian Parental Controls</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Bedtime curfews &amp; app quotas
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Unified Connections & Services Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>CONNECTIONS &amp; SERVICES</Text>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/guardian' as any)}
          >
            <CozyIcon name="safe_internet" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Safe Internet Guardian</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                System DNS shield &amp; threat filter
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/family' as any)}
          >
            <CozyIcon name="family" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Family &amp; Study Control</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                QR pairing &amp; study lock
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/lifeos/ai?tab=offline' as any)}
          >
            <CozyIcon name="voice_packs" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Offline Voice &amp; Hi Ninja</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                1-tap local brain &amp; voice packs
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.push('/settings/cloud-sync' as any)}
          >
            <CozyIcon name="cloud_sync" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Cloud Sync &amp; Web Connect</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Encrypted sync with web dashboard
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionRow, { borderBottomWidth: 0 }]}
            onPress={() => router.push('/lifeos/billing' as any)}
          >
            <CozyIcon name="membership" size={30} bare />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Pro &amp; Family Membership</Text>
              <Text style={styles.actionRowSub} numberOfLines={1}>
                Plans, coupons &amp; receipts
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardHeading}>DISCIPLINE ACTIONS</Text>

          <TouchableOpacity style={styles.actionRow} onPress={handleEmergencyRelock}>
            <MaterialCommunityIcons name="lock-reset" size={22} color={NinjaPalette.danger} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Terminate All Temporary Passes</Text>
              <Text style={styles.actionRowSub}>Immediately re-blocks all sealed apps</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => router.replace('/onboarding' as any)}
          >
            <MaterialCommunityIcons name="compass" size={22} color={NinjaPalette.cyan} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Replay Onboarding</Text>
              <Text style={styles.actionRowSub}>Re-run setup &amp; permission assistant</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Privacy & Legal (Play Store Compliance) */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>PRIVACY &amp; LEGAL</Text>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => void Linking.openURL('https://neuroninja.vercel.app/privacy')}
          >
            <MaterialCommunityIcons name="shield-account-outline" size={22} color={NinjaPalette.emerald} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Privacy Policy</Text>
              <Text style={styles.actionRowSub}>View how NeuroNinja handles local &amp; cloud data</Text>
            </View>
            <Ionicons name="open-outline" size={18} color="#64748B" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionRow, { borderBottomWidth: 0 }]}
            onPress={() => router.push('/settings/cloud-sync' as any)}
          >
            <MaterialCommunityIcons name="account-remove-outline" size={22} color={NinjaPalette.danger} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Account &amp; Data Deletion</Text>
              <Text style={styles.actionRowSub}>Manage or permanently delete synced cloud data</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => {
              DeviceEventEmitter.emit('nn_check_app_update');
            }}
          >
            <MaterialCommunityIcons name="cloud-download-outline" size={22} color={theme.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionRowTitle}>Check for App Updates</Text>
              <Text style={styles.actionRowSub}>Verify if a newer Play Store test build is ready</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {/* About NeuroNinja */}
        <View style={styles.aboutBox}>
          <Text style={styles.aboutTitle}>NeuroNinja v1.0.2</Text>
          <Text style={styles.aboutText}>
            Cross-platform digital discipline engine powered by Expo SDK 58 & Screen Time / UsageStats APIs.
          </Text>
        </View>
      </ScrollView>

      {/* Google Play Prominent Disclosure Modal */}
      <ProminentDisclosureModal
        visible={showDisclosureModal}
        onAgree={() => {
          setShowDisclosureModal(false);
          blockerEngine.openAccessibilitySettings();
        }}
        onDecline={() => setShowDisclosureModal(false)}
      />

      {/* OEM Device Background Protection Guide Modal */}
      <OemBackgroundGuideModal
        visible={showOemGuideModal}
        onClose={() => setShowOemGuideModal(false)}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  scroll: {
    padding: 20,
    paddingBottom: 110,
  },
  header: {
    marginBottom: 24,
  },
  badge: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: theme.textPrimary,
  },
  card: {
    ...getCozyCardStyle(theme, { radius: 28, padding: 20 }),
    marginBottom: 20,
  },
  cardHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1.5,
    marginBottom: 14,
  },
  subHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.textSecondary,
    letterSpacing: 1.2,
    marginBottom: 10,
    marginTop: 4,
  },
  lockTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  lockTypeCard: {
    width: '48.5%',
    ...getCozyCardStyle(theme, { radius: 20, padding: 12, subCard: true }),
    alignItems: 'flex-start',
    position: 'relative',
  },
  lockTypeCardActive: {
    borderColor: theme.primary,
    backgroundColor: theme.primarySoft,
  },
  lockTypeLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
    marginTop: 8,
  },
  lockTypeLabelActive: {
    color: theme.primary,
  },
  lockTypeDesc: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 2,
  },
  lockTypeCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  configSubCard: {
    ...getCozyCardStyle(theme, { radius: 20, padding: 14, subCard: true }),
    marginBottom: 14,
  },
  configSubCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  configSubCardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: theme.textPrimary,
  },
  configSubCardSub: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 2,
  },
  configActionBtn: {
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  configActionBtnText: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  subCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  subRowTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.textPrimary,
  },
  subRowSub: {
    fontSize: 11,
    color: theme.textSecondary,
    marginTop: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: theme.textPrimary,
  },
  rowSub: {
    fontSize: 12,
    color: theme.textSecondary,
    marginTop: 2,
  },
  actionBtn: {
    backgroundColor: theme.primarySoft,
    borderWidth: 1,
    borderColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionBtnText: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: 'bold',
  },
  recheckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
    paddingVertical: 6,
  },
  recheckBtnText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  delayConfigBox: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  delayTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: theme.textPrimary,
  },
  delaySub: {
    fontSize: 12,
    color: theme.textSecondary,
    marginBottom: 10,
    lineHeight: 16,
  },
  delayTabs: {
    flexDirection: 'row',
    backgroundColor: theme.surfaceElevated,
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 4,
  },
  delayTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
  },
  delayTabActive: {
    backgroundColor: theme.cardBorder,
  },
  delayTabText: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.textMuted,
  },
  delayTabTextActive: {
    color: theme.primary,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  actionRowTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: theme.textPrimary,
  },
  actionRowSub: {
    fontSize: 12,
    color: theme.textMuted,
    marginTop: 2,
  },
  aboutBox: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  aboutTitle: {
    color: theme.textMuted,
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  aboutText: {
    color: theme.textMuted,
    fontSize: 11,
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 16,
  },
  oemGuideBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  oemGuideBtnText: {
    color: theme.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
});
