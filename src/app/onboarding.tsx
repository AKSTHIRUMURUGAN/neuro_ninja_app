import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Platform, AppState, Text, TouchableOpacity, View, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CozyScreenBackdrop } from '../components/ui/CozyScreenBackdrop';
import { GhostHomeActivationCard } from '../components/dojo/GhostHomeActivationCard';
import {
  checkLauncherStatus,
  promptSetDefaultLauncher,
} from '../services/launcher/launcher-service';
import { useNinjaTheme } from '../context/theme-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';

import { useNinja } from '../context/ninja-context';
import { blockerEngine } from '../services/blocker/blocker-engine';
import { ProminentDisclosureModal } from '../components/ProminentDisclosureModal';
import { telemetry } from '../services/telemetry/telemetry-service';
import { voiceService } from '../services/voice/voice-service';
import { usePersonalityLanguage } from '../context/language-context';
import {
  NinjaJourneyFlow,
  type OnboardingCalibrationResult,
} from '../components/onboarding/NinjaJourneyFlow';
import { FriendlyPermissionsFlow } from '../components/onboarding/FriendlyPermissionsFlow';

export default function OnboardingScreen() {
  const router = useRouter();
  const { theme } = useNinjaTheme();
  const { permissions, refreshPermissions, completeOnboarding } = useNinja();
  const { userName } = usePersonalityLanguage();
  const [showDisclosureModal, setShowDisclosureModal] = useState(false);
  const [phase, setPhase] = useState<'journey' | 'permissions' | 'ghost'>('journey');
  const [ghostPickerDismissed, setGhostPickerDismissed] = useState(false);
  const awaitingGhostPickerRef = useRef(false);

  const handleFinish = useCallback(async () => {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    await completeOnboarding();
    telemetry.trackEvent('onboarding_completed', { platform: Platform.OS });
    telemetry.setUserProperties({ onboarding_completed: true });
    router.replace('/(tabs)' as any);
  }, [completeOnboarding, router]);

  useEffect(() => {
    refreshPermissions();

    const sub = AppState.addEventListener('change', async (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        const updated = await refreshPermissions();
        if (updated.allGranted) {
          try {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch {}
        }
        if (phase === 'ghost' && awaitingGhostPickerRef.current) {
          awaitingGhostPickerRef.current = false;
          const launcher = await checkLauncherStatus();
          if (launcher.isDefault) {
            void handleFinish();
          } else {
            setGhostPickerDismissed(true);
          }
        }
      }
    });

    return () => sub.remove();
  }, [handleFinish, phase, refreshPermissions]);

  useEffect(() => {
    if (phase !== 'ghost') return;
    const nameGreeting = userName && userName !== 'Ninja' ? `, ${userName}` : '';
    const line = `One last step${nameGreeting}! Set NeuroNinja as your default home screen so Kaval keeps distractions out of sight.`;
    const t = setTimeout(() => {
      void voiceService.stopSpeaking();
      void voiceService.speak(line).catch(() => null);
    }, 200);
    return () => {
      clearTimeout(t);
      void voiceService.stopSpeaking();
    };
  }, [phase, userName]);

  const androidDetails = permissions?.details?.platform === 'android' ? permissions.details : null;
  const overlayGranted = androidDetails?.overlay ?? false;
  const usageStatsGranted = androidDetails?.usageStats ?? false;
  const accessibilityGranted = androidDetails?.accessibility ?? false;
  const notificationListenerGranted = androidDetails?.notificationListener ?? false;
  const batteryOptimizationGranted = androidDetails?.batteryOptimization ?? false;
  const iosGranted = permissions?.allGranted ?? false;

  const handleRequestIOS = async () => {
    await blockerEngine.requestPermissions();
    await refreshPermissions();
  };

  const handleAccessibilityClick = () => {
    if (accessibilityGranted) return;
    setShowDisclosureModal(true);
  };

  const handleDisclosureAgree = () => {
    setShowDisclosureModal(false);
    blockerEngine.openAccessibilitySettings();
  };

  const handleDisclosureDecline = () => {
    setShowDisclosureModal(false);
  };

  const handleJourneyComplete = (calibration: OnboardingCalibrationResult) => {
    void AsyncStorage.setItem(
      '@neuroninja_onboarding_calibration',
      JSON.stringify({ ...calibration, completedAt: new Date().toISOString() })
    ).catch(() => {});
    telemetry.trackEvent('onboarding_journey_completed', {
      purposes: calibration.purposes.join(','),
      screenTimeHours: calibration.screenTimeHours,
      deletedAppsCount: calibration.deletedAppsCount,
      dailyGoalHours: calibration.dailyGoalHours,
      examPrep: calibration.examPrep ?? false,
      studySource: calibration.studySource ?? 'unspecified',
      painPointsCount: calibration.painPoints.length,
    });
    setPhase('permissions');
  };

  const handlePermissionsNext = async () => {
    if (Platform.OS === 'android') {
      setPhase('ghost');
    } else {
      await handleFinish();
    }
  };

  if (phase === 'journey') {
    return (
      <View style={{ flex: 1 }}>
        <CozyScreenBackdrop />
        <NinjaJourneyFlow onComplete={handleJourneyComplete} />
      </View>
    );
  }

  if (phase === 'ghost') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 20 }}>
        <CozyScreenBackdrop />
        <GhostHomeActivationCard
          mode="first_time"
          pickerDismissedHelper={ghostPickerDismissed}
          onPressSetDefault={() => {
            awaitingGhostPickerRef.current = true;
            // Persist onboarding completion BEFORE Android fires the HOME intent to "/"
            void completeOnboarding().then(() => {
              const launched = promptSetDefaultLauncher();
              if (!launched) {
                setGhostPickerDismissed(true);
              }
            });
          }}
          onPressOpenGhostSettings={() => void handleFinish()}
        />
        <TouchableOpacity
          onPress={() => void handleFinish()}
          style={{ alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 24 }}
        >
          <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textSecondary }}>
            Skip for now
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <CozyScreenBackdrop />
      <FriendlyPermissionsFlow
        usageStatsGranted={usageStatsGranted}
        batteryOptimizationGranted={batteryOptimizationGranted}
        overlayGranted={overlayGranted}
        notificationListenerGranted={notificationListenerGranted}
        accessibilityGranted={accessibilityGranted}
        iosGranted={iosGranted}
        onRequestIOS={handleRequestIOS}
        onOpenAccessibilityDisclosure={handleAccessibilityClick}
        onFinish={handlePermissionsNext}
      />
      <ProminentDisclosureModal
        visible={showDisclosureModal}
        onAgree={handleDisclosureAgree}
        onDecline={handleDisclosureDecline}
      />
    </View>
  );
}
