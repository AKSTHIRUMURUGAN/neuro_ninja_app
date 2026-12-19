import type { AppPersonalityLanguage } from '../i18n/personality-strings';
import {
  canFireRoastNow,
  getEffectivePersonalityMode,
  recordRoastFired,
  type KagePersonalityMode,
} from './roast-mode-service';

export type RoastTriggerKind =
  | 'task_snoozed'
  | 'habit_streak_break'
  | 'quick_bounce'
  | 'focus_unlock'
  | 'dare_fail'
  | 'late_morning_plan';

export interface RoastPayload {
  id: string;
  kind: RoastTriggerKind;
  mode: KagePersonalityMode;
  roastLine: string;
  helpLine: string;
  primaryLabel: string;
  laterLabel: string;
  statLabel: string;
}

export function buildRoastPayload(
  kind: RoastTriggerKind,
  statValue: number,
  lang: AppPersonalityLanguage,
  mode: KagePersonalityMode,
  itemName = 'This task'
): RoastPayload | null {
  if (!Number.isFinite(statValue) || statValue <= 0) return null;

  const isTanglish = lang === 'tanglish';
  const isTamil = lang === 'ta';
  const id = `roast_${kind}_${Date.now()}`;

  switch (kind) {
    case 'task_snoozed':
      return {
        id,
        kind,
        mode,
        statLabel: `${statValue}x snoozed`,
        roastLine: isTanglish
          ? `Dei, ${itemName} ah ${statValue} vaati thallita bro, naalaiku nu oru naal varadhu.`
          : isTamil
            ? `${itemName}-ஐ ${statValue} தடவை தள்ளிப் போட்டுட்டீங்க, நாளைக்குனு ஒரு நாள் வராது.`
            : `You snoozed "${itemName}" ${statValue} times. Tomorrow never arrives on its own.`,
        helpLine: isTanglish
          ? 'Ippo 10 min mattum pannu, timer start pannava?'
          : isTamil
            ? 'இப்போ 10 நிமிஷம் மட்டும் பண்ணுங்க, timer start பண்ணவா?'
            : 'Give it just 10 minutes right now. Start a timer?',
        primaryLabel: 'Start now',
        laterLabel: 'Later',
      };
    case 'habit_streak_break':
      return {
        id,
        kind,
        mode,
        statLabel: `${statValue}d streak`,
        roastLine: isTanglish
          ? `Streak ${statValue} naal la break, oru reel ku price ah?`
          : isTamil
            ? `${statValue} நாள் streak உடைஞ்சிருச்சு, ஒரு reel-க்கு இவ்வளவு விலையா?`
            : `A ${statValue}-day streak broke — was one scroll worth it?`,
        helpLine: isTanglish
          ? 'Paravala, oru tiny 2-min win la return pannalam.'
          : isTamil
            ? 'பரவாயில்லை, சின்ன 2 நிமிஷ வெற்றியோட திரும்ப ஆரம்பிக்கலாம்.'
            : 'Do one tiny 2-minute version to bounce right back.',
        primaryLabel: 'Start now',
        laterLabel: 'Later',
      };
    case 'quick_bounce':
      return {
        id,
        kind,
        mode,
        statLabel: `${statValue}s visit`,
        roastLine: isTanglish
          ? `Vandha, paatha, odina. Enna bro, retention ${statValue} sec ah?`
          : isTamil
            ? `வந்தீங்க, பார்த்தீங்க, ஓடினீங்க. Retention ${statValue} sec தானா?`
            : `Opened and bounced in ${statValue} seconds. Speedrunning focus?`,
        helpLine: isTanglish
          ? 'Oru single task pick panni 5 min start pannalam.'
          : isTamil
            ? 'ஒரு சின்ன task எடுத்து 5 நிமிஷம் தொடங்கலாமா?'
            : 'Pick one task and try a calm 5-minute sprint.',
        primaryLabel: 'Start now',
        laterLabel: 'Later',
      };
    case 'focus_unlock':
      return {
        id,
        kind,
        mode,
        statLabel: `${statValue} unlocks`,
        roastLine: isTanglish
          ? `Focus nu sollitu phone ah ${statValue} vaati thotta, focus illa bro, phone ku dhaan focus.`
          : isTamil
            ? `Focus-னு சொல்லிட்டு phone-ஐ ${statValue} தடவை தொட்டீங்க.`
            : `Unlocked your phone ${statValue} times during focus. Phone is winning.`,
        helpLine: isTanglish
          ? 'Screen face-down vechu 10 min finish pannalam.'
          : isTamil
            ? 'Phone-ஐ கீழே வச்சு 10 நிமிஷம் முடிங்க.'
            : 'Place phone face-down and finish 10 focused minutes.',
        primaryLabel: 'Start now',
        laterLabel: 'Later',
      };
    case 'dare_fail':
      return {
        id,
        kind,
        mode,
        statLabel: `Rs ${statValue} lost`,
        roastLine: isTanglish
          ? `Dare Rs ${statValue} pochu bro, andha kasu la coffee kudichirukalam.`
          : isTamil
            ? `Dare Rs ${statValue} போச்சு, அந்த காசுல coffee குடிச்சிருக்கலாம்.`
            : `That dare cost Rs ${statValue} — could have been a great coffee.`,
        helpLine: isTanglish
          ? 'Next dare chinna stake la start panni win pannu.'
          : isTamil
            ? 'அடுத்த dare-ஐ சின்ன target-ல வெச்சு ஜெயிங்க.'
            : 'Set a smaller comeback dare you can actually win today.',
        primaryLabel: 'Start now',
        laterLabel: 'Later',
      };
    case 'late_morning_plan':
      return {
        id,
        kind,
        mode,
        statLabel: `${statValue} pending`,
        roastLine: isTanglish
          ? `Plan mattum potta podhadhu bro, ${statValue} task pending. Start pannu.`
          : isTamil
            ? `Plan மட்டும் போட்டா போதாது, ${statValue} task pending. ஆரம்பிங்க.`
            : `Nice plan, ${statValue} tasks still waiting. Time to start one.`,
        helpLine: isTanglish
          ? 'Top 1 task mattum ippo touch pannu.'
          : isTamil
            ? 'முதல் 1 task மட்டும் இப்போ ஆரம்பிங்க.'
            : 'Start just the #1 easiest task to break the seal.',
        primaryLabel: 'Start now',
        laterLabel: 'Later',
      };
  }
}

export async function maybeEvaluateRoastTrigger(
  kind: RoastTriggerKind,
  statValue: number,
  lang: AppPersonalityLanguage,
  itemName?: string
): Promise<RoastPayload | null> {
  const allowed = await canFireRoastNow();
  if (!allowed) return null;
  const mode = await getEffectivePersonalityMode();
  const payload = buildRoastPayload(kind, statValue, lang, mode, itemName);
  if (!payload) return null;
  await recordRoastFired();
  return payload;
}

export function getRoastPraiseLine(lang: AppPersonalityLanguage): string {
  if (lang === 'tanglish') return 'Paatha, mudichita la. Roast work aachu bro!';
  if (lang === 'ta') return 'பார்த்தீங்களா, முடிச்சிட்டீங்க! சூப்பர்!';
  return 'Look at that — you finished it! That push worked.';
}

export function getDeescalationReply(lang: AppPersonalityLanguage): string {
  if (lang === 'tanglish') return 'Sorry bro, soft mode ku ponen.';
  if (lang === 'ta') return 'மன்னிக்கவும், soft mode-க்கு மாத்திட்டேன்.';
  return 'Sorry — switching to Soft mode for 24 hours.';
}
