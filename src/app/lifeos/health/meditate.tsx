import React, { useCallback, useEffect, useState } from 'react';
import { LifeOSMascotChatFab } from '../../../components/lifeos/LifeOSMascotChatFab';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { CozyScreenBackdrop } from '../../../components/ui/CozyScreenBackdrop';
import { CozyGlassCard } from '../../../components/ui/CozyGlassKit';
import { MIND_COURSES, type MindCourse } from '../../../services/health/mind-catalog';
import {
  completeCourseDay,
  getCompletedCourseDays,
  recordMindSession,
} from '../../../services/health/mind-engine';
import { resolveMascotSource } from '../../../constants/mascots';
import { hexToRgba, type NinjaThemeTokens } from '../../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../../context/theme-context';

const QUICK_DURATIONS = [60, 180, 300, 600, 900];

export default function MeditateCoursesScreen() {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();

  const [completedMap, setCompletedMap] = useState<Record<string, number[]>>({});
  const [selectedDuration, setSelectedDuration] = useState(180);
  const [remaining, setRemaining] = useState(180);
  const [running, setRunning] = useState(false);
  const [activeCourse, setActiveCourse] = useState<MindCourse | null>(null);
  const [activeDay, setActiveDay] = useState<number>(1);
  const [justFinished, setJustFinished] = useState(false);

  const loadProgress = useCallback(() => {
    void getCompletedCourseDays().then(setCompletedMap);
  }, []);

  useFocusEffect(loadProgress);

  useEffect(() => {
    if (!running || remaining <= 0) return;
    const t = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setJustFinished(true);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          void (async () => {
            if (activeCourse) {
              await completeCourseDay(activeCourse.id, activeDay);
              await recordMindSession({
                kind: activeCourse.id === 'nsdr_rest' ? 'nsdr' : 'meditate',
                patternOrTrack: `${activeCourse.title} · Day ${activeDay}`,
                durationSec: activeCourse.durationMin * 60,
                postFeel: 'lighter',
              });
              loadProgress();
            } else {
              await recordMindSession({
                kind: 'meditate',
                patternOrTrack: `Quiet Reset (${Math.round(selectedDuration / 60)}m)`,
                durationSec: selectedDuration,
                postFeel: 'lighter',
              });
            }
          })();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, remaining, activeCourse, activeDay, selectedDuration, loadProgress]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const startCourseDay = (course: MindCourse) => {
    const done = completedMap[course.id] ?? [];
    const nextDay = course.steps.find((s) => !done.includes(s.day))?.day ?? 1;
    void Haptics.selectionAsync();
    setActiveCourse(course);
    setActiveDay(nextDay);
    setSelectedDuration(course.durationMin * 60);
    setRemaining(course.durationMin * 60);
    setJustFinished(false);
    setRunning(true);
  };

  const activeStep = activeCourse?.steps.find((s) => s.day === activeDay);
  const accent = activeCourse?.color ?? '#818CF8';

  return (
    <SafeAreaView style={styles.safeArea}>
      <CozyScreenBackdrop moduleColor={accent} />

      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>GUIDED PRACTICE</Text>
          <Text style={styles.headerTitle}>Mind Courses & NSDR</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Timer Card */}
        <CozyGlassCard moduleColor={accent} style={styles.timerCard}>
          <View style={[styles.mascotWrap, { backgroundColor: hexToRgba(accent, 0.16) }]}>
            <Image
              source={resolveMascotSource(running ? 'meditating' : justFinished ? 'relieved' : 'dreaming', 74)}
              style={styles.mascot}
              contentFit="contain"
            />
          </View>

          {activeCourse && activeStep ? (
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Text style={[styles.courseTag, { color: accent }]}>
                {activeCourse.title} · Day {activeDay}
              </Text>
              <Text style={styles.stepTitle}>{activeStep.title}</Text>
              <Text style={styles.stepCue}>{activeStep.cue}</Text>
            </View>
          ) : (
            <Text style={styles.stepTitle}>Quiet Reset Timer</Text>
          )}

          <Text style={[styles.timerDigits, { color: accent }]}>
            {formatTimer(remaining)}
          </Text>

          {!activeCourse && (
            <View style={styles.durRow}>
              {QUICK_DURATIONS.map((d) => (
                <TouchableOpacity
                  key={d}
                  style={[
                    styles.durChip,
                    selectedDuration === d && {
                      borderColor: accent,
                      backgroundColor: hexToRgba(accent, 0.2),
                    },
                  ]}
                  onPress={() => {
                    setRunning(false);
                    setJustFinished(false);
                    setSelectedDuration(d);
                    setRemaining(d);
                  }}
                >
                  <Text style={styles.durText}>{Math.round(d / 60)}m</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: accent }]}
              onPress={() => {
                void Haptics.selectionAsync();
                if (remaining === 0) {
                  setRemaining(selectedDuration);
                  setJustFinished(false);
                }
                setRunning((r) => !r);
              }}
            >
              <Ionicons name={running ? 'pause' : 'play'} size={18} color="#0A1410" />
              <Text style={styles.primaryBtnText}>
                {running ? 'Pause' : justFinished ? 'Restart' : 'Begin'}
              </Text>
            </TouchableOpacity>
            {activeCourse && (
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={() => {
                  setRunning(false);
                  setActiveCourse(null);
                  setRemaining(selectedDuration);
                }}
              >
                <Text style={styles.clearText}>Free Timer</Text>
              </TouchableOpacity>
            )}
          </View>
        </CozyGlassCard>

        {/* Curated Micro-Courses */}
        <Text style={styles.sectionTitle}>Structured Micro-Tracks</Text>
        <View style={styles.courseList}>
          {MIND_COURSES.map((course) => {
            const doneDays = completedMap[course.id] ?? [];
            const pct = Math.min(100, Math.round((doneDays.length / course.totalDays) * 100));
            return (
              <TouchableOpacity
                key={course.id}
                activeOpacity={0.85}
                style={[
                  styles.courseCard,
                  {
                    backgroundColor: theme.glassSurface ?? theme.card,
                    borderColor: theme.cardBorder,
                  },
                ]}
                onPress={() => startCourseDay(course)}
              >
                <View style={[styles.courseIcon, { backgroundColor: hexToRgba(course.color, 0.18) }]}>
                  <Ionicons name={course.icon as any} size={22} color={course.color} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.courseTitle}>{course.title}</Text>
                  <Text style={styles.courseSub}>
                    {course.subtitle} · {course.durationMin}m/day
                  </Text>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${pct}%`, backgroundColor: course.color },
                      ]}
                    />
                  </View>
                </View>
                <Text style={[styles.progressLabel, { color: course.color }]}>
                  {doneDays.length}/{course.totalDays}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
      <LifeOSMascotChatFab buddy="amaidhi" domain="Meditation" />
    </SafeAreaView>
  );
}

const createStyles = (theme: NinjaThemeTokens) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.bg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 10,
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
      borderWidth: 1,
      borderColor: theme.cardBorder,
    },
    kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, color: theme.textMuted },
    headerTitle: { fontSize: 20, fontWeight: '800', color: theme.textPrimary },
    scroll: { paddingHorizontal: 16, paddingBottom: 40, gap: 14 },
    timerCard: { padding: 20, alignItems: 'center', gap: 12 },
    mascotWrap: {
      width: 86,
      height: 86,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mascot: { width: 74, height: 74 },
    courseTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
    stepTitle: { fontSize: 18, fontWeight: '800', color: theme.textPrimary, textAlign: 'center' },
    stepCue: { fontSize: 13.5, lineHeight: 19, color: theme.textSecondary, textAlign: 'center', paddingHorizontal: 8 },
    timerDigits: { fontSize: 44, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
    durRow: { flexDirection: 'row', gap: 8 },
    durChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
    },
    durText: { fontSize: 12, fontWeight: '700', color: theme.textPrimary },
    btnRow: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 14,
      borderRadius: 18,
    },
    primaryBtnText: { fontSize: 14.5, fontWeight: '800', color: '#0A1410' },
    clearBtn: {
      paddingHorizontal: 16,
      justifyContent: 'center',
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.cardBorder,
      backgroundColor: theme.glassChipBg ?? theme.surfaceElevated,
    },
    clearText: { fontSize: 13, fontWeight: '700', color: theme.textSecondary },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary, marginTop: 2 },
    courseList: { gap: 10 },
    courseCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 22,
      borderWidth: 1.2,
    },
    courseIcon: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    courseTitle: { fontSize: 15, fontWeight: '800', color: theme.textPrimary },
    courseSub: { fontSize: 12, color: theme.textSecondary },
    progressTrack: {
      height: 5,
      borderRadius: 999,
      backgroundColor: theme.cardBorder,
      overflow: 'hidden',
      marginTop: 4,
    },
    progressFill: { height: '100%', borderRadius: 999 },
    progressLabel: { fontSize: 12.5, fontWeight: '800' },
  });
