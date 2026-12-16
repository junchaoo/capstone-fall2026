type Asset = {
  name: string;
  image: { full: string };
  maps?: unknown;
  gold?: unknown;
};

const SUMMONER_SPELL_IDS = new Set([
  'SummonerFlash', 'SummonerTeleport', 'SummonerSmite', 'SummonerHeal', 'SummonerExhaust',
]);

export function getStandardAssetImages(
  assets: Record<string, Asset>,
  version: string,
  type: 'item' | 'spell',
): Record<string, string> {
  const images: Record<string, string> = {};
  for (const [id, asset] of Object.entries(assets)) {
    if (type === 'spell' && !SUMMONER_SPELL_IDS.has(id)) continue;
    if (type === 'item') {
      const maps = asset.maps;
      const gold = asset.gold;
      if (typeof maps !== 'object' || maps === null || !('11' in maps) || maps['11'] !== true ||
          typeof gold !== 'object' || gold === null || !('purchasable' in gold) || gold.purchasable !== true) continue;
    }
    images[asset.name.toLowerCase()] =
      `https://ddragon.leagueoflegends.com/cdn/${version}/img/${type}/${asset.image.full}`;
  }
  return images;
}
