export type JarvisIntentKind =
  | 'PLAY_MUSIC'
  | 'CONTROL_MEDIA'
  | 'SET_VOLUME'
  | 'COMPOSE_EMAIL'
  | 'SEND_WHATSAPP'
  | 'CALL_CONTACT'
  | 'SEND_SMS'
  | 'SET_TIMER'
  | 'TOGGLE_FLASHLIGHT'
  | 'OPEN_SYSTEM_SETTING'
  | 'NAVIGATE_MAPS'
  | 'WEB_SEARCH'
  | 'GET_BATTERY_STATUS'
  | 'CALCULATE'
  | 'OPEN_CAMERA'
  | 'TAKE_PHOTO'
  | 'RECORD_VIDEO'
  | 'OPEN_QR_SCANNER'
  | 'TAKE_SCREENSHOT'
  | 'SET_RINGER_MODE'
  | 'TOGGLE_DND'
  | 'SET_BRIGHTNESS'
  | 'GLOBAL_SYSTEM_ACTION'
  | 'GET_STORAGE_INFO'
  | 'OPEN_GALLERY'
  | 'READ_CLIPBOARD'
  | 'COPY_TEXT'
  | 'GET_DATETIME_INFO'
  | 'ADD_CALENDAR_EVENT';

export interface JarvisMatch {
  kind: JarvisIntentKind;
  requiresConfirmation: boolean;
  query?: string;
  provider?: 'youtube' | 'youtube_music' | 'spotify' | 'default';
  mediaAction?: 'play_pause' | 'pause' | 'resume' | 'next' | 'previous' | 'stop';
  volumePct?: number;
  volumeDirection?: 'up' | 'down' | 'mute';
  to?: string;
  subject?: string;
  body?: string;
  contactName?: string;
  messageText?: string;
  timerSeconds?: number;
  flashlightOn?: boolean;
  settingTarget?:
    | 'wifi'
    | 'bluetooth'
    | 'display'
    | 'sound'
    | 'battery'
    | 'airplane'
    | 'location'
    | 'hotspot'
    | 'data'
    | 'battery_saver'
    | 'accessibility'
    | 'apps'
    | 'date';
  destination?: string;
  mathExpr?: string;
  frontCamera?: boolean;
  countdownSeconds?: number;
  ringerMode?: 'silent' | 'vibrate' | 'normal';
  dndOn?: boolean;
  brightnessPct?: number;
  brightnessMode?: 'up' | 'down' | 'auto';
  globalAction?: 'notifications' | 'quick_settings' | 'lock' | 'back' | 'home' | 'recents';
  clipboardText?: string;
  eventTitle?: string;
}

export function matchJarvisCommand(rawInput: string): JarvisMatch | null {
  const input = rawInput.trim();
  if (!input) return null;
  const lower = input.toLowerCase();

  // 1. Play Music / YouTube / Spotify
  const playMatch = input.match(
    /^(?:open\s+(youtube(?:\s+music)?|spotify)\s+(?:and\s+)?)?(?:play|put\s+on)\s+(.+?)(?:\s+on\s+(youtube(?:\s+music)?|spotify))?$/i
  );
  if (playMatch) {
    const rawProvider = (playMatch[1] || playMatch[3] || '').toLowerCase();
    const provider: JarvisMatch['provider'] = rawProvider.includes('youtube music')
      ? 'youtube_music'
      : rawProvider.includes('youtube')
        ? 'youtube'
        : rawProvider.includes('spotify')
          ? 'spotify'
          : 'youtube';
    const q = playMatch[2].replace(/\b(song|songs|music|video|videos)\b/gi, '').trim() || playMatch[2].trim();
    if (!/\b(focus|timer|pomodoro|alarm|routine|game)\b/i.test(q)) {
      return {
        kind: 'PLAY_MUSIC',
        requiresConfirmation: false,
        query: q,
        provider,
      };
    }
  }

  // 2. Media Playback Control
  if (/^(pause|stop)\s+(the\s+)?(music|song|audio|video|youtube|spotify|playback)$/i.test(lower) || lower === 'pause music' || lower === 'stop music') {
    return { kind: 'CONTROL_MEDIA', requiresConfirmation: false, mediaAction: lower.startsWith('stop') ? 'stop' : 'pause' };
  }
  if (/^(resume|unpause)\s*(the\s+)?(music|song|audio|video|playback)?$/i.test(lower)) {
    return { kind: 'CONTROL_MEDIA', requiresConfirmation: false, mediaAction: 'resume' };
  }
  if (/^(next|skip)\s*(song|track|music)?$/i.test(lower)) {
    return { kind: 'CONTROL_MEDIA', requiresConfirmation: false, mediaAction: 'next' };
  }
  if (/^(previous|prev|last)\s*(song|track|music)$/i.test(lower)) {
    return { kind: 'CONTROL_MEDIA', requiresConfirmation: false, mediaAction: 'previous' };
  }

  // 3. Volume Control
  const volPct = lower.match(/\bvolume\s+(?:to\s+)?(\d{1,3})\s*%?/);
  if (volPct) {
    return {
      kind: 'SET_VOLUME',
      requiresConfirmation: false,
      volumePct: Math.max(0, Math.min(100, parseInt(volPct[1], 10))),
    };
  }
  if (/\b(volume\s+up|increase\s+volume|louder)\b/i.test(lower)) {
    return { kind: 'SET_VOLUME', requiresConfirmation: false, volumeDirection: 'up' };
  }
  if (/\b(volume\s+down|decrease\s+volume|quieter|lower\s+volume)\b/i.test(lower)) {
    return { kind: 'SET_VOLUME', requiresConfirmation: false, volumeDirection: 'down' };
  }
  if (/\b(mute(\s+volume|\s+media)?)\b/i.test(lower)) {
    return { kind: 'SET_VOLUME', requiresConfirmation: false, volumeDirection: 'mute' };
  }

  // 4. Gmail / Email Draft (confirm-first)
  const emailMatch = input.match(
    /^(?:write|draft|compose|send)\s+(?:a\s+|an\s+)?(.*?)\s*(?:e?mail|gmail)\s+(?:to\s+)?([^\s,]+)(?:\s+(?:saying|about|for|body)\s+(.+))?$/i
  );
  if (emailMatch) {
    const kindWord = (emailMatch[1] || '').trim();
    const to = emailMatch[2].trim();
    const rest = (emailMatch[3] || '').trim();
    const subject = kindWord
      ? `${kindWord.charAt(0).toUpperCase() + kindWord.slice(1)} Email`
      : rest
        ? rest.slice(0, 48)
        : 'Quick Message';
    const body = rest || (kindWord ? `Hi,\n\nI am writing regarding my ${kindWord}.\n\nThanks,` : 'Hi,\n\n');
    return {
      kind: 'COMPOSE_EMAIL',
      requiresConfirmation: true,
      to,
      subject,
      body,
    };
  }

  // 5. WhatsApp Message (confirm-first)
  const waMatch = input.match(
    /^(?:send\s+)?(?:message|msg|whatsapp|text)\s+([a-zA-Z][a-zA-Z\s]{1,24}?)\s+(?:on\s+whatsapp\s+)?(?:saying\s+|that\s+)?(.+)$/i
  );
  if (waMatch && /\b(whatsapp|message|msg)\b/i.test(lower)) {
    return {
      kind: 'SEND_WHATSAPP',
      requiresConfirmation: true,
      contactName: waMatch[1].replace(/\bon\s+whatsapp\b/i, '').trim(),
      messageText: waMatch[2].trim(),
    };
  }

  // 6. Call Contact (confirm-first)
  const callMatch = input.match(/^(?:call|dial|phone)\s+([a-zA-Z0-9+\s]{2,26})$/i);
  if (callMatch) {
    return {
      kind: 'CALL_CONTACT',
      requiresConfirmation: true,
      contactName: callMatch[1].trim(),
    };
  }

  // 7. SMS (confirm-first)
  const smsMatch = input.match(/^(?:send\s+)?sms\s+(?:to\s+)?([a-zA-Z][a-zA-Z\s]{1,24}?)\s+(.+)$/i);
  if (smsMatch) {
    return {
      kind: 'SEND_SMS',
      requiresConfirmation: true,
      contactName: smsMatch[1].trim(),
      messageText: smsMatch[2].trim(),
    };
  }

  // 8. Timer
  const timerMatch = lower.match(/\btimer\s+(?:for\s+)?(\d+)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\b/i)
    || lower.match(/\bset\s+(?:a\s+)?(\d+)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\s+timer\b/i);
  if (timerMatch) {
    const qty = parseInt(timerMatch[1], 10);
    const unit = timerMatch[2].toLowerCase();
    const mult = unit.startsWith('h') ? 3600 : unit.startsWith('m') ? 60 : 1;
    return {
      kind: 'SET_TIMER',
      requiresConfirmation: false,
      timerSeconds: Math.max(1, qty * mult),
    };
  }

  // 9. Flashlight
  if (/\b(turn\s+on|enable|on)\s+(the\s+)?(flashlight|torch)\b/i.test(lower) || /^(flashlight|torch)\s+on$/i.test(lower)) {
    return { kind: 'TOGGLE_FLASHLIGHT', requiresConfirmation: false, flashlightOn: true };
  }
  if (/\b(turn\s+off|disable|off)\s+(the\s+)?(flashlight|torch)\b/i.test(lower) || /^(flashlight|torch)\s+off$/i.test(lower)) {
    return { kind: 'TOGGLE_FLASHLIGHT', requiresConfirmation: false, flashlightOn: false };
  }

  // 10. System Settings (expanded Gemini/Siri/Bixby parity)
  if (
    /\b(open|show|go\s+to)\s+(wi-?fi|bluetooth|display|sound|battery\s+saver|battery|airplane|flight|location|gps|hotspot|tether\w*|mobile\s+data|data|accessibility|apps?|date(?:\s+and\s+time)?)\s*(settings|mode)?\b/i.test(
      lower
    )
  ) {
    const target: JarvisMatch['settingTarget'] = lower.includes('airplane') || lower.includes('flight')
      ? 'airplane'
      : lower.includes('location') || lower.includes('gps')
        ? 'location'
        : lower.includes('hotspot') || lower.includes('tether')
          ? 'hotspot'
          : lower.includes('mobile data') || /\bdata\b/.test(lower)
            ? 'data'
            : lower.includes('battery saver')
              ? 'battery_saver'
              : lower.includes('accessibility')
                ? 'accessibility'
                : /\bapps?\b/.test(lower)
                  ? 'apps'
                  : /\bdate\b/.test(lower)
                    ? 'date'
                    : lower.includes('bluetooth')
                      ? 'bluetooth'
                      : lower.includes('display')
                        ? 'display'
                        : lower.includes('sound')
                          ? 'sound'
                          : lower.includes('battery')
                            ? 'battery'
                            : 'wifi';
    return { kind: 'OPEN_SYSTEM_SETTING', requiresConfirmation: false, settingTarget: target };
  }

  // 10b. Camera / Photo / Selfie / Video / QR Scanner
  if (/\b(scan\s+qr|open\s+qr|qr\s+scanner)\b/i.test(lower)) {
    return { kind: 'OPEN_QR_SCANNER', requiresConfirmation: false };
  }
  if (/\b(record|shoot|start)\s+(a\s+)?video\b/i.test(lower) || /\bopen\s+video\s+camera\b/i.test(lower)) {
    return { kind: 'RECORD_VIDEO', requiresConfirmation: false };
  }
  if (/\b(take|click|capture|snap)\s+(a\s+)?(selfie|photo|picture|pic)\b/i.test(lower)) {
    const isSelfie = lower.includes('selfie');
    const countdownMatch = lower.match(/\bin\s+(\d+)\s*(?:s|sec|seconds?)\b/);
    return {
      kind: 'TAKE_PHOTO',
      requiresConfirmation: false,
      frontCamera: isSelfie,
      countdownSeconds: countdownMatch ? Math.min(10, Math.max(0, parseInt(countdownMatch[1], 10))) : 0,
    };
  }
  if (/^(open|launch)\s+(the\s+)?camera$/i.test(lower)) {
    return { kind: 'OPEN_CAMERA', requiresConfirmation: false };
  }

  // 10c. Screenshot
  if (/\b(take|capture)\s+(a\s+)?screen\s*shot\b/i.test(lower) || lower === 'screenshot') {
    return { kind: 'TAKE_SCREENSHOT', requiresConfirmation: false };
  }

  // 10d. Ringer Mode & DND
  if (/\b(silent\s+mode|put\s+phone\s+on\s+silent|ring\s+silent)\b/i.test(lower)) {
    return { kind: 'SET_RINGER_MODE', requiresConfirmation: false, ringerMode: 'silent' };
  }
  if (/\b(vibrate\s+mode|put\s+phone\s+on\s+vibrate)\b/i.test(lower)) {
    return { kind: 'SET_RINGER_MODE', requiresConfirmation: false, ringerMode: 'vibrate' };
  }
  if (/\b(normal\s+(mode|ring)|unmute\s+phone|ring\s+mode)\b/i.test(lower)) {
    return { kind: 'SET_RINGER_MODE', requiresConfirmation: false, ringerMode: 'normal' };
  }
  if (/\b(turn\s+on|enable|on)\s+(do\s+not\s+disturb|dnd)\b/i.test(lower) || /^(dnd|do\s+not\s+disturb)\s+on$/i.test(lower)) {
    return { kind: 'TOGGLE_DND', requiresConfirmation: false, dndOn: true };
  }
  if (/\b(turn\s+off|disable|off)\s+(do\s+not\s+disturb|dnd)\b/i.test(lower) || /^(dnd|do\s+not\s+disturb)\s+off$/i.test(lower)) {
    return { kind: 'TOGGLE_DND', requiresConfirmation: false, dndOn: false };
  }

  // 10e. Screen Brightness
  const brightPct = lower.match(/\bbrightness\s+(?:to\s+)?(\d{1,3})\s*%?/);
  if (brightPct) {
    return {
      kind: 'SET_BRIGHTNESS',
      requiresConfirmation: false,
      brightnessPct: Math.max(5, Math.min(100, parseInt(brightPct[1], 10))),
    };
  }
  if (/\b(increase|raise|turn\s+up)\s+brightness\b/i.test(lower)) {
    return { kind: 'SET_BRIGHTNESS', requiresConfirmation: false, brightnessMode: 'up' };
  }
  if (/\b(decrease|lower|dim|turn\s+down)\s+brightness\b/i.test(lower)) {
    return { kind: 'SET_BRIGHTNESS', requiresConfirmation: false, brightnessMode: 'down' };
  }
  if (/\bauto\s+brightness\b/i.test(lower)) {
    return { kind: 'SET_BRIGHTNESS', requiresConfirmation: false, brightnessMode: 'auto' };
  }

  // 10f. Global System Navigation Actions
  if (/\b(open\s+notifications?|show\s+notification\s+shade|pull\s+down\s+notifications?)\b/i.test(lower)) {
    return { kind: 'GLOBAL_SYSTEM_ACTION', requiresConfirmation: false, globalAction: 'notifications' };
  }
  if (/\b(open\s+quick\s+settings|show\s+quick\s+settings)\b/i.test(lower)) {
    return { kind: 'GLOBAL_SYSTEM_ACTION', requiresConfirmation: false, globalAction: 'quick_settings' };
  }
  if (/\b(lock\s+(the\s+)?(screen|phone|device))\b/i.test(lower)) {
    return { kind: 'GLOBAL_SYSTEM_ACTION', requiresConfirmation: false, globalAction: 'lock' };
  }
  if (/^(go\s+back|navigate\s+back)$/i.test(lower)) {
    return { kind: 'GLOBAL_SYSTEM_ACTION', requiresConfirmation: false, globalAction: 'back' };
  }
  if (/^(go\s+home|home\s+screen)$/i.test(lower)) {
    return { kind: 'GLOBAL_SYSTEM_ACTION', requiresConfirmation: false, globalAction: 'home' };
  }
  if (/\b(recent\s+apps|open\s+recents|app\s+switcher)\b/i.test(lower)) {
    return { kind: 'GLOBAL_SYSTEM_ACTION', requiresConfirmation: false, globalAction: 'recents' };
  }

  // 10g. Storage, Gallery, Clipboard, Date/Time & Calendar
  if (/\b(storage|free\s+space|disk\s+space)\b/i.test(lower) && !lower.includes('cloud')) {
    return { kind: 'GET_STORAGE_INFO', requiresConfirmation: false };
  }
  if (/^(open|show)\s+(my\s+)?(gallery|photos)$/i.test(lower)) {
    return { kind: 'OPEN_GALLERY', requiresConfirmation: false };
  }
  if (/\b(?:what'?s|what\s+is|read|show)\s+(?:is\s+)?(?:in\s+)?(?:my\s+)?clipboard\b/i.test(lower)) {
    return { kind: 'READ_CLIPBOARD', requiresConfirmation: false };
  }
  const copyMatch = input.match(/^copy\s+(.+)$/i);
  if (copyMatch) {
    return { kind: 'COPY_TEXT', requiresConfirmation: false, clipboardText: copyMatch[1].trim() };
  }
  if (/\b(what\s+time\s+is\s+it|current\s+time|today'?s\s+date|what\s+date\s+is\s+it|what\s+day\s+is\s+it)\b/i.test(lower)) {
    return { kind: 'GET_DATETIME_INFO', requiresConfirmation: false };
  }
  const calMatch = input.match(/^(?:add|schedule|create)\s+(?:a\s+)?(?:calendar\s+)?(?:event|meeting)\s+(.+)$/i);
  if (calMatch) {
    return { kind: 'ADD_CALENDAR_EVENT', requiresConfirmation: false, eventTitle: calMatch[1].trim() };
  }

  // 11. Maps Navigation
  const navMatch = input.match(/^(?:navigate\s+to|directions\s+to|take\s+me\s+to|route\s+to)\s+(.+)$/i);
  if (navMatch) {
    return { kind: 'NAVIGATE_MAPS', requiresConfirmation: false, destination: navMatch[1].trim() };
  }

  // 12. Web Search
  const webMatch = input.match(/^(?:search|google|look\s+up)\s+(?:for\s+)?(.+)$/i);
  if (webMatch && !lower.includes('whatsapp')) {
    return { kind: 'WEB_SEARCH', requiresConfirmation: false, query: webMatch[1].trim() };
  }

  // 13. Battery Status
  if (/\b(battery|charge)\s*(level|percent|percentage|status|left)?\b/i.test(lower) && !lower.includes('setting')) {
    return { kind: 'GET_BATTERY_STATUS', requiresConfirmation: false };
  }

  // 14. Safe Calculator (e.g. "what is 18% of 4500" or "calculate 120 * 4")
  const pctOf = lower.match(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/);
  if (pctOf) {
    return { kind: 'CALCULATE', requiresConfirmation: false, mathExpr: `${pctOf[1]}% of ${pctOf[2]}` };
  }
  const calcMatch = input.match(/^(?:what\s+is|calculate|calc)\s+([0-9+\-*/().\s]+)$/i);
  if (calcMatch) {
    return { kind: 'CALCULATE', requiresConfirmation: false, mathExpr: calcMatch[1].trim() };
  }

  return null;
}
