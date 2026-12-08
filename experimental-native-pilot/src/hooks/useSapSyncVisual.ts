import { useEffect, useState } from 'react';
import { getConnectionProviderName, isSapByDesignProvider } from '../utils/sapIntegration';

type SapSyncStatus = 'idle' | 'running' | 'success' | 'error';

type SapSyncVisualState = {
  status: SapSyncStatus;
  progress: number;
  message: string;
};

export function useSapSyncVisual(
  savedIntegrations: any[],
  pollStatus?: () => Promise<void> | void
) {
  const [sapSyncVisual, setSapSyncVisual] = useState<SapSyncVisualState>({
    status: 'idle',
    progress: 0,
    message: '',
  });

  useEffect(() => {
    const sapConnections = savedIntegrations.filter((conn: any) =>
      isSapByDesignProvider(getConnectionProviderName(conn))
    );

    const toTimestamp = (value: any) => {
      const parsed = value ? Date.parse(String(value)) : NaN;
      return Number.isFinite(parsed) ? parsed : 0;
    };

    const latestSapConnection = sapConnections
      .sort((a: any, b: any) => {
        const aSync = toTimestamp(a?.syncUpdatedAt);
        const bSync = toTimestamp(b?.syncUpdatedAt);
        if (aSync !== bSync) return bSync - aSync;

        const aConnected = toTimestamp(a?.connected_at || a?.connectedAt);
        const bConnected = toTimestamp(b?.connected_at || b?.connectedAt);
        return bConnected - aConnected;
      })[0];

    if (!latestSapConnection) {
      setSapSyncVisual({ status: 'idle', progress: 0, message: '' });
      return;
    }

    const statusRaw = String(latestSapConnection.syncStatus || '').toLowerCase();
    const status: SapSyncStatus =
      statusRaw === 'running' || statusRaw === 'success' || statusRaw === 'error'
        ? (statusRaw as Exclude<SapSyncStatus, 'idle'>)
        : 'idle';

    if (status === 'idle') {
      setSapSyncVisual({ status: 'idle', progress: 0, message: '' });
      return;
    }

    const parsedProgress = Number(latestSapConnection.syncProgress);
    const progress = status === 'running'
      ? 0
      : (Number.isFinite(parsedProgress) ? Math.max(0, Math.min(100, parsedProgress)) : 100);

    const message = String(latestSapConnection.syncMessage || '').trim() ||
      (status === 'running' ? 'Sync running in background...' : (status === 'success' ? 'Sync completed.' : 'Sync failed.'));

    setSapSyncVisual({ status, progress, message });
  }, [savedIntegrations]);

  useEffect(() => {
    if (sapSyncVisual.status !== 'running' || !pollStatus) return;

    let cancelled = false;
    const poll = async () => {
      try {
        await pollStatus();
      } catch {
        // ignore polling errors; next tick will retry
      }
    };

    void poll();
    const id = setInterval(() => {
      if (cancelled) return;
      void poll();
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [sapSyncVisual.status, pollStatus]);

  const startSapSyncVisualProgress = (message: string) => {
    setSapSyncVisual({ status: 'running', progress: 0, message });
  };

  const completeSapSyncVisualProgress = (ok: boolean, message: string) => {
    setSapSyncVisual({
      status: ok ? 'success' : 'error',
      progress: 100,
      message,
    });
  };

  return {
    sapSyncVisual,
    setSapSyncVisual,
    startSapSyncVisualProgress,
    completeSapSyncVisualProgress,
  };
}