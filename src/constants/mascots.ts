import type { ImageSource } from 'expo-image';

export type MascotBuddy = 'kage' | 'kani' | 'uyir' | 'amaidhi' | 'padippu' | 'kaval';

export const MASCOT_SM = {
  amaidhi: require('../../assets/moscot-sm/amaidhi.webp'),
  angry: require('../../assets/moscot-sm/angry.webp'),
  bye: require('../../assets/moscot-sm/bye.webp'),
  celebrating: require('../../assets/moscot-sm/celebrating.webp'),
  cheering: require('../../assets/moscot-sm/cheering.webp'),
  confused: require('../../assets/moscot-sm/confused.webp'),
  curious: require('../../assets/moscot-sm/curious.webp'),
  determined: require('../../assets/moscot-sm/determined.webp'),
  disappointed: require('../../assets/moscot-sm/disappointed.webp'),
  dreaming: require('../../assets/moscot-sm/dreaming.webp'),
  focused: require('../../assets/moscot-sm/focused.webp'),
  hydrated: require('../../assets/moscot-sm/hydrated.webp'),
  idle: require('../../assets/moscot-sm/idle.webp'),
  kani: require('../../assets/moscot-sm/kani.webp'),
  kaval: require('../../assets/moscot-sm/kaval.webp'),
  laughing: require('../../assets/moscot-sm/laughing.webp'),
  listening: require('../../assets/moscot-sm/listening.webp'),
  loved: require('../../assets/moscot-sm/loved.webp'),
  meditating: require('../../assets/moscot-sm/meditating.webp'),
  mischievous: require('../../assets/moscot-sm/mischievous.webp'),
  motivating: require('../../assets/moscot-sm/motivating.webp'),
  padippu: require('../../assets/moscot-sm/padippu.webp'),
  proud: require('../../assets/moscot-sm/proud.webp'),
  relieved: require('../../assets/moscot-sm/relieved.webp'),
  sad: require('../../assets/moscot-sm/sad.webp'),
  shocked: require('../../assets/moscot-sm/shocked.webp'),
  shy: require('../../assets/moscot-sm/shy.webp'),
  sick: require('../../assets/moscot-sm/sick.webp'),
  sleepy: require('../../assets/moscot-sm/sleepy.webp'),
  smiling: require('../../assets/moscot-sm/smiling.webp'),
  speaking: require('../../assets/moscot-sm/speaking.webp'),
  surprised: require('../../assets/moscot-sm/surprised.webp'),
  thinking: require('../../assets/moscot-sm/thinking.webp'),
  tired: require('../../assets/moscot-sm/tired.webp'),
  uyir: require('../../assets/moscot-sm/uyir.webp'),
  walking: require('../../assets/moscot-sm/walking.webp'),
  waving: require('../../assets/moscot-sm/waving.webp'),
} as const satisfies Record<string, ImageSource>;

export const MASCOT_LG = {
  amaidhi: require('../../assets/moscot-lg/amaidhi.webp'),
  angry: require('../../assets/moscot-lg/angry.webp'),
  bye: require('../../assets/moscot-lg/bye.webp'),
  celebrating: require('../../assets/moscot-lg/celebrating.webp'),
  cheering: require('../../assets/moscot-lg/cheering.webp'),
  confused: require('../../assets/moscot-lg/confused.webp'),
  curious: require('../../assets/moscot-lg/curious.webp'),
  determined: require('../../assets/moscot-lg/determined.webp'),
  disappointed: require('../../assets/moscot-lg/disappointed.webp'),
  dreaming: require('../../assets/moscot-lg/dreaming.webp'),
  focused: require('../../assets/moscot-lg/focused.webp'),
  hydrated: require('../../assets/moscot-lg/hydrated.webp'),
  idle: require('../../assets/moscot-lg/idle.webp'),
  kani: require('../../assets/moscot-lg/kani.webp'),
  kaval: require('../../assets/moscot-lg/kaval.webp'),
  laughing: require('../../assets/moscot-lg/laughing.webp'),
  listening: require('../../assets/moscot-lg/listening.webp'),
  loved: require('../../assets/moscot-lg/loved.webp'),
  meditating: require('../../assets/moscot-lg/meditating.webp'),
  mischievous: require('../../assets/moscot-lg/mischievous.webp'),
  motivating: require('../../assets/moscot-lg/motivating.webp'),
  padippu: require('../../assets/moscot-lg/padippu.webp'),
  proud: require('../../assets/moscot-lg/proud.webp'),
  relieved: require('../../assets/moscot-lg/relieved.webp'),
  sad: require('../../assets/moscot-lg/sad.webp'),
  shocked: require('../../assets/moscot-lg/shocked.webp'),
  shy: require('../../assets/moscot-lg/shy.webp'),
  sick: require('../../assets/moscot-lg/sick.webp'),
  sleepy: require('../../assets/moscot-lg/sleepy.webp'),
  smiling: require('../../assets/moscot-lg/smiling.webp'),
  speaking: require('../../assets/moscot-lg/speaking.webp'),
  surprised: require('../../assets/moscot-lg/surprised.webp'),
  thinking: require('../../assets/moscot-lg/thinking.webp'),
  tired: require('../../assets/moscot-lg/tired.webp'),
  uyir: require('../../assets/moscot-lg/uyir.webp'),
  walking: require('../../assets/moscot-lg/walking.webp'),
  waving: require('../../assets/moscot-lg/waving.webp'),
} as const satisfies Record<string, ImageSource>;

export type MascotPose = keyof typeof MASCOT_SM;

export const BUDDY_META: Record<
  MascotBuddy,
  { name: string; role: string; defaultPose: MascotPose; canRoast: boolean }
> = {
  kage: { name: 'Kage', role: 'Leader', defaultPose: 'idle', canRoast: true },
  kani: { name: 'Kani', role: 'Money Buddy', defaultPose: 'kani', canRoast: true },
  uyir: { name: 'Uyir', role: 'Health Buddy', defaultPose: 'uyir', canRoast: false },
  amaidhi: { name: 'Amaidhi', role: 'Calm & Mood', defaultPose: 'amaidhi', canRoast: false },
  padippu: { name: 'Padippu', role: 'Study Buddy', defaultPose: 'padippu', canRoast: false },
  kaval: { name: 'Kaval', role: 'Safety Buddy', defaultPose: 'kaval', canRoast: false },
};

export function resolveMascotSource(
  pose: MascotPose,
  displaySize: number
): ImageSource {
  return displaySize > 96 ? MASCOT_LG[pose] : MASCOT_SM[pose];
}

/**
 * Picks the right buddy & pose for a user message or context.
 * Hard rule from moscot.md: sad / stressed / lonely / anxious ALWAYS routes to Amaidhi (never roast).
 */
export function routeBuddyForMessage(text: string): { buddy: MascotBuddy; pose: MascotPose } {
  const lower = text.toLowerCase();
  if (/(sad|lonely|stress|anxious|depress|cry|hurt|tired|burnout|breathe|meditat)/.test(lower)) {
    return {
      buddy: 'amaidhi',
      pose: /(sad|lonely|cry|hurt)/.test(lower)
        ? 'sad'
        : /(meditat|breathe)/.test(lower)
          ? 'meditating'
          : 'relieved',
    };
  }
  if (/(scam|otp|password|fraud|hack|virus|phish|safe|shield|block)/.test(lower)) {
    return {
      buddy: 'kaval',
      pose: /(password|otp)/.test(lower)
        ? 'angry'
        : /(scam|fraud|hack|phish)/.test(lower)
          ? 'shocked'
          : 'kaval',
    };
  }
  if (/(money|rs|rupee|budget|spend|spent|paid|salary|save|saving|wallet|dare|coin)/.test(lower)) {
    return {
      buddy: 'kani',
      pose: /(overspend|waste|too much)/.test(lower)
        ? 'shocked'
        : /(salary|saved|goal)/.test(lower)
          ? 'loved'
          : 'kani',
    };
  }
  if (/(water|drink|hydrat|medicine|pill|tablet|vitamin|sleep|workout|gym|sick|health)/.test(lower)) {
    return {
      buddy: 'uyir',
      pose: /(water|drink|hydrat)/.test(lower)
        ? 'hydrated'
        : /(sick|fever|cold|pain)/.test(lower)
          ? 'sick'
          : /(sleep|bed|night)/.test(lower)
            ? 'sleepy'
            : /(workout|gym)/.test(lower)
              ? 'cheering'
              : 'uyir',
    };
  }
  if (/(study|exam|homework|focus|pomodoro|read|task|test|revise|learn)/.test(lower)) {
    return {
      buddy: 'padippu',
      pose: /(exam|focus|pomodoro)/.test(lower) ? 'focused' : 'padippu',
    };
  }
  return { buddy: 'kage', pose: 'smiling' };
}
