"""
GET /leaderboard             -> every saved player, best LP first
GET /leaderboard?region=NA   -> just one region
"""
import time
from urllib.parse import quote

import requests
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from models import LadderEntry
from refresh_leaderboard import API_KEY, REGIONS

router = APIRouter(prefix="/leaderboard", tags=["leaderboard"])


class EntryOut(BaseModel):
    id: str
    name: str
    tag: str
    region: str
    tier: str
    lp: int
    wins: int
    losses: int


class LeaderboardOut(BaseModel):
    updatedAt: str | None = None   #when the data was last fetched from riot
    entries: list[EntryOut]


@router.get("", response_model=LeaderboardOut)
def get_leaderboard(region: str | None = None, db: Session = Depends(get_db)):
    query = db.query(LadderEntry)
    if region:
        query = query.filter(LadderEntry.region == region.upper())
    rows = query.order_by(LadderEntry.lp.desc()).all()

    updated = max((r.updated_at for r in rows), default=None)
    return LeaderboardOut(
        updatedAt=updated.isoformat() + "Z" if updated else None,
        entries=[
            EntryOut(
                id=f"{r.region}-{r.id}",
                name=r.game_name or "Unknown player",
                tag=r.tag_line,
                region=r.region,
                tier=r.tier,
                lp=r.lp,
                wins=r.wins,
                losses=r.losses,
            )
            for r in rows
        ],
    )

ALLOWED_REGIONS = ["NA", "EUW", "EUNE", "KR", "JP", "BR", "OCE"]
CACHE_SECONDS = 120  # repeat searches within 2 minutes dont use Riot requests


class LookupOut(BaseModel):
    name: str
    tag: str
    region: str
    ranked: bool
    tier: str | None = None
    division: str | None = None
    lp: int = 0
    wins: int = 0
    losses: int = 0


_lookup_cache: dict[tuple[str, str, str], tuple[float, LookupOut]] = {}


def _riot_get(host: str, path: str):
    response = requests.get(
        f"https://{host}.api.riotgames.com{path}",
        headers={"X-Riot-Token": API_KEY},
        timeout=15,
    )
    return response.json()


@router.get("/lookup", response_model=LookupOut)
def lookup_player(region: str, name: str, tag: str):
    region = region.upper()
    if region not in ALLOWED_REGIONS:
        raise HTTPException(status_code=422, detail="Pick one of the supported regions.")
    name, tag = name.strip(), tag.strip().lstrip("#")
    if not name or not tag:
        raise HTTPException(status_code=422, detail="Enter a Riot ID like Name#TAG.")

    key = (region, name.lower(), tag.lower())
    cached = _lookup_cache.get(key)
    if cached and time.time() - cached[0] < CACHE_SECONDS:
        return cached[1]

    platform, account_host = REGIONS[region]
    account = _riot_get(
        account_host,
        f"/riot/account/v1/accounts/by-riot-id/{quote(name, safe='')}/{quote(tag, safe='')}",
    )
    if not account:
        raise HTTPException(status_code=404, detail="No player found with that Riot ID.")
    
    entries = _riot_get(platform, f"/lol/league/v4/entries/by-puuid/{account['puuid']}") or []
    solo = next((e for e in entries if e.get("queueType") == "RANKED_SOLO_5x5"), None)

    result = LookupOut(
        name=account.get("gameName", name),
        tag=account.get("tagLine", tag),
        region=region,
        ranked=solo is not None,
        tier=solo["tier"].title() if solo else None,
        division=solo.get("rank") if solo else None,
        lp=solo.get("leaguePoints", 0) if solo else 0,
        wins=solo.get("wins", 0) if solo else 0,
        losses=solo.get("losses", 0) if solo else 0,
    )
    _lookup_cache[key] = (time.time(), result)
    return result