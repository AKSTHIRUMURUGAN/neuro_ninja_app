import * as Network from 'expo-network';

export type OfflinePromptHandler = (featureLabel: string, onRetry?: () => void) => void;

export class OfflineNetworkError extends Error {
  readonly code = 'E_OFFLINE';
  readonly isOffline = true;

  constructor(message = 'No internet connection. Turn on Wi-Fi or mobile data and try again.') {
    super(message);
    this.name = 'OfflineNetworkError';
  }
}

let promptHandler: OfflinePromptHandler | null = null;
let lastCheckedAt = 0;
let lastOnlineValue = true;
const CACHE_TTL_MS = 1500;

export function registerOfflinePromptHandler(handler: OfflinePromptHandler | null): void {
  promptHandler = handler;
}

export function promptTurnOnInternet(featureLabel: string, onRetry?: () => void): void {
  promptHandler?.(featureLabel, onRetry);
}

export async function isDeviceOnline(forceFresh = false): Promise<boolean> {
  const now = Date.now();
  if (!forceFresh && now - lastCheckedAt < CACHE_TTL_MS) {
    return lastOnlineValue;
  }
  try {
    const state = await Network.getNetworkStateAsync();
    const online = state.isConnected !== false && state.isInternetReachable !== false;
    lastCheckedAt = now;
    lastOnlineValue = online;
    return online;
  } catch {
    return true;
  }
}

export async function requireNetworkBeforeAction(
  featureLabel: string,
  onRetry?: () => void
): Promise<boolean> {
  const online = await isDeviceOnline(true);
  if (online) return true;
  promptTurnOnInternet(featureLabel, onRetry);
  return false;
}

export function isNetworkError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof OfflineNetworkError) return true;
  if (typeof err === 'object' && (err as { code?: string }).code === 'E_OFFLINE') return true;
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('network error') ||
    lower.includes('internet connection') ||
    lower.includes('aborted')
  );
}

export interface SafeOnlineFetchOptions {
  featureLabel?: string;
  timeoutMs?: number;
  silent?: boolean;
  onRetry?: () => void;
}

export async function safeOnlineFetch(
  url: string,
  init?: RequestInit,
  options: SafeOnlineFetchOptions = {}
): Promise<Response> {
  const { featureLabel = 'This action', timeoutMs = 15_000, silent = false, onRetry } = options;
  const online = await isDeviceOnline(false);
  if (!online) {
    if (!silent) promptTurnOnInternet(featureLabel, onRetry);
    throw new OfflineNetworkError(`${featureLabel} needs an internet connection.`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: init?.signal ?? controller.signal,
    });
  } catch (err) {
    if (isNetworkError(err)) {
      if (!silent) promptTurnOnInternet(featureLabel, onRetry);
      throw new OfflineNetworkError(`${featureLabel} failed due to a network issue.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
