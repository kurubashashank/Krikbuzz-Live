import React, { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface InningsHighlight {
  label: 'Top Scorer' | 'Best Bowler' | 'Turning Point';
  value: string;
}

interface InningsSummaryData {
  matchId: string;
  title: string;
  innings: number;
  teamName: string;
  score: number;
  wickets: number;
  overs: string;
  isInningsComplete?: boolean;
  summaryText: string;
  highlights: [InningsHighlight, InningsHighlight, InningsHighlight];
  source: 'ai' | 'deterministic';
}

export const InningsSummaryCard: React.FC<{ matchId: string }> = ({ matchId }) => {
  const [summary, setSummary] = useState<InningsSummaryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ inningsSummary: InningsSummaryData }>(
        `/api/matches/${matchId}/innings-summary`
      );
      setSummary(res.inningsSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load innings summary');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-card rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-electric-400" />
            AI Innings Summary
          </h2>
          <p className="text-xs text-slate-400">
            3 data-grounded highlights (top scorer, best bowler, turning point)
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSummary()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-electric-500/15 hover:bg-electric-500/25 border border-electric-500/35 text-electric-300 text-xs font-bold px-3.5 py-2 transition disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          {summary ? 'Refresh innings summary' : 'View innings summary'}
        </button>
      </div>

      {error && <p className="text-xs text-rose-400">{error}</p>}

      {summary && (
        <div className="space-y-3 pt-1">
          <div className="rounded-xl bg-navy-900/70 border border-white/10 p-3.5 text-xs sm:text-sm text-slate-200">
            <div className="text-[11px] font-mono uppercase text-electric-400 mb-1">
              {summary.isInningsComplete ? 'Innings summary' : 'Innings summary so far'} • Innings{' '}
              {summary.innings} • {summary.teamName} ({summary.score}/{summary.wickets} in{' '}
              {summary.overs} ov)
            </div>
            <p>{summary.summaryText}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {summary.highlights.map((h) => (
              <div
                key={h.label}
                className="rounded-xl bg-navy-900/60 border border-white/10 p-3 space-y-1"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-electric-400">
                  {h.label}
                </div>
                <div className="text-xs text-slate-200 font-medium">{h.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
