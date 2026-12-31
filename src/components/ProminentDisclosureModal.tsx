import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { hexToRgba, type NinjaThemeTokens } from '../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../context/theme-context';

interface ProminentDisclosureModalProps {
  visible: boolean;
  onAgree: () => void;
  onDecline: () => void;
}

/**
 * Mandatory Google Play Accessibility Policy Prominent Disclosure Modal.
 * Must be presented to the user BEFORE requesting Android Accessibility Service.
 * Complies with Google Play Developer Policy Section 4.3 (Accessibility API).
 */
export const ProminentDisclosureModal: React.FC<ProminentDisclosureModalProps> = ({
  visible,
  onAgree,
  onDecline,
}) => {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDecline}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header Icon */}
          <View style={styles.iconBadge}>
            <MaterialCommunityIcons
              name="shield-check"
              size={36}
              color={theme.primary}
            />
          </View>

          <Text style={styles.title}>Prominent Disclosure</Text>
          <Text style={styles.subtitle}>Accessibility Service Permission</Text>

          <ScrollView
            style={styles.scrollArea}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sectionHeading}>Why NeuroNinja needs this access</Text>
            <Text style={styles.bodyText}>
              NeuroNinja uses the Android <Text style={styles.bold}>AccessibilityService API</Text> exclusively to power the <Text style={styles.bold}>Reels Guardian &amp; Doomscroll Counter</Text>.
            </Text>

            <View style={styles.bulletItem}>
              <MaterialCommunityIcons
                name="movie-play-outline"
                size={20}
                color={theme.primary}
                style={styles.bulletIcon}
              />
              <Text style={styles.bulletText}>
                <Text style={styles.bold}>Short-Video Detection:</Text> Reads screen element identifiers within short-form video players (such as Instagram Reels and YouTube Shorts) to track the number of reels you scroll through.
              </Text>
            </View>

            <View style={styles.bulletItem}>
              <MaterialCommunityIcons
                name="timer-sand"
                size={20}
                color={theme.primary}
                style={styles.bulletIcon}
              />
              <Text style={styles.bulletText}>
                <Text style={styles.bold}>Dwell Time Filtering:</Text> Measures dwell duration (1.0s threshold) to differentiate intentional video watching from rapid flicks, and can activate the Low-Dopamine Grayscale Shield when your scroll limit is reached.
              </Text>
            </View>

            <View style={styles.bulletItem}>
              <MaterialCommunityIcons
                name="hand-back-right-outline"
                size={20}
                color={theme.primary}
                style={styles.bulletIcon}
              />
              <Text style={styles.bulletText}>
                <Text style={styles.bold}>Surgical Break Enforcement:</Text> Intercepts addictive endless feeds when your daily reel budget is exceeded, while leaving chats and regular videos accessible.
              </Text>
            </View>

            <View style={styles.privacyCard}>
              <View style={styles.privacyHeader}>
                <MaterialCommunityIcons name="lock-outline" size={18} color={theme.primary} />
                <Text style={styles.privacyTitle}>Your Privacy Guarantee</Text>
              </View>
              <Text style={styles.privacyText}>
                • Accessibility screen events are processed <Text style={styles.bold}>100% locally on your device in real-time</Text>.{'\n'}
                • NeuroNinja <Text style={styles.bold}>never collects, stores, or transmits</Text> your screen text, personal messages, passwords, or keystrokes to any server.
              </Text>
            </View>
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.agreeButton}
              onPress={onAgree}
              activeOpacity={0.8}
            >
              <Text style={styles.agreeButtonText}>I Agree &amp; Continue</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.declineButton}
              onPress={onDecline}
              activeOpacity={0.7}
            >
              <Text style={styles.declineButtonText}>Not Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    width: '100%',
    maxHeight: '85%',
    backgroundColor: theme.surfaceElevated ?? theme.card,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
  iconBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.primarySoft,
    borderWidth: 1.5,
    borderColor: theme.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.textPrimary,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 13,
    color: theme.primary,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 16,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  scrollArea: {
    width: '100%',
    marginVertical: 8,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
    marginBottom: 8,
  },
  bodyText: {
    fontSize: 13,
    color: theme.textSecondary,
    lineHeight: 19,
    marginBottom: 16,
  },
  bulletItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  bulletIcon: {
    marginRight: 10,
    marginTop: 2,
  },
  bulletText: {
    flex: 1,
    fontSize: 12.5,
    color: theme.textSecondary,
    lineHeight: 18,
  },
  bold: {
    fontWeight: '700',
    color: theme.textPrimary,
  },
  privacyCard: {
    backgroundColor: theme.primarySoft,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: hexToRgba(theme.primary, 0.3),
    padding: 14,
    marginTop: 12,
    marginBottom: 8,
  },
  privacyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  privacyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.primary,
  },
  privacyText: {
    fontSize: 12,
    color: theme.textSecondary,
    lineHeight: 17,
  },
  actions: {
    width: '100%',
    marginTop: 18,
    gap: 10,
  },
  agreeButton: {
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  agreeButtonText: {
    color: theme.primaryText,
    fontWeight: '800',
    fontSize: 15,
  },
  declineButton: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  declineButtonText: {
    color: theme.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});
