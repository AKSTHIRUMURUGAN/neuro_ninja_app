import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { INDIAN_FOODS_DB, type IndianFoodItem } from '../../services/health/indian-foods-data';
import type { MealItem, MealType } from '../../services/body/body-types';
import { useNinjaTheme } from '../../context/theme-context';

interface QuickFoodSearchSheetProps {
  visible: boolean;
  recentMeals?: MealItem[];
  onClose: () => void;
  onAddMeal: (meal: {
    name: string;
    mealType: MealType;
    calories: number;
    protein: number;
    carbs: number;
    fats: number;
  }) => void;
}

const MEAL_TYPES: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
];

const SERVINGS = [0.5, 1, 1.5, 2, 3];

export function QuickFoodSearchSheet({
  visible,
  recentMeals = [],
  onClose,
  onAddMeal,
}: QuickFoodSearchSheetProps) {
  const { theme } = useNinjaTheme();
  const isDark = theme.isDark;
  const canvas = isDark ? theme.bg : '#FFF8F0';
  const cardBg = isDark ? theme.surface : '#FFFFFF';
  const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
  const ink = isDark ? theme.textPrimary : '#4A3B52';
  const muted = isDark ? theme.textSecondary : '#6B5B73';

  const [mode, setMode] = useState<'search' | 'custom'>('search');
  const [query, setQuery] = useState('');
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [servings, setServings] = useState(1);

  const [cName, setCName] = useState('');
  const [cCal, setCCal] = useState('');
  const [cPro, setCPro] = useState('');
  const [cCarb, setCCarb] = useState('');
  const [cFat, setCFat] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return INDIAN_FOODS_DB;
    return INDIAN_FOODS_DB.filter((f) => f.name.toLowerCase().includes(q));
  }, [query]);

  if (!visible) return null;

  const pickFood = (f: IndianFoodItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onAddMeal({
      name: servings === 1 ? f.name : `${f.name} (${servings}x)`,
      mealType,
      calories: Math.round(f.calories * servings),
      protein: Math.round(f.proteinG * servings),
      carbs: Math.round(f.carbsG * servings),
      fats: Math.round(f.fatG * servings),
    });
    onClose();
  };

  const submitCustom = () => {
    if (!cName.trim()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onAddMeal({
      name: cName.trim(),
      mealType,
      calories: Math.max(0, Math.round(parseFloat(cCal) || 0)),
      protein: Math.max(0, Math.round(parseFloat(cPro) || 0)),
      carbs: Math.max(0, Math.round(parseFloat(cCarb) || 0)),
      fats: Math.max(0, Math.round(parseFloat(cFat) || 0)),
    });
    setCName('');
    setCCal('');
    setCPro('');
    setCCarb('');
    setCFat('');
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: canvas, borderColor: borderCol }]}>
          <View style={styles.handle} />
          <View style={styles.headRow}>
            <Text style={[styles.title, { color: ink }]}>Log Meal</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={muted} />
            </TouchableOpacity>
          </View>

          {/* Meal Type Selector */}
          <View style={styles.rowWrap}>
            {MEAL_TYPES.map((mt) => {
              const active = mealType === mt.id;
              return (
                <TouchableOpacity
                  key={mt.id}
                  onPress={() => setMealType(mt.id)}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? '#F97316' : cardBg,
                      borderColor: active ? '#F97316' : borderCol,
                    },
                  ]}
                >
                  <Text style={[styles.pillText, { color: active ? '#FFFFFF' : ink }]}>
                    {mt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Search vs Custom Switch */}
          <View style={[styles.seg, { backgroundColor: cardBg, borderColor: borderCol }]}>
            {(['search', 'custom'] as const).map((m) => {
              const active = mode === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => setMode(m)}
                  style={[
                    styles.segBtn,
                    active && { backgroundColor: '#F97316' },
                  ]}
                >
                  <Text style={[styles.segText, { color: active ? '#FFFFFF' : muted }]}>
                    {m === 'search' ? 'Quick Food Search' : 'Custom Entry'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {mode === 'search' ? (
            <>
              <TextInput
                style={[styles.input, { backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                value={query}
                onChangeText={setQuery}
                placeholder="Search Idli, Dosa, Dal, Paneer, Eggs..."
                placeholderTextColor={muted}
              />

              {/* Servings Multiplier */}
              <View style={styles.servingsRow}>
                <Text style={[styles.servLbl, { color: muted }]}>Servings:</Text>
                {SERVINGS.map((s) => {
                  const active = servings === s;
                  return (
                    <TouchableOpacity
                      key={s}
                      onPress={() => setServings(s)}
                      style={[
                        styles.sChip,
                        {
                          backgroundColor: active ? '#FFE8D1' : cardBg,
                          borderColor: active ? '#F97316' : borderCol,
                        },
                      ]}
                    >
                      <Text style={[styles.sText, { color: active ? '#C2410C' : ink }]}>
                        {s}x
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 7 }}>
                {recentMeals.length > 0 && !query.trim() && (
                  <>
                    <Text style={[styles.kicker, { color: muted }]}>RECENT FAVORITES</Text>
                    {recentMeals.slice(0, 3).map((rm) => (
                      <TouchableOpacity
                        key={`rec_${rm.mealId}`}
                        style={[styles.foodRow, { backgroundColor: cardBg, borderColor: borderCol }]}
                        onPress={() => {
                          onAddMeal({
                            name: rm.name,
                            mealType,
                            calories: rm.calories,
                            protein: rm.protein,
                            carbs: rm.carbs,
                            fats: rm.fats,
                          });
                          onClose();
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.foodName, { color: ink }]}>{rm.name}</Text>
                          <Text style={[styles.foodMeta, { color: muted }]}>
                            {rm.calories} kcal · {rm.protein}g P · {rm.carbs}g C · {rm.fats}g F
                          </Text>
                        </View>
                        <Ionicons name="refresh-outline" size={18} color="#F97316" />
                      </TouchableOpacity>
                    ))}
                  </>
                )}

                <Text style={[styles.kicker, { color: muted, marginTop: 4 }]}>
                  FOOD DATABASE ({filtered.length})
                </Text>
                {filtered.map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    style={[styles.foodRow, { backgroundColor: cardBg, borderColor: borderCol }]}
                    onPress={() => pickFood(f)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.foodName, { color: ink }]}>
                        {f.name} · {f.servingLabel}
                      </Text>
                      <Text style={[styles.foodMeta, { color: muted }]}>
                        {Math.round(f.calories * servings)} kcal · {Math.round(f.proteinG * servings)}g P ·{' '}
                        {Math.round(f.carbsG * servings)}g C · {Math.round(f.fatG * servings)}g F
                      </Text>
                    </View>
                    <Ionicons name="add-circle" size={22} color="#F97316" />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          ) : (
            <View style={{ gap: 9 }}>
              <TextInput
                style={[styles.input, { backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                value={cName}
                onChangeText={setCName}
                placeholder="Meal name (e.g. Homemade Oats)"
                placeholderTextColor={muted}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                  value={cCal}
                  onChangeText={setCCal}
                  keyboardType="numeric"
                  placeholder="kcal"
                  placeholderTextColor={muted}
                />
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                  value={cPro}
                  onChangeText={setCPro}
                  keyboardType="numeric"
                  placeholder="Protein (g)"
                  placeholderTextColor={muted}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                  value={cCarb}
                  onChangeText={setCCarb}
                  keyboardType="numeric"
                  placeholder="Carbs (g)"
                  placeholderTextColor={muted}
                />
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: cardBg, borderColor: borderCol, color: ink }]}
                  value={cFat}
                  onChangeText={setCFat}
                  keyboardType="numeric"
                  placeholder="Fats (g)"
                  placeholderTextColor={muted}
                />
              </View>
              <TouchableOpacity style={styles.saveBtn} onPress={submitCustom}>
                <Text style={styles.saveText}>Add Custom Meal</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    padding: 18,
    gap: 10,
    maxHeight: '88%',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D8CFC5' },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 19, fontWeight: '900' },
  rowWrap: { flexDirection: 'row', gap: 6 },
  pill: { flex: 1, paddingVertical: 7, borderRadius: 999, borderWidth: 1, alignItems: 'center' },
  pillText: { fontSize: 11.5, fontWeight: '800' },
  seg: { flexDirection: 'row', padding: 4, borderRadius: 999, borderWidth: 1, gap: 4 },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 999, alignItems: 'center' },
  segText: { fontSize: 12, fontWeight: '800' },
  input: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 10, fontSize: 13.5 },
  servingsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  servLbl: { fontSize: 11.5, fontWeight: '700' },
  sChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  sText: { fontSize: 11.5, fontWeight: '800' },
  kicker: { fontSize: 9.5, fontWeight: '800', letterSpacing: 1 },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  foodName: { fontSize: 13, fontWeight: '800' },
  foodMeta: { fontSize: 11, marginTop: 1 },
  saveBtn: { backgroundColor: '#F97316', borderRadius: 999, paddingVertical: 13, alignItems: 'center' },
  saveText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
});
