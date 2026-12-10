import AsyncStorage from '@react-native-async-storage/async-storage';
import { recordAiActivity, markAiActivityUndone, type AiActivityEntry } from './ai-activity-log';
import { formatMemoryForPrompt, getScopedPreferenceMemory } from './ai-memory';
import {
  detectForbiddenPrompt,
  evaluateIntentPermission,
  getModuleAccessMap,
  type PermissionCategory,
} from './ai-permissions';
import { buildMultiModulePlanFromPrompt, type MultiModulePlan } from './ai-planner';
import { localLlmService } from './local-llm-service';
import { buildOmnipotentContextSnapshot, type OmnipotentContextSnapshot } from './neuro-ai-context';
import { PROMPT_INJECTION_GUARDRAIL } from './prompt-sanitizer';
import {
  executeVoiceAgentTool,
  type NinjaIntentType,
  type NinjaVoiceIntent,
  type VoiceToolResult,
} from './voice-agent-tools';

export type AiProviderMode = 'auto' | 'gemini' | 'openrouter' | 'local';

export interface AiProviderConfig {
  mode: AiProviderMode;
  geminiApiKey: string;
  geminiModel: string;
  openrouterApiKey: string;
  openrouterModel: string;
}

const PROVIDER_CONFIG_KEY = 'neuroninja_ai_provider_config_v1';

export const DEFAULT_AI_PROVIDER_CONFIG: AiProviderConfig = {
  mode: 'auto',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openrouterApiKey: '',
  openrouterModel: 'google/gemini-2.5-flash',
};

export async function getAiProviderConfig(): Promise<AiProviderConfig> {
  try {
    const raw = await AsyncStorage.getItem(PROVIDER_CONFIG_KEY);
    if (!raw) return DEFAULT_AI_PROVIDER_CONFIG;
    return { ...DEFAULT_AI_PROVIDER_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AI_PROVIDER_CONFIG;
  }
}

export async function saveAiProviderConfig(
  patch: Partial<AiProviderConfig>
): Promise<AiProviderConfig> {
  const current = await getAiProviderConfig();
  const next = { ...current, ...patch };
  await AsyncStorage.setItem(PROVIDER_CONFIG_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export interface PendingApprovalItem {
  id: string;
  intent: NinjaVoiceIntent;
  category: PermissionCategory;
  reason: string;
}

export interface NeuroAiResponse {
  reply: string;
  providerUsed: 'Gemini' | 'OpenRouter' | 'Local GGUF' | 'Offline Engine' | 'Safety Guard';
  executedActions: VoiceToolResult[];
  pendingApprovals?: PendingApprovalItem[];
  pendingPlan?: MultiModulePlan;
  snapshot: OmnipotentContextSnapshot;
  error?: string;
}

const TOOL_SYSTEM_INSTRUCTIONS = `You are Neuro AI, the user's personal life OS & productivity companion inside NeuroNinja.
You have permission-scoped access to Calendar, Habits, Reminders/Alarms, Tasks, Notes, Finance, Health, App Blocker, Eye Protection, Notification Intelligence, Safe Search, and the Floating Mascot Overlay.
${PROMPT_INJECTION_GUARDRAIL}

Always respond with VALID JSON (no extra prose outside JSON):
{
  "reply": "Concise, helpful, personalized response in the user's Character Mode & tone.",
  "toolCalls": [
    {
      "intent": "ONE_OF_VALID_INTENTS",
      "title": "optional string",
      "amount": 0,
      "category": "optional string",
      "minutes": 30,
      "timeText": "e.g. 6:00 pm or in 30 minutes",
      "appName": "optional app name",
      "score": 8,
      "filter": "optional tone or status",
      "reply": "optional custom mascot message or note body"
    }
  ]
}

Valid intents:
- Screen Time: QUERY_SCREEN_TIME, SET_APP_QUOTA, TOGGLE_APP_BLOCK, START_FOCUS
- Habits: ADD_HABIT, LIST_HABITS, COMPLETE_HABIT, UPDATE_HABIT, DELETE_HABIT
- Tasks/Timeline/Reminders/Alarms: ADD_TASK, LIST_TASKS, UPDATE_TASK, COMPLETE_TASK, DELETE_TASK, CREATE_REMINDER, LIST_REMINDERS, DELETE_REMINDER, CREATE_ALARM, TOGGLE_ALARM, DELETE_ALARM, CREATE_CALENDAR_BLOCK, LIST_SCHEDULE, SCHEDULE_MASCOT_POPUP
- Notes & Knowledge: QUICK_NOTE, LIST_NOTES, SEARCH_NOTES, SUMMARIZE_NOTE, EXTRACT_TASKS_FROM_NOTE, APPEND_TO_NOTE, DELETE_NOTE
- Finance: LOG_EXPENSE, LOG_INCOME, QUERY_FINANCE, DELETE_EXPENSE, CREATE_GOAL, QUERY_GOALS
- Health: LOG_WATER, LOG_MEAL, LOG_MOOD, LOG_WORKOUT, LOG_STEPS, LOG_VITAL, LOG_MEDICATION_STATUS, WEEKLY_WELLNESS_REVIEW, EXPLAIN_HEALTH_REPORT, START_FAST, END_FAST, QUERY_HEALTH
- Eye Care, Notifications & Safe Search: TOGGLE_EYE_PROTECTION, SCHEDULE_EYE_COMFORT, SUMMARIZE_NOTIFICATIONS, CONFIGURE_NOTIFICATION_RULE, SAFE_SEARCH
- Mascot: UPDATE_MASCOT_MESSAGE
- General: DAILY_BRIEFING, CHAT (use empty toolCalls [] for pure Q&A).`;

function extractJsonPayload(rawText: string): { reply: string; toolCalls?: Partial<NinjaVoiceIntent>[] } | null {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed.reply === 'string') return parsed;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1));
        if (parsed && typeof parsed.reply === 'string') return parsed;
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function callGemini(
  prompt: string,
  contextText: string,
  apiKey: string,
  model: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model || 'gemini-2.5-flash'
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `${TOOL_SYSTEM_INSTRUCTIONS}\n\nLIVE USER STATE:\n${contextText}\n\nUSER REQUEST:\n${prompt}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned empty response');
  return text;
}

async function callOpenRouter(
  prompt: string,
  contextText: string,
  apiKey: string,
  model: string
): Promise<string> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'X-Title': 'NeuroNinja LifeOS',
    },
    body: JSON.stringify({
      model: model || 'google/gemini-2.5-flash',
      models: [
        model || 'google/gemini-2.5-flash',
        'anthropic/claude-3.5-haiku',
        'meta-llama/llama-3.3-70b-instruct',
      ],
      messages: [
        { role: 'system', content: `${TOOL_SYSTEM_INSTRUCTIONS}\n\nLIVE USER STATE:\n${contextText}` },
        { role: 'user', content: prompt },
      ],
      temperature: 0.35,
    }),
  });
  if (!res.ok) {
    throw new Error(`OpenRouter HTTP ${res.status}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenRouter returned empty response');
  return text;
}

export async function executePermissionCheckedIntent(
  intentObj: NinjaVoiceIntent
): Promise<{
  executed?: VoiceToolResult;
  pendingApproval?: PendingApprovalItem;
  blockedMessage?: string;
}> {
  const accessMap = await getModuleAccessMap();
  const decision = await evaluateIntentPermission(intentObj, accessMap);

  if (!decision.allowed) {
    return { blockedMessage: decision.reason || 'Action blocked by Neuro AI safety rules.' };
  }

  if (decision.requiresApproval) {
    return {
      pendingApproval: {
        id: `apr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        intent: intentObj,
        category: decision.category,
        reason: decision.reason || 'Sensitive action requires confirmation.',
      },
    };
  }

  const res = await executeVoiceAgentTool(intentObj);
  if (decision.category === 'B' && res.ok) {
    await recordAiActivity({
      module: decision.module,
      category: 'B',
      actionLabel: res.displayTitle || intentObj.intent,
      summary: res.spokenReply,
      intent: intentObj,
    });
  }
  return { executed: res };
}

export async function approvePendingToolCall(intentObj: NinjaVoiceIntent): Promise<VoiceToolResult> {
  const res = await executeVoiceAgentTool(intentObj);
  if (res.ok) {
    const decision = await evaluateIntentPermission(intentObj);
    await recordAiActivity({
      module: decision.module,
      category: decision.category,
      actionLabel: res.displayTitle || intentObj.intent,
      summary: res.spokenReply,
      intent: intentObj,
    });
  }
  return res;
}

export async function executeApprovedPlan(plan: MultiModulePlan): Promise<VoiceToolResult[]> {
  const results: VoiceToolResult[] = [];
  for (const step of plan.steps) {
    if (!step.selected) continue;
    const res = await approvePendingToolCall(step.intent);
    results.push(res);
  }
  return results;
}

export async function undoAiActivityEntry(entry: AiActivityEntry): Promise<VoiceToolResult> {
  const res = await executeVoiceAgentTool({ intent: 'UNDO_LAST', reply: '' });
  await markAiActivityUndone(entry.id);
  return {
    ok: res.ok,
    displayTitle: 'AI Change Undone',
    spokenReply: res.ok ? `Reverted: ${entry.actionLabel}.` : res.spokenReply,
  };
}

export async function runNeuroAiCommand(userPrompt: string): Promise<NeuroAiResponse> {
  const [config, snapshot, memory] = await Promise.all([
    getAiProviderConfig(),
    buildOmnipotentContextSnapshot(),
    getScopedPreferenceMemory(),
  ]);

  // 1. Category D Hard Safety Guardrail
  const forbidden = detectForbiddenPrompt(userPrompt);
  if (forbidden.blocked) {
    return {
      reply: forbidden.reason || 'This action is blocked by NeuroNinja safety rules.',
      providerUsed: 'Safety Guard',
      executedActions: [],
      snapshot,
    };
  }

  // 2. Multi-step Cross-Module Plan Detection (Preview + Approval)
  const proposedPlan = buildMultiModulePlanFromPrompt(userPrompt);
  if (proposedPlan) {
    return {
      reply: `I prepared a ${proposedPlan.steps.length}-step plan for "${proposedPlan.planTitle}". Review the steps below and tap Approve Plan to execute.`,
      providerUsed: 'Offline Engine',
      executedActions: [],
      pendingPlan: proposedPlan,
      snapshot,
    };
  }

  const enrichedContext = `${snapshot.promptSummary}\nSCOPED_PREFERENCES: ${formatMemoryForPrompt(memory)}`;

  const tryGemini = (config.mode === 'auto' || config.mode === 'gemini') && Boolean(config.geminiApiKey.trim());
  const tryOpenRouter =
    (config.mode === 'auto' || config.mode === 'openrouter') && Boolean(config.openrouterApiKey.trim());

  let rawModelText: string | null = null;
  let providerUsed: NeuroAiResponse['providerUsed'] = 'Offline Engine';
  let lastError: string | undefined;

  if (tryGemini) {
    try {
      rawModelText = await callGemini(userPrompt, enrichedContext, config.geminiApiKey.trim(), config.geminiModel);
      providerUsed = 'Gemini';
    } catch (e: any) {
      lastError = e?.message || 'Gemini failed';
    }
  }

  if (!rawModelText && tryOpenRouter) {
    try {
      rawModelText = await callOpenRouter(
        userPrompt,
        enrichedContext,
        config.openrouterApiKey.trim(),
        config.openrouterModel
      );
      providerUsed = 'OpenRouter';
    } catch (e: any) {
      lastError = e?.message || 'OpenRouter failed';
    }
  }

  if (rawModelText) {
    const parsed = extractJsonPayload(rawModelText);
    const executedActions: VoiceToolResult[] = [];
    const pendingApprovals: PendingApprovalItem[] = [];
    const blockedNotes: string[] = [];

    if (parsed?.toolCalls && Array.isArray(parsed.toolCalls)) {
      for (const tc of parsed.toolCalls) {
        if (!tc.intent || tc.intent === 'CHAT') continue;
        const intentObj: NinjaVoiceIntent = {
          intent: tc.intent as NinjaIntentType,
          reply: tc.reply || parsed.reply,
          title: tc.title,
          amount: tc.amount,
          category: tc.category,
          minutes: tc.minutes,
          timeText: tc.timeText,
          appName: tc.appName,
          score: tc.score,
          filter: tc.filter,
        };
        const outcome = await executePermissionCheckedIntent(intentObj);
        if (outcome.executed) executedActions.push(outcome.executed);
        if (outcome.pendingApproval) pendingApprovals.push(outcome.pendingApproval);
        if (outcome.blockedMessage) blockedNotes.push(outcome.blockedMessage);
      }
    }
    const baseReply = parsed?.reply || rawModelText;
    const finalReply =
      blockedNotes.length > 0 ? `${baseReply}\n\nSafety Note: ${blockedNotes.join(' ')}` : baseReply;
    return {
      reply: finalReply,
      providerUsed,
      executedActions,
      pendingApprovals: pendingApprovals.length > 0 ? pendingApprovals : undefined,
      snapshot,
      error: lastError,
    };
  }

  // Offline fast-match for Mascot Popup & Screen Time commands
  const mascotMatch = userPrompt.match(/(?:schedule|pop\s*up|popup).*mascot.*?(?:at|for)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s+(?:for\s+)?(.+)/i);
  if (mascotMatch) {
    const res = await executeVoiceAgentTool({
      intent: 'SCHEDULE_MASCOT_POPUP',
      timeText: mascotMatch[1],
      title: mascotMatch[2].trim(),
      reply: '',
    });
    return {
      reply: res.spokenReply,
      providerUsed: 'Offline Engine',
      executedActions: [res],
      snapshot,
      error: lastError,
    };
  }

  const quotaMatch = userPrompt.match(/(?:limit|quota)\s+([a-z0-9\s]+?)\s+(?:to\s+)?(\d+)\s*(?:m|min|mins|minutes)/i);
  if (quotaMatch) {
    const outcome = await executePermissionCheckedIntent({
      intent: 'SET_APP_QUOTA',
      appName: quotaMatch[1].trim(),
      minutes: Number(quotaMatch[2]),
      reply: '',
    });
    return {
      reply: outcome.pendingApproval
        ? `Sensitive change: Set ${quotaMatch[1].trim()} daily quota to ${quotaMatch[2]} mins. Tap Approve to apply.`
        : outcome.blockedMessage || outcome.executed?.spokenReply || 'Updated.',
      providerUsed: 'Offline Engine',
      executedActions: outcome.executed ? [outcome.executed] : [],
      pendingApprovals: outcome.pendingApproval ? [outcome.pendingApproval] : undefined,
      snapshot,
      error: lastError,
    };
  }

  // Fallback to Local GGUF or Offline Heuristic Engine
  const hasLocal = await localLlmService.hasLocalModel();
  const localIntent = await localLlmService.parseVoiceCommand(userPrompt);
  if (localIntent.intent === 'CHAT') {
    return {
      reply: localIntent.reply,
      providerUsed: hasLocal ? 'Local GGUF' : 'Offline Engine',
      executedActions: [],
      snapshot,
      error: lastError,
    };
  }

  const localOutcome = await executePermissionCheckedIntent(localIntent);
  return {
    reply:
      localOutcome.blockedMessage ||
      (localOutcome.pendingApproval ? localOutcome.pendingApproval.reason : localOutcome.executed?.spokenReply) ||
      localIntent.reply,
    providerUsed: hasLocal ? 'Local GGUF' : 'Offline Engine',
    executedActions: localOutcome.executed ? [localOutcome.executed] : [],
    pendingApprovals: localOutcome.pendingApproval ? [localOutcome.pendingApproval] : undefined,
    snapshot,
    error: lastError,
  };
}
