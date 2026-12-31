import type { NextStepPlanner } from './screen-agent-loop';
import type { ScreenAgentAction } from './screen-agent-types';

/**
 * Deterministic Playwright-style multi-step script planner for common voice commands
 * like "open whatsapp search Amma and say hi" — zero LLM latency & works offline.
 */
export function buildDeterministicPlan(goal: string): ScreenAgentAction[] | null {
  const clean = goal.trim();
  const lower = clean.toLowerCase();

  // Pattern 1a: "open whatsapp search <contact> and say/send <message>"
  const waSearchMatch = clean.match(
    /open\s+whatsapp.*?search\s+(?:for\s+)?([^,]+?)\s+(?:and\s+)?(?:say|send|type|message|tell)\s+(.+)/i
  );
  // Pattern 1b: "open whatsapp and say/send <message> to <contact>"
  const waSayToMatch = clean.match(
    /open\s+whatsapp\s+(?:and\s+)?(?:say|send|type|text|write)\s+(.+?)\s+to\s+([^,.!?]+)/i
  );
  // Pattern 1c: "open whatsapp and message/tell/text <contact> <message>"
  const waMsgContactMatch = clean.match(
    /open\s+whatsapp\s+(?:and\s+)?(?:message|msg|tell|text)\s+([a-zA-Z0-9][a-zA-Z0-9\s]{0,24}?)\s+(?:saying\s+|that\s+)?(.+)/i
  );

  const waTarget = waSearchMatch
    ? { contact: waSearchMatch[1].trim(), message: waSearchMatch[2].trim() }
    : waSayToMatch
      ? { contact: waSayToMatch[2].trim(), message: waSayToMatch[1].trim() }
      : waMsgContactMatch
        ? { contact: waMsgContactMatch[1].trim(), message: waMsgContactMatch[2].trim() }
        : null;

  if (waTarget && waTarget.contact && waTarget.message) {
    const { contact, message } = waTarget;
    return [
      { thought: 'Opening WhatsApp...', action: 'OPEN_APP', packageName: 'com.whatsapp' },
      { thought: 'Waiting for WhatsApp to load...', action: 'WAIT_FOR', matchPackage: 'com.whatsapp', timeoutMs: 8000 },
      { thought: 'Opening Search bar...', action: 'CLICK_TEXT', packageName: 'com.whatsapp', text: 'Search' },
      { thought: `Typing "${contact}"...`, action: 'TYPE_TEXT', packageName: 'com.whatsapp', text: contact, submit: true },
      { thought: `Waiting for "${contact}"...`, action: 'WAIT_FOR', matchPackage: 'com.whatsapp', matchText: contact, timeoutMs: 6000 },
      { thought: `Opening chat with ${contact}...`, action: 'CLICK_TEXT', packageName: 'com.whatsapp', text: contact },
      { thought: 'Waiting for message box...', action: 'WAIT_FOR', matchPackage: 'com.whatsapp', matchText: 'Message', timeoutMs: 5000 },
      { thought: `Typing "${message}"...`, action: 'TYPE_TEXT', packageName: 'com.whatsapp', text: message },
      {
        thought: `Ready to send "${message}" to ${contact}`,
        action: 'CLICK_TEXT',
        packageName: 'com.whatsapp',
        text: 'Send',
        needsConfirm: true,
        confirmLabel: `Send "${message}" to ${contact} on WhatsApp?`,
      },
      { thought: `Sent "${message}" to ${contact}!`, action: 'DONE' },
    ];
  }

  // Pattern: "tap at 540, 1200"
  const tapMatch = lower.match(/(?:tap|click)\s+(?:at\s+)?(\d{1,4})\s*[, ]\s*(\d{1,4})/);
  if (tapMatch) {
    const x = Number(tapMatch[1]);
    const y = Number(tapMatch[2]);
    return [
      { thought: `Tapping at (${x}, ${y})...`, action: 'TAP_XY', x, y },
      { thought: `Tapped (${x}, ${y})`, action: 'DONE' },
    ];
  }

  // Pattern: "scroll down" / "scroll up"
  if (lower.includes('scroll up')) {
    return [
      { thought: 'Scrolling up...', action: 'SCROLL', direction: 'up' },
      { thought: 'Scrolled up.', action: 'DONE' },
    ];
  }
  if (lower.includes('scroll down')) {
    return [
      { thought: 'Scrolling down...', action: 'SCROLL', direction: 'down' },
      { thought: 'Scrolled down.', action: 'DONE' },
    ];
  }

  // Pattern: "open <app>"
  const openMatch = clean.match(/^open\s+([a-z0-9 ._]+)$/i);
  if (openMatch) {
    const appName = openMatch[1].trim();
    return [
      { thought: `Opening ${appName}...`, action: 'OPEN_APP', packageName: appName },
      { thought: `Waiting for ${appName}...`, action: 'WAIT', waitMs: 1200 },
      { thought: `Opened ${appName}.`, action: 'DONE' },
    ];
  }

  return null;
}

export function createDeterministicPlanner(goal: string): NextStepPlanner {
  const steps = buildDeterministicPlan(goal);
  return async (_goal, _snapshot, step) => {
    if (!steps || step > steps.length) {
      return {
        thought: steps ? 'All steps finished.' : 'Could not build an automatic plan for that command.',
        action: 'DONE',
      };
    }
    return steps[step - 1];
  };
}
