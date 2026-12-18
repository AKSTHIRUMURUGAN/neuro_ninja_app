import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { neuroHealthEngine } from '../../services/health/neurohealth-engine';
import { getSleepDiaryEntries, logSleepDiaryEntry, type SleepDiaryEntry } from '../../services/sleep/sleep-engine';
import {
  getSleepConsistencyAndHydrationStreak,
  getWeeklyHealthTrends,
} from '../../services/health/vitals-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

const WOMENS_PIN_KEY = 'neuroninja_womens_health_pin_v1';

export function VitalsRecoveryView({ onOpenCareVault }: { onOpenCareVault: () => void }) {
  const styles = useThemedStyles(createStyles);
  const [sleepEntries, setSleepEntries] = useState<SleepDiaryEntry[]>([]);
  const [sleepConsistency, setSleepConsistency] = useState(0);
  const [sleepTrend, setSleepTrend] = useState<{ date: string; label: string; sleepHrs: number }[]>([]);
  const [morningEnergy, setMorningEnergy] = useState(4);
  const [napMinutes, setNapMinutes] = useState('20');
  const [moodLabel, setMoodLabel] = useState<string>('Not logged today');
  const [savedPin, setSavedPin] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [unlocked, setUnlocked] = useState(false);

  const refresh = async () => {
    const [sl, mental, pin, st, tr] = await Promise.all([
      getSleepDiaryEntries().catch(() => []),
      neuroHealthEngine.getTodayLog().catch(() => null),
      AsyncStorage.getItem(WOMENS_PIN_KEY).catch(() => null),
      getSleepConsistencyAndHydrationStreak(),
      getWeeklyHealthTrends(7),
    ]);
    setSleepEntries(sl);
    setSleepConsistency(st.sleepConsistencyPct);
    setSleepTrend(tr);
    if (mental) setMoodLabel(`${mental.mood.toUpperCase()} (${mental.moodScore}/10)`);
    setSavedPin(pin);
    if (!pin) setUnlocked(true);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const [sl, mental, pin, st, tr] = await Promise.all([
        getSleepDiaryEntries().catch(() => []),
        neuroHealthEngine.getTodayLog().catch(() => null),
        AsyncStorage.getItem(WOMENS_PIN_KEY).catch(() => null),
        getSleepConsistencyAndHydrationStreak(),
        getWeeklyHealthTrends(7),
      ]);
      if (!active) return;
      setSleepEntries(sl);
      setSleepConsistency(st.sleepConsistencyPct);
      setSleepTrend(tr);
      if (mental) setMoodLabel(`${mental.mood.toUpperCase()} (${mental.moodScore}/10)`);
      setSavedPin(pin);
      if (!pin) setUnlocked(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const avgHours =
    sleepEntries.length > 0
      ? Math.round(
          (sleepEntries.slice(0, 7).reduce((s, e) => s + e.durationMinutes, 0) /
            Math.min(7, sleepEntries.length) /
            60) *
            10
        ) / 10
      : 0;

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Sleep & Consistency */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>SLEEP &amp; RECOVERY</Text>
          <TouchableOpacity onPress={() => router.push('/lifeos/sleep' as any)}>
            <Text style={styles.linkText}>Sounds &amp; Schedule →</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.bigVal}>
          {avgHours > 0 ? `${avgHours}h avg` : 'No sleep logged'}
          {sleepConsistency > 0 ? ` • ${sleepConsistency}% consistent` : ''}
        </Text>
        <Text style={styles.subText}>
          {sleepEntries.length} sleep logs recorded • Consistent bedtimes improve recovery.
        </Text>
        {sleepTrend.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 10, height: 42 }}>
            {sleepTrend.map((t) => (
              <View key={t.date} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <View
                  style={{
                    width: '100%',
                    height: Math.max(4, Math.min(28, Math.round((t.sleepHrs / 9) * 28))),
                    backgroundColor: t.sleepHrs >= 7 ? '#8B5CF6' : '#334155',
                    borderRadius: 4,
                  }}
                />
                <Text style={{ color: '#64748B', fontSize: 9, fontWeight: '700' }}>{t.label}</Text>
              </View>
            ))}
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
          <Text style={{ color: '#94A3B8', fontSize: 11, fontWeight: '700' }}>Morning Energy:</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity
                key={n}
                onPress={() => setMorningEnergy(n)}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                  backgroundColor: morningEnergy === n ? 'rgba(16,185,129,0.2)' : '#070A11',
                }}
              >
                <Text style={{ color: morningEnergy === n ? '#10B981' : '#64748B', fontSize: 11, fontWeight: '800' }}>{n}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Nap mins (e.g. 20)"
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={napMinutes}
            onChangeText={setNapMinutes}
          />
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={async () => {
              const mins = Math.max(5, Math.min(180, Number(napMinutes) || 20));
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              const wake = new Date();
              const start = new Date(wake.getTime() - mins * 60_000);
              await logSleepDiaryEntry({
                sleepStart: start,
                wakeTime: wake,
                subjectiveQuality: 4,
                notes: `Power Nap (${mins}m)`,
                source: 'manual',
              });
              await refresh();
            }}
          >
            <Text style={styles.actionBtnText}>Log Nap</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Mental Wellness & Support */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>MENTAL WELLNESS &amp; MINDFULNESS</Text>
          <TouchableOpacity onPress={() => router.push('/lifeos/health' as any)}>
            <Text style={styles.linkText}>Breathwork &amp; Mood →</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.bigVal}>{moodLabel}</Text>
        <Text style={styles.subText}>
          Supportive check-ins, box breathing, and meditation. If you ever feel overwhelmed, reach out to a trusted person or local professional support line (India Tele-MANAS: 14416).
        </Text>
      </View>

      {/* Women's Health (Optional PIN-Protected Area) */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>WOMEN&apos;S HEALTH (PRIVATE AREA)</Text>
        {!unlocked && savedPin ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Enter 4-digit PIN"
              placeholderTextColor="#475569"
              secureTextEntry
              keyboardType="numeric"
              value={pinInput}
              onChangeText={setPinInput}
            />
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => {
                if (pinInput === savedPin) {
                  setUnlocked(true);
                  setPinInput('');
                }
              }}
            >
              <Text style={styles.actionBtnText}>Unlock</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text style={styles.subText}>
              Cycle &amp; symptom predictions are estimates only — not reliable for contraception or medical diagnosis.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <TouchableOpacity
                style={[styles.actionBtn, { flex: 1, alignItems: 'center' }]}
                onPress={() => router.push('/lifeos/body' as any)}
              >
                <Text style={styles.actionBtnText}>Open Cycle Tracker</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={async () => {
                  if (savedPin) {
                    await AsyncStorage.removeItem(WOMENS_PIN_KEY);
                    setSavedPin(null);
                  } else {
                    await AsyncStorage.setItem(WOMENS_PIN_KEY, '1234');
                    setSavedPin('1234');
                    setUnlocked(false);
                  }
                }}
              >
                <Text style={styles.secondaryText}>{savedPin ? 'Remove PIN' : 'Lock (PIN 1234)'}</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      {/* Meds, Records & Preventive Care Shortcut */}
      <TouchableOpacity style={styles.card} onPress={onOpenCareVault}>
        <Text style={styles.cardTitle}>MEDICATIONS, HEALTH RECORDS &amp; PREVENTIVE CARE →</Text>
        <Text style={styles.subText}>
          Manage prescriptions, dosages, vaccinations, allergies, doctor contacts, and checkup reminders.
        </Text>
      </TouchableOpacity>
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
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  linkText: { color: theme.info, fontSize: 12, fontWeight: '800' },
  bigVal: { color: theme.textPrimary, fontSize: 18, fontWeight: '900', marginBottom: 4 },
  subText: { color: theme.textSecondary, fontSize: 12, lineHeight: 17 },
  input: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: theme.textPrimary,
    fontSize: 13,
  },
  actionBtn: { backgroundColor: theme.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9, justifyContent: 'center' },
  actionBtnText: { color: theme.bg, fontSize: 12, fontWeight: '800' },
  secondaryBtn: { backgroundColor: theme.bg, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 1, borderColor: theme.cardBorder },
  secondaryText: { color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' },
});
