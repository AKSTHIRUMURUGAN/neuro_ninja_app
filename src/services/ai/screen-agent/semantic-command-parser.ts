export type SemanticAgentCommand =
  | { kind: 'whatsapp_send'; contact: string; message: string }
  | { kind: 'play_media'; query: string; provider: 'youtube' | 'youtube_music' | 'spotify' }
  | {
      kind: 'camera_action';
      mode: 'open_rear' | 'open_front' | 'photo' | 'video_start' | 'pause' | 'resume' | 'stop';
    }
  | { kind: 'recorder_action'; mode: 'start' | 'pause' | 'resume' | 'stop' }
  | {
      kind: 'gmail_action';
      action: 'open' | 'search_open' | 'reply' | 'reply_all' | 'forward' | 'draft';
      query?: string;
      to?: string;
      subject?: string;
      body?: string;
    }
  | { kind: 'sms_send'; contact: string; message: string }
  | { kind: 'call_contact'; target: string; speaker: boolean }
  | { kind: 'scroll'; direction: 'up' | 'down' | 'left' | 'right' }
  | { kind: 'click_ordinal'; index: number; targetHint?: string }
  | { kind: 'back' }
  | { kind: 'close_app' }
  | { kind: 'sleep' };

const ORDINAL_MAP: Record<string, number> = {
  first: 1,
  '1st': 1,
  one: 1,
  second: 2,
  '2nd': 2,
  two: 2,
  third: 3,
  '3rd': 3,
  three: 3,
  fourth: 4,
  '4th': 4,
  four: 4,
  fifth: 5,
  '5th': 5,
  five: 5,
};

function parseOrdinalToken(raw: string): number | null {
  const k = raw.trim().toLowerCase();
  if (ORDINAL_MAP[k]) return ORDINAL_MAP[k];
  const m = k.match(/^(\d+)(?:st|nd|rd|th)?$/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 10) return n;
  }
  return null;
}

function cleanMediaQuery(raw: string): string {
  return (
    raw
      .replace(/\b(song|songs|music|video|videos|track|on\s+youtube(?:\s+music)?|on\s+spotify)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || raw.trim()
  );
}

/**
 * Single semantic parser for natural Kage voice/text commands across WhatsApp,
 * YouTube, Camera, Voice Recorder, Gmail, SMS, Calls, and follow-up controls.
 * Runs locally in <1ms with zero LLM tokens.
 */
export function parseSemanticAgentCommand(rawInput: string): SemanticAgentCommand | null {
  const clean = rawInput.trim().replace(/[.!?]+$/, '');
  const lower = clean.toLowerCase();
  if (!clean) return null;

  // 1. Explicit sleep / cancel
  if (
    /^(?:stop|cancel|sleep|go to sleep|never\s*mind|bye|dismiss|exit kage|turn off)$/i.test(lower)
  ) {
    return { kind: 'sleep' };
  }

  // 2. Follow-up navigation controls
  if (/^(?:go\s+back|back|previous\s+screen)$/i.test(lower)) {
    return { kind: 'back' };
  }
  if (/^(?:close\s+(?:this|app|it)|exit\s+(?:this|app)|go\s+home|home\s+screen)$/i.test(lower)) {
    return { kind: 'close_app' };
  }

  // 3. Recorder actions (check before generic "stop"/"pause")
  if (/\b(?:turn\s+on|open|start)\s+(?:the\s+)?(?:voice\s+|audio\s+)?recorder\b|\brecord\s+(?:audio|voice)\b|\bstart\s+recording\b/i.test(lower)) {
    return { kind: 'recorder_action', mode: 'start' };
  }
  if (/\bpause\s+(?:the\s+)?(?:voice\s+|audio\s+)?(?:recorder|recording)\b/i.test(lower)) {
    return { kind: 'recorder_action', mode: 'pause' };
  }
  if (/\bresume\s+(?:the\s+)?(?:voice\s+|audio\s+)?(?:recorder|recording)\b/i.test(lower)) {
    return { kind: 'recorder_action', mode: 'resume' };
  }
  if (/\b(?:stop|save|finish)\s+(?:the\s+)?(?:voice\s+|audio\s+)?(?:recorder|recording)\b/i.test(lower)) {
    return { kind: 'recorder_action', mode: 'stop' };
  }

  // 4. Camera actions
  if (/\b(?:take|click|snap|capture)\s+(?:a\s+|this\s+)?(?:picture|photo|pic|selfie)\b/i.test(lower)) {
    return { kind: 'camera_action', mode: lower.includes('selfie') ? 'open_front' : 'photo' };
  }
  if (/\b(?:start|record|shoot)\s+(?:a\s+)?video\b/i.test(lower)) {
    return { kind: 'camera_action', mode: 'video_start' };
  }
  if (/\bpause\s+(?:the\s+)?video\b/i.test(lower)) {
    return { kind: 'camera_action', mode: 'pause' };
  }
  if (/\bresume\s+(?:the\s+)?video\b/i.test(lower)) {
    return { kind: 'camera_action', mode: 'resume' };
  }
  if (/\bstop\s+(?:the\s+)?video\b/i.test(lower)) {
    return { kind: 'camera_action', mode: 'stop' };
  }
  if (/^(?:open|launch)\s+(?:the\s+)?selfie\s+camera$/i.test(lower)) {
    return { kind: 'camera_action', mode: 'open_front' };
  }
  if (/^(?:open|launch)\s+(?:the\s+)?camera$/i.test(lower)) {
    return { kind: 'camera_action', mode: 'open_rear' };
  }

  // 5. Gmail / Email actions
  if (/^(?:open|launch)\s+(?:gmail|email|mail)$/i.test(lower)) {
    return { kind: 'gmail_action', action: 'open' };
  }
  const gmailSearch = clean.match(
    /(?:open|find|search)\s+(?:the\s+)?(?:gmail|email|mail)\s+(?:from|about|for|matching)\s+(.+)/i
  );
  if (gmailSearch) {
    return { kind: 'gmail_action', action: 'search_open', query: gmailSearch[1].trim() };
  }
  const replyAllMatch = clean.match(/^reply\s+all(?:\s+saying|\s+with)?\s+(.+)/i);
  if (replyAllMatch) {
    return { kind: 'gmail_action', action: 'reply_all', body: replyAllMatch[1].trim() };
  }
  const replyMatch = clean.match(/^reply(?:\s+saying|\s+with|\s+to\s+this)?\s+(.+)/i);
  if (replyMatch) {
    return { kind: 'gmail_action', action: 'reply', body: replyMatch[1].trim() };
  }
  const forwardMatch = clean.match(/^forward(?:\s+(?:this|email|gmail|mail))?\s+to\s+(.+)/i);
  if (forwardMatch) {
    return { kind: 'gmail_action', action: 'forward', to: forwardMatch[1].trim() };
  }
  const draftEmailMatch = clean.match(
    /(?:draft|compose|write|send)\s+(?:an?\s+)?(?:e?mail|gmail|mail)\s+to\s+([^\s,]+)(?:\s+(?:about|subject)\s+(.+?))?(?:\s+(?:saying|body)\s+(.+))?$/i
  );
  if (draftEmailMatch) {
    return {
      kind: 'gmail_action',
      action: 'draft',
      to: draftEmailMatch[1].trim(),
      subject: draftEmailMatch[2]?.trim(),
      body: draftEmailMatch[3]?.trim(),
    };
  }

  // 6. Scroll / swipe
  const scrollMatch = lower.match(/\b(?:scroll|swipe)\s+(up|down|left|right)\b/);
  if (scrollMatch) {
    return { kind: 'scroll', direction: scrollMatch[1] as 'up' | 'down' | 'left' | 'right' };
  }

  // 7. Ordinal click ("click the 2nd one", "open first video", "tap 3rd result")
  const ordMatch = lower.match(
    /(?:click|tap|open|select|play)\s+(?:the\s+)?(first|second|third|fourth|fifth|\d+(?:st|nd|rd|th)?)(?:\s+(one|video|song|result|item|link|chat|card|email))?$/
  );
  if (ordMatch) {
    const idx = parseOrdinalToken(ordMatch[1]);
    if (idx !== null) {
      return {
        kind: 'click_ordinal',
        index: idx,
        targetHint: ordMatch[2] && ordMatch[2] !== 'one' ? ordMatch[2] : undefined,
      };
    }
  }

  // 8. WhatsApp — ALL natural phrasings route to native WhatsApp flow
  const waSearch = clean.match(
    /open\s+whatsapp.*?search\s+(?:for\s+)?([^,]+?)\s+(?:and\s+)?(?:say|send|type|message|tell)\s+(.+)/i
  );
  if (waSearch) {
    return { kind: 'whatsapp_send', contact: waSearch[1].trim(), message: waSearch[2].trim() };
  }
  const waOpenSayTo = clean.match(
    /open\s+whatsapp\s+(?:and\s+)?(?:say|send|type|text|write)\s+(.+?)\s+to\s+([^,.!?]+)/i
  );
  if (waOpenSayTo) {
    return { kind: 'whatsapp_send', contact: waOpenSayTo[2].trim(), message: waOpenSayTo[1].trim() };
  }
  const waOpenMsg = clean.match(
    /open\s+whatsapp\s+(?:and\s+)?(?:message|msg|tell|text)\s+([a-zA-Z0-9][a-zA-Z0-9\s]{0,24}?)\s+(?:saying\s+|that\s+)?(.+)/i
  );
  if (waOpenMsg) {
    return { kind: 'whatsapp_send', contact: waOpenMsg[1].trim(), message: waOpenMsg[2].trim() };
  }
  const waSendOnWa = clean.match(
    /^(?:send|say|type|text|write)\s+(.+?)\s+to\s+([a-zA-Z0-9][a-zA-Z0-9\s]{0,24}?)\s+(?:on|in|via)\s+whatsapp$/i
  );
  if (waSendOnWa) {
    return { kind: 'whatsapp_send', contact: waSendOnWa[2].trim(), message: waSendOnWa[1].trim() };
  }
  const waShort = clean.match(
    /^(?:whatsapp|wa|msg|message)\s+(?:to\s+)?([a-zA-Z0-9][a-zA-Z0-9._-]{0,20})[,:]?\s+(?:saying\s+|that\s+)?(.+)$/i
  );
  if (waShort) {
    const contact = waShort[1].trim();
    const message = waShort[2].trim();
    if (contact && message && !/^(and|open|search)$/i.test(contact)) {
      return { kind: 'whatsapp_send', contact, message };
    }
  }

  // 9. Normal SMS / Messages
  const smsMatch = clean.match(
    /^(?:send\s+)?(?:sms|text)\s+(?:to\s+)?([a-zA-Z0-9][a-zA-Z0-9\s._-]{0,22}?)\s+(?:saying\s+|that\s+)?(.+)$/i
  );
  if (smsMatch && !lower.includes('whatsapp')) {
    return { kind: 'sms_send', contact: smsMatch[1].trim(), message: smsMatch[2].trim() };
  }

  // 10. Phone Call (always confirms on floating pill before dialing!)
  const callMatch = clean.match(
    /^(?:call|dial|phone|ring)\s+([a-zA-Z0-9+][a-zA-Z0-9\s+_-]{0,24}?)(?:\s+on\s+(speaker))?$/i
  );
  if (callMatch && !/\b(?:hi\s+ninja|kage|police|ambulance)\b/i.test(callMatch[1])) {
    return {
      kind: 'call_contact',
      target: callMatch[1].trim(),
      speaker: Boolean(callMatch[2]),
    };
  }

  // 11. YouTube / Spotify play flow
  const playMatch = clean.match(
    /^(?:open\s+(youtube(?:\s+music)?|spotify)\s+(?:and\s+)?)?(?:play|put\s+on)\s+(.+?)(?:\s+on\s+(youtube(?:\s+music)?|spotify))?$/i
  );
  if (playMatch && !/\b(?:pause|stop|resume|game|chess)\b/i.test(lower)) {
    const rawProv = (playMatch[1] || playMatch[3] || '').toLowerCase();
    const provider: 'youtube' | 'youtube_music' | 'spotify' = rawProv.includes('youtube music')
      ? 'youtube_music'
      : rawProv.includes('spotify')
        ? 'spotify'
        : 'youtube';
    const query = cleanMediaQuery(playMatch[2]);
    if (query) {
      return { kind: 'play_media', query, provider };
    }
  }

  return null;
}
