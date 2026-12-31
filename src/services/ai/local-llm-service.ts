import { AppState, Platform } from 'react-native';
import type { LlamaContext } from 'llama.rn';
import { voicePackManager } from '../voice/voice-pack-manager';
import { normalizeVoiceTranscript } from '../voice/voice-normalizer';
import { hasIndicScript, normalizeForIntent } from './indic-translator';
import { translationService, TranslateError } from '../translate/translation-service';
import { getTranslateLanguage, type TranslateLangCode } from '../translate/translate-types';
import {
  getVoiceAgentContextSnapshot,
  type NinjaIntentType,
  type NinjaVoiceIntent,
} from './voice-agent-tools';

export type { NinjaIntentType, NinjaVoiceIntent };

export type AiLanguageMode = 'auto' | 'en-IN' | 'ta-IN' | 'hi-IN' | 'te-IN' | 'ml-IN' | 'kn-IN';

export interface StreamCommandOptions {
  onToken?: (accumulatedText: string) => void;
  onSentence?: (sentence: string) => void;
  appNames?: string[];
  languageMode?: AiLanguageMode;
}

const IDLE_UNLOAD_MS = 120_000;
const MAX_HISTORY_MESSAGES = 8;

class LocalLlmService {
  private ctx: LlamaContext | null = null;
  private loadedModelId: string | null = null;
  private loadedPath: string | null = null;
  private loadingPromise: Promise<{ ctx: LlamaContext; modelId: string } | null> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private appStateSub: { remove: () => void } | null = null;
  private aiLanguageMode: AiLanguageMode = 'auto';
  private history: { role: 'user' | 'assistant'; content: string }[] = [];
  private isCompleting = false;

  getAiLanguageMode(): AiLanguageMode {
    return this.aiLanguageMode;
  }

  setAiLanguageMode(mode: AiLanguageMode): void {
    this.aiLanguageMode = mode;
  }

  clearConversation(): void {
    this.history = [];
  }

  private scheduleUnload(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      void this.unload();
    }, IDLE_UNLOAD_MS);
  }

  async hasLocalModel(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    const found = await voicePackManager.getInstalledLlmPath();
    return Boolean(found);
  }

  async ensureLoaded(): Promise<{ ctx: LlamaContext; modelId: string } | null> {
    if (Platform.OS === 'web') return null;
    const found = await voicePackManager.getInstalledLlmPath();
    if (!found) return null;

    if (this.ctx && this.loadedPath === found.path && this.loadedModelId) {
      this.scheduleUnload();
      return { ctx: this.ctx, modelId: this.loadedModelId };
    }

    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = (async () => {
      await this.unload();
      // Avoid async dynamic import('llama.rn') which can throw "Could not load bundle"
      // in Hermes / standalone APK/AAB builds when Metro splits the module.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const llamaMod = require('llama.rn') as {
        initLlama?: (params: Record<string, unknown>) => Promise<LlamaContext>;
      };
      if (typeof llamaMod?.initLlama !== 'function') {
        throw new Error('llama.rn native engine is not available in this build.');
      }
      const modelPath = found.path.startsWith('file://')
        ? found.path.slice(7)
        : found.path;
      // NOTE: use_mlock MUST be false on Android; RLIMIT_MEMLOCK is tiny on non-rooted devices.
      const ctx = await llamaMod.initLlama({
        model: modelPath,
        use_mlock: false,
        use_mmap: true,
        n_ctx: 1024,
        n_batch: 256,
        n_threads: 4,
      });

      this.ctx = ctx;
      this.loadedModelId = found.id;
      this.loadedPath = found.path;

      if (!this.appStateSub) {
        this.appStateSub = AppState.addEventListener('change', (state) => {
          if (state === 'background') {
            void this.unload();
          }
        });
      }

      this.scheduleUnload();
      return { ctx, modelId: found.id };
    })();

    try {
      return await this.loadingPromise;
    } finally {
      this.loadingPromise = null;
    }
  }

  async unload(): Promise<void> {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.ctx) {
      try {
        await this.ctx.release();
      } catch {}
      this.ctx = null;
      this.loadedModelId = null;
      this.loadedPath = null;
    }
  }

  async parseVoiceCommand(
    transcript: string,
    opts: StreamCommandOptions = {}
  ): Promise<NinjaVoiceIntent> {
    const clean = normalizeVoiceTranscript(transcript.trim());
    if (!clean) {
      return { intent: 'CHAT', reply: 'I did not catch that. Please try again.' };
    }

    const normalized = normalizeForIntent(clean);

    // Fast 0ms deterministic check for English & Indic/transliterated commands
    const fastAction = this.tryFastActionIntent(normalized) || this.tryFastActionIntent(clean);
    if (fastAction) {
      const hasModel = await this.hasLocalModel();
      return {
        ...fastAction,
        modelId: hasModel ? 'Fast Action Router' : 'Rule Fallback',
      };
    }

    let loaded: { ctx: LlamaContext; modelId: string } | null = null;
    try {
      loaded = await this.ensureLoaded();
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : 'Failed to load Qwen model';
      console.warn('[LocalLlmService] Model load failed:', errMsg);
      return {
        intent: 'CHAT',
        reply: `Local LLM load error: ${errMsg}`,
        modelId: 'Load Error',
        error: errMsg,
      };
    }

    if (!loaded) {
      return this.fallbackRuleIntent(clean);
    }

    const t0 = Date.now();
    let streamed = '';
    let spokenCursor = 0;

    if (this.isCompleting) {
      try {
        await loaded.ctx.stopCompletion();
      } catch {}
    }
    this.isCompleting = true;

    try {
      const mode = opts.languageMode || this.aiLanguageMode;
      const inputHasIndic = hasIndicScript(clean);
      let userPrompt = clean;
      let replyLang: TranslateLangCode | null = null;

      if (inputHasIndic) {
        const detected = await translationService.identifyLanguage(clean);
        if (detected.code === 'ml') {
          return {
            intent: 'CHAT',
            reply:
              'Malayalam offline translation is not supported by ML Kit yet. Please switch to English or another supported language, or try again when the optional Malayalam pack is available.',
            modelId: 'ML Kit Guard',
          };
        }
        if (detected.code !== 'und' && detected.code !== 'en') {
          try {
            const enTranslated = await translationService.translate(clean, detected.code, 'en', {
              saveHistory: false,
            });
            if (enTranslated.trim()) {
              userPrompt = enTranslated.trim();
              replyLang = detected.code;
            }
          } catch (trErr) {
            const langLabel = getTranslateLanguage(detected.code).label;
            if (trErr instanceof TranslateError && trErr.code === 'MODEL_NOT_DOWNLOADED') {
              return {
                intent: 'CHAT',
                reply: `Download the offline ${langLabel} translation pack (~30 MB, Wi-Fi) so I can understand you accurately offline.`,
                modelId: 'ML Kit Pack Required',
              };
            }
            if (trErr instanceof TranslateError && trErr.code === 'NATIVE_UNAVAILABLE') {
              return {
                intent: 'CHAT',
                reply: `Offline ${langLabel} translation requires rebuilding the Android app once so the ML Kit module is installed.`,
                modelId: 'ML Kit Rebuild Required',
              };
            }
            return {
              intent: 'CHAT',
              reply: `Download the offline ${langLabel} translation pack (~30 MB, Wi-Fi) so I can understand you accurately offline.`,
              modelId: 'ML Kit Pack Required',
            };
          }
        }
      } else if (mode !== 'auto' && mode !== 'en-IN') {
        const modeBase = mode.split('-')[0] as TranslateLangCode;
        if (translationService.isLanguageSupported(modeBase)) {
          replyLang = modeBase;
        }
      }

      const langHint = 'Respond naturally and concisely in clear English.';
      const needsSnapshot =
        /\b(?:task|habit|finance|money|spend|expense|budget|health|vital|water|step|alarm|reminder|schedule|calendar|focus|pomodoro|note|brief|today|summary|progress|goal|shopping)\b/i.test(
          userPrompt
        );
      const appContext =
        needsSnapshot && opts.appNames && opts.appNames.length > 0
          ? `Installed apps: ${opts.appNames.slice(0, 12).join(', ')}. `
          : '';
      const liveSnapshot = needsSnapshot ? await getVoiceAgentContextSnapshot() : '';

      const systemMsg = needsSnapshot
        ? `You are NeuroNinja, a fast local LifeOS AI assistant. ${langHint} ${appContext}${liveSnapshot} ` +
          'If the user asks to perform any local app action (apps, tasks, habits, finance, health, water, focus timer, reminders, alarms, calendar, notes, shopping, goals, daily briefing, or undo), reply ONLY with JSON: ' +
          '{"intent":"OPEN_APP|NAVIGATE|DAILY_BRIEFING|ADD_HABIT|LIST_HABITS|COMPLETE_HABIT|UPDATE_HABIT|DELETE_HABIT|ADD_TASK|LIST_TASKS|UPDATE_TASK|COMPLETE_TASK|DELETE_TASK|LOG_EXPENSE|LOG_INCOME|QUERY_FINANCE|DELETE_EXPENSE|LOG_WATER|LOG_MEAL|LOG_HEALTH|LOG_BODY_METRIC|START_FAST|END_FAST|QUERY_HEALTH|START_FOCUS|QUERY_FOCUS|CREATE_REMINDER|LIST_REMINDERS|DELETE_REMINDER|CREATE_ALARM|TOGGLE_ALARM|DELETE_ALARM|CREATE_CALENDAR_BLOCK|LIST_SCHEDULE|QUICK_NOTE|LIST_NOTES|LOG_JOURNAL|ADD_SHOPPING|LIST_SHOPPING|CREATE_GOAL|QUERY_GOALS|UNDO_LAST","title":"","priority":"urgent|high|normal|low","timeText":"","filter":"","amount":0,"minutes":25,"appName":"","route":"","reply":"short friendly confirmation"}. ' +
          'Otherwise, answer directly and conversationally in 1-2 clear sentences.'
        : `You are NeuroNinja Kage, a warm and concise personal assistant. ${langHint} Reply naturally in 1-2 short sentences.`;

      const res = await loaded.ctx.completion(
        {
          messages: [
            { role: 'system', content: systemMsg },
            ...this.history.slice(-MAX_HISTORY_MESSAGES),
            { role: 'user', content: userPrompt },
          ],
          n_predict: 96,
          temperature: 0.4,
          stop: ['<|im_end|>', '<|endoftext|>', '</s>'],
        },
        (data) => {
          if (!data?.token) return;
          streamed += data.token;
          if (!replyLang) {
            opts.onToken?.(streamed);
            if (opts.onSentence && !streamed.trimStart().startsWith('{')) {
              const pending = streamed.slice(spokenCursor);
              const match = pending.match(/^([\s\S]*?[.!?])(?:\s|$)/);
              if (match && match[1].trim().length >= 8) {
                opts.onSentence(match[1].trim());
                spokenCursor += match[1].length;
              }
            }
          }
        }
      );

      this.scheduleUnload();
      const raw = (res.text || streamed || '').trim();
      const elapsedSec = Math.max(0.05, (Date.now() - t0) / 1000);
      const tokSec =
        res.timings?.predicted_per_second ?? Math.round((res.tokens_predicted || 0) / elapsedSec);

      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]) as Partial<NinjaVoiceIntent>;
          const reply = (parsed.reply || 'Done!').trim();
          if (opts.onSentence && spokenCursor === 0 && reply) {
            opts.onSentence(reply);
          }
          return {
            intent: parsed.intent || 'CHAT',
            reply,
            appName: parsed.appName,
            amount: typeof parsed.amount === 'number' ? parsed.amount : undefined,
            category: parsed.category,
            merchant: parsed.merchant,
            minutes: typeof parsed.minutes === 'number' ? parsed.minutes : undefined,
            title: parsed.title,
            route: parsed.route,
            priority: parsed.priority,
            timeText: parsed.timeText,
            filter: parsed.filter,
            unit: parsed.unit,
            score: typeof parsed.score === 'number' ? parsed.score : undefined,
            tokensPerSec: tokSec,
            modelId: loaded.modelId,
          };
        } catch {
          // Fall through to plain-text chat reply
        }
      }

      // Plain conversational response (stories, Q&A, greetings, etc.)
      let replyText = raw || 'I am here! How can I help?';
      if (replyLang) {
        try {
          const localized = await translationService.translate(replyText, 'en', replyLang, {
            saveHistory: false,
          });
          if (localized.trim()) {
            replyText = localized.trim();
          }
        } catch {}
        opts.onToken?.(replyText);
        opts.onSentence?.(replyText);
      } else {
        const tail = raw.slice(spokenCursor).trim();
        if (opts.onSentence && tail) {
          opts.onSentence(tail);
        }
      }
      this.history.push(
        { role: 'user', content: userPrompt },
        { role: 'assistant', content: raw || replyText }
      );
      if (this.history.length > MAX_HISTORY_MESSAGES) {
        this.history = this.history.slice(-MAX_HISTORY_MESSAGES);
      }

      return {
        intent: 'CHAT',
        reply: replyText,
        tokensPerSec: tokSec,
        modelId: loaded.modelId,
      };
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : 'Inference error';
      console.warn('[LocalLlmService] Inference failed:', errMsg);
      return {
        intent: 'CHAT',
        reply: `Local LLM error: ${errMsg}`,
        modelId: loaded.modelId,
        error: errMsg,
      };
    } finally {
      this.isCompleting = false;
    }
  }

  private stripConversationalWrappers(text: string): string {
    let out = text.trim();
    const leadingPattern =
      /^(?:(?:hi+|hello|hey|yo|ok(?:ay)?|neuro\s*ninja|ninja|bro|dude|friend|please|pls|kindly|just|so|well|um+|uh+|can you|could you|would you|will you|help me|i want to|i need to|go ahead and)\b[\s,.:!?-]*)+/i;
    const trailingPattern =
      /(?:[\s,.:!?-]+(?:please|pls|thanks|thank you|for me|right now|now|bro|buddy))+$/i;
    for (let i = 0; i < 3; i++) {
      const next = out.replace(leadingPattern, '').replace(trailingPattern, '').trim();
      if (next === out || !next) break;
      out = next;
    }
    return out;
  }

  private trySemanticActionIntent(norm: string): NinjaVoiceIntent | null {
    const lower = norm.toLowerCase();

    // Semantic screen navigation
    const navMap: { route: string; label: string; keywords: string[] }[] = [
      { route: '/alarms', label: 'Alarms', keywords: ['alarm', 'alarms', 'wake up'] },
      { route: '/reminders', label: 'Reminders', keywords: ['reminder', 'reminders'] },
      { route: '/lifeos/calendar', label: 'Calendar', keywords: ['calendar', 'schedule', 'timetable'] },
      { route: '/lifeos/habits', label: 'Habits', keywords: ['habit', 'habits', 'streak'] },
      { route: '/lifeos/tasks', label: 'Tasks', keywords: ['task', 'tasks', 'todo', 'to-do'] },
      { route: '/lifeos/finance', label: 'Finance', keywords: ['finance', 'expense', 'expenses', 'budget', 'money'] },
      { route: '/lifeos/health', label: 'Health', keywords: ['health', 'vitals', 'steps', 'water'] },
      { route: '/focus/pomodoro', label: 'Deep Focus', keywords: ['pomodoro', 'deep focus', 'focus timer'] },
      { route: '/(tabs)/blocklist', label: 'App Blocks', keywords: ['blocklist', 'blocked apps', 'app limits'] },
      { route: '/(tabs)/stats', label: 'Analytics', keywords: ['stats', 'analytics', 'screen time'] },
      { route: '/(tabs)/settings', label: 'Settings', keywords: ['settings', 'preferences'] },
    ];
    if (/\b(?:open|show|go to|take me to|switch to|navigate to|view)\b/i.test(lower)) {
      for (const nav of navMap) {
        if (nav.keywords.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower))) {
          return { intent: 'NAVIGATE', route: nav.route, reply: `Opening ${nav.label}.` };
        }
      }
    }

    // Semantic app launch (e.g. "hi open whatsapp", "switch to instagram app", "launch spotify for me")
    const semanticOpen = norm.match(
      /\b(?:open|launch|start|switch to|go into|open up)\s+(?:the\s+)?(?:app\s+)?([a-z0-9][a-z0-9\s._-]{1,30}?)(?:\s+app)?$/i
    );
    if (
      semanticOpen &&
      !/\b(?:focus|story|timer|pomodoro|session)\b/i.test(lower) &&
      !/\b(?:and\s+(?:say|send|search|type|message|tell|text|call)|saying)\b/i.test(lower)
    ) {
      const appName = semanticOpen[1].trim();
      if (appName) {
        return { intent: 'OPEN_APP', appName, reply: `Opening ${appName}.` };
      }
    }

    return null;
  }

  private tryInstantSocialReply(rawNorm: string): NinjaVoiceIntent | null {
    const clean = rawNorm.toLowerCase().replace(/[?!.,]+$/g, '').trim();
    if (/^(?:hi+|hello+|hey+|yo|hey ninja|hi ninja|hello ninja)$/.test(clean)) {
      return { intent: 'CHAT', reply: 'Hey! Ready when you are. What can I help with?' };
    }
    if (/^(?:(?:hi+|hello+|hey+)\s+)?how are you(?:\s+doing)?(?:\s+ninja)?$/.test(clean) || /^how'?s it going$/.test(clean)) {
      return { intent: 'CHAT', reply: "I'm sharp and ready! How can I help you today?" };
    }
    if (/^what'?s up(?:\s+ninja)?$/.test(clean) || /^sup$/.test(clean)) {
      return { intent: 'CHAT', reply: 'All systems ready! Tell me what you want to tackle.' };
    }
    if (/^good\s+(?:morning|afternoon|evening|night)(?:\s+ninja)?$/.test(clean)) {
      return { intent: 'CHAT', reply: `${rawNorm.trim()}! Ready to help you stay focused.` };
    }
    if (/^(?:thanks?|thank you(?:\s+so much)?|ty)(?:\s+ninja)?$/.test(clean)) {
      return { intent: 'CHAT', reply: "Anytime! Let me know if you need anything else." };
    }
    if (/^(?:bye+|goodbye|see you)$/.test(clean)) {
      return { intent: 'CHAT', reply: 'See you soon! Stay focused.' };
    }
    if (/^who are you$/.test(clean)) {
      return { intent: 'CHAT', reply: "I'm NeuroNinja, your focus, habits, tasks, and life assistant." };
    }
    return null;
  }

  private tryFastActionIntent(text: string): NinjaVoiceIntent | null {
    const rawNorm = normalizeVoiceTranscript(text).trim();
    const instantSocial = this.tryInstantSocialReply(rawNorm);
    if (instantSocial) return instantSocial;
    const norm = this.stripConversationalWrappers(rawNorm) || rawNorm;
    const lower = norm.toLowerCase();

    // Control / Confirmation / Undo
    if (/^(?:undo|undo that|revert|revert that)$/i.test(lower)) {
      return { intent: 'UNDO_LAST', reply: 'Undoing last action.' };
    }
    if (/^(?:confirm|yes confirm|yes delete|confirm delete)$/i.test(lower)) {
      return { intent: 'CONFIRM_ACTION', reply: 'Confirmed.' };
    }
    if (/^(?:cancel|cancel that|never mind|stop)$/i.test(lower)) {
      return { intent: 'CANCEL_ACTION', reply: 'Cancelled.' };
    }

    // Daily Briefing
    if (
      /^(?:brief me|daily briefing|morning briefing|what'?s my day|show my day|day summary|overview)$/i.test(
        lower
      )
    ) {
      return { intent: 'DAILY_BRIEFING', reply: 'Preparing your daily briefing.' };
    }

    // Reminders & Alarms
    const remindAtMatch = norm.match(
      /^(?:remind me|set (?:a )?reminder)\s+(?:(in\s+\d+\s*(?:min|minute|minutes|hr|hour|hours)|(?:at\s+|for\s+|tomorrow\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)?))\s+(?:to\s+)?(.+)$/i
    );
    if (remindAtMatch) {
      return {
        intent: 'CREATE_REMINDER',
        timeText: remindAtMatch[1].trim(),
        title: remindAtMatch[2].trim(),
        reply: `Setting reminder for ${remindAtMatch[1].trim()}.`,
      };
    }
    const remindToAtMatch = norm.match(
      /^(?:remind me|set (?:a )?reminder)\s+(?:to\s+)?(.+?)\s+(?:(in\s+\d+\s*(?:min|minute|minutes|hr|hour|hours)|(?:at|for|tomorrow)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?))$/i
    );
    if (remindToAtMatch) {
      return {
        intent: 'CREATE_REMINDER',
        title: remindToAtMatch[1].trim(),
        timeText: remindToAtMatch[2].trim(),
        reply: `Setting reminder for ${remindToAtMatch[2].trim()}.`,
      };
    }
    if (/^(?:show|list|what are my|check)\s+(?:active\s+)?reminders?$/i.test(lower)) {
      return { intent: 'LIST_REMINDERS', reply: 'Checking your reminders.' };
    }
    const delRemMatch = norm.match(/^(?:delete|remove|cancel)\s+reminder\s+(.+)$/i);
    if (delRemMatch) {
      return { intent: 'DELETE_REMINDER', title: delRemMatch[1].trim(), reply: 'Checking reminder to delete.' };
    }

    const alarmMatch = norm.match(
      /^(?:set|create|add)\s+(?:an?\s+)?alarm\s+(?:for|at)?\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?(?:\s+tomorrow)?)(?:\s+(?:called|labeled|for)\s+(.+))?$/i
    );
    if (alarmMatch) {
      return {
        intent: 'CREATE_ALARM',
        timeText: alarmMatch[1].trim(),
        title: alarmMatch[2]?.trim() || 'Voice Alarm',
        reply: `Setting alarm for ${alarmMatch[1].trim()}.`,
      };
    }
    if (/^(?:turn off|turn on|toggle)\s+(?:the\s+)?(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s+)?alarm/i.test(lower)) {
      return { intent: 'TOGGLE_ALARM', timeText: lower, reply: 'Toggling alarm.' };
    }
    const delAlarmMatch = norm.match(/^(?:delete|remove)\s+(?:the\s+)?(.+?)\s*alarm$/i);
    if (delAlarmMatch) {
      return { intent: 'DELETE_ALARM', title: delAlarmMatch[1].trim(), timeText: delAlarmMatch[1].trim(), reply: 'Checking alarm.' };
    }

    // Auto Time-Block All Tasks
    if (
      /\b(?:time\s*block|auto\s*schedule|schedule\s+all|plan\s+all)\b.*\btasks?\b/i.test(lower) ||
      /^(?:time\s*block|auto\s*time\s*block)(?:\s+(?:my\s+)?tasks?)?$/i.test(lower)
    ) {
      return {
        intent: 'AUTO_TIME_BLOCK_TASKS',
        reply: 'Time-blocking your pending tasks into open slots.',
      };
    }

    // Save to Personal Knowledge Base
    const rememberMatch = norm.match(/^(?:remember\s+that|remember|save\s+to\s+knowledge(?:\s+base)?)\s+(.+)$/i);
    if (rememberMatch) {
      const fact = rememberMatch[1].trim();
      return {
        intent: 'SAVE_KNOWLEDGE',
        title: fact.slice(0, 36),
        reply: fact,
      };
    }

    // Calendar Schedule
    const schedMatch = norm.match(
      /^schedule\s+(.+?)\s+(?:at|for)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?(?:\s+tomorrow)?)(?:\s+for\s+(\d+)\s*(?:min|minutes|m))?$/i
    );
    if (schedMatch) {
      return {
        intent: 'CREATE_CALENDAR_BLOCK',
        title: schedMatch[1].trim(),
        timeText: schedMatch[2].trim(),
        minutes: schedMatch[3] ? Number(schedMatch[3]) : 45,
        reply: `Scheduling ${schedMatch[1].trim()}.`,
      };
    }
    if (/^(?:what'?s on my schedule|show (?:my )?(?:calendar|schedule)|today'?s schedule)/i.test(lower)) {
      return { intent: 'LIST_SCHEDULE', reply: 'Checking today schedule.' };
    }

    // Habits (CRUD)
    if (
      /^(?:show|list|what are|check)\s+(?:my\s+)?(?:(pending|remaining|incomplete)\s+)?habits?(?:\s+(?:today|left|remaining))?$/i.test(
        lower
      )
    ) {
      const pending = /pending|remaining|incomplete|left/.test(lower);
      return {
        intent: 'LIST_HABITS',
        filter: pending ? 'pending' : 'all',
        reply: 'Checking your habits.',
      };
    }
    const habitAddMatch = norm.match(
      /^(?:add|create|new|start)\s+(?:a\s+)?(?:(morning|evening)\s+)?(?:daily\s+)?habit\s+(?:called\s+)?(.+)$/i
    );
    if (habitAddMatch) {
      return {
        intent: 'ADD_HABIT',
        filter: habitAddMatch[1]?.toLowerCase(),
        title: habitAddMatch[2].trim(),
        reply: `Creating habit ${habitAddMatch[2].trim()}.`,
      };
    }
    const habitDoneMatch = norm.match(
      /^(?:complete|finish|check in|mark|done|did)\s+habit\s+(.+)$/i
    );
    if (habitDoneMatch) {
      return {
        intent: 'COMPLETE_HABIT',
        title: habitDoneMatch[1].trim(),
        reply: `Checking in habit ${habitDoneMatch[1].trim()}.`,
      };
    }
    const habitUpdateMatch = norm.match(
      /^(?:move|update|change)\s+habit\s+(.+?)\s+to\s+(morning|afternoon|evening)$/i
    );
    if (habitUpdateMatch) {
      return {
        intent: 'UPDATE_HABIT',
        title: habitUpdateMatch[1].trim(),
        filter: habitUpdateMatch[2].toLowerCase(),
        reply: `Updating habit ${habitUpdateMatch[1].trim()}.`,
      };
    }
    const habitDelMatch = norm.match(/^(?:delete|remove)\s+habit\s+(.+)$/i);
    if (habitDelMatch) {
      return { intent: 'DELETE_HABIT', title: habitDelMatch[1].trim(), reply: 'Checking habit to delete.' };
    }

    // Tasks (CRUD + Priority + Filter)
    if (
      /^(?:show|list|what are|check)\s+(?:my\s+)?(?:(urgent|high priority|high|priority|today'?s|today)\s+)?tasks?(?:\s+(?:today|for today))?$/i.test(
        lower
      )
    ) {
      const filter = /urgent/.test(lower)
        ? 'urgent'
        : /high|priority/.test(lower)
          ? 'high'
          : /today/.test(lower)
            ? 'today'
            : 'all';
      return { intent: 'LIST_TASKS', filter, reply: 'Checking your tasks.' };
    }
    const taskUpdatePriority = norm.match(
      /^(?:set|mark|change|make)\s+(?:task\s+)?(.+?)\s+(?:to|as)\s+(urgent|high|normal|low)(?:\s+priority)?$/i
    );
    if (taskUpdatePriority) {
      return {
        intent: 'UPDATE_TASK',
        title: taskUpdatePriority[1].trim(),
        priority: taskUpdatePriority[2].toLowerCase() as NinjaVoiceIntent['priority'],
        reply: `Updating task priority.`,
      };
    }
    const taskReschedMatch = norm.match(
      /^(?:move|reschedule)\s+(?:task\s+)?(.+?)\s+to\s+(.+)$/i
    );
    if (taskReschedMatch) {
      return {
        intent: 'UPDATE_TASK',
        title: taskReschedMatch[1].trim(),
        timeText: taskReschedMatch[2].trim(),
        reply: `Rescheduling task.`,
      };
    }
    const taskCompleteMatch = norm.match(/^(?:complete|finish|done)\s+task\s+(.+)$/i);
    if (taskCompleteMatch) {
      return { intent: 'COMPLETE_TASK', title: taskCompleteMatch[1].trim(), reply: 'Completing task.' };
    }
    const taskRenameMatch = norm.match(/^(?:edit|rename|update|change)\s+task\s+(.+?)\s+(?:to|as)\s+(.+)$/i);
    if (taskRenameMatch) {
      return {
        intent: 'UPDATE_TASK',
        title: taskRenameMatch[1].trim(),
        newTitle: taskRenameMatch[2].trim(),
        reply: 'Updating task title.',
      };
    }
    const expUpdateMatch = norm.match(/^(?:edit|update|change)\s+(?:expense|spent|spend)\s+(.+?)\s+(?:to)\s+(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)$/i);
    if (expUpdateMatch) {
      return {
        intent: 'UPDATE_EXPENSE',
        title: expUpdateMatch[1].trim(),
        amount: Number(expUpdateMatch[2]),
        reply: 'Checking expense to update.',
      };
    }
    const taskDelMatch = norm.match(/^(?:delete|remove)\s+(?:task\s+)?(.+)$/i);
    if (taskDelMatch && /\btask\b/i.test(norm)) {
      return { intent: 'DELETE_TASK', title: taskDelMatch[1].trim(), reply: 'Checking task to delete.' };
    }
    const taskMatch = norm.match(/^(?:add|create)\s+(?:(urgent|high|low)\s+(?:priority\s+)?)?task\s+(.+)$/i)
      || norm.match(/^(?:todo|remind me to)\s+(.+)$/i);
    if (taskMatch) {
      const hasPriorityGroup = taskMatch.length >= 3;
      const priority = hasPriorityGroup ? (taskMatch[1]?.toLowerCase() as NinjaVoiceIntent['priority']) : undefined;
      const title = (hasPriorityGroup ? taskMatch[2] : taskMatch[1]).trim();
      return { intent: 'ADD_TASK', title, priority, reply: `Adding task: ${title}.` };
    }

    // Health & Body
    const waterMatch = lower.match(
      /^(?:drank|drink|log|add)\s+(\d+(?:\.\d+)?)\s*(ml|l|liter|liters|glass|glasses)\s*(?:of\s+)?water/i
    );
    if (waterMatch) {
      const unitRaw = waterMatch[2].toLowerCase();
      const unit = unitRaw.startsWith('g') ? 'glasses' : unitRaw.startsWith('l') ? 'liters' : 'ml';
      return { intent: 'LOG_WATER', amount: Number(waterMatch[1]), unit, reply: 'Logging water.' };
    }
    const weightMatch = lower.match(/^(?:log|record)\s+weight\s+(\d+(?:\.\d+)?)\s*(?:kg|kilos)?/i);
    if (weightMatch) {
      return { intent: 'LOG_BODY_METRIC', amount: Number(weightMatch[1]), reply: 'Logging weight.' };
    }
    const moodMatch = lower.match(/^(?:log|record)\s+(?:mood|wellness|energy)\s+(\d{1,2})(?:\s*\/\s*10)?/i);
    if (moodMatch) {
      return { intent: 'LOG_HEALTH', score: Number(moodMatch[1]), reply: 'Logging mood check-in.' };
    }
    const mealMatch = norm.match(
      /^(?:log|ate)\s+(?:meal|lunch|dinner|breakfast|snack)?\s*(.+?)\s+(\d{2,4})\s*(?:cal|kcal|calories)$/i
    );
    if (mealMatch) {
      return { intent: 'LOG_MEAL', title: mealMatch[1].trim(), amount: Number(mealMatch[2]), reply: 'Logging meal.' };
    }
    const fastStartMatch = lower.match(/^start\s+(?:a\s+)?(?:(\d{1,2})\s*(?:hour|hr|h)\s+)?fast/i);
    if (fastStartMatch) {
      return { intent: 'START_FAST', amount: fastStartMatch[1] ? Number(fastStartMatch[1]) : 16, reply: 'Starting fast.' };
    }
    if (/^(?:end|stop|finish)\s+(?:my\s+)?fast/i.test(lower)) {
      return { intent: 'END_FAST', reply: 'Ending fast.' };
    }
    if (/^(?:health summary|show (?:my )?health|how is my health|water intake)/i.test(lower)) {
      return { intent: 'QUERY_HEALTH', reply: 'Checking health summary.' };
    }

    // Focus / Pomodoro
    const focusMatch = norm.match(
      /^(?:start|begin)\s+(?:a\s+)?(\d+)\s*(?:min|minute|minutes|m)\s*(?:focus|pomodoro|deep work|timer)(?:\s+(?:on|for)\s+(.+))?$/i
    );
    if (focusMatch) {
      const mins = Math.max(1, Math.min(180, Number(focusMatch[1]) || 25));
      return {
        intent: 'START_FOCUS',
        minutes: mins,
        title: focusMatch[2]?.trim(),
        reply: `Starting a ${mins} minute Pomodoro timer.`,
      };
    }
    if (/^(?:start|begin)\s+(?:a\s+)?(?:pomodoro|focus timer|deep work)$/i.test(lower)) {
      return { intent: 'START_FOCUS', minutes: 25, reply: 'Starting a 25 minute Pomodoro timer.' };
    }
    if (/^(?:focus stats|how much did i focus|show focus summary)/i.test(lower)) {
      return { intent: 'QUERY_FOCUS', reply: 'Checking focus stats.' };
    }

    // Finance
    if (
      /^(?:how much did i spend|show (?:my )?(?:expenses|spending|finance)|finance summary|burn rate)/i.test(
        lower
      )
    ) {
      return { intent: 'QUERY_FINANCE', reply: 'Checking your spending summary.' };
    }
    if (/^(?:delete|remove)\s+(?:my\s+)?last\s+expense$/i.test(lower)) {
      return { intent: 'DELETE_EXPENSE', reply: 'Checking last expense.' };
    }
    const incomeMatch = norm.match(
      /^(?:received|earned|income|salary)\s+(\d+(?:\.\d+)?)\s*(?:rupees|rs|₹)?\s*(?:from|for)?\s*(.*)$/i
    );
    if (incomeMatch) {
      return {
        intent: 'LOG_INCOME',
        amount: Number(incomeMatch[1]),
        merchant: incomeMatch[2].trim() || undefined,
        reply: `Logging income of ${incomeMatch[1]} rupees.`,
      };
    }
    const expenseMatch = norm.match(
      /(?:spent|paid|log|expense|gpay|phonepe|paytm|upi|rs|₹)\s*(\d+(?:\.\d+)?)\s*(?:rupees|rs|₹)?\s*(?:on|for|at)?\s*(.*)/i
    );
    if (expenseMatch) {
      const amount = Number(expenseMatch[1]);
      const merchant = (expenseMatch[2] || '').trim() || undefined;
      return {
        intent: 'LOG_EXPENSE',
        amount,
        category: 'General',
        merchant,
        reply: `Logged ${amount} rupees${merchant ? ` for ${merchant}` : ''}.`,
      };
    }

    // Notes, Journal, Shopping & Goals
    const noteMatch = norm.match(/^(?:note|quick note|save note|copy)\s*:?\s*(.+)$/i);
    if (noteMatch) {
      return { intent: 'QUICK_NOTE', title: noteMatch[1].trim(), reply: 'Saving note.' };
    }
    if (/^(?:show|list)\s+(?:my\s+)?notes$/i.test(lower)) {
      return { intent: 'LIST_NOTES', reply: 'Checking your notes.' };
    }
    const journalMatch = norm.match(/^(?:journal|log journal)\s*:?\s*(.+)$/i);
    if (journalMatch) {
      return { intent: 'LOG_JOURNAL', title: journalMatch[1].trim(), reply: 'Saving journal entry.' };
    }
    const shopMatch = norm.match(/^(?:add|buy)\s+(.+?)\s+to\s+(?:my\s+)?(?:shopping|groceries|grocery)(?:\s+list)?$/i);
    if (shopMatch) {
      return { intent: 'ADD_SHOPPING', title: shopMatch[1].trim(), reply: 'Adding to shopping list.' };
    }
    if (/^(?:show|list)\s+(?:my\s+)?(?:shopping|groceries)(?:\s+list)?$/i.test(lower)) {
      return { intent: 'LIST_SHOPPING', reply: 'Checking shopping list.' };
    }
    const goalAddMatch = norm.match(/^(?:add|create|new)\s+goal\s+(.+)$/i);
    if (goalAddMatch) {
      return { intent: 'CREATE_GOAL', title: goalAddMatch[1].trim(), reply: 'Creating goal.' };
    }
    if (/^(?:show|list|what are my)\s+goals$/i.test(lower)) {
      return { intent: 'QUERY_GOALS', reply: 'Checking your goals.' };
    }

    // In-app navigation shortcuts
    if (/^(?:open|show|go to)\s+(habits?|habit tracker|habit dojo)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/habits', reply: 'Opening Habits.' };
    }
    if (/^(?:open|show|go to)\s+(tasks?|to do|todo)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/lifeos/tasks', reply: 'Opening Tasks.' };
    }
    if (/^(?:open|show|go to)\s+(stats|analytics|progress)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/(tabs)/stats', reply: 'Opening your stats.' };
    }
    if (/^(?:open|show|go to)\s+(voice|voice packs|voice settings)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/lifeos/settings/voice-packs', reply: 'Opening Voice Engine settings.' };
    }
    if (/^(?:open|show|go to)\s+(finance|money|expenses)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/lifeos/finance', reply: 'Opening Finance.' };
    }
    if (/^(?:open|show|go to)\s+(health|wellness|body)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/lifeos/health', reply: 'Opening Health.' };
    }
    if (/^(?:open|show|go to)\s+(calendar|schedule)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/lifeos/calendar', reply: 'Opening Calendar.' };
    }
    if (/^(?:open|show|go to)\s+(alarms?)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/alarms', reply: 'Opening Alarms.' };
    }
    if (/^(?:open|show|go to)\s+(reminders?)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/reminders', reply: 'Opening Reminders.' };
    }
    if (/^(?:open|show|go to)\s+(parental controls?|guardian)$/i.test(lower)) {
      return { intent: 'NAVIGATE', route: '/lifeos/guardian/parental-controls', reply: 'Opening Parental Controls.' };
    }

    const openMatch = norm.match(/^(?:open|launch|start)\s+([a-z0-9\s._-]+)$/i);
    if (openMatch && !lower.includes('focus') && !lower.includes('story')) {
      const appName = openMatch[1].trim();
      return { intent: 'OPEN_APP', appName, reply: `Opening ${appName}.` };
    }
    return this.trySemanticActionIntent(norm);
  }

  private fallbackRuleIntent(text: string): NinjaVoiceIntent {
    const fast = this.tryFastActionIntent(text);
    if (fast) return fast;
    return {
      intent: 'CHAT',
      reply: `Heard "${text}". Download Qwen2.5 in Offline Voice Packs for full local AI reasoning.`,
    };
  }
}

export const localLlmService = new LocalLlmService();
