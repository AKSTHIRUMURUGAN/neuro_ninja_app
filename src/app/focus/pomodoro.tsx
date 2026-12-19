import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Modal,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CozyScreenBackdrop } from '../../components/ui/CozyScreenBackdrop';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNinjaBack } from '../../hooks/use-ninja-back';
import { FocusGrove } from '../../components/focus-grove';
import { FocusAudioPlayer } from '../../components/focus-audio-player';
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
import { NinjaMascotStage } from '../../components/voice/NinjaMascotStage';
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

const AURORA_BG = require('../../../assets/focus/aurora_bg.png');
const SESSION_TAGS = ['Untagged', 'Study', 'Coding', 'Exam Prep', 'Reading'] as const;
const FOCUS_THEMES = ['Aurora', 'Obsidian Void', 'Dojo Ember'] as const;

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

  // Modals & Outer Regain Controls
  const [showLaunchModal, setShowLaunchModal] = useState<boolean>(false);
  const [showImpulseModal, setShowImpulseModal] = useState<boolean>(false);
  const [showDebriefModal, setShowDebriefModal] = useState<boolean>(false);
  const [showAppPickerModal, setShowAppPickerModal] = useState<boolean>(false);
  const [blockedPackages, setBlockedPackages] = useState<string[]>([]);
  const [installedApps, setInstalledApps] = useState<AndroidBlockableApp[]>([]);
  const [activityMode] = useState<'Deep Work' | 'Study' | 'Coding' | 'Reading'>('Deep Work');
  const [focusTheme, setFocusTheme] = useState<'Aurora' | 'Obsidian Void' | 'Dojo Ember'>('Aurora');
  const [sessionTag, setSessionTag] = useState<string>('Untagged');
  const [showLiveMenuSheet, setShowLiveMenuSheet] = useState(false);
  const [showUltraSheet, setShowUltraSheet] = useState(false);
  const [showTagSheet, setShowTagSheet] = useState(false);
  const [showClockStyleSheet, setShowClockStyleSheet] = useState(false);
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
    ]).then(([settings, apps]) => {
      setBlockedPackages(settings.androidBlockedPackages ?? []);
      setInstalledApps(apps);
    });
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
      return false;
    },
    fallbackRoute: '/focus/ghost-launcher',
  });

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
      if (isStrictMode) {
        showToast({
          title: '🔒 Strict Focus Locked',
          message: 'Cannot pause or abort early while Strict Focus Mode is active.',
          type: 'warning',
          icon: 'lock',
        });
        return;
      }
      setIsRunning(false);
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
        treeSpecies: 'bonsai',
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

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg }]}>
      <CozyScreenBackdrop moduleColor={theme.moduleColors?.focus} />
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleSmartBack}>
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.badge}>
            {isStrictMode && isRunning
              ? `🔒 STRICT: ${activeIntent.toUpperCase()}`
              : activeIntent
                ? `TARGET: ${activeIntent.toUpperCase()}`
                : 'UPPER CIRCUIT ENGINE'}
          </Text>
          <Text style={styles.title}>Deep Work Timer</Text>
        </View>
        <TouchableOpacity
          style={styles.headerActionBtn}
          onPress={() => {
            void Haptics.selectionAsync();
            setShowClockStyleSheet(true);
          }}
        >
          <MaterialCommunityIcons name="view-dashboard-outline" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {isRunning && (
          <View style={styles.liveImmersiveCard}>
            {focusTheme === 'Aurora' && (
              <Image source={AURORA_BG} style={styles.liveAuroraBg} resizeMode="cover" />
            )}
            <View
              style={[
                styles.liveOverlayLayer,
                focusTheme === 'Dojo Ember' && { backgroundColor: 'rgba(28, 14, 10, 0.88)' },
              ]}
            >
              <TouchableOpacity
                style={styles.liveGroupPill}
                onPress={() => router.push('/focus/study-rooms' as any)}
              >
                <View style={styles.liveGreenDot} />
                <Text style={styles.liveGroupText}>
                  {params.roomName ? `${params.roomName} · Live` : '30 focusing · Study Groups'}
                </Text>
                <Ionicons name="chevron-forward" size={14} color="#CBD5E1" />
              </TouchableOpacity>

              <FluidRadialTimer
                remainingSeconds={sessionSeconds}
                totalSeconds={totalSeconds}
                isRunning={isRunning}
                isBreak={isBreak}
                species="bonsai"
                clockFace={clockFace}
                tagLabel={sessionTag}
                onPressTag={() => setShowTagSheet(true)}
                onTakeBreak={() => setIsBreak((b) => !b)}
                onChangeClockFace={setClockFace}
                onAdjustMinutes={handleAdjustMinutes}
              />

              <View style={styles.liveQuoteBox}>
                <Text style={styles.liveQuoteText}>
                  Success is the result of preparation, hard work, and learning from failure.
                </Text>
              </View>

              <View style={styles.liveDockRow}>
                <TouchableOpacity
                  style={styles.liveDockBtn}
                  onPress={() => setShowLiveMenuSheet(true)}
                >
                  <Ionicons name="menu" size={20} color="#F8FAFC" />
                </TouchableOpacity>

                <NinjaMascotStage
                  buddy="padippu"
                  pose="focused"
                  mode="listening"
                  size={44}
                  onPress={() =>
                    showToast({
                      title: 'Kage Focus Coach',
                      message: 'Stay locked in! Your Ninja shield is sealing distractions.',
                      type: 'success',
                      icon: 'shield-check',
                    })
                  }
                />

                <TouchableOpacity
                  style={[styles.liveDockBtn, { borderColor: 'rgba(245, 158, 11, 0.5)' }]}
                  onPress={() => setShowUltraSheet(true)}
                >
                  <Ionicons name="lock-closed" size={18} color="#F59E0B" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.livePauseBtn}
                onPress={() => void handleToggleTimer()}
              >
                <Text style={styles.livePauseText}>Pause</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Preset Selector */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.presetScroll}
          contentContainerStyle={{ paddingRight: 18 }}
        >
          <TouchableOpacity
            style={[styles.presetChip, selectedPreset === 'upper_circuit' && styles.presetChipActive]}
            onPress={() => handleSelectPreset('upper_circuit')}
          >
            <MaterialCommunityIcons
              name="flash"
              size={14}
              color={selectedPreset === 'upper_circuit' ? '#00E699' : '#64748B'}
            />
            <Text style={[styles.presetChipText, selectedPreset === 'upper_circuit' && styles.presetChipTextActive]}>
              Upper Circuit ({profile?.sweetSpotMinutes || 38}m)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.presetChip, selectedPreset === 'pomodoro' && styles.presetChipActive]}
            onPress={() => handleSelectPreset('pomodoro')}
          >
            <MaterialCommunityIcons
              name="brain"
              size={14}
              color={selectedPreset === 'pomodoro' ? '#00E699' : '#64748B'}
            />
            <Text style={[styles.presetChipText, selectedPreset === 'pomodoro' && styles.presetChipTextActive]}>
              Classic (25m)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.presetChip, selectedPreset === 'extended' && styles.presetChipActive]}
            onPress={() => handleSelectPreset('extended')}
          >
            <MaterialCommunityIcons
              name="target"
              size={14}
              color={selectedPreset === 'extended' ? '#00E699' : '#64748B'}
            />
            <Text style={[styles.presetChipText, selectedPreset === 'extended' && styles.presetChipTextActive]}>
              Deep Focus (50m)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.presetChip, selectedPreset === 'sprint' && styles.presetChipActive]}
            onPress={() => handleSelectPreset('sprint')}
          >
            <MaterialCommunityIcons
              name="rocket-launch-outline"
              size={14}
              color={selectedPreset === 'sprint' ? '#00E699' : '#64748B'}
            />
            <Text style={[styles.presetChipText, selectedPreset === 'sprint' && styles.presetChipTextActive]}>
              Sprint (15m)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.presetChip, selectedPreset === 'stopwatch' && styles.presetChipActive]}
            onPress={() => handleSelectPreset('stopwatch')}
          >
            <MaterialCommunityIcons
              name="timer-outline"
              size={14}
              color={selectedPreset === 'stopwatch' ? '#00E699' : '#64748B'}
            />
            <Text style={[styles.presetChipText, selectedPreset === 'stopwatch' && styles.presetChipTextActive]}>
              Stopwatch
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Active Intent & Impulse Logger Bar (When session is active) */}
        {currentSessionId && isRunning && (
          <View style={styles.activeSprintCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.activeSprintLabel}>ACTIVE INTENT</Text>
              <Text style={styles.activeSprintIntent} numberOfLines={1}>
                {activeIntent}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.impulseCatchBtn}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowImpulseModal(true);
              }}
            >
              <MaterialCommunityIcons name="lightning-bolt" size={16} color="#F59E0B" />
              <Text style={styles.impulseCatchText}>
                Impulse ({distractionsCount})
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Fluid Radial Clock / Flip / Zen Hero (Idle Preview) */}
        {!isRunning && (
          <FluidRadialTimer
            remainingSeconds={sessionSeconds}
            totalSeconds={totalSeconds}
            isRunning={isRunning}
            isBreak={isBreak}
            species="bonsai"
            clockFace={clockFace}
            tagLabel={sessionTag}
            onPressTag={() => setShowTagSheet(true)}
            onChangeClockFace={setClockFace}
            onAdjustMinutes={handleAdjustMinutes}
          />
        )}

        {/* Controls Row */}
        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={[styles.mainBtn, { backgroundColor: theme.primary }, isRunning && styles.mainBtnPause]}
            onPress={() => void handleToggleTimer()}
            activeOpacity={0.85}
          >
            <Ionicons name={isRunning ? 'pause' : 'play'} size={24} color="#070A11" />
            <Text style={styles.mainBtnText}>
              {isRunning ? 'Pause Focus' : isBreak ? 'Resume Break' : 'Engage Focus'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.resetBtn} onPress={() => void handleResetOrAbandon()}>
            <Ionicons name="refresh" size={22} color="#94A3B8" />
          </TouchableOpacity>
        </View>

        {/* Clean Regain 3-Row Control Deck */}
        <View style={styles.regainDeck}>
          <TouchableOpacity
            style={styles.cleanDeckRow}
            disabled={isRunning}
            onPress={() => {
              void Haptics.selectionAsync();
              setIsStrictMode((v) => !v);
            }}
          >
            <Ionicons
              name={isStrictMode ? 'lock-closed' : 'shield-checkmark'}
              size={18}
              color={isStrictMode ? '#FCA5A5' : '#00E699'}
            />
            <Text style={styles.cleanDeckLabel}>Protection Mode</Text>
            <Text style={[styles.cleanDeckVal, isStrictMode && { color: '#FCA5A5' }]}>
              {isStrictMode ? 'Strict Lock' : 'Normal Focus'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cleanDeckRow}
            disabled={isRunning}
            onPress={() => {
              void Haptics.selectionAsync();
              setShowAppPickerModal(true);
            }}
          >
            <Ionicons name="ban-outline" size={18} color="#38BDF8" />
            <Text style={styles.cleanDeckLabel}>Blocked Apps</Text>
            <Text style={styles.cleanDeckVal}>
              {blockedPackages.length > 0 ? `${blockedPackages.length} apps ›` : 'Select ›'}
            </Text>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={[styles.cleanDeckRow, { flex: 1 }]}
              onPress={() => router.push('/focus/study-rooms' as any)}
            >
              <Ionicons name="people-outline" size={16} color="#A78BFA" />
              <Text style={styles.cleanDeckLabel} numberOfLines={1}>
                {params.roomName || 'Study Groups'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.cleanDeckRow, { flex: 1 }]}
              onPress={() => router.push('/focus/schedules' as any)}
            >
              <Ionicons name="calendar-outline" size={16} color="#38BDF8" />
              <Text style={styles.cleanDeckLabel}>Schedules</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Focus Music & Soundscape Selector (Above the Fold) */}
        <FocusAudioPlayer isTimerRunning={isRunning} />

        {/* Living Focus Grove & Tree Growth */}
        <FocusGrove />

        {/* YouTube Study Mode Portal */}
        <YouTubeStudyPortal />
      </ScrollView>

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
                showToast({
                  title: 'Focus Soundscape',
                  message: 'Scroll slightly below the card to switch Rain, Ocean, or Zen Bell.',
                  type: 'info',
                  icon: 'music-note',
                });
              }}
            >
              <Ionicons name="musical-notes-outline" size={18} color="#38BDF8" />
              <Text style={styles.menuSheetLabel}>Music</Text>
              <Text style={styles.menuSheetVal}>Ambient ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                const idx = FOCUS_THEMES.indexOf(focusTheme);
                setFocusTheme(FOCUS_THEMES[(idx + 1) % FOCUS_THEMES.length]);
              }}
            >
              <Ionicons name="sparkles-outline" size={18} color="#00E699" />
              <Text style={styles.menuSheetLabel}>Themes</Text>
              <Text style={styles.menuSheetVal}>{focusTheme} ›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuSheetRow}
              onPress={() => {
                setShowLiveMenuSheet(false);
                setShowAppPickerModal(true);
              }}
            >
              <Ionicons name="ban-outline" size={18} color="#F59E0B" />
              <Text style={styles.menuSheetLabel}>Blocked Apps</Text>
              <Text style={styles.menuSheetVal}>{blockedPackages.length} Apps ›</Text>
            </TouchableOpacity>
          </View>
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
            <Text style={styles.sheetTitle}>Select Focus Tag</Text>
            {SESSION_TAGS.map((t) => (
              <TouchableOpacity
                key={t}
                style={styles.menuSheetRow}
                onPress={() => {
                  setSessionTag(t);
                  setShowTagSheet(false);
                }}
              >
                <Text style={styles.menuSheetLabel}>{t}</Text>
                <Ionicons
                  name={sessionTag === t ? 'checkmark-circle' : 'ellipse-outline'}
                  size={18}
                  color={sessionTag === t ? '#00E699' : '#64748B'}
                />
              </TouchableOpacity>
            ))}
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
        <TouchableOpacity
          style={styles.sheetBackdrop}
          activeOpacity={1}
          onPress={() => setShowUltraSheet(false)}
        >
          <View style={styles.liveMenuSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Ultra Focus Settings</Text>
            {[
              {
                key: 'strict' as const,
                title: 'Strict mode',
                sub: 'You cannot quit till timer ends',
                val: isStrictMode,
                toggle: () => setIsStrictMode((v) => !v),
              },
              {
                key: 'yt' as const,
                title: 'YouTube Study Mode',
                sub: 'Students’ favorite feature',
                val: ultraSettings.youtubeStudyMode,
                toggle: () =>
                  setUltraSettings((s) => ({ ...s, youtubeStudyMode: !s.youtubeStudyMode })),
              },
              {
                key: 'uninstall' as const,
                title: 'Uninstall Protection',
                sub: 'Cannot uninstall NeuroNinja app',
                val: ultraSettings.uninstallProtection,
                toggle: () => {
                  void blockerEngine.requestDeviceAdmin().then((ok) =>
                    setUltraSettings((s) => ({ ...s, uninstallProtection: ok }))
                  );
                },
              },
              {
                key: 'notif' as const,
                title: 'Block Notifications',
                sub: 'Block notifications from distracting apps',
                val: ultraSettings.blockNotifications,
                toggle: () =>
                  setUltraSettings((s) => ({ ...s, blockNotifications: !s.blockNotifications })),
              },
              {
                key: 'home' as const,
                title: 'Block home screen',
                sub: 'Locks launcher exit during focus',
                val: ultraSettings.blockHomeScreen,
                toggle: () =>
                  setUltraSettings((s) => ({ ...s, blockHomeScreen: !s.blockHomeScreen })),
              },
            ].map((row) => (
              <View key={row.key} style={styles.menuSheetRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuSheetLabel}>{row.title}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>{row.sub}</Text>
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
              style={styles.ultraDoneBtn}
              onPress={() => setShowUltraSheet(false)}
            >
              <Text style={styles.ultraDoneText}>Apply Ultra Focus</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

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
    </SafeAreaView>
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
    backgroundColor: theme.bg,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  menuSheetLabel: {
    flex: 1,
    color: theme.textPrimary,
    fontSize: 14,
    fontWeight: '700',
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
