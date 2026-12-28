import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Modal,
  Pressable,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import { FocusGrove } from '../../components/focus-grove';
import { FocusBonsaiCard } from '../../components/focus/FocusBonsaiCard';
import { FocusForestModal } from '../../components/focus/FocusForestModal';
import {
  addPlantToGrove,
  addWitheredPlantToGrove,
  getActiveSeed,
  subscribeFocusForest,
  TREE_SPECIES_CATALOG,
  type TreeSpecies,
} from '../../services/focus/focus-forest-service';
import { focusAudioEngine } from '../../services/audio/focus-audio-engine';
import { YouTubeStudyPortal } from '../../components/youtube-study-portal';
import { useNinjaAlert } from '../../context/ninja-alert-context';
import { useNinjaTheme } from '../../context/theme-context';
import { deepWorkEngine } from '../../services/focus/deep-work-engine';
import { blockerEngine } from '../../services/blocker/blocker-engine';
import { telemetry } from '../../services/telemetry/telemetry-service';
import {
  FluidRadialTimer,
  type ClockFace,
} from '../../components/focus/fluid-radial-timer';
import { IntentLaunchModal } from '../../components/focus/intent-launch-modal';
import { AppBlockPickerModal } from '../../components/focus/AppBlockPickerModal';
import { ImpulseLoggerModal } from '../../components/focus/impulse-logger-modal';
import { SessionDebriefModal } from '../../components/focus/session-debrief-modal';
import { FocusConfigSheet } from '../../components/focus/FocusConfigSheet';
import { FocusStatsHistorySheet } from '../../components/focus/FocusStatsHistorySheet';
import { CozyCustomChipPicker } from '../../components/ui/custom-inputs';
import { NinjaMascotStage } from '../../components/voice/NinjaMascotStage';
import {
  resolveFocusTheme,
} from '../../constants/focus-themes';
import {
  DEFAULT_FOCUS_CONFIG,
  getFocusEngineConfig,
  saveFocusEngineConfig,
  subscribeFocusConfig,
  type FocusEngineConfig,
} from '../../services/focus/focus-settings-service';
import { loadNinjaSettings, saveNinjaSettings } from '../../services/storage';
import { sendChamberHeartbeat } from '../../services/focus/study-rooms-api';
import type { AndroidBlockableApp } from 'expo-app-blocker';
import type {
  PresetType,
  UpperCircuitProfile,
  DistractionImpulse,
} from '../../services/focus/deep-work-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const SESSION_TAGS = ['Untagged', 'Study', 'Coding', 'Exam Prep', 'Reading'] as const;

export default function PomodoroFocusScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { showAlert, showToast } = useNinjaAlert();
  const { theme } = useNinjaTheme();
  const params = useLocalSearchParams<{
    minutes?: string;
    label?: string;
    autostart?: string;
    roomId?: string;
    roomName?: string;
  }>();

  // Profile & Presets
  const [profile, setProfile] = useState<UpperCircuitProfile | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<PresetType>('upper_circuit');
  const [clockFace, setClockFace] = useState<ClockFace>('ring');

  // Active Session State
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [activeIntent, setActiveIntent] = useState<string>(params.label || '');
  const [isStrictMode, setIsStrictMode] = useState<boolean>(false);
  const [stakedCoins, setStakedCoins] = useState<number>(0);
  const [distractionsCount, setDistractionsCount] = useState<number>(0);

  // Timer State
  const [totalSeconds, setTotalSeconds] = useState<number>(38 * 60);
  const [sessionSeconds, setSessionSeconds] = useState<number>(38 * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isBreak, setIsBreak] = useState<boolean>(false);
  const prevIsRunningRef = useRef<boolean>(false);
  const pausedFocusSecondsRef = useRef<number>(0);
  const pausedFocusTotalRef = useRef<number>(0);
  const [isAudioPlaying, setIsAudioPlaying] = useState<boolean>(
    () => focusAudioEngine.getSnapshot().isPlaying
  );
  const [audioMutedByUser, setAudioMutedByUser] = useState<boolean>(false);

  useEffect(() => {
    return focusAudioEngine.subscribe((snap) => {
      setIsAudioPlaying(snap.isPlaying);
    });
  }, []);

  // Modals & Outer Regain Controls
  const [showLaunchModal, setShowLaunchModal] = useState<boolean>(false);
  const [showImpulseModal, setShowImpulseModal] = useState<boolean>(false);
  const [showDebriefModal, setShowDebriefModal] = useState<boolean>(false);
  const [showAppPickerModal, setShowAppPickerModal] = useState<boolean>(false);
  const [blockedPackages, setBlockedPackages] = useState<string[]>([]);
  const [installedApps, setInstalledApps] = useState<AndroidBlockableApp[]>([]);
  const [activityMode] = useState<'Deep Work' | 'Study' | 'Coding' | 'Reading'>('Deep Work');
  const [sessionTag, setSessionTag] = useState<string>('Untagged');
  const [showLiveMenuSheet, setShowLiveMenuSheet] = useState(false);
  const [showUltraSheet, setShowUltraSheet] = useState(false);
  const [showForestModal, setShowForestModal] = useState(false);
  const [showExitGuardModal, setShowExitGuardModal] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const allowExitRef = useRef(false);
  const navigation = useNavigation();
  const [activeSpecies, setActiveSpecies] = useState<TreeSpecies>('bonsai');
  const [showTagSheet, setShowTagSheet] = useState(false);
  const [showClockStyleSheet, setShowClockStyleSheet] = useState(false);
  const [showGroveSheet, setShowGroveSheet] = useState(false);
  const [showYoutubeSheet, setShowYoutubeSheet] = useState(false);
  const [showPresetSheet, setShowPresetSheet] = useState(false);
  const [showConfigSheet, setShowConfigSheet] = useState(false);
  const [showStatsSheet, setShowStatsSheet] = useState(false);
  const [focusConfig, setFocusConfig] = useState<FocusEngineConfig>(DEFAULT_FOCUS_CONFIG);

  useEffect(() => {
    const prev = prevIsRunningRef.current;
    prevIsRunningRef.current = isRunning;
    if (!prev && isRunning) {
      if (
        !audioMutedByUser &&
        focusConfig.audioPrefs.syncWithTimer &&
        !focusAudioEngine.getSnapshot().isPlaying
      ) {
        void focusAudioEngine.play();
      }
    } else if (prev && !isRunning) {
      focusAudioEngine.pause();
    }
  }, [isRunning, audioMutedByUser, focusConfig.audioPrefs.syncWithTimer]);
  const [pausesUsed, setPausesUsed] = useState<number>(0);
  const [ultraSettings, setUltraSettings] = useState({
    youtubeStudyMode: true,
    uninstallProtection: false,
    blockNotifications: true,
    blockHomeScreen: false,
  });

  useEffect(() => {
    void Promise.all([
      loadNinjaSettings(),
      blockerEngine.getInstalledApps(false),
      getFocusEngineConfig(),
      getActiveSeed(),
    ]).then(([settings, apps, cfg, seed]) => {
      setBlockedPackages(settings.androidBlockedPackages ?? []);
      setInstalledApps(apps);
      setFocusConfig(cfg);
      setActiveSpecies(seed);
      if (typeof settings.focusStrictMode === 'boolean') {
        setIsStrictMode(settings.focusStrictMode);
      }
      if (settings.focusUltraSettings) {
        setUltraSettings(settings.focusUltraSettings);
      }
    });
    const unsubCfg = subscribeFocusConfig(setFocusConfig);
    const unsubForest = subscribeFocusForest(() => {
      void getActiveSeed().then(setActiveSpecies);
    });
    return () => {
      unsubCfg();
      unsubForest();
    };
  }, []);

  useEffect(() => {
    const targetRoomId = params.roomId;
    if (!targetRoomId) return;
    if (!isRunning) {
      void sendChamberHeartbeat(targetRoomId, false, 0);
      return;
    }
    void sendChamberHeartbeat(targetRoomId, true, 0);
    const interval = setInterval(() => {
      void sendChamberHeartbeat(targetRoomId, true, 1);
    }, 60_000);
    return () => {
      clearInterval(interval);
      void sendChamberHeartbeat(targetRoomId, false, 0);
    };
  }, [isRunning, params.roomId]);

  const handleUpdateBlockedPackages = useCallback((next: string[]) => {
    setBlockedPackages(next);
    void saveNinjaSettings({ androidBlockedPackages: next });
  }, []);

  const { handleSmartBack } = useNinjaBack({
    onBackOverride: () => {
      if (showExitGuardModal) {
        setShowExitGuardModal(false);
        return true;
      }
      if (showUltraSheet) {
        setShowUltraSheet(false);
        return true;
      }
      if (showForestModal) {
        setShowForestModal(false);
        return true;
      }
      if (showLaunchModal) {
        setShowLaunchModal(false);
        return true;
      }
      if (showImpulseModal) {
        setShowImpulseModal(false);
        return true;
      }
      if (showDebriefModal) {
        setShowDebriefModal(false);
        return true;
      }
      if (isRunning && !isBreak) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setShowExitGuardModal(true);
        return true;
      }
      return false;
    },
    fallbackRoute: '/focus/ghost-launcher',
  });

  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove' as never, ((e: { preventDefault: () => void }) => {
      if (!isRunning || isBreak || allowExitRef.current) return;
      e.preventDefault();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setShowExitGuardModal(true);
    }) as never);
    return unsub;
  }, [navigation, isRunning, isBreak]);

  // Elapsed tracker for actual deep work seconds
  const [actualSeconds, setActualSeconds] = useState<number>(0);

  // Handle preset selection
  const handleSelectPreset = useCallback((preset: PresetType) => {
    setSelectedPreset(preset);
    setIsBreak(false);

    if (preset === 'stopwatch') {
      setTotalSeconds(0);
      setSessionSeconds(0);
      return;
    }

    let minutes = 25;
    if (preset === 'upper_circuit' && profile) {
      minutes = deepWorkEngine.calculateSweetSpot(profile.ceilingMinutes).recommended;
    } else if (preset === 'extended') {
      minutes = 50;
    } else if (preset === 'sprint') {
      minutes = 15;
    } else if (preset === 'breaker_pr' && profile) {
      minutes = profile.weeklyPrMinutes + 5;
    }

    setTotalSeconds(minutes * 60);
    setSessionSeconds(minutes * 60);
  }, [profile]);

  // Handle sprint completion
  const handleSessionComplete = useCallback(async () => {
    setIsRunning(false);
    setIsStrictMode(false);
    await blockerEngine.stopFocusSessionLock();
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (!isBreak) {
      // Trigger post-session reflection debrief modal
      setShowDebriefModal(true);
    } else {
      showToast({
        title: 'Break Concluded',
        message: 'Your mind is recharged. Ready for the next Deep Work block?',
        type: 'info',
        icon: 'timer-sand',
      });
      setIsBreak(false);
      handleSelectPreset(selectedPreset);
    }
  }, [isBreak, selectedPreset, showToast, handleSelectPreset]);

  // Load upper circuit profile on mount
  useEffect(() => {
    let active = true;
    void (async () => {
      const p = await deepWorkEngine.getUpperCircuitProfile();
      if (!active) return;
      setProfile(p);
      const sweet = deepWorkEngine.calculateSweetSpot(p.ceilingMinutes);
      const initMins = params.minutes ? Number(params.minutes) : sweet.recommended;
      setTotalSeconds(initMins * 60);
      setSessionSeconds(initMins * 60);
      if (params.autostart === '1') {
        setIsRunning(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [params.minutes, params.autostart]);

  // Main countdown/stopwatch tick loop
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (isRunning) {
      timer = setInterval(() => {
        setActualSeconds((prev) => prev + 1);
        setSessionSeconds((prev) => {
          if (selectedPreset === 'stopwatch') {
            return prev + 1;
          }
          if (prev <= 1) {
            setTimeout(() => {
              void handleSessionComplete();
            }, 0);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isRunning, selectedPreset, handleSessionComplete]);

  // Toggle Break Mode with proper break countdown & saved focus progress
  const handleTakeBreak = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!isBreak) {
      pausedFocusSecondsRef.current = sessionSeconds;
      pausedFocusTotalRef.current = totalSeconds;
      const breakSecs = Math.max(1, focusConfig.pomodoro.shortBreakMinutes || 5) * 60;
      setIsBreak(true);
      setTotalSeconds(breakSecs);
      setSessionSeconds(breakSecs);
      showToast({
        title: `Break started (${Math.round(breakSecs / 60)}m)`,
        message: 'Step back and recharge — your focus timer is saved.',
        type: 'info',
        icon: 'coffee-outline',
      });
    } else {
      setIsBreak(false);
      if (pausedFocusSecondsRef.current > 0 && pausedFocusTotalRef.current > 0) {
        setTotalSeconds(pausedFocusTotalRef.current);
        setSessionSeconds(pausedFocusSecondsRef.current);
        pausedFocusSecondsRef.current = 0;
        pausedFocusTotalRef.current = 0;
      } else {
        handleSelectPreset(selectedPreset);
      }
    }
  }, [isBreak, sessionSeconds, totalSeconds, focusConfig, showToast, handleSelectPreset, selectedPreset]);

  const handleToggleTopAudio = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isAudioPlaying) {
      setAudioMutedByUser(true);
      focusAudioEngine.pause();
    } else {
      setAudioMutedByUser(false);
      void focusAudioEngine.play();
    }
  }, [isAudioPlaying]);

  // Adjust minutes manually
  const handleAdjustMinutes = (delta: number) => {
    if (isRunning) return;
    const currentMins = Math.round(totalSeconds / 60);
    const nextMins = Math.max(5, Math.min(180, currentMins + delta));
    setTotalSeconds(nextMins * 60);
    setSessionSeconds(nextMins * 60);
  };

  // Start or Toggle Timer
  const handleToggleTimer = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!isRunning) {
      if (!currentSessionId && !isBreak) {
        // Trigger Pre-Sprint Intent & Zero-Resistance Launch Modal
        setShowLaunchModal(true);
      } else {
        setIsRunning(true);
      }
    } else {
      if (isStrictMode || focusConfig.pauseRules.policy === 'locked') {
        showToast({
          title: 'Pause locked!',
          message: isStrictMode
            ? 'Cannot pause while Strict Focus Mode is active.'
            : 'Pause rule is set to No Pause. Keep locking in!',
          mood: 'angry',
        });
        return;
      }
      if (
        focusConfig.pauseRules.policy === 'limited' &&
        pausesUsed >= focusConfig.pauseRules.maxPausesPerSession
      ) {
        showToast({
          title: 'No pauses left!',
          message: `You already used ${pausesUsed}/${focusConfig.pauseRules.maxPausesPerSession} pauses this session.`,
          mood: 'angry',
        });
        return;
      }
      const nextUsed = pausesUsed + 1;
      setPausesUsed(nextUsed);
      setIsRunning(false);
      if (focusConfig.pauseRules.policy === 'limited') {
        showToast({
          title: 'Session paused',
          message: `Pause ${nextUsed} of ${focusConfig.pauseRules.maxPausesPerSession} used.`,
          mood: 'calm',
        });
      }
    }
  };

  // Launch Session from Pre-Sprint Gate
  const handleConfirmLaunch = async (data: {
    intent: string;
    stakedCoins: number;
    zeroResistance: UpperCircuitProfile['zeroResistanceState'];
    strictMode: boolean;
    restrictedPackages: string[];
  }) => {
    setShowLaunchModal(false);
    setActiveIntent(data.intent);
    setIsStrictMode(data.strictMode);
    handleUpdateBlockedPackages(data.restrictedPackages);
    setStakedCoins(data.stakedCoins);
    setDistractionsCount(0);
    setActualSeconds(0);
    setPausesUsed(0);
    setIsRunning(true);

    const endsAtMs = Date.now() + Math.max(60, totalSeconds) * 1000;
    await blockerEngine.startFocusSessionLock({
      sessionName: data.intent,
      endsAtMs,
      strictMode: data.strictMode,
      packages: data.restrictedPackages,
    });

    try {
      // Persist zero resistance updates
      if (profile) {
        void deepWorkEngine.updateUpperCircuitProfile({
          zeroResistanceState: data.zeroResistance,
        });
      }

      // Start session in SQLite
      const session = await deepWorkEngine.startDeepWorkSession({
        intent: data.intent,
        presetType: selectedPreset,
        plannedSeconds: totalSeconds,
        stakedCoins: data.stakedCoins,
        treeSpecies: activeSpecies,
      });

      setCurrentSessionId(session.id);
      telemetry.trackEvent('focus_started', {
        minutes: Math.round(totalSeconds / 60),
        preset: selectedPreset,
      });
    } catch (e) {
      console.warn('[Pomodoro] start session error:', e);
    }
  };

  // Debrief confirmed
  const handleDebriefComplete = async (data: {
    focusDepth: number;
    intentCompleted: boolean;
  }) => {
    setShowDebriefModal(false);

    if (currentSessionId) {
      await deepWorkEngine.completeSession({
        sessionId: currentSessionId,
        actualSeconds,
        focusDepth: data.focusDepth,
        intentCompleted: data.intentCompleted,
      });
    }

    await addPlantToGrove(
      activeSpecies,
      TREE_SPECIES_CATALOG[activeSpecies].name,
      Math.max(1, Math.round(actualSeconds / 60))
    );

    if (params.roomId) {
      const earnedMins = Math.max(1, Math.round(actualSeconds / 60));
      const key = `@study_room_user_minutes_v1:${params.roomId}`;
      const existing = Number((await AsyncStorage.getItem(key)) || '0');
      await AsyncStorage.setItem(key, String(existing + earnedMins));
    }

    // Enter Restorative Break (20% of work time)
    const breakMins = profile
      ? deepWorkEngine.calculateSweetSpot(profile.ceilingMinutes).breakMinutes
      : 5;
    setIsBreak(true);
    setCurrentSessionId(null);
    setTotalSeconds(breakMins * 60);
    setSessionSeconds(breakMins * 60);
  };

  // Abandon Session early
  const handleResetOrAbandon = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (isRunning && !isBreak && currentSessionId) {
      showAlert({
        title: 'Abandon Deep Work Block?',
        message: 'Quitting early will cause your growing Bonsai to wither, and any staked coins will be forfeited to the penalty pool.',
        type: 'warning',
        icon: 'weather-dust',
        buttons: [{ text: 'Stay & Push Through', onPress: () => {} }],
      });

      await deepWorkEngine.abandonSession({
        sessionId: currentSessionId,
        actualSeconds,
      });
      await addWitheredPlantToGrove(activeSpecies, Math.round(actualSeconds / 60));

      showToast({
        title: 'Sprint Abandoned',
        message: 'A withered tree was added to your grove. Stay resilient!',
        type: 'warning',
        icon: 'weather-dust',
      });
    }

    setIsRunning(false);
    setCurrentSessionId(null);
    setActualSeconds(0);
    handleSelectPreset(selectedPreset);
  };

  // Record Distraction Impulse
  const handleRecordImpulse = async (tag: DistractionImpulse['tag'], note?: string) => {
    if (!currentSessionId) return;
    const res = await deepWorkEngine.recordDistractionImpulse(currentSessionId, tag, note);
    setDistractionsCount(res.count);
    showToast({
      title: 'Impulse Dissolved',
      message: 'Urge acknowledged and resisted. Unbroken flow continues!',
      type: 'success',
      icon: 'shield-check',
    });
  };

  const activePresetLabel =
    selectedPreset === 'upper_circuit'
      ? `Upper Circuit (${profile?.sweetSpotMinutes || 38}m)`
      : selectedPreset === 'extended'
        ? 'Deep Focus (50m)'
        : selectedPreset === 'sprint'
          ? 'Sprint (15m)'
          : selectedPreset === 'stopwatch'
            ? 'Stopwatch'
            : 'Classic (25m)';

  const activeVisualTheme = resolveFocusTheme(focusConfig.themeId);

  return (
    <View style={[styles.safeArea, { backgroundColor: activeVisualTheme.bgColor }]}>
      {/* Full-Screen Scenic Backdrop */}
      {activeVisualTheme.image ? (
        <Image
          source={activeVisualTheme.image}
          style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
          resizeMode="cover"
        />
      ) : (
        <CozyScreenBackdrop moduleColor={activeVisualTheme.accent} />
      )}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: activeVisualTheme.overlayColor },
        ]}
      />

      <SafeAreaView style={{ flex: 1, justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 18 }}>
        {/* Minimal Floating Top Bar: Back + Theme (Left) · Preset (Center) · Audio Mute + Music (Right) */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                backgroundColor: 'rgba(0,0,0,0.34)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.18)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPress={handleSmartBack}
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>

            <TouchableOpacity
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                backgroundColor: 'rgba(0,0,0,0.34)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.18)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPress={() => {
                void Haptics.selectionAsync();
                router.push('/focus/themes' as any);
              }}
              accessibilityLabel="Focus Themes"
            >
              <Ionicons name="sparkles-outline" size={18} color={activeVisualTheme.accent} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              flexShrink: 1,
              backgroundColor: 'rgba(0,0,0,0.38)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.18)',
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
            onPress={() => router.push('/focus/study-rooms' as any)}
            activeOpacity={0.8}
          >
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                backgroundColor: isRunning ? theme.primary : theme.warning,
              }}
            />
            <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>
              {params.roomName ? `${params.roomName} · Live` : activePresetLabel}
            </Text>
            <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.75)" />
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                backgroundColor: isAudioPlaying ? 'rgba(0, 230, 153, 0.22)' : 'rgba(0,0,0,0.34)',
                borderWidth: 1,
                borderColor: isAudioPlaying ? 'rgba(0, 230, 153, 0.5)' : 'rgba(255,255,255,0.18)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPress={handleToggleTopAudio}
              accessibilityLabel={isAudioPlaying ? 'Turn off audio' : 'Play audio'}
            >
              <Ionicons
                name={isAudioPlaying ? 'volume-high' : 'volume-mute'}
                size={18}
                color={isAudioPlaying ? '#00E699' : 'rgba(255,255,255,0.72)'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                backgroundColor: 'rgba(0,0,0,0.34)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.18)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPress={() => {
                void Haptics.selectionAsync();
                router.push('/focus/music' as any);
              }}
              accessibilityLabel="Focus Music"
            >
              <Ionicons name="musical-notes-outline" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Center Swipeable Watch-Face Timer (Mode bar hidden, swipe left/right kept!) */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
          <FluidRadialTimer
            remainingSeconds={sessionSeconds}
            totalSeconds={totalSeconds}
            isRunning={isRunning}
            isBreak={isBreak}
            species={activeSpecies}
            clockFace={clockFace}
            hideModeBar
            tagLabel={sessionTag}
            onPressTag={() => setShowTagSheet(true)}
            onTakeBreak={handleTakeBreak}
            onChangeClockFace={setClockFace}
            onAdjustMinutes={handleAdjustMinutes}
          />

          <FocusBonsaiCard
            progress={totalSeconds > 0 ? Math.max(0, Math.min(1, (totalSeconds - sessionSeconds) / totalSeconds)) : 0}
            isRunning={isRunning}
            species={activeSpecies}
            onPressSeed={() => {
              void Haptics.selectionAsync();
              setShowForestModal(true);
            }}
          />

          {/* Calm Motivational Quote Pill */}
          <View
            style={{
              backgroundColor: 'rgba(0,0,0,0.34)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.14)',
              borderRadius: 18,
              paddingHorizontal: 18,
              paddingVertical: 12,
              maxWidth: 310,
            }}
          >
            <Text
              style={{
                color: 'rgba(255,255,255,0.92)',
                fontSize: 13.5,
                fontWeight: '600',
                textAlign: 'center',
                lineHeight: 19,
              }}
            >
              {isRunning
                ? isBreak
                  ? 'Breathe gently — recharge your mind.'
                  : 'Stay locked in. One quiet block builds momentum.'
                : 'Focus mode is your superpower — let’s get started!'}
            </Text>
          </View>
        </View>

        {/* Bottom Dock: Menu (Left) · Padippu Mascot (Center) · Ultra Focus Lock (Right) */}
        <View style={{ gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 }}>
            <TouchableOpacity
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                backgroundColor: 'rgba(0,0,0,0.38)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.22)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPress={() => {
                void Haptics.selectionAsync();
                setShowLiveMenuSheet(true);
              }}
              accessibilityLabel="Focus Options Menu"
            >
              <Ionicons name="menu" size={22} color="#FFFFFF" />
            </TouchableOpacity>

            <NinjaMascotStage
              buddy="padippu"
              pose={isRunning ? 'focused' : 'padippu'}
              mode={isRunning ? 'listening' : 'idle'}
              size={54}
              transparent
              onPress={() =>
                showToast({
                  title: 'Padippu Focus Coach',
                  message: isRunning
                    ? 'Swipe the timer left/right to switch watch faces!'
                    : 'Tap Start Focus when ready, or tap ☰ for music & themes.',
                  type: 'success',
                  icon: 'shield-check',
                })
              }
            />

            <TouchableOpacity
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                backgroundColor: isStrictMode ? 'rgba(245, 158, 11, 0.25)' : 'rgba(0,0,0,0.38)',
                borderWidth: 1,
                borderColor: isStrictMode ? theme.warning : 'rgba(245, 158, 11, 0.55)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onPress={() => {
                void Haptics.selectionAsync();
                setShowUltraSheet(true);
              }}
              accessibilityLabel="Ultra Focus Settings"
            >
              <Ionicons name="lock-closed" size={20} color={theme.warning} />
            </TouchableOpacity>
          </View>

          {/* Full-Width Primary CTA Pill */}
          <TouchableOpacity
            style={{
              height: 54,
              borderRadius: 999,
              backgroundColor: isRunning ? 'rgba(0,0,0,0.44)' : theme.primary,
              borderWidth: 1,
              borderColor: isRunning ? 'rgba(255,255,255,0.26)' : theme.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onPress={() => void handleToggleTimer()}
            activeOpacity={0.85}
          >
            <Text
              style={{
                color: isRunning ? '#FFFFFF' : theme.primaryText,
                fontSize: 16,
                fontWeight: '800',
              }}
            >
              {isRunning ? 'Pause' : isBreak ? 'Resume Break' : 'Start Focus'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Pre-Sprint Calibration Modal */}
      <IntentLaunchModal
        visible={showLaunchModal}
        presetName={
          selectedPreset === 'upper_circuit'
            ? 'Upper Circuit Sweet Spot'
            : selectedPreset === 'extended'
            ? 'Deep Focus'
            : selectedPreset === 'sprint'
            ? 'Sprint'
            : 'Classic Pomodoro'
        }
        durationMinutes={Math.round(totalSeconds / 60)}
        initialZeroResistance={profile?.zeroResistanceState || {
          cleanDesk: true,
          phoneDnd: true,
          singleVictory: true,
          hydrated: true,
        }}
        initialIntent={activeIntent || activityMode}
        initialStrictMode={isStrictMode}
        initialPackages={blockedPackages}
        onDismiss={() => setShowLaunchModal(false)}
        onLaunch={(data) => void handleConfirmLaunch(data)}
      />

      {/* Full A-Z Searchable Distraction App Picker */}
      <AppBlockPickerModal
        visible={showAppPickerModal}
        installedApps={installedApps}
        selectedPackages={blockedPackages}
        onChangePackages={handleUpdateBlockedPackages}
        onClose={() => setShowAppPickerModal(false)}
      />

      {/* Clock Style Preset Sheet */}
      <Modal
        visible={showClockStyleSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowClockStyleSheet(false)}
      >
        <TouchableOpacity
          style={styles.sheetBackdrop}
          activeOpacity={1}
          onPress={() => setShowClockStyleSheet(false)}
        >
          <View style={styles.liveMenuSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Clock Preset</Text>
            {[
              { id: 'ring' as const, label: 'Fluid Arc', icon: 'circle-slice-8' },
              { id: 'flip' as const, label: 'Cyber Flip', icon: 'numeric' },
              { id: 'zen' as const, label: 'Zen HUD', icon: 'eye-off-outline' },
            ].map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.menuSheetRow}
                onPress={() => {
                  setClockFace(item.id);
                  setShowClockStyleSheet(false);
                }}
              >
                <MaterialCommunityIcons name={item.icon as any} size={18} color="#00E699" />
                <Text style={styles.menuSheetLabel}>{item.label}</Text>
                <Ionicons
                  name={clockFace === item.id ? 'checkmark-circle' : 'ellipse-outline'}
                  size={18}
                  color={clockFace === item.id ? '#00E699' : '#64748B'}
                />
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Live Menu Bottom Sheet (Music, Themes, Blocked Apps) */}
      <Modal
        visible={showLiveMenuSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLiveMenuSheet(false)}
      >
        <TouchableOpacity
          style={styles.sheetBackdrop}
          activeOpacity={1}
          onPress={() => setShowLiveMenuSheet(false)}
        >
          <View style={styles.liveMenuSheet}>
            <View style={styles.sheetHandle} />
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                setShowConfigSheet(true);
              }}
            >
              <Ionicons name="options-outline" size={18} color={theme.primary} />
              <Text style={styles.menuSheetLabel}>Mode &amp; Pause Rules</Text>
              <Text style={styles.menuSheetVal}>{focusConfig.mode} ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                setShowStatsSheet(true);
              }}
            >
              <Ionicons name="stats-chart-outline" size={18} color={theme.info} />
              <Text style={styles.menuSheetLabel}>Stats &amp; History</Text>
              <Text style={styles.menuSheetVal}>Streaks ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                setShowAppPickerModal(true);
              }}
            >
              <Ionicons name="ban-outline" size={18} color={theme.warning} />
              <Text style={styles.menuSheetLabel}>Blocked Apps</Text>
              <Text style={styles.menuSheetVal}>{blockedPackages.length} Apps ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                setShowPresetSheet(true);
              }}
            >
              <Ionicons name="timer-outline" size={18} color={theme.secondary ?? theme.primary} />
              <Text style={styles.menuSheetLabel}>Session Preset</Text>
              <Text style={styles.menuSheetVal}>{activePresetLabel} ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                setShowYoutubeSheet(true);
              }}
            >
              <Ionicons name="logo-youtube" size={18} color={theme.danger} />
              <Text style={styles.menuSheetLabel}>YouTube Study Mode</Text>
              <Text style={styles.menuSheetVal}>Portal ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                setShowGroveSheet(true);
              }}
            >
              <Ionicons name="leaf-outline" size={18} color={theme.primary} />
              <Text style={styles.menuSheetLabel}>Ninja Grove</Text>
              <Text style={styles.menuSheetVal}>Forest ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                router.push('/focus/study-rooms' as any);
              }}
            >
              <Ionicons name="people-outline" size={18} color={theme.info} />
              <Text style={styles.menuSheetLabel}>Study Groups</Text>
              <Text style={styles.menuSheetVal}>Live ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                void handleResetOrAbandon();
              }}
            >
              <Ionicons name="refresh-outline" size={18} color={theme.textSecondary} />
              <Text style={styles.menuSheetLabel}>Reset Timer</Text>
              <Text style={styles.menuSheetVal}>Restart</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Preset Picker Sheet */}
      <Modal visible={showPresetSheet} transparent animationType="fade" onRequestClose={() => setShowPresetSheet(false)}>
        <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={() => setShowPresetSheet(false)}>
          <View style={styles.liveMenuSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Session Preset</Text>
            {(
              [
                { id: 'upper_circuit', label: `Upper Circuit (${profile?.sweetSpotMinutes || 38}m)` },
                { id: 'pomodoro', label: 'Classic (25m)' },
                { id: 'extended', label: 'Deep Focus (50m)' },
                { id: 'sprint', label: 'Sprint (15m)' },
                { id: 'stopwatch', label: 'Stopwatch' },
              ] as const
            ).map((p) => (
              <TouchableOpacity
                key={p.id}
                style={styles.menuSheetRow}
                onPress={() => {
                  handleSelectPreset(p.id);
                  setShowPresetSheet(false);
                }}
              >
                <Text style={styles.menuSheetLabel}>{p.label}</Text>
                <Ionicons
                  name={selectedPreset === p.id ? 'checkmark-circle' : 'ellipse-outline'}
                  size={18}
                  color={selectedPreset === p.id ? theme.primary : theme.textMuted}
                />
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* YouTube Study Portal Sub-Sheet */}
      <Modal visible={showYoutubeSheet} transparent animationType="slide" onRequestClose={() => setShowYoutubeSheet(false)}>
        <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={() => setShowYoutubeSheet(false)}>
          <TouchableOpacity activeOpacity={1} style={[styles.liveMenuSheet, { maxHeight: '80%' }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>YouTube Study Mode</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <YouTubeStudyPortal />
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Ninja Grove Sub-Sheet */}
      <Modal visible={showGroveSheet} transparent animationType="slide" onRequestClose={() => setShowGroveSheet(false)}>
        <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={() => setShowGroveSheet(false)}>
          <TouchableOpacity activeOpacity={1} style={[styles.liveMenuSheet, { maxHeight: '80%' }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Ninja Grove</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <FocusGrove />
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Session Tag Picker */}
      <Modal
        visible={showTagSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTagSheet(false)}
      >
        <TouchableOpacity
          style={styles.sheetBackdrop}
          activeOpacity={1}
          onPress={() => setShowTagSheet(false)}
        >
          <View style={styles.liveMenuSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Select or Add Focus Tag</Text>
            <View style={{ paddingHorizontal: 4, paddingVertical: 8 }}>
              <CozyCustomChipPicker
                value={sessionTag}
                options={[
                  ...SESSION_TAGS,
                  ...focusConfig.customTags.filter(
                    (t) => !(SESSION_TAGS as readonly string[]).includes(t)
                  ),
                ].map((t) => ({ value: t, label: t }))}
                placeholder="Custom tag (e.g. DSA, Physics)"
                onChange={(nextTag) => {
                  setSessionTag(nextTag);
                  if (
                    !(SESSION_TAGS as readonly string[]).includes(nextTag) &&
                    !focusConfig.customTags.includes(nextTag)
                  ) {
                    const nextCustom = [...focusConfig.customTags, nextTag];
                    void saveFocusEngineConfig({ customTags: nextCustom }).then(setFocusConfig);
                  }
                  setShowTagSheet(false);
                }}
              />
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Ultra Focus Settings Sheet */}
      <Modal
        visible={showUltraSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowUltraSheet(false)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setShowUltraSheet(false)} />
          <View style={styles.liveMenuSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Ultra Focus &amp; Strict Lock</Text>
            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {[
                {
                  key: 'strict' as const,
                  title: 'Strict Mode',
                  sub: 'Blocks leaving this screen & early pause until timer ends',
                  val: isStrictMode,
                  toggle: () => {
                    const next = !isStrictMode;
                    setIsStrictMode(next);
                    void saveNinjaSettings({ focusStrictMode: next });
                  },
                },
                {
                  key: 'yt' as const,
                  title: 'YouTube Study Mode',
                  sub: 'Allow educational study videos without distraction',
                  val: ultraSettings.youtubeStudyMode,
                  toggle: () => {
                    const next = { ...ultraSettings, youtubeStudyMode: !ultraSettings.youtubeStudyMode };
                    setUltraSettings(next);
                    void saveNinjaSettings({ focusUltraSettings: next });
                  },
                },
                {
                  key: 'uninstall' as const,
                  title: 'Uninstall Protection',
                  sub: 'Prevents uninstalling NeuroNinja during focus',
                  val: ultraSettings.uninstallProtection,
                  toggle: () => {
                    void blockerEngine.requestDeviceAdmin().then((ok) => {
                      const next = { ...ultraSettings, uninstallProtection: ok };
                      setUltraSettings(next);
                      void saveNinjaSettings({ focusUltraSettings: next });
                    });
                  },
                },
                {
                  key: 'notif' as const,
                  title: 'Block Notifications',
                  sub: 'Silence alerts from distracting apps while locked in',
                  val: ultraSettings.blockNotifications,
                  toggle: () => {
                    const next = { ...ultraSettings, blockNotifications: !ultraSettings.blockNotifications };
                    setUltraSettings(next);
                    void saveNinjaSettings({ focusUltraSettings: next });
                  },
                },
                {
                  key: 'home' as const,
                  title: 'Block Home Screen',
                  sub: 'Locks launcher exit during active focus',
                  val: ultraSettings.blockHomeScreen,
                  toggle: () => {
                    const next = { ...ultraSettings, blockHomeScreen: !ultraSettings.blockHomeScreen };
                    setUltraSettings(next);
                    void saveNinjaSettings({ focusUltraSettings: next });
                  },
                },
              ].map((row) => (
                <View key={row.key} style={styles.menuSheetRow}>
                  <View style={styles.ultraTextCol}>
                    <Text style={styles.ultraTitle}>{row.title}</Text>
                    <Text style={styles.ultraSub}>{row.sub}</Text>
                  </View>
                  <Switch
                    value={row.val}
                    onValueChange={row.toggle}
                    thumbColor={row.val ? theme.primary : theme.textMuted}
                    trackColor={{ false: theme.glassChipBg, true: theme.primarySoft }}
                  />
                </View>
              ))}

              <TouchableOpacity
                style={styles.menuSheetRow}
                onPress={() => {
                  setShowUltraSheet(false);
                  setShowAppPickerModal(true);
                }}
              >
                <View style={styles.ultraTextCol}>
                  <Text style={styles.ultraTitle}>Blocked Distraction Apps</Text>
                  <Text style={styles.ultraSub}>
                    {blockedPackages.length} apps restricted during focus
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </ScrollView>

            <TouchableOpacity
              style={styles.ultraDoneBtn}
              onPress={() => setShowUltraSheet(false)}
            >
              <Text style={styles.ultraDoneText}>Apply Ultra Focus</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Strict Mode & Active Session Exit Guard Modal */}
      <Modal
        visible={showExitGuardModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowExitGuardModal(false)}
      >
        <View style={styles.exitBackdrop}>
          <View style={styles.exitCard}>
            <View style={styles.exitIconCircle}>
              <Ionicons
                name={isStrictMode ? 'lock-closed' : 'warning-outline'}
                size={26}
                color={isStrictMode ? '#F59E0B' : '#EF4444'}
              />
            </View>
            <Text style={styles.exitTitle}>
              {isStrictMode ? 'Strict Focus Locked' : 'Leave Focus Session?'}
            </Text>
            <Text style={styles.exitSub}>
              {isStrictMode
                ? `Back navigation is locked while your ${TREE_SPECIES_CATALOG[activeSpecies].name} is growing. Stay locked in until the timer ends.`
                : `Leaving now will wither your growing ${TREE_SPECIES_CATALOG[activeSpecies].name} and forfeit staked coins.`}
            </Text>

            <TouchableOpacity
              style={[styles.exitPrimaryBtn, { backgroundColor: theme.primary }]}
              onPress={() => setShowExitGuardModal(false)}
            >
              <Text style={[styles.exitPrimaryText, { color: theme.primaryText || '#FFFFFF' }]}>
                Stay Locked In
              </Text>
            </TouchableOpacity>

            {isStrictMode ? (
              <Pressable
                onPressIn={() => {
                  if (holdTimerRef.current) clearInterval(holdTimerRef.current);
                  const startedAt = Date.now();
                  holdTimerRef.current = setInterval(() => {
                    const pct = Math.min(1, (Date.now() - startedAt) / 3000);
                    setHoldProgress(pct);
                    if (pct >= 1) {
                      if (holdTimerRef.current) clearInterval(holdTimerRef.current);
                      holdTimerRef.current = null;
                      setHoldProgress(0);
                      setShowExitGuardModal(false);
                      allowExitRef.current = true;
                      void (async () => {
                        await blockerEngine.stopFocusSessionLock();
                        if (currentSessionId) {
                          await deepWorkEngine.abandonSession({
                            sessionId: currentSessionId,
                            actualSeconds,
                          });
                        }
                        await addWitheredPlantToGrove(
                          activeSpecies,
                          Math.round(actualSeconds / 60)
                        );
                        setIsRunning(false);
                        setCurrentSessionId(null);
                        router.back();
                      })();
                    }
                  }, 50);
                }}
                onPressOut={() => {
                  if (holdTimerRef.current) {
                    clearInterval(holdTimerRef.current);
                    holdTimerRef.current = null;
                  }
                  setHoldProgress(0);
                }}
                style={styles.holdQuitBtn}
              >
                <View
                  style={[
                    styles.holdFill,
                    { width: `${Math.round(holdProgress * 100)}%` },
                  ]}
                />
                <Text style={styles.holdQuitText}>
                  {holdProgress > 0
                    ? 'Keep holding to give up...'
                    : 'Hold 3s for Emergency Quit (Withers Tree)'}
                </Text>
              </Pressable>
            ) : (
              <TouchableOpacity
                style={styles.leaveNormalBtn}
                onPress={() => {
                  setShowExitGuardModal(false);
                  allowExitRef.current = true;
                  void (async () => {
                    await blockerEngine.stopFocusSessionLock();
                    if (currentSessionId) {
                      await deepWorkEngine.abandonSession({
                        sessionId: currentSessionId,
                        actualSeconds,
                      });
                    }
                    await addWitheredPlantToGrove(
                      activeSpecies,
                      Math.round(actualSeconds / 60)
                    );
                    setIsRunning(false);
                    setCurrentSessionId(null);
                    router.back();
                  })();
                }}
              >
                <Text style={styles.leaveNormalText}>Leave &amp; Wither Tree</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      <FocusForestModal
        visible={showForestModal}
        initialTab="seeds"
        onClose={() => setShowForestModal(false)}
        onSelectSpecies={setActiveSpecies}
      />

      {/* Dopamine Impulse Caught Modal */}
      <ImpulseLoggerModal
        visible={showImpulseModal}
        onDismiss={() => setShowImpulseModal(false)}
        onRecordImpulse={(tag, note) => void handleRecordImpulse(tag, note)}
      />

      {/* Post-Sprint Debrief Modal */}
      <SessionDebriefModal
        visible={showDebriefModal}
        intent={activeIntent || 'Deep Work Sprint'}
        durationMinutes={Math.round(actualSeconds / 60)}
        distractionsCount={distractionsCount}
        stakedCoins={stakedCoins}
        onDismiss={() => setShowDebriefModal(false)}
        onComplete={(data) => void handleDebriefComplete(data)}
      />
      <FocusConfigSheet
        visible={showConfigSheet}
        config={focusConfig}
        onClose={() => setShowConfigSheet(false)}
        onSelectSpecies={setActiveSpecies}
        onSave={(next) => {
          setFocusConfig(next);
          void saveFocusEngineConfig(next);
          if (!isRunning) {
            if (next.mode === 'stopwatch') {
              setSelectedPreset('stopwatch');
              setTotalSeconds(0);
              setSessionSeconds(0);
            } else if (next.mode === 'timer') {
              const s = next.customTimerMinutes * 60;
              setTotalSeconds(s);
              setSessionSeconds(s);
            } else {
              setSelectedPreset('pomodoro');
              const s = next.pomodoro.workMinutes * 60;
              setTotalSeconds(s);
              setSessionSeconds(s);
            }
          }
          showToast({
            title: 'Focus engine updated!',
            message: `${next.mode.toUpperCase()} · Pause: ${next.pauseRules.policy}`,
            mood: 'celebrate',
          });
        }}
      />

      <FocusStatsHistorySheet
        visible={showStatsSheet}
        dailyGoalMinutes={focusConfig.dailyGoalMinutes}
        onClose={() => setShowStatsSheet(false)}
      />
    </View>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.cardBorder,
  },
  backBtn: {
    padding: 6,
  },
  headerCenter: {
    alignItems: 'center',
  },
  badge: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.primary,
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: theme.textPrimary,
  },
  headerActionBtn: {
    padding: 6,
  },
  scroll: {
    padding: 20,
    alignItems: 'center',
    gap: 16,
  },
  presetScroll: {
    flexDirection: 'row',
    width: '100%',
    marginBottom: 4,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.glassSurface ?? theme.card,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginRight: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  presetChipActive: {
    backgroundColor: theme.primarySoft,
    borderColor: theme.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textMuted,
  },
  presetChipTextActive: {
    color: theme.primary,
  },
  activeSprintCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
    width: '100%',
    gap: 12,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  activeSprintLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: theme.primary,
  },
  activeSprintIntent: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.textPrimary,
    marginTop: 2,
  },
  impulseCatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F59E0B18',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.warning,
  },
  impulseCatchText: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.warning,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    width: '100%',
  },
  mainBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: theme.primary,
    paddingVertical: 16,
    borderRadius: 14,
  },
  mainBtnPause: {
    backgroundColor: theme.warning,
  },
  mainBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.primaryText,
  },
  resetBtn: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: theme.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.28)',
    width: '100%',
  },
  statusBoxTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: theme.primary,
  },
  statusBoxDesc: {
    fontSize: 11,
    color: theme.textSecondary,
    lineHeight: 16,
    marginTop: 2,
  },
  regainDeck: {
    width: '100%',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 10,
  },
  regainSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  regainKicker: {
    fontSize: 10,
    fontWeight: '900',
    color: theme.textSecondary,
    letterSpacing: 1.1,
  },
  strictPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: theme.primaryGlow,
  },
  strictPillActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.45)',
  },
  strictPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.primary,
  },
  modeChipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  modeChip: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  modeChipActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderColor: theme.info,
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.textSecondary,
  },
  modeChipTextActive: {
    color: '#7DD3FC',
    fontWeight: '800',
  },
  blockCard: {
    backgroundColor: theme.bg,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 8,
  },
  blockCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  blockCardTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: theme.textPrimary,
  },
  editAppsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.info,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  editAppsText: {
    fontSize: 11,
    fontWeight: '900',
    color: theme.bg,
  },
  blockedChipRow: {
    gap: 6,
    paddingVertical: 2,
  },
  blockedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#26354F',
  },
  blockedChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: theme.textPrimary,
  },
  blockEmptyHint: {
    fontSize: 11.5,
    color: theme.textMuted,
    lineHeight: 16,
  },
  liveImmersiveCard: {
    width: '100%',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.primaryGlow,
    position: 'relative',
    backgroundColor: theme.bg,
  },
  liveAuroraBg: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
  },
  liveOverlayLayer: {
    padding: 16,
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(7, 10, 17, 0.38)',
  },
  liveGroupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15, 24, 41, 0.82)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  liveGreenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.primary,
  },
  liveGroupText: {
    color: theme.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  liveQuoteBox: {
    backgroundColor: 'rgba(7, 10, 17, 0.55)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    width: '100%',
  },
  liveQuoteText: {
    color: theme.textPrimary,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  liveDockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 8,
  },
  liveDockBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 24, 41, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  livePauseBtn: {
    width: '100%',
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
    backgroundColor: 'rgba(7, 10, 17, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  livePauseText: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.82)',
    justifyContent: 'flex-end',
  },
  liveMenuSheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 10,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155',
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetTitle: {
    color: theme.textPrimary,
    fontSize: 17,
    fontWeight: '900',
    marginBottom: 4,
  },
  menuSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 62,
    backgroundColor: theme.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  ultraTextCol: {
    flex: 1,
    gap: 3,
    paddingRight: 8,
  },
  ultraTitle: {
    color: theme.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  ultraSub: {
    color: theme.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  menuSheetLabel: {
    flex: 1,
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  exitBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.84)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  exitCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: theme.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  exitIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: theme.textPrimary,
    textAlign: 'center',
  },
  exitSub: {
    fontSize: 13,
    lineHeight: 19,
    color: theme.textSecondary,
    textAlign: 'center',
  },
  exitPrimaryBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    marginTop: 4,
  },
  exitPrimaryText: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  holdQuitBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  holdFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
  },
  holdQuitText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#F87171',
  },
  leaveNormalBtn: {
    width: '100%',
    paddingVertical: 11,
    alignItems: 'center',
  },
  leaveNormalText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F87171',
  },
  menuSheetVal: {
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  ultraDoneBtn: {
    backgroundColor: theme.textPrimary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  ultraDoneText: {
    color: theme.bg,
    fontSize: 14.5,
    fontWeight: '900',
  },
  cleanDeckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  cleanDeckLabel: {
    flex: 1,
    color: theme.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  cleanDeckVal: {
    color: theme.textSecondary,
    fontSize: 12.5,
    fontWeight: '700',
  },
});
