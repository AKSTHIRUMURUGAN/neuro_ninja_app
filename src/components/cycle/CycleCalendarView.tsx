import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { resolveMascotSource } from '../../constants/mascots';
import { useNinjaTheme } from '../../context/theme-context';
import { womensHealthEngine } from '../../services/body/womens-health-engine';
import type { WomensHealthLog } from '../../services/body/body-types';
import { getCyclePalette } from './cycle-theme';

interface CycleCalendarViewProps {
  currentCycleDay: number;
  totalCycleDays: number;
  daysUntilNextPeriod: number;
}

const WEEK_DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function CycleCalendarView({
  currentCycleDay,
  totalCycleDays,
  daysUntilNextPeriod,
}: CycleCalendarViewProps) {
  const { theme } = useNinjaTheme();
  const c = getCyclePalette(theme);
  const [monthOffset, setMonthOffset] = useState(0);
  const [logsMap, setLogsMap] = useState<Record<string, WomensHealthLog>>({});
  const [selectedDay, setSelectedDay] = useState<{
    day: number;
    label: string;
    kind: 'period' | 'predicted' | 'ovulation' | 'fertile' | 'normal';
    log?: WomensHealthLog;
  } | null>(null);

  const now = useMemo(() => new Date(), []);
  const viewDate = useMemo(() => new Date(now.getFullYear(), now.getMonth() + monthOffset, 1), [now, monthOffset]);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = viewDate.getDay();

  useEffect(() => {
    const start = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const end = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
    void womensHealthEngine.getLogsInRange(start, end).then(setLogsMap);
  }, [year, month, daysInMonth]);

  const dateStrFor = (dayNum: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

  // Prefer real SQLite logs first; fall back to cycle projection
  const getDayKind = (dayNum: number): 'period' | 'predicted' | 'ovulation' | 'fertile' | 'normal' => {
    const realLog = logsMap[dateStrFor(dayNum)];
    if (realLog && (realLog.isPeriodStart || realLog.flowLevel)) return 'period';
    const cellDate = new Date(year, month, dayNum);
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((cellDate.getTime() - todayDate.getTime()) / 86_400_000);
    const rawCycleDay = ((currentCycleDay - 1 + diffDays) % totalCycleDays + totalCycleDays) % totalCycleDays + 1;
    if (rawCycleDay <= 5) return diffDays <= 0 ? 'period' : 'predicted';
    if (rawCycleDay === 14) return 'ovulation';
    if (rawCycleDay >= 11 && rawCycleDay <= 16) return 'fertile';
    return 'normal';
  };

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.summaryRow}>
        <View style={[styles.pill, { backgroundColor: theme.isDark ? theme.surface : '#FFE3E6' }]}>
          <Ionicons name="sparkles" size={12} color="#E06478" />
          <Text style={[styles.pillText, { color: c.ink }]}>
            Next Period in {daysUntilNextPeriod} Days
          </Text>
        </View>
      </View>

      {/* Month header */}
      <View style={styles.monthRow}>
        <TouchableOpacity
          style={[styles.navBtn, { backgroundColor: theme.isDark ? theme.surface : '#FFF8F0', borderColor: c.border }]}
          onPress={() => {
            void Haptics.selectionAsync();
            setMonthOffset((m) => m - 1);
          }}
        >
          <Ionicons name="chevron-back" size={18} color={c.ink} />
        </TouchableOpacity>
        <Text style={[styles.monthTitle, { color: c.ink }]}>
          {MONTH_NAMES[month]} {year}
        </Text>
        <TouchableOpacity
          style={[styles.navBtn, { backgroundColor: theme.isDark ? theme.surface : '#FFF8F0', borderColor: c.border }]}
          onPress={() => {
            void Haptics.selectionAsync();
            setMonthOffset((m) => m + 1);
          }}
        >
          <Ionicons name="chevron-forward" size={18} color={c.ink} />
        </TouchableOpacity>
      </View>

      {/* Weekday labels */}
      <View style={styles.weekRow}>
        {WEEK_DAYS.map((wd, idx) => (
          <Text key={`${wd}_${idx}`} style={[styles.weekLbl, { color: c.muted }]}>
            {wd}
          </Text>
        ))}
      </View>

      {/* 7-col Grid */}
      <View style={styles.grid}>
        {cells.map((dayNum, idx) => {
          if (dayNum === null) {
            return <View key={`empty_${idx}`} style={styles.cellEmpty} />;
          }
          const isToday =
            monthOffset === 0 && dayNum === now.getDate();
          const kind = getDayKind(dayNum);

          const bg =
            kind === 'period'
              ? '#FFE3E6'
              : kind === 'fertile'
                ? '#FFF3C4'
                : kind === 'ovulation'
                  ? '#FFE8A0'
                  : theme.isDark
                    ? theme.surface
                    : '#FFFBF6';

          return (
            <TouchableOpacity
              key={`d_${dayNum}`}
              activeOpacity={0.8}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelectedDay({
                  day: dayNum,
                  label: `${MONTH_NAMES[month]} ${dayNum}, ${year}`,
                  kind,
                  log: logsMap[dateStrFor(dayNum)],
                });
              }}
              style={[
                styles.cell,
                {
                  backgroundColor: bg,
                  borderColor: isToday
                    ? '#FF7E87'
                    : kind === 'predicted'
                      ? '#E06478'
                      : c.border,
                  borderWidth: isToday ? 2 : 1,
                  borderStyle: kind === 'predicted' ? 'dashed' : 'solid',
                },
              ]}
            >
              <Text
                style={[
                  styles.cellNum,
                  {
                    color:
                      kind === 'period' || kind === 'fertile' || kind === 'ovulation'
                        ? '#4A3B52'
                        : c.ink,
                  },
                ]}
              >
                {dayNum}
              </Text>
              {kind === 'period' && <View style={[styles.dot, { backgroundColor: '#E06478' }]} />}
              {kind === 'predicted' && <View style={[styles.dot, { backgroundColor: '#F9A8B8' }]} />}
              {kind === 'ovulation' && <Ionicons name="flower" size={10} color="#C98A12" />}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Legend */}
      <View style={styles.legendRow}>
        {[
          { label: 'Period', color: '#E06478' },
          { label: 'Predicted', color: '#F9A8B8' },
          { label: 'Ovulation', color: '#C98A12' },
          { label: 'Fertile', color: '#FACC15' },
        ].map((l) => (
          <View key={l.label} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: l.color }]} />
            <Text style={[styles.legendText, { color: c.muted }]}>{l.label}</Text>
          </View>
        ))}
      </View>

      {/* Day Tap Bottom Sheet */}
      {selectedDay && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedDay(null)}
        >
          <View style={styles.overlay}>
            <TouchableOpacity
              style={styles.backdrop}
              activeOpacity={1}
              onPress={() => setSelectedDay(null)}
            />
            <View style={[styles.sheet, { backgroundColor: c.canvas, borderColor: c.border }]}>
              <View style={styles.handle} />
              <View style={styles.sheetRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sheetKicker, { color: '#E06478' }]}>
                    {selectedDay.kind.toUpperCase()} DAY
                  </Text>
                  <Text style={[styles.sheetTitle, { color: c.ink }]}>
                    {selectedDay.label}
                  </Text>
                  <Text style={[styles.sheetSub, { color: c.muted }]}>
                    {selectedDay.log
                      ? [
                          selectedDay.log.flowLevel ? `Flow: ${selectedDay.log.flowLevel}` : null,
                          selectedDay.log.symptoms?.length
                            ? `Symptoms: ${selectedDay.log.symptoms.join(', ')}`
                            : null,
                          selectedDay.log.moods?.length
                            ? `Mood: ${selectedDay.log.moods.join(', ')}`
                            : null,
                          selectedDay.log.bbtCelsius
                            ? `BBT: ${selectedDay.log.bbtCelsius.toFixed(1)}°C`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Logged check-in saved.'
                      : selectedDay.kind === 'period'
                        ? 'Logged / active menstrual phase. Cozy rest encouraged.'
                        : selectedDay.kind === 'predicted'
                          ? 'Predicted period day based on your cycle length.'
                          : selectedDay.kind === 'ovulation'
                            ? 'Peak glow & ovulation day.'
                            : selectedDay.kind === 'fertile'
                              ? 'Fertile window day.'
                              : 'Regular balanced day in your cycle.'}
                  </Text>
                </View>
                <Image
                  source={resolveMascotSource(selectedDay.kind === 'period' ? 'sad' : 'proud', 100)}
                  style={{ width: 64, height: 64 }}
                  contentFit="contain"
                />
              </View>
              <TouchableOpacity
                style={styles.doneBtn}
                onPress={() => setSelectedDay(null)}
              >
                <Text style={styles.doneText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 15,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 16,
    elevation: 2,
  },
  summaryRow: { alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pillText: { fontSize: 11.5, fontWeight: '800' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { fontSize: 16, fontWeight: '900' },
  weekRow: { flexDirection: 'row' },
  weekLbl: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cellEmpty: { width: '12.5%', aspectRatio: 1 },
  cell: {
    width: '12.5%',
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  cellNum: { fontSize: 12, fontWeight: '800' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  legendRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10.5, fontWeight: '700' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.36)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    padding: 20,
    gap: 14,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5D5C5',
  },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  sheetTitle: { fontSize: 18, fontWeight: '900', marginTop: 2 },
  sheetSub: { fontSize: 12.5, lineHeight: 18, marginTop: 4 },
  doneBtn: {
    backgroundColor: '#FF7E87',
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
  },
  doneText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
