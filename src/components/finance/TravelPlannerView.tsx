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
import {
  addTripExpense,
  deleteTrip,
  getTrips,
  saveTrip,
} from '../../services/finance/finance-service';
import type { FinanceTrip } from '../../services/finance/finance-types';
import type { NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface TravelPlannerViewProps {
  currencySymbol: string;
}

export function TravelPlannerView({ currencySymbol }: TravelPlannerViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const [trips, setTrips] = useState<FinanceTrip[]>([]);
  const [showNewTrip, setShowNewTrip] = useState(false);
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [budget, setBudget] = useState('');
  const [travelersText, setTravelersText] = useState('Me, Friend');

  const [expenseTripId, setExpenseTripId] = useState<string | null>(null);
  const [expAmt, setExpAmt] = useState('');
  const [expDesc, setExpDesc] = useState('');

  const refresh = async () => {
    const list = await getTrips();
    setTrips(list);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const list = await getTrips();
      if (active) setTrips(list);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveTrip = async () => {
    if (!name.trim()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const travelersCount = Math.max(
      1,
      travelersText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean).length
    );
    await saveTrip({
      name: name.trim(),
      destination: destination.trim() || undefined,
      budgetAmount: Number(budget) || 0,
      travelersCount,
      status: 'active',
    });
    setName('');
    setDestination('');
    setBudget('');
    setShowNewTrip(false);
    await refresh();
  };

  const handleAddExpense = async () => {
    const amt = Number(expAmt.replace(/[^0-9.]/g, ''));
    if (!expenseTripId || !amt || amt <= 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await addTripExpense(expenseTripId, amt, expDesc.trim() || 'Trip Expense');
    setExpAmt('');
    setExpDesc('');
    setExpenseTripId(null);
    await refresh();
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.tag}>TRAVEL BUDGET PLANNER</Text>
          <Text style={styles.title}>Trips &amp; Group Settlements</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowNewTrip(true)}>
          <Ionicons name="add" size={16} color={theme.primaryText}/>
          <Text style={styles.addBtnText}>New Trip</Text>
        </TouchableOpacity>
      </View>

      {trips.length === 0 ? (
        <View style={styles.emptyCard}>
          <MaterialCommunityIcons name="airplane-takeoff" size={34} color={theme.info}/>
          <Text style={styles.emptyTitle}>Plan Your Next Trip Budget</Text>
          <Text style={styles.emptySub}>
            Set a trip budget, add travelers, log trip expenses in 1 tap, and auto-calculate per-person split.
          </Text>
        </View>
      ) : (
        trips.map((trip) => {
          const pct = trip.budgetAmount > 0 ? Math.min(100, Math.round((trip.spentAmount / trip.budgetAmount) * 100)) : 0;
          const over = trip.budgetAmount > 0 && trip.spentAmount > trip.budgetAmount;
          const headCount = Math.max(1, trip.travelersCount || 1);
          const perPerson = Math.round(trip.spentAmount / headCount);

          return (
            <View key={trip.id} style={styles.tripCard}>
              <View style={styles.tripTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tripName}>{trip.name}</Text>
                  <Text style={styles.tripMeta}>
                    {trip.destination ? `${trip.destination} • ` : ''}
                    {headCount} {headCount === 1 ? 'traveler' : 'travelers'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => void deleteTrip(trip.id).then(() => refresh())}>
                  <Ionicons name="trash-outline" size={16} color={theme.textMuted}/>
                </TouchableOpacity>
              </View>

              <View style={styles.tripStats}>
                <View>
                  <Text style={styles.statLabel}>SPENT</Text>
                  <Text style={[styles.statVal, over && { color: theme.danger }]}>
                    {currencySymbol}{Math.round(trip.spentAmount).toLocaleString()}
                  </Text>
                </View>
                <View>
                  <Text style={styles.statLabel}>BUDGET</Text>
                  <Text style={styles.statVal}>{currencySymbol}{Math.round(trip.budgetAmount).toLocaleString()}</Text>
                </View>
                <View>
                  <Text style={styles.statLabel}>PER PERSON</Text>
                  <Text style={[styles.statVal, { color: theme.info }]}>
                    {currencySymbol}{perPerson.toLocaleString()}
                  </Text>
                </View>
              </View>

              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    { width: `${pct}%`, backgroundColor: over ? '#F43F5E' : '#10B981' },
                  ]}
                />
              </View>

              <TouchableOpacity
                style={styles.logExpBtn}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setExpenseTripId(trip.id);
                }}
              >
                <MaterialCommunityIcons name="cash-plus" size={16} color={theme.primary}/>
                <Text style={styles.logExpText}>Log Trip Expense</Text>
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {/* New Trip Modal */}
      <Modal visible={showNewTrip} transparent animationType="slide" onRequestClose={() => setShowNewTrip(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Create Trip Budget</Text>
            <TextInput
              style={styles.input}
              placeholder="Trip Name (e.g. Goa Weekend)"
              placeholderTextColor={theme.textMuted}value={name}
              onChangeText={setName}
            />
            <TextInput
              style={styles.input}
              placeholder="Destination (optional)"
              placeholderTextColor={theme.textMuted}value={destination}
              onChangeText={setDestination}
            />
            <TextInput
              style={styles.input}
              placeholder={`Total Budget (${currencySymbol})`}
              placeholderTextColor={theme.textMuted}keyboardType="numeric"
              value={budget}
              onChangeText={setBudget}
            />
            <TextInput
              style={styles.input}
              placeholder="Travelers comma-separated (e.g. Me, Sam, Priya)"
              placeholderTextColor={theme.textMuted}value={travelersText}
              onChangeText={setTravelersText}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowNewTrip(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveTrip}>
                <Text style={styles.saveText}>Create Trip</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Log Trip Expense Modal */}
      <Modal
        visible={!!expenseTripId}
        transparent
        animationType="slide"
        onRequestClose={() => setExpenseTripId(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.modalTitle}>Log Trip Expense</Text>
            <TextInput
              style={styles.input}
              placeholder={`Amount (${currencySymbol})`}
              placeholderTextColor={theme.textMuted}keyboardType="numeric"
              value={expAmt}
              onChangeText={setExpAmt}
            />
            <TextInput
              style={styles.input}
              placeholder="What was it for? (e.g. Hotel, Dinner, Cab)"
              placeholderTextColor={theme.textMuted}value={expDesc}
              onChangeText={setExpDesc}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setExpenseTripId(null)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleAddExpense}>
                <Text style={styles.saveText}>Add Expense</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40, gap: 14 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tag: { color: theme.info, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  title: { color: theme.textPrimary, fontSize: 18, fontWeight: '800', marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: theme.bg, fontSize: 12, fontWeight: '800' },
  emptyCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  emptyTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  emptySub: { color: theme.textSecondary, fontSize: 12, textAlign: 'center', lineHeight: 17 },
  tripCard: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderRadius: 24,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
      borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
      borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
    shadowColor: theme.ambientGlow ?? theme.primarySoft,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: theme.isDark ? 4 : 2,
  },
  tripTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  tripName: { color: theme.textPrimary, fontSize: 16, fontWeight: '800' },
  tripMeta: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  tripStats: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { color: theme.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  statVal: { color: theme.textPrimary, fontSize: 15, fontWeight: '800', marginTop: 2 },
  track: { height: 6, backgroundColor: theme.cardBorder, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  logExpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: 'rgba(0,230,153,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0,230,153,0.28)',
  },
  logExpText: { color: theme.primary, fontSize: 12, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.8)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: theme.glassSurface ?? theme.surfaceElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderTopWidth: 1,
    borderColor: theme.cardBorder,
  },
  modalTitle: { color: theme.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 10 },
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
  cancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: theme.cardBorder,
  },
  cancelText: { color: theme.textSecondary, fontWeight: '700' },
  saveBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: theme.primary,
  },
  saveText: { color: theme.bg, fontWeight: '800' },
});
