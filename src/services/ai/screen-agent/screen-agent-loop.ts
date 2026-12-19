import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  checkScreenActionSafety,
  isBlockedPackage,
} from './screen-agent-safety';
import type {
  ScreenAgentAction,
  ScreenAgentState,
  ScreenSnapshot,
} from './screen-agent-types';

const STORAGE_ENABLED_KEY = '@nn_screen_agent_enabled_v1';
const MAX_STEPS = 12;

const NativeBridge = NativeModules.NinjaScreenAgentBridge as
  | {
      dumpScreenTree?: () => Promise<string>;
      openApp?: (pkg: string) => Promise<boolean>;
      clickNodeById?: (id: number) => Promise<boolean>;
      typeNodeById?: (id: number, text: string) => Promise<boolean>;
      tapAt?: (x: number, y: number) => Promise<boolean>;
      scrollDirection?: (dir: string) => Promise<boolean>;
      globalBack?: () => Promise<boolean>;
      globalHome?: () => Promise<boolean>;
    }
  | undefined;

export async function isScreenAgentEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(STORAGE_ENABLED_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function setScreenAgentEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(STORAGE_ENABLED_KEY, enabled ? '1' : '0').catch(() => {});
}

export type NextStepPlanner = (
  goal: string,
  snapshot: ScreenSnapshot,
  step: number,
  history: string[]
) => Promise<ScreenAgentAction>;

export interface RunScreenAgentOptions {
  goal: string;
  planner: NextStepPlanner;
  onStateChange: (state: ScreenAgentState) => void;
  awaitUserApproval: (action: ScreenAgentAction, reason: string) => Promise<boolean>;
  signal: AbortSignal;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function observeScreen(): Promise<ScreenSnapshot> {
  if (Platform.OS !== 'android' || !NativeBridge?.dumpScreenTree) {
    return { packageName: '', timestampMs: Date.now(), nodes: [] };
  }
  try {
    const raw = await NativeBridge.dumpScreenTree();
    return JSON.parse(raw) as ScreenSnapshot;
  } catch {
    return { packageName: '', timestampMs: Date.now(), nodes: [] };
  }
}

async function executeNativeAction(action: ScreenAgentAction): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeBridge) return false;
  switch (action.action) {
    case 'OPEN_APP':
      return action.packageName && !isBlockedPackage(action.packageName) && NativeBridge.openApp
        ? NativeBridge.openApp(action.packageName)
        : false;
    case 'CLICK_NODE':
      return action.nodeId !== undefined && NativeBridge.clickNodeById
        ? NativeBridge.clickNodeById(action.nodeId)
        : false;
    case 'TYPE_TEXT':
      return action.nodeId !== undefined && action.text !== undefined && NativeBridge.typeNodeById
        ? NativeBridge.typeNodeById(action.nodeId, action.text)
        : false;
    case 'TAP_XY':
      return action.x !== undefined && action.y !== undefined && NativeBridge.tapAt
        ? NativeBridge.tapAt(action.x, action.y)
        : false;
    case 'SCROLL':
      return NativeBridge.scrollDirection
        ? NativeBridge.scrollDirection(action.direction || 'down')
        : false;
    case 'BACK':
      return NativeBridge.globalBack ? NativeBridge.globalBack() : false;
    case 'HOME':
      return NativeBridge.globalHome ? NativeBridge.globalHome() : false;
    case 'WAIT':
      await delay(Math.min(25_000, Math.max(300, action.waitMs ?? 1500)));
      return true;
    default:
      return true;
  }
}

export async function runScreenAgent(opts: RunScreenAgentOptions): Promise<ScreenAgentState> {
  const enabled = await isScreenAgentEnabled();
  if (!enabled) {
    const state: ScreenAgentState = {
      status: 'blocked_safety',
      goal: opts.goal,
      step: 0,
      maxSteps: MAX_STEPS,
      currentThought: 'Enable Autonomous Screen Agent in Settings > Neuro AI first.',
    };
    opts.onStateChange(state);
    return state;
  }

  const history: string[] = [];

  for (let step = 1; step <= MAX_STEPS; step++) {
    if (opts.signal.aborted) {
      const aborted: ScreenAgentState = {
        status: 'aborted',
        goal: opts.goal,
        step,
        maxSteps: MAX_STEPS,
        currentThought: 'Stopped by user.',
      };
      opts.onStateChange(aborted);
      return aborted;
    }

    const snapshot = await observeScreen();
    const action = await opts.planner(opts.goal, snapshot, step, history);

    if (action.action === 'DONE') {
      const done: ScreenAgentState = {
        status: 'done',
        goal: opts.goal,
        step,
        maxSteps: MAX_STEPS,
        currentThought: action.thought || 'Completed!',
      };
      opts.onStateChange(done);
      return done;
    }

    const safety = checkScreenActionSafety(snapshot, action);
    if (!safety.allowed) {
      const blocked: ScreenAgentState = {
        status: safety.isCaptcha ? 'paused_captcha' : 'blocked_safety',
        goal: opts.goal,
        step,
        maxSteps: MAX_STEPS,
        currentThought: safety.reason || 'Action blocked by safety guardrails.',
        errorMessage: safety.reason,
      };
      opts.onStateChange(blocked);
      return blocked;
    }

    if (safety.requiresUserConfirm) {
      opts.onStateChange({
        status: 'paused_confirm',
        goal: opts.goal,
        step,
        maxSteps: MAX_STEPS,
        currentThought: safety.reason || 'Please confirm this action.',
        pendingAction: action,
      });
      const approved = await opts.awaitUserApproval(action, safety.reason || 'Confirm action');
      if (!approved || opts.signal.aborted) {
        const stopped: ScreenAgentState = {
          status: 'aborted',
          goal: opts.goal,
          step,
          maxSteps: MAX_STEPS,
          currentThought: 'Cancelled before irreversible step.',
        };
        opts.onStateChange(stopped);
        return stopped;
      }
    }

    opts.onStateChange({
      status: 'running',
      goal: opts.goal,
      step,
      maxSteps: MAX_STEPS,
      currentThought: action.thought || `Running ${action.action}...`,
    });

    const ok = await executeNativeAction(action);
    history.push(`${step}:${action.action}:${ok ? 'ok' : 'fail'}:${action.thought}`);
    await delay(800);
  }

  const maxReached: ScreenAgentState = {
    status: 'aborted',
    goal: opts.goal,
    step: MAX_STEPS,
    maxSteps: MAX_STEPS,
    currentThought: 'Reached maximum 12 steps safely.',
  };
  opts.onStateChange(maxReached);
  return maxReached;
}
