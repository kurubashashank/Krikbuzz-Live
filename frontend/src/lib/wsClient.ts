import { useAppStore } from '../store/useAppStore';
import { BallData, ChatMessageData, MatchData } from '../types';

function getWsBaseUrl(): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return configured.replace(/\/$/, '');
  const api = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:4000';
  return api.replace(/^http/, 'ws').replace(/\/$/, '');
}

class MatchWsClient {
  private ws: WebSocket | null = null;
  private matchId = 'demo';
  private retryCount = 0;
  private retryTimer: number | null = null;
  private stopped = false;

  public connect(matchId = 'demo'): void {
    this.matchId = matchId;
    this.stopped = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.stopped) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const store = useAppStore.getState();
    store.setWsStatus(this.retryCount > 0 ? 'reconnecting' : 'connecting');

    const since = store.lastProcessedSeq;
    const url = `${getWsBaseUrl()}/ws?matchId=${encodeURIComponent(this.matchId)}&since=${since}`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.retryCount = 0;
      useAppStore.getState().setWsStatus('connected');
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as {
          type: string;
          seq?: number;
          data?: unknown;
          messageId?: string;
          matchId?: string;
          announcementBanner?: string;
          maintenanceBanner?: string;
          message?: string;
          subType?: string;
          title?: string;
          userId?: string;
          over?: number;
          points?: number;
          actualRuns?: number;
        };

        if (msg.type === 'ball' && typeof msg.seq === 'number' && msg.data) {
          const payload = msg.data as Omit<BallData, 'seq'>;
          useAppStore.getState().appendLiveBall({ ...payload, seq: msg.seq });
          if (payload.wicket) {
            const m = useAppStore.getState().match;
            const scoreStr = m ? `${m.currentScore}/${m.currentWickets}` : '';
            useAppStore.getState().pushNotification({
              category: 'wickets',
              title: 'Wicket!',
              body: `Wicket! ${payload.batsman} out${scoreStr ? ` — ${scoreStr}` : ''}`,
              matchId: this.matchId,
              route: '/live',
            });
          }
        } else if (msg.type === 'commentary' && typeof msg.seq === 'number' && msg.data) {
          const { commentary } = msg.data as { commentary: string };
          useAppStore.getState().updateBallCommentary(msg.seq, commentary);
        } else if (msg.type === 'match_update' && msg.data) {
          useAppStore.getState().setMatch(msg.data as MatchData);
        } else if (msg.type === 'chat' && msg.data) {
          useAppStore.getState().appendChatMessage(msg.data as ChatMessageData);
        } else if (msg.type === 'chat_deleted' && typeof msg.messageId === 'string') {
          const mid = msg.messageId;
          useAppStore.setState((s) => ({
            chatMessages: s.chatMessages.filter((c) => c._id !== mid),
          }));
        } else if (msg.type === 'chat_cleared') {
          useAppStore.getState().setChatHistory([]);
        } else if (msg.type === 'match_created' && msg.data) {
          useAppStore.getState().upsertMatch(msg.data as MatchData);
        } else if (msg.type === 'match_deleted' && typeof msg.matchId === 'string') {
          useAppStore.getState().removeMatch(msg.matchId);
        } else if (msg.type === 'announcement' || msg.type === 'settings_updated') {
          useAppStore.getState().setBanners({
            announcementBanner: msg.announcementBanner,
            maintenanceBanner: msg.maintenanceBanner,
          });
          if (msg.type === 'announcement' && msg.announcementBanner) {
            useAppStore.getState().pushNotification({
              category: 'announcements',
              title: 'Admin Announcement',
              body: msg.announcementBanner,
              route: '/',
            });
          }
        } else if (msg.type === 'match_alert' && msg.message) {
          const titleMap: Record<string, string> = {
            match_start: 'Match Starting',
            toss_result: 'Toss Result',
            innings_break: 'Innings Break',
            match_result: 'Match Result',
          };
          useAppStore.getState().pushNotification({
            category: 'matchAlerts',
            title: titleMap[msg.subType || ''] || 'Match Update',
            body: msg.message,
            matchId: msg.matchId,
            route: '/live',
          });
        } else if (msg.type === 'prediction_scored') {
          const currentUser = useAppStore.getState().user;
          if (currentUser && msg.userId === currentUser._id) {
            useAppStore.getState().pushNotification({
              category: 'predictionResults',
              title: `Prediction Scored: +${msg.points ?? 0} pts`,
              body: `Over ${(msg.over ?? 0) + 1} finished (${msg.actualRuns ?? 0} runs).`,
              matchId: msg.matchId,
              route: '/predictions',
            });
          }
        } else if (msg.type === 'wicket_alert') {
          const text = msg.message || 'Wicket alert!';
          useAppStore.getState().addToast('info', text);
          useAppStore.getState().pushNotification({
            category: 'wickets',
            title: 'Wicket Alert!',
            body: text,
            matchId: msg.matchId,
            route: '/live',
          });
        } else if (msg.type === 'match_reset') {
          useAppStore.getState().resetMatchCycle();
        }
      } catch {
        // Ignore malformed payloads
      }
    };

    socket.onclose = () => {
      this.ws = null;
      if (this.stopped) {
        useAppStore.getState().setWsStatus('disconnected');
        return;
      }
      this.scheduleReconnect();
    };

    socket.onerror = () => {
      socket.close();
    };
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    useAppStore.getState().setWsStatus('reconnecting');
    const delay = Math.min(15000, 1000 * Math.pow(2, this.retryCount));
    this.retryCount += 1;

    if (this.retryTimer) window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => {
      this.openSocket();
    }, delay);
  }

  public disconnect(): void {
    this.stopped = true;
    if (this.retryTimer) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    useAppStore.getState().setWsStatus('disconnected');
  }
}

export const matchWsClient = new MatchWsClient();
