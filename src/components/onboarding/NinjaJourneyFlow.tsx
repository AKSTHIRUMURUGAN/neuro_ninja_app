import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { NinjaMascotStage, type NinjaStageMode } from '../voice/NinjaMascotStage';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';
import { usePersonalityLanguage } from '../../context/language-context';
import {
  detectDefaultOnboardingLanguage,
  type AppPersonalityLanguage,
} from '../../services/i18n/personality-strings';

const WIDGET_CARD_IMG = require('../../../assets/onboarding/ninja_goal_widget.png');
const STRICT_LOCK_IMG = require('../../../assets/onboarding/strict_lock_dial.png');

export interface OnboardingCalibrationResult {
  examPrep: boolean | null;
  dailyGoalHours: number;
  studySource: string | null;
  painPoints: string[];
}

interface Props {
  onComplete: (result: OnboardingCalibrationResult) => void;
}

const TOTAL_STEPS = 14;

const STUDY_SOURCES = [
  'YouTube',
  'Study apps (PW, Unacademy, Coursera)',
  'Coding / Laptop',
  'College / School',
  'Self-study',
];

const PAIN_POINTS = [
  'YouTube entertainment channels',
  'Scrolling Shorts or Reels',
  'Notifications',
  "Can't start studying",
  'Other',
];

const REVIEWS = [
  {
    name: 'Surya Kumar',
    initials: 'S',
    color: '#785A56',
    text: 'Once you start using it, you get zero distractions. I went from barely 20 mins to 2hr deep focus sessions in two days.',
  },
  {
    name: 'Shraboni Nath',
    initials: 'SN',
    color: '#0EA5E9',
    text: 'NeuroNinja has been a game-changer for me. It keeps me focused and the Ninja coach UI makes consistency effortless.',
  },
  {
    name: 'Pratham',
    initials: 'Pw',
    color: '#0891B2',
    text: 'Completed my first 3-hour study block without touching Reels once. Wish I had installed this earlier!',
  },
  {
    name: 'Tejas Sarode',
    initials: 'T',
    color: '#2563EB',
    text: 'Strict Mode + notification shielding helped me stay locked in during exam prep without feeling overwhelmed.',
  },
];

const MOCK_NOTIFICATIONS = [
  { app: 'WhatsApp', msg: '24 new messages. You are missing out!', icon: 'logo-whatsapp', color: '#22C55E' },
  { app: 'Instagram', msg: 'Maya and 12 others liked your story.', icon: 'logo-instagram', color: '#EC4899' },
  { app: 'YouTube', msg: 'A new video just dropped. Watch now.', icon: 'logo-youtube', color: '#EF4444' },
  { app: 'Snapchat', msg: 'Sofia sent you a Snap.', icon: 'logo-snapchat', color: '#FACC15' },
];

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
  const [examPrep, setExamPrep] = useState<boolean | null>(null);
  const [dailyGoalHours, setDailyGoalHours] = useState<number>(2);
  const [studySource, setStudySource] = useState<string | null>(null);
  const [painPoints, setPainPoints] = useState<string[]>([]);
  const [notifBlockedPhase, setNotifBlockedPhase] = useState(false);
  const [strictGlowPhase, setStrictGlowPhase] = useState(true);

  const [radarSpin] = useState(() => new Animated.Value(0));
  const [fadeAnim] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(radarSpin, {
        toValue: 1,
        duration: 4200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    spinLoop.start();
    return () => spinLoop.stop();
  }, [radarSpin]);

  // Auto-animate 2-phase Notification Shield & Strict Lock showcase
  useEffect(() => {
    if (step === 11) {
      const initT = setTimeout(() => setNotifBlockedPhase(false), 0);
      const t = setInterval(() => setNotifBlockedPhase((v) => !v), 2200);
      return () => {
        clearTimeout(initT);
        clearInterval(t);
      };
    }
    if (step === 12) {
      const initT = setTimeout(() => setStrictGlowPhase(false), 0);
      const t = setTimeout(() => setStrictGlowPhase(true), 650);
      return () => {
        clearTimeout(initT);
        clearTimeout(t);
      };
    }
  }, [step]);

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
    }
    if (step >= TOTAL_STEPS - 1) {
      onComplete({ examPrep, dailyGoalHours, studySource, painPoints });
      return;
    }
    fadeAnim.setValue(0.35);
    setStep((s) => s + 1);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();
  };

  const goBack = () => {
    if (step === 1 && vibePhase === 'vibe') {
      void Haptics.selectionAsync();
      setVibePhase('name');
      return;
    }
    if (step === 1 && vibePhase === 'name') {
      void Haptics.selectionAsync();
      setVibePhase('none');
      return;
    }
    if (step <= 0) return;
    void Haptics.selectionAsync();
    setStep((s) => Math.max(0, s - 1));
  };

  const togglePainPoint = (item: string) => {
    void Haptics.selectionAsync();
    setPainPoints((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const canContinue =
    step === 3
      ? examPrep !== null
      : step === 6
        ? studySource !== null
        : step === 7
          ? painPoints.length > 0
          : true;

  const progressPct =
    step === 3 ? 0.18 : step === 4 ? 0.38 : step === 6 ? 0.62 : step === 7 ? 0.82 : step === 9 ? 1 : 0;

  const radarRotate = radarSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const renderCoachHeader = (prompt: string, mode: NinjaStageMode = 'listening') => (
    <View style={styles.coachRow}>
      <NinjaMascotStage mode={mode} size={60} />
      <View style={styles.coachBubbleRow}>
        <Text style={styles.coachBubbleText}>{prompt}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Progress Bar on Quiz & Social Proof Steps */}
      {(step === 3 || step === 4 || step === 6 || step === 7 || step === 9) && (
        <View style={styles.topProgressWrap}>
          <TouchableOpacity onPress={goBack} style={styles.backIconBtn}>
            <Ionicons name="chevron-back" size={20} color="#94A3B8" />
          </TouchableOpacity>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct * 100}%` }]} />
          </View>
        </View>
      )}

      <Animated.View style={[styles.stageBody, { opacity: fadeAnim }]}>
        {/* STEP 0: HERO RADAR SPLASH */}
        {step === 0 && (
          <View style={styles.centerScreen}>
            <Text style={{ color: '#00E699', fontSize: 12, fontWeight: '900', letterSpacing: 2.4 }}>
              NEURONINJA
            </Text>
            <Text style={styles.heroHeadline}>
              <Text style={{ color: '#00E699' }}>Block distractions</Text> and{'\n'}
              master focus with NeuroNinja
            </Text>

            <View style={styles.radarContainer}>
              <View style={[styles.radarRing, { width: 280, height: 280 }]} />
              <View style={[styles.radarRing, { width: 210, height: 210 }]} />
              <View style={[styles.radarRing, { width: 140, height: 140 }]} />

              <Animated.View style={[styles.radarSweep, { transform: [{ rotate: radarRotate }] }]}>
                <View style={styles.radarBeam} />
              </Animated.View>

              {/* Floating Distraction App Nodes */}
              <View style={[styles.radarNode, { top: 48, left: 26, backgroundColor: '#E1306C' }]}>
                <Ionicons name="logo-instagram" size={20} color="#FFF" />
              </View>
              <View style={[styles.radarNode, { bottom: 42, left: 54, backgroundColor: '#1877F2' }]}>
                <Ionicons name="logo-facebook" size={20} color="#FFF" />
              </View>
              <View style={[styles.radarNode, { bottom: 56, right: 44, backgroundColor: '#FF4500' }]}>
                <Ionicons name="logo-reddit" size={20} color="#FFF" />
              </View>
              <View style={[styles.radarNode, { top: 68, right: 26, backgroundColor: '#1E293B' }]}>
                <Ionicons name="logo-youtube" size={20} color="#EF4444" />
              </View>
              <View style={[styles.radarNode, { top: 18, right: 92, backgroundColor: '#0F172A' }]}>
                <Text style={{ color: '#94A3B8', fontWeight: '900', fontSize: 14 }}>𝕏</Text>
              </View>

              <View style={styles.radarCenter}>
                <NinjaMascotStage mode="idle" size={64} />
              </View>
            </View>

            <Text style={styles.privacyFootnote}>
              100% On-Device Privacy · Built for Deep Focus
            </Text>
          </View>
        )}

        {/* STEP 1: MEET KAGE / NAME / CHOOSE YOUR VIBE */}
        {step === 1 && vibePhase === 'none' && (
          <View style={styles.centerScreen}>
            <View style={styles.centerSpeechBubble}>
              <Text style={styles.centerSpeechText}>
                Hi! I&apos;m <Text style={{ color: '#00E699', fontWeight: '900' }}>Kage</Text>. 👋{'\n'}
                Your NeuroNinja focus coach!
              </Text>
              <View style={styles.bubbleTail} />
            </View>
            <NinjaMascotStage mode="speaking" size={112} />
          </View>
        )}

        {step === 1 && vibePhase === 'name' && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('What should Kage call you?', 'speaking')}
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Enter your name (e.g. Arjun)"
              placeholderTextColor={theme.textMuted}
              autoFocus
              style={{
                backgroundColor: theme.surface,
                borderRadius: 18,
                borderWidth: 1.5,
                borderColor: theme.cardBorder,
                paddingHorizontal: 18,
                height: 56,
                fontSize: 16,
                fontWeight: '700',
                color: theme.textPrimary,
                marginTop: 12,
              }}
            />
          </View>
        )}

        {step === 1 && vibePhase === 'vibe' && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('Choose your vibe', 'speaking')}
            <View style={styles.optionList}>
              {(
                [
                  {
                    id: 'en',
                    title: 'English',
                    bubble: 'Tell me, what should I add?',
                  },
                  {
                    id: 'tanglish',
                    title: 'Tanglish',
                    bubble: 'Sollu bro, enna add pannanum?',
                  },
                  {
                    id: 'ta',
                    title: 'Tamil',
                    bubble: 'சொல்லுங்க, என்ன add பண்ணனும்?',
                  },
                ] as const
              ).map((opt) => {
                const selected = selectedVibe === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.optionCard, selected && styles.optionCardSelected]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSelectedVibe(opt.id);
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.optionText}>{opt.title}</Text>
                      <Text style={{ fontSize: 13, color: theme.textSecondary, marginTop: 4 }}>
                        &ldquo;{opt.bubble}&rdquo;
                      </Text>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? theme.primary : theme.textMuted}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* STEP 2: CALIBRATION INTRO */}
        {step === 2 && (
          <View style={styles.centerScreen}>
            <View style={styles.centerSpeechBubble}>
              <Text style={styles.centerSpeechText}>
                Let&apos;s answer a few quick questions{'\n'}before we focus!
              </Text>
              <View style={styles.bubbleTail} />
            </View>
            <NinjaMascotStage mode="idle" size={112} />
          </View>
        )}

        {/* STEP 3: QUIZ 1 — EXAMS */}
        {step === 3 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('Are you preparing for any exams or a big goal?', 'listening')}
            <View style={styles.optionList}>
              {[
                { label: 'Yes', val: true },
                { label: 'No', val: false },
              ].map((opt) => {
                const selected = examPrep === opt.val;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    style={[styles.optionCard, selected && styles.optionCardSelected]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setExamPrep(opt.val);
                    }}
                  >
                    <Text style={styles.optionText}>{opt.label}</Text>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? '#00E699' : '#475569'}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* STEP 4: QUIZ 2 — DAILY FOCUS GOAL */}
        {step === 4 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader("What's your daily focus goal?", 'listening')}
            <View style={styles.optionList}>
              {[2, 4, 6, 8].map((hrs) => {
                const selected = dailyGoalHours === hrs;
                return (
                  <TouchableOpacity
                    key={hrs}
                    style={[styles.optionCard, selected && styles.optionCardSelected]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setDailyGoalHours(hrs);
                    }}
                  >
                    <Text style={styles.optionText}>{hrs} hr</Text>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? '#00E699' : '#475569'}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* STEP 5: WIDGET / GOAL TRACKER PREVIEW */}
        {step === 5 && (
          <View style={styles.centerScreen}>
            <View style={styles.phoneFrameMock}>
              <View style={styles.widgetPreviewCard}>
                <Image source={WIDGET_CARD_IMG} style={styles.widgetBgImg} resizeMode="cover" />
                <View style={styles.widgetOverlay}>
                  <View style={styles.widgetRing}>
                    <Text style={styles.widgetRingMain}>{Math.max(1, Math.round(dailyGoalHours * 0.6))}h</Text>
                    <Text style={styles.widgetRingSub}>of {dailyGoalHours}h</Text>
                  </View>
                  <Text style={styles.widgetHalfway}>Halfway!</Text>
                </View>
              </View>
            </View>
            <Text style={styles.featureTitle}>
              Keep track of your goal on{'\n'}your home screen
            </Text>
          </View>
        )}

        {/* STEP 6: QUIZ 3 — STUDY SOURCE */}
        {step === 6 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('Where do you usually study or work?', 'listening')}
            <ScrollView contentContainerStyle={styles.optionList} showsVerticalScrollIndicator={false}>
              {STUDY_SOURCES.map((src) => {
                const selected = studySource === src;
                return (
                  <TouchableOpacity
                    key={src}
                    style={[styles.optionCard, selected && styles.optionCardSelected]}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setStudySource(src);
                    }}
                  >
                    <Text style={[styles.optionText, { flex: 1 }]}>{src}</Text>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? '#00E699' : '#475569'}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* STEP 7: QUIZ 4 — PAIN POINTS */}
        {step === 7 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('What problems are you facing while studying?', 'thinking')}
            <ScrollView contentContainerStyle={styles.optionList} showsVerticalScrollIndicator={false}>
              {PAIN_POINTS.map((item) => {
                const selected = painPoints.includes(item);
                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.optionCard, selected && styles.optionCardSelected]}
                    onPress={() => togglePainPoint(item)}
                  >
                    <Text style={[styles.optionText, { flex: 1 }]}>{item}</Text>
                    <Ionicons
                      name={selected ? 'checkbox' : 'ellipse-outline'}
                      size={22}
                      color={selected ? '#00E699' : '#475569'}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* STEP 8: EMPATHY STAT */}
        {step === 8 && (
          <View style={styles.centerScreen}>
            <View style={styles.centerSpeechBubble}>
              <Text style={styles.centerSpeechText}>
                We&apos;ve seen these exact same{'\n'}problems in thousands of students &amp; builders
              </Text>
              <View style={styles.bubbleTail} />
            </View>
            <NinjaMascotStage mode="speaking" size={112} />
          </View>
        )}

        {/* STEP 9: TESTIMONIALS WALL */}
        {step === 9 && (
          <View style={styles.quizScreen}>
            {renderCoachHeader('NeuroNinja fixes all your distractions', 'celebrate')}
            <ScrollView contentContainerStyle={styles.reviewList} showsVerticalScrollIndicator={false}>
              {REVIEWS.map((r) => (
                <View key={r.name} style={styles.reviewCard}>
                  <View style={styles.reviewTop}>
                    <View style={[styles.reviewAvatar, { backgroundColor: r.color }]}>
                      <Text style={styles.reviewAvatarText}>{r.initials}</Text>
                    </View>
                    <Text style={styles.reviewName}>{r.name}</Text>
                    <View style={{ flexDirection: 'row', gap: 2 }}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Ionicons key={s} name="star" size={13} color="#F59E0B" />
                      ))}
                    </View>
                  </View>
                  <Text style={styles.reviewText}>{r.text}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* STEP 10: SHORTS & REELS BLOCKER SHOWCASE */}
        {step === 10 && (
          <View style={styles.centerScreen}>
            <Text style={styles.showcaseTopTitle}>Scrolling while studying?</Text>
            <Text style={styles.showcaseTopGreen}>NeuroNinja blocks Shorts &amp; Reels</Text>

            <View style={styles.phoneFrameTall}>
              <View style={styles.reelsPill}>
                <Text style={styles.reelsPillText}>REELS</Text>
              </View>
              <View style={styles.reelsIconWrap}>
                <Ionicons name="logo-instagram" size={44} color="#EC4899" />
                <View style={styles.lockBadge}>
                  <Ionicons name="lock-closed" size={14} color="#FFF" />
                </View>
              </View>
              <Text style={styles.phoneInnerTitle}>Instagram Reels{'\n'}are blocked!</Text>
              <Text style={styles.phoneInnerSub}>YouTube Shorts &amp; Reels stay sealed during focus.</Text>
            </View>
          </View>
        )}

        {/* STEP 11: 2-PHASE NOTIFICATION SHIELD SHOWCASE */}
        {step === 11 && (
          <View style={styles.centerScreen}>
            <Text style={styles.showcaseTopTitle}>Notifications distract you.</Text>
            <Text style={styles.showcaseTopGreen}>NeuroNinja blocks them while you study</Text>

            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setNotifBlockedPhase((v) => !v)}
              style={styles.phoneFrameTall}
            >
              {!notifBlockedPhase ? (
                <View style={{ width: '100%', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.lockClock}>9:41</Text>
                  {MOCK_NOTIFICATIONS.map((n) => (
                    <View key={n.app} style={styles.mockNotifCard}>
                      <Ionicons name={n.icon as any} size={20} color={n.color} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.mockNotifApp}>{n.app}</Text>
                        <Text style={styles.mockNotifMsg} numberOfLines={1}>{n.msg}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.notifShieldActive}>
                  <View style={styles.shieldBellCircle}>
                    <MaterialCommunityIcons name="bell-off" size={38} color="#00E699" />
                  </View>
                  <Text style={styles.phoneInnerTitle}>Notifications are blocked.</Text>
                  <Text style={styles.phoneInnerSub}>You can focus better now.</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 12: STRICT MODE PADLOCK SHOWCASE */}
        {step === 12 && (
          <View style={styles.centerScreen}>
            <Text style={styles.showcaseTopTitle}>Quitting before study time?</Text>
            <Text style={styles.showcaseTopGreen}>Strict Mode won&apos;t allow it</Text>

            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setStrictGlowPhase((v) => !v)}
              style={styles.lockShowcaseWrap}
            >
              <Image source={STRICT_LOCK_IMG} style={styles.strictLockImg} resizeMode="contain" />
              {strictGlowPhase && (
                <View style={styles.strictDialOverlay}>
                  <Text style={styles.strictDialKicker}>Focus time</Text>
                  <Text style={styles.strictDialTimer}>02:00:00</Text>
                  <Text style={styles.strictDialSub}>Strict mode on</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}
        {/* STEP 13: YOUTUBE STUDY MODE SHOWCASE */}
        {step === 13 && (
          <View style={styles.centerScreen}>
            <Text style={styles.showcaseTopTitle}>Studying on YouTube?</Text>
            <Text style={styles.showcaseTopGreen}>We block distracting channels</Text>

            <View style={styles.ytShowcaseCard}>
              <View style={styles.ytThumbHeader}>
                <Text style={styles.ytFormulaTitle}>Basic Formulae · Lecture 04</Text>
                <View style={styles.ytPlayBadge}>
                  <Ionicons name="play" size={14} color="#070A11" />
                </View>
              </View>
              <Text style={styles.ytFormulaMath}>∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + C</Text>
              <Text style={styles.ytFormulaSub}>Zero Shorts · Zero Sidebar Recommendations</Text>
            </View>

            <View style={styles.ytStudyPill}>
              <Text style={styles.ytStudyPillText}>YouTube Study Mode is on</Text>
              <View style={styles.ytGradCap}>
                <Ionicons name="school" size={16} color="#070A11" />
              </View>
            </View>
          </View>
        )}
      </Animated.View>

      {/* Bottom Primary CTA */}
      <View style={styles.bottomFooter}>
        <TouchableOpacity
          style={[styles.primaryBtn, !canContinue && styles.primaryBtnDisabled]}
          disabled={!canContinue}
          onPress={goNext}
          activeOpacity={0.85}
        >
          <Text style={[styles.primaryBtnText, !canContinue && { color: '#64748B' }]}>
            {step === 0
              ? 'Get Started'
              : step === 5
                ? 'Set Daily Focus Goal'
                : step === TOTAL_STEPS - 1
                  ? 'Continue to Permissions'
                  : 'Continue'}
          </Text>
        </TouchableOpacity>

        {step === 5 && (
          <TouchableOpacity onPress={goNext} style={styles.skipBtn}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.bg },
  topProgressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 10,
  },
  backIconBtn: { padding: 4 },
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
    gap: 20,
  },
  heroHeadline: {
    fontSize: 25,
    fontWeight: '900',
    color: theme.textPrimary,
    textAlign: 'center',
    lineHeight: 33,
  },
  radarContainer: {
    width: 290,
    height: 290,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  radarRing: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.22)',
  },
  radarSweep: {
    position: 'absolute',
    width: 280,
    height: 280,
    alignItems: 'center',
  },
  radarBeam: {
    width: 3,
    height: 140,
    backgroundColor: 'rgba(0, 230, 153, 0.65)',
    borderRadius: 999,
    shadowColor: theme.primary,
    shadowOpacity: 0.9,
    shadowRadius: 10,
  },
  radarNode: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  radarCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyFootnote: {
    fontSize: 12,
    color: theme.textMuted,
    fontWeight: '700',
  },
  centerSpeechBubble: {
    backgroundColor: theme.surface,
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 18,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    maxWidth: 310,
    alignItems: 'center',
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
    width: 14,
    height: 14,
    backgroundColor: theme.surface,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: theme.cardBorder,
    transform: [{ rotate: '45deg' }],
  },
  quizScreen: {
    flex: 1,
    paddingTop: 22,
    gap: 18,
  },
  coachRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  coachBubbleRow: {
    flex: 1,
    backgroundColor: theme.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  coachBubbleText: {
    color: theme.textPrimary,
    fontSize: 15.5,
    fontWeight: '700',
    lineHeight: 21,
  },
  optionList: { gap: 10, paddingBottom: 16 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 17,
    borderWidth: 1.5,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  optionCardSelected: {
    borderColor: theme.primary,
    backgroundColor: 'rgba(0, 230, 153, 0.1)',
  },
  optionText: {
    color: theme.textPrimary,
    fontSize: 15.5,
    fontWeight: '700',
  },
  phoneFrameMock: {
    width: 260,
    height: 290,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: theme.cardBorder,
    backgroundColor: theme.tabBarBg,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  widgetPreviewCard: {
    width: 215,
    height: 215,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.primaryGlow,
    position: 'relative',
  },
  widgetBgImg: { width: '100%', height: '100%' },
  widgetOverlay: {
    position: 'absolute',
    inset: 0,
    padding: 14,
    justifyContent: 'space-between',
  },
  widgetRing: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 6,
    borderColor: theme.primary,
    backgroundColor: 'rgba(7, 10, 17, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  widgetRingMain: { color: theme.textPrimary, fontSize: 20, fontWeight: '900' },
  widgetRingSub: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  widgetHalfway: { color: theme.textPrimary, fontSize: 15, fontWeight: '900' },
  featureTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: theme.textPrimary,
    textAlign: 'center',
    lineHeight: 30,
  },
  reviewList: { gap: 12, paddingBottom: 20 },
  reviewCard: {
    backgroundColor: theme.glassSurface ?? theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    gap: 8,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  reviewTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reviewAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewAvatarText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  reviewName: { flex: 1, color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' },
  reviewText: { color: theme.textSecondary, fontSize: 12.5, lineHeight: 18 },
  showcaseTopTitle: {
    color: theme.textPrimary,
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
  },
  showcaseTopGreen: {
    color: theme.primary,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: -14,
  },
  phoneFrameTall: {
    width: 264,
    height: 350,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: theme.cardBorder,
    backgroundColor: theme.tabBarBg,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  reelsPill: {
    backgroundColor: theme.primary,
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 999,
  },
  reelsPillText: { color: theme.bg, fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  reelsIconWrap: {
    width: 82,
    height: 82,
    borderRadius: 22,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  lockBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: theme.warning,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneInnerTitle: {
    color: theme.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  phoneInnerSub: {
    color: theme.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  lockClock: { color: theme.textPrimary, fontSize: 34, fontWeight: '900', marginBottom: 4 },
  mockNotifCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 10,
    borderWidth: 1,
    borderColor: '#26354F',
  },
  mockNotifApp: { color: theme.textPrimary, fontSize: 12, fontWeight: '800' },
  mockNotifMsg: { color: theme.textSecondary, fontSize: 10.5 },
  notifShieldActive: { alignItems: 'center', gap: 12, paddingHorizontal: 10 },
  shieldBellCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: theme.primarySoft,
    borderWidth: 1.5,
    borderColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockShowcaseWrap: {
    width: 280,
    height: 280,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  strictLockImg: { width: 270, height: 270 },
  strictDialOverlay: {
    position: 'absolute',
    top: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  strictDialKicker: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  strictDialTimer: { color: theme.textPrimary, fontSize: 28, fontWeight: '900', letterSpacing: 1 },
  strictDialSub: { color: theme.primary, fontSize: 11, fontWeight: '800', marginTop: 2 },
  ytShowcaseCard: {
    width: 268,
    borderRadius: 20,
    backgroundColor: theme.glassSurface ?? theme.card,
    borderWidth: 1.5,
    borderColor: theme.primaryGlow,
    padding: 18,
    gap: 10,
    shadowColor: theme.primary,
    shadowOpacity: 0.25,
    shadowRadius: 18,
  },
  ytThumbHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ytFormulaTitle: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  ytPlayBadge: {
    width: 32,
    height: 22,
    borderRadius: 6,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ytFormulaMath: { color: theme.textPrimary, fontSize: 18, fontWeight: '800', paddingVertical: 8 },
  ytFormulaSub: { color: theme.primary, fontSize: 11, fontWeight: '700' },
  ytStudyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.primary,
    borderRadius: 999,
    paddingLeft: 18,
    paddingRight: 6,
    paddingVertical: 6,
  },
  ytStudyPillText: { color: theme.bg, fontSize: 14, fontWeight: '900' },
  ytGradCap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomFooter: {
    paddingHorizontal: 22,
    paddingBottom: 22,
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: theme.textPrimary,
    borderRadius: 999,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: {
    backgroundColor: theme.cardBorder,
  },
  primaryBtnText: {
    color: theme.bg,
    fontSize: 16,
    fontWeight: '900',
  },
  skipBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  skipText: {
    color: theme.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
});
