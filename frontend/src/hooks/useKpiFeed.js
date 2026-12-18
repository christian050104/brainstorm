'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchKpi, pullKpiNow } from '@/lib/api/workspaceClient';

/** Snapshot KPI dibaca ulang tiap 2 menit; penarikan dari sumber sendiri terjadi di server (default tiap 60 menit). */
export const KPI_POLL_MS = 120_000;

export function useKpiFeed() {
  const [kpi, setKpi] = useState(null);
  const [error, setError] = useState('');
  const [pulling, setPulling] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await fetchKpi();
      setKpi(data);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    reload();
    const timer = setInterval(reload, KPI_POLL_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const pullNow = useCallback(async () => {
    setPulling(true);
    try {
      const data = await pullKpiNow();
      setKpi(data);
      setError('');
      return data.result;
    } finally {
      setPulling(false);
    }
  }, []);

  return { kpi, error, pulling, reload, pullNow };
}
