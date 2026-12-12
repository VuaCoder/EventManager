function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return '/api';
  }
  return 'http://localhost:4000/api';
}

const API_BASE_URL = resolveApiBaseUrl();

let inFlightRefresh: Promise<boolean> | null = null;

export async function refreshAuthSession(): Promise<boolean> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function fetchWithAuth(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = input.startsWith('http') ? input : `${API_BASE_URL}${input}`;
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
  });

  if (res.status !== 401) {
    return res;
  }

  const refreshed = await refreshAuthSession();
  if (!refreshed) {
    return res;
  }

  return fetch(url, {
    ...init,
    credentials: 'include',
  });
}

export { API_BASE_URL };

