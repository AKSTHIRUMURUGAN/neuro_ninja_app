import AsyncStorage from '@react-native-async-storage/async-storage';
import { getBlocksForDay, type CalendarBlock } from './calendar-engine';

export interface DayAvailabilityWindow {
  dayOfWeek: number; // 0=Sun..6=Sat
  enabled: boolean;
  startHour: number; // 0-23
  startMinute: number;
  endHour: number;
  endMinute: number;
}

export interface ProtectedWindow {
  id: string;
  label: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  enabled: boolean;
}

export interface SlotTemplate {
  id: string;
  label: string;
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  color: string;
  icon: string;
  defaultEventType: 'meeting' | 'focus' | 'appointment' | 'personal';
}

export interface AvailabilityRules {
  days: DayAvailabilityWindow[];
  protectedWindows: ProtectedWindow[];
  defaultBufferBefore: number;
  defaultBufferAfter: number;
  minNoticeMinutes: number;
  maxMeetingsPerDay: number;
  slotTemplates: SlotTemplate[];
}

export interface BookableSlot {
  id: string;
  startAtUtc: string;
  endAtUtc: string;
  durationMinutes: number;
  dayLabel: string;
  timeLabel: string;
  endTimeLabel: string;
}

const AVAILABILITY_KEY = '@neuroninja_availability_rules_v1';

export const DEFAULT_SLOT_TEMPLATES: SlotTemplate[] = [
  {
    id: 'tpl_15m',
    label: '15m Quick Call',
    durationMinutes: 15,
    bufferBeforeMinutes: 5,
    bufferAfterMinutes: 5,
    color: '#06B6D4',
    icon: 'call-outline',
    defaultEventType: 'meeting',
  },
  {
    id: 'tpl_30m',
    label: '30m Meeting',
    durationMinutes: 30,
    bufferBeforeMinutes: 10,
    bufferAfterMinutes: 10,
    color: '#6366F1',
    icon: 'videocam-outline',
    defaultEventType: 'meeting',
  },
  {
    id: 'tpl_45m',
    label: '45m Study Sync',
    durationMinutes: 45,
    bufferBeforeMinutes: 5,
    bufferAfterMinutes: 10,
    color: '#10B981',
    icon: 'book-outline',
    defaultEventType: 'focus',
  },
  {
    id: 'tpl_60m',
    label: '60m Deep Work',
    durationMinutes: 60,
    bufferBeforeMinutes: 10,
    bufferAfterMinutes: 15,
    color: '#8B5CF6',
    icon: 'sparkles-outline',
    defaultEventType: 'focus',
  },
];

export const DEFAULT_AVAILABILITY_RULES: AvailabilityRules = {
  days: [
    { dayOfWeek: 0, enabled: false, startHour: 10, startMinute: 0, endHour: 14, endMinute: 0 },
    { dayOfWeek: 1, enabled: true, startHour: 9, startMinute: 0, endHour: 18, endMinute: 0 },
    { dayOfWeek: 2, enabled: true, startHour: 9, startMinute: 0, endHour: 18, endMinute: 0 },
    { dayOfWeek: 3, enabled: true, startHour: 9, startMinute: 0, endHour: 18, endMinute: 0 },
    { dayOfWeek: 4, enabled: true, startHour: 9, startMinute: 0, endHour: 18, endMinute: 0 },
    { dayOfWeek: 5, enabled: true, startHour: 9, startMinute: 0, endHour: 18, endMinute: 0 },
    { dayOfWeek: 6, enabled: true, startHour: 10, startMinute: 0, endHour: 14, endMinute: 0 },
  ],
  protectedWindows: [
    {
      id: 'lunch',
      label: 'Lunch Break',
      startHour: 13,
      startMinute: 0,
      endHour: 14,
      endMinute: 0,
      enabled: true,
    },
    {
      id: 'deep_focus',
      label: 'Morning Focus Guard',
      startHour: 9,
      startMinute: 0,
      endHour: 11,
      endMinute: 0,
      enabled: false,
    },
  ],
  defaultBufferBefore: 5,
  defaultBufferAfter: 10,
  minNoticeMinutes: 30,
  maxMeetingsPerDay: 5,
  slotTemplates: DEFAULT_SLOT_TEMPLATES,
};

export async function getAvailabilityRules(): Promise<AvailabilityRules> {
  try {
    const raw = await AsyncStorage.getItem(AVAILABILITY_KEY);
    if (!raw) return DEFAULT_AVAILABILITY_RULES;
    const parsed = JSON.parse(raw) as Partial<AvailabilityRules>;
    return {
      ...DEFAULT_AVAILABILITY_RULES,
      ...parsed,
      days:
        Array.isArray(parsed.days) && parsed.days.length === 7
          ? parsed.days
          : DEFAULT_AVAILABILITY_RULES.days,
      protectedWindows:
        Array.isArray(parsed.protectedWindows) && parsed.protectedWindows.length > 0
          ? parsed.protectedWindows
          : DEFAULT_AVAILABILITY_RULES.protectedWindows,
      slotTemplates:
        Array.isArray(parsed.slotTemplates) && parsed.slotTemplates.length > 0
          ? parsed.slotTemplates
          : DEFAULT_SLOT_TEMPLATES,
    };
  } catch {
    return DEFAULT_AVAILABILITY_RULES;
  }
}

export async function saveAvailabilityRules(
  patch: Partial<AvailabilityRules>
): Promise<AvailabilityRules> {
  const current = await getAvailabilityRules();
  const next: AvailabilityRules = { ...current, ...patch };
  await AsyncStorage.setItem(AVAILABILITY_KEY, JSON.stringify(next));
  return next;
}

function formatShortTime(d: Date): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDayLabel(d: Date): string {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

function overlapsBusy(
  candStart: number,
  candEnd: number,
  busyIntervals: { start: number; end: number }[]
): boolean {
  return busyIntervals.some((b) => b.end > candStart && b.start < candEnd);
}

/**
 * Calendly-style slot finder honoring working hours, protected lunch/focus windows,
 * buffers before/after existing blocks, minimum notice, and daily meeting cap.
 */
export async function findAvailableSlotsForDay(
  date: Date,
  durationMinutes: number,
  options?: {
    bufferBeforeMinutes?: number;
    bufferAfterMinutes?: number;
    maxSlots?: number;
    ignoreProtectedWindows?: boolean;
    respectMeetingCap?: boolean;
  }
): Promise<BookableSlot[]> {
  const rules = await getAvailabilityRules();
  const dayRule = rules.days.find((d) => d.dayOfWeek === date.getDay());
  if (!dayRule || !dayRule.enabled) return [];

  const blocks = await getBlocksForDay(date);
  if (options?.respectMeetingCap) {
    const meetingCount = blocks.filter(
      (b) => b.status !== 'cancelled' && b.eventType === 'meeting'
    ).length;
    if (meetingCount >= rules.maxMeetingsPerDay) return [];
  }

  const bufBefore = (options?.bufferBeforeMinutes ?? rules.defaultBufferBefore) * 60_000;
  const bufAfter = (options?.bufferAfterMinutes ?? rules.defaultBufferAfter) * 60_000;

  const busy: { start: number; end: number }[] = blocks
    .filter((b) => b.status !== 'cancelled')
    .map((b) => ({
      start: new Date(b.startAtUtc).getTime() - bufAfter,
      end: new Date(b.endAtUtc).getTime() + bufBefore,
    }));

  if (!options?.ignoreProtectedWindows) {
    for (const pw of rules.protectedWindows) {
      if (!pw.enabled) continue;
      busy.push({
        start: new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          pw.startHour,
          pw.startMinute,
          0
        ).getTime(),
        end: new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          pw.endHour,
          pw.endMinute,
          0
        ).getTime(),
      });
    }
  }

  const windowStart = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    dayRule.startHour,
    dayRule.startMinute,
    0
  ).getTime();
  const windowEnd = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    dayRule.endHour,
    dayRule.endMinute,
    0
  ).getTime();

  const minNoticeMs = Date.now() + rules.minNoticeMinutes * 60_000;
  const stepMs = 30 * 60_000;
  const durMs = Math.max(15, durationMinutes) * 60_000;
  let cursor = Math.max(windowStart, minNoticeMs);
  cursor = Math.ceil(cursor / (15 * 60_000)) * (15 * 60_000);

  const slots: BookableSlot[] = [];
  const cap = options?.maxSlots ?? 12;
  const dayLbl = formatDayLabel(date);

  while (cursor + durMs <= windowEnd && slots.length < cap) {
    const end = cursor + durMs;
    if (!overlapsBusy(cursor, end, busy)) {
      const s = new Date(cursor);
      const e = new Date(end);
      slots.push({
        id: `slot_${cursor}_${durationMinutes}`,
        startAtUtc: s.toISOString(),
        endAtUtc: e.toISOString(),
        durationMinutes,
        dayLabel: dayLbl,
        timeLabel: formatShortTime(s),
        endTimeLabel: formatShortTime(e),
      });
    }
    cursor += stepMs;
  }

  return slots;
}

export async function findAvailableSlotsAcrossDays(
  startDate: Date,
  numDays: number,
  durationMinutes: number,
  maxPerDay = 4
): Promise<{ date: Date; dayLabel: string; slots: BookableSlot[] }[]> {
  const results: { date: Date; dayLabel: string; slots: BookableSlot[] }[] = [];
  for (let i = 0; i < numDays; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const slots = await findAvailableSlotsForDay(d, durationMinutes, {
      maxSlots: maxPerDay,
      respectMeetingCap: true,
    });
    if (slots.length > 0) {
      results.push({ date: d, dayLabel: formatDayLabel(d), slots });
    }
  }
  return results;
}

export function formatShareableSlotsText(
  grouped: { dayLabel: string; slots: BookableSlot[] }[],
  durationMinutes: number,
  label?: string
): string {
  if (grouped.length === 0) {
    return `I'm fully booked right now for a ${durationMinutes}m ${label || 'meeting'}. Let me check next week!`;
  }
  const heading = `Here are my open ${durationMinutes}m slots${label ? ` for ${label}` : ''}:`;
  const lines = grouped.map(
    (g) => `• ${g.dayLabel} — ${g.slots.map((s) => s.timeLabel).join(', ')}`
  );
  return [heading, ...lines, '', 'Let me know which time works best for you!'].join('\n');
}

function toIcsUtc(dateIso: string): string {
  return dateIso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildIcsInvite(block: CalendarBlock): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NeuroNinja//Cozy Calendar//EN',
    'BEGIN:VEVENT',
    `UID:${block.blockId}@neuroninja.app`,
    `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
    `DTSTART:${toIcsUtc(block.startAtUtc)}`,
    `DTEND:${toIcsUtc(block.endAtUtc)}`,
    `SUMMARY:${block.title.replace(/\n/g, ' ')}`,
  ];
  if (block.notes) lines.push(`DESCRIPTION:${block.notes.replace(/\n/g, '\\n')}`);
  if (block.location) lines.push(`LOCATION:${block.location.replace(/\n/g, ' ')}`);
  if (block.meetingLink) lines.push(`URL:${block.meetingLink}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}
