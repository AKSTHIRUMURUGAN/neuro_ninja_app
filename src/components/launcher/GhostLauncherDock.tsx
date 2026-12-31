import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  openDeviceCamera,
  openDeviceContacts,
  openDeviceMessages,
  openDevicePhone,
  openDevicePhotos,
} from '../../services/launcher/launcher-service';

const NEURONINJA_LOGO = require('../../../assets/images/logo.png');

export interface GhostLauncherDockProps {
  onOpenDojo: () => void;
  onOpenBlocker: () => void;
  onOpenLifeLog?: () => void;
  onFocusContacts?: () => void;
}

export function GhostLauncherDock({
  onOpenDojo,
  onOpenBlocker,
  onOpenLifeLog,
  onFocusContacts,
}: GhostLauncherDockProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { width } = useWindowDimensions();
  const showLabels = width >= 350;

  return (
    <View style={styles.container}>
      {/* Far Left: Camera (hold -> Video) */}
      <TouchableOpacity
        activeOpacity={0.78}
        delayLongPress={350}
        onPress={() => {
          void Haptics.selectionAsync();
          void openDeviceCamera(false);
        }}
        onLongPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          void openDeviceCamera(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Camera"
        accessibilityHint="Tap for camera, hold for video"
        style={styles.sideBtn}
      >
        <Ionicons name="camera-outline" size={20} color={theme.textPrimary} />
        {showLabels ? <Text style={styles.sideLabel}>Camera</Text> : null}
      </TouchableOpacity>

      {/* Inner Left: Photos / Gallery (hold -> Life Log) */}
      <TouchableOpacity
        activeOpacity={0.78}
        delayLongPress={350}
        onPress={() => {
          void Haptics.selectionAsync();
          void openDevicePhotos();
        }}
        onLongPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          if (onOpenLifeLog) onOpenLifeLog();
          else void openDevicePhotos();
        }}
        accessibilityRole="button"
        accessibilityLabel="Photos"
        accessibilityHint="Tap for gallery, hold for Life Log"
        style={styles.sideBtn}
      >
        <Ionicons name="images-outline" size={20} color={theme.textPrimary} />
        {showLabels ? <Text style={styles.sideLabel}>Photos</Text> : null}
      </TouchableOpacity>

      {/* Center Hero: Dojo (hold -> App Blocker) */}
      <TouchableOpacity
        activeOpacity={0.86}
        delayLongPress={350}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onOpenDojo();
        }}
        onLongPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onOpenBlocker();
        }}
        accessibilityRole="button"
        accessibilityLabel="Dojo"
        accessibilityHint="Tap to open NeuroNinja, hold for App Blocker"
        style={styles.dojoBtn}
      >
        <Image
          source={NEURONINJA_LOGO}
          style={styles.dojoLogo}
          resizeMode="contain"
        />
        <Text style={styles.dojoLabel}>Dojo</Text>
      </TouchableOpacity>

      {/* Inner Right: Phone Dialer (hold -> Messages) */}
      <TouchableOpacity
        activeOpacity={0.78}
        delayLongPress={350}
        onPress={() => {
          void Haptics.selectionAsync();
          void openDevicePhone();
        }}
        onLongPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          void openDeviceMessages();
        }}
        accessibilityRole="button"
        accessibilityLabel="Phone"
        accessibilityHint="Tap for dialer, hold for messages"
        style={styles.sideBtn}
      >
        <Ionicons name="call-outline" size={20} color={theme.textPrimary} />
        {showLabels ? <Text style={styles.sideLabel}>Phone</Text> : null}
      </TouchableOpacity>

      {/* Far Right: Contacts (tap -> inline search or Contacts app, hold -> Contacts app) */}
      <TouchableOpacity
        activeOpacity={0.78}
        delayLongPress={350}
        onPress={() => {
          void Haptics.selectionAsync();
          if (onFocusContacts) onFocusContacts();
          else void openDeviceContacts();
        }}
        onLongPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          void openDeviceContacts();
        }}
        accessibilityRole="button"
        accessibilityLabel="Contacts"
        accessibilityHint="Tap to search contacts, hold to open Contacts app"
        style={styles.sideBtn}
      >
        <Ionicons name="people-outline" size={20} color={theme.textPrimary} />
        {showLabels ? <Text style={styles.sideLabel}>Contacts</Text> : null}
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      left: 14,
      right: 14,
      bottom: 12,
      height: 62,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.glassSurface ?? theme.card,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
      shadowColor: '#000',
      shadowOpacity: theme.isDark ? 0.35 : 0.12,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 10,
    },
    sideBtn: {
      flex: 1,
      minHeight: 46,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      borderRadius: 18,
    },
    sideLabel: {
      fontSize: 9.5,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    dojoBtn: {
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 1,
      minWidth: 56,
      paddingHorizontal: 10,
      height: 50,
      borderRadius: 18,
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      marginHorizontal: 4,
    },
    dojoLogo: {
      width: 30,
      height: 30,
    },
    dojoLabel: {
      fontSize: 9.5,
      fontWeight: '800',
      color: theme.primary,
    },
  });
