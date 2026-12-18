import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { neuroBodyEngine } from '../../services/body/neurobody-engine';
import type { BodyDaySummary, MealType } from '../../services/body/body-types';
import { INDIAN_FOODS_DB, MEAL_PLAN_TEMPLATES } from '../../services/health/indian-foods-data';
import {
  getSleepConsistencyAndHydrationStreak,
  scheduleHydrationIntervalReminders,
} from '../../services/health/vitals-service';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useThemedStyles } from '../../context/theme-context';

export function VitalsNutritionView() {
  const styles = useThemedStyles(createStyles);
  const [summary, setSummary] = useState<BodyDaySummary | null>(null);
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [portionMult, setPortionMult] = useState(1);
  const [hydrationStreak, setHydrationStreak] = useState(0);
  const [waterReminderOn, setWaterReminderOn] = useState(false);
  const [search, setSearch] = useState('');
  const [planKey, setPlanKey] = useState<'veg' | 'non_veg' | 'vegan' | 'hostel'>('veg');
  const [customName, setCustomName] = useState('');
  const [customCal, setCustomCal] = useState('');
  const [customProtein, setCustomProtein] = useState('');

  const refresh = async () => {
    const [s, st] = await Promise.all([
      neuroBodyEngine.getDaySummary(),
      getSleepConsistencyAndHydrationStreak(),
    ]);
    setSummary(s);
    setHydrationStreak(st.hydrationStreakDays);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const [s, st] = await Promise.all([
        neuroBodyEngine.getDaySummary(),
        getSleepConsistencyAndHydrationStreak(),
      ]);
      if (active) {
        setSummary(s);
        setHydrationStreak(st.hydrationStreakDays);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return INDIAN_FOODS_DB.slice(0, 10);
    return INDIAN_FOODS_DB.filter((f) => f.name.toLowerCase().includes(q));
  }, [search]);

  const logFood = async (
    name: string,
    calories: number,
    protein: number,
    carbs: number,
    fats: number,
    notes?: string
  ) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const today = new Date().toISOString().substring(0, 10);
    await neuroBodyEngine.addMeal({
      date: today,
      mealType,
      name,
      calories,
      protein,
      carbs,
      fats,
      notes,
    });
    await refresh();
  };

  const plan = MEAL_PLAN_TEMPLATES[planKey];

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      {/* Macro & Hydration Summary */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>TODAY&apos;S NUTRITION &amp; HYDRATION</Text>
        <View style={styles.macroRow}>
          <View style={styles.macroBox}>
            <Text style={styles.macroVal}>{Math.round(summary?.totalCalories || 0)}</Text>
            <Text style={styles.macroLabel}>kcal</Text>
          </View>
          <View style={styles.macroBox}>
            <Text style={[styles.macroVal, { color: '#10B981' }]}>{Math.round(summary?.totalProtein || 0)}g</Text>
            <Text style={styles.macroLabel}>Protein</Text>
          </View>
          <View style={styles.macroBox}>
            <Text style={[styles.macroVal, { color: '#38BDF8' }]}>{Math.round(summary?.totalCarbs || 0)}g</Text>
            <Text style={styles.macroLabel}>Carbs</Text>
          </View>
          <View style={styles.macroBox}>
            <Text style={[styles.macroVal, { color: '#F59E0B' }]}>{Math.round(summary?.totalFats || 0)}g</Text>
            <Text style={styles.macroLabel}>Fats</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          {[250, 500].map((ml) => (
            <TouchableOpacity
              key={ml}
              style={styles.waterBtn}
              onPress={async () => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                await neuroBodyEngine.addWater(ml, 'water');
                await refresh();
              }}
            >
              <Text style={styles.waterBtnText}>+{ml}ml Water</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[styles.waterBtn, waterReminderOn && { borderColor: '#10B981' }]}
            onPress={async () => {
              const next = !waterReminderOn;
              setWaterReminderOn(next);
              await scheduleHydrationIntervalReminders(next);
            }}
          >
            <Text style={styles.waterBtnText}>{waterReminderOn ? '2h Alert: ON' : '2h Alert'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.noteText}>
          Water today: {summary?.waterTotalMl || 0} ml • Streak: {hydrationStreak}d • Balanced portions &amp; variety.
        </Text>
      </View>

      {/* Meal Slot Picker + India-First Food Quick-Add */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>INDIA-FIRST FOOD LOGGER</Text>
        <View style={styles.chipRow}>
          {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((mt) => (
            <TouchableOpacity
              key={mt}
              style={[styles.chip, mealType === mt && styles.chipActive]}
              onPress={() => setMealType(mt)}
            >
              <Text style={[styles.chipText, mealType === mt && { color: '#10B981' }]}>
                {mt.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.chipRow}>
          {[0.5, 1, 1.5, 2].map((mult) => (
            <TouchableOpacity
              key={mult}
              style={[styles.chip, portionMult === mult && styles.chipActive]}
              onPress={() => setPortionMult(mult)}
            >
              <Text style={[styles.chipText, portionMult === mult && { color: '#10B981' }]}>
                {mult}x Portion
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={styles.input}
          placeholder="Search Indian foods (idli, dosa, chapati, dal, biryani...)"
          placeholderTextColor="#475569"
          value={search}
          onChangeText={setSearch}
        />
        <View style={{ marginTop: 8, gap: 6 }}>
          {filteredFoods.map((f) => (
            <TouchableOpacity
              key={f.id}
              style={styles.foodRow}
              onPress={() =>
                void logFood(
                  `${f.name} (${portionMult}x)`,
                  Math.round(f.calories * portionMult),
                  Math.round(f.proteinG * portionMult * 10) / 10,
                  Math.round(f.carbsG * portionMult * 10) / 10,
                  Math.round(f.fatG * portionMult * 10) / 10,
                  `${f.servingLabel} • Fibre ${Math.round(f.fibreG * portionMult * 10) / 10}g`
                )
              }
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.foodName}>
                  {f.name} ({f.servingLabel})
                </Text>
                <Text style={styles.foodMeta}>
                  {f.calories} kcal • P {f.proteinG}g • C {f.carbsG}g • Fibre {f.fibreG}g
                </Text>
              </View>
              <Text style={styles.addFoodText}>+ Log</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Custom Meal Quick Entry */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>CUSTOM / HOMEMADE MEAL</Text>
        <TextInput
          style={styles.input}
          placeholder="Meal name (e.g. Homemade Khichdi)"
          placeholderTextColor="#475569"
          value={customName}
          onChangeText={setCustomName}
        />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <TextInput
            style={[styles.input, { flex: 1, marginTop: 0 }]}
            placeholder="Calories"
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={customCal}
            onChangeText={setCustomCal}
          />
          <TextInput
            style={[styles.input, { flex: 1, marginTop: 0 }]}
            placeholder="Protein (g)"
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={customProtein}
            onChangeText={setCustomProtein}
          />
          <TouchableOpacity
            style={styles.saveSmallBtn}
            onPress={() => {
              if (!customName.trim()) return;
              void logFood(
                customName.trim(),
                Number(customCal) || 250,
                Number(customProtein) || 10,
                30,
                8
              ).then(() => {
                setCustomName('');
                setCustomCal('');
                setCustomProtein('');
              });
            }}
          >
            <Text style={styles.saveSmallText}>Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Meal Plans & Grocery List */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>MEAL PLANS &amp; GROCERY LIST</Text>
        <View style={styles.chipRow}>
          {([
            { id: 'veg', label: 'Veg' },
            { id: 'non_veg', label: 'Non-Veg' },
            { id: 'vegan', label: 'Vegan' },
            { id: 'hostel', label: 'Hostel / Budget' },
          ] as const).map((p) => (
            <TouchableOpacity
              key={p.id}
              style={[styles.chip, planKey === p.id && styles.chipActive]}
              onPress={() => setPlanKey(p.id)}
            >
              <Text style={[styles.chipText, planKey === p.id && { color: '#10B981' }]}>{p.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.planTitle}>{plan.title}</Text>
        {plan.meals.map((m) => (
          <Text key={m} style={styles.planLine}>• {m}</Text>
        ))}
        <Text style={[styles.cardTitle, { marginTop: 10 }]}>GROCERY LIST</Text>
        <Text style={styles.noteText}>{plan.grocery.join(' • ')}</Text>
      </View>

      {/* Today's Logged Meals (1-tap repeat) */}
      {(summary?.meals?.length || 0) > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>TODAY&apos;S MEALS (TAP TO REPEAT)</Text>
          <View style={{ gap: 6 }}>
            {summary?.meals.slice(0, 6).map((m) => (
              <TouchableOpacity
                key={m.mealId}
                style={styles.foodRow}
                onPress={() => void logFood(m.name, m.calories, m.protein, m.carbs, m.fats, m.notes)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.foodName}>{m.name}</Text>
                  <Text style={styles.foodMeta}>
                    {m.mealType.toUpperCase()} • {m.calories} kcal • P {m.protein}g
                  </Text>
                </View>
                <Text style={styles.addFoodText}>+ Repeat</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Optional Fasting Link + Safety Notice */}
      <TouchableOpacity style={styles.card} onPress={() => router.push('/lifeos/body' as any)}>
        <Text style={styles.cardTitle}>OPTIONAL FASTING &amp; MEAL WINDOWS →</Text>
        <Text style={styles.noteText}>
          Fasting is completely optional and may not suit everyone (especially with medical or nutritional needs). Tap to open Body &amp; Fasting timers.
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
  cardTitle: { color: theme.textSecondary, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8 },
  macroRow: { flexDirection: 'row', gap: 8 },
  macroBox: { flex: 1, backgroundColor: theme.bg, borderRadius: 12, padding: 10, alignItems: 'center' },
  macroVal: { color: theme.textPrimary, fontSize: 16, fontWeight: '900' },
  macroLabel: { color: theme.textMuted, fontSize: 10, fontWeight: '700', marginTop: 2 },
  waterBtn: {
    flex: 1,
    backgroundColor: 'rgba(56,189,248,0.14)',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.35)',
  },
  waterBtnText: { color: theme.info, fontSize: 12, fontWeight: '800' },
  noteText: { color: theme.textSecondary, fontSize: 11.5, marginTop: 8, lineHeight: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.cardBorder },
  chipActive: { borderColor: theme.primary, backgroundColor: 'rgba(16,185,129,0.16)' },
  chipText: { color: theme.textSecondary, fontSize: 11, fontWeight: '700' },
  input: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: theme.textPrimary,
    fontSize: 13,
  },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  foodName: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  foodMeta: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  addFoodText: { color: theme.primary, fontSize: 12, fontWeight: '800' },
  saveSmallBtn: { backgroundColor: theme.primary, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  saveSmallText: { color: theme.bg, fontWeight: '800', fontSize: 12 },
  planTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800', marginBottom: 6 },
  planLine: { color: theme.textSecondary, fontSize: 12, lineHeight: 18 },
});
