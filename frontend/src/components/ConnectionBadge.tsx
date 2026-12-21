import React from 'react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const ConnectionBadge: React.FC = () => {
  const wsStatus = useAppStore((s) => s.wsStatus);

  if (wsStatus === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-electric-500/15 border border-electric-500/30 px-2.5 py-1 text-xs font-semibold text-electric-400">
        <span className="h-2 w-2 rounded-full bg-electric-500 animate-pulse" />
        <Wifi className="h-3.5 w-3.5" />
        LIVE
      </span>
    );
  }

  if (wsStatus === 'connecting' || wsStatus === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-xs font-semibold text-amber-400">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        SYNCING
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-1 text-xs font-semibold text-rose-400">
      <WifiOff className="h-3.5 w-3.5" />
      OFFLINE
    </span>
  );
};
