import React from 'react';
import { useMutation } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { AuthUser } from '../types';

export const DEMO_LOGIN_CREDENTIALS = {
  email: 'demo@krikbuzz.live',
  password: 'demo1234',
} as const;

interface AuthResponse {
  token: string;
  user: AuthUser;
}

interface DemoLoginButtonProps {
  onSuccess?: () => void;
  className?: string;
  compact?: boolean;
}

export const DemoLoginButton: React.FC<DemoLoginButtonProps> = ({
  onSuccess,
  className = '',
  compact = false,
}) => {
  const setAuth = useAppStore((s) => s.setAuth);
  const addToast = useAppStore((s) => s.addToast);

  const demoMutation = useMutation({
    mutationFn: () =>
      apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(DEMO_LOGIN_CREDENTIALS),
      }),
    onSuccess: (data) => {
      setAuth(data.token, data.user);
      addToast('success', `Signed in as ${data.user.name}!`);
      onSuccess?.();
    },
    onError: (err) => {
      addToast('error', err instanceof Error ? err.message : 'Demo login failed');
    },
  });

  return (
    <div className={`flex flex-col items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={() => demoMutation.mutate()}
        disabled={demoMutation.isPending}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-electric-500/40 bg-electric-500/15 hover:bg-electric-500/25 disabled:opacity-50 text-electric-300 font-bold transition ${
          compact ? 'px-3.5 py-2 text-xs' : 'w-full px-4 py-2.5 text-sm'
        }`}
      >
        <Sparkles className="h-4 w-4 shrink-0" />
        <span>{demoMutation.isPending ? 'Signing in...' : 'Try Demo Login'}</span>
      </button>
      <p className="text-[11px] text-slate-400 font-mono text-center">
        Demo: {DEMO_LOGIN_CREDENTIALS.email} / {DEMO_LOGIN_CREDENTIALS.password}
      </p>
    </div>
  );
};
