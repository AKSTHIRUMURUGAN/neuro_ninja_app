import type { CozyIconName } from '../../constants/cozy-icons';
import { parseTaskNaturalLanguage } from '../tasks/nlp-parser';

export type QuickAddItemType = 'task' | 'reminder' | 'expense' | 'water' | 'habit';

export interface QuickAddParsedItem {
  id: string;
  rawSegment: string;
  type: QuickAddItemType;
  title: string;
  clayIcon: CozyIconName;
  amount?: number;
  waterMl?: number;
  habitId?: string;
  habitTitle?: string;
  dueLocal?: string;
  dueLabel?: string;
  confused?: boolean;
  candidateTypes?: [QuickAddItemType, QuickAddItemType];
}

export interface QuickAddHabitMatchCandidate {
  id: string;
  title: string;
}

const DEFAULT_HABIT_KEYWORDS = [
  'gym',
  'meditate',
  'meditation',
  'read',
  'reading',
  'sleep',
  'workout',
  'walk',
  'walking',
  'yoga',
  'journal',
  'run',
  'running',
  'stretch',
];

export const QUICK_ADD_TYPE_META: Record<
  QuickAddItemType,
  { label: string; clayIcon: CozyIconName }
> = {
  task: { label: 'Task', clayIcon: 'task' },
  reminder: { label: 'Reminder', clayIcon: 'reminders' },
  expense: { label: 'Expense', clayIcon: 'wallet' },
  water: { label: 'Water', clayIcon: 'vitals' },
  habit: { label: 'Habit', clayIcon: 'habit' },
};

export const QUICK_ADD_TYPE_ORDER: QuickAddItemType[] = [
  'task',
  'reminder',
  'expense',
  'water',
  'habit',
];

function splitCommaSegments(input: string): string[] {
  // Split on commas (or " and " only when not inside a money number)
  return input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseMoneySegment(seg: string): {
  isExplicitMoney: boolean;
  amount?: number;
  title: string;
} {
  // Explicit currency words/symbols: "50rs", "Rs 50", "50 rupees", "₹50", "paid 100", "spent 250"
  const explicitRegex =
    /(?:₹\s*(\d+(?:\.\d+)?)|(?:rs\.?|inr|rupees?)\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:rs\.?|inr|rupees?)|\b(?:paid|spent|bought)\s+(?:rs\.?|₹)?\s*(\d+(?:\.\d+)?))/i;
  const m = seg.match(explicitRegex);
  if (m) {
    const rawNum = m[1] || m[2] || m[3] || m[4];
    const amount = rawNum ? Math.round(parseFloat(rawNum)) : undefined;
    const cleaned = seg
      .replace(m[0], '')
      .replace(/\b(paid|spent|bought|for|on|rs\.?|rupees?|inr|₹)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      isExplicitMoney: true,
      amount,
      title: cleaned || 'Expense',
    };
  }

  // Bare trailing number with no time unit (e.g., "milk 60", "coffee 50") -> ambiguous
  const bareNumMatch = seg.match(/^([a-zA-Z\s]{2,28})\s+(\d{1,5})$/);
  if (bareNumMatch) {
    return {
      isExplicitMoney: false,
      amount: parseInt(bareNumMatch[2], 10),
      title: bareNumMatch[1].trim(),
    };
  }

  return { isExplicitMoney: false, title: seg };
}

function parseWaterSegment(seg: string): { isWater: boolean; ml: number; title: string } {
  const isWater = /\b(drank|drink|water|glass|glasses|ml|litre|liter|hydrat\w*)\b/i.test(seg);
  if (!isWater) return { isWater: false, ml: 0, title: seg };

  const mlMatch = seg.match(/(\d+)\s*ml\b/i);
  const glassMatch = seg.match(/(\d+)\s*glass(?:es)?\b/i);
  const ml = mlMatch
    ? Math.max(50, Math.min(3000, parseInt(mlMatch[1], 10)))
    : glassMatch
      ? Math.max(1, Math.min(12, parseInt(glassMatch[1], 10))) * 250
      : 250;

  return {
    isWater: true,
    ml,
    title: ml >= 1000 ? `Water (${(ml / 1000).toFixed(1)}L)` : `Water (${ml}ml)`,
  };
}

function matchHabitSegment(
  seg: string,
  userHabits: QuickAddHabitMatchCandidate[]
): QuickAddHabitMatchCandidate | null {
  const lower = seg.toLowerCase();
  for (const h of userHabits) {
    const hLower = h.title.toLowerCase();
    if (lower === hLower || lower.includes(hLower) || hLower.includes(lower)) {
      if (lower.length >= 3) {
        return h;
      }
    }
  }
  for (const kw of DEFAULT_HABIT_KEYWORDS) {
    if (new RegExp(`\\b${kw}\\b`, 'i').test(lower)) {
      // Try matching an existing user habit with that keyword
      const matched = userHabits.find((h) => h.title.toLowerCase().includes(kw));
      if (matched) return matched;
      return { id: `kw_${kw}`, title: kw.charAt(0).toUpperCase() + kw.slice(1) };
    }
  }
  return null;
}

export function parseQuickAddInput(
  rawInput: string,
  userHabits: QuickAddHabitMatchCandidate[] = [],
  now: Date = new Date()
): QuickAddParsedItem[] {
  const segments = splitCommaSegments(rawInput);
  return segments.map((seg, idx) => {
    const id = `qa_${idx}_${seg.slice(0, 12).replace(/\W+/g, '_')}`;

    // 1. Water check
    const water = parseWaterSegment(seg);
    if (water.isWater) {
      return {
        id,
        rawSegment: seg,
        type: 'water',
        title: water.title,
        clayIcon: 'vitals',
        waterMl: water.ml,
      };
    }

    // 2. Money check
    const money = parseMoneySegment(seg);
    if (money.isExplicitMoney && money.amount !== undefined) {
      return {
        id,
        rawSegment: seg,
        type: 'expense',
        title: money.title,
        clayIcon: 'wallet',
        amount: money.amount,
      };
    }

    // 3. Call / Message + name -> Reminder task
    const callMatch = seg.match(/^(call|msg|message|text|ping|whatsapp)\s+(.+)/i);
    if (callMatch) {
      const nlp = parseTaskNaturalLanguage(seg, now);
      return {
        id,
        rawSegment: seg,
        type: 'reminder',
        title: nlp.cleanTitle || seg,
        clayIcon: 'reminders',
        dueLocal: nlp.dueLocal,
        dueLabel: nlp.dueDateLabel || 'Reminder',
      };
    }

    // 4. NLP date/time check (e.g. "gym 6am", "study tomorrow")
    const nlp = parseTaskNaturalLanguage(seg, now);
    const hasTimeOrDate = Boolean(nlp.dueLocal || nlp.dueDateLabel);

    // 5. Habit match (if no explicit future reminder date like "tomorrow 6am" or if user wants habit log)
    const habitMatch = matchHabitSegment(nlp.cleanTitle || seg, userHabits);
    if (habitMatch && !hasTimeOrDate) {
      return {
        id,
        rawSegment: seg,
        type: 'habit',
        title: habitMatch.title,
        clayIcon: 'habit',
        habitId: habitMatch.id.startsWith('kw_') ? undefined : habitMatch.id,
        habitTitle: habitMatch.title,
      };
    }

    // 6. Confused / Ambiguous item (bare number like "coffee 50" with no unit/time)
    if (!money.isExplicitMoney && money.amount !== undefined && !hasTimeOrDate) {
      return {
        id,
        rawSegment: seg,
        type: 'expense',
        title: money.title,
        clayIcon: 'wallet',
        amount: money.amount,
        confused: true,
        candidateTypes: ['task', 'expense'],
      };
    }

    // 7. Task (with reminder time or plain inbox)
    return {
      id,
      rawSegment: seg,
      type: 'task',
      title: nlp.cleanTitle || seg,
      clayIcon: 'task',
      dueLocal: nlp.dueLocal,
      dueLabel: nlp.dueDateLabel,
    };
  });
}

export function cycleQuickAddItemType(item: QuickAddParsedItem): QuickAddParsedItem {
  const idx = QUICK_ADD_TYPE_ORDER.indexOf(item.type);
  const nextType = QUICK_ADD_TYPE_ORDER[(idx + 1) % QUICK_ADD_TYPE_ORDER.length];
  const meta = QUICK_ADD_TYPE_META[nextType];
  return {
    ...item,
    type: nextType,
    clayIcon: meta.clayIcon,
    confused: false,
  };
}
