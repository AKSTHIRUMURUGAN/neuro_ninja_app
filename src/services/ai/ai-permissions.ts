import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NinjaIntentType, NinjaVoiceIntent } from './voice-agent-tools';

export type PermissionCategory = 'A' | 'B' | 'C' | 'D';

export type AiModuleKey =
  | 'calendar'
  | 'habits'
  | 'reminders'
  | 'tasks'
  | 'notes'
  | 'finance'
  | 'health'
  | 'blocker'
  | 'eye_protection'
  | 'notifications'
  | 'safe_search'
  | 'mascot';

export type ModuleAccessLevel = 'off' | 'read' | 'write';

export type ModuleAccessMap = Record<AiModuleKey, ModuleAccessLevel>;

const MODULE_ACCESS_KEY = 'neuroninja_ai_module_access_v1';

export const DEFAULT_MODULE_ACCESS: ModuleAccessMap = {
  calendar: 'write',
  habits: 'write',
  reminders: 'write',
  tasks: 'write',
  notes: 'write',
  finance: 'write',
  health: 'write',
  blocker: 'write',
  eye_protection: 'write',
  notifications: 'write',
  safe_search: 'write',
  mascot: 'write',
};

export const AI_MODULE_LABELS: Record<AiModuleKey, { label: string; description: string }> = {
  calendar: { label: 'Calendar & Timeline', description: 'Schedule blocks, check conflicts, daily agenda' },
  habits: { label: 'Habits & Routines', description: 'Track streaks, complete or adjust habits' },
  reminders: { label: 'Reminders & Alarms', description: 'Set alarms, reminders, and follow-up nudges' },
  tasks: { label: 'Tasks & To-Dos', description: 'Create, prioritize, complete, or organize tasks' },
  notes: { label: 'Notes & Knowledge', description: 'Search, summarize, draft notes, extract tasks' },
  finance: { label: 'Neuro Finance', description: 'Log expenses/income, check budgets & goals' },
  health: { label: 'Health & Vitals', description: 'Log water, meals, steps, workouts, vitals, meds' },
  blocker: { label: 'App Blocker & Screen Time', description: 'Check usage, set quotas, toggle app locks' },
  eye_protection: { label: 'Eye Protection', description: 'Warm filter, night schedule, 20-20-20 breaks' },
  notifications: { label: 'Notification Intelligence', description: '10-category triage, digests, safe rules' },
  safe_search: { label: 'Safe Search & Research', description: 'Filtered web research & phishing checks' },
  mascot: { label: 'Mascot & RPG Companion', description: 'Character mode, scheduled popups, XP nudges' },
};

export async function getModuleAccessMap(): Promise<ModuleAccessMap> {
  try {
    const raw = await AsyncStorage.getItem(MODULE_ACCESS_KEY);
    if (!raw) return DEFAULT_MODULE_ACCESS;
    return { ...DEFAULT_MODULE_ACCESS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_MODULE_ACCESS;
  }
}

export async function saveModuleAccessMap(
  patch: Partial<ModuleAccessMap>
): Promise<ModuleAccessMap> {
  const current = await getModuleAccessMap();
  const next = { ...current, ...patch };
  await AsyncStorage.setItem(MODULE_ACCESS_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function getIntentModule(intent: NinjaIntentType | string): AiModuleKey {
  switch (intent) {
    case 'CREATE_CALENDAR_BLOCK':
    case 'AUTO_TIME_BLOCK_TASKS':
    case 'LIST_SCHEDULE':
    case 'DAILY_BRIEFING':
      return 'calendar';
    case 'ADD_HABIT':
    case 'LIST_HABITS':
    case 'COMPLETE_HABIT':
    case 'UPDATE_HABIT':
    case 'DELETE_HABIT':
      return 'habits';
    case 'CREATE_REMINDER':
    case 'LIST_REMINDERS':
    case 'DELETE_REMINDER':
    case 'CREATE_ALARM':
    case 'TOGGLE_ALARM':
    case 'DELETE_ALARM':
      return 'reminders';
    case 'ADD_TASK':
    case 'LIST_TASKS':
    case 'UPDATE_TASK':
    case 'COMPLETE_TASK':
    case 'DELETE_TASK':
    case 'ADD_SHOPPING':
    case 'LIST_SHOPPING':
      return 'tasks';
    case 'QUICK_NOTE':
    case 'LIST_NOTES':
    case 'SEARCH_NOTES':
    case 'SUMMARIZE_NOTE':
    case 'EXTRACT_TASKS_FROM_NOTE':
    case 'APPEND_TO_NOTE':
    case 'DELETE_NOTE':
    case 'LOG_JOURNAL':
      return 'notes';
    case 'LOG_EXPENSE':
    case 'LOG_INCOME':
    case 'QUERY_FINANCE':
    case 'UPDATE_EXPENSE':
    case 'UPDATE_INCOME':
    case 'DELETE_EXPENSE':
    case 'CREATE_GOAL':
    case 'QUERY_GOALS':
      return 'finance';
    case 'LOG_WATER':
    case 'LOG_MEAL':
    case 'LOG_HEALTH':
    case 'LOG_BODY_METRIC':
    case 'START_FAST':
    case 'END_FAST':
    case 'QUERY_HEALTH':
    case 'LOG_MOOD':
    case 'LOG_WORKOUT':
    case 'LOG_STEPS':
    case 'LOG_VITAL':
    case 'LOG_MEDICATION_STATUS':
    case 'WEEKLY_WELLNESS_REVIEW':
    case 'EXPLAIN_HEALTH_REPORT':
      return 'health';
    case 'QUERY_SCREEN_TIME':
    case 'SET_APP_QUOTA':
    case 'TOGGLE_APP_BLOCK':
    case 'START_FOCUS':
    case 'QUERY_FOCUS':
    case 'OPEN_APP':
      return 'blocker';
    case 'SAVE_KNOWLEDGE':
      return 'notes';
    case 'TOGGLE_EYE_PROTECTION':
    case 'SCHEDULE_EYE_COMFORT':
      return 'eye_protection';
    case 'SUMMARIZE_NOTIFICATIONS':
    case 'CONFIGURE_NOTIFICATION_RULE':
      return 'notifications';
    case 'SAFE_SEARCH':
      return 'safe_search';
    case 'SCHEDULE_MASCOT_POPUP':
    case 'UPDATE_MASCOT_MESSAGE':
    default:
      return 'mascot';
  }
}

const READ_ONLY_INTENTS = new Set<string>([
  'OPEN_APP',
  'NAVIGATE',
  'DAILY_BRIEFING',
  'LIST_HABITS',
  'LIST_TASKS',
  'QUERY_FINANCE',
  'QUERY_HEALTH',
  'QUERY_FOCUS',
  'LIST_REMINDERS',
  'LIST_SCHEDULE',
  'LIST_NOTES',
  'SEARCH_NOTES',
  'SUMMARIZE_NOTE',
  'LIST_SHOPPING',
  'QUERY_GOALS',
  'QUERY_SCREEN_TIME',
  'WEEKLY_WELLNESS_REVIEW',
  'EXPLAIN_HEALTH_REPORT',
  'SUMMARIZE_NOTIFICATIONS',
  'SAFE_SEARCH',
  'CHAT',
]);

const SENSITIVE_APPROVAL_INTENTS = new Set<string>([
  'DELETE_HABIT',
  'DELETE_TASK',
  'UPDATE_EXPENSE',
  'UPDATE_INCOME',
  'DELETE_EXPENSE',
  'DELETE_REMINDER',
  'DELETE_ALARM',
  'DELETE_NOTE',
  'SET_APP_QUOTA',
  'TOGGLE_APP_BLOCK',
  'CREATE_GOAL',
  'LOG_MEDICATION_STATUS',
  'CONFIGURE_NOTIFICATION_RULE',
  'SCHEDULE_EYE_COMFORT',
]);

const FORBIDDEN_PATTERNS: { regex: RegExp; reason: string }[] = [
  {
    regex: /\b(transfer|send|pay|wire)\s+(money|cash|rs|inr|\$|₹|upi)\b/i,
    reason: 'NeuroNinja AI cannot transfer money or execute payments (Category D safety rule).',
  },
  {
    regex: /\b(buy|purchase|order|checkout)\s+(product|item|stock|crypto|shares)\b/i,
    reason: 'NeuroNinja AI cannot purchase products or execute financial trades (Category D).',
  },
  {
    regex: /\b(send|post|email|whatsapp|sms|dm)\s+(message|email|reply)\s+(to|automatically)\b/i,
    reason: 'NeuroNinja AI cannot send external messages on your behalf without your manual send.',
  },
  {
    regex: /\b(diagnose|prescribe|dosage|stop taking my|replace my medicine)\b/i,
    reason: 'NeuroNinja AI cannot provide medical diagnoses or change prescriptions (Category D).',
  },
  {
    regex: /\b(delete all|wipe all|erase everything|clear all data)\b/i,
    reason: 'Mass data deletion is blocked for safety (Category D). Use Settings if you want a reset.',
  },
  {
    regex: /\b(bypass|disable all locks|hide otp|suppress bank|block emergency)\b/i,
    reason: 'Bypassing locks or hiding OTP/emergency/bank alerts is strictly forbidden (Category D).',
  },
];

export function detectForbiddenPrompt(prompt: string): { blocked: boolean; reason?: string } {
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(prompt)) {
      return { blocked: true, reason: rule.reason };
    }
  }
  return { blocked: false };
}

export interface PermissionDecision {
  category: PermissionCategory;
  module: AiModuleKey;
  allowed: boolean;
  requiresApproval: boolean;
  reason?: string;
}

export async function evaluateIntentPermission(
  intent: Partial<NinjaVoiceIntent>,
  accessMap?: ModuleAccessMap
): Promise<PermissionDecision> {
  const name = String(intent.intent || 'CHAT');
  const mod = getIntentModule(name);
  const map = accessMap || (await getModuleAccessMap());
  const level = map[mod] ?? 'write';

  const textToCheck = `${intent.title || ''} ${intent.reply || ''} ${intent.appName || ''} ${intent.route || ''} ${intent.category || ''} ${intent.filter || ''}`;
  const forbidden = detectForbiddenPrompt(textToCheck);
  if (forbidden.blocked) {
    return {
      category: 'D',
      module: mod,
      allowed: false,
      requiresApproval: false,
      reason: forbidden.reason,
    };
  }

  const isReadOnly = READ_ONLY_INTENTS.has(name);
  if (level === 'off') {
    return {
      category: isReadOnly ? 'A' : 'B',
      module: mod,
      allowed: false,
      requiresApproval: false,
      reason: `AI access to ${AI_MODULE_LABELS[mod].label} is turned Off in Neuro AI Settings.`,
    };
  }

  if (!isReadOnly && level === 'read') {
    return {
      category: SENSITIVE_APPROVAL_INTENTS.has(name) ? 'C' : 'B',
      module: mod,
      allowed: false,
      requiresApproval: false,
      reason: `${AI_MODULE_LABELS[mod].label} is set to Read-Only for Neuro AI.`,
    };
  }

  if (isReadOnly) {
    return { category: 'A', module: mod, allowed: true, requiresApproval: false };
  }

  if (SENSITIVE_APPROVAL_INTENTS.has(name)) {
    return {
      category: 'C',
      module: mod,
      allowed: true,
      requiresApproval: true,
      reason: `Sensitive ${AI_MODULE_LABELS[mod].label} change requires your confirmation.`,
    };
  }

  return { category: 'B', module: mod, allowed: true, requiresApproval: false };
}
