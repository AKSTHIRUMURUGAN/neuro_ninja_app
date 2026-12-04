import AsyncStorage from '@react-native-async-storage/async-storage';

export interface TelemetryRemoteConfig {
  telemetry_enabled: boolean;
  posthog_enabled: boolean;
  sentry_traces_sample_rate: number;
  voice_stt_default_mode: 'hybrid_best' | 'strict_offline';
}

const DEFAULTS: TelemetryRemoteConfig = {
  telemetry_enabled: true,
  posthog_enabled: true,
  sentry_traces_sample_rate: 0.1,
  voice_stt_default_mode: 'hybrid_best',
};

const CACHE_KEY = '@nn_remote_config_v1';

class RemoteConfigService {
  private current: TelemetryRemoteConfig = { ...DEFAULTS };
  private fetched = false;

  getConfig(): TelemetryRemoteConfig {
    return this.current;
  }

  async init(): Promise<TelemetryRemoteConfig> {
    if (this.fetched) return this.current;
    this.fetched = true;

    try {
      const cached = await AsyncStorage.getItem(CACHE_KEY);
      if (cached) {
        this.current = { ...DEFAULTS, ...(JSON.parse(cached) as Partial<TelemetryRemoteConfig>) };
      }
    } catch {}

    // Optional Firebase Remote Config (Spark Free Plan) when native module is linked
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const rcMod = require('@react-native-firebase/remote-config');
      const rc = typeof rcMod?.default === 'function' ? rcMod.default() : null;
      if (rc) {
        await rc.setDefaults(DEFAULTS);
        await rc.setConfigSettings({ minimumFetchIntervalMillis: 3600_000 });
        await rc.fetchAndActivate();
        this.current = {
          telemetry_enabled: rc.getValue('telemetry_enabled').asBoolean(),
          posthog_enabled: rc.getValue('posthog_enabled').asBoolean(),
          sentry_traces_sample_rate: Math.max(
            0,
            Math.min(0.25, rc.getValue('sentry_traces_sample_rate').asNumber() || 0.1)
          ),
          voice_stt_default_mode:
            rc.getValue('voice_stt_default_mode').asString() === 'strict_offline'
              ? 'strict_offline'
              : 'hybrid_best',
        };
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(this.current));
      }
    } catch {
      // Firebase Remote Config not linked yet — keep safe defaults
    }

    return this.current;
  }
}

export const remoteConfigService = new RemoteConfigService();
