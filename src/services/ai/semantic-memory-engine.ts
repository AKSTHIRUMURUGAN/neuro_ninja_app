import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  callOpenRouterEmbeddings,
  callOpenRouterRerank,
  isOpenRouterReady,
} from './openrouter-gateway';

const MEMORY_CACHE_KEY = '@nn_semantic_memory_vectors_v1';
const MAX_CACHED_DOCS = 200;

export interface SemanticDoc {
  id: string;
  source: 'note' | 'journal' | 'task' | 'cbt' | 'goal' | 'knowledge';
  title: string;
  text: string;
  embedding?: number[];
  updatedAt: string;
}

export interface SemanticSearchHit {
  doc: SemanticDoc;
  score: number;
  method: 'embed_rerank' | 'embed_cosine' | 'keyword_fallback';
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

function keywordScore(query: string, doc: SemanticDoc): number {
  const qTokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (qTokens.length === 0) return 0;
  const hay = `${doc.title} ${doc.text}`.toLowerCase();
  let hits = 0;
  for (const tok of qTokens) {
    if (hay.includes(tok)) hits += 1;
  }
  return hits / qTokens.length;
}

async function loadCache(): Promise<SemanticDoc[]> {
  try {
    const raw = await AsyncStorage.getItem(MEMORY_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveCache(docs: SemanticDoc[]): Promise<void> {
  const trimmed = docs.slice(0, MAX_CACHED_DOCS);
  await AsyncStorage.setItem(MEMORY_CACHE_KEY, JSON.stringify(trimmed)).catch(() => {});
}

/**
 * Indexes a note/journal/CBT/task into local semantic cache using nvidia/nemotron-3.5-embed-8b:free
 * whenever online + OpenRouter key is configured. Safe no-op for embedding when offline.
 */
export async function indexSemanticDocument(doc: SemanticDoc): Promise<void> {
  const existing = await loadCache();
  const nextDoc: SemanticDoc = { ...doc, updatedAt: doc.updatedAt || new Date().toISOString() };

  if (await isOpenRouterReady()) {
    const emb = await callOpenRouterEmbeddings([`${doc.title}\n${doc.text}`.slice(0, 1500)]);
    if (emb.ok && emb.vectors[0]) {
      nextDoc.embedding = emb.vectors[0];
    }
  }

  const filtered = existing.filter((d) => !(d.source === doc.source && d.id === doc.id));
  await saveCache([nextDoc, ...filtered]);
}

/**
 * Searches personal memories:
 * 1) Online + OpenRouter key: embed query (nemotron-3.5-embed-8b:free) -> top-20 cosine -> rerank (nemotron-3.5-rerank-8b:free) -> top-N
 * 2) Offline fallback: local keyword overlap score
 */
export async function searchSemanticMemories(
  query: string,
  topN = 5
): Promise<SemanticSearchHit[]> {
  const docs = await loadCache();
  if (docs.length === 0 || !query.trim()) return [];

  const canUseCloud = await isOpenRouterReady();
  let candidates: { doc: SemanticDoc; score: number }[] = [];
  let method: SemanticSearchHit['method'] = 'keyword_fallback';

  if (canUseCloud) {
    const qEmb = await callOpenRouterEmbeddings([query.slice(0, 500)]);
    if (qEmb.ok && qEmb.vectors[0]) {
      method = 'embed_cosine';
      const queryVec = qEmb.vectors[0];
      candidates = docs
        .map((doc) => ({
          doc,
          score: doc.embedding
            ? cosineSimilarity(queryVec, doc.embedding)
            : keywordScore(query, doc) * 0.5,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 20);
    }
  }

  if (candidates.length === 0) {
    candidates = docs
      .map((doc) => ({ doc, score: keywordScore(query, doc) }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
  }

  if (candidates.length === 0) return [];

  if (canUseCloud && candidates.length > 1) {
    const rerank = await callOpenRouterRerank(
      query,
      candidates.map((c) => `${c.doc.title}: ${c.doc.text}`.slice(0, 800)),
      topN
    );
    if (rerank.ok && rerank.rankedIndices.length > 0) {
      const ranked: SemanticSearchHit[] = [];
      for (let rankPos = 0; rankPos < rerank.rankedIndices.length; rankPos++) {
        const item = candidates[rerank.rankedIndices[rankPos]];
        if (!item) continue;
        ranked.push({
          doc: item.doc,
          score: 1 - rankPos * 0.08,
          method: 'embed_rerank',
        });
      }
      if (ranked.length > 0) return ranked;
    }
  }

  return candidates.slice(0, topN).map((c) => ({
    doc: c.doc,
    score: c.score,
    method,
  }));
}
