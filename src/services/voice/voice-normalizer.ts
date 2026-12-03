export interface InstalledAppCandidate {
  name: string;
  packageName: string;
}

const PHRASE_CORRECTIONS: [RegExp, string][] = [
  // Payment & Finance homophones
  [/\b(f\s*g\s*p|fgp|f\s*g\s*pay|g\s*p|g\s*pay|gee\s*pay|ji\s*pay|jeepay|google\s*pay)\b/gi, 'GPay'],
  [/\b(phone\s*pay|phone\s*pe|fone\s*pe|fone\s*pay|fonpe)\b/gi, 'PhonePe'],
  [/\b(pay\s*tm|pay\s*them|pay\s*time|pay\s*team|peytm)\b/gi, 'Paytm'],
  [/\b(you\s*pi|up\s*i|u\s*p\s*i)\b/gi, 'UPI'],
  [/\b(swiggy|swigy|sue\s*key)\b/gi, 'Swiggy'],
  [/\b(zomato|tomato|zamato)\b/gi, 'Zomato'],

  // Popular App name homophones
  [/\b(what['’]?s\s*up|whats\s*up|what\s*app|watsapp|watts\s*app|whats\s*app)\b/gi, 'WhatsApp'],
  [/\b(you\s*tube|u\s*tube)\b/gi, 'YouTube'],
  [/\b(insta\s*gram|in\s*stagram)\b/gi, 'Instagram'],
  [/\b(snap\s*chat)\b/gi, 'Snapchat'],
  [/\b(tele\s*gram)\b/gi, 'Telegram'],
  [/\b(spot\s*ify)\b/gi, 'Spotify'],
  [/\b(link\s*ed\s*in|link\s*din)\b/gi, 'LinkedIn'],
  [/\b(gmail|g\s*mail|gee\s*mail)\b/gi, 'Gmail'],
  [/\b(chrome|krome)\b/gi, 'Chrome'],

  // Productivity & Habit homophones
  [/\b(pomo\s*doro|pomodora)\b/gi, 'Pomodoro'],
  [/\b(neuro\s*ninja)\b/gi, 'NeuroNinja'],
];

const APP_ALIASES: Record<string, string[]> = {
  whatsapp: ['whatsapp', 'whats up', "what's up", 'what app', 'wa'],
  gpay: ['gpay', 'google pay', 'fgp', 'gp', 'g pay', 'tez'],
  phonepe: ['phonepe', 'phone pay', 'phone pe'],
  paytm: ['paytm', 'pay tm', 'pay them'],
  youtube: ['youtube', 'you tube', 'yt'],
  instagram: ['instagram', 'insta', 'ig'],
  snapchat: ['snapchat', 'snap'],
  spotify: ['spotify'],
  telegram: ['telegram', 'tg'],
  chrome: ['chrome', 'browser'],
  gmail: ['gmail', 'mail', 'email'],
  swiggy: ['swiggy'],
  zomato: ['zomato'],
  uber: ['uber'],
  ola: ['ola'],
  amazon: ['amazon'],
  flipkart: ['flipkart'],
};

const SMALL_NUMBERS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

/**
 * Converts common Indian-English spoken numbers (e.g. "four fifty", "five hundred", "two thousand")
 * into digits while preserving surrounding text.
 */
export function normalizeSpokenNumbers(input: string): string {
  let out = input;

  // Pattern: "<single digit> <tens>" like "four fifty" -> "450", "two twenty" -> "220"
  out = out.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine)\s+(ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:\s+(one|two|three|four|five|six|seven|eight|nine))?\b/gi,
    (_m, hWord: string, tWord: string, uWord?: string) => {
      const h = SMALL_NUMBERS[hWord.toLowerCase()] ?? 0;
      const t = SMALL_NUMBERS[tWord.toLowerCase()] ?? 0;
      const u = uWord ? (SMALL_NUMBERS[uWord.toLowerCase()] ?? 0) : 0;
      return String(h * 100 + t + u);
    }
  );

  // Pattern: "<word> hundred/thousand"
  out = out.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)\s+(hundred|thousand)\b/gi,
    (_m, numWord: string, scaleWord: string) => {
      const base = SMALL_NUMBERS[numWord.toLowerCase()] ?? 0;
      const mult = scaleWord.toLowerCase() === 'thousand' ? 1000 : 100;
      return String(base * mult);
    }
  );

  // Standalone tens + units: "forty five" -> "45"
  out = out.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s+(one|two|three|four|five|six|seven|eight|nine)\b/gi,
    (_m, tWord: string, uWord: string) => {
      const t = SMALL_NUMBERS[tWord.toLowerCase()] ?? 0;
      const u = SMALL_NUMBERS[uWord.toLowerCase()] ?? 0;
      return String(t + u);
    }
  );

  return out;
}

/**
 * Normalizes noisy STT transcripts for NeuroNinja domain commands, app names, and spoken numbers.
 */
export function normalizeVoiceTranscript(raw: string): string {
  let text = (raw || '').trim();
  if (!text) return '';

  for (const [pattern, replacement] of PHRASE_CORRECTIONS) {
    text = text.replace(pattern, replacement);
  }
  text = normalizeSpokenNumbers(text);
  return text.replace(/\s+/g, ' ').trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function soundex(s: string): string {
  const clean = s.toUpperCase().replace(/[^A-Z]/g, '');
  if (!clean) return '';
  const map: Record<string, string> = {
    B: '1', F: '1', P: '1', V: '1',
    C: '2', G: '2', J: '2', K: '2', Q: '2', S: '2', X: '2', Z: '2',
    D: '3', T: '3',
    L: '4',
    M: '5', N: '5',
    R: '6',
  };
  let code = clean[0];
  let prev = map[clean[0]] || '';
  for (let i = 1; i < clean.length && code.length < 4; i++) {
    const c = map[clean[i]] || '';
    if (c && c !== prev) code += c;
    prev = c || prev;
  }
  return code.padEnd(4, '0');
}

/**
 * Matches a spoken app name (even with STT misrecognitions like "what's up" -> WhatsApp)
 * against installed launcher apps using normalized aliases, substring, Levenshtein, and Soundex.
 */
export function findBestMatchingApp<T extends InstalledAppCandidate>(
  spokenApp: string,
  installedApps: T[]
): T | null {
  const normalized = normalizeVoiceTranscript(spokenApp).toLowerCase().trim();
  if (!normalized || installedApps.length === 0) return null;

  // 1. Direct normalized substring match
  const direct = installedApps.find((a) => a.name.toLowerCase().includes(normalized));
  if (direct) return direct;

  // 2. Alias expansion match
  for (const [canonical, aliases] of Object.entries(APP_ALIASES)) {
    if (aliases.some((al) => normalized.includes(al) || al.includes(normalized))) {
      const aliasHit = installedApps.find(
        (a) =>
          a.name.toLowerCase().includes(canonical) ||
          a.packageName.toLowerCase().includes(canonical)
      );
      if (aliasHit) return aliasHit;
    }
  }

  // 3. Phonetic + Levenshtein scoring
  const spokenSoundex = soundex(normalized);
  let bestApp: T | null = null;
  let bestScore = 0;

  for (const app of installedApps) {
    const appName = app.name.toLowerCase().trim();
    const maxLen = Math.max(normalized.length, appName.length);
    const sim = maxLen > 0 ? 1 - levenshtein(normalized, appName) / maxLen : 0;
    const phoneticBonus = soundex(appName) === spokenSoundex ? 0.25 : 0;
    const score = sim + phoneticBonus;
    if (score > bestScore) {
      bestScore = score;
      bestApp = app;
    }
  }

  return bestScore >= 0.52 ? bestApp : null;
}
