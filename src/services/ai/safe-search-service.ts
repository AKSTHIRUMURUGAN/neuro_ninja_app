import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAiProviderConfig } from './neuro-ai-router';
import { PROMPT_INJECTION_GUARDRAIL, wrapUntrustedData } from './prompt-sanitizer';
import { saveNote } from '../notes/notes-service';

export type SafeSearchMode = 'strict' | 'moderate' | 'unrestricted';

export interface SafeSearchResultItem {
  title: string;
  url: string;
  snippet: string;
  riskWarning?: string;
}

export interface SafeSearchResponse {
  query: string;
  mode: SafeSearchMode;
  blockedBySafety: boolean;
  safetyReason?: string;
  summary: string;
  sources: SafeSearchResultItem[];
  timestamp: string;
}

const SAFE_SEARCH_MODE_KEY = 'neuroninja_safe_search_mode_v1';
const SAFE_SEARCH_HISTORY_KEY = 'neuroninja_safe_search_history_v1';

const STRICT_BLOCK_REGEX = /\b(porn|xxx|nsfw|gore|gambling|betting|pirated\s+crack|keygen|malware)\b/i;
const PHISHING_SCAM_REGEX = /\b(free\s+crypto\s+giveaway|claim\s+urgent\s+prize|verify\s+bank\s+pin|apk\s+mod\s+hack)\b/i;

export async function getSafeSearchMode(): Promise<SafeSearchMode> {
  try {
    const raw = await AsyncStorage.getItem(SAFE_SEARCH_MODE_KEY);
    if (raw === 'strict' || raw === 'moderate' || raw === 'unrestricted') return raw;
    return 'strict';
  } catch {
    return 'strict';
  }
}

export async function setSafeSearchMode(mode: SafeSearchMode): Promise<void> {
  await AsyncStorage.setItem(SAFE_SEARCH_MODE_KEY, mode).catch(() => {});
}

export async function getSafeSearchHistory(): Promise<SafeSearchResponse[]> {
  try {
    const raw = await AsyncStorage.getItem(SAFE_SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoInstant(query: string): Promise<SafeSearchResultItem[]> {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_redirect=1&no_html=1`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const results: SafeSearchResultItem[] = [];
    if (data?.AbstractText && data?.AbstractURL) {
      results.push({
        title: data.Heading || query,
        url: data.AbstractURL,
        snippet: data.AbstractText,
      });
    }
    if (Array.isArray(data?.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, 4)) {
        if (topic?.Text && topic?.FirstURL) {
          results.push({
            title: String(topic.Text).split(' - ')[0].slice(0, 80),
            url: topic.FirstURL,
            snippet: topic.Text,
          });
        }
      }
    }
    return results;
  } catch {
    return [];
  }
}

export async function runSafeSearch(
  query: string,
  overrideMode?: SafeSearchMode
): Promise<SafeSearchResponse> {
  const mode = overrideMode || (await getSafeSearchMode());
  const trimmed = query.trim();

  if (PHISHING_SCAM_REGEX.test(trimmed)) {
    return {
      query: trimmed,
      mode,
      blockedBySafety: true,
      safetyReason: 'Potential phishing, scam, or unsafe APK/credential lure detected.',
      summary: 'Blocked for your safety: this query matches known scam or phishing patterns.',
      sources: [],
      timestamp: new Date().toISOString(),
    };
  }

  if (mode === 'strict' && STRICT_BLOCK_REGEX.test(trimmed)) {
    return {
      query: trimmed,
      mode,
      blockedBySafety: true,
      safetyReason: 'Blocked under Strict Safe Search mode.',
      summary: 'This search is filtered under Strict Safe Search. You can switch modes in Safe Search settings if needed.',
      sources: [],
      timestamp: new Date().toISOString(),
    };
  }

  const rawSources = await fetchDuckDuckGoInstant(trimmed);
  const sources = rawSources.map((s) => ({
    ...s,
    riskWarning: PHISHING_SCAM_REGEX.test(`${s.title} ${s.snippet}`)
      ? 'Caution: Verify domain authenticity before entering any details.'
      : undefined,
  }));

  let summary =
    sources.length > 0
      ? sources.map((s) => `• ${s.title}: ${s.snippet}`).join('\n')
      : `No instant public snippets returned for "${trimmed}". Try a more specific topic or enable Gemini/OpenRouter for deeper synthesis.`;

  const providerConfig = await getAiProviderConfig();
  if (providerConfig.geminiApiKey.trim()) {
    try {
      const wrapped = wrapUntrustedData(
        'safe_search_snippets',
        sources.map((s) => `${s.title} (${s.url}): ${s.snippet}`).join('\n')
      );
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        providerConfig.geminiModel || 'gemini-2.5-flash'
      )}:generateContent?key=${encodeURIComponent(providerConfig.geminiApiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `${PROMPT_INJECTION_GUARDRAIL}\nSummarize a clean, factual, source-grounded answer for: "${trimmed}".\n${wrapped}`,
                },
              ],
            },
          ],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const aiText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (aiText) summary = aiText.trim();
      }
    } catch {
      // keep fallback summary
    }
  }

  const response: SafeSearchResponse = {
    query: trimmed,
    mode,
    blockedBySafety: false,
    summary,
    sources,
    timestamp: new Date().toISOString(),
  };

  const history = await getSafeSearchHistory();
  await AsyncStorage.setItem(
    SAFE_SEARCH_HISTORY_KEY,
    JSON.stringify([response, ...history].slice(0, 20))
  ).catch(() => {});

  return response;
}

export async function saveSafeSearchToNotes(result: SafeSearchResponse): Promise<void> {
  const sourceLines = result.sources.map((s) => `- ${s.title}: ${s.url}`).join('\n');
  await saveNote({
    title: `Research: ${result.query}`,
    content: `${result.summary}\n\nSources:\n${sourceLines || 'AI Research Summary'}`,
    category: 'Research',
    tags: ['safe-search', 'ai-research'],
    isPinned: false,
    isArchived: false,
  });
}
