import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { MatchSwitcher } from '../components/MatchSwitcher';
import { DemoLoginButton } from '../components/DemoLoginButton';
import { ChatMessageData } from '../types';

export const FanChatPage: React.FC = () => {
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const user = useAppStore((s) => s.user);
  const chatMessages = useAppStore((s) => s.chatMessages);
  const setChatHistory = useAppStore((s) => s.setChatHistory);
  const addToast = useAppStore((s) => s.addToast);

  const [text, setText] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['chat', activeMatchId],
    queryFn: () => apiRequest<{ messages: ChatMessageData[] }>(`/api/matches/${activeMatchId}/chat`),
  });

  useEffect(() => {
    if (data?.messages) {
      setChatHistory(data.messages);
    }
  }, [data, setChatHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  const sendMutation = useMutation({
    mutationFn: (messageText: string) =>
      apiRequest<{ message: ChatMessageData }>(`/api/matches/${activeMatchId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text: messageText }),
      }),
    onSuccess: () => {
      setText('');
      setInlineError(null);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Failed to send message';
      if (err instanceof ApiError && (err.status === 422 || err.status === 429)) {
        setInlineError(msg);
      }
      addToast('error', msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setInlineError(null);
    sendMutation.mutate(trimmed);
  };

  return (
    <div className="space-y-4">
      <MatchSwitcher />
      <div>
        <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
          <MessageSquare className="h-6 w-6 text-sky-400" />
          Live Fan Chat
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          AI-moderated match room • Max 5 messages per 10 seconds
        </p>
      </div>

      <div className="glass-card rounded-2xl flex flex-col h-[540px]">
        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {isLoading ? (
            <div className="space-y-3 animate-pulse">
              <div className="h-12 w-2/3 bg-navy-900 rounded-xl" />
              <div className="h-12 w-1/2 bg-navy-900 rounded-xl" />
            </div>
          ) : chatMessages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              No messages yet. Start the match conversation!
            </div>
          ) : (
            chatMessages.map((msg) => {
              const isMe = user && msg.userId === user._id;
              return (
                <div
                  key={msg._id}
                  className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 border ${
                      isMe
                        ? 'bg-electric-500/15 border-electric-500/30 text-white'
                        : 'bg-navy-900/80 border-white/10 text-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[11px] font-bold text-electric-400">
                        {msg.userName}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm break-words">{msg.text}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Inline Moderation / Rate Limit Feedback */}
        {inlineError && (
          <div className="mx-4 mb-2 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2 flex items-center gap-2 text-xs text-rose-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{inlineError}</span>
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-white/10 p-3 sm:p-4">
          {!user ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-slate-400">
              <span>Sign in to join the live fan chat.</span>
              <div className="flex flex-wrap items-center gap-3">
                <DemoLoginButton compact />
                <Link
                  to="/auth"
                  className="rounded-xl bg-electric-500 hover:bg-electric-400 text-navy-950 font-bold px-4 py-2 transition"
                >
                  Sign In
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
                placeholder="Cheer on your team..."
                className="flex-1 rounded-xl bg-navy-900 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-electric-500/60"
              />
              <button
                type="submit"
                disabled={!text.trim() || sendMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-electric-500 hover:bg-electric-400 disabled:opacity-40 text-navy-950 font-bold text-sm px-4 py-2.5 transition"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
