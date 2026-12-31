import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage, type NinjaStageMode } from '../voice/NinjaMascotStage';
import { OnboardingRadialRadar } from './OnboardingRadialRadar';
import { CozyIcon } from '../ui/CozyIcon';
import type { CozyIconName } from '../../constants/cozy-icons';
import { MASCOT_SM, type MascotBuddy, type MascotPose } from '../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import {
  detectDefaultOnboardingLanguage,
  type AppPersonalityLanguage,
} from '../../services/i18n/personality-strings';
import { voiceService } from '../../services/voice/voice-service';

const STRICT_LOCK_IMG = require('../../../assets/onboarding/strict_lock_dial.png');

export type PurposeDomainId = 'daily' | 'focus' | 'finance' | 'health' | 'mind' | 'study';

export interface OnboardingCalibrationResult {
  purposes: PurposeDomainId[];
  screenTimeHours: number;
  deletedAppsCount: '0' | '1-3' | '4+';
  dailyGoalHours: number;
  examPrep: boolean | null;
  studySource: string | null;
  painPoints: string[];
}

interface Props {
  onComplete: (result: OnboardingCalibrationResult) => void;
}

const TOTAL_STEPS = 10;
const ONBOARDING_DRAFT_KEY = '@nn_onboarding_draft_v1';

interface PurposeOption {
  id: PurposeDomainId;
  title: string;
  subtitle: string;
  icon: CozyIconName;
  buddy: MascotBuddy;
  pose: MascotPose;
  solution: string;
}

const PURPOSE_OPTIONS: PurposeOption[] = [
  {
    id: 'daily',
    title: 'Daily Tasks & Habits',
    subtitle: 'Top 3 priorities, routines & Kage AI',
    icon: 'task',
    buddy: 'kage',
    pose: 'idle',
    solution: 'Finite Top 3 tasks + calm streaks without guilt or clutter.',
  },
  {
    id: 'focus',
    title: 'Quit Doomscrolling',
    subtitle: 'Block Reels & Shorts, keep DMs open',
    icon: 'scroll_guard',
    buddy: 'kaval',
    pose: 'determined',
    solution: 'Kaval guards endless feeds in real time while leaving chats untouched.',
  },
  {
    id: 'finance',
    title: 'Finance & Money',
    subtitle: 'Daily expenses, budgets & savings',
    icon: 'finance',
    buddy: 'kani',
    pose: 'smiling',
    solution: 'Kani logs daily spending in seconds and keeps monthly budgets clear.',
  },
  {
    id: 'health',
    title: 'Health & Vitality',
    subtitle: 'Hydration, fasting, sleep & vitals',
    icon: 'body',
    buddy: 'uyir',
    pose: 'smiling',
    solution: 'Uyir tracks water (+20 XP), fasting, sleep, and Health Connect vitals.',
  },
  {
    id: 'mind',
    title: 'Mind & Calm',
    subtitle: '4-7-8 breathing, mood & journal',
    icon: 'mind',
    buddy: 'amaidhi',
    pose: 'relieved',
    solution: 'Amaidhi guides 4-7-8 breathwork, temple rain audio, and calm reflections.',
  },
  {
    id: 'study',
    title: 'Study & Brain Arena',
    subtitle: 'Pomodoro, math alarms & 32 games',
    icon: 'arena',
    buddy: 'padippu',
    pose: 'thinking',
    solution: 'Padippu pairs 25/5 sprints and math alarms with 32 brain games.',
  },
];

const REVIEWS = [
  {
    name: 'Surya Kumar',
    initials: 'SK',
    text: 'Once you start using it, distractions disappear. I went from 20 mins to 2-hour calm focus blocks in two days.',
  },
  {
    name: 'Shraboni Nath',
    initials: 'SN',
    text: 'Having tasks, habits, health, and money in one calm home stopped my app-hopping completely.',
  },
  {
    name: 'Pratham',
    initials: 'PR',
    text: 'Completed my first 3-hour deep block without touching Reels once. Wish I had found NeuroNinja earlier.',
  },
];

const MOCK_NOTIFICATIONS = [
  { app: 'Instagram', msg: '12 people liked your story — check now!', icon: 'logo-instagram', color: '#EC4899' },
  { app: 'YouTube', msg: 'A new Short just dropped. Watch now.', icon: 'logo-youtube', color: '#EF4444' },
  { app: 'Other Apps', msg: 'You have 14 overdue tasks!', icon: 'alert-circle', color: '#F59E0B' },
];

const COZY_EASE = Easing.bezier(0.22, 1, 0.36, 1);

const PURPOSE_REACTIONS: Record<PurposeDomainId, string> = {
  daily: "Nice! We'll keep your Top 3 tasks simple and stress-free.",
  focus: 'Got it! Kaval and I will guard your Reels and Shorts while keeping DMs open.',
  finance: 'Smart move! Kani will help you track daily spending in seconds.',
  health: 'Awesome! Uyir will keep your water, sleep, and vitals on track.',
  mind: 'I hear you. Amaidhi has your back with calm breathing and mood check-ins.',
  study: "Let's go! Padippu will pair focus sprints with brain games.",
};

function calcYearsLost(hours: number): number {
  return Number((((hours * 365) / 24) * 50 / 365).toFixed(1));
}

export function NinjaJourneyFlow({ onComplete }: Props) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const { setLanguage, setUserName } = usePersonalityLanguage();

  const [step, setStep] = useState(0);
  const [vibePhase, setVibePhase] = useState<'none' | 'name' | 'vibe'>('none');
  const [nameInput, setNameInput] = useState('');
  const [selectedVibe, setSelectedVibe] = useState<AppPersonalityLanguage>(() =>
    detectDefaultOnboardingLanguage()
  );

  const [purposes, setPurposes] = useState<PurposeDomainId[]>(['daily', 'focus']);
  const [screenTimeHours, setScreenTimeHours] = useState<number>(5);
  const [deletedAppsCount, setDeletedAppsCount] = useState<'0' | '1-3' | '4+'>('1-3');
  const [dailyGoalHours, setDailyGoalHours] = useState<number>(2);
  const [notifBlockedPhase, setNotifBlockedPhase] = useState(false);
  const [strictGlowPhase, setStrictGlowPhase] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [reactionBubble, setReactionBubble] = useState<string | null>(null);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const displayNameRef = useRef('');
  const nameGreetingRef = useRef('');

  const [fadeAnim] = useState(() => new Animated.Value(1));

  const displayName = nameInput.trim();
  const nameGreeting = displayName ? `, ${displayName}` : '';

  const speakLine = useCallback(
    (rawText: string, debounceMs = 0) => {
      if (speakTimerRef.current) {
        clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }
      void voiceService.stopSpeaking();
      const text = rawText.trim();
      if (!ttsEnabled || !text) {
        setIsSpeaking(false);
        return;
      }
      const runSpeak = () => {
        setIsSpeaking(true);
        void voiceService
          .speak(text)
          .catch(() => null)
          .finally(() => {
            setIsSpeaking(false);
          });
      };
      if (debounceMs > 0) {
        speakTimerRef.current = setTimeout(runSpeak, debounceMs);
      } else {
        runSpeak();
      }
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
    displayNameRef.current = displayName;
    nameGreetingRef.current = nameGreeting;
  }, [displayName, nameGreeting]);

  useEffect(() => {
    const latestName = displayNameRef.current;
    const latestGreeting = nameGreetingRef.current;
    const lineByStep = (() => {
      if (step === 0) {
        return 'Welcome to NeuroNinja! One quiet home for your focus, habits, health, and money.';
      }
      if (step === 1 && vibePhase === 'none') {
        return "Hi! I'm Kage. Let's set up your calm 2027 system in under a minute.";
      }
      if (step === 1 && vibePhase === 'name') {
        return 'What should I call you?';
      }
      if (step === 1 && vibePhase === 'vibe') {
        return `Hi ${latestName || 'friend'}! Choose how you want me to talk to you.`;
      }
      if (step === 2) {
        return `So${latestGreeting}, what do you want NeuroNinja to help you with?`;
      }
      if (step === 3) {
        return 'Quick check — how much phone time do you spend each day?';
      }
      if (step === 4) {
        return `Here is how our ninjas solve your picks${latestGreeting}!`;
      }
      if (step === 5) {
        return 'Pick a calm daily focus target.';
      }
      if (step === 6) {
        return 'Scrolling Reels without noticing? Kaval guards Reels and Shorts while keeping your DMs open.';
      }
      if (step === 7) {
        return 'Other apps spam you all day. I keep only 3 calm check-ins.';
      }
      if (step === 8) {
        return 'Need unbreakable focus blocks? Lock distracting apps for 25 minutes while your Dojo tree grows.';
      }
      return `You're ready${latestGreeting}! Let's turn on permissions so I can protect your focus.`;
    })();

    const t = setTimeout(() => {
      setReactionBubble(null);
      speakLine(lineByStep, 180);
    }, 0);
    return () => clearTimeout(t);
  }, [step, vibePhase, speakLine]);

  // Auto-animate 2-phase Notification Shield & Strict Lock showcase
  useEffect(() => {
    if (step === 7) {
      const initT = setTimeout(() => setNotifBlockedPhase(false), 0);
      const t = setInterval(() => setNotifBlockedPhase((v) => !v), 2200);
      return () => {
        clearTimeout(initT);
        clearInterval(t);
      };
    }
    if (step === 8) {
      const initT = setTimeout(() => setStrictGlowPhase(false), 0);
      const t = setTimeout(() => setStrictGlowPhase(true), 450);
      return () => {
        clearTimeout(initT);
        clearTimeout(t);
      };
    }
  }, [step]);

  const transitionTo = (next: number) => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 150,
      easing: COZY_EASE,
      useNativeDriver: true,
    }).start(() => {
      setStep(next);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 250,
        easing: COZY_EASE,
        useNativeDriver: true,
      }).start();
    });
  };

  const goNext = () => {
    void Haptics.selectionAsync();
    if (step === 1 && vibePhase === 'none') {
      setVibePhase('name');
      return;
    }
    if (step === 1 && vibePhase === 'name') {
      void setUserName(nameInput.trim() || 'Ninja');
      setVibePhase('vibe');
      return;
    }
    if (step === 1 && vibePhase === 'vibe') {
      void setLanguage(selectedVibe);
      setVibePhase('none');
      transitionTo(2);
      return;
    }
    if (step < TOTAL_STEPS - 1) {
      transitionTo(step + 1);
    } else {
      void AsyncStorage.removeItem(ONBOARDING_DRAFT_KEY).catch(() => {});
      onComplete({
        purposes: purposes.length > 0 ? purposes : ['daily'],
        screenTimeHours,
        deletedAppsCount,
        dailyGoalHours,
        examPrep: purposes.includes('study'),
        studySource: purposes.join(','),
        painPoints: purposes,
      });
    }
  };

  const goBack = useCallback(() => {
    void Haptics.selectionAsync();
    if (step === 1 && vibePhase === 'vibe') {
      setVibePhase('name');
      return;
    }
    if (step === 1 && vibePhase === 'name') {
      setVibePhase('none');
      return;
    }
    if (step > 0) {
      transitionTo(step - 1);
    }
  }, [step, transitionTo, vibePhase]);

  // Restore saved onboarding draft on reopen
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(ONBOARDING_DRAFT_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const d = JSON.parse(raw) as Partial<{
          step: number;
          purposes: PurposeDomainId[];
          screenTimeHours: number;
          dailyGoalHours: number;
        }>;
        if (typeof d.step === 'number' && d.step > 0 && d.step < TOTAL_STEPS) setStep(d.step);
        if (Array.isArray(d.purposes) && d.purposes.length > 0) setPurposes(d.purposes);
        if (typeof d.screenTimeHours === 'number') setScreenTimeHours(d.screenTimeHours);
        if (typeof d.dailyGoalHours === 'number' && d.dailyGoalHours > 0) {
          setDailyGoalHours(d.dailyGoalHours);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Autosave draft whenever step or key selections change
  useEffect(() => {
    if (step <= 0) return;
    void AsyncStorage.setItem(
      ONBOARDING_DRAFT_KEY,
      JSON.stringify({ step, purposes, screenTimeHours, dailyGoalHours })
    ).catch(() => {});
  }, [step, purposes, screenTimeHours, dailyGoalHours]);

  // Android hardware back steps backward inside onboarding instead of exiting
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 0 || (step === 1 && vibePhase !== 'none')) {
        goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [goBack, step, vibePhase]);

  const togglePurpose = (id: PurposeDomainId) => {
    void Haptics.selectionAsync();
    const willSelect = !purposes.includes(id);
    setPurposes((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((p) => p !== id)
          : prev
        : [...prev, id]
    );
    if (willSelect) {
      const msg = PURPOSE_REACTIONS[id];
      setReactionBubble(msg);
      speakLine(msg, 220);
    }
  };

  const canContinue = step === 2 ? purposes.length > 0 : true;
  const progressPct = step > 0 ? step / (TOTAL_STEPS - 1) : 0;

  const yearsLost = calcYearsLost(screenTimeHours);
  const selectedOptions = PURPOSE_OPTIONS.filter((o) => purposes.includes(o.id));

  const renderCoachHeader = (question: string, mode: NinjaStageMode = 'listening') => {
    const displayedText = reactionBubble ?? question;
    const effectiveMode: NinjaStageMode = isSpeaking ? 'speaking' : mode;
    return (
      <View style={styles.coachRow}>
        <NinjaMascotStage mode={effectiveMode} size={66} />
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => speakLine(displayedText)}
          style={styles.speechBubble}
          accessibilityLabel="Replay Kage voice"
        >
          <Text style={styles.speechText}>{displayedText}</Text>
          <Ionicons
            name={ttsEnabled ? 'volume-medium-outline' : 'volume-mute-outline'}
            size={14}
            color={theme.textSecondary}
            style={{ alignSelf: 'flex-end', marginTop: 2 }}
          />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {step > 0 && (
        <View style={styles.topProgressWrap}>
          <TouchableOpacity onPress={goBack} style={styles.backIconBtn} accessibilityLabel="Go back">
            <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(progressPct * 100)}%` }]} />
          </View>
          <TouchableOpacity
            onPress={() => {
              const next = !ttsEnabled;
              setTtsEnabled(next);
              if (!next) {
                void voiceService.stopSpeaking();
                setIsSpeaking(false);
              }
            }}
            style={styles.backIconBtn}
            accessibilityLabel={ttsEnabled ? 'Mute voice' : 'Unmute voice'}
          >
            <Ionicons
              name={ttsEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
              size={20}
              color={ttsEnabled ? theme.primary : theme.textSecondary}
            />
          </TouchableOpacity>
        </View>
      )}

      <Animated.View style={[styles.stageBody, { opacity: fadeAnim }]}>
        {/* STEP 0: COZY HERO RADAR (Web RadialRadarHero parity) */}
        {step === 0 && (
          <View style={styles.centerScreen}>
            <Text style={styles.eyebrow}>NEURONINJA LIFE OS</Text>
            <Text style={styles.heroHeadline}>
              One quiet home for your{'\n'}focus, habits, health &amp; money.
            </Text>

            <OnboardingRadialRadar active={step === 0} />
          </View>
        )}

        {/* STEP 1A: MEET KAGE */}
        {step === 1 && vibePhase === 'none' && (
          <View style={styles.centerScreen}>
            <View style={styles.centerSpeechBubble}>
              <Text style={styles.centerSpeechText}>
                Hi! I&apos;m <Text style={{ color: theme.primary, fontWeight: '900' }}>Kage</Text>. Let&apos;s set up your calm 2027 system in under a minute.
              </Text>
              <View style={styles.bubbleTail} />
            </View>
            <NinjaMascotStage mode="idle" size={140} />
          </View>
        )}

        {/* STEP 1B: NAME INPUT */}
        {step === 1 && vibePhase === 'name' && (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.quizScreen}
          >
            {renderCoachHeader('What should Kage call you?', 'speaking')}
            <View style={styles.glassCard}>
              <Text style={styles.inputLabel}>YOUR FIRST NAME</Text>
              <TextInput
                style={styles.nameInput}
                placeholder="e.g. Maya, Arjun, Thiru..."
                placeholderTextColor={theme.textSecondary}
                value={nameInput}
                onChangeText={setNameInput}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={goNext}
                maxLength={24}
              />
              <Text style={styles.inputHint}>
                Kage uses this for gentle morning greetings — never spam.
              </Text>
            </View>
          </KeyboardAvoidingView>
        )}

        {/* STEP 1C: VIBE / LANGUAGE */}
        {step === 1 && vibePhase === 'vibe' && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('Choose how Kage talks to you', 'speaking')}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.optionsList}>
              {[
                { id: 'tanglish' as AppPersonalityLanguage, title: 'Tanglish (Warm Buddy)', sub: 'Tamil + English friendly mix' },
                { id: 'en' as AppPersonalityLanguage, title: 'English (Calm & Clear)', sub: 'Clean, focused guidance' },
                { id: 'hinglish' as AppPersonalityLanguage, title: 'Hinglish', sub: 'Hindi + English conversational' },
                { id: 'ta' as AppPersonalityLanguage, title: 'தமிழ் (Tamil)', sub: 'Pure Tamil companion' },
                { id: 'hi' as AppPersonalityLanguage, title: 'हिन्दी (Hindi)', sub: 'Pure Hindi companion' },
              ].map((item) => {
                const selected = selectedVibe === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.optionCard, selected && styles.optionCardSelected]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSelectedVibe(item.id);
                    }}
                    activeOpacity={0.85}
                  >
                    <View style={styles.optionTextWrap}>
                      <Text style={styles.optionTitle}>{item.title}</Text>
                      <Text style={styles.optionSub}>{item.sub}</Text>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? theme.primary : theme.textSecondary}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* STEP 2: PRIMARY PURPOSE (MULTI-SELECT WITH COZY ICONS) */}
        {step === 2 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('What do you want NeuroNinja to help you with?', 'thinking')}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.optionsList}>
              {PURPOSE_OPTIONS.map((opt) => {
                const selected = purposes.includes(opt.id);
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.optionCard, selected && styles.optionCardSelected]}
                    onPress={() => togglePurpose(opt.id)}
                    activeOpacity={0.85}
                  >
                    <View style={styles.iconCircle}>
                      <CozyIcon name={opt.icon} size={28} />
                    </View>
                    <View style={styles.optionTextWrap}>
                      <Text style={styles.optionTitle}>{opt.title}</Text>
                      <Text style={styles.optionSub}>{opt.subtitle}</Text>
                    </View>
                    <Ionicons
                      name={selected ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={selected ? theme.primary : theme.textSecondary}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* STEP 3: SCREEN-TIME LIFE MATH & APP-HOPPING CHECK */}
        {step === 3 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('Quick check — how much phone time each day?', 'thinking')}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
              <View style={styles.glassCard}>
                <Text style={styles.inputLabel}>DAILY SCREEN TIME</Text>
                <View style={styles.pillRow}>
                  {[3, 5, 6, 8].map((hrs) => {
                    const active = screenTimeHours === hrs;
                    return (
                      <TouchableOpacity
                        key={hrs}
                        style={[styles.pillBtn, active && styles.pillBtnActive]}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setScreenTimeHours(hrs);
                          const msg = `${hrs} hours a day adds up to ${calcYearsLost(hrs)} years — let's win half of that back.`;
                          setReactionBubble(msg);
                          speakLine(msg, 220);
                        }}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{hrs}h/day</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.mathCallout}>
                  <Text style={styles.mathBig}>{yearsLost} years</Text>
                  <Text style={styles.mathSub}>
                    of a 50-year span spent on a screen. Kage helps you win half of that back.
                  </Text>
                </View>
              </View>

              <View style={styles.glassCard}>
                <Text style={styles.inputLabel}>PRODUCTIVITY APPS DELETED BEFORE?</Text>
                <View style={styles.pillRow}>
                  {(['0', '1-3', '4+'] as const).map((cnt) => {
                    const active = deletedAppsCount === cnt;
                    return (
                      <TouchableOpacity
                        key={cnt}
                        style={[styles.pillBtn, active && styles.pillBtnActive]}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setDeletedAppsCount(cnt);
                          const msg =
                            cnt === '4+'
                              ? `I feel you${nameGreeting}. Let's make NeuroNinja the last productivity app you ever need.`
                              : cnt === '1-3'
                              ? "You're not lazy — you just needed one calm system."
                              : "Starting fresh! You're already ahead.";
                          setReactionBubble(msg);
                          speakLine(msg, 220);
                        }}
                      >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{cnt} apps</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {deletedAppsCount === '4+' && (
                  <Text style={[styles.inputHint, { color: theme.primary, fontWeight: '700' }]}>
                    Kage: &ldquo;Let this be the last app you ever need to download.&rdquo;
                  </Text>
                )}
              </View>
            </ScrollView>
          </View>
        )}

        {/* STEP 4: HOW WE SOLVE YOUR PICKS (TAILORED 6 MASCOTS + COZY ICONS) */}
        {step === 4 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('Here is how our ninjas solve your picks', 'celebrate')}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.optionsList}>
              {selectedOptions.map((opt) => (
                <View key={opt.id} style={styles.solutionCard}>
                  <NinjaMascotStage buddy={opt.buddy} mode="idle" size={54} />
                  <View style={styles.optionTextWrap}>
                    <View style={styles.solutionHeader}>
                      <CozyIcon name={opt.icon} size={18} />
                      <Text style={styles.optionTitle}>{opt.title}</Text>
                    </View>
                    <Text style={styles.optionSub}>{opt.solution}</Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* STEP 5: DAILY FOCUS GOAL & WIDGET PREVIEW */}
        {step === 5 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('Pick a calm daily focus target', 'thinking')}
            <View style={styles.glassCard}>
              <View style={styles.pillRow}>
                {[1, 2, 3, 4, 6].map((h) => {
                  const active = dailyGoalHours === h;
                  return (
                    <TouchableOpacity
                      key={h}
                      style={[styles.pillBtn, active && styles.pillBtnActive]}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setDailyGoalHours(h);
                        const msg = `${h} hours of calm focus a day — totally doable.`;
                        setReactionBubble(msg);
                        speakLine(msg, 220);
                      }}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>{h}h</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            <View style={styles.goalWidgetCard}>
              <View style={styles.goalWidgetTextCol}>
                <Text style={styles.goalWidgetEyebrow}>DAILY FOCUS TARGET</Text>
                <Text style={styles.goalWidgetValue}>
                  {dailyGoalHours}h{' '}
                  <Text style={styles.goalWidgetUnit}>/ day</Text>
                </Text>
                <Text style={styles.goalWidgetSub}>
                  {dailyGoalHours * 2} calm 30-min sessions · +{dailyGoalHours * 100} XP
                </Text>
                <View style={styles.goalWidgetBarTrack}>
                  <View
                    style={[
                      styles.goalWidgetBarFill,
                      { width: `${Math.min(100, Math.round((dailyGoalHours / 6) * 100))}%` },
                    ]}
                  />
                </View>
              </View>
              <Image
                source={MASCOT_SM.focused}
                style={styles.goalWidgetMascot}
                resizeMode="contain"
              />
            </View>
          </View>
        )}

        {/* STEP 6: SHORTS & REELS BLOCKER SHOWCASE (PRESERVED) */}
        {step === 6 && (
          <View style={styles.centerScreen}>
            <Text style={styles.showcaseTopTitle}>Scrolling Reels without noticing?</Text>
            <View style={styles.glassCard}>
              <View style={styles.showcaseBadgeRow}>
                <CozyIcon name="scroll_guard" size={28} />
                <Text style={styles.showcaseCardTitle}>Surgical Scroll Guard</Text>
              </View>
              <Text style={styles.showcaseDesc}>
                Kaval stops endless Reels &amp; Shorts when your daily limit hits — while keeping DMs, calls, and search completely open.
              </Text>
            </View>
            <NinjaMascotStage buddy="kaval" mode="idle" size={110} />
          </View>
        )}

        {/* STEP 7: 2-PHASE NOTIFICATION SHIELD SHOWCASE (PRESERVED) */}
        {step === 7 && (
          <View style={styles.centerScreen}>
            <Text style={styles.showcaseTopTitle}>
              {notifBlockedPhase ? 'Kage keeps only 3 calm check-ins.' : 'Other apps spam you all day.'}
            </Text>
            <View style={styles.notifStack}>
              {!notifBlockedPhase ? (
                MOCK_NOTIFICATIONS.map((n) => (
                  <View key={n.app} style={styles.notifCard}>
                    <Ionicons name={n.icon as any} size={22} color={n.color} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.notifApp}>{n.app}</Text>
                      <Text style={styles.notifMsg}>{n.msg}</Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={[styles.notifCard, styles.optionCardSelected]}>
                  <CozyIcon name="notification" size={24} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.notifApp}>Kage · Max 3 / Day</Text>
                    <Text style={styles.notifMsg}>7 AM Morning · 7 PM Check-in · 10 PM Sleep</Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        )}

        {/* STEP 8: STRICT MODE PADLOCK SHOWCASE (PRESERVED) */}
        {step === 8 && (
          <View style={styles.centerScreen}>
            <Text style={styles.showcaseTopTitle}>Need unbreakable focus blocks?</Text>
            <View style={[styles.strictFrame, strictGlowPhase && styles.strictFrameGlow]}>
              <Image source={STRICT_LOCK_IMG} style={styles.strictImg} resizeMode="contain" />
            </View>
            <Text style={styles.showcaseDesc}>
              Lock distracting apps for 25 minutes while your Dojo tree grows (+100 XP).
            </Text>
          </View>
        )}

        {/* STEP 9: TESTIMONIALS WALL */}
        {step === 9 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('Trusted by focused builders & students', 'celebrate')}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.optionsList}>
              {REVIEWS.map((r) => (
                <View key={r.name} style={styles.reviewCard}>
                  <View style={styles.reviewHeader}>
                    <View style={styles.avatarCircle}>
                      <Text style={styles.avatarText}>{r.initials}</Text>
                    </View>
                    <Text style={styles.optionTitle}>{r.name}</Text>
                  </View>
                  <Text style={styles.optionSub}>{r.text}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}
      </Animated.View>

      {/* Bottom Primary CTA */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.primaryBtn, !canContinue && styles.primaryBtnDisabled]}
          onPress={goNext}
          disabled={!canContinue}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryBtnText}>
            {step === 0
              ? 'Get Started'
              : step === TOTAL_STEPS - 1
                ? 'Continue to Permissions'
                : 'Continue'}
          </Text>
          <MaterialCommunityIcons name="arrow-right" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    topProgressWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 18,
      paddingTop: 10,
      gap: 10,
    },
    backIconBtn: {
      padding: 6,
      borderRadius: 999,
    },
    progressTrack: {
      flex: 1,
      height: 6,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      backgroundColor: theme.primary,
      borderRadius: 999,
    },
    stageBody: {
      flex: 1,
      paddingHorizontal: 22,
      justifyContent: 'center',
    },
    centerScreen: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 18,
    },
    eyebrow: {
      color: theme.primary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.8,
      textTransform: 'uppercase',
    },
    heroHeadline: {
      fontSize: 25,
      fontWeight: '800',
      color: theme.textPrimary,
      textAlign: 'center',
      lineHeight: 33,
    },
    radarContainer: {
      width: 288,
      height: 288,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    radarRing: {
      position: 'absolute',
      borderRadius: 999,
      borderWidth: 1,
      borderColor: hexToRgba(theme.primary, 0.22),
    },
    radarSweep: {
      position: 'absolute',
      width: 276,
      height: 276,
      alignItems: 'center',
    },
    radarBeam: {
      width: 3,
      height: 138,
      borderRadius: 999,
      backgroundColor: hexToRgba(theme.primary, 0.45),
    },
    orbitIcon: {
      position: 'absolute',
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    centerMascotRing: {
      width: 118,
      height: 118,
      borderRadius: 59,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1.5,
      borderColor: hexToRgba(theme.primary, 0.35),
      alignItems: 'center',
      justifyContent: 'center',
    },
    centerSpeechBubble: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      paddingHorizontal: 22,
      paddingVertical: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      position: 'relative',
    },
    centerSpeechText: {
      color: theme.textPrimary,
      fontSize: 17,
      fontWeight: '700',
      textAlign: 'center',
      lineHeight: 24,
    },
    bubbleTail: {
      position: 'absolute',
      bottom: -8,
      alignSelf: 'center',
      width: 14,
      height: 14,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRightWidth: 1,
      borderBottomWidth: 1,
      borderColor: theme.cardBorder,
      transform: [{ rotate: '45deg' }],
    },
    quizScreen: {
      flex: 1,
      paddingTop: 18,
      gap: 16,
    },
    coachRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    speechBubble: {
      flex: 1,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    speechText: {
      color: theme.textPrimary,
      fontSize: 15,
      fontWeight: '700',
      lineHeight: 21,
    },
    glassCard: {
      width: '100%',
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 22,
      padding: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 12,
    },
    inputLabel: {
      color: theme.primary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    nameInput: {
      backgroundColor: theme.surfaceElevated ?? theme.surface,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 16,
      fontWeight: '600',
      color: theme.textPrimary,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    inputHint: {
      color: theme.textSecondary,
      fontSize: 12,
      lineHeight: 17,
    },
    optionsList: {
      gap: 10,
      paddingBottom: 16,
    },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderWidth: 1.2,
      borderColor: theme.cardBorder,
    },
    optionCardSelected: {
      borderColor: theme.primary,
      backgroundColor: theme.primarySoft,
    },
    iconCircle: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: theme.surfaceElevated ?? theme.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionTextWrap: {
      flex: 1,
      gap: 2,
    },
    optionTitle: {
      color: theme.textPrimary,
      fontSize: 15,
      fontWeight: '700',
    },
    optionSub: {
      color: theme.textSecondary,
      fontSize: 12.5,
      lineHeight: 18,
    },
    pillRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    pillBtn: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: theme.surfaceElevated ?? theme.surface,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    pillBtnActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    pillText: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    pillTextActive: {
      color: '#FFFFFF',
    },
    mathCallout: {
      paddingTop: 4,
      gap: 2,
    },
    mathBig: {
      fontSize: 28,
      fontWeight: '900',
      color: theme.primary,
    },
    mathSub: {
      fontSize: 13,
      color: theme.textSecondary,
      lineHeight: 18,
    },
    solutionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    solutionMascot: {
      width: 54,
      height: 54,
    },
    solutionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    goalWidgetCard: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.surface,
      borderRadius: 24,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
      padding: 18,
      gap: 12,
      shadowColor: '#000',
      shadowOpacity: 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 3,
    },
    goalWidgetTextCol: {
      flex: 1,
      gap: 6,
    },
    goalWidgetEyebrow: {
      fontSize: 10.5,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: theme.primary,
    },
    goalWidgetValue: {
      fontSize: 30,
      fontWeight: '900',
      color: theme.textPrimary,
      lineHeight: 34,
    },
    goalWidgetUnit: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    goalWidgetSub: {
      fontSize: 12.5,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    goalWidgetBarTrack: {
      width: '100%',
      height: 8,
      borderRadius: 999,
      backgroundColor: theme.bgAlt,
      overflow: 'hidden',
      marginTop: 4,
    },
    goalWidgetBarFill: {
      height: '100%',
      borderRadius: 999,
      backgroundColor: theme.primary,
    },
    goalWidgetMascot: {
      width: 92,
      height: 92,
    },
    showcaseTopTitle: {
      fontSize: 22,
      fontWeight: '800',
      color: theme.textPrimary,
      textAlign: 'center',
    },
    showcaseBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    showcaseCardTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    showcaseDesc: {
      fontSize: 14,
      color: theme.textSecondary,
      lineHeight: 20,
      textAlign: 'left',
    },
    notifStack: {
      width: '100%',
      gap: 10,
    },
    notifCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 18,
      padding: 14,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    notifApp: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    notifMsg: {
      fontSize: 12.5,
      color: theme.textSecondary,
    },
    strictFrame: {
      width: 190,
      height: 190,
      borderRadius: 95,
      backgroundColor: theme.glassSurface ?? theme.card,
      borderWidth: 1.5,
      borderColor: theme.cardBorder,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    },
    strictFrameGlow: {
      borderColor: theme.primary,
    },
    strictImg: {
      width: '100%',
      height: '100%',
    },
    reviewCard: {
      backgroundColor: theme.glassSurface ?? theme.card,
      borderRadius: 20,
      padding: 16,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      gap: 8,
    },
    reviewHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    avatarCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontSize: 12,
      fontWeight: '800',
      color: theme.primary,
    },
    footer: {
      paddingHorizontal: 22,
      paddingBottom: 18,
      paddingTop: 8,
    },
    primaryBtn: {
      height: 52,
      borderRadius: 999,
      backgroundColor: theme.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    primaryBtnDisabled: {
      opacity: 0.45,
    },
    primaryBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
  });
