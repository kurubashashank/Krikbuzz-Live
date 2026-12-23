import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Sparkles, Send, Bot, User as UserIcon } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { MatchSwitcher } from '../components/MatchSwitcher';

interface QAItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'Who is bowling?',
  'What is the current partnership?',
  'How many boundaries have been scored?',
  'What happened in the last over?',
];

export const AskMatchPage: React.FC = () => {
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const addToast = useAppStore((s) => s.addToast);
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<QAItem[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me anything about the live match! All answers are strictly grounded in verified ball-by-ball database records.',
    },
  ]);

  const askMutation = useMutation({
    mutationFn: (q: string) =>
      apiRequest<{ answer: string }>(`/api/matches/${activeMatchId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      }),
    onSuccess: (data) => {
      setHistory((prev) => [
        ...prev,
        { id: `${Date.now()}-a`, role: 'assistant', text: data.answer },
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
    setHistory((prev) => [...prev, { id: `${Date.now()}-u`, role: 'user', text: trimmed }]);
    setQuestion('');
    askMutation.mutate(trimmed);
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
          Zero-hallucination match assistant grounded in live MongoDB statistics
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
      <div className="glass-card rounded-2xl flex flex-col h-[480px]">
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
                className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed border ${
                  item.role === 'user'
                    ? 'bg-sky-500/15 border-sky-500/30 text-white'
                    : 'bg-navy-900/80 border-white/10 text-slate-100'
                }`}
              >
                {item.text}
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
            placeholder="Ask about top scorer, run rate, partnerships..."
            className="flex-1 rounded-xl bg-navy-900 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-electric-500/60"
          />
          <button
            type="submit"
            disabled={!question.trim() || askMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-electric-500 hover:bg-electric-400 disabled:opacity-40 text-navy-950 font-bold text-sm px-4 py-2.5 transition"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
};
