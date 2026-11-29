export type CatalogChampion = {
  id: string;
  name: string;
  tags: string[];
  icon: string;
};

type MatchResult = { champion: string; won: boolean | null };
type ChampionRecord = { champion: CatalogChampion; wins: number; losses: number };

export type ChampionRecommendation = {
  champion: CatalogChampion;
  similarTo: string;
  sharedTags: string[];
  wins: number;
  losses: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseChampionCatalog(value: unknown, version: string): CatalogChampion[] {
  if (!isRecord(value) || !isRecord(value.data) || !Object.keys(value.data).length) {
    throw new Error('Data Dragon returned an invalid champion catalog.');
  }
  return Object.values(value.data).map((entry) => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.name !== 'string' ||
        !Array.isArray(entry.tags) || !entry.tags.length ||
        !entry.tags.every((tag: unknown) => typeof tag === 'string') ||
        !isRecord(entry.image) || typeof entry.image.full !== 'string') {
      throw new Error('Data Dragon returned invalid champion details.');
    }
    return {
      id: entry.id,
      name: entry.name,
      tags: entry.tags,
      icon: `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${entry.image.full}`,
    };
  });
}

function championKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function recommendChampions(
  matches: MatchResult[],
  catalog: CatalogChampion[],
): ChampionRecommendation[] {
  const championsByKey = new Map<string, CatalogChampion>();
  for (const champion of catalog) {
    championsByKey.set(championKey(champion.id), champion);
    championsByKey.set(championKey(champion.name), champion);
  }
  const played = new Map<string, ChampionRecord>();
  for (const match of matches) {
    const champion = championsByKey.get(championKey(match.champion));
    if (!champion) continue;
    const record = played.get(champion.id) ?? { champion, wins: 0, losses: 0 };
    if (match.won === true) record.wins += 1;
    if (match.won === false) record.losses += 1;
    played.set(champion.id, record);
  }

  const results = catalog.flatMap((champion) => {
    if (played.has(champion.id)) return [];
    let score = 0;
    let bestContribution = 0;
    let bestRecord: ChampionRecord | null = null;
    let bestTags: string[] = [];
    for (const record of played.values()) {
      if (!record.wins) continue;
      const sharedTags = record.champion.tags.filter((tag) => champion.tags.includes(tag));
      const contribution = record.wins * (record.wins / (record.wins + record.losses)) *
        sharedTags.length / record.champion.tags.length;
      score += contribution;
      if (contribution > bestContribution) {
        bestContribution = contribution;
        bestRecord = record;
        bestTags = sharedTags;
      }
    }
    if (!bestRecord) return [];
    return [{
      champion,
      similarTo: bestRecord.champion.name,
      sharedTags: bestTags,
      wins: bestRecord.wins,
      losses: bestRecord.losses,
      score,
    }];
  });
  return results
    .sort((a, b) => b.score - a.score || a.champion.name.localeCompare(b.champion.name))
    .slice(0, 3)
    .map(({ champion, similarTo, sharedTags, wins, losses }) => ({
      champion, similarTo, sharedTags, wins, losses,
    }));
}
