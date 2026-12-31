export type AppPersonalityLanguage = 'en' | 'tanglish' | 'ta';

export function buildLanguageInstruction(lang: AppPersonalityLanguage): string {
  if (lang === 'ta') {
    return 'Always respond naturally in Tamil (தமிழ்). Keep NeuroNinja feature and module names in English (e.g. Habits, Tasks, Focus, Study Room, Library, Life Log, Calendar, Vision Board, Alarms).';
  }
  if (lang === 'tanglish') {
    return 'Always respond naturally in friendly Tanglish (Tamil written in English letters). Keep NeuroNinja feature and module names in English (e.g. Habits, Tasks, Focus, Study Room, Library, Life Log, Calendar, Vision Board, Alarms).';
  }
  return 'Respond naturally in clear, warm, concise English.';
}

export type PersonalityKey =
  | 'mascot.quickadd.open'
  | 'mascot.quickadd.listening'
  | 'mascot.quickadd.thinking'
  | 'mascot.quickadd.confused'
  | 'mascot.quickadd.saved'
  | 'mascot.quickadd.error'
  | 'mascot.quickadd.mic_denied'
  | 'greeting.morning'
  | 'greeting.afternoon'
  | 'greeting.evening'
  | 'greeting.night'
  | 'toast.undo_saved'
  | 'toast.goal_boss_hit'
  | 'empty.tasks'
  | 'empty.wallet'
  | 'notify.water'
  | 'notify.shield'
  | 'celebrate.streak'
  | 'celebrate.levelup'
  | 'miss.habit';

type LocalizedVariants = Record<AppPersonalityLanguage, string[]>;

export const PERSONALITY_STRINGS: Record<PersonalityKey, LocalizedVariants> = {
  'mascot.quickadd.open': {
    en: [
      'Tell me, what should I add?',
      'Ready when you are. Type or speak!',
      'Drop tasks, expenses, or habits here.',
    ],
    tanglish: [
      'Sollu bro, enna add pannanum?',
      'Sollu {name}, inniku enna add pannalam?',
      'Kekuren, task or expense edhu vena sollu.',
    ],
    ta: [
      'சொல்லுங்க, என்ன add பண்ணனும்?',
      'சொல்லுங்க {name}, இன்னைக்கு என்ன சேர்க்கலாம்?',
      'Task, expense அல்லது habit சொல்லுங்க.',
    ],
  },
  'mascot.quickadd.listening': {
    en: ['Listening...', 'Go ahead, I am listening...'],
    tanglish: ['Kekuren, sollu...', 'Sollu bro, kekuren...'],
    ta: ['கேட்கிறேன், சொல்லுங்க...', 'சொல்லுங்க, நான் கேட்கிறேன்...'],
  },
  'mascot.quickadd.thinking': {
    en: ['One second...', 'Sorting that out...'],
    tanglish: ['Oru second...', 'Konjamiru bro, paakuren...'],
    ta: ['ஒரு நிமிஷம்...', 'பார்க்கிறேன்...'],
  },
  'mascot.quickadd.confused': {
    en: ['Is this a task or an expense?', 'Should I save this as task or expense?'],
    tanglish: ['Idhu task ah, expense ah?', 'Bro, idhu task ah illa wallet expense ah?'],
    ta: ['இது task-ஆ இல்லை expense-ஆ?', 'Task-ஆ சேர்க்கவா, expense-ஆ சேர்க்கவா?'],
  },
  'mascot.quickadd.saved': {
    en: [
      'Done! {count} things added.',
      'All set! Saved {count} items cleanly.',
      'Nice! {count} things logged to your Dojo.',
    ],
    tanglish: [
      'Done bro, {count} thing add panniten.',
      'Semma, {module} la potuten!',
      'Mudichita! {count} item save aayiduchu.',
    ],
    ta: [
      'முடிஞ்சது! {count} சேர்த்துட்டேன்.',
      'சூப்பர், {module}-ல சேர்த்துட்டேன்!',
      'நல்லது! {count} items சேமிச்சாச்சு.',
    ],
  },
  'mascot.quickadd.error': {
    en: ['Did not catch that, say again?', 'Missed that. Tap mic and try again?'],
    tanglish: ['Kekkala, marupadiyum sollu?', 'Puriyala bro, konjam clear ah sollu?'],
    ta: ['கேட்கல, மறுபடியும் சொல்லுங்க?', 'புரியல, இன்னொரு தடவை சொல்லுங்க?'],
  },
  'mascot.quickadd.mic_denied': {
    en: ['Mic access is off. Allow mic or just type below!'],
    tanglish: ['Mic permission off la iruku bro. Allow pannu, illa type pannu!'],
    ta: ['Mic அனுமதி இல்லை. Allow பண்ணுங்க அல்லது type பண்ணுங்க!'],
  },
  'greeting.morning': {
    en: [
      'Good morning, {name}',
      'Fresh sunrise, {name}. Let us build momentum.',
      'Morning, {name}! Ready for a calm start?',
    ],
    tanglish: [
      'Kaala vanakkam {name}, inniku plan ready ah?',
      'Good morning {name}, konjam konjama start pannalam.',
      'Morning bro! Inniku semma focus day.',
    ],
    ta: [
      'காலை வணக்கம் {name}, இன்னைக்கு plan ready-ஆ?',
      'காலை வணக்கம் {name}, நிதானமா ஆரம்பிக்கலாம்.',
      'இனிய காலை {name}, நல்ல focus நாள்!',
    ],
  },
  'greeting.afternoon': {
    en: [
      'Good afternoon, {name}',
      'Keep your steady pace, {name}.',
      'Afternoon check-in, {name}.',
    ],
    tanglish: [
      'Afternoon {name}, ippo eppadi pogudhu?',
      'Konjam water kudichiya {name}? Keep going!',
      'Semma pace bro, apram next task paakalam.',
    ],
    ta: [
      'மதிய வணக்கம் {name}, எப்படி போகுது?',
      'கொஞ்சம் தண்ணி குடிச்சீங்களா {name}?',
      'நல்ல வேகம் {name}, தொடருங்க!',
    ],
  },
  'greeting.evening': {
    en: [
      'Good evening, {name}',
      'Golden hour wind-down, {name}.',
      'Evening, {name}. Wrapping up strong.',
    ],
    tanglish: [
      'Maalai vanakkam {name}, inniku nalla try.',
      'Evening bro, konjam remaining mudichidalam.',
      'Ippo calm ah wind down pannalam, {name}.',
    ],
    ta: [
      'மாலை வணக்கம் {name}, நல்ல முயற்சி.',
      'மாலை {name}, மிச்சம் இருக்கிறதை முடிக்கலாம்.',
      'இப்போ அமைதியா முடிக்கலாம், {name}.',
    ],
  },
  'greeting.night': {
    en: [
      'Good night, {name}',
      'Getting late, {name}. Rest well soon.',
      'Quiet night in the Dojo, {name}.',
    ],
    tanglish: [
      'Late aayiduchu bro, thoonga polama?',
      'Good night {name}, naalaiku fresh ah paakalam.',
      'Ippo rest eduthuko {name}, thoonga neram aachu.',
    ],
    ta: [
      'நேரம் ஆயிடுச்சு {name}, தூங்க போலாமா?',
      'இனிய இரவு {name}, நாளைக்கு fresh-ஆ பார்க்கலாம்.',
      'இப்போ ஓய்வெடுங்க {name}, நல்ல இரவு.',
    ],
  },
  'toast.undo_saved': {
    en: ['Saved {count} items. Tap Undo within 5s.'],
    tanglish: ['Done bro, {count} item save aachu. Undo venumna tap pannu.'],
    ta: ['{count} சேமிக்கப்பட்டது. Undo பண்ண tap பண்ணுங்க.'],
  },
  'toast.goal_boss_hit': {
    en: ['Boss took {count}% damage! Keep going!'],
    tanglish: ['Semma hit bro! Boss HP {count}% koranjiduchu!'],
    ta: ['சூப்பர் அடி! Boss HP {count}% குறைஞ்சது!'],
  },
  'empty.tasks': {
    en: ['Nothing here yet. Tap Kage to add a task.'],
    tanglish: ['Onnum illa bro, Kage ah tap panni add pannu.'],
    ta: ['இப்போ எதுவும் இல்லை, Kage-ஐ tap பண்ணி சேருங்க.'],
  },
  'empty.wallet': {
    en: ['No expenses today. Nice restraint!'],
    tanglish: ['Inniki selave illa, semma bro.'],
    ta: ['இன்னைக்கு செலவே இல்லை, சூப்பர்!'],
  },
  'notify.water': {
    en: ['Time for water! Only {count} glasses so far.'],
    tanglish: ['Bro, water kudichiya? {count} glass dhaan aachu.'],
    ta: ['தண்ணி குடிச்சீங்களா? இன்னும் {count} glass தான் ஆச்சு.'],
  },
  'notify.shield': {
    en: ['Shield is ON. Your phone is guarded.'],
    tanglish: ['Shield ON bro, phone safe.'],
    ta: ['Shield ON-ல இருக்கு, கவனம் பாதுகாப்பா இருக்கு.'],
  },
  'celebrate.streak': {
    en: [
      'Awesome! {count} day streak!',
      '{count} days in a row. Unstoppable!',
      'Streak locked at {count} days!',
    ],
    tanglish: [
      'Semma bro, {count} day streak!',
      'Kalakita! {count} day streak continuous ah!',
      '{count} day streak mudichita, super!',
    ],
    ta: [
      'சூப்பர், {count} நாள் streak!',
      'அருமை! {count} நாள் தொடர்ந்து!',
      '{count} நாள் streak முடிச்சிட்டீங்க!',
    ],
  },
  'celebrate.levelup': {
    en: ['Level up! {belt} belt unlocked!'],
    tanglish: ['Level up bro, {belt} belt vandhachu!'],
    ta: ['Level up! {belt} belt கிடைச்சாச்சு!'],
  },
  'miss.habit': {
    en: ['No worries, we will get it tomorrow.'],
    tanglish: ['Paravala bro, naalaiku paathukalam.'],
    ta: ['பரவாயில்ல, நாளைக்கு பார்த்துக்கலாம்.'],
  },
};

const lastVariantIndex = new Map<string, number>();

export function interpolatePersonality(
  template: string,
  vars?: Record<string, string | number | undefined>
): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key: string) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export function getPersonalityLine(
  key: PersonalityKey,
  lang: AppPersonalityLanguage,
  vars?: Record<string, string | number | undefined>
): string {
  const entry = PERSONALITY_STRINGS[key];
  if (!entry) return '';
  const list = entry[lang]?.length ? entry[lang] : entry.en;
  if (!list || list.length === 0) return '';

  const cacheKey = `${lang}:${key}`;
  let idx = 0;
  if (list.length > 1) {
    const prevIdx = lastVariantIndex.get(cacheKey);
    idx = Math.floor(Math.random() * list.length);
    if (idx === prevIdx) {
      idx = (idx + 1) % list.length;
    }
    lastVariantIndex.set(cacheKey, idx);
  }

  return interpolatePersonality(list[idx], vars).replace(/\s+/g, ' ').trim();
}

export function detectDefaultOnboardingLanguage(): AppPersonalityLanguage {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale || '';
    const upper = locale.toUpperCase();
    if (upper.startsWith('TA') && (upper.includes('-IN') || upper === 'TA')) {
      return 'tanglish';
    }
  } catch {
    // ignore
  }
  return 'en';
}
