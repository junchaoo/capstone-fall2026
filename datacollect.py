import json
import time
from sqlalchemy.orm import Session
from database import SessionLocal, engine
import models
from riotwatcher import LolWatcher, RiotWatcher, ApiError
import os
from dotenv import load_dotenv

load_dotenv()

RIOT_API_KEY = os.getenv("RIOT_API_KEY")
lol_watcher = LolWatcher(RIOT_API_KEY)
riot_watcher = RiotWatcher(RIOT_API_KEY)

platform_region = "na1"
cluster_region = "americas"

models.Base.metadata.create_all(bind=engine)

def extract_skill_max_order(timeline_data: dict) -> dict[int, list[str]]:
    skill_map = {1: "Q", 2: "W", 3: "E", 4: "R"}
    participant_skills = {i: [] for i in range(1, 11)}

    for frame in timeline_data.get("info", {}).get("frames", []):
        for event in frame.get("events", []):
            if event.get("type") == "SKILL_LEVEL_UP" and event.get("levelUpType") == "NORMAL":
                p_id = event.get("participantId")
                slot = event.get("skillSlot")
                if p_id in participant_skills and slot in skill_map:
                    participant_skills[p_id].append(skill_map[slot])

    max_orders = {}
    for p_id, skill_list in participant_skills.items():
        counts = {"Q": 0, "W": 0, "E": 0}
        order = []
        for s in skill_list:
            if s in counts:
                counts[s] += 1
                if counts[s] == 5 and s not in order:
                    order.append(s)
        for s, _ in sorted(counts.items(), key=lambda x: x[1], reverse=True):
            if s not in order:
                order.append(s)
        max_orders[p_id] = order

    return max_orders

def harvest_high_elo_data():
    db: Session = SessionLocal()
    try:
        challenger = lol_watcher.league.challenger_by_queue(platform_region, "RANKED_SOLO_5x5")
        grandmaster = lol_watcher.league.grandmaster_by_queue(platform_region, "RANKED_SOLO_5x5")
        master = lol_watcher.league.masters_by_queue(platform_region, "RANKED_SOLO_5x5")
        diamond_entries = lol_watcher.league.entries(platform_region, "RANKED_SOLO_5x5", "DIAMOND", "I", page=1)

        all_entries = challenger.get("entries", []) + grandmaster.get("entries", []) + master.get("entries", []) + diamond_entries
        print(f"Total seed players fetched: {len(all_entries)}")

        scanned_matches = set()
        saved_matches = 0

        for idx, entry in enumerate(all_entries[:300], start=1):
            puuid = entry.get("puuid")
            if not puuid:
                summoner_id = entry.get("summonerId")
                if not summoner_id:
                    continue
                try:
                    summoner = lol_watcher.summoner.by_id(platform_region, summoner_id)
                    puuid = summoner["puuid"]
                except ApiError:
                    continue

            try:
                match_ids = lol_watcher.match.matchlist_by_puuid(cluster_region, puuid, count=10)
                
                for m_id in match_ids:
                    if m_id in scanned_matches:
                        continue
                    scanned_matches.add(m_id)

                    if db.query(models.MatchRecord).filter_by(match_id=m_id).first():
                        continue

                    match_data = lol_watcher.match.by_id(cluster_region, m_id)
                    info = match_data["info"]

                    skill_orders_by_pid = {}
                    try:
                        timeline_data = lol_watcher.match.timeline_by_match(cluster_region, m_id)
                        skill_orders_by_pid = extract_skill_max_order(timeline_data)
                    except Exception:
                        skill_orders_by_pid = {}

                    for s_player in info.get("participants", []):
                        p_id = s_player.get("participantId")
                        p_puuid = s_player.get("puuid", "UNKNOWN")
                        is_win = s_player["win"]
                        kills, deaths, assists = s_player["kills"], s_player["deaths"], s_player["assists"]
                        raw_items = [s_player.get(f"item{i}", 0) for i in range(7)]
                        duration_mins = max(1.0, info["gameDuration"] / 60.0)
                        total_cs = s_player.get("totalMinionsKilled", 0) + s_player.get("neutralMinionsKilled", 0)

                        perks = s_player.get("perks", {})
                        styles = perks.get("styles", [])
                        primary_style = styles[0].get("style") if len(styles) > 0 else None
                        keystone_id = styles[0]["selections"][0].get("perk") if len(styles) > 0 and styles[0].get("selections") else None
                        sub_style = styles[1].get("style") if len(styles) > 1 else None

                        all_perks = []
                        for style in styles:
                            for sel in style.get("selections", []):
                                all_perks.append(sel.get("perk"))
                        stat_perks = perks.get("statPerks", {})
                        all_perks.extend([stat_perks.get("offense"), stat_perks.get("flex"), stat_perks.get("defense")])

                        new_match = models.MatchRecord(
                            match_id=m_id, puuid=p_puuid, queue_id=info.get("queueId"),
                            champion_name=s_player["championName"], outcome="Victory" if is_win else "Defeat",
                            win=is_win, kills=kills, deaths=deaths, assists=assists,
                            kda_ratio=round((kills + assists) / max(1, deaths), 2),
                            items_json=json.dumps(raw_items), game_mode=info["gameMode"],
                            game_duration_seconds=info["gameDuration"], cs_total=total_cs,
                            cs_per_min=round(total_cs / duration_mins, 1), vision_score=s_player.get("visionScore", 0),
                            role_played=s_player.get("individualPosition", "UNKNOWN"),
                            primary_style=primary_style, keystone_id=keystone_id, sub_style=sub_style,
                            summoner1_id=s_player.get("summoner1Id"),
                            summoner2_id=s_player.get("summoner2Id"),
                            runes_json=json.dumps(all_perks),
                            skill_order_json=json.dumps(skill_orders_by_pid.get(p_id, []))
                        )
                        db.add(new_match)

                    db.commit()
                    saved_matches += 1
                    if saved_matches % 10 == 0:
                        print(f"[{idx}/300] Saved {saved_matches} matches...")
                    time.sleep(0.15)

            except ApiError as err:
                print(f"[Riot API Error] {err}")
                continue
            except Exception as e:
                print(f"[Error] {e}")
                continue

    finally:
        db.close()
        print("Harvesting complete.")

if __name__ == "__main__":
    harvest_high_elo_data()