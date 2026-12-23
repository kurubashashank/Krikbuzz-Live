import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trophy, Medal } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { MatchSwitcher } from '../components/MatchSwitcher';
import { LeaderboardEntry } from '../types';

export const LeaderboardPage: React.FC = () => {
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const user = useAppStore((s) => s.user);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['leaderboard', activeMatchId],
    queryFn: () =>
      apiRequest<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${activeMatchId}/leaderboard`),
    refetchInterval: 5000,
  });

  return (
    <div className="space-y-6">
      <MatchSwitcher />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2.5">
            <Trophy className="h-6 w-6 text-amber-400" />
            Live Leaderboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Rankings update automatically as overs complete
          </p>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5">
        {isLoading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 bg-navy-900 rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <p className="text-sm text-rose-400 py-6 text-center">Failed to load leaderboard.</p>
        ) : !data?.leaderboard || data.leaderboard.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Medal className="h-10 w-10 text-slate-500 mx-auto" />
            <p className="text-sm text-slate-400">
              No predictions on the leaderboard yet. Submit a prediction to claim #1!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="pb-3 font-medium">Rank</th>
                  <th className="pb-3 font-medium">Fan</th>
                  <th className="pb-3 font-medium text-right">Correct</th>
                  <th className="pb-3 font-medium text-right">Total Picks</th>
                  <th className="pb-3 font-medium text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.leaderboard.map((row) => {
                  const isMe = user && row.userId === user._id;
                  return (
                    <tr
                      key={row.userId}
                      className={
                        isMe
                          ? 'bg-electric-500/10 text-white font-semibold'
                          : 'text-slate-200 hover:bg-white/[0.02]'
                      }
                    >
                      <td className="py-3 font-mono font-bold text-amber-400">#{row.rank}</td>
                      <td className="py-3">
                        {row.name}
                        {isMe && (
                          <span className="ml-2 rounded bg-electric-500/20 px-1.5 py-0.5 text-[10px] font-bold text-electric-400">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right font-mono">{row.correctPredictions}</td>
                      <td className="py-3 text-right font-mono text-slate-400">
                        {row.totalPredictions}
                      </td>
                      <td className="py-3 text-right font-mono font-extrabold text-electric-400">
                        {row.totalPoints}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
