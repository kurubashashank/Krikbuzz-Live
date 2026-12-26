import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Sparkles, X, Send, ArrowRight, Maximize2, Mic, MicOff, Volume2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { speakText, startVoiceRecognition } from '../lib/voice';
import { useAppStore } from '../store/useAppStore';

interface PlayerChip {
  name: string;
  teamShortName: string;
  teamColor: string;
  subtitle?: string;
}

interface BubbleMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  players?: PlayerChip[];
}

const QUICK_PROMPTS = [
  'What are the live matches today?',
  'Who is the top scorer?',
  'Show the T20 points table',
  'What is LBW?',
];

export const AskMatchBubble: React.FC = () => {
  const location = useLocation();
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const addToast = useAppStore((s) => s.addToast);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<BubbleMessage[]>([
    {
      id: 'init',
      role: 'assistant',
      text: 'Hi! Ask me about live matches, scores, players, standings, awards, or cricket rules.',
    },
  ]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const askMutation = useMutation({
    mutationFn: (payload: {
      question: string;
      previousQuestion?: string;
      previousAnswer?: string;
      timezoneOffsetMinutes: number;
    }) =>
      apiRequest<{ answer: string; players?: PlayerChip[] }>(
        `/api/matches/${activeMatchId}/ask`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    onSuccess: (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          text: data.answer,
          players: data.players,
        },
      ]);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Unable to reach Ask Match AI';
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-err`, role: 'assistant', text: msg },
      ]);
    },
  });

  // Do not show floating bubble on dedicated /ask or /chat (prevents overlapping chat Send button on mobile)
  if (location.pathname === '/ask' || location.pathname === '/chat') return null;

  const sendQuestion = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || askMutation.isPending) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.text;
    const lastBot = [...messages].reverse().find((m) => m.role === 'assistant')?.text;
    setMessages((prev) => [...prev, { id: `${Date.now()}-u`, role: 'user', text: trimmed }]);
    setInput('');
    askMutation.mutate({
      question: trimmed,
      previousQuestion: lastUser,
      previousAnswer: lastBot,
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    });
  };

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-40 flex flex-col items-end gap-3">
      {/* Floating Mini Chat Window (WhatsApp / Meta AI style) */}
      {open && (
        <div
          role="dialog"
          aria-label="Ask Match AI Assistant"
          data-lenis-prevent
          onWheel={(e) => e.stopPropagation()}
          className="w-[calc(100vw-2rem)] sm:w-[370px] h-[460px] max-h-[calc(100vh-8rem)] rounded-2xl bg-navy-950/95 backdrop-blur-xl border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden overscroll-contain"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-navy-900/80">
            <div className="flex items-center gap-2.5">
              <span
                className="h-7 w-7 rounded-full p-[2px] flex items-center justify-center shrink-0"
                style={{
                  background: 'conic-gradient(from 135deg, #22d3ee, #3b82f6, #10b981, #22d3ee)',
                }}
              >
                <span className="h-full w-full rounded-full bg-navy-950 flex items-center justify-center">
                  <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                </span>
              </span>
              <div>
                <div className="text-xs font-extrabold text-white leading-tight">Ask Match AI</div>
                <div className="text-[10px] text-emerald-400 font-semibold">Live Cricket Intelligence</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Link
                to="/ask"
                onClick={() => setOpen(false)}
                title="Open full Ask Match page"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                aria-label="Close Ask Match"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            data-lenis-prevent
            onWheel={(e) => e.stopPropagation()}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-sky-600/30 border border-sky-400/30 text-white rounded-br-sm'
                      : 'bg-navy-900/90 border border-white/10 text-slate-100 rounded-bl-sm'
                  }`}
                >
                  <div>{m.text}</div>
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!speakText(m.text)) {
                          addToast('info', 'Speech synthesis is not supported in this browser');
                        }
                      }}
                      className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-cyan-300 transition"
                      title="Read answer aloud"
                    >
                      <Volume2 className="h-3 w-3" />
                      Listen
                    </button>
                  )}
                  {m.players && m.players.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {m.players.map((pl, idx) => (
                        <Link
                          key={`${pl.name}-${idx}`}
                          to={`/players/${encodeURIComponent(pl.name)}`}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1 rounded-md bg-white/10 hover:bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white transition"
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: pl.teamColor }}
                          />
                          {pl.name}
                          <ArrowRight className="h-2.5 w-2.5 text-slate-300" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {askMutation.isPending && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm bg-navy-900/90 border border-white/10 px-3.5 py-2 text-xs text-slate-400">
                  Thinking…
                </div>
              </div>
            )}
          </div>

          {/* Quick Prompts */}
          <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => sendQuestion(qp)}
                className="shrink-0 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 px-2.5 py-1 text-[10px] font-semibold text-slate-300 hover:text-white transition"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-2.5 border-t border-white/10 bg-navy-900/70 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Ask Match AI..."
              className="flex-1 rounded-full bg-navy-950/90 border border-white/15 focus:border-cyan-400/60 px-3.5 py-2 text-xs text-white placeholder-slate-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (listening) return;
                setListening(true);
                startVoiceRecognition({
                  onTranscript: (text) => {
                    setInput(text);
                    sendQuestion(text);
                  },
                  onError: (msg) => addToast('error', msg),
                  onEnd: () => setListening(false),
                });
              }}
              aria-label="Voice Ask"
              title="Speak your cricket question"
              className={`h-8 w-8 rounded-full border flex items-center justify-center transition shrink-0 ${
                listening
                  ? 'bg-rose-500/25 border-rose-400 text-rose-300 animate-pulse'
                  : 'bg-navy-950/90 border-white/15 text-slate-300 hover:text-cyan-300'
              }`}
            >
              {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
            <button
              type="submit"
              disabled={!input.trim() || askMutation.isPending}
              aria-label="Send question"
              className="h-8 w-8 rounded-full bg-electric-500 hover:bg-electric-400 disabled:opacity-40 text-navy-950 flex items-center justify-center transition shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* WhatsApp Meta AI-style Floating Ring Bubble */}
      <button
        type="button"
        aria-label={open ? 'Close Ask Match AI' : 'Open Ask Match AI'}
        onClick={() => setOpen((v) => !v)}
        className="group relative h-14 w-14 rounded-full p-[3px] shadow-[0_10px_30px_rgba(0,0,0,0.75)] hover:scale-105 active:scale-95 transition-transform focus:outline-none"
        style={{
          background: 'conic-gradient(from 135deg, #22d3ee, #3b82f6, #10b981, #22d3ee)',
        }}
      >
        <span className="h-full w-full rounded-full bg-navy-950 flex items-center justify-center">
          {open ? (
            <X className="h-5 w-5 text-white" />
          ) : (
            <Sparkles className="h-6 w-6 text-cyan-300 group-hover:text-emerald-300 transition-colors" />
          )}
        </span>
      </button>
    </div>
  );
};
