import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import {
  voiceService,
  type SttLanguageMode,
} from '../../services/voice/voice-service';

const STT_LANG_OPTIONS: { id: SttLanguageMode; label: string; sub: string }[] = [
  { id: 'auto', label: 'Auto Detect', sub: 'Hear Tamil, Hindi, English & more' },
  { id: 'en', label: 'English', sub: 'EN' },
  { id: 'ta', label: 'தமிழ்', sub: 'Tamil' },
  { id: 'hi', label: 'हिन्दी', sub: 'Hindi' },
  { id: 'te', label: 'తెలుగు', sub: 'Telugu' },
  { id: 'ml', label: 'മലയാളം', sub: 'Malayalam' },
  { id: 'kn', label: 'ಕನ್ನಡ', sub: 'Kannada' },
];

export interface AiMicButtonProps {
  onTranscript: (text: string) => void;
  size?: number;
  disabled?: boolean;
}

export function AiMicButton({
  onTranscript,
  size = 40,
  disabled = false,
}: AiMicButtonProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast } = useNinjaAlert();

  const [listening, setListening] = useState(false);
  const [showLangModal, setShowLangModal] = useState(false);
  const [sttLangMode, setSttLangMode] = useState<SttLanguageMode>('auto');
  const [pulseAnim] = useState(() => new Animated.Value(1));
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    void voiceService.getSttLanguageMode().then((mode) => {
      if (mountedRef.current) setSttLangMode(mode);
    });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Gentle breathing pulse while mic is live (ON)
  useEffect(() => {
    if (!listening) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.14,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulseAnim]);

  const handlePress = async () => {
    if (disabled) return;
    if (listening) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      try {
        await voiceService.stopListening();
      } catch {}
      if (mountedRef.current) setListening(false);
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setListening(true);

    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      void voiceService.stopListening().catch(() => {});
      if (mountedRef.current) {
        setListening(false);
        showToast({
          title: 'Mic timed out',
          message: 'No speech detected. Tap the mic to try again.',
          type: 'info',
        });
      }
    }, 18_000);

    try {
      const langHint = sttLangMode === 'auto' ? undefined : sttLangMode;
      const res = await voiceService.startListening({ lang: langHint });
      if (timedOut) return;
      const text = res.text.trim();
      if (text) {
        onTranscript(text);
      } else {
        showToast({
          title: 'Didn’t catch that',
          message: 'Hold the mic to pick a language or try speaking again.',
          type: 'info',
        });
      }
    } catch (err) {
      if (timedOut) return;
      const msg = err instanceof Error ? err.message : 'Microphone unavailable.';
      showToast({
        title: 'Voice Input',
        message: msg,
        type: 'warning',
      });
    } finally {
      clearTimeout(timeoutId);
      if (mountedRef.current) setListening(false);
    }
  };

  return (
    <>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {listening ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.pulseRing,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                transform: [{ scale: pulseAnim }],
              },
            ]}
          />
        ) : null}

        <TouchableOpacity
          activeOpacity={0.85}
          disabled={disabled}
          delayLongPress={350}
          onPress={() => {
            void handlePress();
          }}
          onLongPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setShowLangModal(true);
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: listening }}
          accessibilityLabel={
            listening ? 'Microphone is on. Tap to stop.' : 'Voice input (hold for language)'
          }
          style={[
            styles.btn,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
            },
            listening && styles.btnListening,
            disabled && { opacity: 0.45 },
          ]}
        >
          <Ionicons
            name={listening ? 'mic' : 'mic-outline'}
            size={Math.round(size * 0.5)}
            color={listening ? '#FFFFFF' : theme.primary}
          />
        </TouchableOpacity>
      </View>

      <Modal
        visible={showLangModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLangModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Voice Language</Text>
              <TouchableOpacity onPress={() => setShowLangModal(false)}>
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
            <View style={styles.langList}>
              {STT_LANG_OPTIONS.map((opt) => {
                const selected = sttLangMode === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    activeOpacity={0.8}
                    style={[styles.langRow, selected && styles.langRowActive]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSttLangMode(opt.id);
                      void voiceService.setSttLanguageMode(opt.id);
                      setShowLangModal(false);
                    }}
                  >
                    <View>
                      <Text style={[styles.langLabel, selected && { color: theme.primary }]}>
                        {opt.label}
                      </Text>
                      <Text style={styles.langSub}>{opt.sub}</Text>
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark-circle" size={20} color={theme.primary} />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    pulseRing: {
      position: 'absolute',
      backgroundColor: 'rgba(239, 68, 68, 0.28)',
    },
    btn: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.primarySoft,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    btnListening: {
      backgroundColor: '#EF4444',
      borderColor: '#EF4444',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.58)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalCard: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: theme.surfaceElevated ?? theme.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      padding: 18,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    modalTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    langList: {
      gap: 6,
    },
    langRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.bgAlt,
    },
    langRowActive: {
      backgroundColor: theme.primarySoft,
      borderColor: theme.primary,
    },
    langLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    langSub: {
      fontSize: 11.5,
      color: theme.textSecondary,
      marginTop: 1,
    },
  });
