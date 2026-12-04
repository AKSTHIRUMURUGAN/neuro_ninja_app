import * as Sentry from '@sentry/react-native';
import PostHog from 'posthog-react-native';
import { remoteConfigService } from './remote-config-service';

export { Sentry };

const SENSITIVE_KEYS = new Set([
  'amount',
  'merchant',
  'merchantname',
  'journaltext',
  'notes',
  'email',
  'password',
  'token',
  'browsingurl',
  'url',
  'transcript',
  'rawtext',
  'title',
  'description',
]);

type PrimitiveProp = string | number | boolean | null | undefined;
export type TelemetryProps = Record<string, PrimitiveProp>;

function sanitizeProps(props?: TelemetryProps): Record<string, string | number | boolean> {
  if (!props) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (SENSITIVE_KEYS.has(k.toLowerCase())) continue;
    if (typeof v === 'string' && v.length > 120) {
      out[k] = v.slice(0, 120);
    } else {
      out[k] = v;
    }
  }
  return out;
}

interface FirebaseAnalyticsLike {
  logEvent: (name: string, params?: Record<string, unknown>) => Promise<void>;
  logScreenView: (params: { screen_name: string; screen_class?: string }) => Promise<void>;
  setUserId: (id: string | null) => Promise<void>;
}

interface FirebaseCrashlyticsLike {
  recordError: (err: Error, jsErrorName?: string) => void;
  setUserId: (id: string) => Promise<void>;
  log: (message: string) => void;
}

class TelemetryService {
  private initialized = false;
  private posthog: PostHog | null = null;
  private sentryEnabled = false;
  private lastScreen = '';

  private getFirebaseAnalytics(): FirebaseAnalyticsLike | null {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('@react-native-firebase/analytics');
      return typeof mod?.default === 'function' ? (mod.default() as FirebaseAnalyticsLike) : null;
    } catch {
      return null;
    }
  }

  private getFirebaseCrashlytics(): FirebaseCrashlyticsLike | null {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('@react-native-firebase/crashlytics');
      return typeof mod?.default === 'function' ? (mod.default() as FirebaseCrashlyticsLike) : null;
    } catch {
      return null;
    }
  }

  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    const env = process.env.EXPO_PUBLIC_APP_ENV || (__DEV__ ? 'development' : 'production');
    const sentryDsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
    const posthogKey = process.env.EXPO_PUBLIC_POSTHOG_KEY?.trim();
    const posthogHost = process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com';

    if (sentryDsn) {
      Sentry.init({
        dsn: sentryDsn,
        environment: env,
        enabled: !__DEV__,
        // Free-tier guardrail: 10% trace sampling in prod, 0% replays
        tracesSampleRate: __DEV__ ? 0 : 0.1,
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        enableAutoSessionTracking: true,
        attachStacktrace: true,
        beforeSend(event) {
          if (event.user) {
            delete event.user.email;
            delete event.user.ip_address;
          }
          if (event.request?.headers) {
            delete event.request.headers.Authorization;
            delete event.request.headers.Cookie;
          }
          return event;
        },
      });
      this.sentryEnabled = true;
    }

    if (posthogKey) {
      this.posthog = new PostHog(posthogKey, {
        host: posthogHost,
        flushAt: 20,
        flushInterval: 30_000,
        captureAppLifecycleEvents: true,
      });
    }

    void remoteConfigService.init();
  }

  identify(anonymousId: string): void {
    const cfg = remoteConfigService.getConfig();
    if (!cfg.telemetry_enabled || !anonymousId) return;

    if (this.sentryEnabled) {
      Sentry.setUser({ id: anonymousId });
    }
    if (this.posthog && cfg.posthog_enabled) {
      this.posthog.identify(anonymousId);
    }
    void this.getFirebaseAnalytics()?.setUserId(anonymousId).catch(() => {});
    void this.getFirebaseCrashlytics()?.setUserId(anonymousId).catch(() => {});
  }

  trackScreen(pathname: string): void {
    const clean = (pathname || '/').split('?')[0];
    if (!clean || clean === this.lastScreen) return;
    this.lastScreen = clean;

    const cfg = remoteConfigService.getConfig();
    if (!cfg.telemetry_enabled) return;

    if (this.sentryEnabled) {
      Sentry.addBreadcrumb({ category: 'navigation', message: clean, level: 'info' });
    }
    if (this.posthog && cfg.posthog_enabled) {
      this.posthog.screen(clean);
    }
    void this.getFirebaseAnalytics()
      ?.logScreenView({ screen_name: clean, screen_class: clean })
      .catch(() => {});
  }

  trackEvent(name: string, props?: TelemetryProps): void {
    const cfg = remoteConfigService.getConfig();
    if (!cfg.telemetry_enabled) return;

    const safeProps = sanitizeProps(props);
    if (this.sentryEnabled) {
      Sentry.addBreadcrumb({ category: 'event', message: name, data: safeProps, level: 'info' });
    }
    if (this.posthog && cfg.posthog_enabled) {
      this.posthog.capture(name, safeProps);
    }
    void this.getFirebaseAnalytics()?.logEvent(name, safeProps).catch(() => {});
  }

  captureError(error: unknown, context?: TelemetryProps): void {
    const err = error instanceof Error ? error : new Error(String(error));
    const safeCtx = sanitizeProps(context);

    if (this.sentryEnabled) {
      Sentry.captureException(err, { extra: safeCtx });
    }
    this.getFirebaseCrashlytics()?.recordError(err);
  }
}

export const telemetry = new TelemetryService();
