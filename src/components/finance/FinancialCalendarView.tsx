import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  getSalariesV2,
  getEmisV2,
  getBillReminders,
  getAccounts,
  getInvestmentsV2,
} from '../../services/finance/finance-service';
import { hexToRgba, type NinjaThemeTokens } from '../../constants/theme';
import { useNinjaTheme, useThemedStyles } from '../../context/theme-context';

export interface FinancialCalendarViewProps {
  currencySymbol: string;
  onNavigateTab?: (tab: string) => void;
}

type CalendarEventType = 'salary' | 'emi' | 'bill' | 'card' | 'sip';

interface CalendarEvent {
  id: string;
  day: number;
  title: string;
  amount: number;
  type: CalendarEventType;
  isInflow: boolean;
  subtitle: string;
}

const EVENT_LABELS: Record<CalendarEventType, string> = {
  salary: 'Salary',
  emi: 'EMI',
  bill: 'Bill',
  card: 'Card Due',
  sip: 'SIP',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function FinancialCalendarView({ currencySymbol, onNavigateTab }: FinancialCalendarViewProps) {
  const { theme } = useNinjaTheme();
  const styles = useThemedStyles(createStyles);
  const eventColors: Record<CalendarEventType, string> = useMemo(
    () => ({
      salary: theme.success,
      emi: theme.danger,
      bill: theme.warning,
      card: theme.accent,
      sip: theme.info,
    }),
    [theme.accent, theme.danger, theme.info, theme.success, theme.warning]
  );
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-indexed
  const [selectedDay, setSelectedDay] = useState(now.getDate());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [filterType, setFilterType] = useState<CalendarEventType | 'all'>('all');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [salaries, loans, bills, accounts, investments] = await Promise.all([
          getSalariesV2(),
          getEmisV2(),
          getBillReminders(),
          getAccounts(),
          getInvestmentsV2(),
        ]);

        const list: CalendarEvent[] = [];

        salaries.forEach((s) => {
          const day = Math.min(28, Math.max(1, s.payDate || 1));
          list.push({
            id: `sal-${s.id}`,
            day,
            title: s.memberName ? `${s.memberName} Salary` : 'Monthly Salary',
            amount: s.inHandSalary,
            type: 'salary',
            isInflow: true,
            subtitle: 'Expected Payday Inflow',
          });
        });

        loans.forEach((l) => {
          if (!l.isActive || l.outstandingPrincipal <= 0) return;
          const day = Math.min(28, Math.max(1, l.dueDayOfMonth || 5));
          list.push({
            id: `emi-${l.id}`,
            day,
            title: l.loanName,
            amount: l.emiAmount,
            type: 'emi',
            isInflow: false,
            subtitle: `${l.lenderName || 'Loan'} EMI`,
          });
        });

        bills.forEach((b) => {
          if (!b.enabled || b.subscriptionStatus === 'cancelled') return;
          const day = Math.min(31, Math.max(1, b.dueDay || 1));
          list.push({
            id: `bill-${b.id}`,
            day,
            title: b.name,
            amount: b.amount,
            type: 'bill',
            isInflow: false,
            subtitle: b.category,
          });
        });

        accounts.forEach((a) => {
          if (a.type !== 'credit_card' || !a.dueDay) return;
          const day = Math.min(31, Math.max(1, a.dueDay));
          list.push({
            id: `card-${a.id}`,
            day,
            title: `${a.name} Bill Due`,
            amount: Math.max(0, a.currentBalance),
            type: 'card',
            isInflow: false,
            subtitle: a.institution || 'Credit Card',
          });
        });

        investments.forEach((inv) => {
          if (!inv.sipAmount || inv.sipAmount <= 0) return;
          list.push({
            id: `sip-${inv.id}`,
            day: Math.min(28, Math.max(1, inv.sipDayOfMonth || 10)),
            title: `${inv.name} SIP`,
            amount: inv.sipAmount,
            type: 'sip',
            isInflow: false,
            subtitle: inv.type.toUpperCase(),
          });
        });

        if (active) setEvents(list);
      } catch (e) {
        console.warn('[FinancialCalendar] Load error:', e);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const daysInMonth = useMemo(() => new Date(year, month + 1, 0).getDate(), [year, month]);
  const firstWeekday = useMemo(() => new Date(year, month, 1).getDay(), [year, month]);
  const monthLabel = useMemo(
    () => new Date(year, month, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    [year, month]
  );

  const visibleEvents = useMemo(
    () => (filterType === 'all' ? events : events.filter((e) => e.type === filterType)),
    [events, filterType]
  );

  const eventsByDay = useMemo(() => {
    const map: Record<number, CalendarEvent[]> = {};
    visibleEvents.forEach((ev) => {
      const clampedDay = Math.min(daysInMonth, ev.day);
      if (!map[clampedDay]) map[clampedDay] = [];
      map[clampedDay].push(ev);
    });
    return map;
  }, [visibleEvents, daysInMonth]);

  const totalInflow = useMemo(
    () => events.filter((e) => e.isInflow).reduce((sum, e) => sum + e.amount, 0),
    [events]
  );
  const totalOutflow = useMemo(
    () => events.filter((e) => !e.isInflow).reduce((sum, e) => sum + e.amount, 0),
    [events]
  );

  const selectedDayEvents = eventsByDay[Math.min(selectedDay, daysInMonth)] || [];

  const handleMonthStep = (delta: number) => {
    void Haptics.selectionAsync();
    const next = new Date(year, month + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
    setSelectedDay(1);
  };

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Monthly Summary Banner */}
      <View style={styles.summaryRow}>
        <View style={[styles.summaryCard, { borderColor: hexToRgba(theme.success, 0.32) }]}>
          <Text style={styles.summaryLabel}>EXPECTED INFLOW</Text>
          <Text style={[styles.summaryValue, { color: theme.success }]}>
            {currencySymbol}{Math.round(totalInflow).toLocaleString()}
          </Text>
        </View>
        <View style={[styles.summaryCard, { borderColor: hexToRgba(theme.danger, 0.32) }]}>
          <Text style={styles.summaryLabel}>SCHEDULED OUTFLOWS</Text>
          <Text style={[styles.summaryValue, { color: theme.danger }]}>
            {currencySymbol}{Math.round(totalOutflow).toLocaleString()}
          </Text>
        </View>
      </View>

      {/* Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {(['all', 'salary', 'emi', 'bill', 'card', 'sip'] as const).map((t) => {
          const active = filterType === t;
          const color = t === 'all' ? theme.primary : eventColors[t];
          return (
            <TouchableOpacity
              key={t}
              style={[styles.filterPill, active && { backgroundColor: hexToRgba(color, 0.16), borderColor: color }]}
              onPress={() => {
                void Haptics.selectionAsync();
                setFilterType(t);
              }}
            >
              <Text style={[styles.filterText, active && { color }]}>
                {t === 'all' ? 'All Events' : EVENT_LABELS[t]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Calendar Card */}
      <View style={styles.calendarCard}>
        <View style={styles.monthHeader}>
          <TouchableOpacity style={styles.navBtn} onPress={() => handleMonthStep(-1)}>
            <Ionicons name="chevron-back" size={18} color={theme.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.monthTitle}>{monthLabel}</Text>
          <TouchableOpacity style={styles.navBtn} onPress={() => handleMonthStep(1)}>
            <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.weekdayRow}>
          {WEEKDAYS.map((w) => (
            <Text key={w} style={styles.weekdayText}>{w}</Text>
          ))}
        </View>

        <View style={styles.grid}>
          {cells.map((day, idx) => {
            if (!day) return <View key={`empty-${idx}`} style={styles.dayCell} />;
            const dayEvents = eventsByDay[day] || [];
            const isSelected = day === selectedDay;
            const isToday =
              day === now.getDate() && month === now.getMonth() && year === now.getFullYear();

            return (
              <TouchableOpacity
                key={`day-${day}`}
                style={[
                  styles.dayCell,
                  isToday && styles.todayCell,
                  isSelected && styles.selectedCell,
                ]}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSelectedDay(day);
                }}
              >
                <Text
                  style={[
                    styles.dayNumber,
                    isToday && { color: theme.primary, fontWeight: '800' },
                    isSelected && { color: theme.primaryText, fontWeight: '800' },
                  ]}
                >
                  {day}
                </Text>
                <View style={styles.dotRow}>
                  {dayEvents.slice(0, 3).map((ev) => (
                    <View
                      key={ev.id}
                      style={[
                        styles.eventDot,
                        { backgroundColor: isSelected ? theme.primaryText : eventColors[ev.type] },
                      ]}
                    />
                  ))}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Selected Day Agenda */}
      <View style={styles.agendaSection}>
        <Text style={styles.agendaTitle}>
          Day {selectedDay} Agenda ({selectedDayEvents.length})
        </Text>
        {selectedDayEvents.length === 0 ? (
          <View style={styles.emptyBox}>
            <MaterialCommunityIcons name="calendar-check-outline" size={28} color={theme.textMuted} />
            <Text style={styles.emptyText}>No scheduled bills, EMIs, or paydays on this date.</Text>
          </View>
        ) : (
          selectedDayEvents.map((ev) => (
            <TouchableOpacity
              key={ev.id}
              style={styles.eventCard}
              activeOpacity={0.85}
              onPress={() => {
                if (!onNavigateTab) return;
                if (ev.type === 'salary') onNavigateTab('salaries');
                else if (ev.type === 'emi') onNavigateTab('emis');
                else if (ev.type === 'bill') onNavigateTab('bills');
                else if (ev.type === 'card') onNavigateTab('accounts');
                else if (ev.type === 'sip') onNavigateTab('investments');
              }}
            >
              <View style={[styles.eventBadge, { backgroundColor: hexToRgba(eventColors[ev.type], 0.16) }]}>
                <Text style={[styles.eventBadgeText, { color: eventColors[ev.type] }]}>
                  {EVENT_LABELS[ev.type]}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.eventTitle}>{ev.title}</Text>
                <Text style={styles.eventSub}>{ev.subtitle}</Text>
              </View>
              <Text style={[styles.eventAmount, { color: ev.isInflow ? theme.success : theme.textPrimary }]}>
                {ev.isInflow ? '+' : '-'}{currencySymbol}{Math.round(ev.amount).toLocaleString()}
              </Text>
            </TouchableOpacity>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const createStyles = (theme: NinjaThemeTokens) => StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 14 },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryCard: {
    flex: 1,
    backgroundColor: theme.card,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
  },
  summaryLabel: { color: theme.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  summaryValue: { fontSize: 18, fontWeight: '900', marginTop: 4 },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    backgroundColor: theme.surface,
  },
  filterText: { color: theme.textSecondary, fontSize: 12, fontWeight: '700' },
  calendarCard: {
    backgroundColor: theme.card,
    borderRadius: 24,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
    borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: theme.bgAlt,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { color: theme.textPrimary, fontSize: 15, fontWeight: '800' },
  weekdayRow: { flexDirection: 'row', marginBottom: 6 },
  weekdayText: { flex: 1, textAlign: 'center', color: theme.textMuted, fontSize: 11, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    gap: 3,
  },
  todayCell: {
    borderWidth: 1.5,
    borderColor: theme.primary,
    backgroundColor: theme.primarySoft,
  },
  selectedCell: {
    backgroundColor: theme.primary,
    borderWidth: 1,
    borderColor: theme.primaryDark,
  },
  dayNumber: { color: theme.textSecondary, fontSize: 13, fontWeight: '600' },
  dotRow: { flexDirection: 'row', gap: 2, height: 6 },
  eventDot: { width: 5, height: 5, borderRadius: 2.5 },
  agendaSection: { gap: 8 },
  agendaTitle: { color: theme.textPrimary, fontSize: 14, fontWeight: '800' },
  emptyBox: {
    backgroundColor: theme.surface,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  emptyText: { color: theme.textMuted, fontSize: 12, textAlign: 'center' },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.card,
    borderRadius: 24,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    borderTopColor: theme.cardHighlightBorder ?? theme.cardBorder,
    borderLeftColor: theme.cardHighlightBorder ?? theme.cardBorder,
  },
  eventBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  eventBadgeText: { fontSize: 10, fontWeight: '800' },
  eventTitle: { color: theme.textPrimary, fontSize: 13, fontWeight: '700' },
  eventSub: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  eventAmount: { fontSize: 14, fontWeight: '800' },
});
