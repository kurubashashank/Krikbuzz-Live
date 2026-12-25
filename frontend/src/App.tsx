import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Layout } from './components/Layout';
import { ToastContainer } from './components/ToastContainer';
import { apiRequest } from './lib/api';
import { matchWsClient } from './lib/wsClient';
import { getMatchTheme } from './lib/themeUtils';
import { useAppStore } from './store/useAppStore';
import { BallData, MatchData } from './types';
import { HomePage } from './pages/HomePage';
import { LiveMatchPage } from './pages/LiveMatchPage';
import { PredictionsPage } from './pages/PredictionsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { FanChatPage } from './pages/FanChatPage';
import { AskMatchPage } from './pages/AskMatchPage';
import { AuthPage } from './pages/AuthPage';
import { ProfilePage } from './pages/ProfilePage';
import { MatchDetailPage } from './pages/MatchDetailPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 3000,
    },
  },
});

const MatchStreamBootstrap: React.FC = () => {
  const activeMatchId = useAppStore((s) => s.activeMatchId);
  const match = useAppStore((s) => s.match);
  const setAllMatches = useAppStore((s) => s.setAllMatches);
  const setMatch = useAppStore((s) => s.setMatch);
  const setBallsInitial = useAppStore((s) => s.setBallsInitial);

  useEffect(() => {
    const theme = getMatchTheme(match);
    document.documentElement.style.setProperty('--accent-primary', theme.primary);
    document.documentElement.style.setProperty('--accent-secondary', theme.secondary);
    document.documentElement.style.setProperty('--ball-color', theme.ballColor);
  }, [match]);

  useEffect(() => {
    let active = true;

    async function loadMatches() {
      try {
        const matchesRes = await apiRequest<{ matches: MatchData[] }>('/api/matches');
        if (!active) return;
        setAllMatches(matchesRes.matches);
        const current =
          matchesRes.matches.find((m) => m.matchId === activeMatchId) || matchesRes.matches[0];
        if (current) setMatch(current);
      } catch {
        // Ignore transient errors
      }
    }

    async function bootstrap() {
      try {
        const [matchesRes, ballsRes] = await Promise.all([
          apiRequest<{ matches: MatchData[] }>('/api/matches'),
          apiRequest<{ balls: BallData[] }>(`/api/matches/${activeMatchId}/balls?since=0`),
        ]);
        if (!active) return;

        setAllMatches(matchesRes.matches);
        const current =
          matchesRes.matches.find((m) => m.matchId === activeMatchId) || matchesRes.matches[0];
        if (current) setMatch(current);
        if (ballsRes.balls) setBallsInitial(ballsRes.balls);
      } catch {
        // Will retry via WebSocket or user refresh
      } finally {
        if (active) {
          matchWsClient.connect(activeMatchId);
        }
      }
    }

    void bootstrap();
    const poll = window.setInterval(() => {
      void loadMatches();
    }, 12000);

    return () => {
      active = false;
      window.clearInterval(poll);
      matchWsClient.disconnect();
    };
  }, [activeMatchId, setAllMatches, setMatch, setBallsInitial]);

  return null;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <MatchStreamBootstrap />
        <ToastContainer />
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/live" element={<LiveMatchPage />} />
            <Route path="/predictions" element={<PredictionsPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/chat" element={<FanChatPage />} />
            <Route path="/ask" element={<AskMatchPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/matches/:matchId" element={<MatchDetailPage />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
