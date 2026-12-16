﻿import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SummonersRiftMatchCard from '../SummonersRiftMatchCard';
import { summarizePositions } from './profilePositions';
import { getMatchCategory, type MatchCategory } from './profileMatchCategories';
import { summarizeWinPatterns } from './profileWinPatterns';
import { parseChampionCatalog, recommendChampions, type ChampionRecommendation } from './profileChampionRecommendations';
import './Profile.css';
import { useAuth } from '../auth';
import { useLinkedAccount } from '../api/me';
import LinkRiotAccount from '../components/LinkRiotAccount';
import { fetchMatches } from '../riotAPI';
import ArenaMatchCard from '../ArenaMatchCard';
import { type MatchSummary, type SummonersRiftMatch } from '../match';

type JsonRecord = Record<string, unknown>;

type MatchItem = {
  id: number;
  name: string;
  icon: string | null;
};

type SpellLoadout = {
  iconUrls: [string | null, string | null];
  tooltips: [string, string];
  runeIcons?: {
    keystoneIconUrl?: string | null;
    keystoneTooltip?: string;
    secondaryTreeIconUrl?: string | null;
    secondaryTreeTooltip?: string;
  };
};

type RuneAssetInfo = {
  id: number;
  name: string;
  iconUrl: string;
  fallbackUrl?: string;
};

type RuneAssetLookup = {
  perks: Map<number, RuneAssetInfo>;
  styles: Map<number, RuneAssetInfo>;
  perksByName: Map<string, RuneAssetInfo>;
  stylesByName: Map<string, RuneAssetInfo>;
};

type SpellAssetEntry = {
  id: number;
  name: string;
  iconUrl: string;
};

type ProfileMatch = {
  id: string;
  queueId: number | null;
  gameMode: string | null;
  champion: string;
  championIcon: string | null;
  role: string;
  result: string;
  duration: string;
  kda: string;
  cs: string;
  csPerMin: number | null;
  vision: number | null;
  runes: string[];
  primaryStyleId: number | null;
  keystoneId: number | null;
  subStyleId: number | null;
  spellIds: [number | null, number | null];
  items: MatchItem[];
  won: boolean | null;
};

type RankQueue = { tier: string; rank: string; lp: number; wins: number; losses: number; winrate: number };
type RankData = { solo_duo: RankQueue; flex: RankQueue };
type Teammate = { puuid: string; game_name: string; tag_line: string; games_together: number; wins: number; losses: number; win_rate: number; frequent_champion: string; profileIcon: string | null };
type TimelineEvent = { minute: number; description: string };
type LoadState<T> = { status: 'idle' | 'loading' | 'ready' | 'error'; data?: T };

type ProfileChampion = {
  name: string;
  icon: string | null;
  games: number;
  winRate: number | null;
  kda: number | null;
};

type ProfileData = {
  puuid: string;
  gameName: string;
  tagLine: string;
  wins: number | null;
  losses: number | null;
  winRate: number | null;
  averageKda: number | null;
  matches: ProfileMatch[];
  champions: ProfileChampion[];
};

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000')
  .replace(/\/+$/, '');
const PROFILE_MATCH_LIMIT = 20;
const MATCH_CATEGORIES: { id: MatchCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'ranked', label: 'Ranked' },
  { id: 'aram', label: 'ARAM' },
  { id: 'arena', label: 'Arena' },
];
const RANK_EMBLEM_BASE = 'https://raw.githubusercontent.com/Its-Haze/league-assets/0f63033eb4b45daf9073dc12bd335f3b1de8f2ec/ranked_emblems';
const RANK_EMBLEMS: Record<string, string> = {
  IRON: 'Iron', BRONZE: 'Bronze', SILVER: 'Silver', GOLD: 'Gold',
  PLATINUM: 'Platinum', EMERALD: 'Emerald', DIAMOND: 'Diamond',
  MASTER: 'Master', GRANDMASTER: 'Grandmaster', CHALLENGER: 'Challenger',
};
const DDRAGON_ASSET_VERSION = '16.23.1';
const CDRAGON_PERK_BASE = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1';
const TRINKET_ITEM_IDS = new Set([3340, 3363, 3364]);
const BOOT_ITEM_IDS = new Set([3006, 3008, 3009, 3010, 3020, 3047, 3111, 3158]);
const JUNGLE_PET_ITEM_IDS = new Set([1101, 1102, 1103, 1209]);
const INITIAL_SPELL_ASSETS: Map<number, SpellAssetEntry> = new Map();

const FALLBACK_STYLE_BY_ID: Record<number, { id: number; name: string; ddragonPath: string; cdragonPath: string }> = {
  8000: {
    id: 8000,
    name: 'Precision',
    ddragonPath: 'perk-images/Styles/7201_Precision.png',
    cdragonPath: 'perk-images/styles/7201_precision.png',
  },
  8100: {
    id: 8100,
    name: 'Domination',
    ddragonPath: 'perk-images/Styles/7200_Domination.png',
    cdragonPath: 'perk-images/styles/7200_domination.png',
  },
  8200: {
    id: 8200,
    name: 'Sorcery',
    ddragonPath: 'perk-images/Styles/7202_Sorcery.png',
    cdragonPath: 'perk-images/styles/7202_sorcery.png',
  },
  8300: {
    id: 8300,
    name: 'Inspiration',
    ddragonPath: 'perk-images/Styles/7203_Whimsy.png',
    cdragonPath: 'perk-images/styles/7203_whimsy.png',
  },
  8400: {
    id: 8400,
    name: 'Resolve',
    ddragonPath: 'perk-images/Styles/7204_Resolve.png',
    cdragonPath: 'perk-images/styles/7204_resolve.png',
  },
};

const FALLBACK_STYLE_BY_NAME: Record<string, { id: number; name: string; ddragonPath: string; cdragonPath: string }> = {
  precision: FALLBACK_STYLE_BY_ID[8000],
  domination: FALLBACK_STYLE_BY_ID[8100],
  sorcery: FALLBACK_STYLE_BY_ID[8200],
  inspiration: FALLBACK_STYLE_BY_ID[8300],
  resolve: FALLBACK_STYLE_BY_ID[8400],
};

const FALLBACK_KEYSTONE_BY_NAME: Record<string, { id: number; name: string; ddragonPath: string; cdragonPath: string }> = {
  'lethal tempo': {
    id: 8008,
    name: 'Lethal Tempo',
    ddragonPath: 'perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png',
    cdragonPath: 'perk-images/styles/precision/lethaltempo/lethaltempotemp.png',
  },
  'fleet footwork': {
    id: 8021,
    name: 'Fleet Footwork',
    ddragonPath: 'perk-images/Styles/Precision/FleetFootwork/FleetFootwork.png',
    cdragonPath: 'perk-images/styles/precision/fleetfootwork/fleetfootwork.png',
  },
  conqueror: {
    id: 8010,
    name: 'Conqueror',
    ddragonPath: 'perk-images/Styles/Precision/Conqueror/Conqueror.png',
    cdragonPath: 'perk-images/styles/precision/conqueror/conqueror.png',
  },
  'hail of blades': {
    id: 9923,
    name: 'Hail of Blades',
    ddragonPath: 'perk-images/Styles/Domination/HailOfBlades/HailOfBlades.png',
    cdragonPath: 'perk-images/styles/domination/hailofblades/hailofblades.png',
  },
  electrocute: {
    id: 8112,
    name: 'Electrocute',
    ddragonPath: 'perk-images/Styles/Domination/Electrocute/Electrocute.png',
    cdragonPath: 'perk-images/styles/domination/electrocute/electrocute.png',
  },
};

const FALLBACK_SPELLS_BY_ID: Record<number, { name: string; file: string }> = {
  3: { name: 'Exhaust', file: 'SummonerExhaust.png' },
  4: { name: 'Flash', file: 'SummonerFlash.png' },
  6: { name: 'Ghost', file: 'SummonerHaste.png' },
  7: { name: 'Heal', file: 'SummonerHeal.png' },
  11: { name: 'Smite', file: 'SummonerSmite.png' },
  12: { name: 'Teleport', file: 'SummonerTeleport.png' },
  14: { name: 'Ignite', file: 'SummonerDot.png' },
  21: { name: 'Barrier', file: 'SummonerBarrier.png' },
  32: { name: 'Mark', file: 'SummonerSnowball.png' },
};

function normalizeRuneLookupKey(name: string): string {
  return name.trim().toLowerCase();
}

function buildRuneIconUrls(rawPath: string, version: string): { iconUrl: string; fallbackUrl: string } {
  const cleaned = rawPath.replace(/^\/+/, '').replace(/^img\//i, '');
  return {
    iconUrl: `${CDRAGON_PERK_BASE}/${cleaned.toLowerCase()}`,
    fallbackUrl: `https://ddragon.leagueoflegends.com/cdn/${version}/img/${cleaned}`,
  };
}

function isBootItem(item: MatchItem): boolean {
  if (BOOT_ITEM_IDS.has(item.id)) return true;
  const lower = item.name.toLowerCase();
  return (
    lower.includes('greaves') ||
    lower.includes('boots') ||
    lower.includes('shoes') ||
    lower.includes('treads') ||
    lower.includes('soles')
  );
}

function isJungleCompanionItem(item: MatchItem): boolean {
  if (JUNGLE_PET_ITEM_IDS.has(item.id)) return true;
  const lower = item.name.toLowerCase();
  return (
    lower.includes('jungle quest') ||
    lower.includes('hatchling') ||
    lower.includes('pup') ||
    lower.includes('seedling')
  );
}

function normalizeCardPosition(role: string): SummonersRiftMatch['teamPosition'] {
  const upper = role.trim().toUpperCase();
  if (upper === 'TOP') return 'TOP';
  if (upper === 'JUNGLE' || upper === 'JG') return 'JUNGLE';
  if (upper === 'MID' || upper === 'MIDDLE') return 'MIDDLE';
  if (upper === 'BOT' || upper === 'BOTTOM' || upper === 'ADC') return 'BOTTOM';
  if (upper === 'SUP' || upper === 'SUPPORT' || upper === 'UTILITY') return 'UTILITY';
  return '';
}

function parseKdaParts(kdaStr: string): { kills: number; deaths: number; assists: number } {
  const parts = kdaStr.split('/').map((part) => Number(part.trim()));
  return {
    kills: Number.isFinite(parts[0]) ? parts[0] : 0,
    deaths: Number.isFinite(parts[1]) ? parts[1] : 0,
    assists: Number.isFinite(parts[2]) ? parts[2] : 0,
  };
}

function parseDurationSeconds(durationStr: string): number {
  const minSecMatch = durationStr.match(/(\d+)\s*m\s*(\d+)\s*s/i);
  if (minSecMatch) {
    return Number(minSecMatch[1]) * 60 + Number(minSecMatch[2]);
  }
  const colonMatch = durationStr.match(/^(\d+):(\d+)$/);
  if (colonMatch) {
    return Number(colonMatch[1]) * 60 + Number(colonMatch[2]);
  }
  const minutesOnly = durationStr.match(/(\d+)\s*m/i);
  return minutesOnly ? Number(minutesOnly[1]) * 60 : 0;
}

function parseCsCount(csStr: string): number {
  const numMatch = csStr.match(/(\d+)/);
  return numMatch ? Number(numMatch[1]) : 0;
}

function formatChampionIconId(champion: string): string {
  const cleaned = champion.replace(/[^A-Za-z0-9]/g, '');
  if (!cleaned) return 'Aatrox';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function resolveDdragonVersion(iconUrl: string | null | undefined): string {
  if (!iconUrl) return DDRAGON_ASSET_VERSION;
  const match = iconUrl.match(/\/cdn\/(\d+\.\d+\.\d+)\//);
  return match ? match[1] : DDRAGON_ASSET_VERSION;
}

function parseRuneAssets(rawRunesReforged: unknown, version: string): RuneAssetLookup {
  const perks = new Map<number, RuneAssetInfo>();
  const styles = new Map<number, RuneAssetInfo>();
  const perksByName = new Map<string, RuneAssetInfo>();
  const stylesByName = new Map<string, RuneAssetInfo>();
  if (!Array.isArray(rawRunesReforged)) {
    return { perks, styles, perksByName, stylesByName };
  }

  for (const rawStyle of rawRunesReforged) {
    const style = asRecord(rawStyle);
    if (!style) continue;
    const styleId = numericValue(style.id);
    const styleName = typeof style.name === 'string' ? style.name : '';
    const styleIconPath = typeof style.icon === 'string' ? style.icon.trim() : '';
    if (styleId !== null && styleIconPath) {
      const urls = buildRuneIconUrls(styleIconPath, version);
      const info: RuneAssetInfo = {
        id: styleId,
        name: styleName,
        iconUrl: urls.iconUrl,
        fallbackUrl: urls.fallbackUrl,
      };
      styles.set(styleId, info);
      if (styleName) {
        stylesByName.set(normalizeRuneLookupKey(styleName), info);
      }
    }

    const slots = Array.isArray(style.slots) ? style.slots : [];
    for (const rawSlot of slots) {
      const slot = asRecord(rawSlot);
      const runesList = Array.isArray(slot?.runes) ? slot.runes : [];
      for (const rawRune of runesList) {
        const rune = asRecord(rawRune);
        const runeId = numericValue(rune?.id);
        const runeName = typeof rune?.name === 'string' ? rune.name : '';
        const runeIconPath = typeof rune?.icon === 'string' ? rune.icon.trim() : '';
        if (runeId !== null && runeIconPath) {
          const urls = buildRuneIconUrls(runeIconPath, version);
          const info: RuneAssetInfo = {
            id: runeId,
            name: runeName,
            iconUrl: urls.iconUrl,
            fallbackUrl: urls.fallbackUrl,
          };
          perks.set(runeId, info);
          if (runeName) {
            perksByName.set(normalizeRuneLookupKey(runeName), info);
          }
        }
      }
    }
  }

  return { perks, styles, perksByName, stylesByName };
}

function parseSpellAssets(rawSummonerData: unknown, version: string): Map<number, SpellAssetEntry> {
  const map = new Map<number, SpellAssetEntry>();
  const outer = asRecord(rawSummonerData);
  const data = asRecord(outer?.data) ?? outer;
  if (!data) return map;

  for (const entry of Object.values(data)) {
    const spell = asRecord(entry);
    const keyNum = numericValue(spell?.key);
    const name = typeof spell?.name === 'string' ? spell.name : '';
    const image = asRecord(spell?.image);
    const full = typeof image?.full === 'string' ? image.full : '';
    if (keyNum !== null && full) {
      map.set(keyNum, {
        id: keyNum,
        name,
        iconUrl: `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${full}`,
      });
    }
  }

  return map;
}

function resolveFallbackSpell(
  spellId: number | null,
  version: string,
  spellAssets?: Map<number, SpellAssetEntry>,
): { iconUrl: string | null; name: string } {
  if (spellId === null) return { iconUrl: null, name: '' };
  const fromCatalog = spellAssets?.get(spellId);
  if (fromCatalog) return { iconUrl: fromCatalog.iconUrl, name: fromCatalog.name };
  const builtIn = FALLBACK_SPELLS_BY_ID[spellId];
  if (builtIn) {
    return {
      iconUrl: `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${builtIn.file}`,
      name: builtIn.name,
    };
  }
  return { iconUrl: null, name: '' };
}

function toSummonersRiftMatch(
  match: ProfileMatch,
  loadout?: SpellLoadout,
  runeAssets?: RuneAssetLookup,
  spellAssets?: Map<number, SpellAssetEntry>,
  extra?: SummonersRiftMatch,
): SummonersRiftMatch {
  const { kills, deaths, assists } = parseKdaParts(match.kda);
  const gameDuration = parseDurationSeconds(match.duration);
  const champAssetId = formatChampionIconId(match.champion);
  const ddragonVersion = resolveDdragonVersion(match.championIcon);
  const position = normalizeCardPosition(match.role);

  const trinketItem =
    match.items.find((item) => TRINKET_ITEM_IDS.has(item.id)) ??
    (match.items.length > 6 ? match.items[6] : undefined);

  const slotCandidateItem =
    position === 'JUNGLE'
      ? match.items.find((item) => item !== trinketItem && isJungleCompanionItem(item))
      : match.items.find((item) => item !== trinketItem && isBootItem(item));

  const mainItems = match.items
    .filter((item) => item !== trinketItem && item !== slotCandidateItem)
    .slice(0, 6);

  const itemIds = [
    ...mainItems.map((item) => item.id),
    ...(trinketItem ? [trinketItem.id] : []),
  ];

  const itemIconUrls: (string | null)[] = [
    ...Array.from({ length: 6 }, (_, idx) => mainItems[idx]?.icon ?? null),
    trinketItem?.icon ?? null,
  ];

  const itemTooltips: string[] = [
    ...Array.from({ length: 6 }, (_, idx) => mainItems[idx]?.name ?? ''),
    trinketItem?.name ?? '',
  ];

  const primaryStyleNameFromMatch = match.runes[0] && match.runes[0] !== '—' ? match.runes[0] : '';
  const keystoneNameFromMatch = match.runes[1] && match.runes[1] !== '—' ? match.runes[1] : '';
  const subStyleNameFromMatch = match.runes[2] && match.runes[2] !== '—' ? match.runes[2] : '';

  const keystoneAsset =
    (match.keystoneId !== null ? runeAssets?.perks.get(match.keystoneId) : undefined) ??
    (keystoneNameFromMatch
      ? runeAssets?.perksByName.get(normalizeRuneLookupKey(keystoneNameFromMatch))
      : undefined);

  const fallbackKeystone = keystoneNameFromMatch
    ? FALLBACK_KEYSTONE_BY_NAME[normalizeRuneLookupKey(keystoneNameFromMatch)]
    : undefined;

  const subStyleAsset =
    (match.subStyleId !== null ? runeAssets?.styles.get(match.subStyleId) : undefined) ??
    (subStyleNameFromMatch
      ? runeAssets?.stylesByName.get(normalizeRuneLookupKey(subStyleNameFromMatch))
      : undefined);

  const fallbackStyle =
    (match.subStyleId !== null ? FALLBACK_STYLE_BY_ID[match.subStyleId] : undefined) ??
    (subStyleNameFromMatch
      ? FALLBACK_STYLE_BY_NAME[normalizeRuneLookupKey(subStyleNameFromMatch)]
      : undefined) ??
    (primaryStyleNameFromMatch
      ? FALLBACK_STYLE_BY_NAME[normalizeRuneLookupKey(primaryStyleNameFromMatch)]
      : undefined);

  const rawKeystoneUrl =
    keystoneAsset?.iconUrl ??
    loadout?.runeIcons?.keystoneIconUrl ??
    (fallbackKeystone
      ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/${fallbackKeystone.cdragonPath}`
      : null);
  const keystoneIconUrl = rawKeystoneUrl && rawKeystoneUrl.trim() ? rawKeystoneUrl : null;
  const keystoneTooltip =
    keystoneAsset?.name ||
    keystoneNameFromMatch ||
    loadout?.runeIcons?.keystoneTooltip ||
    fallbackKeystone?.name ||
    '';

  const rawSubTreeUrl =
    subStyleAsset?.iconUrl ??
    loadout?.runeIcons?.secondaryTreeIconUrl ??
    (fallbackStyle
      ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/${fallbackStyle.cdragonPath}`
      : null);
  const secondaryTreeIconUrl = rawSubTreeUrl && rawSubTreeUrl.trim() ? rawSubTreeUrl : null;
  const secondaryTreeTooltip =
    subStyleAsset?.name ||
    subStyleNameFromMatch ||
    loadout?.runeIcons?.secondaryTreeTooltip ||
    fallbackStyle?.name ||
    '';

  const fallbackSpell1 = resolveFallbackSpell(match.spellIds[0], ddragonVersion, spellAssets);
  const fallbackSpell2 = resolveFallbackSpell(match.spellIds[1], ddragonVersion, spellAssets);
  const defaultSpells: [string | null, string | null] =
    position === 'JUNGLE'
      ? [
          `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/spell/SummonerFlash.png`,
          `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/spell/SummonerSmite.png`,
        ]
      : [null, null];

  const spell1Url = loadout?.iconUrls[0] ?? fallbackSpell1.iconUrl ?? defaultSpells[0];
  const spell2Url = loadout?.iconUrls[1] ?? fallbackSpell2.iconUrl ?? defaultSpells[1];
  const spell1Name = loadout?.tooltips[0] || fallbackSpell1.name || (position === 'JUNGLE' ? 'Flash' : '');
  const spell2Name = loadout?.tooltips[1] || fallbackSpell2.name || (position === 'JUNGLE' ? 'Smite' : '');

  return {
    kind: 'summonersRift',
    matchId: match.id || `${match.champion}-${gameDuration}`,
    championName: match.champion,
    championIconUrl:
      match.championIcon ||
      `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${champAssetId}.png`,
    win: Boolean(match.won),
    kills,
    deaths,
    assists,
    gameDuration,
    queueId: match.queueId ?? 420,
    items: itemIds,
    itemIconUrls,
    teamPosition: position,
    visionScore: match.vision ?? 0,
    gameEndTimestamp: extra?.gameEndTimestamp ?? Date.now(),
    summonerSpellIconUrls: [spell1Url, spell2Url],
    questItemIconUrl: slotCandidateItem?.icon ?? null,
    cs: parseCsCount(match.cs),
    keystoneIconUrl,
    secondaryTreeIconUrl,
    champLevel: extra?.champLevel ?? 1,
    players: extra?.players ?? [],
    teamKills: extra?.teamKills ?? 0,
    itemTooltips,
    questItemTooltip: slotCandidateItem?.name ?? '',
    summonerSpellTooltips: [spell1Name, spell2Name],
    keystoneTooltip,
    secondaryTreeTooltip,
  };
}

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function responseData(value: unknown): unknown {
  const record = asRecord(value);
  return record && 'data' in record ? record.data : value;
}

function firstValue(record: JsonRecord | null, keys: string[]): unknown {
  if (!record) return undefined;
  return keys.map((key) => record[key]).find((value) => value !== undefined);
}

function numericValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}


function metric(record: JsonRecord | null, keys: string[]): number | null {
  return numericValue(firstValue(record, keys));
}

function formatPercent(value: number | null): string {
  if (value === null) return '—';
  return `${(value * 100).toFixed(1)}%`;
}

function formatDuration(value: unknown): string {
  const seconds = numericValue(value);
  if (seconds === null) return '—';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function formatKda(kills: number | null, deaths: number | null, assists: number | null) {
  if (kills === null && deaths === null && assists === null) return '—';
  return `${kills ?? 0} / ${deaths ?? 0} / ${assists ?? 0}`;
}

function parseMatch(value: unknown): ProfileMatch | null {
  const outer = asRecord(responseData(value));
  const match = asRecord(outer?.match) ?? outer;
  if (!match) return null;

  const wonValue = firstValue(match, ['won', 'win', 'is_win', 'victory']);
  const won =
    typeof wonValue === 'boolean'
      ? wonValue
      : typeof wonValue === 'string'
        ? wonValue.toLowerCase() === 'win' || wonValue.toLowerCase() === 'victory'
          ? true
          : wonValue.toLowerCase() === 'loss' || wonValue.toLowerCase() === 'defeat'
            ? false
            : null
        : null;
  const kills = metric(match, ['kills', 'kill']);
  const deaths = metric(match, ['deaths', 'death']);
  const assists = metric(match, ['assists', 'assist']);
  const champion = firstValue(match, ['champion_name', 'championName', 'champion']);
  const championData = asRecord(champion);
  const championName = firstValue(championData, ['name']);
  const championIcon = firstValue(championData, ['icon']);
  const outcome = firstValue(match, ['outcome']);
  const duration = firstValue(match, [
    'game_duration_seconds',
    'game_duration',
    'gameDuration',
    'duration',
  ]);
  const rawItems = Array.isArray(match.items) ? match.items : [];
  const items: MatchItem[] = rawItems.flatMap((raw) => {
    const itemRec = asRecord(raw);
    if (!itemRec) return [];
    const id = numericValue(itemRec.id);
    if (id === null || id <= 0) return [];
    const name = typeof itemRec.name === 'string' && itemRec.name.trim() ? itemRec.name : `Item ${id}`;
    const icon =
      typeof itemRec.icon === 'string' && itemRec.icon.trim()
        ? itemRec.icon
        : `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/${id}.png`;
    return [{ id, name, icon }];
  });

  const rawSpells = Array.isArray(match.summoner_spells) ? match.summoner_spells : [];
  const spell1Id =
    metric(match, ['summoner1_id', 'spell1_id', 'spell1Id']) ??
    numericValue(rawSpells[0]);
  const spell2Id =
    metric(match, ['summoner2_id', 'spell2_id', 'spell2Id']) ??
    numericValue(rawSpells[1]);

  const rawRunes = Array.isArray(match.runes) ? match.runes : [];
  const parsedRunes = rawRunes.map((raw: unknown) => {
    if (typeof raw === 'string') return { name: raw, id: null as number | null };
    const rune = asRecord(raw);
    const id = numericValue(rune?.id);
    const name = typeof rune?.name === 'string' ? rune.name : id !== null ? `ID ${id}` : '—';
    return { name, id };
  });
  
  const keystoneId =
    metric(match, ['keystone_id', 'keystoneId', 'primary_perk_id', 'perk0']) ??
    parsedRunes[1]?.id ??
    null;
  const subStyleId =
    metric(match, ['sub_style', 'subStyle', 'sub_style_id', 'secondary_style_id']) ??
    parsedRunes[2]?.id ??
    null;

  return {
    id: typeof match.match_id === 'string' ? match.match_id : '',
    queueId: metric(match, ['queue_id', 'queueId']),
    gameMode: typeof firstValue(match, ['game_mode', 'gameMode']) === 'string'
      ? String(firstValue(match, ['game_mode', 'gameMode']))
      : null,
    champion:
      typeof champion === 'string'
        ? champion
        : typeof championName === 'string'
          ? championName
          : 'Unknown champion',
    championIcon: typeof championIcon === 'string' && championIcon.trim() ? championIcon : null,
    role: String(firstValue(match, ['role_played', 'role', 'team_position', 'teamPosition', 'lane']) ?? '—'),
    result:
      won !== null
        ? won
          ? 'Victory'
          : 'Defeat'
        : typeof outcome === 'string'
          ? outcome
          : 'Match',
    duration: formatDuration(duration),
    kda: formatKda(kills, deaths, assists),
    cs:
      metric(match, ['cs_total', 'total_minions_killed', 'totalMinionsKilled', 'cs']) === null
        ? '—'
        : `${metric(match, ['cs_total', 'total_minions_killed', 'totalMinionsKilled', 'cs'])} CS`,
    csPerMin: metric(match, ['cs_per_min']),
    vision: metric(match, ['vision_score']),
    runes: parsedRunes.length ? parsedRunes.map((entry) => entry.name) : ['—', '—', '—'],
    primaryStyleId: metric(match, ['primary_style', 'primaryStyle']),
    keystoneId,
    subStyleId,
    spellIds: [spell1Id, spell2Id],
    items,
    won,
  };
}

async function fetchJson(
  url: string,
  signal: AbortSignal,
  method: 'GET' | 'POST' = 'GET',
): Promise<unknown> {
  const response = await fetch(url, {
    method,
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      detail || `API request failed (${response.status} ${response.statusText})`,
    );
  }
  return response.status === 204 ? null : response.json();
}

function parseChampions(value: unknown): ProfileChampion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const entryData = asRecord(entry);
    const champion = asRecord(firstValue(entryData, ['champion']));
    const name =
      firstValue(champion, ['name']) ??
      firstValue(entryData, ['champion_name', 'championName', 'name']);
    if (!entryData || typeof name !== 'string') return [];
    const games =
      metric(entryData, ['games', 'games_played', 'gamesPlayed', 'count']) ?? 0;
    const rawWinRate = metric(entryData, ['win_rate', 'winRate', 'winrate']);
    const winRate = rawWinRate === null ? null : rawWinRate / 100;
    const kda = metric(entryData, ['average_kda', 'avg_kda', 'kda']);
    const icon = firstValue(champion, ['icon']);
    return [{ name, icon: typeof icon === 'string' && icon.trim() ? icon : null, games, winRate, kda }];
  });
}

function deriveChampions(matches: ProfileMatch[]): ProfileChampion[] {
  const grouped = new Map<string, { games: number; wins: number; knownResults: number; icon: string | null }>();
  for (const match of matches) {
    const stats = grouped.get(match.champion) ?? { games: 0, wins: 0, knownResults: 0, icon: null };
    stats.icon ??= match.championIcon;
    stats.games += 1;
    if (match.won !== null) {
      stats.knownResults += 1;
      if (match.won) stats.wins += 1;
    }
    grouped.set(match.champion, stats);
  }
  return [...grouped.entries()]
    .map(([name, stats]) => ({
      name,
      icon: stats.icon,
      games: stats.games,
      winRate: stats.knownResults ? stats.wins / stats.knownResults : null,
      kda: null,
    }))
    .sort((left, right) => right.games - left.games)
    .slice(0, 3);
}

function ChampionIcon({ champion }: { champion: Pick<ProfileChampion, 'name' | 'icon'> }) {
  const [failedIcon, setFailedIcon] = useState<string | null>(null);

  return (
    <span className='profile-champion-icon'>
      {champion.icon && champion.icon !== failedIcon ? (
        <img src={champion.icon} alt='' loading='lazy' onError={() => setFailedIcon(champion.icon)} />
      ) : (
        champion.name.charAt(0).toUpperCase()
      )}
    </span>
  );
}

function TeammateIcon({ teammate }: { teammate: Teammate }) {
  const [failedIcon, setFailedIcon] = useState<string | null>(null);

  return (
    <span className='profile-teammate-icon' aria-hidden='true'>
      {teammate.profileIcon && teammate.profileIcon !== failedIcon ? (
        <img src={teammate.profileIcon} alt='' loading='lazy' onError={() => setFailedIcon(teammate.profileIcon)} />
      ) : (
        teammate.game_name.charAt(0).toUpperCase() || '?'
      )}
    </span>
  );
}

function RankSummary({ label, queue }: { label: string; queue: RankQueue }) {
  const [failedIcon, setFailedIcon] = useState('');
  const file = RANK_EMBLEMS[queue.tier.toUpperCase()];
  const icon = file ? `${RANK_EMBLEM_BASE}/${file}.png` : '';

  return (
    <div className='rank-summary'>
      {icon && failedIcon !== icon && (
        <img className='rank-tier-image' src={icon} alt='' onError={() => setFailedIcon(icon)} />
      )}
      <div>
        <h3>{label}: {queue.tier} {queue.rank}</h3>
        <p>{queue.lp} LP · {queue.wins}W / {queue.losses}L · {queue.winrate.toFixed(1)}% WR</p>
      </div>
    </div>
  );
}

async function loadProfile(
  gameName: string,
  tagLine: string,
  signal: AbortSignal,
): Promise<ProfileData> {
  const region = 'na1';
  const playerUrl = `${apiBaseUrl}/api/player/${region}/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
  const playerResponse = await fetchJson(playerUrl, signal);
  const playerData = asRecord(responseData(playerResponse));
  const puuid = playerData?.puuid;
  if (typeof puuid !== 'string' || !puuid) {
    throw new Error('Player lookup response did not include data.puuid.');
  }

  const encodedPuuid = encodeURIComponent(puuid);
  await fetchJson(
    `${apiBaseUrl}/api/matches/${region}/${encodedPuuid}/batch-cache?count=${PROFILE_MATCH_LIMIT}`,
    signal,
    'POST',
  );

  const [analyticsResponse, matchesResponse] = await Promise.all([
    fetchJson(`${apiBaseUrl}/api/analytics/${encodedPuuid}`, signal),
    fetchJson(`${apiBaseUrl}/api/matches/${region}/${encodedPuuid}?count=${PROFILE_MATCH_LIMIT}`, signal),
  ]);
  const analytics = asRecord(responseData(analyticsResponse));
  const summary = asRecord(analytics?.summary) ?? analytics;
  const matchListValue = responseData(matchesResponse);
  const matchList = Array.isArray(matchListValue)
    ? matchListValue
    : (() => {
        const record = asRecord(matchListValue);
        const value = firstValue(record, ['matches', 'match_ids', 'matchIds', 'ids']);
        return Array.isArray(value) ? value : [];
      })();
  const matchIds = matchList.flatMap((entry) => {
    if (typeof entry === 'string') return [entry];
    const id = firstValue(asRecord(entry), ['match_id', 'matchId', 'id']);
    return typeof id === 'string' ? [id] : [];
  });
  const matchResponses = await Promise.all(
    matchIds.map((matchId) =>
      fetchJson(
        `${apiBaseUrl}/api/match/${region}/${encodeURIComponent(matchId)}/${encodedPuuid}/outcome`,
        signal,
      ),
    ),
  );
  const matches = matchResponses.flatMap((matchResponse) => {
    const match = parseMatch(matchResponse);
    return match ? [match] : [];
  });
  const wins = metric(summary, ['wins', 'win_count', 'winCount']);
  const losses = metric(summary, ['losses', 'loss_count', 'lossCount']);
  const analyticsWinRate = metric(summary, ['win_rate', 'winRate', 'winrate']);
  const analyticsKda = metric(summary, ['overall_kda', 'average_kda', 'avg_kda', 'kda']);
  const championValue = firstValue(analytics, [
    'top_champions',
    'topChampions',
    'champions',
  ]);
  const champions = parseChampions(championValue);
  const name = firstValue(playerData, ['gameName', 'game_name', 'name']);
  const tag = firstValue(playerData, ['tagLine', 'tag_line', 'tag']);

  return {
    puuid,
    gameName: typeof name === 'string' ? name : gameName,
    tagLine: typeof tag === 'string' ? tag : tagLine,
    wins,
    losses,
    winRate:
      (analyticsWinRate === null ? null : analyticsWinRate / 100) ??
      (wins !== null && losses !== null && wins + losses > 0
        ? wins / (wins + losses)
        : null),
    averageKda: analyticsKda,
    matches,
    champions: champions.length ? champions : deriveChampions(matches),
  };
}

function Profile() {
  const [searchParams] = useSearchParams();
  const { loggedIn } = useAuth();
  const { account, loading: accountLoading, setAccount } = useLinkedAccount();
  const urlGameId = searchParams.get('gameId')?.trim();
  const isOwnProfile = !urlGameId;
  const requestedGameId = urlGameId || (account ? `${account.gameName}#${account.tagLine}` : undefined);
  const [requestedName, requestedTag] = (requestedGameId ?? '').split('#', 2);
  const gameName = requestedName || '';
  const gameTag = requestedTag || '';
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [profileIcon, setProfileIcon] = useState('');
  const [summonerLevel, setSummonerLevel] = useState<number | null>(null);
  const [iconError, setIconError] = useState(false);
  const [rank, setRank] = useState<LoadState<RankData>>({ status: 'idle' });
  const [teammates, setTeammates] = useState<LoadState<Teammate[]>>({ status: 'idle' });
  const [timelines, setTimelines] = useState<Record<string, LoadState<TimelineEvent[]>>>({});
  const [matchLoadouts, setMatchLoadouts] = useState<Record<string, SpellLoadout>>({});
  const [matchExtras, setMatchExtras] = useState<Record<string, MatchSummary>>({});

  
useEffect(() => {
  const puuid = profile?.puuid;
  if (!puuid) return;
  let cancelled = false;
  fetchMatches(puuid, PROFILE_MATCH_LIMIT)
    .then((list) => {
      if (cancelled) return;
      setMatchExtras(Object.fromEntries(list.map((m) => [m.matchId, m])));
    })
    .catch((reason) => console.warn('Match extras unavailable:', reason));
  return () => { cancelled = true; };
}, [profile?.puuid]);

  const [runeAssets, setRuneAssets] = useState<RuneAssetLookup>({
    perks: new Map(),
    styles: new Map(),
    perksByName: new Map(),
    stylesByName: new Map(),
  });
  const [spellAssets, setSpellAssets] = useState(INITIAL_SPELL_ASSETS);
  const [recommendations, setRecommendations] = useState<LoadState<ChampionRecommendation[]>>({ status: 'idle' });
  const [selectedMatchCategory, setSelectedMatchCategory] = useState<MatchCategory>('all');

  useEffect(() => {
    const controller = new AbortController();
    async function loadRequestedProfile() {
      await Promise.resolve();
      if (!requestedGameId) {
        setProfile(null);
        setLoading(false);
        setError('');
        return;
      } if (!gameName || !gameTag) {
        setProfile(null);
        setLoading(false);
        setError('Enter a Riot ID in the format Player#NA1.');
        return;
      }

      setProfile(null);
      setLoading(true);
      setError('');
      try {
        setProfile(await loadProfile(gameName, gameTag, controller.signal));
      } catch (reason: unknown) {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : 'Could not load this profile.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadRequestedProfile();
    return () => controller.abort();
  }, [requestedGameId, gameName, gameTag]);

  const profilePuuid = profile?.puuid;
  useEffect(() => {
    const controller = new AbortController();
    async function loadRecommendations() {
      if (!profile?.matches.length) {
        setRecommendations({ status: 'idle' });
        return;
      }
      setRecommendations({ status: 'loading' });
      try {
        const versions = await fetchJson('https://ddragon.leagueoflegends.com/api/versions.json', controller.signal);
        if (!Array.isArray(versions) || typeof versions[0] !== 'string' || !versions[0]) {
          throw new Error('Data Dragon returned an invalid version list.');
        }
        const version = versions[0];
        const [championCatalogResponse, runesReforgedResponse, summonerCatalogResponse] = await Promise.all([
          fetchJson(
            `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`,
            controller.signal,
          ),
          fetchJson(
            `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/runesReforged.json`,
            controller.signal,
          ).catch(() => null),
          fetchJson(
            `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/summoner.json`,
            controller.signal,
          ).catch(() => null),
        ]);
        const catalog = parseChampionCatalog(championCatalogResponse, version);
        if (!controller.signal.aborted) {
          if (runesReforgedResponse) {
            setRuneAssets(parseRuneAssets(runesReforgedResponse, version));
          }
          if (summonerCatalogResponse) {
            setSpellAssets(parseSpellAssets(summonerCatalogResponse, version));
          }
          setRecommendations({ status: 'ready', data: recommendChampions(profile.matches, catalog) });
        }
      } catch (reason: unknown) {
        if (!controller.signal.aborted) {
          console.error('Could not load champion recommendations:', reason);
          setRecommendations({ status: 'error' });
        }
      }
    }
    void loadRecommendations();
    return () => controller.abort();
  }, [profile]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadMatchSpellsAndRunes() {
      setMatchLoadouts({});
      if (!profile?.matches.length) return;

      const uniquePairs = new Map<string, { champion: string; role: string }>();
      for (const match of profile.matches) {
        if (!match.champion || match.champion === 'Unknown champion') continue;
        const normalizedPos = normalizeCardPosition(match.role);
        const roleParam = normalizedPos || 'BOTTOM';
        const key = `${match.champion.toLowerCase()}::${roleParam}`;
        if (!uniquePairs.has(key)) {
          uniquePairs.set(key, { champion: match.champion, role: roleParam });
        }
      }

      const lookupByPair = new Map<string, SpellLoadout>();
      await Promise.all(
        [...uniquePairs.entries()].map(async ([key, pair]) => {
          try {
            const url = `${apiBaseUrl}/api/recommendations/complete/${encodeURIComponent(pair.champion)}?role=${encodeURIComponent(pair.role)}`;
            const raw = asRecord(await fetchJson(url, controller.signal));
            const spellSets = Array.isArray(raw?.summoner_spells) ? raw.summoner_spells : [];
            const topSpellSet = asRecord(spellSets[0]);
            const spellList = Array.isArray(topSpellSet?.spells) ? topSpellSet.spells : [];
            const s1 = asRecord(spellList[0]);
            const s2 = asRecord(spellList[1]);

            const runeSets = Array.isArray(raw?.recommended_runes) ? raw.recommended_runes : [];
            const runeEntries = runeSets.flatMap((entry) => {
              const rec = asRecord(entry);
              const details = asRecord(rec?.details);
              const keystone = asRecord(details?.keystone);
              const subTree = asRecord(details?.sub_tree);
              return [{
                keystoneId: numericValue(rec?.keystone_id),
                subStyleId: numericValue(rec?.sub_style),
                keystoneIcon: typeof keystone?.icon === 'string' && keystone.icon.trim() ? keystone.icon : null,
                keystoneName: typeof keystone?.name === 'string' ? keystone.name : '',
                subTreeIcon: typeof subTree?.icon === 'string' && subTree.icon.trim() ? subTree.icon : null,
                subTreeName: typeof subTree?.name === 'string' ? subTree.name : '',
              }];
            });

            lookupByPair.set(key, {
              iconUrls: [
                typeof s1?.icon === 'string' && s1.icon.trim() ? s1.icon : null,
                typeof s2?.icon === 'string' && s2.icon.trim() ? s2.icon : null,
              ],
              tooltips: [
                typeof s1?.name === 'string' ? s1.name : '',
                typeof s2?.name === 'string' ? s2.name : '',
              ],
              runeIcons: {
                keystoneIconUrl: runeEntries[0]?.keystoneIcon ?? null,
                keystoneTooltip: runeEntries[0]?.keystoneName ?? '',
                secondaryTreeIconUrl: runeEntries[0]?.subTreeIcon ?? null,
                secondaryTreeTooltip: runeEntries[0]?.subTreeName ?? '',
              },
            });
          } catch {
            // Leave spells/runes fallback when recommendations endpoint is unavailable
          }
        }),
      );

      if (controller.signal.aborted) return;

      const nextLoadouts: Record<string, SpellLoadout> = {};
      for (const match of profile.matches) {
        if (!match.id) continue;
        const normalizedPos = normalizeCardPosition(match.role) || 'BOTTOM';
        const key = `${match.champion.toLowerCase()}::${normalizedPos}`;
        const base = lookupByPair.get(key);
        nextLoadouts[match.id] = {
          iconUrls: base?.iconUrls ?? [null, null],
          tooltips: base?.tooltips ?? ['', ''],
          runeIcons: base?.runeIcons,
        };
      }
      setMatchLoadouts(nextLoadouts);
    }

    void loadMatchSpellsAndRunes();
    return () => controller.abort();
  }, [profile]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadIcon() {
      setProfileIcon('');
      setSummonerLevel(null);
      setIconError(false);
      if (!profilePuuid) return;
      try {
        const response = asRecord(await fetchJson(
          `${apiBaseUrl}/api/summoner/na1/${encodeURIComponent(profilePuuid)}/profile-icon`,
          controller.signal,
        ));
        if (typeof response?.icon_url !== 'string' || !response.icon_url) {
          throw new Error('Profile icon response did not include an icon URL.');
        }
        setProfileIcon(response.icon_url);
        const level = response.summoner_level;
        setSummonerLevel(
          typeof level === 'number' && Number.isInteger(level) && level >= 0 ? level : null,
        );
      } catch (reason: unknown) {
        if (!controller.signal.aborted) {
          console.error('Could not load profile icon:', reason);
          setIconError(true);
        }
      }
    }
    void loadIcon();
    return () => controller.abort();
  }, [profilePuuid]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadExtras() {
      setRank({ status: 'idle' });
      setTeammates({ status: 'idle' });
      setTimelines({});
      if (!profile) return;
      const name = encodeURIComponent(profile.gameName);
      const tag = encodeURIComponent(profile.tagLine);
      setRank({ status: 'loading' });
      setTeammates({ status: 'loading' });
      void fetchJson(`${apiBaseUrl}/api/rank/na1/${name}/${tag}`, controller.signal)
        .then((response) => {
          const record = asRecord(response);
          const solo = asRecord(record?.solo_duo);
          const flex = asRecord(record?.flex);
          const parseQueue = (queue: JsonRecord | null): RankQueue => {
            if (!queue || typeof queue.tier !== 'string' || typeof queue.rank !== 'string'
              || typeof queue.lp !== 'number' || typeof queue.wins !== 'number'
              || typeof queue.losses !== 'number' || typeof queue.winrate !== 'number') {
              throw new Error('Invalid rank response');
            }
            return { tier: queue.tier, rank: queue.rank, lp: queue.lp, wins: queue.wins, losses: queue.losses, winrate: queue.winrate };
          };
          setRank({ status: 'ready', data: { solo_duo: parseQueue(solo), flex: parseQueue(flex) } });
        })
        .catch((reason: unknown) => {
          if (!controller.signal.aborted) {
            console.error('Could not load rank:', reason);
            setRank({ status: 'error' });
          }
        });
      void fetchJson(`${apiBaseUrl}/api/player/na1/${name}/${tag}/premade-stats`, controller.signal)
        .then((response) => {
          const record = asRecord(response);
          if (!Array.isArray(record?.frequent_duos)) throw new Error('Invalid teammates response');
          const players: Teammate[] = record.frequent_duos.map((item: unknown) => {
            const player = asRecord(item);
            if (!player || typeof player.puuid !== 'string' || typeof player.game_name !== 'string'
              || typeof player.tag_line !== 'string' || typeof player.games_together !== 'number'
              || typeof player.wins !== 'number' || typeof player.losses !== 'number'
              || typeof player.win_rate !== 'number' || typeof player.frequent_champion !== 'string') {
              throw new Error('Invalid teammate');
            }
            return { puuid: player.puuid, game_name: player.game_name, tag_line: player.tag_line,
              games_together: player.games_together, wins: player.wins, losses: player.losses,
              win_rate: player.win_rate, frequent_champion: player.frequent_champion,
              profileIcon: typeof player.profile_icon_url === 'string' && player.profile_icon_url.trim() ? player.profile_icon_url : null };
          });
          setTeammates({ status: 'ready', data: players });
        })
        .catch((reason: unknown) => {
          if (!controller.signal.aborted) {
            console.error('Could not load teammates:', reason);
            setTeammates({ status: 'error' });
          }
        });
      for (const match of profile.matches) {
        if (!match.id || controller.signal.aborted) continue;
        setTimelines((previous) => ({ ...previous, [match.id]: { status: 'loading' } }));
        try {
          const response = asRecord(await fetchJson(
            `${apiBaseUrl}/api/match/na1/${encodeURIComponent(match.id)}/timeline/summary`,
            controller.signal,
          ));
          if (!Array.isArray(response?.participants_timeline)) throw new Error('Invalid timeline response');
          const participant = response.participants_timeline.map(asRecord).find(
            (entry: JsonRecord | null) => asRecord(entry?.player)?.puuid === profile.puuid,
          );
          const timeline = asRecord(participant?.timeline);
          if (!timeline || !Array.isArray(timeline.item_events) || !Array.isArray(timeline.skill_events)) {
            throw new Error('Player timeline not found');
          }
          const events: TimelineEvent[] = [];
          for (const raw of timeline.item_events) {
            const event = asRecord(raw);
            const item = asRecord(event?.item);
            if (typeof event?.minute !== 'number' || typeof event.action !== 'string'
              || typeof item?.name !== 'string') throw new Error('Invalid item event');
            events.push({ minute: event.minute, description: `${event.action.replace('ITEM_', '').toLowerCase()}: ${item.name}` });
          }
          for (const raw of timeline.skill_events) {
            const event = asRecord(raw);
            if (typeof event?.minute !== 'number' || typeof event.skill_letter !== 'string') throw new Error('Invalid skill event');
            events.push({ minute: event.minute, description: `Skill ${event.skill_letter}` });
          }
          events.sort((a, b) => a.minute - b.minute);
          setTimelines((previous) => ({ ...previous, [match.id]: { status: 'ready', data: events } }));
        } catch (reason: unknown) {
          if (!controller.signal.aborted) {
            console.error('Could not load match timeline:', reason);
            setTimelines((previous) => ({ ...previous, [match.id]: { status: 'error' } }));
          }
        }
      }
    }
    void loadExtras();
    return () => controller.abort();
  }, [profile]);

  const displayName = profile?.gameName ?? gameName;
  const matches = profile?.matches ?? [];
  const visibleMatches = selectedMatchCategory === 'all'
    ? matches
    : matches.filter((match) => getMatchCategory(match) === selectedMatchCategory);
  const champions = profile?.champions ?? [];
  const wins = profile?.wins ?? null;
  const losses = profile?.losses ?? null;
  const winRate = profile?.winRate ?? null;
  const averageKda = profile?.averageKda ?? null;
  const recentWins = matches.filter((match) => match.won === true).length;
  const recentLosses = matches.filter((match) => match.won === false).length;
  const recentResults = recentWins + recentLosses;
  const recentWinRate = recentResults ? recentWins / recentResults : null;
  const positionSummary = summarizePositions(matches.map((match) => match.role));
  const winPatterns = summarizeWinPatterns(matches);

  return (
    <div
      className={`player-profile-page ${isOwnProfile ? 'own-profile' : 'public-profile'}`}
    >
      <header className='player-profile-header'>
        <Link
          className='player-profile-brand'
          to='/'
          aria-label='LevelUp.gg home'
        >
          <span className='player-profile-brand-mark'>L</span>
          <span>
            LevelUp<span>.</span>gg
          </span>
        </Link>
        <nav className='player-profile-nav' aria-label='Profile navigation'>
          <a className='selected' href='#overview'>
            Overview
          </a>
          <a href='#matches'>Matches</a>
          <Link to='/champions'>Champions</Link>
        </nav>
        <Link className='profile-home-link' to='/'>
          <ArrowBackRounded /> Home
        </Link>
      </header>

      <main className='player-profile-main' id='overview'>
        <div className='profile-page-heading'>
          <div>
            <p className='profile-eyebrow'>
              {isOwnProfile ? 'YOUR ACCOUNT' : 'PUBLIC PLAYER PROFILE'}{' '}
              <span>·</span> SEASON 2026
            </p>
            <h1>{isOwnProfile ? 'My profile' : `${displayName}'s profile`}</h1>
          </div>
          <button className='profile-season-select' type='button'>
            Season 2026 <KeyboardArrowDownRounded />
          </button>
        </div>

        {isOwnProfile && loggedIn && !account && !accountLoading && (
          <LinkRiotAccount onLinked={setAccount} />
        )}

        {(loading || error || (isOwnProfile && !profile)) && (
          <p className={`profile-data-message ${error ? 'has-error' : ''}`} role={error ? 'alert' : 'status'}>
            {error ||
              (loading
                ? 'Loading player profile and recent match data…'
                : 'Search for a Riot ID from the home page to load a player profile.')}
          </p>
        )}

        <section
          className='summoner-card'
          aria-label={
            isOwnProfile ? 'Your game account' : 'Public summoner details'
          }
        >
          <div className='summoner-info'>
            <div className='summoner-avatar-wrapper'>
              <div className='summoner-avatar'>
                {profileIcon && !iconError ? (
                  <img
                    src={profileIcon}
                    alt=''
                    onError={() => {
                      console.error('Could not load profile icon image:', profileIcon);
                      setIconError(true);
                    }}
                  />
                ) : displayName.charAt(0).toUpperCase() || '?'}
                <span />
              </div>
              {summonerLevel !== null && (
                <span className='summoner-level' aria-label={`Level ${summonerLevel}`}>{summonerLevel}</span>
              )}
            </div>
            <div>
              <div className='summoner-name-line'>
                <h2>{displayName || 'No player selected'}</h2>
                {(profile?.tagLine || gameTag) && (
                  <span className='summoner-tag'>#{profile?.tagLine ?? gameTag}</span>
                )}
                <span
                  className={`profile-view-badge ${isOwnProfile ? 'owner-badge' : 'public-badge'}`}
                >
                  {isOwnProfile ? 'MY ACCOUNT' : 'PUBLIC'}
                </span>
              </div>
              <p className='summoner-subtitle'>
                North America{' '}
                <span className='region-label'>NA</span>
              </p>
              <p className='summoner-updated'>
                {profile ? 'Profile data loaded from the API' : 'Rank details are not available'}
              </p>
              {iconError && <p className='summoner-updated' role='status'>Profile icon unavailable.</p>}
            </div>
          </div>
          <div className='summoner-rank'>
            <div>
              <span className='rank-queue'>RANKED STATUS</span>
              {rank.status === 'ready' && rank.data ? (
                <div className='rank-summary-list'>
                  <RankSummary label='Solo' queue={rank.data.solo_duo} />
                  <RankSummary label='Flex' queue={rank.data.flex} />
                </div>
              ) : <p>{rank.status === 'error' ? 'Could not load rank.' : rank.status === 'loading' ? 'Loading rank…' : 'Rank unavailable.'}</p>}
            </div>
          </div>
        </section>

        <section className='profile-stat-grid' aria-label='Season statistics'>
          <article>
            <span>WIN RATE</span>
            <strong>
              {formatPercent(winRate)}
            </strong>
            <p>Based on cached match statistics</p>
          </article>
          <article>
            <span>AVERAGE KDA</span>
            <strong>
              {averageKda === null ? '—' : averageKda.toFixed(2)}
              <small className='stat-unit'> KDA</small>
            </strong>
            <p>Average kills / deaths / assists</p>
          </article>
          <article>
            <span>GAMES PLAYED</span>
            <strong>{wins !== null && losses !== null ? wins + losses : '—'}</strong>
            <p>
              {wins === null ? '—' : `${wins}W`} <i>/</i>{' '}
              {losses === null ? '—' : `${losses}L`}
            </p>
          </article>
          <article>
            <span>RECENT MATCHES</span>
            <strong>{matches.length}</strong>
            <p>{loading ? 'Loading…' : 'Most recent cached games'}</p>
          </article>
        </section>

        <div className='profile-dashboard-grid'>
          <div className='profile-dashboard-main'>
            <section className='profile-panel'>
              <div className='profile-panel-heading'>
                <div>
                  <span className='panel-eyebrow'>
                    {isOwnProfile ? 'YOUR FORM' : 'RECENT FORM'}
                  </span>
                  <h2>Recent performance</h2>
                </div>
                <span className='panel-period'>Recent cached games</span>
              </div>
              <div className='performance-summary'>
                <div
                  className='win-rate-ring'
                  style={{
                    background: `conic-gradient(#8cbe91 ${Math.min(100, Math.max(0, (recentWinRate ?? 0) * 100)).toFixed(1)}%, #303a4c 0)`,
                  }}
                >
                  <div>
                    <strong>
                      {formatPercent(recentWinRate)}
                    </strong>
                    <span>WIN RATE</span>
                  </div>
                </div>
                <div className='performance-detail'>
                  <div className='performance-record'>
                    <strong>
                      {recentWins}W <i>/</i> {recentLosses}L
                    </strong>
                    <span>{recentResults} results</span>
                  </div>
                  <p>
                    {isOwnProfile
                      ? 'Recent performance will appear after searching for a Riot ID.'
                      : `${displayName}'s recent performance from cached matches.`}
                  </p>
                  <div
                    className='weekly-activity'
                    aria-label='Recent match results'
                  >
                    {matches.map((match, index) => (
                      <span
                        key={`${match.champion}-${index}`}
                        className={match.won === true ? 'current-day' : ''}
                        style={{ height: match.won === null ? '35%' : match.won ? '84%' : '48%' }}
                      />
                    ))}
                  </div>
                  <div className='activity-labels'>
                    <span>Most recent</span>
                    <span>Oldest shown</span>
                  </div>
                </div>
              </div>
              <div className='profile-position-chart' aria-label='Recent match positions'>
                <h3>Played positions</h3>
                <p>
                  {positionSummary.knownGames} of {matches.length} recent games with a known position
                  {positionSummary.unknownGames > 0 ? ` · ${positionSummary.unknownGames} unavailable` : ''}
                </p>
                {positionSummary.knownGames > 0 ? (
                  <ul>
                    {positionSummary.positions.map((position) => (
                      <li key={position.name}>
                        <span>{position.name}</span>
                        <span className='profile-position-track' aria-hidden='true'>
                          <span style={{ width: `${position.percentage}%` }} />
                        </span>
                        <span>{position.games} · {position.percentage.toFixed(1)}%</span>
                      </li>
                    ))}
                  </ul>
                ) : <p>{loading ? 'Loading positions…' : 'No position data available for recent games.'}</p>}
              </div>
            </section>

            <section className='profile-panel match-history-panel' id='matches'>
              <div className='profile-panel-heading'>
                <div>
                  <span className='panel-eyebrow'>RECENT GAMES</span>
                  <h2>Match history</h2>
                </div>
                <a className='profile-view-all' href='#matches'>
                  View all <span>↗</span>
                </a>
              </div>
              <div className='profile-match-categories' role='group' aria-label='Match categories'>
                {MATCH_CATEGORIES.map((category) => {
                  const count = category.id === 'all'
                    ? matches.length
                    : matches.filter((match) => getMatchCategory(match) === category.id).length;
                  return (
                    <button
                      key={category.id}
                      type='button'
                      className={`profile-match-category ${selectedMatchCategory === category.id ? 'selected' : ''}`}
                      aria-pressed={selectedMatchCategory === category.id}
                      onClick={() => setSelectedMatchCategory(category.id)}
                    >
                      {category.label} <span>{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className='profile-match-list'>
                {visibleMatches.map((match, index) => {
  const extra = matchExtras[match.id];
  return (
    <article className='profile-match-entry' key={match.id || `${match.champion}-${index}`}>
      {extra?.kind === 'arena' ? (
        <ArenaMatchCard match={extra} />
      ) : (
        <SummonersRiftMatchCard
          match={toSummonersRiftMatch(
            match,
            matchLoadouts[match.id],
            runeAssets,
            spellAssets,
            extra?.kind === 'summonersRift' ? extra : undefined,
          )}
        />
      )}
                    <div className='profile-match-details'>
                      <p>CS/min: {match.csPerMin ?? '—'} · Vision: {match.vision ?? '—'} · Runes: {match.runes.join(' / ')}</p>
                      <details>
                        <summary>Item &amp; skill timeline</summary>
                        {timelines[match.id]?.status === 'ready' ? (
                          timelines[match.id].data?.length ? (
                            <ol>{timelines[match.id].data?.map((event, eventIndex) => (
                              <li key={`${event.minute}-${eventIndex}`}>{event.minute} min · {event.description}</li>
                            ))}</ol>
                          ) : <p>No item or skill events found.</p>
                        ) : <p>{timelines[match.id]?.status === 'error' ? 'Timeline unavailable.' : 'Loading timeline…'}</p>}
                      </details>
                    </div>
                  </article> );
                })}
                {!matches.length && (
                  <p className='profile-empty-state'>
                    {loading ? 'Loading recent matches…' : 'No recent matches are available.'}
                  </p>
                )}
                {!!matches.length && !visibleMatches.length && (
                  <p className='profile-empty-state'>No matches in this category.</p>
                )}
              </div>
            </section>
          </div>

          <aside className='profile-dashboard-side'>
            <section className='profile-panel' id='champions'>
              <div className='profile-panel-heading'>
                <div>
                  <span className='panel-eyebrow'>COMFORT PICKS</span>
                  <h2>Top champions</h2>
                </div>
                <Link className='profile-view-all' to='/champions'>
                  All <span>↗</span>
                </Link>
              </div>
              <div className='top-champion-list'>
                {champions.map((champion, index) => (
                  <article className='top-champion-row' key={champion.name}>
                    <ChampionIcon champion={champion} />
                    <div className='top-champion-name'>
                      <strong>{champion.name}</strong>
                      <span>{champion.games} games</span>
                    </div>
                    <div className='top-champion-stats'>
                      <strong>{formatPercent(champion.winRate)}</strong>
                      <span>{champion.kda === null ? '—' : `${champion.kda.toFixed(1)} KDA`}</span>
                    </div>
                    <span className='champion-position'>0{index + 1}</span>
                  </article>
                ))}
              </div>
            </section>

            <section className='profile-panel win-pattern-panel' aria-labelledby='win-pattern-heading'>
              <div className='profile-panel-heading'>
                <div>
                  <span className='panel-eyebrow'>RECENT GAMES</span>
                  <h2 id='win-pattern-heading'>Win patterns</h2>
                </div>
              </div>
              <p className='win-pattern-note'>
                Based on {matches.length} recent matches across all modes. Only known results and
                champions or positions are included; small samples may be misleading.
              </p>
              <div className='win-pattern-groups'>
                {([
                  { title: 'By champion', patterns: winPatterns.champions },
                  { title: 'By position', patterns: winPatterns.positions },
                ]).map(({ title, patterns }) => (
                  <div className='win-pattern-group' key={title}>
                    <h3>{title}</h3>
                    {patterns.length ? (
                      <ul>
                        {patterns.map((pattern) => (
                          <li key={pattern.name}>
                            {title === 'By champion' && (
                              <ChampionIcon champion={{
                                name: pattern.name,
                                icon: matches.find((match) => match.champion.trim() === pattern.name && match.championIcon)?.championIcon ?? null,
                              }} />
                            )}
                            <span className='win-pattern-name'>{pattern.name}</span>
                            <span className='win-pattern-record'>{pattern.wins}W / {pattern.losses}L · {pattern.games} games</span>
                            <strong>{formatPercent(pattern.winRate)}</strong>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>{loading ? 'Loading match data…' : 'No results available.'}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className='profile-panel champion-recommendations' aria-labelledby='champion-recommendations-heading'>
              <div className='profile-panel-heading'>
                <div>
                  <span className='panel-eyebrow'>CHAMPIONS TO TRY</span>
                  <h2 id='champion-recommendations-heading'>Champion recommendations</h2>
                </div>
              </div>
              <p className='champion-recommendations-note'>
                Similar classes to champions you won with, weighted by their recent results.
                Excludes champions in your recent {matches.length} matches, not your full history.
                Class similarity does not predict performance.
              </p>
              {profile && recommendations.status === 'ready' && recommendations.data?.length ? (
                <ul>
                  {recommendations.data.map((recommendation) => (
                    <li key={recommendation.champion.id}>
                      <ChampionIcon champion={recommendation.champion} />
                      <div>
                        <strong>{recommendation.champion.name}</strong>
                        <span>
                          {recommendation.sharedTags.join(' / ')} like {recommendation.similarTo}
                          {' '}({recommendation.wins}W / {recommendation.losses}L)
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className='champion-recommendations-empty' role='status'>
                  {loading || (profile && recommendations.status === 'loading')
                    ? 'Loading recommendations…'
                    : profile && recommendations.status === 'error'
                      ? 'Could not load champion recommendations.'
                      : !profile
                        ? 'Search for a player to see recommendations.'
                        : 'No recommendations available. Recent wins with known champions are needed.'}
                </p>
              )}
            </section>

            <section className='profile-panel profile-teammates'>
              <div className='profile-panel-heading'>
                <div><span className='panel-eyebrow'>RECENT TEAMMATES</span><h2>Frequently played together</h2></div>
              </div>
              <p>Same team in at least two recent games; not necessarily a premade group.</p>
              {teammates.status === 'ready' ? (
                teammates.data?.length ? <ul>
                  {teammates.data.map((mate) => (
                    <li key={mate.puuid}>
                      <TeammateIcon teammate={mate} />
                      <div className='profile-teammate-info'>
                        <Link to={`/profile?gameId=${encodeURIComponent(`${mate.game_name}#${mate.tag_line}`)}`}>{mate.game_name}#{mate.tag_line}</Link>
                        <span>{mate.games_together} games · {mate.wins}W / {mate.losses}L · {mate.win_rate.toFixed(1)}% WR · {mate.frequent_champion}</span>
                      </div>
                    </li>
                  ))}
                </ul> : <p>No frequent teammates found.</p>
              ) : <p>{teammates.status === 'error' ? 'Could not load teammates.' : teammates.status === 'loading' ? 'Loading teammates…' : 'Search for a player to load teammates.'}</p>}
            </section>
          </aside>
        </div>

        <footer className='profile-page-footer'>
          <span>
            LEVELUP.GG <i /> {profile ? 'LIVE API DATA' : 'PLAYER PROFILE'}
          </span>
          <span>
            SUMMONER'S RIFT <i /> NA REGION
          </span>
        </footer>
      </main>
    </div>
  );
}

export default Profile;
