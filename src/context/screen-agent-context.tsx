import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter, NativeModules, Platform } from 'react-native';
import { ScreenAgentOverlay } from '@/components/ai/ScreenAgentOverlay';
import {
  openAccessibilitySettings,
  runScreenAgent,
  setScreenAgentEnabled,
} from '@/services/ai/screen-agent/screen-agent-loop';
import { parseSemanticAgentCommand } from '@/services/ai/screen-agent/semantic-command-parser';
import { registerScreenAgentStarter } from '@/services/ai/jarvis-actions';
import { checkCommandSlots } from '@/services/ai/screen-agent/task-slot-checker';
import { voiceService } from '@/services/voice/voice-service';
import { useNinjaTheme } from '@/context/theme-context';
import type { ScreenAgentState } from '@/services/ai/screen-agent/screen-agent-types';

import { createDeterministicPlanner } from '@/services/ai/screen-agent/screen-agent-planner';

const IDLE_SLEEP_MS = 25_000;

const ScreenAgentNative = NativeModules.NinjaScreenAgentBridge as
  | {
      showOverlayPill?: (
        status: string,
        thought: string,
        step: number,
        maxSteps: number
      ) => Promise<boolean>;
      setOverlayTheme?: (
        surfaceHex: string,
        borderHex: string,
        primaryHex: string,
        primaryTextHex: string,
        textPrimaryHex: string,
        textMutedHex: string,
        dangerHex: string,
        isDark: boolean
      ) => Promise<boolean>;
      hideOverlayPill?: () => Promise<boolean>;
      runWhatsAppSendFlow?: (contact: string, message: string) => Promise<boolean>;
      runYouTubePlayFlow?: (query: string) => Promise<boolean>;
      runCameraActionFlow?: (mode: string) => Promise<boolean>;
      runRecorderActionFlow?: (mode: string) => Promise<boolean>;
      runGmailActionFlow?: (
        action: string,
        query: string,
        to: string,
        subject: string,
        body: string
      ) => Promise<boolean>;
      runSmsSendFlow?: (contact: string, message: string) => Promise<boolean>;
      runCallContactFlow?: (target: string, speaker: boolean) => Promise<boolean>;
      performOrdinalClick?: (index: number, targetHint: string | null) => Promise<boolean>;
      performQuickAction?: (actionName: string, direction: string) => Promise<boolean>;
      cancelNativeFlow?: () => Promise<boolean>;
    }
  | undefined;

const IDLE_STATE: ScreenAgentState = {
  status: 'idle',
  goal: '',
  step: 0,
  maxSteps: 12,
  currentThought: '',
};

interface ScreenAgentContextValue {
  state: ScreenAgentState;
  startGoal: (goal: string) => void;
  stopAgent: () => void;
  approvePending: () => void;
}

const ScreenAgentContext = createContext<ScreenAgentContextValue>({
  state: IDLE_STATE,
  startGoal: () => {},
  stopAgent: () => {},
  approvePending: () => {},
});

export function ScreenAgentProvider({ children }: { children: React.ReactNode }) {
  const { theme } = useNinjaTheme();
  const [state, setState] = useState<ScreenAgentState>(IDLE_STATE);
  const abortRef = useRef<AbortController | null>(null);
  const approvalResolverRef = useRef<((approved: boolean) => void) | null>(null);
  const idleSleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingGoalRef = useRef<string | null>(null);
  const activeClarifyRef = useRef<{ goal: string; slot: string; question: string } | null>(null);
  const startGoalRef = useRef<((goal: string) => void) | null>(null);

  // Sync active app theme (Cozy Clay Light / Dark) to native floating Kage speech card
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void ScreenAgentNative?.setOverlayTheme?.(
      theme.card,
      theme.cardBorder,
      theme.primary,
      theme.primaryText,
      theme.textPrimary,
      theme.textSecondary,
      theme.danger,
      Boolean(theme.isDark)
    )?.catch(() => {});
  }, [theme]);

  const clearIdleSleep = useCallback(() => {
    if (idleSleepTimerRef.current) {
      clearTimeout(idleSleepTimerRef.current);
      idleSleepTimerRef.current = null;
    }
  }, []);

  const stopAgent = useCallback(() => {
    clearIdleSleep();
    abortRef.current?.abort();
    abortRef.current = null;
    if (approvalResolverRef.current) {
      approvalResolverRef.current(false);
      approvalResolverRef.current = null;
    }
    setState(IDLE_STATE);
    if (Platform.OS === 'android') {
      void ScreenAgentNative?.cancelNativeFlow?.().catch(() => {});
      void ScreenAgentNative?.hideOverlayPill?.().catch(() => {});
    }
  }, [clearIdleSleep]);

  const scheduleIdleSleep = useCallback(() => {
    clearIdleSleep();
    idleSleepTimerRef.current = setTimeout(() => {
      stopAgent();
    }, IDLE_SLEEP_MS);
  }, [clearIdleSleep, stopAgent]);

  const approvePending = useCallback(() => {
    if (approvalResolverRef.current) {
      const resolve = approvalResolverRef.current;
      approvalResolverRef.current = null;
      resolve(true);
    }
  }, []);

  const listenForClarificationReply = useCallback(
    async (
      pending: { goal: string; slot: string; question: string },
      onAnswer: (combinedGoal: string) => void
    ) => {
      if (Platform.OS === 'android') {
        void ScreenAgentNative?.showOverlayPill?.('listening', pending.question, 0, 1);
      }
      try {
        const res = await voiceService.startListening({
          allowCloudFallback: true,
          onPartial: (partial) => {
            if (Platform.OS === 'android' && partial.trim()) {
              void ScreenAgentNative?.showOverlayPill?.('listening', partial, 0, 1);
            }
          },
        });
        const answer = res.text.trim();
        if (!answer) {
          if (Platform.OS === 'android' && activeClarifyRef.current) {
            void ScreenAgentNative?.showOverlayPill?.(
              'paused_ask',
              `${pending.question} (tap mic to reply)`,
              0,
              1
            );
          }
          return;
        }
        const lower = answer.toLowerCase();
        if (/^(?:cancel|stop|never mind|no|forget it)$/.test(lower)) {
          activeClarifyRef.current = null;
          stopAgent();
          return;
        }
        if (/^(?:just open|open app|open it|only open)$/.test(lower)) {
          activeClarifyRef.current = null;
          const baseApp = pending.goal.toLowerCase().includes('gmail')
            ? 'open gmail'
            : pending.goal.toLowerCase().includes('sms')
              ? 'open messages'
              : 'open whatsapp';
          onAnswer(baseApp);
          return;
        }
        const nextGoal =
          pending.slot === 'contact' || pending.slot === 'recipient'
            ? `${pending.goal} to ${answer}`
            : `${pending.goal} say ${answer}`;
        activeClarifyRef.current = null;
        onAnswer(nextGoal);
      } catch {
        if (Platform.OS === 'android' && activeClarifyRef.current) {
          void ScreenAgentNative?.showOverlayPill?.(
            'paused_ask',
            `${pending.question} (tap mic to reply)`,
            0,
            1
          );
        }
      }
    },
    [stopAgent]
  );

  const startGoal = useCallback(
    (goal: string) => {
      stopAgent();
      const controller = new AbortController();
      abortRef.current = controller;

      void setScreenAgentEnabled(true);

      // Proactive Voice HITL slot check (bare "open WhatsApp" passes immediately with ready=true)
      const slotCheck = checkCommandSlots(goal);
      const firstRequired = slotCheck.missing.find((m) => !m.optional);
      if (!slotCheck.ready && firstRequired) {
        const pending = { goal, slot: firstRequired.slot, question: firstRequired.question };
        activeClarifyRef.current = pending;
        if (Platform.OS === 'android') {
          void ScreenAgentNative?.showOverlayPill?.('speaking', firstRequired.question, 0, 1);
        }
        void (async () => {
          try {
            await voiceService.speak(firstRequired.question);
          } catch {}
          if (activeClarifyRef.current === pending) {
            await listenForClarificationReply(pending, (combined) => startGoalRef.current?.(combined));
          }
        })();
        return;
      }

      const sem = parseSemanticAgentCommand(goal);

      if (sem?.kind === 'sleep') {
        stopAgent();
        return;
      }

      if (Platform.OS === 'android' && sem) {
        // Auto-gate: check Accessibility Service first. If OFF, save the goal,
        // prompt once, and AUTO-RESUME the instant the user turns it ON!
        void (async () => {
          const connected = await (NativeModules.NinjaScreenAgentBridge?.isServiceConnected?.() ?? Promise.resolve(false)).catch(() => false);
          if (!connected) {
            pendingGoalRef.current = goal;
            setState({
              status: 'needs_permission',
              goal,
              step: 0,
              maxSteps: 1,
              currentThought: `Turn on NeuroNinja Screen Assistant to run "${goal}".`,
            });
            return;
          }

          if (sem.kind === 'whatsapp_send' && ScreenAgentNative?.runWhatsAppSendFlow) {
            scheduleIdleSleep();
            const ok = await ScreenAgentNative.runWhatsAppSendFlow(sem.contact, sem.message);
            if (!ok) {
              pendingGoalRef.current = goal;
              setState({
                status: 'needs_permission',
                goal,
                step: 0,
                maxSteps: 7,
                currentThought: 'Turn on NeuroNinja Screen Assistant in Accessibility Settings.',
              });
            }
            return;
          }
          if (sem.kind === 'play_media' && sem.provider === 'youtube' && ScreenAgentNative?.runYouTubePlayFlow) {
            scheduleIdleSleep();
            await ScreenAgentNative.runYouTubePlayFlow(sem.query);
            return;
          }
          if (sem.kind === 'camera_action' && ScreenAgentNative?.runCameraActionFlow) {
            scheduleIdleSleep();
            await ScreenAgentNative.runCameraActionFlow(sem.mode);
            return;
          }
          if (sem.kind === 'recorder_action' && ScreenAgentNative?.runRecorderActionFlow) {
            scheduleIdleSleep();
            await ScreenAgentNative.runRecorderActionFlow(sem.mode);
            return;
          }
          if (sem.kind === 'gmail_action' && ScreenAgentNative?.runGmailActionFlow) {
            scheduleIdleSleep();
            await ScreenAgentNative.runGmailActionFlow(
              sem.action,
              sem.query ?? '',
              sem.to ?? '',
              sem.subject ?? '',
              sem.body ?? ''
            );
            return;
          }
          if (sem.kind === 'sms_send' && ScreenAgentNative?.runSmsSendFlow) {
            scheduleIdleSleep();
            await ScreenAgentNative.runSmsSendFlow(sem.contact, sem.message);
            return;
          }
          if (sem.kind === 'call_contact' && ScreenAgentNative?.runCallContactFlow) {
            scheduleIdleSleep();
            await ScreenAgentNative.runCallContactFlow(sem.target, sem.speaker);
            return;
          }
          if (sem.kind === 'click_ordinal' && ScreenAgentNative?.performOrdinalClick) {
            scheduleIdleSleep();
            await ScreenAgentNative.performOrdinalClick(sem.index, sem.targetHint ?? null);
            return;
          }
          if (sem.kind === 'scroll' && ScreenAgentNative?.performQuickAction) {
            scheduleIdleSleep();
            await ScreenAgentNative.performQuickAction('scroll', sem.direction);
            return;
          }
          if (sem.kind === 'back' && ScreenAgentNative?.performQuickAction) {
            scheduleIdleSleep();
            await ScreenAgentNative.performQuickAction('back', '');
            return;
          }
          if (sem.kind === 'close_app' && ScreenAgentNative?.performQuickAction) {
            scheduleIdleSleep();
            await ScreenAgentNative.performQuickAction('home', '');
          }
        })();
        return;
      }

      void runScreenAgent({
        goal,
        planner: createDeterministicPlanner(goal),
        onStateChange: (next) => {
          setState(next);
          if (Platform.OS === 'android') {
            if (next.status === 'idle') {
              void ScreenAgentNative?.hideOverlayPill?.().catch(() => {});
            } else {
              void ScreenAgentNative?.showOverlayPill?.(
                next.status,
                next.pendingAction?.confirmLabel || next.currentThought,
                next.step,
                next.maxSteps
              ).catch(() => {});
            }
          }
          if (next.status === 'done' || next.status === 'aborted') {
            setTimeout(() => {
              setState((cur) => {
                if (cur.status === next.status) {
                  if (Platform.OS === 'android') {
                    void ScreenAgentNative?.hideOverlayPill?.().catch(() => {});
                  }
                  return IDLE_STATE;
                }
                return cur;
              });
            }, 2200);
          }
        },
        awaitUserApproval: () =>
          new Promise<boolean>((resolve) => {
            approvalResolverRef.current = resolve;
          }),
        signal: controller.signal,
      }).finally(() => {
        if (abortRef.current === controller) abortRef.current = null;
      });
    },
    [listenForClarificationReply, scheduleIdleSleep, stopAgent]
  );

  useEffect(() => {
    startGoalRef.current = startGoal;
  }, [startGoal]);

  useEffect(() => {
    registerScreenAgentStarter(startGoal);
    const stopSub = DeviceEventEmitter.addListener('NinjaScreenAgentOverlayStop', () => {
      pendingGoalRef.current = null;
      stopAgent();
    });
    const approveSub = DeviceEventEmitter.addListener('NinjaScreenAgentOverlayApprove', () => {
      approvePending();
    });
    const micSub = DeviceEventEmitter.addListener('NinjaScreenAgentOverlayMic', () => {
      const pending = activeClarifyRef.current;
      if (pending) {
        void voiceService.stopSpeaking().catch(() => {});
        void listenForClarificationReply(pending, (combined) => startGoal(combined));
      }
    });
    const tryResumePending = () => {
      const saved = pendingGoalRef.current;
      if (!saved) return;
      void (NativeModules.NinjaScreenAgentBridge?.isServiceConnected?.() ?? Promise.resolve(false))
        .then((connected: boolean) => {
          if (connected && pendingGoalRef.current === saved) {
            pendingGoalRef.current = null;
            startGoal(saved);
          }
        })
        .catch(() => {});
    };
    const connSub = DeviceEventEmitter.addListener('NinjaAccessibilityConnected', tryResumePending);
    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') tryResumePending();
    });
    return () => {
      registerScreenAgentStarter(null);
      stopSub.remove();
      approveSub.remove();
      micSub.remove();
      connSub.remove();
      appSub.remove();
    };
  }, [approvePending, listenForClarificationReply, startGoal, stopAgent]);

  return (
    <ScreenAgentContext.Provider value={{ state, startGoal, stopAgent, approvePending }}>
      {children}
      {/* On Android, the single native themed Kage speech card renders over ALL apps.
          Only show the RN card for needs_permission prompts (or on iOS) to prevent double/ghost text. */}
      {Platform.OS !== 'android' || state.status === 'needs_permission' ? (
        <ScreenAgentOverlay
          state={state}
          onStop={stopAgent}
          onApprove={approvePending}
          onOpenAccessibility={() => {
            void openAccessibilitySettings();
          }}
        />
      ) : null}
    </ScreenAgentContext.Provider>
  );
}

export function useScreenAgent() {
  return useContext(ScreenAgentContext);
}
