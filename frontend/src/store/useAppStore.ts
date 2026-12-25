import { create } from 'zustand';
import { AuthUser, BallData, ChatMessageData, MatchData, WsStatus } from '../types';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppState {
  token: string | null;
  user: AuthUser | null;
  activeMatchId: string;
  allMatches: MatchData[];
  match: MatchData | null;
  balls: BallData[];
  lastProcessedSeq: number;
  seenSeqs: Set<number>;
  wsStatus: WsStatus;
  chatMessages: ChatMessageData[];
  toasts: ToastItem[];

  setAuth: (token: string, user: AuthUser) => void;
  logout: () => void;
  setActiveMatchId: (matchId: string) => void;
  setAllMatches: (matches: MatchData[]) => void;
  setMatch: (match: MatchData) => void;
  setBallsInitial: (balls: BallData[]) => void;
  appendLiveBall: (ball: BallData) => void;
  updateBallCommentary: (seq: number, commentary: string) => void;
  resetMatchCycle: () => void;
  setWsStatus: (status: WsStatus) => void;
  setChatHistory: (messages: ChatMessageData[]) => void;
  appendChatMessage: (message: ChatMessageData) => void;
  addToast: (type: ToastItem['type'], message: string) => void;
  removeToast: (id: string) => void;
}

const STORAGE_TOKEN_KEY = 'krikbuzz_token';
const STORAGE_USER_KEY = 'krikbuzz_user';

function loadInitialAuth(): { token: string | null; user: AuthUser | null } {
  try {
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    const rawUser = localStorage.getItem(STORAGE_USER_KEY);
    if (token && rawUser) {
      return { token, user: JSON.parse(rawUser) as AuthUser };
    }
  } catch {
    // Ignore storage errors
  }
  return { token: null, user: null };
}

const initialAuth = loadInitialAuth();

export const useAppStore = create<AppState>((set, get) => ({
  token: initialAuth.token,
  user: initialAuth.user,
  activeMatchId: 'demo',
  allMatches: [],
  match: null,
  balls: [],
  lastProcessedSeq: 0,
  seenSeqs: new Set<number>(),
  wsStatus: 'disconnected',
  chatMessages: [],
  toasts: [],

  setActiveMatchId: (matchId) => {
    const { activeMatchId, allMatches } = get();
    if (activeMatchId === matchId) return;
    const found = allMatches.find((m) => m.matchId === matchId) || null;
    set({
      activeMatchId: matchId,
      match: found,
      balls: [],
      seenSeqs: new Set<number>(),
      lastProcessedSeq: 0,
      chatMessages: [],
    });
  },

  setAllMatches: (allMatches) => {
    const { activeMatchId } = get();
    const active = allMatches.find((m) => m.matchId === activeMatchId);
    set((state) => ({
      allMatches,
      match: active || state.match,
    }));
  },

  setAuth: (token, user) => {
    try {
      localStorage.setItem(STORAGE_TOKEN_KEY, token);
      localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
    } catch {
      // Ignore
    }
    set({ token, user });
  },

  logout: () => {
    try {
      localStorage.removeItem(STORAGE_TOKEN_KEY);
      localStorage.removeItem(STORAGE_USER_KEY);
    } catch {
      // Ignore
    }
    set({ token: null, user: null });
  },

  setMatch: (match) =>
    set((state) => ({
      match,
      allMatches: state.allMatches.map((m) => (m.matchId === match.matchId ? { ...m, ...match } : m)),
    })),

  setBallsInitial: (incoming) => {
    const seen = new Set<number>();
    let maxSeq = get().lastProcessedSeq;
    const sorted = [...incoming].sort((a, b) => a.seq - b.seq);
    for (const b of sorted) {
      seen.add(b.seq);
      if (b.seq > maxSeq) maxSeq = b.seq;
    }
    set({
      balls: sorted.slice(-150),
      seenSeqs: seen,
      lastProcessedSeq: maxSeq,
    });
  },

  appendLiveBall: (ball) => {
    const { seenSeqs, balls, lastProcessedSeq } = get();
    if (seenSeqs.has(ball.seq)) return;

    const nextSeen = new Set(seenSeqs);
    nextSeen.add(ball.seq);
    const nextBalls = [...balls, ball].slice(-150);
    set({
      balls: nextBalls,
      seenSeqs: nextSeen,
      lastProcessedSeq: Math.max(lastProcessedSeq, ball.seq),
    });
  },

  updateBallCommentary: (seq, commentary) => {
    set((state) => ({
      balls: state.balls.map((b) => (b.seq === seq ? { ...b, commentary } : b)),
    }));
  },

  resetMatchCycle: () => {
    set({
      balls: [],
      seenSeqs: new Set<number>(),
    });
  },

  setWsStatus: (wsStatus) => set({ wsStatus }),

  setChatHistory: (chatMessages) => set({ chatMessages }),

  appendChatMessage: (msg) => {
    set((state) => {
      if (state.chatMessages.some((m) => m._id === msg._id)) return state;
      return { chatMessages: [...state.chatMessages, msg].slice(-100) };
    });
  },

  addToast: (type, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { id, type, message }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 4000);
  },

  removeToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },
}));
