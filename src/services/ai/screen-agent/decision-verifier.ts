import { callOpenRouterDecisionJson } from '../openrouter-gateway';
import { compressUiTree } from './ui-tree-compressor';
import type { ScreenAgentAction, ScreenSnapshot } from './screen-agent-types';

export interface StepVerificationResult {
  ok: boolean;
  usedAi: boolean;
  reason: string;
}

/**
 * 2-Stage low-cost step verifier:
 * 1) Zero-token deterministic before/after check (package change, text visible, input updated).
 * 2) OpenRouter `decision_fast` (ultra-cheap/free) ONLY when local check is ambiguous.
 */
export async function verifyScreenAction(
  action: ScreenAgentAction,
  before: ScreenSnapshot,
  after: ScreenSnapshot
): Promise<StepVerificationResult> {
  // Fast 0-token checks first
  if (action.action === 'OPEN_APP' && action.packageName) {
    const target = action.packageName.toLowerCase();
    const ok = after.packageName.toLowerCase().includes(target);
    return { ok, usedAi: false, reason: ok ? 'Target app opened' : 'App not in foreground yet' };
  }

  if (action.action === 'WAIT_FOR' && action.matchText) {
    const q = action.matchText.toLowerCase();
    const found = after.nodes.some(
      (n) => n.text.toLowerCase().includes(q) || n.desc.toLowerCase().includes(q)
    );
    return { ok: found, usedAi: false, reason: found ? 'Target text visible' : 'Target text missing' };
  }

  if (action.action === 'TYPE_TEXT' && action.text) {
    const q = action.text.toLowerCase().slice(0, 24);
    const typed = after.nodes.some((n) => n.editable && n.text.toLowerCase().includes(q));
    if (typed) return { ok: true, usedAi: false, reason: 'Text confirmed in input field' };
  }

  const beforeComp = compressUiTree(before, 24);
  const afterComp = compressUiTree(after, 24);

  // If the screen signature clearly changed after a click/scroll, treat as success without AI cost
  if (
    (action.action === 'CLICK_NODE' || action.action === 'CLICK_TEXT' || action.action === 'TAP_XY' || action.action === 'SCROLL') &&
    beforeComp.screenSignature !== afterComp.screenSignature
  ) {
    return { ok: true, usedAi: false, reason: 'Screen updated after action' };
  }

  // Ambiguous -> ask ultra-cheap OpenRouter `decision_fast` model
  const sys =
    'You verify Android UI automation steps. Reply STRICT JSON: {"ok": boolean, "reason": "short reason"}.';
  const usr = [
    `ACTION: ${action.action} ${action.text ?? ''} ${action.thought}`,
    `BEFORE:\n${beforeComp.digest}`,
    `AFTER:\n${afterComp.digest}`,
  ].join('\n\n');

  const res = await callOpenRouterDecisionJson<{ ok?: boolean; reason?: string }>(
    'decision_fast',
    sys,
    usr,
    { temperature: 0, maxTokens: 80 }
  );

  if (res.ok && res.data && typeof res.data.ok === 'boolean') {
    return {
      ok: res.data.ok,
      usedAi: true,
      reason: res.data.reason || (res.data.ok ? 'Verified by decision model' : 'Action had no effect'),
    };
  }

  // Offline / no key fallback: honest neutral pass when screen changed or fallback false
  return {
    ok: beforeComp.screenSignature !== afterComp.screenSignature,
    usedAi: false,
    reason: 'Local check inconclusive (offline)',
  };
}
