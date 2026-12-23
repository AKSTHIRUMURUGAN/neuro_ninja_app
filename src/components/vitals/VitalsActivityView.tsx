import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { EXERCISE_LIBRARY } from '../../services/health/indian-foods-data';
import {
  deleteWorkout,
  getBodyMonthlyComparison,
  getDailySteps,
  getVitalReadings,
  getWorkouts,
  saveDailySteps,
  saveVitalReading,
  saveWorkout,
} from '../../services/health/vitals-service';
import { startLiveStepTracker } from '../../services/health/step-tracker-service';
import type { HealthWorkout, VitalReading, WorkoutType } from '../../services/health/vitals-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const WORKOUT_TYPES: { id: WorkoutType; label: string }[] = [
  { id: 'walking', label: 'Walking' },
  { id: 'running', label: 'Running' },
  { id: 'gym', label: 'Gym / Strength' },
  { id: 'bodyweight', label: 'Bodyweight' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'hiit', label: 'HIIT' },
  { id: 'cycling', label: 'Cycling' },
  { id: 'sports', label: 'Sports' },
  { id: 'custom', label: 'Custom' },
];

export function VitalsActivityView() {
  const styles = useThemedStyles(createStyles);
  const [steps, setSteps] = useState(0);
  const [stepGoal, setStepGoal] = useState(8000);
  const [liveWalking, setLiveWalking] = useState(false);
  const [walkSessionSteps, setWalkSessionSteps] = useState(0);
  const [pedometerStatus, setPedometerStatus] = useState<string>('Tap Start Live Walk to enable pedometer');
  const stopPedometerRef = React.useRef<(() => void) | null>(null);
  const [workouts, setWorkouts] = useState<HealthWorkout[]>([]);
  const [measurements, setMeasurements] = useState<VitalReading[]>([]);
  const [monthlyComp, setMonthlyComp] = useState<{ currentAvgWaist?: number; prevAvgWaist?: number; currentAvgBf?: number } | null>(null);
  const [exFilter, setExFilter] = useState<'All' | 'Home' | 'Gym'>('All');
  const [restDays, setRestDays] = useState<string[]>(['Sun']);
  const [warmupDone, setWarmupDone] = useState(false);
  const [cooldownDone, setCooldownDone] = useState(false);

  // Rest timer
  const [restSeconds, setRestSeconds] = useState(0);

  // Workout modal
  const [showAddWorkout, setShowAddWorkout] = useState(false);
  const [wkType, setWkType] = useState<WorkoutType>('walking');
  const [wkTitle, setWkTitle] = useState('');
  const [wkDuration, setWkDuration] = useState('30');
  const [wkRpe, setWkRpe] = useState('5');
  const [wkExercise, setWkExercise] = useState('');
  const [wkSets, setWkSets] = useState('3');
  const [wkReps, setWkReps] = useState('12');
  const [wkWeight, setWkWeight] = useState('0');

  // Body measurement modal
  const [showMeasureModal, setShowMeasureModal] = useState(false);
  const [waistInput, setWaistInput] = useState('');
  const [hipInput, setHipInput] = useState('');
  const [fatInput, setFatInput] = useState('');
  const [muscleInput, setMuscleInput] = useState('');

  const refresh = async () => {
    const [st, wks, meas, mc] = await Promise.all([
      getDailySteps(),
      getWorkouts(20),
      getVitalReadings('weight_extra'),
      getBodyMonthlyComparison(),
    ]);
    setSteps(st.steps);
    setStepGoal(st.goalSteps);
    setWorkouts(wks);
    setMeasurements(meas);
    setMonthlyComp(mc);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const [st, wks, meas, mc] = await Promise.all([
        getDailySteps(),
        getWorkouts(20),
        getVitalReadings('weight_extra'),
        getBodyMonthlyComparison(),
      ]);
      if (!active) return;
      setSteps(st.steps);
      setStepGoal(st.goalSteps);
      setWorkouts(wks);
      setMeasurements(meas);
      setMonthlyComp(mc);
    })();
    return () => {
      active = false;
      stopPedometerRef.current?.();
      stopPedometerRef.current = null;
    };
  }, []);

  const toggleLiveWalk = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (liveWalking) {
      stopPedometerRef.current?.();
      stopPedometerRef.current = null;
      setLiveWalking(false);
      setPedometerStatus('Walk paused • Steps saved locally');
      return;
    }
    const cur = await getDailySteps();
    setSteps(cur.steps);
    setWalkSessionSteps(0);
    setPedometerStatus('Starting step sensor...');

    const tracker = await startLiveStepTracker((delta, source) => {
      setWalkSessionSteps((w) => w + delta);
      setSteps((prev) => {
        const next = prev + delta;
        const today = new Date();
        const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        void saveDailySteps(next, stepGoal, undefined, dateStr, source);
        return next;
      });
    });

    setPedometerStatus(tracker.statusText);
    if (tracker.mode === 'pedometer' || tracker.mode === 'accelerometer') {
      setLiveWalking(true);
      stopPedometerRef.current = tracker.stop;
    } else {
      setLiveWalking(false);
      stopPedometerRef.current = null;
    }
  };

  useEffect(() => {
    if (restSeconds <= 0) return;
    const t = setTimeout(() => setRestSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [restSeconds]);

  const handleSaveWorkout = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveWorkout({
      type: wkType,
      title: wkTitle.trim() || `${wkType.toUpperCase()} Session`,
      durationMin: Number(wkDuration) || 30,
      rpeFatigue: Math.min(10, Math.max(1, Number(wkRpe) || 5)),
      sets: wkExercise.trim()
        ? [
            {
              exercise: wkExercise.trim(),
              sets: Number(wkSets) || 3,
              reps: Number(wkReps) || 12,
              weightKg: Number(wkWeight) || 0,
            },
          ]
        : undefined,
    });
    setWkTitle('');
    setWkExercise('');
    setShowAddWorkout(false);
    await refresh();
  };

  const handleSaveMeasurements = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await saveVitalReading({
      kind: 'weight_extra',
      valuePrimary: Number(waistInput) || 0,
      unit: 'cm',
      waistCm: Number(waistInput) || undefined,
      hipCm: Number(hipInput) || undefined,
      bodyFatPct: Number(fatInput) || undefined,
      muscleMassKg: Number(muscleInput) || undefined,
    });
    setWaistInput('');
    setHipInput('');
    setFatInput('');
    setMuscleInput('');
    setShowMeasureModal(false);
    await refresh();
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Steps Tracker */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>DAILY STEPS &amp; MOVEMENT</Text>
          <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '800' }}>
            {Math.round(steps * 0.00076 * 10) / 10} km
          </Text>
        </View>
        <Text style={styles.bigNum}>
          {steps.toLocaleString()} <Text style={styles.goalSub}>/ {stepGoal.toLocaleString()} steps</Text>
        </Text>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#1E293B', marginTop: 8, overflow: 'hidden' }}>
          <View
            style={{
              height: '100%',
              width: `${Math.min(100, Math.round((steps / Math.max(1, stepGoal)) * 100))}%`,
              backgroundColor: '#10B981',
            }}
          />
        </View>
        <TouchableOpacity
          style={{
            marginTop: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingVertical: 11,
            borderRadius: 12,
            backgroundColor: liveWalking ? '#EF4444' : '#10B981',
          }}
          onPress={() => void toggleLiveWalk()}
        >
          <MaterialCommunityIcons name={liveWalking ? 'stop-circle-outline' : 'walk'} size={18} color={liveWalking ? '#FFFFFF' : '#070A11'} />
          <Text style={{ color: liveWalking ? '#FFFFFF' : '#070A11', fontSize: 13, fontWeight: '800' }}>
            {liveWalking ? `Stop Live Walk (+${walkSessionSteps} steps)` : 'Turn ON Pedometer & Start Walk'}
          </Text>
        </TouchableOpacity>
        <Text style={{ color: '#94A3B8', fontSize: 11, marginTop: 6 }}>{pedometerStatus}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {[1000, 2500, 5000].map((add) => (
            <TouchableOpacity
              key={add}
              style={styles.quickAddBtn}
              onPress={async () => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                await saveDailySteps(steps + add);
                await refresh();
              }}
            >
              <Text style={styles.quickAddText}>+{add.toLocaleString()}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Built-in Rest Timer */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>WORKOUT REST TIMER</Text>
          <Text style={{ color: restSeconds > 0 ? '#F59E0B' : '#64748B', fontSize: 15, fontWeight: '900' }}>
            {restSeconds > 0 ? `${restSeconds}s` : 'Ready'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[30, 60, 90].map((sec) => (
            <TouchableOpacity key={sec} style={styles.quickAddBtn} onPress={() => setRestSeconds(sec)}>
              <Text style={styles.quickAddText}>{sec}s Rest</Text>
            </TouchableOpacity>
          ))}
          {restSeconds > 0 && (
            <TouchableOpacity style={styles.quickAddBtn} onPress={() => setRestSeconds(0)}>
              <Text style={[styles.quickAddText, { color: '#F43F5E' }]}>Reset</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Workouts Log */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>WORKOUTS &amp; PERSONAL RECORDS ({workouts.length})</Text>
          <TouchableOpacity onPress={() => setShowAddWorkout(true)}>
            <Text style={styles.linkText}>+ Log Workout</Text>
          </TouchableOpacity>
        </View>
        {workouts.length === 0 ? (
          <Text style={styles.emptyText}>Log walking, gym, yoga, or home workouts to track consistency &amp; PRs.</Text>
        ) : (
          workouts.slice(0, 8).map((w) => (
            <View key={w.id} style={styles.rowItem}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>
                  {w.title} {w.isPr ? '🏆 PR' : ''}
                </Text>
                <Text style={styles.rowSub}>
                  {w.date} • {w.durationMin}m • Fatigue {w.rpeFatigue || 5}/10
                </Text>
              </View>
              <TouchableOpacity onPress={() => void deleteWorkout(w.id).then(() => refresh())}>
                <Ionicons name="trash-outline" size={16} color="#64748B" />
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {/* Weekly Training & Rest-Day Schedule + Warm-Up/Cool-Down */}
      <View style={styles.card}>
        <Text style={[styles.cardTitle, { marginBottom: 8 }]}>WEEKLY TRAINING &amp; REST-DAY SCHEDULE</Text>
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => {
            const isRest = restDays.includes(d);
            return (
              <TouchableOpacity
                key={d}
                onPress={() =>
                  setRestDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))
                }
                style={{
                  flex: 1,
                  paddingVertical: 6,
                  borderRadius: 8,
                  alignItems: 'center',
                  backgroundColor: isRest ? 'rgba(139,92,246,0.2)' : '#070A11',
                  borderWidth: 1,
                  borderColor: isRest ? '#8B5CF6' : '#1E293B',
                }}
              >
                <Text style={{ color: isRest ? '#A78BFA' : '#CBD5E1', fontSize: 10.5, fontWeight: '700' }}>
                  {d}
                </Text>
                <Text style={{ color: '#64748B', fontSize: 8.5 }}>{isRest ? 'REST' : 'TRAIN'}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity style={styles.quickAddBtn} onPress={() => setWarmupDone(!warmupDone)}>
            <Text style={styles.quickAddText}>{warmupDone ? '✓ Warm-Up Done' : '○ 5m Warm-Up'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickAddBtn} onPress={() => setCooldownDone(!cooldownDone)}>
            <Text style={styles.quickAddText}>{cooldownDone ? '✓ Cool-Down Done' : '○ 5m Cool-Down'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Body Measurements (Waist, Hip, Body Fat, Muscle) */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>BODY MEASUREMENTS</Text>
          <TouchableOpacity onPress={() => setShowMeasureModal(true)}>
            <Text style={styles.linkText}>+ Log</Text>
          </TouchableOpacity>
        </View>
        {monthlyComp?.currentAvgWaist && (
          <Text style={{ color: '#38BDF8', fontSize: 11, fontWeight: '700', marginBottom: 4 }}>
            Monthly Avg Waist: {monthlyComp.currentAvgWaist}cm
            {monthlyComp.prevAvgWaist ? ` (Prev: ${monthlyComp.prevAvgWaist}cm)` : ''}
          </Text>
        )}
        {measurements.length === 0 ? (
          <Text style={styles.emptyText}>Track optional waist, hip, muscle mass, and body-fat % monthly.</Text>
        ) : (
          measurements.slice(0, 3).map((m) => (
            <Text key={m.id} style={styles.rowSub}>
              • {m.recordedAt.substring(0, 10)}: Waist {m.waistCm || '—'}cm • Hip {m.hipCm || '—'}cm • BF {m.bodyFatPct || '—'}% • Muscle {m.muscleMassKg || '—'}kg
            </Text>
          ))
        )}
      </View>

      {/* Exercise Library */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>EXERCISE LIBRARY &amp; SUBSTITUTIONS</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['All', 'Home', 'Gym'] as const).map((m) => (
              <TouchableOpacity key={m} onPress={() => setExFilter(m)}>
                <Text style={{ color: exFilter === m ? '#10B981' : '#64748B', fontSize: 11, fontWeight: '800' }}>{m}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        {EXERCISE_LIBRARY.filter((ex) => exFilter === 'All' || ex.mode === exFilter || ex.mode === 'Both').map((ex) => (
          <View key={ex.id} style={styles.rowItem}>
            <MaterialCommunityIcons name="arm-flex-outline" size={18} color="#38BDF8" style={{ marginRight: 8 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>
                {ex.name} ({ex.mode})
              </Text>
              <Text style={styles.rowSub}>
                {ex.muscleGroup} • Alt: {ex.alternative}
              </Text>
            </View>
          </View>
        ))}
      </View>

      {/* Add Workout Modal */}
      <Modal visible={showAddWorkout} transparent animationType="slide" onRequestClose={() => setShowAddWorkout(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Log Workout</Text>
            <View style={styles.chipRow}>
              {WORKOUT_TYPES.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.chip, wkType === t.id && styles.chipActive]}
                  onPress={() => setWkType(t.id)}
                >
                  <Text style={[styles.chipText, wkType === t.id && { color: '#10B981' }]}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Title (e.g. Morning Brisk Walk)"
              placeholderTextColor="#475569"
              value={wkTitle}
              onChangeText={setWkTitle}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Duration (min)"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={wkDuration}
                onChangeText={setWkDuration}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Fatigue (1-10)"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={wkRpe}
                onChangeText={setWkRpe}
              />
            </View>
            <TextInput
              style={styles.input}
              placeholder="Exercise (optional, e.g. Push-ups)"
              placeholderTextColor="#475569"
              value={wkExercise}
              onChangeText={setWkExercise}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Sets"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={wkSets}
                onChangeText={setWkSets}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Reps"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={wkReps}
                onChangeText={setWkReps}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Kg"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={wkWeight}
                onChangeText={setWkWeight}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAddWorkout(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveWorkout}>
                <Text style={styles.saveText}>Save Workout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Body Measurement Modal */}
      <Modal visible={showMeasureModal} transparent animationType="slide" onRequestClose={() => setShowMeasureModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Log Body Measurements</Text>
            <TextInput
              style={styles.input}
              placeholder="Waist (cm)"
              placeholderTextColor="#475569"
              keyboardType="numeric"
              value={waistInput}
              onChangeText={setWaistInput}
            />
            <TextInput
              style={styles.input}
              placeholder="Hip (cm)"
              placeholderTextColor="#475569"
              keyboardType="numeric"
              value={hipInput}
              onChangeText={setHipInput}
            />
            <TextInput
              style={styles.input}
              placeholder="Body Fat % (optional)"
              placeholderTextColor="#475569"
              keyboardType="numeric"
              value={fatInput}
              onChangeText={setFatInput}
            />
            <TextInput
              style={styles.input}
              placeholder="Muscle Mass kg (optional)"
              placeholderTextColor="#475569"
              keyboardType="numeric"
              value={muscleInput}
              onChangeText={setMuscleInput}
            />
            <TextInput
              style={styles.input}
              placeholder="Exercise (optional, e.g. Push-ups)"
              placeholderTextColor="#475569"
              value={wkExercise}
              onChangeText={setWkExercise}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Sets"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={wkSets}
                onChangeText={setWkSets}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Reps"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={wkReps}
                onChangeText={setWkReps}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Kg"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={wkWeight}
                onChangeText={setWkWeight}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowMeasureModal(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveMeasurements}>
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 12 },
  card: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderRadius: 24, padding: 14, borderWidth: 1, borderColor: theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  linkText: { color: theme.info, fontSize: 12, fontWeight: '800' },
  bigNum: { color: theme.textPrimary, fontSize: 22, fontWeight: '900' },
  goalSub: { color: theme.textMuted, fontSize: 13, fontWeight: '600' },
  quickAddBtn: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  quickAddText: { color: theme.primary, fontSize: 12, fontWeight: '800' },
  emptyText: { color: theme.textMuted, fontSize: 12, lineHeight: 17 },
  rowItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.surfaceElevated },
  rowTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  rowSub: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.8)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: theme.glassSurface ?? theme.surfaceElevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.cardBorder },
  chipActive: { borderColor: theme.primary, backgroundColor: 'rgba(16,185,129,0.16)' },
  chipText: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  input: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: theme.textPrimary,
    fontSize: 14,
    marginTop: 8,
  },
  cancelBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: theme.cardBorder },
  cancelText: { color: theme.textSecondary, fontWeight: '700' },
  saveBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: theme.primary },
  saveText: { color: theme.bg, fontWeight: '800' },
});
