// HTTP client for the Medic server (Spring Boot, built from docs/BACKEND-SPEC.md).
// The app works fully without it; sync only runs when the user signs in.

import type { DoseLog, Medicine, Profile } from '@/domain/types';
import type { Vital } from '@/domain/vitals';
import type { Appointment } from '@/domain/appointments';

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface SyncPayload {
  profiles: Profile[];
  medicines: Medicine[];
  doseLogs: DoseLog[];
  vitals?: Vital[];
  appointments?: Appointment[];
}

export interface PullResponse extends SyncPayload {
  serverTime: string;
}

export interface PushResponse {
  serverTime: string;
  accepted: { profiles: number; medicines: number; doseLogs: number; vitals?: number; appointments?: number };
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

function base(serverUrl: string): string {
  return serverUrl.trim().replace(/\/+$/, '');
}

async function call<T>(serverUrl: string, path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`${base(serverUrl)}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
    const text = await res.text();
    const body = text ? (JSON.parse(text) as unknown) : null;
    if (!res.ok) {
      const msg =
        body && typeof body === 'object' && 'message' in body && typeof (body as { message: unknown }).message === 'string'
          ? (body as { message: string }).message
          : `Server answered ${res.status}`;
      throw new ApiError(msg, res.status);
    }
    return body as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof Error && e.name === 'AbortError') throw new ApiError('The server did not answer in time.', 0);
    throw new ApiError('Could not reach the server. Check the address and your internet.', 0);
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health: (url: string) => call<{ status: string }>(url, '/api/health'),
  register: (url: string, name: string, email: string, password: string) =>
    call<AuthResponse>(url, '/api/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) }),
  login: (url: string, email: string, password: string) =>
    call<AuthResponse>(url, '/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: (url: string, token: string) => call<User>(url, '/api/me', { token }),
  pull: (url: string, token: string, since: string | null) =>
    call<PullResponse>(url, `/api/sync${since ? `?since=${encodeURIComponent(since)}` : ''}`, { token }),
  push: (url: string, token: string, payload: SyncPayload) =>
    call<PushResponse>(url, '/api/sync', { method: 'POST', token, body: JSON.stringify(payload) }),
};
