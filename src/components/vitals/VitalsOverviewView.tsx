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
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CuteIcon } from '../ui/CuteIcon';
import * as Haptics from 'expo-haptics';
import { neuroBodyEngine } from '../../services/body/neurobody-engine';
import { neuroHealthEngine } from '../../services/health/neurohealth-engine';
import { getSleepDiaryEntries } from '../../services/sleep/sleep-engine';
import {
  claimHealthQuest,
  getDailySteps,
  getHealthQuestsStatus,
  getVitalReadings,
  getWeeklyHealthTrends,
  getWorkouts,
  saveDailySteps,
  saveVitalReading,
  syncHardwarePedometerSteps,
} from '../../services/health/vitals-service';
import type { HealthQuestStatus, VitalReading, VitalReadingKind } from '../../services/health/vitals-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export interface VitalsOverviewViewProps {
  onNavigateTab: (tab: 'overview' | 'activity' | 'nutrition' | 'recovery' | 'ai_buddy' | 'care') => void;
}

export function VitalsOverviewView({ onNavigateTab }: VitalsOverviewViewProps) {
  const styles = useThemedStyles(createStyles);
  const [steps, setSteps] = useState(0);
  const [stepGoal, setStepGoal] = useState(8000);
  const [sleepHours, setSleepHours] = useState(0);
  const [waterMl, setWaterMl] = useState(0);
  const [workoutsToday, setWorkoutsToday] = useState(0);
  const [moodLogged, setMoodLogged] = useState(false);
  const [vitals, setVitals] = useState<VitalReading[]>([]);
  const [quests, setQuests] = useState<HealthQuestStatus[]>([]);
  const [weeklyTrends, setWeeklyTrends] = useState<{ date: string; label: string; steps: number; workoutMin: number }[]>([]);
  const [pedometerLive, setPedometerLive] = useState(false);
  const [lastSynced, setLastSynced] = useState('');
  const [healthFocus, setHealthFocus] = useState<'stamina' | 'strength' | 'routine'>('routine');
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [stepGoalInput, setStepGoalInput] = useState('8000');

  // Quick vital log modal
  const [showVitalModal, setShowVitalModal] = useState(false);
  const [vitalKind, setVitalKind] = useState<VitalReadingKind>('hr');
  const [val1, setVal1] = useState('');
  const [val2, setVal2] = useState('');

  const refresh = async () => {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const ped = await syncHardwarePedometerSteps();
    const [st, sl, body, wks, mood, vit, q, tr] = await Promise.all([
      getDailySteps(today),
      getSleepDiaryEntries().catch(() => []),
      neuroBodyEngine.getDaySummary(today),
      getWorkouts(10),
      neuroHealthEngine.getTodayLog(today),
      getVitalReadings(),
      getHealthQuestsStatus(),
      getWeeklyHealthTrends(7),
    ]);
    setPedometerLive(ped.available);
    setSteps(st.steps);
    setStepGoal(st.goalSteps);
    setStepGoalInput(String(st.goalSteps));
    const todaySleep = sl.find((s) => s.wakeTime.startsWith(today));
    setSleepHours(todaySleep ? Math.round((todaySleep.durationMinutes / 60) * 10) / 10 : 0);
    setWaterMl(body?.waterTotalMl || 0);
    setWorkoutsToday(wks.filter((w) => w.date === today).length);
    setMoodLogged(Boolean(mood));
    setVitals(vit);
    setQuests(q);
    setWeeklyTrends(tr);
    setLastSynced(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const ped = await syncHardwarePedometerSteps();
      const [st, sl, body, wks, mood, vit, q, tr] = await Promise.all([
        getDailySteps(today),
        getSleepDiaryEntries().catch(() => []),
        neuroBodyEngine.getDaySummary(today),
        getWorkouts(10),
        neuroHealthEngine.getTodayLog(today),
        getVitalReadings(),
        getHealthQuestsStatus(),
        getWeeklyHealthTrends(7),
      ]);
      if (!active) return;
      setPedometerLive(ped.available);
      setSteps(st.steps);
      setStepGoal(st.goalSteps);
      setStepGoalInput(String(st.goalSteps));
      const todaySleep = sl.find((s) => s.wakeTime.startsWith(today));
      setSleepHours(todaySleep ? Math.round((todaySleep.durationMinutes / 60) * 10) / 10 : 0);
      setWaterMl(body?.waterTotalMl || 0);
      setWorkoutsToday(wks.filter((w) => w.date === today).length);
      setMoodLogged(Boolean(mood));
      setVitals(vit);
      setQuests(q);
      setWeeklyTrends(tr);
      setLastSynced(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveVital = async () => {
    const v1 = Number(val1);
    if (!v1 || v1 <= 0) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const unit = vitalKind === 'spo2' ? '%' : vitalKind === 'bp' ? 'mmHg' : 'bpm';
    await saveVitalReading({
      kind: vitalKind,
      valuePrimary: v1,
      valueSecondary: vitalKind === 'bp' && val2 ? Number(val2) : undefined,
      unit,
    });
    setVal1('');
    setVal2('');
    setShowVitalModal(false);
    await refresh();
  };

  const completedPillars = [steps > 0, sleepHours > 0, waterMl > 0, workoutsToday > 0, moodLogged].filter(Boolean).length;
  const statusText =
    completedPillars >= 3
      ? 'Your activity is on track today'
      : completedPillars >= 1
        ? 'Steady start — log a walk or water check-in'
        : 'Ready for a balanced wellness day';

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Non-diagnostic Status Banner */}
      <View style={styles.heroCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.heroTag}>TODAY&apos;S WELLNESS • {healthFocus.toUpperCase()}</Text>
          <TouchableOpacity onPress={() => setShowGoalModal(true)}>
            <Text style={styles.syncText}>
              {pedometerLive ? 'Pedometer Live' : 'Local Sync'} • {lastSynced || 'Just now'} ⚙
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.heroTitle}>{statusText}</Text>
        <Text style={styles.heroSub}>
          General wellness tracking — not a clinical diagnosis.
        </Text>
      </View>

      {/* 4-Tile Snapshot */}
      <View style={styles.grid}>
        <TouchableOpacity style={styles.tile} onPress={() => onNavigateTab('activity')}>
          <MaterialCommunityIcons name="walk" size={20} color="#10B981" />
          <Text style={styles.tileVal}>{steps.toLocaleString()}</Text>
          <Text style={styles.tileLabel}>Steps / {stepGoal.toLocaleString()}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tile} onPress={() => onNavigateTab('recovery')}>
          <MaterialCommunityIcons name="weather-night" size={20} color="#8B5CF6" />
          <Text style={styles.tileVal}>{sleepHours > 0 ? `${sleepHours}h` : '—'}</Text>
          <Text style={styles.tileLabel}>Sleep logged</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tile} onPress={() => onNavigateTab('nutrition')}>
          <CuteIcon name="water_drop" size={20} color="#38BDF8" />
          <Text style={styles.tileVal}>{(waterMl / 1000).toFixed(1)} L</Text>
          <Text style={styles.tileLabel}>Water logged</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tile} onPress={() => onNavigateTab('activity')}>
          <MaterialCommunityIcons name="dumbbell" size={20} color="#F59E0B" />
          <Text style={styles.tileVal}>{workoutsToday}</Text>
          <Text style={styles.tileLabel}>Workouts today</Text>
        </TouchableOpacity>
      </View>

      {/* Vitals Snapshot (HR, BP, SpO2) */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>VITALS &amp; MEASUREMENTS</Text>
          <TouchableOpacity onPress={() => setShowVitalModal(true)}>
            <Text style={styles.linkText}>+ Log Vital</Text>
          </TouchableOpacity>
        </View>
        {vitals.length === 0 ? (
          <Text style={styles.emptyText}>
            Log optional Heart Rate, Blood Pressure, or SpO2 readings from your wearable/monitor.
          </Text>
        ) : (
          <View style={{ gap: 6 }}>
            {vitals.slice(0, 3).map((v) => (
              <View key={v.id} style={styles.vitalRow}>
                <Text style={styles.vitalName}>{v.kind.replace('_', ' ').toUpperCase()}</Text>
                <Text style={styles.vitalVal}>
                  {v.valuePrimary}
                  {v.valueSecondary ? `/${v.valueSecondary}` : ''} {v.unit}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Quick Actions: Care & Vault + AI Buddy */}
      <View style={styles.quickRow}>
        <TouchableOpacity style={styles.quickBtn} onPress={() => onNavigateTab('care')}>
          <MaterialCommunityIcons name="pill" size={18} color="#EC4899" />
          <Text style={styles.quickText}>Meds &amp; Records Vault</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickBtn} onPress={() => onNavigateTab('ai_buddy')}>
          <MaterialCommunityIcons name="robot-happy-outline" size={18} color="#10B981" />
          <Text style={styles.quickText}>Ask Health AI</Text>
        </TouchableOpacity>
      </View>

      {/* Daily Wellness Checklist & 7-Day Activity Trend */}
      <View style={styles.card}>
        <Text style={[styles.cardTitle, { marginBottom: 8 }]}>DAILY WELLNESS CHECKLIST</Text>
        <View style={{ gap: 4 }}>
          {[
            { label: 'Walk / Steps Goal', done: steps >= stepGoal },
            { label: 'Hydration (Water)', done: waterMl >= 1500 },
            { label: 'Sleep Logged', done: sleepHours > 0 },
            { label: 'Workout / Movement', done: workoutsToday > 0 },
            { label: 'Mental Check-in', done: moodLogged },
          ].map((chk) => (
            <Text key={chk.label} style={{ color: chk.done ? '#10B981' : '#94A3B8', fontSize: 12, fontWeight: '700' }}>
              {chk.done ? '✓' : '○'} {chk.label}
            </Text>
          ))}
        </View>
        {weeklyTrends.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 12, height: 48 }}>
            {(() => {
              const maxS = Math.max(1000, ...weeklyTrends.map((t) => t.steps));
              return weeklyTrends.map((t) => (
                <View key={t.date} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                  <View
                    style={{
                      width: '100%',
                      height: Math.max(4, Math.round((t.steps / maxS) * 32)),
                      backgroundColor: t.steps >= stepGoal ? '#10B981' : '#38BDF8',
                      borderRadius: 4,
                    }}
                  />
                  <Text style={{ color: '#64748B', fontSize: 9, fontWeight: '700' }}>{t.label}</Text>
                </View>
              ));
            })()}
          </View>
        )}
      </View>

      {/* Health Quests */}
      <View style={styles.card}>
        <Text style={[styles.cardTitle, { marginBottom: 10 }]}>DAILY HEALTH QUESTS (SAFE XP)</Text>
        <View style={{ gap: 8 }}>
          {quests.map((q) => (
            <View key={q.id} style={styles.questRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.questTitle}>{q.title}</Text>
                <Text style={styles.questSub}>{q.description}</Text>
              </View>
              {q.claimed ? (
                <Text style={styles.claimedText}>Claimed</Text>
              ) : q.completed ? (
                <TouchableOpacity
                  style={styles.claimBtn}
                  onPress={async () => {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    await claimHealthQuest(q.id, q.xpReward);
                    await refresh();
                  }}
                >
                  <Text style={styles.claimBtnText}>+{q.xpReward} XP</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.pendingText}>{q.xpReward} XP</Text>
              )}
            </View>
          ))}
        </View>
      </View>

      {/* Personalized Health Goals Modal */}
      <Modal visible={showGoalModal} transparent animationType="slide" onRequestClose={() => setShowGoalModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Personalized Health Goals</Text>
            <View style={styles.chipRow}>
              {(['routine', 'stamina', 'strength'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.chip, healthFocus === f && styles.chipActive]}
                  onPress={() => setHealthFocus(f)}
                >
                  <Text style={[styles.chipText, healthFocus === f && { color: '#10B981' }]}>{f.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Daily Step Goal (e.g. 8000)"
              placeholderTextColor="#475569"
              keyboardType="numeric"
              value={stepGoalInput}
              onChangeText={setStepGoalInput}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowGoalModal(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={async () => {
                  const g = Math.max(1000, Number(stepGoalInput) || 8000);
                  await saveDailySteps(steps, g);
                  setShowGoalModal(false);
                  await refresh();
                }}
              >
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Log Vital Modal */}
      <Modal visible={showVitalModal} transparent animationType="slide" onRequestClose={() => setShowVitalModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Log Vital Reading</Text>
            <View style={styles.chipRow}>
              {([
                { id: 'hr', label: 'Heart Rate' },
                { id: 'resting_hr', label: 'Resting HR' },
                { id: 'bp', label: 'Blood Pressure' },
                { id: 'spo2', label: 'SpO2 %' },
              ] as const).map((k) => (
                <TouchableOpacity
                  key={k.id}
                  style={[styles.chip, vitalKind === k.id && styles.chipActive]}
                  onPress={() => setVitalKind(k.id)}
                >
                  <Text style={[styles.chipText, vitalKind === k.id && { color: '#10B981' }]}>{k.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder={vitalKind === 'bp' ? 'Systolic (e.g. 120)' : 'Value (e.g. 72)'}
              placeholderTextColor="#475569"
              keyboardType="numeric"
              value={val1}
              onChangeText={setVal1}
            />
            {vitalKind === 'bp' && (
              <TextInput
                style={styles.input}
                placeholder="Diastolic (e.g. 80)"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={val2}
                onChangeText={setVal2}
              />
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowVitalModal(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveVital}>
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
  heroCard: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.28)',
  },
  heroTag: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  syncText: { color: theme.textMuted, fontSize: 10.5, fontWeight: '600' },
  heroTitle: { color: theme.textPrimary, fontSize: 18, fontWeight: '800', marginTop: 6 },
  heroSub: { color: theme.textSecondary, fontSize: 11.5, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48.3%',
    backgroundColor: theme.surfaceElevated,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    gap: 4,
  },
  tileVal: { color: theme.textPrimary, fontSize: 18, fontWeight: '900', marginTop: 4 },
  tileLabel: { color: theme.textMuted, fontSize: 11, fontWeight: '600' },
  card: {
    backgroundColor: theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  linkText: { color: theme.info, fontSize: 12, fontWeight: '800' },
  emptyText: { color: theme.textMuted, fontSize: 12, lineHeight: 17 },
  vitalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  vitalName: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  vitalVal: { color: theme.primary, fontSize: 13, fontWeight: '800' },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.surfaceElevated,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  quickText: { color: theme.textPrimary, fontSize: 12, fontWeight: '800' },
  questRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  questTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  questSub: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  claimBtn: { backgroundColor: theme.primary, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  claimBtnText: { color: theme.bg, fontSize: 11, fontWeight: '800' },
  claimedText: { color: theme.primary, fontSize: 11, fontWeight: '800' },
  pendingText: { color: theme.textMuted, fontSize: 11, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.8)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: theme.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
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
