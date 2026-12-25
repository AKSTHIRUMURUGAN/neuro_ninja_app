import { deleteSecureItem, generateRandomHex, getSecureItem, setSecureItem } from '../security/secure-store';

const PENDING_OAUTH_STATE_KEY = '@nn_pending_oauth_state_v1';
const OAUTH_STATE_TTL_MS = 15 * 60 * 1000;

export async function issueOAuthState(): Promise<string> {
  const state = await generateRandomHex(24);
  const payload = JSON.stringify({ state, expiresAt: Date.now() + OAUTH_STATE_TTL_MS });
  await setSecureItem(PENDING_OAUTH_STATE_KEY, payload);
  return state;
}

export async function verifyAndConsumeOAuthState(incomingState: string | undefined | null): Promise<boolean> {
  if (!incomingState || typeof incomingState !== 'string') return false;
  const raw = await getSecureItem(PENDING_OAUTH_STATE_KEY);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as { state?: string; expiresAt?: number };
    if (!parsed.state || !parsed.expiresAt || Date.now() > parsed.expiresAt) {
      await deleteSecureItem(PENDING_OAUTH_STATE_KEY);
      return false;
    }
    if (parsed.state.length !== incomingState.length) return false;
    let diff = 0;
    for (let i = 0; i < parsed.state.length; i++) {
      diff |= parsed.state.charCodeAt(i) ^ incomingState.charCodeAt(i);
    }
    if (diff === 0) {
      await deleteSecureItem(PENDING_OAUTH_STATE_KEY);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
