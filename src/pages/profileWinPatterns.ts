import { normalizePosition } from './profilePositions.ts';

type MatchResult = {
  champion: string;
  role: string;
  won: boolean | null;
};

type WinPattern = {
  name: string;
  wins: number;
  losses: number;
  games: number;
  winRate: number;
};

function summarizeGroups(matches: MatchResult[], getName: (match: MatchResult) => string | null): WinPattern[] {
  const groups = new Map<string, { wins: number; losses: number }>();
  for (const match of matches) {
    const name = getName(match);
    if (!name || match.won === null) continue;
    const result = groups.get(name) ?? { wins: 0, losses: 0 };
    if (match.won) result.wins += 1;
    else result.losses += 1;
    groups.set(name, result);
  }
  return [...groups].map(([name, result]) => {
    const games = result.wins + result.losses;
    return { name, ...result, games, winRate: result.wins / games };
  }).sort((a, b) => b.winRate - a.winRate || b.games - a.games || a.name.localeCompare(b.name));
}

export function summarizeWinPatterns(matches: MatchResult[]) {
  return {
    champions: summarizeGroups(matches, (match) => {
      const name = match.champion.trim();
      return name && name.toLowerCase() !== 'unknown champion' ? name : null;
    }),
    positions: summarizeGroups(matches, (match) => normalizePosition(match.role)),
  };
}
