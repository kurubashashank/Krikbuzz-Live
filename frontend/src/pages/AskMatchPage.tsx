import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Sparkles, Send, Bot, User as UserIcon, ArrowRight, Users, Mic, MicOff, Volume2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { speakText, startVoiceRecognition } from '../lib/voice';
import { useAppStore } from '../store/useAppStore';
import { MatchSwitcher } from '../components/MatchSwitcher';

interface PlayerChip {
  name: string;
  teamShortName: string;
  teamColor: string;
  subtitle: string;
}

interface QAItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  players?: PlayerChip[];
  showPlayersHub?: boolean;
}

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'Who has the highest score in T20?',
  'Who has the most wickets in ODI?',
  'Show all formats player records',
  'What is the current run rate?',
  'Who is bowling?',
];

export const AskMatchPage: React.FC = () => {
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const addToast = useAppStore((s) => s.addToast);
  const [question, setQuestion] = useState('');
  const [listening, setListening] = useState(false);
  const [history, setHistory] = useState<QAItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me anything about the live match, or ask about any player’s career stats and format records (T20, ODI, Test, All Formats).',
    },
  ]);

  const askMutation = useMutation({
    mutationFn: (payload: {
      question: string;
      previousQuestion?: string;
      previousAnswer?: string;
      timezoneOffsetMinutes?: number;
    }) =>
      apiRequest<{
        answer: string;
        players?: PlayerChip[];
        showPlayersHub?: boolean;
      }>(`/api/matches/${activeMatchId}/ask`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          text: data.answer,
          players: data.players,
          showPlayersHub: data.showPlayersHub,
        },
      ]);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Failed to query match assistant';
      addToast('error', msg);
      setHistory((prev) => [
        ...prev,
        { id: `${Date.now()}-err`, role: 'assistant', text: `Error: ${msg}` },
      ]);
    },
  });

  const submitQuestion = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || askMutation.isPending) return;
    const lastUserMsg = [...history].reverse().find((h) => h.role === 'user')?.text;
    const lastAsstMsg = [...history].reverse().find((h) => h.role === 'assistant')?.text;
    setHistory((prev) => [...prev, { id: `${Date.now()}-u`, role: 'user', text: trimmed }]);
    setQuestion('');
    askMutation.mutate({
      question: trimmed,
      previousQuestion: lastUserMsg,
      previousAnswer: lastAsstMsg,
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    });
  };

  return (
    <div className="space-y-5">
      <MatchSwitcher />
      <div>
        <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
          <Sparkles className="h-6 w-6 text-electric-400" />
          Ask the Match AI
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Zero-hallucination match assistant grounded in live MongoDB statistics & career records
        </p>
      </div>

      {/* Suggested Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={askMutation.isPending}
            onClick={() => submitQuestion(q)}
            className="rounded-full bg-navy-800/80 hover:bg-navy-700 border border-white/10 hover:border-electric-500/40 px-3 py-1.5 text-xs font-medium text-slate-200 transition"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Area */}
      <div className="glass-card rounded-2xl flex flex-col h-[500px]">
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {history.map((item) => (
            <div
              key={item.id}
              className={`flex items-start gap-3 ${
                item.role === 'user' ? 'flex-row-reverse' : ''
              }`}
            >
              <div
                className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                  item.role === 'user'
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'bg-electric-500/20 text-electric-400'
                }`}
              >
                {item.role === 'user' ? (
                  <UserIcon className="h-4 w-4" />
                ) : (
                  <Bot className="h-4 w-4" />
                )}
              </div>
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed border space-y-3 ${
                  item.role === 'user'
                    ? 'bg-sky-500/15 border-sky-500/30 text-white'
                    : 'bg-navy-900/80 border-white/10 text-slate-100'
                }`}
              >
                <div className="whitespace-pre-line">{item.text}</div>
                {item.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!speakText(item.text)) {
                        addToast('info', 'Speech synthesis is not supported in this browser');
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-electric-400 transition"
                    title="Read answer aloud"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Listen
                  </button>
                )}

                {item.players && item.players.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.players.map((pl) => (
                      <Link
                        key={pl.name}
                        to={`/players/${encodeURIComponent(pl.name)}`}
                        className="inline-flex items-center gap-2 rounded-xl bg-navy-950/80 hover:bg-navy-950 border border-white/15 hover:border-electric-500/50 px-3 py-1.5 text-xs transition"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: pl.teamColor }}
                        />
                        <span className="font-bold text-white">{pl.name}</span>
                        <span className="text-slate-400 font-mono">{pl.subtitle}</span>
                        <ArrowRight className="h-3 w-3 text-electric-400" />
                      </Link>
                    ))}
                  </div>
                )}

                {item.showPlayersHub && (
                  <div className="pt-1">
                    <Link
                      to="/players"
                      className="inline-flex items-center gap-2 rounded-xl bg-electric-500/15 hover:bg-electric-500/25 border border-electric-500/35 px-3 py-1.5 text-xs font-bold text-electric-400 transition"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Open All Players & Format Records
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          ))}
          {askMutation.isPending && (
            <div className="flex items-center gap-2 text-xs text-slate-400 pl-11">
              <span className="h-2 w-2 rounded-full bg-electric-500 animate-ping" />
              Analyzing live match stats...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="border-t border-white/10 p-3 sm:p-4 flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about live match, player career stats, or T20/ODI/Test records..."
            className="flex-1 rounded-xl bg-navy-900 border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-electric-500/60"
          />
          <button
            type="button"
            onClick={() => {
              if (listening) return;
              setListening(true);
              startVoiceRecognition({
                onTranscript: (text) => {
                  setQuestion(text);
                  submitQuestion(text);
                },
                onError: (msg) => addToast('error', msg),
                onEnd: () => setListening(false),
              });
            }}
            aria-label="Voice Ask"
            title="Speak your cricket question"
            className={`inline-flex items-center justify-center rounded-xl border p-2.5 transition ${
              listening
                ? 'bg-rose-500/20 border-rose-400 text-rose-300 animate-pulse'
                : 'bg-navy-900 border-white/10 text-slate-300 hover:text-electric-400'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="submit"
            disabled={askMutation.isPending || !question.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-electric-500 hover:bg-electric-400 disabled:opacity-50 text-navy-950 font-bold text-sm px-4 py-2.5 transition"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
};
