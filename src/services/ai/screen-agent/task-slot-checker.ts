export interface MissingSlotQuestion {
  slot: 'recipient' | 'message' | 'subject' | 'attachment' | 'contact';
  question: string;
  optional: boolean;
}

export interface SlotCheckResult {
  ready: boolean;
  intent: 'email' | 'whatsapp' | 'sms' | 'general';
  missing: MissingSlotQuestion[];
}

/**
 * Proactive slot-checker: asks the user for missing details BEFORE opening Gmail/WhatsApp/SMS,
 * preventing wasted steps and ensuring draft-before-send safety.
 */
export function checkCommandSlots(goal: string): SlotCheckResult {
  const lower = goal.trim().toLowerCase();

  // Bare app-launch intents (e.g. "open WhatsApp", "launch Gmail", "open Messages")
  // must launch immediately with zero unnecessary follow-up questions!
  if (/^(?:please\s+)?(?:open|launch|start)\s+(?:the\s+)?(?:whatsapp|wa|gmail|email|mail|sms|messages|camera|youtube)(?:\s+app)?[.!?]*$/i.test(lower)) {
    return { ready: true, intent: 'general', missing: [] };
  }

  // Email flow (only when actually composing/sending/replying)
  if (
    (lower.includes('gmail') || lower.includes('email') || lower.includes('mail')) &&
    /\b(?:send|compose|write|draft|reply|forward|to|search|find)\b/i.test(lower)
  ) {
    const missing: MissingSlotQuestion[] = [];
    const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(goal) || /\bto\s+[a-z]{2,}/i.test(goal);
    const hasBody = /\b(?:say|body|message|telling|write)\s+.{2,}/i.test(goal);
    if (!hasEmail) {
      missing.push({ slot: 'recipient', question: 'Who should I send this email to?', optional: false });
    }
    if (!hasBody) {
      missing.push({ slot: 'message', question: 'What should the email say?', optional: false });
    }
    if (!lower.includes('attach') && !lower.includes('no attachment')) {
      missing.push({ slot: 'attachment', question: 'Do you want to attach any file?', optional: true });
    }
    return {
      ready: missing.every((m) => m.optional),
      intent: 'email',
      missing,
    };
  }

  // WhatsApp flow (only when user actually asks to message/send/search/chat)
  if (
    (lower.includes('whatsapp') || lower.includes('wa ')) &&
    /\b(?:send|message|msg|text|say|tell|chat|search|find|call)\b/i.test(lower)
  ) {
    const missing: MissingSlotQuestion[] = [];
    const hasContact = /\b(?:search|to|message|msg|text|chat with|call)\s+([a-z0-9 ]{2,})/i.test(goal);
    const hasMsg = /\b(?:say|send|type|tell)\s+.+/i.test(goal);
    if (!hasContact) {
      missing.push({ slot: 'contact', question: 'Who should I message on WhatsApp?', optional: false });
    }
    if (!hasMsg && !/\bcall\b/i.test(lower)) {
      missing.push({ slot: 'message', question: 'What would you like me to say?', optional: false });
    }
    return {
      ready: missing.every((m) => m.optional),
      intent: 'whatsapp',
      missing,
    };
  }

  // SMS flow (only when user asks to send/text/message)
  if (
    (lower.includes('sms') || lower.includes('text message')) &&
    /\b(?:send|text|message|say|tell)\b/i.test(lower)
  ) {
    const missing: MissingSlotQuestion[] = [];
    if (!/\b(?:to|\d{5,})\b/i.test(goal)) {
      missing.push({ slot: 'recipient', question: 'Who should receive this SMS?', optional: false });
    }
    if (!/\b(?:say|send|message)\s+.+/i.test(goal)) {
      missing.push({ slot: 'message', question: 'What should the SMS say?', optional: false });
    }
    return {
      ready: missing.every((m) => m.optional),
      intent: 'sms',
      missing,
    };
  }

  return { ready: true, intent: 'general', missing: [] };
}
