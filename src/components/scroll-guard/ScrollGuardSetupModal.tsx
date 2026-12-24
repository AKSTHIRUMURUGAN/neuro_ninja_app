import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { COZY_DETAIL_ICONS } from '../../constants/cozy-icons';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

interface ScrollGuardSetupModalProps {
  visible: boolean;
  onClose: () => void;
}

export function ScrollGuardSetupModal({
  visible,
  onClose,
}: ScrollGuardSetupModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);

  const [overlayOk, setOverlayOk] = useState(false);
  const [accessibilityOk, setAccessibilityOk] = useState(false);
  const [batteryOk, setBatteryOk] = useState(false);
  const [todayCount, setTodayCount] = useState(0);

  const refreshChecks = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    try {
      const [perms, hasAcc, hasBattery] = await Promise.all([
        blockerEngine.checkPermissions(),
        blockerEngine.checkAccessibilityPermission(),
        blockerEngine.checkBatteryOptimizationPermission(),
      ]);
      setOverlayOk(Boolean((perms.details as { overlay?: boolean } | undefined)?.overlay));
      setAccessibilityOk(Boolean(hasAcc));
      setBatteryOk(Boolean(hasBattery));
      setTodayCount(blockerEngine.getTodayReelsCount());
    } catch {
      // safe fallback
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => {
      void refreshChecks();
    }, 0);
    return () => clearTimeout(t);
  }, [visible, refreshChecks]);

  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshChecks();
    });
    return () => sub.remove();
  }, [visible, refreshChecks]);

  if (!visible) return null;

  const steps = [
    {
      id: 'overlay',
      title: '1. Allow Floating Pill',
      sub: 'Display NeuroNinja Dojo pill gently over Reels & Shorts.',
      done: overlayOk,
      actionLabel: overlayOk ? 'Allowed' : 'Allow Overlay',
      onPress: () => {
        void Haptics.selectionAsync();
        blockerEngine.openOverlaySettings();
      },
    },
    {
      id: 'accessibility',
      title: '2. Turn On Reels Guardian',
      sub: 'In Accessibility, enable "NeuroNinja Reels Guardian". (If greyed out on Android 13+: App Info → ⋮ → Allow restricted settings.)',
      done: accessibilityOk,
      actionLabel: accessibilityOk ? 'Active' : 'Open Accessibility',
      onPress: () => {
        void Haptics.selectionAsync();
        void blockerEngine.openAccessibilitySettings?.();
      },
    },
    {
      id: 'battery',
      title: '3. Battery Unrestricted',
      sub: 'Prevents MIUI / One UI / ColorOS from killing the counter overnight.',
      done: batteryOk,
      actionLabel: batteryOk ? 'Protected' : 'Fix Battery',
      onPress: () => {
        void Haptics.selectionAsync();
        void Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() =>
          Linking.openSettings().catch(() => {})
        );
      },
    },
  ];

  const handleOpenInstagram = () => {
    void Haptics.selectionAsync();
    void Linking.openURL('instagram://reels').catch(() =>
      Linking.openURL('https://www.instagram.com/reels/').catch(() => {})
    );
  };

  const handleOpenYouTube = () => {
    void Haptics.selectionAsync();
    void Linking.openURL('vnd.youtube://shorts').catch(() =>
      Linking.openURL('https://m.youtube.com/shorts').catch(() => {})
    );
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Image source={COZY_DETAIL_ICONS.scroll_guard} style={styles.icon} contentFit="contain" />
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>4-STEP QUICK SETUP</Text>
              <Text style={styles.title}>Activate Scroll Guard</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {steps.map((s) => (
              <View
                key={s.id}
                style={[
                  styles.stepCard,
                  s.done && { borderColor: hexToRgba('#10B981', 0.5) },
                ]}
              >
                <Ionicons
                  name={s.done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={s.done ? '#10B981' : theme.textMuted}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.stepTitle}>{s.title}</Text>
                  <Text style={styles.stepSub}>{s.sub}</Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.stepBtn,
                    s.done && { backgroundColor: hexToRgba('#10B981', 0.16) },
                  ]}
                  onPress={s.onPress}
                >
                  <Text style={[styles.stepBtnText, s.done && { color: '#10B981' }]}>
                    {s.actionLabel}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}

            {/* Step 4: Live Test */}
            <View style={styles.testCard}>
              <Text style={styles.testKicker}>4. LIVE TEST ({todayCount} COUNTED TODAY)</Text>
              <Text style={styles.stepSub}>
                Open Instagram Reels or YouTube Shorts and swipe 1–2 videos to see the Dojo pill count live!
              </Text>
              <View style={styles.testRow}>
                <TouchableOpacity style={styles.testBtn} onPress={handleOpenInstagram}>
                  <Ionicons name="logo-instagram" size={16} color="#E58FA8" />
                  <Text style={styles.testText}>Open IG Reels</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.testBtn} onPress={handleOpenYouTube}>
                  <Ionicons name="logo-youtube" size={16} color="#E57373" />
                  <Text style={styles.testText}>Open YT Shorts</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: {
      backgroundColor: theme.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderTopWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 28,
      maxHeight: '86%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.cardBorder,
      marginBottom: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
    icon: { width: 42, height: 42 },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: '#10B981' },
    title: { fontSize: 19, fontWeight: '800', color: theme.textPrimary },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { gap: 10, paddingBottom: 10 },
    stepCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 13,
      borderRadius: 18,
      backgroundColor: theme.surface,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    stepTitle: { fontSize: 13.5, fontWeight: '800', color: theme.textPrimary },
    stepSub: { fontSize: 11.5, color: theme.textSecondary, lineHeight: 16 },
    stepBtn: {
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    stepBtnText: { fontSize: 11, fontWeight: '800', color: '#06120E' },
    testCard: {
      padding: 14,
      borderRadius: 18,
      backgroundColor: theme.surface,
      borderWidth: 1.2,
      borderColor: hexToRgba('#10B981', 0.3),
      gap: 8,
    },
    testKicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7, color: '#10B981' },
    testRow: { flexDirection: 'row', gap: 8 },
    testBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 14,
      backgroundColor: theme.bg,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    testText: { fontSize: 12.5, fontWeight: '700', color: theme.textPrimary },
  });
