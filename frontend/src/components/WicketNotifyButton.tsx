import React, { useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';

export const WICKET_NOTIFY_STORAGE_KEY = 'krikbuzz_wicket_notify';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeWicketWebPush(matchId: string): Promise<void> {
  const keyRes = await apiRequest<{ enabled: boolean; publicKey: string | null }>(
    '/api/push/vapid-public-key'
  ).catch(() => ({ enabled: false, publicKey: null }));

  if (keyRes.enabled && keyRes.publicKey && 'serviceWorker' in navigator && 'PushManager' in window) {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyRes.publicKey) as unknown as BufferSource,
    });
    const json = sub.toJSON();
    if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
      await apiRequest('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          subscription: {
            endpoint: json.endpoint,
            keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
          },
          matchId: matchId || 'all',
        }),
      });
    }
  }
}

export const WicketNotifyButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const addToast = useAppStore((s) => s.addToast);
  const enabled = useAppStore((s) => s.notificationPrefs.wickets);
  const setNotificationPref = useAppStore((s) => s.setNotificationPref);
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    if (enabled) {
      setNotificationPref('wickets', false);
      addToast('info', 'Wicket notifications disabled');
      return;
    }

    setBusy(true);
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          await subscribeWicketWebPush(activeMatchId);
        } else {
          addToast('info', 'Browser push denied — in-app bell alerts enabled while tab is open.');
        }
      }
      setNotificationPref('wickets', true);
      addToast('success', 'Wicket alerts enabled!');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Could not enable notifications');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      disabled={busy}
      className={`inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition ${
        enabled
          ? 'bg-electric-500/20 border-electric-500/40 text-electric-300'
          : 'bg-navy-800/80 hover:bg-navy-700 border-white/10 text-slate-300'
      } ${compact ? 'px-2.5 py-1' : 'px-3 py-1.5'}`}
      title="Notify me on wickets"
    >
      {enabled ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
      <span className={compact ? 'hidden md:inline' : ''}>
        {enabled ? 'Wicket alerts on' : 'Notify me on wickets'}
      </span>
    </button>
  );
};
