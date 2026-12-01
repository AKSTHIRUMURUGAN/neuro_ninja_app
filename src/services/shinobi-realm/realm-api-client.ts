import { syncEngine } from '../sync/sync-engine';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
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
        data?: T;
        error?: string;
      };

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          error: json.error || `Request failed (${res.status})`,
        };
      }

      return { ok: true, status: res.status, data: (json.data ?? json) as T };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        error: err instanceof Error ? err.message : 'Network error',
      };
    }
  }
}

export const realmApiClient = new RealmApiClient();
