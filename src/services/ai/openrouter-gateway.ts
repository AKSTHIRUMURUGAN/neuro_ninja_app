import * as Network from 'expo-network';
import {
  OPENROUTER_API_BASE,
  OPENROUTER_HEADERS,
  OPENROUTER_MODEL_CHAINS,
  type OpenRouterModelSpec,
  type OpenRouterTier,
} from './openrouter-model-registry';
import { getAiProviderConfig } from './neuro-ai-router';

export interface ModelHealthStats {
  modelId: string;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  avgLatencyMs: number;
  cooldownUntilMs: number;
  lastError?: string;
  lastUsedAtMs?: number;
}

export interface OpenRouterJsonCallResult<T> {
  ok: boolean;
  data: T | null;
  modelUsed?: string;
  latencyMs: number;
  attempts: number;
  fallbackReason?: string;
}

const healthMap = new Map<string, ModelHealthStats>();
const COOLDOWN_STEPS_MS = [60_000, 180_000, 300_000];

function getOrInitStats(modelId: string): ModelHealthStats {
  let stats = healthMap.get(modelId);
  if (!stats) {
    stats = {
      modelId,
      successCount: 0,
      failureCount: 0,
      consecutiveFailures: 0,
      avgLatencyMs: 0,
      cooldownUntilMs: 0,
    };
    healthMap.set(modelId, stats);
  }
  return stats;
}

function recordSuccess(modelId: string, latencyMs: number): void {
  const s = getOrInitStats(modelId);
  s.successCount += 1;
  s.consecutiveFailures = 0;
  s.cooldownUntilMs = 0;
  s.lastError = undefined;
  s.lastUsedAtMs = Date.now();
  s.avgLatencyMs =
    s.avgLatencyMs === 0 ? latencyMs : Math.round(s.avgLatencyMs * 0.7 + latencyMs * 0.3);
}

function recordFailure(modelId: string, reason: string, status?: number): void {
  const s = getOrInitStats(modelId);
  s.failureCount += 1;
  s.consecutiveFailures += 1;
  s.lastError = reason;
  s.lastUsedAtMs = Date.now();

  // Immediate cooldown on rate limit / missing endpoint; otherwise after 2 consecutive fails
  if (status === 429 || status === 404 || s.consecutiveFailures >= 2) {
    const stepIdx = Math.min(
      COOLDOWN_STEPS_MS.length - 1,
      Math.max(0, s.consecutiveFailures - 1)
    );
    s.cooldownUntilMs = Date.now() + COOLDOWN_STEPS_MS[stepIdx];
  }
}

export function getOpenRouterHealthSnapshot(): ModelHealthStats[] {
  return Array.from(healthMap.values()).sort((a, b) => a.modelId.localeCompare(b.modelId));
}

export async function getActiveOpenRouterKey(): Promise<string | null> {
  try {
    const cfg = await getAiProviderConfig();
    if (cfg.mode === 'local') return null;
    const key = cfg.openrouterApiKey?.trim();
    if (!key) return null;

    const net = await Network.getNetworkStateAsync().catch(() => null);
    if (net && net.isConnected === false) return null;
    return key;
  } catch {
    return null;
  }
}

export async function isOpenRouterReady(): Promise<boolean> {
  const key = await getActiveOpenRouterKey();
  return Boolean(key);
}

function selectOrderedCandidates(tier: OpenRouterTier): OpenRouterModelSpec[] {
  const chain = OPENROUTER_MODEL_CHAINS[tier];
  const now = Date.now();
  const ready = chain.filter((m) => getOrInitStats(m.id).cooldownUntilMs <= now);
  if (ready.length > 0) return ready;
  // If every model is on cooldown, try the one whose cooldown expires soonest
  return [...chain].sort(
    (a, b) => getOrInitStats(a.id).cooldownUntilMs - getOrInitStats(b.id).cooldownUntilMs
  );
}

function extractJsonObject<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  const cleaned = trimmed
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function callOpenRouterDecisionJson<T>(
  tier: OpenRouterTier,
  systemPrompt: string,
  userPrompt: string,
  options?: { temperature?: number; maxTokens?: number }
): Promise<OpenRouterJsonCallResult<T>> {
  const apiKey = await getActiveOpenRouterKey();
  if (!apiKey) {
    return {
      ok: false,
      data: null,
      latencyMs: 0,
      attempts: 0,
      fallbackReason: 'offline_or_no_key',
    };
  }

  const candidates = selectOrderedCandidates(tier);
  const overallStart = Date.now();
  let lastReason = 'all_models_failed';
  let attempts = 0;

  for (const spec of candidates) {
    attempts += 1;
    const callStart = Date.now();
    try {
      const res = await fetchWithTimeout(
        `${OPENROUTER_API_BASE}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            ...OPENROUTER_HEADERS,
          },
          body: JSON.stringify({
            model: spec.id,
            temperature: options?.temperature ?? 0.1,
            max_tokens: options?.maxTokens ?? 400,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        },
        spec.timeoutMs
      );

      if (!res.ok) {
        lastReason = `${spec.id}: HTTP ${res.status}`;
        recordFailure(spec.id, lastReason, res.status);
        continue;
      }

      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = json.choices?.[0]?.message?.content ?? '';
      const parsed = extractJsonObject<T>(content);
      if (!parsed) {
        lastReason = `${spec.id}: invalid_json`;
        recordFailure(spec.id, lastReason);
        continue;
      }

      const latency = Date.now() - callStart;
      recordSuccess(spec.id, latency);
      return {
        ok: true,
        data: parsed,
        modelUsed: spec.id,
        latencyMs: Date.now() - overallStart,
        attempts,
      };
    } catch (err) {
      lastReason = `${spec.id}: ${err instanceof Error ? err.name : 'network_error'}`;
      recordFailure(spec.id, lastReason);
    }
  }

  return {
    ok: false,
    data: null,
    latencyMs: Date.now() - overallStart,
    attempts,
    fallbackReason: lastReason,
  };
}

export async function callOpenRouterEmbeddings(
  texts: string[]
): Promise<{ ok: boolean; vectors: number[][]; modelUsed?: string; fallbackReason?: string }> {
  if (texts.length === 0) return { ok: true, vectors: [] };
  const apiKey = await getActiveOpenRouterKey();
  if (!apiKey) {
    return { ok: false, vectors: [], fallbackReason: 'offline_or_no_key' };
  }

  const spec = OPENROUTER_MODEL_CHAINS.embed[0];
  const start = Date.now();
  try {
    const res = await fetchWithTimeout(
      `${OPENROUTER_API_BASE}/embeddings`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...OPENROUTER_HEADERS,
        },
        body: JSON.stringify({ model: spec.id, input: texts }),
      },
      spec.timeoutMs
    );
    if (!res.ok) {
      recordFailure(spec.id, `HTTP ${res.status}`, res.status);
      return { ok: false, vectors: [], fallbackReason: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as {
      data?: { embedding?: number[]; index?: number }[];
    };
    const vectors = (json.data ?? [])
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map((item) => item.embedding ?? []);
    if (vectors.length === 0 || vectors[0].length === 0) {
      recordFailure(spec.id, 'empty_embeddings');
      return { ok: false, vectors: [], fallbackReason: 'empty_embeddings' };
    }
    recordSuccess(spec.id, Date.now() - start);
    return { ok: true, vectors, modelUsed: spec.id };
  } catch (err) {
    const reason = err instanceof Error ? err.name : 'network_error';
    recordFailure(spec.id, reason);
    return { ok: false, vectors: [], fallbackReason: reason };
  }
}

export async function callOpenRouterRerank(
  query: string,
  documents: string[],
  topN = 5
): Promise<{ ok: boolean; rankedIndices: number[]; modelUsed?: string; fallbackReason?: string }> {
  if (documents.length === 0) return { ok: true, rankedIndices: [] };
  const apiKey = await getActiveOpenRouterKey();
  if (!apiKey) {
    return { ok: false, rankedIndices: [], fallbackReason: 'offline_or_no_key' };
  }

  const spec = OPENROUTER_MODEL_CHAINS.rerank[0];
  const start = Date.now();
  try {
    const res = await fetchWithTimeout(
      `${OPENROUTER_API_BASE}/rerank`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...OPENROUTER_HEADERS,
        },
        body: JSON.stringify({
          model: spec.id,
          query,
          documents,
          top_n: Math.min(topN, documents.length),
        }),
      },
      spec.timeoutMs
    );

    if (res.ok) {
      const json = (await res.json()) as {
        results?: { index: number; relevance_score?: number }[];
      };
      const rankedIndices = (json.results ?? []).map((r) => r.index);
      if (rankedIndices.length > 0) {
        recordSuccess(spec.id, Date.now() - start);
        return { ok: true, rankedIndices, modelUsed: spec.id };
      }
    }

    recordFailure(spec.id, `HTTP ${res.status}`, res.status);
    return { ok: false, rankedIndices: [], fallbackReason: `HTTP ${res.status}` };
  } catch (err) {
    const reason = err instanceof Error ? err.name : 'network_error';
    recordFailure(spec.id, reason);
    return { ok: false, rankedIndices: [], fallbackReason: reason };
  }
}
