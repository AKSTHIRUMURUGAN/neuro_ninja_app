import type { MascotPose } from '../../constants/mascots';
import type { BreathingPattern, MoodRating } from './health-types';

export type MoodQuadrant = 'charged' | 'bright' | 'heavy' | 'serene';

export interface EmotionWord {
  id: string;
  label: string;
  definition: string;
}

export interface QuadrantMeta {
  id: MoodQuadrant;
  title: string;
  subtitle: string;
  color: string;
  softBg: string;
  moodRating: MoodRating;
  defaultMoodScore: number;
  energyBase: number;
  pleasantnessBase: number;
  mascotPose: MascotPose;
  amaidhiLine: string;
  primaryAction: {
    label: string;
    subtitle: string;
    route: string;
    icon: string;
    pattern?: BreathingPattern;
  };
  secondaryAction: {
    label: string;
    subtitle: string;
    route: string;
    icon: string;
  };
  emotions: EmotionWord[];
}

export const MOOD_QUADRANTS: Record<MoodQuadrant, QuadrantMeta> = {
  charged: {
    id: 'charged',
    title: 'Charged',
    subtitle: 'High energy · Tense',
    color: '#E57373',
    softBg: 'rgba(229, 115, 115, 0.16)',
    moodRating: 'bad',
    defaultMoodScore: 2,
    energyBase: 8,
    pleasantnessBase: 3,
    mascotPose: 'listening',
    amaidhiLine: "I hear that tension. Let's soften your shoulders together for a minute.",
    primaryAction: {
      label: 'Physiological Sigh',
      subtitle: 'Fastest 60s stress reset',
      route: '/lifeos/health/calm?mode=breathe&pattern=sigh',
      icon: 'wind',
      pattern: 'sigh',
    },
    secondaryAction: {
      label: 'Untangle a Thought',
      subtitle: '3-step gentle CBT reframe',
      route: '/lifeos/health/reflect',
      icon: 'sparkles',
    },
    emotions: [
      { id: 'anxious', label: 'Anxious', definition: 'Worried about what might happen next.' },
      { id: 'stressed', label: 'Stressed', definition: 'Carrying more demand than feels comfortable.' },
      { id: 'overwhelmed', label: 'Overwhelmed', definition: 'Too many inputs pulling at once.' },
      { id: 'frustrated', label: 'Frustrated', definition: 'Blocked from something you care about.' },
      { id: 'restless', label: 'Restless', definition: 'Energy bubbling with nowhere clear to land.' },
      { id: 'irritated', label: 'Irritated', definition: 'On edge from small frictions piling up.' },
      { id: 'nervous', label: 'Nervous', definition: 'Butterflies before something meaningful.' },
      { id: 'uneasy', label: 'Uneasy', definition: 'A quiet sense that something feels off.' },
      { id: 'pressured', label: 'Pressured', definition: 'Feeling rushed or watched to perform.' },
      { id: 'angry', label: 'Angry', definition: 'Strong heat around a crossed boundary.' },
      { id: 'tense', label: 'Tense', definition: 'Body holding tight in anticipation.' },
      { id: 'scattered', label: 'Scattered', definition: 'Attention jumping quickly between thoughts.' },
    ],
  },
  bright: {
    id: 'bright',
    title: 'Bright',
    subtitle: 'High energy · Pleasant',
    color: '#F2B84B',
    softBg: 'rgba(242, 184, 75, 0.16)',
    moodRating: 'great',
    defaultMoodScore: 5,
    energyBase: 8,
    pleasantnessBase: 8,
    mascotPose: 'cheering',
    amaidhiLine: 'Lovely energy! Channel this spark into something playful or meaningful.',
    primaryAction: {
      label: '3-Game Brain Boost',
      subtitle: 'Ride your focus wave',
      route: '/lifeos/arena/dual-n-back',
      icon: 'flash-outline',
    },
    secondaryAction: {
      label: 'Deep Focus Prime',
      subtitle: 'Lock in with 3m Box Breath',
      route: '/lifeos/health/calm?mode=breathe&pattern=box',
      icon: 'compass-outline',
    },
    emotions: [
      { id: 'energized', label: 'Energized', definition: 'Alive, capable, and ready to move.' },
      { id: 'joyful', label: 'Joyful', definition: 'Warm lightness bubbling up naturally.' },
      { id: 'excited', label: 'Excited', definition: 'Eagerly looking forward to what is ahead.' },
      { id: 'proud', label: 'Proud', definition: 'Honoring your own effort and growth.' },
      { id: 'motivated', label: 'Motivated', definition: 'Pulled forward by clear purpose.' },
      { id: 'inspired', label: 'Inspired', definition: 'Sparked with fresh creative possibility.' },
      { id: 'confident', label: 'Confident', definition: 'Trusting yourself to handle what comes.' },
      { id: 'curious', label: 'Curious', definition: 'Open and playfully eager to explore.' },
      { id: 'hopeful', label: 'Hopeful', definition: 'Believing good things can unfold.' },
      { id: 'focused', label: 'Focused', definition: 'Mind clear and absorbed in flow.' },
      { id: 'playful', label: 'Playful', definition: 'Lighthearted and open to delight.' },
      { id: 'determined', label: 'Determined', definition: 'Steady resolve toward a meaningful goal.' },
    ],
  },
  heavy: {
    id: 'heavy',
    title: 'Heavy',
    subtitle: 'Low energy · Tender',
    color: '#6C91BF',
    softBg: 'rgba(108, 145, 191, 0.16)',
    moodRating: 'terrible',
    defaultMoodScore: 2,
    energyBase: 3,
    pleasantnessBase: 3,
    mascotPose: 'relieved',
    amaidhiLine: 'You do not have to push today. One gentle breath is more than enough.',
    primaryAction: {
      label: '5-4-3-2-1 Grounding',
      subtitle: 'Come back softly to right now',
      route: '/lifeos/health/calm?mode=ground',
      icon: 'leaf-outline',
    },
    secondaryAction: {
      label: 'Gentle Reframe',
      subtitle: 'Kind perspective without pressure',
      route: '/lifeos/health/reflect',
      icon: 'heart-outline',
    },
    emotions: [
      { id: 'drained', label: 'Drained', definition: 'Battery running low after giving a lot.' },
      { id: 'tired', label: 'Tired', definition: 'Body and mind asking for real rest.' },
      { id: 'sad', label: 'Sad', definition: 'A soft ache for something missed or lost.' },
      { id: 'lonely', label: 'Lonely', definition: 'Longing for warm, genuine connection.' },
      { id: 'down', label: 'Down', definition: 'Energy muted beneath a quiet cloud.' },
      { id: 'numb', label: 'Numb', definition: 'Feeling paused or far away from feelings.' },
      { id: 'disappointed', label: 'Disappointed', definition: 'Reality fell short of what you hoped.' },
      { id: 'discouraged', label: 'Discouraged', definition: 'Effort feels heavy right now.' },
      { id: 'foggy', label: 'Foggy', definition: 'Thinking feels slow or cloudy.' },
      { id: 'vulnerable', label: 'Vulnerable', definition: 'Heart feeling open and delicate.' },
      { id: 'burnt_out', label: 'Burnt out', definition: 'Deep fatigue from long-running strain.' },
      { id: 'bored', label: 'Bored', definition: 'Under-stimulated and craving novelty.' },
    ],
  },
  serene: {
    id: 'serene',
    title: 'Serene',
    subtitle: 'Low energy · Peaceful',
    color: '#6AB592',
    softBg: 'rgba(106, 181, 146, 0.16)',
    moodRating: 'good',
    defaultMoodScore: 4,
    energyBase: 4,
    pleasantnessBase: 8,
    mascotPose: 'meditating',
    amaidhiLine: 'What a gentle place to rest. Savor this quiet moment.',
    primaryAction: {
      label: 'Resonance Breath (5-5)',
      subtitle: 'Deepen calm & HRV balance',
      route: '/lifeos/health/calm?mode=breathe&pattern=resonance',
      icon: 'water-outline',
      pattern: 'resonance',
    },
    secondaryAction: {
      label: 'NSDR / Rest Track',
      subtitle: 'Restore mind deeply',
      route: '/lifeos/health/meditate',
      icon: 'moon-outline',
    },
    emotions: [
      { id: 'calm', label: 'Calm', definition: 'Steady breathing, unhurried mind.' },
      { id: 'peaceful', label: 'Peaceful', definition: 'Quiet harmony inside and around you.' },
      { id: 'grateful', label: 'Grateful', definition: 'Warm appreciation for small gifts.' },
      { id: 'content', label: 'Content', definition: 'Nothing missing in this moment.' },
      { id: 'relaxed', label: 'Relaxed', definition: 'Jaw unclenched, shoulders resting low.' },
      { id: 'safe', label: 'Safe', definition: 'Supported and free to exhale.' },
      { id: 'relieved', label: 'Relieved', definition: 'A weight just lifted off your chest.' },
      { id: 'grounded', label: 'Grounded', definition: 'Present and rooted in your body.' },
      { id: 'cozy', label: 'Cozy', definition: 'Soft, warm comfort all around.' },
      { id: 'balanced', label: 'Balanced', definition: 'Steady center between effort and rest.' },
      { id: 'loved', label: 'Loved', definition: 'Feeling held and valued.' },
      { id: 'sleepy', label: 'Sleepy', definition: 'Softly drifting toward restorative rest.' },
    ],
  },
};

export const QUADRANT_ORDER: MoodQuadrant[] = ['charged', 'bright', 'heavy', 'serene'];

export interface ContextFactorGroup {
  group: string;
  items: { id: string; label: string; icon: string }[];
}

export const CONTEXT_FACTOR_GROUPS: ContextFactorGroup[] = [
  {
    group: 'Body & Rhythm',
    items: [
      { id: 'sleep_good', label: 'Good Sleep', icon: 'moon-outline' },
      { id: 'sleep_low', label: 'Low Sleep', icon: 'cloudy-night-outline' },
      { id: 'hydrated', label: 'Hydrated', icon: 'water-outline' },
      { id: 'movement', label: 'Moved Body', icon: 'walk-outline' },
      { id: 'caffeine', label: 'Caffeine', icon: 'cafe-outline' },
      { id: 'screens', label: 'Heavy Screens', icon: 'phone-portrait-outline' },
    ],
  },
  {
    group: 'Life & Mind',
    items: [
      { id: 'work_study', label: 'Work / Study', icon: 'book-outline' },
      { id: 'friends', label: 'Friends', icon: 'people-outline' },
      { id: 'family', label: 'Family', icon: 'home-outline' },
      { id: 'outdoors', label: 'Outdoors', icon: 'sunny-outline' },
      { id: 'money', label: 'Finances', icon: 'wallet-outline' },
      { id: 'solo_time', label: 'Solo Time', icon: 'sparkles-outline' },
    ],
  },
];

export const ALL_FACTOR_LABELS: Record<string, string> = CONTEXT_FACTOR_GROUPS.flatMap(
  (g) => g.items
).reduce<Record<string, string>>((acc, item) => {
  acc[item.id] = item.label;
  return acc;
}, {});

export interface GroundingStep {
  count: number;
  sense: string;
  prompt: string;
  tip: string;
  icon: string;
}

export const GROUNDING_STEPS: GroundingStep[] = [
  {
    count: 5,
    sense: 'SEE',
    prompt: 'Notice 5 quiet things around you',
    tip: 'Soft colors, shadows, a mug, a plant, light on the wall.',
    icon: 'eye-outline',
  },
  {
    count: 4,
    sense: 'FEEL',
    prompt: 'Feel 4 gentle textures touching you',
    tip: 'Feet on the floor, fabric on your skin, cool air on your hands.',
    icon: 'hand-left-outline',
  },
  {
    count: 3,
    sense: 'HEAR',
    prompt: 'Listen for 3 distant or close sounds',
    tip: 'A fan humming, birds outside, or simply your own breathing.',
    icon: 'ear-outline',
  },
  {
    count: 2,
    sense: 'SMELL',
    prompt: 'Notice 2 subtle scents nearby',
    tip: 'Fresh air, soap, tea, or take one slow breath through your nose.',
    icon: 'flower-outline',
  },
  {
    count: 1,
    sense: 'ANCHOR',
    prompt: 'Name 1 kind thing for yourself today',
    tip: '"I am here right now, and I can take this one breath at a time."',
    icon: 'heart-outline',
  },
];

export interface CognitiveDistortion {
  id: string;
  label: string;
  hint: string;
  reframePrompt: string;
}

export const COGNITIVE_DISTORTIONS: CognitiveDistortion[] = [
  {
    id: 'all_or_nothing',
    label: 'All-or-Nothing',
    hint: 'Seeing things as total win or total failure.',
    reframePrompt: 'What does a "good enough" middle ground look like right now?',
  },
  {
    id: 'catastrophizing',
    label: 'Catastrophizing',
    hint: 'Assuming the worst possible outcome will happen.',
    reframePrompt: 'What is the most realistic, ordinary outcome instead?',
  },
  {
    id: 'mind_reading',
    label: 'Mind Reading',
    hint: 'Assuming others are judging you without proof.',
    reframePrompt: 'What facts do I actually have—not guesses?',
  },
  {
    id: 'shoulds',
    label: 'Should Statements',
    hint: 'Harsh rules about who you must always be.',
    reframePrompt: 'If a close friend felt this way, what gentle words would I offer them?',
  },
  {
    id: 'emotional_reasoning',
    label: 'Feeling = Fact',
    hint: 'Treating a temporary heavy mood as permanent truth.',
    reframePrompt: 'This feeling is weather passing through. What is still steady in my life?',
  },
  {
    id: 'rough_day',
    label: 'Just a Tough Moment',
    hint: 'No trap—just genuine tiredness or disappointment.',
    reframePrompt: 'What small kindness can I give myself in the next 15 minutes?',
  },
];

export interface MindCourse {
  id: string;
  title: string;
  subtitle: string;
  totalDays: number;
  durationMin: number;
  color: string;
  icon: string;
  steps: { day: number; title: string; cue: string }[];
}

export const MIND_COURSES: MindCourse[] = [
  {
    id: 'foundations_calm',
    title: '7 Days of Calm',
    subtitle: 'Gentle beginner mindfulness track',
    totalDays: 7,
    durationMin: 3,
    color: '#6AB592',
    icon: 'leaf-outline',
    steps: [
      { day: 1, title: 'Just Arrive', cue: 'Notice your body resting against the chair. No need to fix anything.' },
      { day: 2, title: 'Anchor the Breath', cue: 'Feel the coolness of each inhale and the softening of each exhale.' },
      { day: 3, title: 'Soften the Shoulders', cue: 'On every exhale, let your jaw, brow, and shoulders drop 10%.' },
      { day: 4, title: 'Notice Without Judging', cue: 'When a thought wanders in, smile gently and label it "thinking."' },
      { day: 5, title: 'Sound Horizon', cue: 'Open your ears wide and let sounds drift by like clouds.' },
      { day: 6, title: 'Kind Attention', cue: 'Place one hand on your chest and breathe warmth toward yourself.' },
      { day: 7, title: 'Quiet Gratitude', cue: 'Recall one ordinary moment from this week that felt steady.' },
    ],
  },
  {
    id: 'focus_prime',
    title: 'Deep Focus Prime',
    subtitle: 'Clear mental clutter before work',
    totalDays: 3,
    durationMin: 3,
    color: '#818CF8',
    icon: 'aperture-outline',
    steps: [
      { day: 1, title: 'One Clear Target', cue: 'Name the single task that matters most in the next 45 minutes.' },
      { day: 2, title: 'Park Open Loops', cue: 'Let worries wait outside the room—you can pick them up after.' },
      { day: 3, title: 'Steady Gaze', cue: 'Hold gentle eyes on one still point for 30 seconds to lock focus.' },
    ],
  },
  {
    id: 'nsdr_rest',
    title: 'NSDR Body Scan',
    subtitle: 'Non-sleep deep rest recharge',
    totalDays: 4,
    durationMin: 5,
    color: '#38BDF8',
    icon: 'moon-outline',
    steps: [
      { day: 1, title: 'Feet & Legs', cue: 'Sense your toes, arches, calves, and knees growing pleasantly heavy.' },
      { day: 2, title: 'Hands & Arms', cue: 'Unclench fingers and let palms rest soft and open.' },
      { day: 3, title: 'Torso & Breath', cue: 'Watch the gentle rise and fall of your belly without forcing it.' },
      { day: 4, title: 'Face & Forehead', cue: 'Smooth the space between your eyebrows and rest in quiet stillness.' },
    ],
  },
];

export interface BrainWorkoutItem {
  slug: string;
  title: string;
  skill: string;
  duration: string;
  icon: string;
  color: string;
}

export function getDailyBrainWorkout(quadrant?: MoodQuadrant | null): BrainWorkoutItem[] {
  if (quadrant === 'charged' || quadrant === 'heavy') {
    return [
      { slug: 'memory-match', title: 'Memory Match', skill: 'Gentle Recall', duration: '2m', icon: 'grid-outline', color: '#6AB592' },
      { slug: 'pattern-builder', title: 'Pattern Builder', skill: 'Calm Visuals', duration: '2m', icon: 'shapes-outline', color: '#A78BFA' },
      { slug: 'mini-sudoku', title: 'Mini Sudoku', skill: 'Quiet Logic', duration: '3m', icon: 'apps-outline', color: '#38BDF8' },
    ];
  }
  return [
    { slug: 'dual-n-back', title: 'Dual N-Back', skill: 'Working Memory', duration: '3m', icon: 'sync-outline', color: '#6366F1' },
    { slug: 'schulte-grid', title: 'Schulte Grid', skill: 'Focus Speed', duration: '2m', icon: 'eye-outline', color: '#F2B84B' },
    { slug: 'memory-grid', title: 'Memory Grid', skill: 'Spatial Recall', duration: '2m', icon: 'grid-outline', color: '#10B981' },
  ];
}

export function buildOfflineGentleReframe(
  situation: string,
  distortionIds: string[]
): string {
  const firstDistortion = COGNITIVE_DISTORTIONS.find((d) => d.id === distortionIds[0]);
  const clean = situation.trim();
  const short = clean.length > 70 ? `${clean.slice(0, 67)}...` : clean;
  if (firstDistortion) {
    return `It makes complete sense that "${short}" feels heavy right now. Notice if "${firstDistortion.label}" is turning up the volume. Try holding this instead: ${firstDistortion.reframePrompt} You only need to take one small, kind step today.`;
  }
  return `Thank you for naming "${short}". Feelings are signals, not permanent verdicts. Take one slow exhale and ask: what is one tiny thing within my care right now?`;
}

export function getTimeOfDayGreeting(): {
  slot: 'morning' | 'midday' | 'evening';
  badge: string;
  greeting: string;
  defaultPose: MascotPose;
} {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return {
      slot: 'morning',
      badge: 'MORNING SANCTUARY',
      greeting: 'Good morning. How is your mind waking up today?',
      defaultPose: 'smiling',
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      slot: 'midday',
      badge: 'MIDDAY RESET',
      greeting: 'Pause for a soft exhale. How are you holding up?',
      defaultPose: 'amaidhi',
    };
  }
  return {
    slot: 'evening',
    badge: 'EVENING WIND-DOWN',
    greeting: 'You made it through today. Let’s unwind gently.',
    defaultPose: 'dreaming',
  };
}
