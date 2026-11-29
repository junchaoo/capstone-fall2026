const POSITION_ALIASES = {
  TOP: 'Top',
  JUNGLE: 'Jungle',
  MIDDLE: 'Mid',
  MID: 'Mid',
  BOTTOM: 'Bot',
  BOT: 'Bot',
  UTILITY: 'Support',
  SUPPORT: 'Support',
  SUP: 'Support',
} as const;

const POSITIONS = ['Top', 'Jungle', 'Mid', 'Bot', 'Support'] as const;
type Position = (typeof POSITIONS)[number];

export function normalizePosition(role: string): Position | null {
  const key = role.trim().toUpperCase();
  return Object.hasOwn(POSITION_ALIASES, key)
    ? POSITION_ALIASES[key as keyof typeof POSITION_ALIASES]
    : null;
}

export function summarizePositions(roles: string[]) {
  const counts: Record<Position, number> = {
    Top: 0, Jungle: 0, Mid: 0, Bot: 0, Support: 0,
  };
  let knownGames = 0;
  for (const role of roles) {
    const position = normalizePosition(role);
    if (position) {
      counts[position] += 1;
      knownGames += 1;
    }
  }
  return {
    knownGames,
    unknownGames: roles.length - knownGames,
    positions: POSITIONS.map((position) => ({
      name: position,
      games: counts[position],
      percentage: knownGames ? (counts[position] / knownGames) * 100 : 0,
    })),
  };
}
