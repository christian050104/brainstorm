'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchRevision, fetchWorkspace, sendCommand } from '@/lib/api/workspaceClient';

export const POLL_INTERVAL_MS = 20_000;

/**
 * Holds the shared workspace and keeps it in sync with the server.
 *
 * - `run(type, payload)` sends one command (e.g. 'checklist.toggle'); the server answers with the
 *   latest workspace, so the screen always shows what is really saved.
 * - Every 20 s (and when the tab regains focus) it asks the server for the revision; if a teammate
 *   changed something, the new data is loaded automatically.
 *
 * syncStatus: 'saved' | 'saving' | 'offline'
 */
export function useWorkspace(initialWorkspace) {
  const [state, setState] = useState(initialWorkspace);
  const [syncStatus, setSyncStatus] = useState('saved');
  const [lastSyncedAt, setLastSyncedAt] = useState(null); // set after mount: a render-time clock differs between server and browser (hydration mismatch)
  const revision = useRef(initialWorkspace?.updatedOnServerAt || null);
  const inFlight = useRef(0);

  useEffect(() => {
    setLastSyncedAt(new Date().toISOString());
  }, []);

  const applyWorkspace = useCallback((workspace) => {
    if (!workspace) return;
    revision.current = workspace.updatedOnServerAt || null;
    setState(workspace);
    setLastSyncedAt(new Date().toISOString());
  }, []);

  const run = useCallback(
    async (type, payload) => {
      inFlight.current += 1;
      setSyncStatus('saving');
      try {
        const data = await sendCommand(type, payload);
        applyWorkspace(data.workspace);
        setSyncStatus('saved');
        return data.result || {};
      } catch (error) {
        setSyncStatus(error.status === 0 ? 'offline' : 'saved');
        throw error;
      } finally {
        inFlight.current -= 1;
      }
    },
    [applyWorkspace]
  );

  const refresh = useCallback(async () => {
    inFlight.current += 1;
    setSyncStatus('saving');
    try {
      const data = await fetchWorkspace();
      applyWorkspace(data.workspace);
      setSyncStatus('saved');
      return data.workspace;
    } catch (error) {
      setSyncStatus(error.status === 0 ? 'offline' : 'saved');
      throw error;
    } finally {
      inFlight.current -= 1;
    }
  }, [applyWorkspace]);

  useEffect(() => {
    if (typeof window === 'undefined' || !initialWorkspace?.updatedOnServerAt) return undefined;
    let stopped = false;
    const check = async () => {
      if (stopped || document.hidden || inFlight.current) return;
      try {
        const { revision: latest } = await fetchRevision();
        setSyncStatus((s) => (s === 'offline' ? 'saved' : s));
        if (latest && latest !== revision.current && !inFlight.current) await refresh();
        else setLastSyncedAt(new Date().toISOString());
      } catch (error) {
        if (error.status === 0) setSyncStatus('offline');
      }
    };
    const timer = setInterval(check, POLL_INTERVAL_MS);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [initialWorkspace?.updatedOnServerAt, refresh]);

  return { state, syncStatus, lastSyncedAt, run, refresh, applyWorkspace };
}
