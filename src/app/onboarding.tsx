import React, { useState, useEffect } from 'react';
import { Platform, AppState, View, type AppStateStatus } from 'react-native';
import { CozyScreenBackdrop } from '../components/ui/CozyScreenBackdrop';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';

import { useNinja } from '../context/ninja-context';
import { blockerEngine } from '../services/blocker/blocker-engine';
import { ProminentDisclosureModal } from '../components/ProminentDisclosureModal';
import { telemetry } from '../services/telemetry/telemetry-service';
import {
  NinjaJourneyFlow,
  type OnboardingCalibrationResult,
} from '../components/onboarding/NinjaJourneyFlow';
import { FriendlyPermissionsFlow } from '../components/onboarding/FriendlyPermissionsFlow';

export default function OnboardingScreen() {
  const router = useRouter();
  const { permissions, refreshPermissions, completeOnboarding } = useNinja();
  const [showDisclosureModal, setShowDisclosureModal] = useState(false);
  const [phase, setPhase] = useState<'journey' | 'permissions'>('journey');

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
      }
    });

    return () => sub.remove();
  }, [refreshPermissions]);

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
    telemetry.trackEvent('onboarding_journey_completed', {
      dailyGoalHours: calibration.dailyGoalHours,
      examPrep: calibration.examPrep ?? false,
      studySource: calibration.studySource ?? 'unspecified',
      painPointsCount: calibration.painPoints.length,
    });
    setPhase('permissions');
  };

  const handleFinish = async () => {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    await completeOnboarding();
    telemetry.trackEvent('onboarding_completed', { platform: Platform.OS });
    telemetry.setUserProperties({ onboarding_completed: true });
    router.replace('/(tabs)' as any);
  };

  if (phase === 'journey') {
    return (
      <View style={{ flex: 1 }}>
        <CozyScreenBackdrop />
        <NinjaJourneyFlow onComplete={handleJourneyComplete} />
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
        onFinish={handleFinish}
      />
      <ProminentDisclosureModal
        visible={showDisclosureModal}
        onAgree={handleDisclosureAgree}
        onDecline={handleDisclosureDecline}
      />
    </View>
  );
}
