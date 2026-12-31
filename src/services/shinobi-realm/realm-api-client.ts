import { syncEngine } from '../sync/sync-engine';
import { isDeviceOnline } from '../network/network-guard';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  isOffline?: boolean;
}

class RealmApiClient {
  private async getAuth(): Promise<{ apiUrl: string; headers: Record<string, string> } | null> {
    const [token, apiUrl] = await Promise.all([
      syncEngine.getAuthToken(),
      syncEngine.getApiUrl(),
    ]);
    if (!token || !apiUrl) return null;
    return {
      apiUrl,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    };
  }

  async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown
  ): Promise<ApiResult<T>> {
    const online = await isDeviceOnline(false);
    if (!online) {
      return {
        ok: false,
        status: 0,
        isOffline: true,
        error: 'No internet connection. Turn on Wi-Fi or mobile data and try again.',
      };
    }

    const auth = await this.getAuth();
    if (!auth) {
      return { ok: false, status: 401, error: 'Sign in via Cloud Sync to access online Realm' };
    }

    try {
      const res = await fetch(`${auth.apiUrl}${path}`, {
        method,
        headers: auth.headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        ok?: boolean;
        data?: T;
        error?: string | { code?: string; message?: string };
        message?: string;
      };

      if (!res.ok || json.ok === false || json.success === false) {
        const extractedError =
          typeof json.error === 'string' && json.error.trim()
            ? json.error.trim()
            : typeof json.error === 'object' && json.error !== null && typeof json.error.message === 'string' && json.error.message.trim()
              ? json.error.message.trim()
              : typeof json.message === 'string' && json.message.trim()
                ? json.message.trim()
                : `Request failed (${res.status})`;
        return {
          ok: false,
          status: res.status,
          error: extractedError,
        };
      }

      return { ok: true, status: res.status, data: (json.data ?? json) as T };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        isOffline: true,
        error: err instanceof Error ? err.message : 'No internet connection. Check Wi-Fi or mobile data.',
      };
    }
  }
}

export const realmApiClient = new RealmApiClient();
