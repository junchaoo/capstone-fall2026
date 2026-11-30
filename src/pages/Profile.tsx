import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { summarizePositions } from './profilePositions';
import { getMatchCategory, type MatchCategory } from './profileMatchCategories';
import { summarizeWinPatterns } from './profileWinPatterns';
import { parseChampionCatalog, recommendChampions, type ChampionRecommendation } from './profileChampionRecommendations';
import { useAuth } from '../auth';
import { useLinkedAccount } from '../api/me'
import LinkRiotAccount from '../components/LinkRiotAccount';
import './Profile.css';


type JsonRecord = Record<string, unknown>;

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
    runes: Array.isArray(match.runes) ? match.runes.map((raw: unknown) => {
      const rune = asRecord(raw);
      return typeof rune?.name === 'string' ? rune.name : typeof rune?.id === 'number' ? `ID ${rune.id}` : '—';
    }) : ['—', '—', '—'],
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
      }
      if (!gameName || !gameTag) {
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
        const response = await fetchJson(
          `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`,
          controller.signal,
        );
        const catalog = parseChampionCatalog(response, version);
        if (!controller.signal.aborted) {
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
                {visibleMatches.map((match, index) => (
                  <article className='profile-match-entry' key={match.id || `${match.champion}-${index}`}>
                    <div className={`profile-match-row ${match.won === null ? '' : match.won ? 'match-win' : 'match-loss'}`}>
                    <div
                      className='profile-champion-icon'
                    >
                      {match.champion.charAt(0).toUpperCase()}
                    </div>
                    <div className='match-queue-info'>
                      <strong>{match.result}</strong>
                      <span>
                        {match.role} <i /> {match.duration}
                      </span>
                    </div>
                    <div className='match-kda-info'>
                      <strong>{match.kda}</strong>
                      <span>{match.cs}</span>
                    </div>
                    </div>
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
                  </article>
                ))}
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
