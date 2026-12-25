import React, { type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import type { NinjaThemeTokens } from '../../constants/theme';

export interface CozySheetModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxHeightPct?: number;
  containerStyle?: StyleProp<ViewStyle>;
  showHandle?: boolean;
}

/**
 * Competitor-grade (Linear / Todoist / Duolingo) reusable bottom-sheet modal:
 * - Solid opaque `theme.card` surface (eliminates faint glass bleed-through)
 * - `KeyboardAvoidingView` + `ScrollView` (`keyboardShouldPersistTaps="handled"`)
 * - Automatic `useSafeAreaInsets().bottom` clearance for Android 3-button & gesture bars
 * - Optional pinned footer slot that stays accessible above the soft keyboard
 */
export function CozySheetModal({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxHeightPct = 88,
  containerStyle,
  showHandle = true,
}: CozySheetModalProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 16) + 12;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Tap outside sheet to dismiss */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            {
              maxHeight: `${maxHeightPct}%`,
              paddingBottom: bottomPad,
            },
            containerStyle,
          ]}
        >
          {showHandle && <View style={styles.handle} />}

          {(title || subtitle) && (
            <View style={styles.header}>
              <View style={styles.headerText}>
                {title ? <Text style={styles.title}>{title}</Text> : null}
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={8}
                accessibilityLabel="Close sheet"
              >
                <Ionicons name="close" size={20} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>
          )}

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {children}
          </ScrollView>

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.56)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: theme.card,
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: theme.cardBorder,
      paddingHorizontal: 20,
      paddingTop: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -8 },
      shadowOpacity: theme.isDark ? 0.4 : 0.16,
      shadowRadius: 20,
      elevation: 24,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      alignSelf: 'center',
      marginBottom: 12,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
      marginBottom: 14,
    },
    headerText: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontSize: 18,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    subtitle: {
      fontSize: 12.5,
      color: theme.textSecondary,
      lineHeight: 17,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollContent: {
      gap: 12,
      paddingBottom: 6,
    },
    footer: {
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.cardBorder,
      marginTop: 8,
    },
  });
