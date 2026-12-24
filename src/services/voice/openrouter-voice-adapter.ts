import {
  OPENROUTER_API_BASE,
  OPENROUTER_HEADERS,
  OPENROUTER_MODEL_CHAINS,
  type OpenRouterTier,
} from '../ai/openrouter-model-registry';
import { getActiveOpenRouterKey } from '../ai/openrouter-gateway';

export type VoiceQualityMode = 'speed' | 'hq';

export interface OpenRouterSttResult {
  ok: boolean;
  text: string;
  modelUsed?: string;
  fallbackReason?: string;
}

export interface OpenRouterTtsResult {
  ok: boolean;
  audioBase64?: string;
  contentType?: string;
  modelUsed?: string;
  fallbackReason?: string;
}

/**
 * Online-only STT/Transcript cascade:
 * 1) inworld/inworld-stt-1.5-realtime:free
 * 2) fish-audio/transcribe-2-pro:free
 * Returns ok=false gracefully when offline, no key, or endpoint unavailable so voice-service falls back to sherpa-onnx/OS.
 */
export async function transcribeViaOpenRouter(
  audioBase64: string,
  language = 'en',
  mimeType = 'audio/wav'
): Promise<OpenRouterSttResult> {
  const apiKey = await getActiveOpenRouterKey();
  if (!apiKey) {
    return { ok: false, text: '', fallbackReason: 'offline_or_no_key' };
  }

  let lastReason = 'stt_unavailable';
  for (const spec of OPENROUTER_MODEL_CHAINS.stt_realtime) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), spec.timeoutMs);
    try {
      const res = await fetch(`${OPENROUTER_API_BASE}/audio/transcriptions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...OPENROUTER_HEADERS,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: spec.id,
          language,
          audio: `data:${mimeType};base64,${audioBase64}`,
        }),
      });
      if (!res.ok) {
        lastReason = `${spec.id}: HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as { text?: string };
      const text = json.text?.trim() ?? '';
      if (text) {
        return { ok: true, text, modelUsed: spec.id };
      }
      lastReason = `${spec.id}: empty_text`;
    } catch (err) {
      lastReason = `${spec.id}: ${err instanceof Error ? err.name : 'network_error'}`;
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, text: '', fallbackReason: lastReason };
}

/**
 * Online-only Realtime TTS cascade:
 * speed: inworld-tts-2-flash-realtime -> inworld-tts-2-realtime -> fish-s3-pro -> fish-s2.1-pro-free
 * hq:    inworld-tts-2-realtime -> fish-s3-pro -> inworld-tts-2-flash-realtime -> fish-s2.1-pro-free
 */
export async function synthesizeViaOpenRouter(
  text: string,
  options?: { mode?: VoiceQualityMode; voice?: string }
): Promise<OpenRouterTtsResult> {
  const apiKey = await getActiveOpenRouterKey();
  if (!apiKey) {
    return { ok: false, fallbackReason: 'offline_or_no_key' };
  }

  const tier: OpenRouterTier = options?.mode === 'hq' ? 'tts_hq' : 'tts_fast';
  let lastReason = 'tts_unavailable';

  for (const spec of OPENROUTER_MODEL_CHAINS[tier]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), spec.timeoutMs);
    try {
      const res = await fetch(`${OPENROUTER_API_BASE}/audio/speech`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...OPENROUTER_HEADERS,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: spec.id,
          input: text.slice(0, 1200),
          voice: options?.voice ?? 'default',
          response_format: 'mp3',
        }),
      });
      if (!res.ok) {
        lastReason = `${spec.id}: HTTP ${res.status}`;
        continue;
      }
      const contentType = res.headers.get('content-type') ?? 'audio/mpeg';
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 0) {
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const audioBase64 = typeof btoa === 'function' ? btoa(binary) : '';
        return { ok: true, audioBase64, contentType, modelUsed: spec.id };
      }
      lastReason = `${spec.id}: empty_audio`;
    } catch (err) {
      lastReason = `${spec.id}: ${err instanceof Error ? err.name : 'network_error'}`;
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, fallbackReason: lastReason };
}
