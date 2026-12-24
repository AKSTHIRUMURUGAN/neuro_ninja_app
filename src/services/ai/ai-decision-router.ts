import type { MascotBuddy } from '../../constants/mascots';
import { callOpenRouterDecisionJson } from './openrouter-gateway';

export interface ChainedStepPlan {
  action:
    | 'OPEN_APP'
    | 'SEARCH_CONTACT'
    | 'TYPE_TEXT'
    | 'CLICK_NODE'
    | 'PLAY_MEDIA'
    | 'SEND_WHATSAPP'
    | 'SEND_SMS'
    | 'CALL_CONTACT'
    | 'TOGGLE_FLASHLIGHT'
    | 'SET_VOLUME'
    | 'SET_TIMER'
    | 'OPEN_CAMERA'
    | 'NAVIGATE_APP';
  target?: string;
  query?: string;
  text?: string;
  route?: string;
  value?: number | boolean;
  requiresConfirmation?: boolean;
}

export interface SmartDecisionResult {
  buddy: MascotBuddy;
  intentKind: 'action_chain' | 'buddy_chat' | 'lifeos_tool' | 'memory_query';
  confidence: number;
  requiresConfirmation: boolean;
  summary: string;
  steps: ChainedStepPlan[];
  modelUsed?: string;
  latencyMs: number;
}

export type NotifTriageLabel = 'urgent' | 'digest' | 'suppress_dopamine';

export interface NotifTriageDecision {
  label: NotifTriageLabel;
  reason: string;
  confidence: number;
  modelUsed?: string;
}

const VALID_BUDDIES = new Set<MascotBuddy>([
  'kage',
  'kani',
  'uyir',
  'amaidhi',
  'padippu',
  'kaval',
]);

export async function decideSmartActionAndBuddy(
  userPrompt: string
): Promise<SmartDecisionResult | null> {
  const systemPrompt = `You are NeuroNinja's fast action & buddy decision router.
Classify the user's natural request into STRICT JSON:
{
  "buddy": "kage|kani|uyir|amaidhi|padippu|kaval",
  "intentKind": "action_chain|buddy_chat|lifeos_tool|memory_query",
  "confidence": 0.0,
  "requiresConfirmation": false,
  "summary": "short 1-line summary",
  "steps": [
    {"action":"OPEN_APP|SEARCH_CONTACT|TYPE_TEXT|CLICK_NODE|PLAY_MEDIA|SEND_WHATSAPP|SEND_SMS|CALL_CONTACT|TOGGLE_FLASHLIGHT|SET_VOLUME|SET_TIMER|OPEN_CAMERA|NAVIGATE_APP","target":"","query":"","text":"","route":"","value":null,"requiresConfirmation":false}
  ]
}
Buddy guide:
- kage: leader, focus, alarms, general OS actions
- kani: money, expenses, budget, investments
- uyir: health, water, fasting, workouts, sleep, medicine
- amaidhi: stress, mood, anxiety, calm, breathing, journal, CBT
- padippu: study, tasks, notes, calendar, brain games
- kaval: app blocking, reels shield, safety, family controls
Rules:
- Max 3 steps.
- Set requiresConfirmation=true for ANY send/call/delete/payment action.
- For "open whatsapp search amma and send hi", return OPEN_APP(WhatsApp) -> SEND_WHATSAPP(target="Amma", text="hi", requiresConfirmation=true).
- Return ONLY JSON.`;

  const res = await callOpenRouterDecisionJson<Partial<SmartDecisionResult>>(
    'decision_planner',
    systemPrompt,
    userPrompt,
    { temperature: 0.05, maxTokens: 320 }
  );

  if (!res.ok || !res.data) return null;

  const buddy: MascotBuddy = VALID_BUDDIES.has(res.data.buddy as MascotBuddy)
    ? (res.data.buddy as MascotBuddy)
    : 'kage';

  const steps = Array.isArray(res.data.steps) ? res.data.steps.slice(0, 3) : [];
  const hasSensitiveStep = steps.some((s) =>
    s.action === 'SEND_WHATSAPP' ||
    s.action === 'SEND_SMS' ||
    s.action === 'CALL_CONTACT' ||
    Boolean(s.requiresConfirmation)
  );

  return {
    buddy,
    intentKind: res.data.intentKind ?? (steps.length > 0 ? 'action_chain' : 'buddy_chat'),
    confidence: typeof res.data.confidence === 'number' ? res.data.confidence : 0.7,
    requiresConfirmation: Boolean(res.data.requiresConfirmation) || hasSensitiveStep,
    summary: res.data.summary ?? userPrompt.slice(0, 60),
    steps,
    modelUsed: res.modelUsed,
    latencyMs: res.latencyMs,
  };
}

export async function switchBuddyFast(userPrompt: string): Promise<MascotBuddy | null> {
  const systemPrompt = `Pick the single best NeuroNinja buddy for this message.
Options:
- kage (focus, discipline, alarms, OS commands)
- kani (finance, budget, expenses, income)
- uyir (body, water, sleep, fasting, medicine, fitness)
- amaidhi (emotions, stress, anxiety, calm, meditation, CBT)
- padippu (study, tasks, notes, calendar, brain games)
- kaval (app blocker, reels shield, curfew, safety)
Respond ONLY JSON: {"buddy":"kage"}`;

  const res = await callOpenRouterDecisionJson<{ buddy?: string }>(
    'buddy_switch',
    systemPrompt,
    userPrompt,
    { temperature: 0, maxTokens: 40 }
  );
  if (!res.ok || !res.data?.buddy) return null;
  const b = res.data.buddy.toLowerCase() as MascotBuddy;
  return VALID_BUDDIES.has(b) ? b : null;
}

export async function triageNotificationWithAi(input: {
  appName: string;
  title: string;
  body: string;
}): Promise<NotifTriageDecision | null> {
  const systemPrompt = `Classify this mobile notification for a focus/anti-doomscroll app.
Labels:
- urgent: real human message, OTP, bank alert, medical, work deadline, emergency
- digest: useful update that can wait quietly in inbox
- suppress_dopamine: promotional push, social bait, likes/reels hype, spam
Respond ONLY JSON: {"label":"urgent|digest|suppress_dopamine","reason":"short","confidence":0.8}`;

  const res = await callOpenRouterDecisionJson<{
    label?: NotifTriageLabel;
    reason?: string;
    confidence?: number;
  }>(
    'notif_triage',
    systemPrompt,
    `App: ${input.appName}\nTitle: ${input.title}\nBody: ${input.body}`,
    { temperature: 0, maxTokens: 80 }
  );

  if (!res.ok || !res.data?.label) return null;
  return {
    label: res.data.label,
    reason: res.data.reason ?? '',
    confidence: typeof res.data.confidence === 'number' ? res.data.confidence : 0.7,
    modelUsed: res.modelUsed,
  };
}
