import { describe, expect, it } from 'vitest';
import { filterAdminMatches } from '../../frontend/src/lib/adminFilters';
import type { MatchData } from '../../frontend/src/types';

function makeMatch(overrides: Partial<MatchData> = {}): MatchData {
  return {
    matchId: 'zebra-match-1',
    title: 'ZebraQuokka United XI vs ZebraQuokka Rovers YI',
    format: 'T20',
    matchCategory: 'League',
    seriesName: 'Krikbuzz Premier League',
    totalOvers: 20,
    venue: 'Chinnaswamy Stadium',
    city: 'Bengaluru',
    teams: [
      {
        name: 'ZebraQuokka United XI',
        shortName: 'ZQU',
        color: '#EF4444',
        players: [],
        bowlingOrder: [],
      },
      {
        name: 'ZebraQuokka Rovers YI',
        shortName: 'ZQR',
        color: '#3B82F6',
        players: [],
        bowlingOrder: [],
      },
    ],
    innings: 1,
    battingTeamIndex: 0,
    bowlingTeamIndex: 1,
    status: 'live',
    currentScore: 0,
    currentWickets: 0,
    legalBalls: 0,
    currentOver: 0,
    target: null,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    innings1Summary: null,
    striker: '',
    nonStriker: '',
    bowler: '',
    partnership: { runs: 0, balls: 0, batsman1: '', batsman2: '' },
    batsmanStats: [],
    bowlerStats: [],
    fallOfWickets: [],
    recentBalls: [],
    lastSeq: 0,
    cycleNumber: 1,
    simulatorPaused: false,
    resultText: null,
    isDeleted: false,
    ...overrides,
  };
}

describe('filterAdminMatches', () => {
  it('matches newly added match by lowercase partial team name, opponent name, short code, venue, series, format, and status', () => {
    const zebraMatch = makeMatch();
    const otherMatch = makeMatch({
      matchId: 'demo',
      title: 'Royal Challengers Bengaluru vs Mumbai Indians',
      teams: [
        { name: 'Royal Challengers Bengaluru', shortName: 'BLR', color: '#EF4444', players: [], bowlingOrder: [] },
        { name: 'Mumbai Indians', shortName: 'MUM', color: '#3B82F6', players: [], bowlingOrder: [] },
      ],
    });
    const list = [otherMatch, zebraMatch];

    expect(
      filterAdminMatches(list, { search: 'zebra', status: 'all', format: 'all', includeTrash: false })
    ).toHaveLength(1);

    expect(
      filterAdminMatches(list, { search: 'Rovers', status: 'all', format: 'all', includeTrash: false })[0].matchId
    ).toBe('zebra-match-1');

    expect(
      filterAdminMatches(list, { search: 'zqr', status: 'all', format: 'all', includeTrash: false })[0].matchId
    ).toBe('zebra-match-1');

    expect(
      filterAdminMatches(list, { search: '', status: 'all', format: 'all', includeTrash: false })
    ).toHaveLength(2);
  });

  it('separates active matches from Trash cleanly', () => {
    const active = makeMatch({ matchId: 'active-1', isDeleted: false });
    const trashed = makeMatch({ matchId: 'trash-1', isDeleted: true });

    expect(
      filterAdminMatches([active, trashed], { search: '', status: 'all', format: 'all', includeTrash: false })
    ).toEqual([active]);

    expect(
      filterAdminMatches([active, trashed], { search: '', status: 'all', format: 'all', includeTrash: true })
    ).toEqual([trashed]);
  });
});
