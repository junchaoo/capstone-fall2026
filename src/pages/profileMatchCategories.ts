export type MatchCategory = 'all' | 'ranked' | 'aram' | 'arena';

type MatchQueueInfo = {
  queueId: number | null;
  gameMode: string | null;
};

const RANKED_QUEUE_IDS = new Set([4, 6, 41, 42, 420, 440]);

export function getMatchCategory(match: MatchQueueInfo): Exclude<MatchCategory, 'all'> | null {
  const gameMode = match.gameMode?.toUpperCase();
  if (match.queueId === 450 || gameMode === 'ARAM') return 'aram';
  if (match.queueId === 1700 || gameMode === 'CHERRY') return 'arena';
  if (match.queueId !== null && RANKED_QUEUE_IDS.has(match.queueId)) return 'ranked';
  return null;
}
