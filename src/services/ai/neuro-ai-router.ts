import { getSecureItem, setSecureItem } from '../security/secure-store';
import { recordAiActivity, markAiActivityUndone, type AiActivityEntry } from './ai-activity-log';
import { formatMemoryForPrompt, getScopedPreferenceMemory } from './ai-memory';
import { addKnowledgeEntry, formatKnowledgePromptBlock } from './ai-knowledge-store';
import {
  detectForbiddenPrompt,
  evaluateIntentPermission,
  getModuleAccessMap,
  type PermissionCategory,
} from './ai-permissions';
import { buildMultiModulePlanFromPrompt, type MultiModulePlan } from './ai-planner';
import { localLlmService } from './local-llm-service';
import {
  buildOmnipotentContextSnapshot,
  buildScopedAiContext,
  type OmnipotentContextSnapshot,
} from './neuro-ai-context';
import { PROMPT_INJECTION_GUARDRAIL } from './prompt-sanitizer';
import {
  buildRoastSystemPromptBlock,
  detectDeescalationPhrase,
  getEffectivePersonalityMode,
  trigger24hSoftOverride,
} from './roast-mode-service';
import { matchJarvisCommand } from './jarvis-intent-matcher';
import { executeJarvisMatch, tryStartScreenAutomation } from './jarvis-actions';
import { aiDataEvents } from './ai-data-events';
import {
  confirmPendingVoiceAction,
  executeVoiceAgentTool,
  type NinjaIntentType,
  type NinjaVoiceIntent,
  type VoiceToolResult,
} from './voice-agent-tools';

export type AiProviderMode = 'auto' | 'gemini' | 'openrouter' | 'openai_compatible' | 'local';

export interface AiProviderConfig {
  mode: AiProviderMode;
  geminiApiKey: string;
  geminiModel: string;
  openrouterApiKey: string;
  openrouterModel: string;
  openaiBaseUrl: string;
  openaiApiKey: string;
  openaiModel: string;
  openaiLabel: string;
}

const PROVIDER_CONFIG_KEY = 'neuroninja_ai_provider_config_v1';

export const DEFAULT_AI_PROVIDER_CONFIG: AiProviderConfig = {
  mode: 'auto',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openrouterApiKey: '',
  openrouterModel: 'google/gemini-2.5-flash',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiApiKey: '',
  openaiModel: 'gpt-4o-mini',
  openaiLabel: 'OpenAI',
};

export async function getAiProviderConfig(): Promise<AiProviderConfig> {
  try {
    const raw = await getSecureItem(PROVIDER_CONFIG_KEY);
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
  await setSecureItem(PROVIDER_CONFIG_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export interface PendingApprovalItem {
  id: string;
  intent: NinjaVoiceIntent;
  category: PermissionCategory;
  reason: string;
}

export interface AiHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface NeuroAiResponse {
  reply: string;
  providerUsed: 'Gemini' | 'OpenRouter' | 'OpenAI-Compatible' | 'Local GGUF' | 'Offline Engine' | 'Safety Guard';
  executedActions: VoiceToolResult[];
  pendingApprovals?: PendingApprovalItem[];
  pendingPlan?: MultiModulePlan;
  snapshot?: OmnipotentContextSnapshot;
  error?: string;
}

const TOOL_SYSTEM_INSTRUCTIONS = `You are Neuro AI, personal life OS assistant inside NeuroNinja.
${PROMPT_INJECTION_GUARDRAIL}
Respond ONLY with valid JSON:
{"reply":"concise personalized reply","toolCalls":[{"intent":"INTENT","title":"","amount":0,"category":"","minutes":30,"timeText":"","appName":"","route":"","score":8,"filter":"","reply":""}]}
Intents:
- Apps/Navigation: OPEN_APP (with appName), NAVIGATE (with route: /alarms, /reminders, /lifeos/calendar, /lifeos/habits, /lifeos/tasks, /lifeos/finance, /lifeos/health, /focus/pomodoro, /(tabs)/blocklist, /(tabs)/stats, /(tabs)/settings)
- Focus/Apps: QUERY_SCREEN_TIME, SET_APP_QUOTA, TOGGLE_APP_BLOCK, START_FOCUS
- Habits: ADD_HABIT, LIST_HABITS, COMPLETE_HABIT, UPDATE_HABIT, DELETE_HABIT
- Tasks/Calendar: ADD_TASK, LIST_TASKS, UPDATE_TASK, COMPLETE_TASK, DELETE_TASK, CREATE_REMINDER, LIST_REMINDERS, DELETE_REMINDER, CREATE_ALARM, TOGGLE_ALARM, DELETE_ALARM, CREATE_CALENDAR_BLOCK, AUTO_TIME_BLOCK_TASKS, LIST_SCHEDULE, SCHEDULE_MASCOT_POPUP
- Notes/KB: QUICK_NOTE, LIST_NOTES, SEARCH_NOTES, SUMMARIZE_NOTE, EXTRACT_TASKS_FROM_NOTE, APPEND_TO_NOTE, DELETE_NOTE, SAVE_KNOWLEDGE
- Finance: LOG_EXPENSE, LOG_INCOME, QUERY_FINANCE, DELETE_EXPENSE, CREATE_GOAL, QUERY_GOALS
- Health: LOG_WATER, LOG_MEAL, LOG_MOOD, LOG_WORKOUT, LOG_STEPS, LOG_VITAL, LOG_MEDICATION_STATUS, WEEKLY_WELLNESS_REVIEW, EXPLAIN_HEALTH_REPORT, START_FAST, END_FAST, QUERY_HEALTH
- Safety/Search: TOGGLE_EYE_PROTECTION, SCHEDULE_EYE_COMFORT, SUMMARIZE_NOTIFICATIONS, CONFIGURE_NOTIFICATION_RULE, SAFE_SEARCH, UPDATE_MASCOT_MESSAGE
- Q&A: DAILY_BRIEFING, CHAT (empty toolCalls [] for pure Q&A).`;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function compactHistory(history: AiHistoryMessage[]): AiHistoryMessage[] {
  return history.slice(-6).map((h) => ({
    role: h.role,
    text: h.text.slice(0, 240),
  }));
}

function emitMutationDomain(intentName: string): void {
  if (/TASK/.test(intentName)) aiDataEvents.emit('tasks');
  else if (/HABIT/.test(intentName)) aiDataEvents.emit('habits');
  else if (/EXPENSE|INCOME|FINANCE/.test(intentName)) aiDataEvents.emit('finance');
  else if (/CALENDAR|SCHEDULE/.test(intentName)) aiDataEvents.emit('calendar');
}

function stripBuddyPrefix(prompt: string): string {
  return prompt.replace(/^\[Buddy:[^\]]*\]\s*/i, '').trim();
}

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

const discoveredGeminiModelCache = new Map<string, string[]>();

async function discoverGeminiModels(apiKey: string): Promise<string[]> {
  const cacheKey = apiKey.slice(-10);
  const cached = discoveredGeminiModelCache.get(cacheKey);
  if (cached && cached.length > 0) return cached;

  try {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { method: 'GET' }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const list: Array<{ name?: string; supportedGenerationMethods?: string[] }> = Array.isArray(data?.models)
      ? data.models
      : [];
    const flashModels = list
      .filter(
        (m) =>
          typeof m?.name === 'string' &&
          m.name.includes('gemini') &&
          m.name.includes('flash') &&
          !m.name.includes('tts') &&
          !m.name.includes('image') &&
          !m.name.includes('audio') &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => m.name!.replace(/^models\//, ''))
      // Prefer newest non-lite/lite Flash strings first
      .sort((a, b) => b.localeCompare(a));

    if (flashModels.length > 0) {
      discoveredGeminiModelCache.set(cacheKey, flashModels);
    }
    return flashModels;
  } catch {
    return [];
  }
}

async function callGemini(
  prompt: string,
  contextText: string,
  apiKey: string,
  model: string,
  history: AiHistoryMessage[] = []
): Promise<string> {
  const discovered = await discoverGeminiModels(apiKey);
  const candidates = Array.from(
    new Set(
      [
        model?.trim(),
        ...discovered,
        'gemini-3.8-flash',
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash',
      ].filter(Boolean) as string[]
    )
  );

  const trimmedHistory = compactHistory(history);
  const historyBlock =
    trimmedHistory.length > 0
      ? `\n\nRECENT:\n${trimmedHistory
          .map((h) => `${h.role === 'user' ? 'U' : 'A'}: ${h.text}`)
          .join('\n')}`
      : '';

  let lastStatus = 0;
  for (const candidateModel of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      candidateModel
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const generationConfig: Record<string, unknown> = {
      temperature: 0.3,
      maxOutputTokens: 180,
      responseMimeType: 'application/json',
    };
    if (candidateModel.startsWith('gemini-2.5')) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${TOOL_SYSTEM_INSTRUCTIONS}\n\nSTATE:\n${contextText}${historyBlock}\n\nUSER:\n${prompt}`,
              },
            ],
          },
        ],
        generationConfig,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Gemini returned empty response');
      return text;
    }

    lastStatus = res.status;
    // Try next active discovered model if this model ID returned 404 or 400 (unsupported config)
    if (res.status !== 404 && res.status !== 400) {
      throw new Error(`Gemini HTTP ${res.status}`);
    }
  }

  throw new Error(`Gemini HTTP ${lastStatus || 404}`);
}

async function callOpenRouter(
  prompt: string,
  contextText: string,
  apiKey: string,
  model: string,
  history: AiHistoryMessage[] = []
): Promise<string> {
  const historyMsgs = compactHistory(history).map((h) => ({
    role: h.role,
    content: h.text,
  }));
  const res = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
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
        { role: 'system', content: `${TOOL_SYSTEM_INSTRUCTIONS}\n\nSTATE:\n${contextText}` },
        ...historyMsgs,
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 350,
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

async function callOpenAICompatible(
  prompt: string,
  contextText: string,
  baseUrl: string,
  apiKey: string,
  model: string,
  history: AiHistoryMessage[] = []
): Promise<string> {
  const cleanBase = (baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  const endpoint = cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : `${cleanBase}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  const historyMsgs = compactHistory(history).map((h) => ({
    role: h.role,
    content: h.text,
  }));
  const res = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: model.trim() || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: `${TOOL_SYSTEM_INSTRUCTIONS}\n\nSTATE:\n${contextText}` },
        ...historyMsgs,
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 350,
    }),
  });
  if (!res.ok) {
    throw new Error(`OpenAI-Compatible HTTP ${res.status}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI-Compatible endpoint returned empty response');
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
  if (res.ok) {
    emitMutationDomain(intentObj.intent);
  }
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
  const decision = await evaluateIntentPermission(intentObj);
  if (!decision.allowed) {
    return {
      ok: false,
      spokenReply: decision.reason || 'Permission denied by NeuroAI module access rules.',
    };
  }
  let res = await executeVoiceAgentTool(intentObj);
  // The user already explicitly clicked Approve in the UI; don't trap them in a second
  // voice confirmation step for DELETE_TASK / DELETE_HABIT / DELETE_EXPENSE, etc.
  if (res.pendingConfirm) {
    res = await confirmPendingVoiceAction();
  }
  if (res.ok) {
    emitMutationDomain(intentObj.intent);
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

export async function runNeuroAiCommand(
  userPrompt: string,
  overrideConfig?: AiProviderConfig,
  history: AiHistoryMessage[] = []
): Promise<NeuroAiResponse> {
  // 1. Category D Hard Safety Guardrail (instant, 0ms)
  const forbidden = detectForbiddenPrompt(userPrompt);
  if (forbidden.blocked) {
    return {
      reply: forbidden.reason || 'This action is blocked by NeuroNinja safety rules.',
      providerUsed: 'Safety Guard',
      executedActions: [],
    };
  }

  // 1b. Kage Roast Mode Instant De-escalation Safety Switch (24h Soft Override)
  if (detectDeescalationPhrase(userPrompt)) {
    await trigger24hSoftOverride();
    return {
      reply: 'Sorry bro, soft mode ku ponen.',
      providerUsed: 'Safety Guard',
      executedActions: [],
    };
  }

  // 1b.5 Multi-step Screen Automation Agent (e.g. "open whatsapp and say hi to mom")
  const cleanUserText = stripBuddyPrefix(userPrompt);
  const screenRes = tryStartScreenAutomation(cleanUserText);
  if (screenRes) {
    return {
      reply: screenRes.spokenReply,
      providerUsed: 'Offline Engine',
      executedActions: [{ ok: screenRes.ok, displayTitle: screenRes.displayTitle, spokenReply: screenRes.spokenReply }],
    };
  }

  // 1c. Fast 0ms JARVIS Mobile Assistant Intents (Media, YouTube, Gmail, WhatsApp, OS Utilities)
  const jarvisMatch = matchJarvisCommand(userPrompt);
  if (jarvisMatch) {
    const jRes = await executeJarvisMatch(jarvisMatch);
    return {
      reply: jRes.spokenReply,
      providerUsed: 'Offline Engine',
      executedActions: jRes.pendingDraft
        ? []
        : [{ ok: jRes.ok, displayTitle: jRes.displayTitle, spokenReply: jRes.spokenReply }],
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
    };
  }

  const config = overrideConfig ?? (await getAiProviderConfig());

  // 3. Tier-0 Deterministic Fast-Path (<15ms, 0 cloud tokens for direct commands)
  const cleanPrompt = stripBuddyPrefix(userPrompt);
  const isAnalyticalQuestion = /^(?:why|how|explain|compare|suggest|advice|help me understand|what do you think)\b/i.test(
    cleanPrompt
  );
  const hasCloudKey = Boolean(
    config.geminiApiKey.trim() ||
      config.openrouterApiKey.trim() ||
      (config.openaiBaseUrl.trim() && config.openaiApiKey.trim())
  );
  if (!overrideConfig && config.mode === 'auto' && !isAnalyticalQuestion && !hasCloudKey) {
    const fastIntent = await localLlmService.parseVoiceCommand(cleanPrompt);
    if (fastIntent.intent !== 'CHAT') {
      const fastOutcome = await executePermissionCheckedIntent(fastIntent);
      return {
        reply:
          fastOutcome.blockedMessage ||
          (fastOutcome.pendingApproval ? fastOutcome.pendingApproval.reason : fastOutcome.executed?.spokenReply) ||
          fastIntent.reply,
        providerUsed: 'Offline Engine',
        executedActions: fastOutcome.executed ? [fastOutcome.executed] : [],
        pendingApprovals: fastOutcome.pendingApproval ? [fastOutcome.pendingApproval] : undefined,
      };
    }
  }

  const needsFullContext =
    userPrompt.trim().split(/\s+/).length > 7 ||
    /\b(?:task|habit|finance|money|spend|expense|budget|health|vital|water|step|alarm|reminder|schedule|calendar|focus|pomodoro|note|brief|today|summary|progress)\b/i.test(
      userPrompt
    );

  const personalityMode = await getEffectivePersonalityMode();
  const personalityBlock = buildRoastSystemPromptBlock(personalityMode);

  let snapshot: OmnipotentContextSnapshot | undefined;
  let enrichedContext = `${personalityBlock}\nMode: concise voice assistant.`;
  if (needsFullContext || overrideConfig) {
    const [scopedCtx, memory, knowledgeBlock] = await Promise.all([
      overrideConfig
        ? buildOmnipotentContextSnapshot().then((s) => ({ promptSummary: s.promptSummary, snapshot: s }))
        : buildScopedAiContext(userPrompt),
      getScopedPreferenceMemory(),
      formatKnowledgePromptBlock(userPrompt),
    ]);
    snapshot = scopedCtx.snapshot;
    enrichedContext = `${personalityBlock}\n${scopedCtx.promptSummary}\nPREFS: ${formatMemoryForPrompt(memory)}\n${knowledgeBlock}`;
  }

  const tryGemini = (config.mode === 'auto' || config.mode === 'gemini') && Boolean(config.geminiApiKey.trim());
  const tryOpenRouter =
    (config.mode === 'auto' || config.mode === 'openrouter') && Boolean(config.openrouterApiKey.trim());
  const tryOpenAICompatible =
    (config.mode === 'auto' || config.mode === 'openai_compatible') &&
    Boolean(config.openaiBaseUrl.trim()) &&
    (Boolean(config.openaiApiKey.trim()) || config.openaiBaseUrl.includes('localhost') || config.openaiBaseUrl.includes('192.168.') || config.openaiBaseUrl.includes('10.0.'));

  let rawModelText: string | null = null;
  let providerUsed: NeuroAiResponse['providerUsed'] = 'Offline Engine';
  let lastError: string | undefined;

  const cloudAttempts: {
    name: NeuroAiResponse['providerUsed'];
    run: () => Promise<string>;
  }[] = [];

  if (tryGemini) {
    cloudAttempts.push({
      name: 'Gemini',
      run: () => callGemini(userPrompt, enrichedContext, config.geminiApiKey.trim(), config.geminiModel, history),
    });
  }
  if (tryOpenRouter) {
    cloudAttempts.push({
      name: 'OpenRouter',
      run: () =>
        callOpenRouter(
          userPrompt,
          enrichedContext,
          config.openrouterApiKey.trim(),
          config.openrouterModel,
          history
        ),
    });
  }
  if (tryOpenAICompatible) {
    cloudAttempts.push({
      name: 'OpenAI-Compatible',
      run: () =>
        callOpenAICompatible(
          userPrompt,
          enrichedContext,
          config.openaiBaseUrl,
          config.openaiApiKey,
          config.openaiModel,
          history
        ),
    });
  }

  if (cloudAttempts.length > 1 && config.mode === 'auto') {
    try {
      const winner = await Promise.any(
        cloudAttempts.map(async (attempt) => {
          const text = await attempt.run();
          return { text, name: attempt.name };
        })
      );
      rawModelText = winner.text;
      providerUsed = winner.name;
    } catch (e: any) {
      lastError = e?.message || 'Cloud AI providers failed';
    }
  } else {
    for (const attempt of cloudAttempts) {
      try {
        rawModelText = await attempt.run();
        providerUsed = attempt.name;
        break;
      } catch (e: any) {
        lastError = e?.message || `${attempt.name} failed`;
      }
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
        if (String(tc.intent) === 'SAVE_KNOWLEDGE' && (tc.title || tc.reply)) {
          const decision = await evaluateIntentPermission({
            intent: 'SAVE_KNOWLEDGE' as NinjaIntentType,
            title: String(tc.title || ''),
            reply: String(tc.reply || ''),
          });
          if (!decision.allowed) {
            blockedNotes.push(decision.reason || 'Notes write access is disabled.');
            continue;
          }
          await addKnowledgeEntry({
            category: 'fact',
            title: String(tc.title || 'Saved Memory'),
            content: String(tc.category || tc.reply || userPrompt),
          });
          executedActions.push({
            ok: true,
            spokenReply: `Saved to Knowledge Base: ${tc.title || 'Memory'}`,
            displayTitle: 'Saved to Knowledge Base',
          });
          continue;
        }
        const intentObj: NinjaVoiceIntent = {
          intent: tc.intent as NinjaIntentType,
          reply: tc.reply || parsed.reply,
          title: tc.title,
          amount: tc.amount,
          category: tc.category,
          minutes: tc.minutes,
          timeText: tc.timeText,
          appName: tc.appName,
          route: tc.route,
          score: tc.score,
          filter: tc.filter,
        };
        const outcome = await executePermissionCheckedIntent(intentObj);
        if (outcome.executed) executedActions.push(outcome.executed);
        if (outcome.pendingApproval) pendingApprovals.push(outcome.pendingApproval);
        if (outcome.blockedMessage) blockedNotes.push(outcome.blockedMessage);
      }
    }
    const baseReply =
      pendingApprovals.length > 0 && executedActions.length === 0
        ? pendingApprovals.map((p) => p.reason).join(' ')
        : blockedNotes.length > 0 && executedActions.length === 0
          ? blockedNotes.join(' ')
          : parsed?.reply || rawModelText;
    const finalReply =
      blockedNotes.length > 0 && executedActions.length > 0
        ? `${baseReply}\n\nSafety Note: ${blockedNotes.join(' ')}`
        : baseReply;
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
    const outcome = await executePermissionCheckedIntent({
      intent: 'SCHEDULE_MASCOT_POPUP',
      timeText: mascotMatch[1],
      title: mascotMatch[2].trim(),
      reply: '',
    });
    return {
      reply: outcome.executed?.spokenReply || outcome.blockedMessage || 'Mascot popup request handled.',
      providerUsed: 'Offline Engine',
      executedActions: outcome.executed ? [outcome.executed] : [],
      pendingApprovals: outcome.pendingApproval ? [outcome.pendingApproval] : undefined,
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

export async function testAiProviderConnection(
  mode: AiProviderMode,
  cfg: AiProviderConfig,
  prompt = 'Reply with one short sentence confirming you are online.'
): Promise<{
  ok: boolean;
  provider: string;
  latencyMs: number;
  replyPreview?: string;
  error?: string;
}> {
  const start = Date.now();
  try {
    const testConfig: AiProviderConfig = { ...cfg, mode };
    const res = await runNeuroAiCommand(prompt, testConfig);
    const latencyMs = Date.now() - start;
    if (res.error && res.providerUsed === 'Offline Engine' && mode !== 'local' && mode !== 'auto') {
      return {
        ok: false,
        provider: res.providerUsed,
        latencyMs,
        error: res.error,
      };
    }
    return {
      ok: true,
      provider: res.providerUsed,
      latencyMs,
      replyPreview: res.reply,
    };
  } catch (e: any) {
    return {
      ok: false,
      provider: mode,
      latencyMs: Date.now() - start,
      error: e?.message || 'Connection test failed',
    };
  }
}
