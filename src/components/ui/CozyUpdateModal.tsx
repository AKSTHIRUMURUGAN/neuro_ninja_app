import React, { useCallback, useEffect, useState } from 'react';
import { AppState, DeviceEventEmitter, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource } from '../../constants/mascots';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  checkForAppUpdate,
  openPlayStoreListing,
  snoozeOptionalUpdate,
  type UpdateCheckResult,
} from '../../services/app/app-update-service';

export function CozyUpdateModal() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [updateState, setUpdateState] = useState<UpdateCheckResult | null>(null);
  const [visible, setVisible] = useState(false);

  const runCheck = useCallback(async (force = false) => {
    const res = await checkForAppUpdate({ force });
    if (res.mode !== 'none' && res.remote) {
      setUpdateState(res);
      setVisible(true);
    }
  }, []);

  useEffect(() => {
    void runCheck(false);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void runCheck(false);
      }
    });
    const manualSub = DeviceEventEmitter.addListener('nn_check_app_update', () => {
      void runCheck(true);
    });
    return () => {
      sub.remove();
      manualSub.remove();
    };
  }, [runCheck]);

  if (!visible || !updateState || !updateState.remote || updateState.mode === 'none') {
    return null;
  }

  const isMandatory = updateState.mode === 'mandatory';
  const { remote, installedVersion, installedBuild } = updateState;
  const mascotPose = isMandatory ? 'kaval' : 'cheering';

  const handleUpdateNow = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    void openPlayStoreListing(remote.storeUrl, remote.marketUrl);
  };

  const handleMaybeLater = () => {
    if (isMandatory) return;
    void Haptics.selectionAsync();
    void snoozeOptionalUpdate(remote.latestBuild);
    setVisible(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => {
        if (!isMandatory) handleMaybeLater();
      }}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Top Kage Mascot Halo */}
          <View style={styles.mascotCircle}>
            <Image
              source={resolveMascotSource(mascotPose, 88)}
              style={styles.mascotImg}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          </View>

          <View style={styles.badgePill}>
            <Ionicons
              name={isMandatory ? 'shield-checkmark' : 'sparkles'}
              size={13}
              color={theme.primary}
            />
            <Text style={styles.badgeText}>
              {isMandatory ? 'REQUIRED UPGRADE' : 'UPDATE AVAILABLE'}
            </Text>
          </View>

          <Text style={styles.title}>
            {isMandatory ? 'Time to Upgrade Your Dojo' : 'A Fresh Build Awaits!'}
          </Text>

          <Text style={styles.versionLine}>
            v{installedVersion} (Build {installedBuild}) → v{remote.version} (Build {remote.latestBuild})
          </Text>

          <View style={styles.notesBox}>
            <Text style={styles.notesLabel}>WHAT&apos;S NEW</Text>
            <Text style={styles.notesText}>{remote.notes}</Text>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.85}
            onPress={handleUpdateNow}
          >
            <Ionicons name="logo-google-playstore" size={18} color={theme.primaryText} />
            <Text style={styles.primaryBtnText}>Update Now</Text>
          </TouchableOpacity>

          {!isMandatory && (
            <TouchableOpacity
              style={styles.laterBtn}
              activeOpacity={0.75}
              onPress={handleMaybeLater}
            >
              <Text style={styles.laterBtnText}>Maybe Later</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.65)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 22,
    },
    card: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: theme.card,
      borderRadius: 28,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      paddingHorizontal: 22,
      paddingTop: 24,
      paddingBottom: 20,
      alignItems: 'center',
      gap: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.35,
      shadowRadius: 24,
      elevation: 24,
    },
    mascotCircle: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: `${theme.primary}1A`,
      borderWidth: 1,
      borderColor: `${theme.primary}44`,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    mascotImg: {
      width: 82,
      height: 82,
    },
    badgePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: `${theme.primary}1C`,
    },
    badgeText: {
      fontSize: 10.5,
      fontWeight: '900',
      letterSpacing: 0.8,
      color: theme.primary,
    },
    title: {
      fontSize: 20,
      fontWeight: '900',
      color: theme.textPrimary,
      textAlign: 'center',
    },
    versionLine: {
      fontSize: 12.5,
      fontWeight: '700',
      color: theme.textSecondary,
      textAlign: 'center',
    },
    notesBox: {
      width: '100%',
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 12,
      gap: 4,
      marginVertical: 4,
    },
    notesLabel: {
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 0.8,
      color: theme.primary,
    },
    notesText: {
      fontSize: 13.5,
      lineHeight: 19,
      color: theme.textPrimary,
    },
    primaryBtn: {
      width: '100%',
      height: 48,
      borderRadius: 999,
      backgroundColor: theme.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginTop: 4,
    },
    primaryBtnText: {
      fontSize: 15,
      fontWeight: '900',
      color: theme.primaryText,
    },
    laterBtn: {
      paddingVertical: 10,
      paddingHorizontal: 16,
    },
    laterBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: theme.textMuted,
    },
  });
