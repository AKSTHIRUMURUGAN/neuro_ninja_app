import AsyncStorage from '@react-native-async-storage/async-storage';
import { getScopedPreferenceMemory, type CharacterMode } from './ai-memory';
import { buildOmnipotentContextSnapshot } from './neuro-ai-context';

export type BriefingKind = 'morning' | 'afternoon' | 'evening' | 'weekly';

export interface ProactiveBriefingCard {
  id: string;
  kind: BriefingKind;
  characterMode: CharacterMode;
  title: string;
  body: string;
  suggestedAction: string;
  generatedAt: string;
}

const BRIEFING_DEDUP_KEY = 'neuroninja_proactive_briefing_dedup_v1';

function isWithinQuietHours(now: Date, startHHmm: string, endHHmm: string): boolean {
  const [sh, sm] = startHHmm.split(':').map(Number);
  const [eh, em] = endHHmm.split(':').map(Number);
  const curMins = now.getHours() * 60 + now.getMinutes();
  const startMins = (sh || 22) * 60 + (sm || 30);
  const endMins = (eh || 6) * 60 + (em || 30);
  if (startMins <= endMins) {
    return curMins >= startMins && curMins <= endMins;
  }
  return curMins >= startMins || curMins <= endMins;
}

export function detectBriefingKindByHour(now = new Date()): BriefingKind {
  const h = now.getHours();
  if (now.getDay() === 0 && h >= 18) return 'weekly';
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

export async function generateProactiveBriefing(
  forceKind?: BriefingKind
): Promise<ProactiveBriefingCard | null> {
  const memory = await getScopedPreferenceMemory();
  if (!memory.proactiveSuggestionsEnabled && !forceKind) return null;

  const now = new Date();
  if (!forceKind && isWithinQuietHours(now, memory.quietHoursStart, memory.quietHoursEnd)) {
    return null;
  }

  const kind = forceKind || detectBriefingKindByHour(now);
  const todayKey = `${now.toISOString().slice(0, 10)}_${kind}`;
  if (!forceKind) {
    try {
      const lastKey = await AsyncStorage.getItem(BRIEFING_DEDUP_KEY);
      if (lastKey === todayKey) return null;
      await AsyncStorage.setItem(BRIEFING_DEDUP_KEY, todayKey);
    } catch {
      // ignore dedup storage error
    }
  }

  const snap = await buildOmnipotentContextSnapshot();

  if (kind === 'morning') {
    return {
      id: `brief_${Date.now()}`,
      kind: 'morning',
      characterMode: 'friendly_companion',
      title: 'Morning Briefing',
      body: `You have ${snap.timeline.tasksTodo} pending tasks, ${snap.habits.completedToday}/${snap.habits.total} habits done, and ₹${snap.finance.remainingToday} daily allowance left.`,
      suggestedAction: 'Plan my top 3 priorities for today',
      generatedAt: now.toISOString(),
    };
  }

  if (kind === 'afternoon') {
    return {
      id: `brief_${Date.now()}`,
      kind: 'afternoon',
      characterMode: 'health_companion',
      title: 'Afternoon Focus & Hydration Check',
      body: `Water intake: ${snap.health.waterMl}ml today. Screen time so far: ${snap.screenTime.formatted}. Take a 20-20-20 eye break and tackle 1 key task.`,
      suggestedAction: 'Log 250ml water and start a 25m focus session',
      generatedAt: now.toISOString(),
    };
  }

  if (kind === 'weekly') {
    return {
      id: `brief_${Date.now()}`,
      kind: 'weekly',
      characterMode: 'celebrator',
      title: 'Weekly Cross-Module Review',
      body: `Great effort this week! Today's habits: ${snap.habits.completedToday}/${snap.habits.total}, Monthly spend: ₹${snap.finance.monthlySpent}, Vitals steps: ${snap.health.steps}.`,
      suggestedAction: 'Give me a weekly wellness and finance review',
      generatedAt: now.toISOString(),
    };
  }

  return {
    id: `brief_${Date.now()}`,
    kind: 'evening',
    characterMode: 'sensei_mode',
    title: 'Evening Wind-Down Review',
    body: `${snap.timeline.tasksTodo} tasks left today. Spent ₹${snap.finance.dailySpent} today. Enable Night Eye Comfort before ${memory.sleepTime}.`,
    suggestedAction: 'Enable night eye comfort and summarize my day',
    generatedAt: now.toISOString(),
  };
}
