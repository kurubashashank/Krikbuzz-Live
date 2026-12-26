import { MatchData } from '../types';

export interface AdminMatchFilterOptions {
  search: string;
  status: string;
  format: string;
  includeTrash: boolean;
}

export function filterAdminMatches(
  matches: MatchData[],
  options: AdminMatchFilterOptions
): MatchData[] {
  const q = options.search.trim().toLowerCase();

  return matches.filter((m) => {
    const isDeleted = Boolean(m.isDeleted);
    if (options.includeTrash ? !isDeleted : isDeleted) {
      return false;
    }

    if (options.status !== 'all' && m.status !== options.status) {
      return false;
    }

    const fmt = m.format || 'T20';
    if (options.format !== 'all' && fmt !== options.format) {
      return false;
    }

    if (!q) return true;

    const searchableFields = [
      m.title,
      m.matchId,
      m.venue,
      m.city,
      m.seriesName,
      m.format,
      m.status,
      ...(m.teams || []).flatMap((t) => [t.name, t.shortName]),
    ];

    return searchableFields.some((val) => typeof val === 'string' && val.toLowerCase().includes(q));
  });
}
