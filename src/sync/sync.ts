// Two-way sync with the Medic server. Last write wins on updatedAt.

import { applyServerChanges, changesSince, getSettings, updateSettings } from '@/db/repo';
import { api, ApiError } from './api';

export interface SyncResult {
  pushed: number;
  pulled: number;
  at: string;
}

let running: Promise<SyncResult> | null = null;

export function syncNow(): Promise<SyncResult> {
  if (running) return running;
  const p = (async (): Promise<SyncResult> => {
    const s = await getSettings();
    if (!s.serverUrl || !s.authToken) throw new ApiError('Sign in first.', 401);

    // 1. Send everything changed here since the last sync.
    const local = await changesSince(s.lastSyncAt);
    const pushed =
      local.profiles.length + local.medicines.length + local.doseLogs.length + (local.vitals?.length ?? 0) + (local.appointments?.length ?? 0);
    if (pushed > 0) await api.push(s.serverUrl, s.authToken, local);

    // 2. Bring in what changed elsewhere (our own rows come back too and are ignored as not newer).
    const remote = await api.pull(s.serverUrl, s.authToken, s.lastSyncAt);
    const pulled =
      remote.profiles.length + remote.medicines.length + remote.doseLogs.length + (remote.vitals?.length ?? 0) + (remote.appointments?.length ?? 0);
    if (pulled > 0) await applyServerChanges(remote);

    await updateSettings({ lastSyncAt: remote.serverTime });
    return { pushed, pulled, at: remote.serverTime };
  })();
  running = p;
  p.then(
    () => { running = null; },
    () => { running = null; },
  );
  return p;
}

export async function signOut(): Promise<void> {
  await updateSettings({ authToken: '', accountEmail: '', lastSyncAt: null });
}
