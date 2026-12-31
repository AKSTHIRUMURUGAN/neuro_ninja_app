import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage } from '../voice/NinjaMascotStage';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import { voiceService } from '../../services/voice/voice-service';

export type FriendlyPermStep = 'intro' | 'usage' | 'battery' | 'overlay' | 'optional' | 'celebration';

interface Props {
  usageStatsGranted: boolean;
  batteryOptimizationGranted: boolean;
  overlayGranted: boolean;
  notificationListenerGranted: boolean;
  accessibilityGranted: boolean;
  iosGranted: boolean;
  onRequestIOS: () => Promise<void>;
  onOpenAccessibilityDisclosure: () => void;
  onFinish: () => Promise<void>;
}

const CELEBRATION_REVIEWS = [
  {
    name: 'Gargi Prasad',
    text: '"Before NeuroNinja, my screen time was 14 hrs. After NeuroNinja, it\'s just 2 hrs. Best app for focusing on studies."',
  },
  {
    name: 'Mahak Jamliya',
    text: '"It\'s only been three days since I downloaded it, and normally I can\'t study for more than an hour—yesterday I stayed focused for 5 hours!"',
  },
  {
    name: 'Arjun Patel',
    text: '"If you are serious about preparing for any competitive exam or deep coding, download this app—it is easy to use and effective."',
  },
];

export function FriendlyPermissionsFlow({
  usageStatsGranted,
  batteryOptimizationGranted,
  overlayGranted,
  notificationListenerGranted,
  accessibilityGranted,
  iosGranted,
  onRequestIOS,
  onOpenAccessibilityDisclosure,
  onFinish,
}: Props) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { userName } = usePersonalityLanguage();
  const isIOS = Platform.OS === 'ios';
  const [step, setStep] = useState<FriendlyPermStep>('intro');
  const [whyOpen, setWhyOpen] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const nameGreeting = userName && userName !== 'Ninja' ? `, ${userName}` : '';

  const speakLine = useCallback(
    (raw: string) => {
      if (speakTimerRef.current) {
        clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }
      void voiceService.stopSpeaking();
      const text = raw.trim();
      if (!ttsEnabled || !text) return;
      speakTimerRef.current = setTimeout(() => {
        void voiceService.speak(text).catch(() => null);
      }, 180);
    },
    [ttsEnabled]
  );

  useEffect(() => {
    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      void voiceService.stopSpeaking();
    };
  }, []);

  useEffect(() => {
    const line = (() => {
      if (step === 'intro') {
        return `Almost done${nameGreeting}! We need a few permissions to help you block distractions.`;
      }
      if (step === 'usage') {
        return isIOS
          ? 'To shield distracting apps, allow Screen Time permission.'
          : 'To find your distracting apps, please allow usage access.';
      }
      if (step === 'battery') {
        return 'To keep the focus timer running reliably, allow background permission.';
      }
      if (step === 'overlay') {
        return 'Blocking distracting apps needs display over other apps permission.';
      }
      if (step === 'optional') {
        return 'Optional powers: enable Smart Notification Guard or Reels and Shorts Blocker.';
      }
      return `Awesome job${nameGreeting}! Everything is ready.`;
    })();
    speakLine(line);
  }, [step, isIOS, nameGreeting, speakLine]);

  // Auto-advance smoothly when a permission is granted after returning from Android Settings
  useEffect(() => {
    if (isIOS) return;
    if (step === 'usage' && usageStatsGranted) {
      const t = setTimeout(() => setStep('battery'), 550);
      return () => clearTimeout(t);
    }
    if (step === 'battery' && batteryOptimizationGranted) {
      const t = setTimeout(() => setStep('overlay'), 550);
      return () => clearTimeout(t);
    }
    if (step === 'overlay' && overlayGranted) {
      const t = setTimeout(() => setStep('optional'), 550);
      return () => clearTimeout(t);
    }
  }, [step, usageStatsGranted, batteryOptimizationGranted, overlayGranted, isIOS]);

  const progressPct =
    step === 'usage'
      ? 0.25
      : step === 'battery'
        ? 0.5
        : step === 'overlay'
          ? 0.75
          : step === 'optional'
            ? 0.92
            : 1;

  const handleNext = () => {
    void Haptics.selectionAsync();
    if (isIOS) {
      if (step === 'intro') setStep('usage');
      else if (step === 'usage') setStep('celebration');
      else void onFinish();
      return;
    }
    if (step === 'intro') setStep('usage');
    else if (step === 'usage') setStep('battery');
    else if (step === 'battery') setStep('overlay');
    else if (step === 'overlay') setStep('optional');
    else if (step === 'optional') setStep('celebration');
    else void onFinish();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {step !== 'intro' && step !== 'celebration' && (
        <View style={[styles.progressTrackWrap, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
          <View style={[styles.progressTrack, { flex: 1 }]}>
            <View style={[styles.progressFill, { width: `${progressPct * 100}%` }]} />
          </View>
          <TouchableOpacity
            onPress={() => {
              const next = !ttsEnabled;
              setTtsEnabled(next);
              if (!next) void voiceService.stopSpeaking();
            }}
            accessibilityLabel={ttsEnabled ? 'Mute voice' : 'Unmute voice'}
            style={{ padding: 4 }}
          >
            <Ionicons
              name={ttsEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
              size={20}
              color={ttsEnabled ? theme.primary : theme.textSecondary}
            />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.body}>
        {/* INTRO HOOK */}
        {step === 'intro' && (
          <View style={styles.centerBox}>
            <View style={styles.centerBubble}>
              <Text style={styles.centerBubbleText}>
                We need a few permissions to{'\n'}help you block distractions
              </Text>
              <View style={styles.bubbleTail} />
            </View>
            <NinjaMascotStage buddy="kaval" pose="kaval" mode="speaking" size={112} />
          </View>
        )}

        {/* iOS SCREEN TIME STEP */}
        {isIOS && step === 'usage' && (
          <View style={styles.permStage}>
            <View style={styles.coachRow}>
              <NinjaMascotStage mode="listening" size={62} />
              <View style={styles.coachBubble}>
                <Text style={styles.coachText}>
                  To <Text style={{ color: theme.primary }}>shield distracting apps</Text>, we use Apple Screen Time.
                </Text>
              </View>
            </View>
            <View style={styles.permCard}>
              <Text style={styles.permTitle}>Screen Time permission</Text>
              <TouchableOpacity
                style={[styles.allowBtn, iosGranted && styles.allowBtnDone]}
                onPress={() => void onRequestIOS()}
              >
                <Text style={[styles.allowBtnText, iosGranted && { color: theme.primaryText }]}>
                  {iosGranted ? 'Allowed ✓' : 'Allow'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.trustText}>100% On-Device Privacy · Apple Screen Time API</Text>
          </View>
        )}

        {/* ANDROID STEP 1: USAGE ACCESS */}
        {!isIOS && step === 'usage' && (
          <View style={styles.permStage}>
            <View style={styles.coachRow}>
              <NinjaMascotStage mode="listening" size={62} />
              <View style={styles.coachBubble}>
                <Text style={styles.coachText}>
                  To <Text style={{ color: theme.primary }}>find your distracting apps</Text>, we need usage access.
                </Text>
              </View>
            </View>

            <View style={styles.permCard}>
              <Text style={styles.permTitle}>Usage permission</Text>
              <TouchableOpacity
                style={[styles.allowBtn, usageStatsGranted && styles.allowBtnDone]}
                onPress={() => {
                  if (usageStatsGranted) return;
                  Alert.alert(
                    'Usage Access Disclosure',
                    'NeuroNinja uses Usage Access locally on-device to measure screen time and detect distracting apps. Your data never leaves your phone.',
                    [
                      { text: 'Not Now', style: 'cancel' },
                      { text: 'Continue to Settings', onPress: () => blockerEngine.openUsageStatsSettings() },
                    ]
                  );
                }}
              >
                <Text style={[styles.allowBtnText, usageStatsGranted && { color: theme.primaryText }]}>
                  {usageStatsGranted ? 'Allowed ✓' : 'Allow'}
                </Text>
              </TouchableOpacity>
            </View>

            {!usageStatsGranted && (
              <View style={styles.arrowHintRow}>
                <MaterialCommunityIcons name="arrow-up-left" size={28} color={theme.primary} />
              </View>
            )}

            <Text style={styles.trustText}>100% On-Device Privacy · Zero Ad Tracking</Text>
          </View>
        )}

        {/* ANDROID STEP 2: BACKGROUND / BATTERY */}
        {!isIOS && step === 'battery' && (
          <View style={styles.permStage}>
            <View style={styles.coachRow}>
              <NinjaMascotStage mode="thinking" size={62} />
              <View style={styles.coachBubble}>
                <Text style={styles.coachText}>
                  To keep the <Text style={{ color: theme.primary }}>focus timer running</Text>, we need background permission.
                </Text>
              </View>
            </View>

            <View style={styles.permCard}>
              <Text style={styles.permTitle}>Background permission</Text>
              <TouchableOpacity
                style={[styles.allowBtn, batteryOptimizationGranted && styles.allowBtnDone]}
                onPress={() => {
                  if (!batteryOptimizationGranted) blockerEngine.requestIgnoreBatteryOptimization();
                }}
              >
                <Text style={[styles.allowBtnText, batteryOptimizationGranted && { color: theme.primaryText }]}>
                  {batteryOptimizationGranted ? 'Allowed ✓' : 'Allow'}
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.trustText}>Trusted by focused students &amp; builders ❤️</Text>
          </View>
        )}

        {/* ANDROID STEP 3: DISPLAY OVER OTHER APPS */}
        {!isIOS && step === 'overlay' && (
          <View style={styles.permStage}>
            <View style={styles.coachRow}>
              <NinjaMascotStage mode="speaking" size={62} />
              <View style={styles.coachBubble}>
                <Text style={styles.coachText}>
                  <Text style={{ color: theme.primary }}>Blocking distracting apps</Text> requires display over other apps permission.
                </Text>
              </View>
            </View>

            <View style={styles.permCard}>
              <Text style={styles.permTitle}>Display over other apps</Text>
              <TouchableOpacity
                style={[styles.allowBtn, overlayGranted && styles.allowBtnDone]}
                onPress={() => {
                  if (!overlayGranted) blockerEngine.openOverlaySettings();
                }}
              >
                <Text style={[styles.allowBtnText, overlayGranted && { color: theme.primaryText }]}>
                  {overlayGranted ? 'Allowed ✓' : 'Allow'}
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.trustText}>Your privacy matters to us 💚</Text>
          </View>
        )}

        {/* ANDROID STEP 4: OPTIONAL EXTRA SHIELDS */}
        {!isIOS && step === 'optional' && (
          <View style={styles.permStage}>
            <View style={styles.coachRow}>
              <NinjaMascotStage mode="celebrate" size={62} />
              <View style={styles.coachBubble}>
                <Text style={styles.coachText}>
                  Optional: Enable <Text style={{ color: theme.primary }}>Reels Blocker &amp; Notification Shield</Text> anytime!
                </Text>
              </View>
            </View>

            <View style={{ gap: 10, width: '100%' }}>
              <View style={styles.permCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.permTitle}>Notification Guard</Text>
                  <Text style={styles.permSub}>Silences pings during deep work</Text>
                </View>
                <TouchableOpacity
                  style={[styles.allowBtn, notificationListenerGranted && styles.allowBtnDone]}
                  onPress={() => {
                    if (notificationListenerGranted) return;
                    Alert.alert(
                      'Notification Access Disclosure',
                      'NeuroNinja silences distracting notifications locally on-device. Nothing is uploaded.',
                      [
                        { text: 'Not Now', style: 'cancel' },
                        { text: 'Continue', onPress: () => blockerEngine.openNotificationListenerSettings() },
                      ]
                    );
                  }}
                >
                  <Text style={[styles.allowBtnText, notificationListenerGranted && { color: theme.primaryText }]}>
                    {notificationListenerGranted ? 'Active ✓' : 'Allow'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.permCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.permTitle}>Reels &amp; Shorts Guardian</Text>
                  <Text style={styles.permSub}>Auto-pauses on GPay/UPI apps</Text>
                </View>
                <TouchableOpacity
                  style={[styles.allowBtn, accessibilityGranted && styles.allowBtnDone]}
                  onPress={() => {
                    if (!accessibilityGranted) onOpenAccessibilityDisclosure();
                  }}
                >
                  <Text style={[styles.allowBtnText, accessibilityGranted && { color: theme.primaryText }]}>
                    {accessibilityGranted ? 'Active ✓' : 'Allow'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* CELEBRATION SCREEN */}
        {step === 'celebration' && (
          <ScrollView contentContainerStyle={styles.celebrationScroll} showsVerticalScrollIndicator={false}>
            <Text style={styles.joinedTop}>You&apos;ve joined</Text>
            <Text style={styles.joinedHero}>NeuroNinja</Text>
            <Text style={styles.joinedSub}>
              Students &amp; builders who focus{'\n'}without distractions
            </Text>

            <View style={{ gap: 12, width: '100%', marginTop: 12 }}>
              {CELEBRATION_REVIEWS.map((r) => (
                <View key={r.name} style={styles.celebCard}>
                  <View style={{ flexDirection: 'row', gap: 3 }}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Ionicons key={s} name="star" size={14} color="#F59E0B" />
                    ))}
                  </View>
                  <Text style={styles.celebQuote}>{r.text}</Text>
                  <Text style={styles.celebAuthor}>{r.name}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        )}
      </View>

      {/* Bottom Footer */}
      <View style={styles.footer}>
        {step === 'intro' || step === 'celebration' ? (
          <TouchableOpacity style={styles.primaryPill} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.primaryPillText}>
              {step === 'intro' ? 'Complete the last step' : 'Continue'}
            </Text>
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity style={styles.primaryPill} onPress={handleNext} activeOpacity={0.85}>
              <Text style={styles.primaryPillText}>
                {(step === 'usage' && usageStatsGranted) ||
                (step === 'battery' && batteryOptimizationGranted) ||
                (step === 'overlay' && overlayGranted) ||
                step === 'optional'
                  ? 'Continue'
                  : 'Skip for now'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.whyBtn} onPress={() => setWhyOpen(true)}>
              <Ionicons name="help-circle" size={18} color={theme.textMuted} />
              <Text style={styles.whyText}>Why these permissions?</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} style={{ marginLeft: 'auto' }} />
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Why Permissions Modal */}
      <Modal visible={whyOpen} transparent animationType="fade" onRequestClose={() => setWhyOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Why NeuroNinja Needs These Permissions</Text>
            <Text style={styles.modalItem}>
              • <Text style={{ color: theme.textPrimary, fontWeight: '800' }}>Usage Access:</Text> Sees which distracting app is open so your timer &amp; limits work accurately.
            </Text>
            <Text style={styles.modalItem}>
              • <Text style={{ color: theme.textPrimary, fontWeight: '800' }}>Background Permission:</Text> Stops Android from killing your Pomodoro or Strict Lock timer in the background.
            </Text>
            <Text style={styles.modalItem}>
              • <Text style={{ color: theme.textPrimary, fontWeight: '800' }}>Display Over Apps:</Text> Shows the Ninja shield screen when you open a blocked app.
            </Text>
            <Text style={styles.modalItem}>
              • <Text style={{ color: theme.primary, fontWeight: '800' }}>100% On-Device:</Text> No keystrokes, personal chats, or banking data are ever collected or uploaded.
            </Text>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setWhyOpen(false)}>
              <Text style={styles.modalCloseText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: 'transparent' },
  progressTrackWrap: { paddingHorizontal: 22, paddingTop: 14 },
  progressTrack: { height: 6, borderRadius: 999, backgroundColor: theme.cardBorder, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: theme.primary, borderRadius: 999 },
  body: { flex: 1, paddingHorizontal: 22, justifyContent: 'center' },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 },
  centerBubble: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    position: 'relative',
  },
  centerBubbleText: { color: theme.textPrimary, fontSize: 17, fontWeight: '700', textAlign: 'center', lineHeight: 24 },
  bubbleTail: {
    position: 'absolute',
    bottom: -8,
    width: 14,
    height: 14,
    backgroundColor: theme.surface,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: theme.cardBorder,
    transform: [{ rotate: '45deg' }],
  },
  permStage: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 22 },
  coachRow: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%' },
  coachBubble: {
    flex: 1,
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  coachText: { color: theme.textPrimary, fontSize: 15, fontWeight: '700', lineHeight: 22 },
  permCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  permTitle: { color: theme.textPrimary, fontSize: 15.5, fontWeight: '800' },
  permSub: { color: theme.textSecondary, fontSize: 11.5, marginTop: 2 },
  allowBtn: {
    backgroundColor: theme.textPrimary,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  allowBtnDone: {
    backgroundColor: theme.primary,
  },
  allowBtnText: { color: theme.bg, fontSize: 13.5, fontWeight: '900' },
  arrowHintRow: {
    width: '100%',
    alignItems: 'flex-end',
    paddingRight: 28,
    marginTop: -12,
  },
  trustText: { color: theme.textSecondary, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  celebrationScroll: { paddingVertical: 26, alignItems: 'center' },
  joinedTop: { color: theme.textPrimary, fontSize: 20, fontWeight: '800' },
  joinedHero: { color: theme.primary, fontSize: 38, fontWeight: '900', marginVertical: 2 },
  joinedSub: { color: theme.textPrimary, fontSize: 19, fontWeight: '800', textAlign: 'center', lineHeight: 26 },
  celebCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    alignItems: 'center',
    gap: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  celebQuote: { color: theme.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  celebAuthor: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  footer: { paddingHorizontal: 22, paddingBottom: 20, gap: 10 },
  primaryPill: {
    backgroundColor: theme.primary,
    borderRadius: 999,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryPillText: { color: theme.primaryText, fontSize: 16, fontWeight: '800' },
  whyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  whyText: { color: theme.textSecondary, fontSize: 13.5, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    padding: 22,
  },
  modalCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  modalTitle: { color: theme.textPrimary, fontSize: 17, fontWeight: '900' },
  modalItem: { color: theme.textSecondary, fontSize: 13, lineHeight: 19 },
  modalCloseBtn: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  modalCloseText: { color: theme.bg, fontSize: 14, fontWeight: '900' },
});
