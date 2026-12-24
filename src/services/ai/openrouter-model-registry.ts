export type OpenRouterTier =
  | 'stt_realtime'
  | 'tts_fast'
  | 'tts_hq'
  | 'decision_fast'
  | 'decision_planner'
  | 'buddy_switch'
  | 'notif_triage'
  | 'decision_complex'
  | 'embed'
  | 'rerank';

export interface OpenRouterModelSpec {
  id: string;
  label: string;
  strength: 'speed' | 'balanced' | 'accuracy';
  timeoutMs: number;
}

export const OPENROUTER_MODEL_CHAINS: Record<OpenRouterTier, OpenRouterModelSpec[]> = {
  // Tier 1: Realtime Speech / STT / Transcript / TTS
  stt_realtime: [
    {
      id: 'inworld/inworld-stt-1.5-realtime:free',
      label: 'Inworld STT 1.5 Realtime',
      strength: 'speed',
      timeoutMs: 8000,
    },
    {
      id: 'fish-audio/transcribe-2-pro:free',
      label: 'Fish Audio Transcribe 2 Pro',
      strength: 'accuracy',
      timeoutMs: 12000,
    },
  ],
  tts_fast: [
    {
      id: 'inworld/inworld-tts-2-flash-realtime:free',
      label: 'Inworld TTS 2 Flash Realtime',
      strength: 'speed',
      timeoutMs: 6500,
    },
    {
      id: 'inworld/inworld-tts-2-realtime:free',
      label: 'Inworld TTS 2 Realtime',
      strength: 'balanced',
      timeoutMs: 8000,
    },
    {
      id: 'fish-audio/s3-pro:free',
      label: 'Fish Audio S3 Pro',
      strength: 'accuracy',
      timeoutMs: 10000,
    },
    {
      id: 'fish-audio/s2.1-pro-free:free',
      label: 'Fish Audio S2.1 Pro Free',
      strength: 'speed',
      timeoutMs: 8000,
    },
  ],
  tts_hq: [
    {
      id: 'inworld/inworld-tts-2-realtime:free',
      label: 'Inworld TTS 2 Realtime',
      strength: 'accuracy',
      timeoutMs: 9000,
    },
    {
      id: 'fish-audio/s3-pro:free',
      label: 'Fish Audio S3 Pro',
      strength: 'accuracy',
      timeoutMs: 10000,
    },
    {
      id: 'inworld/inworld-tts-2-flash-realtime:free',
      label: 'Inworld TTS 2 Flash Realtime',
      strength: 'speed',
      timeoutMs: 6500,
    },
    {
      id: 'fish-audio/s2.1-pro-free:free',
      label: 'Fish Audio S2.1 Pro Free',
      strength: 'speed',
      timeoutMs: 8000,
    },
  ],

  // Tier 2: Decision, Routing, Multi-Step Action Planner, Buddy Switch & Notif Triage
  decision_fast: [
    {
      id: 'antdigital/lingdt-decision-fast-1.0:free',
      label: 'LingDT Decision Fast 1.0',
      strength: 'speed',
      timeoutMs: 4500,
    },
    {
      id: 'perplexity/pplx-decider-flash-v1.3:free',
      label: 'PPLX Decider Flash v1.3',
      strength: 'balanced',
      timeoutMs: 5000,
    },
    {
      id: 'nvidia/nemotron-3.5-decision-8b:free',
      label: 'Nemotron 3.5 Decision 8B',
      strength: 'accuracy',
      timeoutMs: 7000,
    },
  ],
  decision_planner: [
    {
      id: 'langchain/raven-1:free',
      label: 'LangChain Raven 1',
      strength: 'balanced',
      timeoutMs: 8000,
    },
    {
      id: 'perplexity/pplx-decider-v1.3:free',
      label: 'PPLX Decider v1.3',
      strength: 'accuracy',
      timeoutMs: 8500,
    },
    {
      id: 'nvidia/nemotron-3.5-decision-8b:free',
      label: 'Nemotron 3.5 Decision 8B',
      strength: 'accuracy',
      timeoutMs: 8500,
    },
  ],
  buddy_switch: [
    {
      id: 'respan/span-01-lite:free',
      label: 'Respan Span-01 Lite',
      strength: 'speed',
      timeoutMs: 4000,
    },
    {
      id: 'antdigital/lingdt-decision-fast-1.0:free',
      label: 'LingDT Decision Fast 1.0',
      strength: 'speed',
      timeoutMs: 4500,
    },
    {
      id: 'perplexity/pplx-decider-flash-v1.3:free',
      label: 'PPLX Decider Flash v1.3',
      strength: 'balanced',
      timeoutMs: 5000,
    },
  ],
  notif_triage: [
    {
      id: 'respan/span-01-lite:free',
      label: 'Respan Span-01 Lite',
      strength: 'speed',
      timeoutMs: 4000,
    },
    {
      id: 'antdigital/lingdt-decision-fast-1.0:free',
      label: 'LingDT Decision Fast 1.0',
      strength: 'speed',
      timeoutMs: 4500,
    },
    {
      id: 'nvidia/nemotron-3.5-decision-8b:free',
      label: 'Nemotron 3.5 Decision 8B',
      strength: 'accuracy',
      timeoutMs: 6500,
    },
  ],
  decision_complex: [
    {
      id: 'perplexity/pplx-decider-v1.3:free',
      label: 'PPLX Decider v1.3',
      strength: 'accuracy',
      timeoutMs: 8000,
    },
    {
      id: 'nvidia/nemotron-3.5-decision-8b:free',
      label: 'Nemotron 3.5 Decision 8B',
      strength: 'accuracy',
      timeoutMs: 8000,
    },
    {
      id: 'langchain/raven-1:free',
      label: 'LangChain Raven 1',
      strength: 'balanced',
      timeoutMs: 8000,
    },
  ],

  // Tier 3: Semantic Embedding & Reranking
  embed: [
    {
      id: 'nvidia/nemotron-3.5-embed-8b:free',
      label: 'Nemotron 3.5 Embed 8B',
      strength: 'accuracy',
      timeoutMs: 9000,
    },
  ],
  rerank: [
    {
      id: 'nvidia/nemotron-3.5-rerank-8b:free',
      label: 'Nemotron 3.5 Rerank 8B',
      strength: 'accuracy',
      timeoutMs: 7500,
    },
  ],
};

export const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';

export const OPENROUTER_HEADERS = {
  'HTTP-Referer': 'https://neuroninja.vercel.app',
  'X-Title': 'NeuroNinja LifeOS',
};
