import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  checkScreenActionSafety,
  isBlockedPackage,
} from './screen-agent-safety';
import { compressUiTree } from './ui-tree-compressor';
import { uiLocatorCache } from './ui-locator-cache';
import { verifyScreenAction } from './decision-verifier';
import { checkCommandSlots } from './task-slot-checker';
import type {
  ScreenAgentAction,
  ScreenAgentState,
  ScreenNode,
  ScreenSnapshot,
} from './screen-agent-types';

const STORAGE_ENABLED_KEY = '@nn_screen_agent_enabled_v1';
const MAX_STEPS = 12;

const NativeBridge = NativeModules.NinjaScreenAgentBridge as
  | {
      isServiceConnected?: () => Promise<boolean>;
      openAccessibilitySettings?: () => Promise<boolean>;
      dumpScreenTree?: () => Promise<string>;
      nativeDelay?: (ms: number) => Promise<boolean>;
      openApp?: (pkgOrName: string) => Promise<boolean>;
      clickNodeById?: (id: number) => Promise<boolean>;
      typeNodeById?: (id: number, text: string, submit?: boolean) => Promise<boolean>;
      tapAt?: (x: number, y: number) => Promise<boolean>;
      longPressAt?: (x: number, y: number, durationMs: number) => Promise<boolean>;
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

export async function isAccessibilityServiceActive(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeBridge?.isServiceConnected) return false;
  try {
    return await NativeBridge.isServiceConnected();
  } catch {
    return false;
  }
}

export async function openAccessibilitySettings(): Promise<boolean> {
  if (Platform.OS !== 'android' || !NativeBridge?.openAccessibilitySettings) return false;
  try {
    return await NativeBridge.openAccessibilitySettings();
  } catch {
    return false;
  }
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
  if (Platform.OS === 'android' && NativeBridge?.nativeDelay) {
    return NativeBridge.nativeDelay(ms).then(() => undefined).catch(() => {});
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function observeScreen(): Promise<ScreenSnapshot> {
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

export function findBestMatchingNode(nodes: ScreenNode[], query: string): ScreenNode | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const exact = nodes.find(
    (n) => !n.isPassword && (n.text.trim().toLowerCase() === q || n.desc.trim().toLowerCase() === q)
  );
  if (exact) return exact;
  return (
    nodes.find(
      (n) =>
        !n.isPassword &&
        (n.text.toLowerCase().includes(q) || n.desc.toLowerCase().includes(q))
    ) ?? null
  );
}

async function waitForCondition(
  action: ScreenAgentAction,
  signal: AbortSignal
): Promise<boolean> {
  const timeoutMs = Math.min(15_000, Math.max(500, action.timeoutMs ?? 6000));
  const deadline = Date.now() + timeoutMs;
  const matchPkg = action.matchPackage?.trim().toLowerCase();
  const matchTxt = action.matchText?.trim().toLowerCase();

  while (Date.now() < deadline && !signal.aborted) {
    const snap = await observeScreen();
    const pkgOk = !matchPkg || snap.packageName.toLowerCase().includes(matchPkg);
    const txtOk = !matchTxt || Boolean(findBestMatchingNode(snap.nodes, matchTxt));
    if (pkgOk && txtOk) return true;
    await delay(250);
  }
  return false;
}

async function executeNativeAction(
  action: ScreenAgentAction,
  snapshot: ScreenSnapshot,
  signal: AbortSignal
): Promise<boolean> {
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
    case 'CLICK_TEXT': {
      // Never click inside NeuroNinja/Ghost Launcher when step targets an external app
      if (action.packageName && snapshot.packageName && !snapshot.packageName.toLowerCase().includes(action.packageName.toLowerCase())) {
        return false;
      }
      const target = action.text ? findBestMatchingNode(snapshot.nodes, action.text) : null;
      return target && NativeBridge.clickNodeById
        ? NativeBridge.clickNodeById(target.id)
        : false;
    }
    case 'TYPE_TEXT': {
      if (action.text === undefined || !NativeBridge.typeNodeById) return false;
      // Never type into NeuroNinja/Ghost Launcher's own input box when step targets an external app
      if (action.packageName && snapshot.packageName && !snapshot.packageName.toLowerCase().includes(action.packageName.toLowerCase())) {
        return false;
      }
      if (!action.packageName && snapshot.packageName.toLowerCase() === 'com.neuroninja.app') {
        return false;
      }
      const nodeId =
        action.nodeId ??
        snapshot.nodes.find((n) => n.editable && !n.isPassword)?.id;
      if (nodeId === undefined) return false;
      return NativeBridge.typeNodeById(nodeId, action.text, Boolean(action.submit));
    }
    case 'TAP_XY':
      return action.x !== undefined && action.y !== undefined && NativeBridge.tapAt
        ? NativeBridge.tapAt(action.x, action.y)
        : false;
    case 'LONG_PRESS_XY':
      return action.x !== undefined && action.y !== undefined && NativeBridge.longPressAt
        ? NativeBridge.longPressAt(action.x, action.y, action.durationMs ?? 700)
        : false;
    case 'SCROLL':
      return NativeBridge.scrollDirection
        ? NativeBridge.scrollDirection(action.direction || 'down')
        : false;
    case 'BACK':
      return NativeBridge.globalBack ? NativeBridge.globalBack() : false;
    case 'HOME':
      return NativeBridge.globalHome ? NativeBridge.globalHome() : false;
    case 'WAIT_FOR':
      return waitForCondition(action, signal);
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

  const connected = await isAccessibilityServiceActive();
  if (!connected) {
    const state: ScreenAgentState = {
      status: 'needs_permission',
      goal: opts.goal,
      step: 0,
      maxSteps: MAX_STEPS,
      currentThought: 'Turn on NeuroNinja Accessibility to run screen actions.',
    };
    opts.onStateChange(state);
    return state;
  }

  // Proactive slot-check: ask missing required details BEFORE opening the app
  const slotCheck = checkCommandSlots(opts.goal);
  if (!slotCheck.ready) {
    const firstMissing = slotCheck.missing.find((m) => !m.optional);
    const askState: ScreenAgentState = {
      status: 'asking_user',
      goal: opts.goal,
      step: 0,
      maxSteps: MAX_STEPS,
      currentThought: firstMissing?.question || 'I need a little more detail before starting.',
      question: firstMissing?.question,
    };
    opts.onStateChange(askState);
    return askState;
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

    if (safety.requiresUserConfirm || action.needsConfirm) {
      opts.onStateChange({
        status: 'paused_confirm',
        goal: opts.goal,
        step,
        maxSteps: MAX_STEPS,
        currentThought: action.confirmLabel || safety.reason || 'Please confirm this action.',
        pendingAction: action,
      });
      const approved = await opts.awaitUserApproval(
        action,
        action.confirmLabel || safety.reason || 'Confirm action'
      );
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

    const t0 = Date.now();
    const beforeSnap = snapshot;
    const beforeComp = compressUiTree(beforeSnap);
    const intentKey = action.text || action.matchText || action.action;

    // Tier 0: Reuse verified cached (x, y) if CLICK_TEXT fails on icon-only nodes
    let ok = await executeNativeAction(action, snapshot, opts.signal);
    if (!ok && action.action === 'CLICK_TEXT' && beforeSnap.packageName) {
      const cached = await uiLocatorCache.getLocator(beforeSnap.packageName, intentKey);
      if (cached && NativeBridge?.tapAt) {
        ok = await NativeBridge.tapAt(cached.x, cached.y);
      }
    }

    // If a WAIT_FOR condition times out, never fall through and type into the wrong app (e.g. Ghost Launcher)
    if (!ok && action.action === 'WAIT_FOR') {
      const failedWait: ScreenAgentState = {
        status: 'error',
        goal: opts.goal,
        step,
        maxSteps: MAX_STEPS,
        currentThought: `Could not see ${action.matchText || action.matchPackage || 'target screen'} in time.`,
        errorMessage: 'Target screen did not appear.',
      };
      opts.onStateChange(failedWait);
      return failedWait;
    }

    // Playwright-style single transient retry after fresh observe
    if (!ok && (action.action === 'CLICK_TEXT' || action.action === 'CLICK_NODE' || action.action === 'TYPE_TEXT')) {
      await delay(350);
      const freshSnap = await observeScreen();
      ok = await executeNativeAction(action, freshSnap, opts.signal);
    }

    // Verify outcome via 0-token local diff -> OpenRouter decision_fast only when ambiguous
    let verifyReason = ok ? 'ok' : 'fail';
    if (ok && (action.action === 'CLICK_TEXT' || action.action === 'CLICK_NODE' || action.action === 'TYPE_TEXT' || action.action === 'OPEN_APP')) {
      await delay(400);
      const afterSnap = await observeScreen();
      const verified = await verifyScreenAction(action, beforeSnap, afterSnap);
      verifyReason = `${verified.ok ? 'verified' : 'unverified'}${verified.usedAi ? '(ai)' : '(local)'}`;

      if (verified.ok && beforeSnap.packageName && (action.action === 'CLICK_TEXT' || action.action === 'CLICK_NODE')) {
        const hitNode = action.text
          ? findBestMatchingNode(beforeSnap.nodes, action.text)
          : beforeSnap.nodes.find((n) => n.id === action.nodeId);
        if (hitNode) {
          const [l, t, r, b] = hitNode.bounds;
          void uiLocatorCache.recordSuccess({
            packageName: beforeSnap.packageName,
            intentKey,
            screenSignature: beforeComp.screenSignature,
            matchText: hitNode.text || undefined,
            matchDesc: hitNode.desc || undefined,
            x: (l + r) / 2,
            y: (t + b) / 2,
          });
        }
      } else if (!verified.ok && beforeSnap.packageName) {
        void uiLocatorCache.recordFailure(beforeSnap.packageName, intentKey);
      }
    }

    const elapsed = Date.now() - t0;
    history.push(`${step}:${action.action}:${verifyReason}:${elapsed}ms:${action.thought}`);
    await delay(250);
  }

  const maxReached: ScreenAgentState = {
    status: 'error',
    goal: opts.goal,
    step: MAX_STEPS,
    maxSteps: MAX_STEPS,
    currentThought: 'Stopped after maximum safe step limit.',
  };
  opts.onStateChange(maxReached);
  return maxReached;
}
