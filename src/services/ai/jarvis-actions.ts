import { Linking, NativeModules, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  callContact,
  openWhatsAppChat,
  searchContacts,
  sendSmsToContact,
} from '../launcher/contact-search-service';
import type { JarvisMatch } from './jarvis-intent-matcher';
import { buildDeterministicPlan } from './screen-agent/screen-agent-planner';
import { parseSemanticAgentCommand } from './screen-agent/semantic-command-parser';

type ScreenAgentStarter = (goal: string) => void;
let screenAgentStarter: ScreenAgentStarter | null = null;

export function registerScreenAgentStarter(fn: ScreenAgentStarter | null): void {
  screenAgentStarter = fn;
}

export function isScreenAutomationGoal(text: string): boolean {
  return parseSemanticAgentCommand(text) !== null || buildDeterministicPlan(text) !== null;
}

export function tryStartScreenAutomation(text: string): JarvisActionResult | null {
  if (!isScreenAutomationGoal(text) || !screenAgentStarter) return null;
  const sem = parseSemanticAgentCommand(text);
  screenAgentStarter(text);
  const spokenReply =
    sem?.kind === 'sleep'
      ? 'Going to sleep. Say Hi Ninja anytime!'
      : sem?.kind === 'play_media'
        ? `Opening ${sem.provider === 'spotify' ? 'Spotify' : 'YouTube'} and playing ${sem.query}.`
        : sem?.kind === 'whatsapp_send'
          ? `On it! Opening WhatsApp for ${sem.contact}. I'll ask before sending.`
          : sem?.kind === 'camera_action'
            ? `Running camera action: ${sem.mode.replace('_', ' ')}.`
            : sem?.kind === 'recorder_action'
              ? `Voice recorder: ${sem.mode}.`
              : sem?.kind === 'gmail_action'
                ? `Opening Gmail (${sem.action.replace('_', ' ')}). I'll ask before sending.`
                : sem?.kind === 'sms_send'
                  ? `Opening Messages for ${sem.contact}. I'll ask before sending.`
                  : sem?.kind === 'call_contact'
                    ? `Ready to call ${sem.target} — confirm on the screen pill.`
                    : sem?.kind === 'scroll'
                      ? `Scrolling ${sem.direction}.`
                      : sem?.kind === 'click_ordinal'
                        ? `Opening item #${sem.index}.`
                        : sem?.kind === 'back'
                          ? 'Going back.'
                          : sem?.kind === 'close_app'
                            ? 'Closing app.'
                            : "On it! Running that step by step. I'll ask before sending anything.";
  return {
    ok: true,
    displayTitle: 'Kage Screen Assistant',
    spokenReply,
  };
}

const NativeAssistant = NativeModules.NinjaAssistantActionsModule as
  | {
      playMediaSearch?: (query: string, provider: string) => Promise<boolean>;
      controlMedia?: (action: string) => Promise<boolean>;
      setVolumePercent?: (pct: number) => Promise<boolean>;
      adjustVolume?: (direction: string) => Promise<boolean>;
      setFlashlight?: (on: boolean) => Promise<boolean>;
      setTimer?: (seconds: number, label: string) => Promise<boolean>;
      getBatteryPercent?: () => Promise<number>;
      openSystemSetting?: (target: string) => Promise<boolean>;
      composeEmail?: (to: string, subject: string, body: string) => Promise<boolean>;
      openCamera?: (front: boolean, captureMode: string) => Promise<boolean>;
      takeScreenshot?: () => Promise<boolean>;
      setRingerMode?: (mode: string) => Promise<boolean>;
      setDnd?: (on: boolean) => Promise<boolean>;
      setBrightness?: (pct: number, mode: string) => Promise<boolean>;
      getStorageInfo?: () => Promise<{ freeGb: number; totalGb: number }>;
      openGallery?: () => Promise<boolean>;
      addCalendarEvent?: (title: string) => Promise<boolean>;
      typeTextIntoFocused?: (text: string) => Promise<boolean>;
      clickNodeByText?: (label: string) => Promise<boolean>;
      performGlobalActionByName?: (action: string) => Promise<boolean>;
    }
  | undefined;

export interface JarvisActionResult {
  ok: boolean;
  displayTitle: string;
  spokenReply: string;
  pendingDraft?: {
    kind: 'COMPOSE_EMAIL' | 'SEND_WHATSAPP' | 'CALL_CONTACT' | 'SEND_SMS';
    title: string;
    subtitle: string;
    body?: string;
    phone?: string;
    to?: string;
    subject?: string;
  };
}

function safeEvalArithmetic(expr: string): number | null {
  const pct = expr.match(/^(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)$/i);
  if (pct) {
    return (parseFloat(pct[1]) / 100) * parseFloat(pct[2]);
  }
  const clean = expr.replace(/\s+/g, '');
  if (!/^[0-9+\-*/().]+$/.test(clean)) return null;

  // Tokenize & simple recursive-descent parser (zero eval)
  let pos = 0;
  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < clean.length && (clean[pos] === '+' || clean[pos] === '-')) {
      const op = clean[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };
  const parseTerm = (): number => {
    let val = parseFactor();
    while (pos < clean.length && (clean[pos] === '*' || clean[pos] === '/')) {
      const op = clean[pos++];
      const rhs = parseFactor();
      if (op === '/' && rhs === 0) return NaN;
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  };
  const parseFactor = (): number => {
    if (clean[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (clean[pos] === ')') pos++;
      return val;
    }
    const start = pos;
    if (clean[pos] === '-') pos++;
    while (pos < clean.length && /[0-9.]/.test(clean[pos])) pos++;
    return parseFloat(clean.slice(start, pos));
  };

  const result = parseExpr();
  return Number.isFinite(result) ? Math.round(result * 1000) / 1000 : null;
}

export async function executeJarvisMatch(match: JarvisMatch): Promise<JarvisActionResult> {
  switch (match.kind) {
    case 'PLAY_MUSIC': {
      const q = match.query || 'music';
      const provider = match.provider || 'youtube';
      if (Platform.OS === 'android' && NativeAssistant?.playMediaSearch) {
        try {
          const ok = await NativeAssistant.playMediaSearch(q, provider);
          if (ok) {
            return {
              ok: true,
              displayTitle: `Playing ${q}`,
              spokenReply: `Playing ${q} on ${provider === 'spotify' ? 'Spotify' : provider === 'youtube_music' ? 'YouTube Music' : 'YouTube'}.`,
            };
          }
        } catch {}
      }
      const enc = encodeURIComponent(q);
      const url =
        provider === 'spotify'
          ? `https://open.spotify.com/search/${enc}`
          : provider === 'youtube_music'
            ? `https://music.youtube.com/search?q=${enc}`
            : `https://www.youtube.com/results?search_query=${enc}`;
      await Linking.openURL(url).catch(() => {});
      return {
        ok: true,
        displayTitle: `Open ${provider}`,
        spokenReply: `Opening ${provider === 'spotify' ? 'Spotify' : 'YouTube'} for "${q}".`,
      };
    }

    case 'CONTROL_MEDIA': {
      const action = match.mediaAction || 'play_pause';
      if (Platform.OS === 'android' && NativeAssistant?.controlMedia) {
        const ok = await NativeAssistant.controlMedia(action).catch(() => false);
        return {
          ok,
          displayTitle: 'Media Control',
          spokenReply: ok ? `Media ${action.replace('_', ' ')} done.` : 'No active media player found.',
        };
      }
      return {
        ok: false,
        displayTitle: 'Media Control',
        spokenReply: 'Media playback control is supported on Android.',
      };
    }

    case 'SET_VOLUME': {
      if (Platform.OS === 'android' && NativeAssistant) {
        if (match.volumePct !== undefined && NativeAssistant.setVolumePercent) {
          await NativeAssistant.setVolumePercent(match.volumePct).catch(() => {});
          return { ok: true, displayTitle: 'Volume', spokenReply: `Volume set to ${match.volumePct}%.` };
        }
        if (match.volumeDirection && NativeAssistant.adjustVolume) {
          await NativeAssistant.adjustVolume(match.volumeDirection).catch(() => {});
          return { ok: true, displayTitle: 'Volume', spokenReply: `Volume ${match.volumeDirection} done.` };
        }
      }
      return { ok: false, displayTitle: 'Volume', spokenReply: 'Could not adjust volume right now. Please try again.' };
    }

    case 'COMPOSE_EMAIL':
      return {
        ok: true,
        displayTitle: 'Gmail Draft Ready',
        spokenReply: `I drafted an email to ${match.to}. Tap Open in Gmail to review and send.`,
        pendingDraft: {
          kind: 'COMPOSE_EMAIL',
          title: `Email: ${match.subject}`,
          subtitle: `To: ${match.to}`,
          to: match.to,
          subject: match.subject,
          body: match.body,
        },
      };

    case 'SEND_WHATSAPP': {
      const name = match.contactName || '';
      const contacts = await searchContacts(name).catch(() => []);
      const hit = contacts[0];
      return {
        ok: true,
        displayTitle: 'WhatsApp Draft Ready',
        spokenReply: hit
          ? `Ready to message ${hit.name} on WhatsApp. Confirm to open & fill.`
          : `Ready to open WhatsApp for ${name}. Confirm to continue.`,
        pendingDraft: {
          kind: 'SEND_WHATSAPP',
          title: `WhatsApp: ${hit?.name || name}`,
          subtitle: hit?.phone || 'Contact search',
          phone: hit?.phone,
          body: match.messageText,
        },
      };
    }

    case 'CALL_CONTACT': {
      const name = match.contactName || '';
      const contacts = await searchContacts(name).catch(() => []);
      const hit = contacts[0];
      return {
        ok: true,
        displayTitle: 'Confirm Call',
        spokenReply: hit ? `Ready to call ${hit.name}. Tap Confirm to dial.` : `Could not find "${name}" in contacts.`,
        pendingDraft: hit
          ? {
              kind: 'CALL_CONTACT',
              title: `Call ${hit.name}`,
              subtitle: hit.phone,
              phone: hit.phone,
            }
          : undefined,
      };
    }

    case 'SEND_SMS': {
      const name = match.contactName || '';
      const contacts = await searchContacts(name).catch(() => []);
      const hit = contacts[0];
      return {
        ok: true,
        displayTitle: 'SMS Draft Ready',
        spokenReply: hit ? `Ready to SMS ${hit.name}. Confirm to open Messages.` : `Could not find "${name}" in contacts.`,
        pendingDraft: hit
          ? {
              kind: 'SEND_SMS',
              title: `SMS: ${hit.name}`,
              subtitle: hit.phone,
              phone: hit.phone,
              body: match.messageText,
            }
          : undefined,
      };
    }

    case 'SET_TIMER': {
      const secs = match.timerSeconds || 300;
      const label = secs >= 60 ? `${Math.round(secs / 60)}m timer` : `${secs}s timer`;
      if (Platform.OS === 'android' && NativeAssistant?.setTimer) {
        const ok = await NativeAssistant.setTimer(secs, label).catch(() => false);
        return {
          ok,
          displayTitle: 'Timer Set',
          spokenReply: ok ? `Started a ${label}.` : 'Could not start system timer.',
        };
      }
      return { ok: false, displayTitle: 'Timer', spokenReply: 'Could not find a Clock app to set that timer.' };
    }

    case 'TOGGLE_FLASHLIGHT': {
      const on = Boolean(match.flashlightOn);
      if (Platform.OS === 'android' && NativeAssistant?.setFlashlight) {
        const ok = await NativeAssistant.setFlashlight(on).catch(() => false);
        return {
          ok,
          displayTitle: 'Flashlight',
          spokenReply: ok ? `Flashlight turned ${on ? 'ON' : 'OFF'}.` : 'Could not toggle flashlight.',
        };
      }
      return { ok: false, displayTitle: 'Flashlight', spokenReply: 'Flashlight is unavailable or in use by another app.' };
    }

    case 'OPEN_SYSTEM_SETTING': {
      const target = match.settingTarget || 'wifi';
      if (Platform.OS === 'android' && NativeAssistant?.openSystemSetting) {
        await NativeAssistant.openSystemSetting(target).catch(() => {});
        return { ok: true, displayTitle: 'System Settings', spokenReply: `Opening ${target} settings.` };
      }
      await Linking.openSettings().catch(() => {});
      return { ok: true, displayTitle: 'Settings', spokenReply: 'Opening device settings.' };
    }

    case 'NAVIGATE_MAPS': {
      const dest = encodeURIComponent(match.destination || '');
      await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${dest}`).catch(() => {});
      return { ok: true, displayTitle: 'Maps Navigation', spokenReply: `Opening Maps to ${match.destination}.` };
    }

    case 'WEB_SEARCH': {
      const q = encodeURIComponent(match.query || '');
      await Linking.openURL(`https://www.google.com/search?q=${q}`).catch(() => {});
      return { ok: true, displayTitle: 'Web Search', spokenReply: `Searching Google for "${match.query}".` };
    }

    case 'GET_BATTERY_STATUS': {
      if (Platform.OS === 'android' && NativeAssistant?.getBatteryPercent) {
        const pct = await NativeAssistant.getBatteryPercent().catch(() => -1);
        if (pct >= 0) {
          return { ok: true, displayTitle: 'Battery', spokenReply: `Battery is at ${pct}%.` };
        }
      }
      return { ok: false, displayTitle: 'Battery', spokenReply: 'Could not read battery status right now.' };
    }

    case 'CALCULATE': {
      const ans = safeEvalArithmetic(match.mathExpr || '');
      if (ans === null || Number.isNaN(ans)) {
        return { ok: false, displayTitle: 'Calculator', spokenReply: 'Could not compute that expression.' };
      }
      return { ok: true, displayTitle: 'Calculator', spokenReply: `${match.mathExpr} = ${ans}.` };
    }

    case 'OPEN_CAMERA':
    case 'TAKE_PHOTO': {
      const isFront = Boolean(match.frontCamera);
      const mode = match.kind === 'TAKE_PHOTO' ? 'photo' : 'open';
      if (Platform.OS === 'android' && NativeAssistant?.openCamera) {
        const ok = await NativeAssistant.openCamera(isFront, mode).catch(() => false);
        if (ok) {
          return {
            ok: true,
            displayTitle: isFront ? 'Selfie Camera' : 'Camera',
            spokenReply: isFront ? 'Opening front camera for your selfie.' : 'Opening camera.',
          };
        }
      }
      return {
        ok: false,
        displayTitle: 'Camera',
        spokenReply: 'Could not open Camera. Please check that a Camera app is available.',
      };
    }

    case 'RECORD_VIDEO': {
      if (Platform.OS === 'android' && NativeAssistant?.openCamera) {
        const ok = await NativeAssistant.openCamera(false, 'video').catch(() => false);
        if (ok) return { ok: true, displayTitle: 'Video Camera', spokenReply: 'Opening video camera.' };
      }
      return { ok: false, displayTitle: 'Video Camera', spokenReply: 'Could not open the video camera.' };
    }

    case 'OPEN_QR_SCANNER': {
      if (Platform.OS === 'android' && NativeAssistant?.openCamera) {
        const ok = await NativeAssistant.openCamera(false, 'photo').catch(() => false);
        if (ok) return { ok: true, displayTitle: 'QR Scanner', spokenReply: 'Opening camera to scan QR.' };
      }
      return { ok: false, displayTitle: 'QR Scanner', spokenReply: 'Could not open the camera to scan QR.' };
    }

    case 'TAKE_SCREENSHOT': {
      if (Platform.OS === 'android' && NativeAssistant?.takeScreenshot) {
        const ok = await NativeAssistant.takeScreenshot().catch(() => false);
        return {
          ok,
          displayTitle: 'Screenshot',
          spokenReply: ok ? 'Screenshot captured.' : 'Enable NeuroNinja Accessibility to take screenshots.',
        };
      }
      return { ok: false, displayTitle: 'Screenshot', spokenReply: 'Screenshot needs the updated Android build.' };
    }

    case 'SET_RINGER_MODE': {
      const mode = match.ringerMode || 'normal';
      if (Platform.OS === 'android' && NativeAssistant?.setRingerMode) {
        const ok = await NativeAssistant.setRingerMode(mode).catch(() => false);
        return {
          ok,
          displayTitle: 'Ringer Mode',
          spokenReply: ok ? `Phone set to ${mode} mode.` : 'Grant Do Not Disturb access to change ringer mode.',
        };
      }
      return { ok: false, displayTitle: 'Ringer Mode', spokenReply: 'Ringer mode needs the updated Android build.' };
    }

    case 'TOGGLE_DND': {
      const on = Boolean(match.dndOn);
      if (Platform.OS === 'android' && NativeAssistant?.setDnd) {
        const ok = await NativeAssistant.setDnd(on).catch(() => false);
        return {
          ok,
          displayTitle: 'Do Not Disturb',
          spokenReply: ok ? `Do Not Disturb turned ${on ? 'ON' : 'OFF'}.` : 'Grant DND permission in Android settings.',
        };
      }
      return { ok: false, displayTitle: 'Do Not Disturb', spokenReply: 'DND control needs the updated Android build.' };
    }

    case 'SET_BRIGHTNESS': {
      const pct = match.brightnessPct ?? -1;
      const mode = match.brightnessMode || 'set';
      if (Platform.OS === 'android' && NativeAssistant?.setBrightness) {
        const ok = await NativeAssistant.setBrightness(pct, mode).catch(() => false);
        return {
          ok,
          displayTitle: 'Brightness',
          spokenReply: ok
            ? pct >= 0
              ? `Brightness set to ${pct}%.`
              : `Brightness set to ${mode}.`
            : 'Allow Modify System Settings to adjust brightness.',
        };
      }
      return { ok: false, displayTitle: 'Brightness', spokenReply: 'Brightness control needs the updated Android build.' };
    }

    case 'GLOBAL_SYSTEM_ACTION': {
      const act = match.globalAction || 'home';
      if (Platform.OS === 'android' && NativeAssistant?.performGlobalActionByName) {
        const ok = await NativeAssistant.performGlobalActionByName(act).catch(() => false);
        return {
          ok,
          displayTitle: 'System Action',
          spokenReply: ok ? `Done: ${act.replace('_', ' ')}.` : 'Enable NeuroNinja Accessibility for system actions.',
        };
      }
      return { ok: false, displayTitle: 'System Action', spokenReply: 'System actions need the updated Android build.' };
    }

    case 'GET_STORAGE_INFO': {
      if (Platform.OS === 'android' && NativeAssistant?.getStorageInfo) {
        const info = await NativeAssistant.getStorageInfo().catch(() => null);
        if (info) {
          return {
            ok: true,
            displayTitle: 'Phone Storage',
            spokenReply: `${info.freeGb.toFixed(1)} GB free out of ${info.totalGb.toFixed(1)} GB total.`,
          };
        }
      }
      return { ok: false, displayTitle: 'Phone Storage', spokenReply: 'Storage info needs the updated Android build.' };
    }

    case 'OPEN_GALLERY': {
      if (Platform.OS === 'android' && NativeAssistant?.openGallery) {
        const ok = await NativeAssistant.openGallery().catch(() => false);
        if (ok) return { ok: true, displayTitle: 'Gallery', spokenReply: 'Opening your photos.' };
      }
      await Linking.openURL('content://media/internal/images/media').catch(() => {});
      return { ok: true, displayTitle: 'Gallery', spokenReply: 'Opening Gallery.' };
    }

    case 'READ_CLIPBOARD': {
      const clip = await Clipboard.getStringAsync().catch(() => '');
      return {
        ok: true,
        displayTitle: 'Clipboard',
        spokenReply: clip ? `Clipboard: "${clip.slice(0, 140)}"` : 'Your clipboard is empty.',
      };
    }

    case 'COPY_TEXT': {
      const txt = match.clipboardText || '';
      await Clipboard.setStringAsync(txt).catch(() => {});
      return { ok: true, displayTitle: 'Copied', spokenReply: `Copied "${txt}" to clipboard.` };
    }

    case 'GET_DATETIME_INFO': {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      const dateStr = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      return {
        ok: true,
        displayTitle: 'Time & Date',
        spokenReply: `It is ${timeStr} on ${dateStr}.`,
      };
    }

    case 'ADD_CALENDAR_EVENT': {
      const title = match.eventTitle || 'New Event';
      if (Platform.OS === 'android' && NativeAssistant?.addCalendarEvent) {
        const ok = await NativeAssistant.addCalendarEvent(title).catch(() => false);
        if (ok) return { ok: true, displayTitle: 'Calendar Event', spokenReply: `Opening calendar to add "${title}".` };
      }
      await Linking.openURL(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}`).catch(() => {});
      return { ok: true, displayTitle: 'Calendar Event', spokenReply: `Opening calendar to add "${title}".` };
    }
  }
}

export async function confirmJarvisDraft(draft: NonNullable<JarvisActionResult['pendingDraft']>): Promise<boolean> {
  if (draft.kind === 'COMPOSE_EMAIL') {
    if (Platform.OS === 'android' && NativeAssistant?.composeEmail) {
      const ok = await NativeAssistant.composeEmail(
        draft.to || '',
        draft.subject || '',
        draft.body || ''
      ).catch(() => false);
      if (ok) return true;
    }
    const mailto = `mailto:${encodeURIComponent(draft.to || '')}?subject=${encodeURIComponent(draft.subject || '')}&body=${encodeURIComponent(draft.body || '')}`;
    await Linking.openURL(mailto).catch(() => {});
    return true;
  }

  if (draft.kind === 'SEND_WHATSAPP') {
    if (draft.phone) {
      await openWhatsAppChat(draft.phone, draft.body);
      return true;
    }
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(draft.body || '')}`).catch(() => {});
    return true;
  }

  if (draft.kind === 'CALL_CONTACT' && draft.phone) {
    await callContact(draft.phone);
    return true;
  }

  if (draft.kind === 'SEND_SMS' && draft.phone) {
    const body = draft.body ? `?body=${encodeURIComponent(draft.body)}` : '';
    await Linking.openURL(`sms:${draft.phone}${body}`).catch(() => sendSmsToContact(draft.phone!));
    return true;
  }

  return false;
}

export const jarvisAccessibilityBridge = {
  typeTextIntoFocused: async (text: string) =>
    Platform.OS === 'android' && NativeAssistant?.typeTextIntoFocused
      ? NativeAssistant.typeTextIntoFocused(text)
      : false,
  clickNodeByText: async (label: string) =>
    Platform.OS === 'android' && NativeAssistant?.clickNodeByText
      ? NativeAssistant.clickNodeByText(label)
      : false,
  performGlobalAction: async (action: 'back' | 'home' | 'notifications') =>
    Platform.OS === 'android' && NativeAssistant?.performGlobalActionByName
      ? NativeAssistant.performGlobalActionByName(action)
      : false,
};
