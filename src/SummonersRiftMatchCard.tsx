import type { SummonersRiftMatch } from './match';
import './MatchHistory.css';
import Slot from './Slot';
import { timeAgo } from './timeAgo';

interface SummonersRiftMatchCardProps
{
  match: SummonersRiftMatch;
}
 
  const ROLE_ICONS: Record<string, string> = 
  {
    TOP: '/role_icons/toplane_icon.png',
    JUNGLE: '/role_icons/jungle_icon.png',
    MIDDLE: '/role_icons/midlane_icon.png',
    BOTTOM: '/role_icons/botlane_icon.png',
    UTILITY: '/role_icons/support_icon.png',
  };

  const QUEUE_NAMES: Record<number, string> = 
  {
    420: 'Ranked Solo/Duo',
    430: 'Blind Pick',
    440: 'Ranked Flex',
    400: 'Normal Draft',
    450: 'ARAM',
    480: 'Swiftplay',
    710: 'Ranked 5s',
    1750: 'Arena'
  };

export default function SummonersRiftMatchCard({ match }: SummonersRiftMatchCardProps) 
{
  const roleIcon = ROLE_ICONS[match.teamPosition];

  const queueName = QUEUE_NAMES[match.queueId] ?? `Queue ${match.queueId}`;

  const [spell1, spell2] = match.summonerSpellIconUrls; // spell1 on D hotkey, spell2 on F hotkey

  const KDA = match.deaths === 0 ? 'Perfect' : ((match.kills + match.assists) / match.deaths).toFixed(2);

  const minutes = Math.floor(match.gameDuration / 60);
  const seconds = match.gameDuration % 60;

  const csPerMin = (match.cs / (match.gameDuration / 60)).toFixed(1);

  const [item0, item1, item2, item3, item4, item5, trinket] = match.itemIconUrls; 

  // KP = kill participation
  const KP = match.teamKills > 0 ? Math.round(((match.kills + match.assists) / match.teamKills) * 100) : 0;
  
 
  return (
    <div className={`match-card match-card--rift ${match.win ? 'match-card--win' : 'match-card--loss'}`}>
  
      {/* champion and role and match date*/}
      <div className="match-card__champion-col">
        <span className="match-card__queue">{queueName}</span>

        <div className="match-card__champion-row">
          <div className="match-card__portrait">
            <div className="match-card__champion-wrapper">
              <img src={match.championIconUrl} alt={match.championName} className="match-card__champion" />
            </div>
            <span className="match-card__level">{match.champLevel}</span>
            {roleIcon && <img src={roleIcon} alt={match.teamPosition} className="match-card__role" />}
          </div>
          
          
          {/* summoner spells and runes */}
          <div className="match-card__loadout">
            <div className="match-card__spells">
              <Slot url={spell1} title={match.summonerSpellTooltips[0]} className="match-card__slot--spell"/>
              <Slot url={spell2} title={match.summonerSpellTooltips[1]} className="match-card__slot--spell"/>

            </div>
            <div className="match-card__runes">
              <Slot url={match.keystoneIconUrl} title={match.keystoneTooltip} className="match-card__slot--rune match-card__slot--keystone"/>
              <Slot url={match.secondaryTreeIconUrl} title={match.secondaryTreeTooltip} className="match-card__slot--rune match-card__slot--secondary"/>
            </div>
          </div>
        </div>
        <span className="match-card__champion-name">{match.championName}</span>
        <span className="match-card__date">{timeAgo(match.gameEndTimestamp)}</span>
      </div>
    
      {/* victory/death and match duration */}
      <div className="match-card__info">
        <span className="match-card__result">{match.win ? 'Victory' : 'Defeat'}</span>
        <span className="match-card__duration">
          {minutes}m {seconds}s
        </span>
      </div>

      {/* KDA, KDA ratio, CS, kill participation*/}
      <div className="match-card__stats">
        <span className="match-card__kda-text">
          {match.kills} / {match.deaths} / {match.assists}
        </span>
        <span className="match-card__kda-ratio">{KDA} KDA</span>
        <span className="match-card__cs"> {match.cs} CS ({csPerMin}) </span>
        <span className="match-card__kp">{KP}% KP</span>
      </div>

      {/* items + tricket and vision score */}
      <div className="match-card__build">
        <Slot url={item0} title={match.itemTooltips[0]} className="match-card__slot--item"/>
        <Slot url={item1} title={match.itemTooltips[1]} className="match-card__slot--item"/>
        <Slot url={item2} title={match.itemTooltips[2]} className="match-card__slot--item"/>
        <Slot url={trinket} title={match.itemTooltips[6]} className="match-card__slot--trinket"/>

        <div className="match-card__vision" title="Vision score">
          <span className="match-card__vision-value">{match.visionScore}</span>
        </div>

        <Slot url={item3} title={match.itemTooltips[3]} className="match-card__slot--item"/>
        <Slot url={item4} title={match.itemTooltips[4]} className="match-card__slot--item"/>
        <Slot url={item5} title={match.itemTooltips[5]} className="match-card__slot--item"/>
        <Slot url={match.questItemIconUrl} title={match.questItemTooltip} className="match-card__slot--trinket"/>
      </div>

      {/* players in the match */}
      <div className="match-card__players">
        {match.players.map((p) => (
          <div key={p.puuid} className={`match-card__player ${p.isMe ? 'match-card__player--me' : ''}`}>
            <img src={p.championIconUrl} alt={p.championName} className="match-card__player-icon" />
            <span className="match-card__player-name" title={`${p.name}#${p.tagLine}`}>{p.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}