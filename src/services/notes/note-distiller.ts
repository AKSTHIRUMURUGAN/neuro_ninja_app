export interface MobileDistilledNote {
  summary: string;
  actions: string[];
}

/**
 * AudioPen / Spiral-inspired deterministic note distiller for offline mobile:
 * extracts a clean 2-sentence summary and up to 3 actionable tasks.
 */
export function distillMobileNote(rawText: string): MobileDistilledNote {
  const cleaned = rawText
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .trim();

  const lines = cleaned
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)]+\s*/, '').trim())
    .filter((l) => l.length > 3);

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 5);

  const summary =
    sentences.slice(0, 2).join(' ') ||
    lines.slice(0, 2).join(' · ') ||
    'Write a few lines first to distill into actions.';

  const actionVerbRe =
    /\b(call|email|buy|pay|send|finish|review|plan|read|write|check|book|clean|study|build|fix|ask|schedule|complete|prepare)\b/i;

  const matched = (lines.length > 0 ? lines : sentences)
    .filter((s) => actionVerbRe.test(s))
    .slice(0, 3)
    .map((s) => (s.length > 72 ? `${s.slice(0, 69)}...` : s));

  const actions =
    matched.length > 0
      ? matched
      : lines.slice(0, 2).map((s) => (s.length > 72 ? `${s.slice(0, 69)}...` : s));

  return { summary, actions };
}
