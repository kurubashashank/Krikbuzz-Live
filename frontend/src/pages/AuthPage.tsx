import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { AuthUser } from '../types';
import { Logo } from '../components/Logo';
import { DemoLoginButton } from '../components/DemoLoginButton';

interface AuthResponse {
  token: string;
  user: AuthUser;
}

export const AuthPage: React.FC = () => {
  const navigate = useNavigate();
  const setAuth = useAppStore((s) => s.setAuth);
  const addToast = useAppStore((s) => s.addToast);

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authMutation = useMutation({
    mutationFn: () => {
      if (mode === 'signup') {
        return apiRequest<AuthResponse>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ name, email, password }),
        });
      }
      return apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    },
    onSuccess: (data) => {
      setAuth(data.token, data.user);
      addToast('success', `Welcome, ${data.user.name}!`);
      navigate('/');
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setErrorMsg(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    authMutation.mutate();
  };

  return (
    <div className="max-w-md mx-auto py-8">
      <div className="glass-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-navy-900 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mode === 'login' ? 'bg-electric-500 text-navy-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
            }}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mode === 'signup' ? 'bg-electric-500 text-navy-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Cricket Fan"
                className="w-full rounded-xl bg-navy-900 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-electric-500/60"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@example.com"
              className="w-full rounded-xl bg-navy-900 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-electric-500/60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl bg-navy-900 border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-electric-500/60"
            />
          </div>

          <button
            type="submit"
            disabled={authMutation.isPending}
            className="w-full rounded-xl bg-electric-500 hover:bg-electric-400 disabled:opacity-50 text-navy-950 font-bold text-sm py-3 transition"
          >
            {authMutation.isPending
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : 'Join Krikbuzz Live'}
          </button>
        </form>

        <div className="pt-2 border-t border-white/10">
          <DemoLoginButton onSuccess={() => navigate('/')} />
        </div>
      </div>
    </div>
  );
};
