from sqlalchemy import Column, Integer, String, Boolean, Float
from database import Base

class Player(Base):
    __tablename__ = "players"
    id = Column(Integer, primary_key=True, index=True)
    puuid = Column(String, unique=True, index=True)
    game_name = Column(String, index=True)
    tag_line = Column(String, index=True)
    summoner_level = Column(Integer, default=0)

class MatchRecord(Base):
    __tablename__ = "match_records"
    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(String, index=True)
    puuid = Column(String, index=True)
    queue_id = Column(Integer, nullable=True)
    champion_name = Column(String, index=True)
    outcome = Column(String)
    win = Column(Boolean)
    kills = Column(Integer)
    deaths = Column(Integer)
    assists = Column(Integer)
    kda_ratio = Column(Float)
    items_json = Column(String)
    game_mode = Column(String)
    game_duration_seconds = Column(Integer)
    cs_total = Column(Integer)
    cs_per_min = Column(Float)
    vision_score = Column(Integer)
    role_played = Column(String, index=True)
    primary_style = Column(Integer, nullable=True)
    keystone_id = Column(Integer, nullable=True)
    sub_style = Column(Integer, nullable=True)

    summoner1_id = Column(Integer, nullable=True)
    summoner2_id = Column(Integer, nullable=True)
    runes_json = Column(String, nullable=True)
    skill_order_json = Column(String, nullable=True)

class ChampionRankingSnapshot(Base):
    __tablename__ = "champion_ranking_snapshots"

    id = Column(Integer, primary_key=True)
    players_json = Column(String, nullable=False, default="{}")
    updated_at = Column(String, nullable=True)
    last_attempt_at = Column(String, nullable=True)
    status = Column(String, nullable=False, default="pending")
    error = Column(String, nullable=True)
    player_count = Column(Integer, nullable=False, default=0)