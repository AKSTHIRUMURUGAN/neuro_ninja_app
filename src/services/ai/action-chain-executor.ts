import { Linking, NativeModules, Platform } from 'react-native';
import {
  callContact,
  openWhatsAppChat,
  searchContacts,
  sendSmsToContact,
} from '../launcher/contact-search-service';
import type { ChainedStepPlan } from './ai-decision-router';

const NativeAssistant = NativeModules.NinjaAssistantActionsModule as
  | {
      playMediaSearch?: (query: string, provider: string) => Promise<boolean>;
      setVolumePercent?: (pct: number) => Promise<boolean>;
      setFlashlight?: (on: boolean) => Promise<boolean>;
      setTimer?: (seconds: number, label: string) => Promise<boolean>;
      openCamera?: (front: boolean, captureMode: string) => Promise<boolean>;
      typeTextIntoFocused?: (text: string) => Promise<boolean>;
      clickNodeByText?: (label: string) => Promise<boolean>;
    }
  | undefined;

export interface ActionChainExecutionResult {
  executed: string[];
  failed: string[];
  awaitingConfirmation?: ChainedStepPlan[];
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isSensitiveStep(step: ChainedStepPlan): boolean {
  return (
    step.action === 'SEND_WHATSAPP' ||
    step.action === 'SEND_SMS' ||
    step.action === 'CALL_CONTACT' ||
    Boolean(step.requiresConfirmation)
  );
}

/**
 * Safely executes up to 3 chained OS/in-app steps decided by OpenRouter Decision models.
 * Stops before any sensitive external step (Send/Call) unless userConfirmed=true.
 */
export async function executeActionChain(
  steps: ChainedStepPlan[],
  options?: { userConfirmed?: boolean; onNavigate?: (route: string) => void }
): Promise<ActionChainExecutionResult> {
  const safeSteps = steps.slice(0, 3);
  const executed: string[] = [];
  const failed: string[] = [];

  for (let i = 0; i < safeSteps.length; i++) {
    const step = safeSteps[i];

    if (!options?.userConfirmed && isSensitiveStep(step)) {
      return {
        executed,
        failed,
        awaitingConfirmation: safeSteps.slice(i),
      };
    }

    try {
      let ok = false;
      switch (step.action) {
        case 'OPEN_APP': {
          const target = (step.target ?? '').toLowerCase();
          if (target.includes('whatsapp')) {
            ok = await Linking.openURL('whatsapp://').then(() => true).catch(() => false);
          } else if (target.includes('youtube')) {
            ok = await Linking.openURL('https://m.youtube.com').then(() => true).catch(() => false);
          } else if (target.includes('camera') && Platform.OS === 'android' && NativeAssistant?.openCamera) {
            ok = await NativeAssistant.openCamera(false, 'open').catch(() => false);
          }
          break;
        }
        case 'PLAY_MEDIA': {
          const query = step.query || step.text || '';
          if (Platform.OS === 'android' && NativeAssistant?.playMediaSearch && query) {
            ok = await NativeAssistant.playMediaSearch(query, 'youtube').catch(() => false);
          }
          break;
        }
        case 'SEARCH_CONTACT':
        case 'TYPE_TEXT': {
          const text = step.query || step.text || '';
          if (Platform.OS === 'android' && NativeAssistant?.typeTextIntoFocused && text) {
            await wait(650);
            ok = await NativeAssistant.typeTextIntoFocused(text).catch(() => false);
          }
          break;
        }
        case 'CLICK_NODE': {
          const label = step.target || step.text || '';
          if (Platform.OS === 'android' && NativeAssistant?.clickNodeByText && label) {
            await wait(450);
            ok = await NativeAssistant.clickNodeByText(label).catch(() => false);
          }
          break;
        }
        case 'SEND_WHATSAPP': {
          const name = step.target || step.query || '';
          const msg = step.text || '';
          const hits = name ? await searchContacts(name).catch(() => []) : [];
          if (hits.length > 0 && hits[0].phone) {
            ok = await openWhatsAppChat(hits[0].phone, msg).then(() => true).catch(() => false);
          }
          break;
        }
        case 'SEND_SMS': {
          const name = step.target || step.query || '';
          const msg = step.text || '';
          const hits = name ? await searchContacts(name).catch(() => []) : [];
          if (hits.length > 0 && hits[0].phone) {
            if (msg) {
              const url = `sms:${hits[0].phone}?body=${encodeURIComponent(msg)}`;
              ok = await Linking.openURL(url).then(() => true).catch(() => false);
            } else {
              ok = await sendSmsToContact(hits[0].phone).then(() => true).catch(() => false);
            }
          }
          break;
        }
        case 'CALL_CONTACT': {
          const name = step.target || step.query || '';
          const hits = name ? await searchContacts(name).catch(() => []) : [];
          if (hits.length > 0 && hits[0].phone) {
            ok = await callContact(hits[0].phone).then(() => true).catch(() => false);
          }
          break;
        }
        case 'TOGGLE_FLASHLIGHT': {
          if (Platform.OS === 'android' && NativeAssistant?.setFlashlight) {
            ok = await NativeAssistant.setFlashlight(Boolean(step.value)).catch(() => false);
          }
          break;
        }
        case 'SET_VOLUME': {
          if (Platform.OS === 'android' && NativeAssistant?.setVolumePercent && typeof step.value === 'number') {
            ok = await NativeAssistant.setVolumePercent(step.value).catch(() => false);
          }
          break;
        }
        case 'SET_TIMER': {
          if (Platform.OS === 'android' && NativeAssistant?.setTimer && typeof step.value === 'number') {
            ok = await NativeAssistant.setTimer(step.value, step.text || 'NeuroNinja Timer').catch(() => false);
          }
          break;
        }
        case 'OPEN_CAMERA': {
          if (Platform.OS === 'android' && NativeAssistant?.openCamera) {
            ok = await NativeAssistant.openCamera(Boolean(step.value), 'open').catch(() => false);
          }
          break;
        }
        case 'NAVIGATE_APP': {
          if (step.route && options?.onNavigate) {
            options.onNavigate(step.route);
            ok = true;
          }
          break;
        }
      }

      if (ok) {
        executed.push(step.action);
      } else {
        failed.push(step.action);
      }
    } catch {
      failed.push(step.action);
    }
  }

  return { executed, failed };
}
