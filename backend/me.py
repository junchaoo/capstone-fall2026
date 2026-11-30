"""
GET    /me/riot the Riot account linked to this user 
PUT    /me/riot link (or change) the account
DELETE /me/riot unlink it
"""

from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from deps import get_current_email
from leaderboard import _riot_get
from models import LinkedAccount

router = APIRouter(prefix="/me", tags=["me"])

#The profile page only supports North America for now
REGION = "NA"
ACCOUNT_HOST = "americas"


class RiotIdIn(BaseModel):
    name: str
    tag: str


class LinkedAccountOut(BaseModel):
    gameName: str
    tagLine: str
    region: str


def _to_out(row: LinkedAccount) -> LinkedAccountOut:
    return LinkedAccountOut(gameName=row.game_name, tagLine=row.tag_line, region=row.region)


@router.get("/riot", response_model=LinkedAccountOut | None)
def get_linked_account(email: str = Depends(get_current_email), db: Session = Depends(get_db)):
    row = db.query(LinkedAccount).filter(LinkedAccount.email == email.lower()).first()
    return _to_out(row) if row else None


@router.put("/riot", response_model=LinkedAccountOut)
def link_account(payload: RiotIdIn, email: str = Depends(get_current_email), db: Session = Depends(get_db)):
    name, tag = payload.name.strip(), payload.tag.strip().lstrip("#")
    if not name or not tag:
        raise HTTPException(status_code=422, detail="Enter a Riot ID like Name#TAG.")

    #ask Riot for the account, which also gives us the correct spelling and the player ID
    account = _riot_get(
        ACCOUNT_HOST,
        f"/riot/account/v1/accounts/by-riot-id/{quote(name, safe='')}/{quote(tag, safe='')}",
    )
    if not account:
        raise HTTPException(status_code=404, detail="No player found with that Riot ID.")

    row = db.query(LinkedAccount).filter(LinkedAccount.email == email.lower()).first()
    if row is None:
        row = LinkedAccount(email=email.lower())
        db.add(row)
    row.region = REGION
    row.puuid = account["puuid"]
    row.game_name = account.get("gameName", name)
    row.tag_line = account.get("tagLine", tag)
    db.commit()
    db.refresh(row)
    return _to_out(row)


@router.delete("/riot", status_code=204)
def unlink_account(email: str = Depends(get_current_email), db: Session = Depends(get_db)):
    db.query(LinkedAccount).filter(LinkedAccount.email == email.lower()).delete()
    db.commit()
    return Response(status_code=204)