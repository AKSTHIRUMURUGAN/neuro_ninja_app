import { deleteSecureItem, generateRandomHex, getSecureItem, setSecureItem } from '../security/secure-store';

const PENDING_OAUTH_STATE_KEY = '@nn_pending_oauth_state_v1';
const OAUTH_STATE_TTL_MS = 15 * 60 * 1000;
const SAME_CALLBACK_GRACE_MS = 15 * 1000;

let webBrowserOAuthActive = false;
let lastVerifiedState: { state: string; expiresAt: number } | null = null;
let lastReturnRoute = '/(tabs)';

export function setWebBrowserOAuthActive(active: boolean): void {
  webBrowserOAuthActive = active;
}

export function isWebBrowserOAuthActive(): boolean {
  return webBrowserOAuthActive;
}

export function getLastOAuthReturnRoute(): string {
  return lastReturnRoute;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function issueOAuthState(returnRoute = '/(tabs)'): Promise<string> {
  lastReturnRoute = returnRoute;
  lastVerifiedState = null;
  const state = await generateRandomHex(24);
  const payload = JSON.stringify({
    state,
    returnRoute,
    expiresAt: Date.now() + OAUTH_STATE_TTL_MS,
  });
  await setSecureItem(PENDING_OAUTH_STATE_KEY, payload);
  return state;
}

export async function verifyAndConsumeOAuthState(
  incomingState: string | undefined | null
): Promise<boolean> {
  if (!incomingState || typeof incomingState !== 'string') return false;

  // Allow both WebBrowser.openAuthSessionAsync and Expo Router's /auth-callback
  // to validate the same single callback within a short 15s grace window.
  if (
    lastVerifiedState &&
    Date.now() <= lastVerifiedState.expiresAt &&
    constantTimeEquals(lastVerifiedState.state, incomingState)
  ) {
    return true;
  }

  const raw = await getSecureItem(PENDING_OAUTH_STATE_KEY);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as {
      state?: string;
      returnRoute?: string;
      expiresAt?: number;
    };
    if (!parsed.state || !parsed.expiresAt || Date.now() > parsed.expiresAt) {
      await deleteSecureItem(PENDING_OAUTH_STATE_KEY);
      return false;
    }
    if (constantTimeEquals(parsed.state, incomingState)) {
      if (parsed.returnRoute) lastReturnRoute = parsed.returnRoute;
      lastVerifiedState = {
        state: parsed.state,
        expiresAt: Date.now() + SAME_CALLBACK_GRACE_MS,
      };
      await deleteSecureItem(PENDING_OAUTH_STATE_KEY);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
