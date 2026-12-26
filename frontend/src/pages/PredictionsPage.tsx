import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, CheckCircle2, Target, Clock } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { MatchSwitcher } from '../components/MatchSwitcher';
import { DemoLoginButton } from '../components/DemoLoginButton';
import { PredictionBucket, PredictionData } from '../types';

const BUCKETS: Array<{ value: PredictionBucket; label: string; desc: string }> = [
  { value: '0-5', label: '0–5 Runs', desc: 'Tight bowling or wicket over' },
  { value: '6-10', label: '6–10 Runs', desc: 'Balanced singles & a boundary' },
  { value: '11+', label: '11+ Runs', desc: 'Big hitting & boundaries' },
];

export const PredictionsPage: React.FC = () => {
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const match = useAppStore((s) => s.match);
  const user = useAppStore((s) => s.user);
  const addToast = useAppStore((s) => s.addToast);
  const queryClient = useQueryClient();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null);

  const nextOver = match ? match.currentOver + 1 : 1;
  const isFinalOver = Boolean(match && match.currentOver >= match.totalOvers - 1);
  const isOverAvailable = Boolean(match && match.status === 'live' && nextOver < match.totalOvers);

  const { data: predData, isLoading } = useQuery({
    queryKey: ['predictions', activeMatchId, user?._id],
    queryFn: () =>
      apiRequest<{ predictions: PredictionData[] }>(`/api/matches/${activeMatchId}/predictions`),
    enabled: Boolean(user),
    refetchInterval: 5000,
  });

  const existingForNextOver = predData?.predictions.find(
    (p) => match && p.innings === match.innings && p.over === nextOver
  );

  const submitMutation = useMutation({
    mutationFn: (bucket: PredictionBucket) =>
      apiRequest<{ prediction: PredictionData }>(`/api/matches/${activeMatchId}/predictions`, {
        method: 'POST',
        body: JSON.stringify({
          innings: match?.innings || 1,
          over: nextOver,
          bucket,
        }),
      }),
    onSuccess: () => {
      addToast('success', `Prediction locked in for Over ${nextOver + 1}!`);
      setSelectedBucket(null);
      void queryClient.invalidateQueries({ queryKey: ['predictions', activeMatchId] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard', activeMatchId] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
    onError: (err) => {
      addToast('error', err instanceof Error ? err.message : 'Failed to submit prediction');
    },
  });

  const ballsRemainingInCurrentOver = match ? 6 - (match.legalBalls % 6) : 6;

  return (
    <div className="space-y-6">
      <MatchSwitcher />
      <div>
        <h1 className="text-2xl font-extrabold text-white">Over-by-Over Predictions</h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Exact bucket: <span className="text-electric-400 font-semibold">10 pts</span> • Adjacent
          bucket: <span className="text-sky-400 font-semibold">3 pts</span>
        </p>
      </div>

      {!user ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-3">
          <Target className="h-10 w-10 text-electric-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">Sign in to Play Predictions</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Create a free fan account to predict runs for upcoming overs and climb the live
            leaderboard.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <Link
              to="/auth"
              className="inline-flex items-center justify-center rounded-xl bg-electric-500 hover:bg-electric-400 text-navy-950 font-bold text-sm px-5 py-2.5 transition"
            >
              Sign In / Sign Up
            </Link>
            <DemoLoginButton compact />
          </div>
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-electric-400">
                {match?.status !== 'live'
                  ? `Innings ${match?.innings || 1} • ${
                      match?.status === 'innings_break' ? 'Innings Break' : 'Match Completed'
                    }`
                  : isFinalOver
                  ? `Innings ${match.innings} • Final Over (${match.totalOvers}/${match.totalOvers})`
                  : `Innings ${match?.innings || 1} • Upcoming Over ${nextOver + 1}`}
              </span>
              <h2 className="text-lg font-bold text-white mt-0.5">
                {match?.status !== 'live'
                  ? 'Waiting for next innings to begin'
                  : isFinalOver
                  ? match?.innings === 1
                    ? 'Final over of Innings 1 in progress'
                    : 'Final over of the match in progress'
                  : `How many runs will be scored in Over ${nextOver + 1}?`}
              </h2>
            </div>
            {isOverAvailable && (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 border border-white/10 px-3 py-1.5 text-xs font-mono text-electric-400">
                <Clock className="h-3.5 w-3.5" />
                Locks in {ballsRemainingInCurrentOver} ball(s)
              </div>
            )}
          </div>

          {!isOverAvailable ? (
            <div className="rounded-xl bg-navy-900/70 border border-white/10 p-4 flex items-center gap-3 text-sm text-slate-300">
              <Lock className="h-4 w-4 text-electric-400 shrink-0" />
              {isFinalOver && match?.status === 'live'
                ? match.innings === 1
                  ? 'Predictions for Innings 2 Over 1 will open as soon as the 2nd innings begins.'
                  : 'This is the final over of the match. Predictions will reopen for the next match cycle.'
                : 'Predictions are paused during innings break or match completion.'}
            </div>
          ) : existingForNextOver ? (
            <div className="rounded-xl bg-electric-500/10 border border-electric-500/30 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-electric-400 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-white">
                    Prediction Confirmed: {existingForNextOver.bucket} runs
                  </div>
                  <div className="text-xs text-slate-300">
                    Locked for Over {nextOver + 1}. Points will be awarded automatically when the
                    over finishes.
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {BUCKETS.map((b) => {
                  const active = selectedBucket === b.value;
                  return (
                    <button
                      key={b.value}
                      type="button"
                      onClick={() => setSelectedBucket(b.value)}
                      className={`text-left rounded-2xl p-4 border transition-all duration-150 ${
                        active
                          ? 'bg-electric-500/15 border-electric-500 scale-[1.02] shadow-lg shadow-electric-500/10'
                          : 'bg-navy-900/70 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="text-lg font-extrabold text-white font-mono">{b.label}</div>
                      <div className="text-xs text-slate-400 mt-1">{b.desc}</div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={!selectedBucket || submitMutation.isPending}
                onClick={() => selectedBucket && submitMutation.mutate(selectedBucket)}
                className="w-full sm:w-auto rounded-xl bg-electric-500 hover:bg-electric-400 disabled:opacity-40 text-navy-950 font-bold text-sm px-6 py-3 transition"
              >
                {submitMutation.isPending ? 'Submitting...' : 'Lock In Prediction'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Personal Prediction History */}
      {user && (
        <div className="glass-card rounded-2xl p-5">
          <h2 className="text-base font-bold text-white mb-4">Your Prediction History</h2>
          {isLoading ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-10 bg-navy-900 rounded-xl" />
              <div className="h-10 bg-navy-900 rounded-xl" />
            </div>
          ) : !predData?.predictions || predData.predictions.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              You haven&apos;t made any predictions yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="pb-2">Innings</th>
                    <th className="pb-2">Over</th>
                    <th className="pb-2">Pick</th>
                    <th className="pb-2">Actual</th>
                    <th className="pb-2 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {predData.predictions.map((p) => (
                    <tr key={p._id} className="text-slate-200">
                      <td className="py-2.5">Inn {p.innings}</td>
                      <td className="py-2.5 font-mono">Over {p.over + 1}</td>
                      <td className="py-2.5 font-mono font-bold text-white">{p.bucket}</td>
                      <td className="py-2.5 font-mono text-slate-300">
                        {p.actualRuns !== null ? `${p.actualRuns} runs` : 'Pending'}
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold">
                        {p.status === 'scored' ? (
                          <span
                            className={
                              p.points === 10
                                ? 'text-electric-400'
                                : p.points === 3
                                ? 'text-sky-400'
                                : 'text-slate-500'
                            }
                          >
                            +{p.points}
                          </span>
                        ) : (
                          <span className="text-electric-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
