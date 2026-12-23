import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { resolveMascotSource } from '../../constants/mascots';
import type { MealItem, MealType } from '../../services/body/body-types';
import { useNinjaTheme } from '../../context/theme-context';

interface CozyLoggedFuelCardProps {
  meals: MealItem[];
  onDeleteMeal: (mealId: string) => void;
  onRepeatMeal?: (meal: MealItem) => void;
}

const GROUPS: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
];

export function CozyLoggedFuelCard({
  meals,
  onDeleteMeal,
  onRepeatMeal,
}: CozyLoggedFuelCardProps) {
  const { theme } = useNinjaTheme();
  const isDark = theme.isDark;
  const cardBg = isDark ? theme.glassSurface ?? theme.card : '#FFFFFF';
  const borderCol = isDark ? theme.cardBorder : '#FFE8D1';
  const ink = isDark ? theme.textPrimary : '#4A3B52';
  const muted = isDark ? theme.textSecondary : '#6B5B73';

  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: borderCol }]}>
      <Text style={[styles.title, { color: ink }]}>
        Today&apos;s Logged Fuel ({meals.length})
      </Text>

      {meals.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: isDark ? theme.surface : '#FFF8F0', borderColor: borderCol },
          ]}
        >
          <Image
            source={resolveMascotSource('sleepy', 100)}
            style={styles.kageSleep}
            contentFit="contain"
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.emptyTitle, { color: ink }]}>No meals logged today</Text>
            <Text style={[styles.emptySub, { color: muted }]}>
              Kage is napping until you tap &ldquo;+ Log Meal&rdquo;!
            </Text>
          </View>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {GROUPS.map((g) => {
            const list = meals.filter((m) => (m.mealType || 'snack') === g.id);
            if (list.length === 0) return null;
            const subCal = list.reduce((a, b) => a + (b.calories || 0), 0);
            return (
              <View key={g.id} style={{ gap: 6 }}>
                <View style={styles.groupHead}>
                  <Text style={[styles.groupTitle, { color: ink }]}>{g.label}</Text>
                  <Text style={[styles.groupCal, { color: '#C2410C' }]}>{subCal} kcal</Text>
                </View>
                {list.map((m) => (
                  <View
                    key={m.mealId}
                    style={[
                      styles.mealRow,
                      {
                        backgroundColor: isDark ? theme.surface : '#FFF8F0',
                        borderColor: borderCol,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.mealName, { color: ink }]}>{m.name}</Text>
                      <Text style={[styles.mealMeta, { color: muted }]}>
                        {m.calories} kcal · {m.protein}g P · {m.carbs}g C · {m.fats}g F
                      </Text>
                    </View>
                    {onRepeatMeal && (
                      <TouchableOpacity
                        hitSlop={8}
                        onPress={() => onRepeatMeal(m)}
                        style={styles.iconBtn}
                      >
                        <Ionicons name="refresh-outline" size={16} color="#F97316" />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      hitSlop={8}
                      onPress={() => onDeleteMeal(m.mealId)}
                      style={styles.iconBtn}
                    >
                      <Ionicons name="trash-outline" size={17} color="#E15B64" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 11,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  title: { fontSize: 16, fontWeight: '900' },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  kageSleep: { width: 52, height: 52 },
  emptyTitle: { fontSize: 13.5, fontWeight: '800' },
  emptySub: { fontSize: 11.5, marginTop: 1 },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  groupTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  groupCal: { fontSize: 11.5, fontWeight: '900' },
  mealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  mealName: { fontSize: 13.5, fontWeight: '800' },
  mealMeta: { fontSize: 11.5, marginTop: 1 },
  iconBtn: { padding: 4 },
});
