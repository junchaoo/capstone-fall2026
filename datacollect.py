import json
import os
import random
import time

from dotenv import load_dotenv
from riotwatcher import ApiError, LolWatcher, RiotWatcher
from sqlalchemy.orm import Session

from database import SessionLocal, engine
import models

load_dotenv()

RIOT_API_KEY = os.getenv("RIOT_API_KEY")
CHECKPOINT_FILE = "harvest_checkpoint.json"

lol_watcher = LolWatcher(RIOT_API_KEY)
riot_watcher = RiotWatcher(RIOT_API_KEY)

platform_region = "na1"
cluster_region = "americas"

models.Base.metadata.create_all(bind=engine)


def load_checkpoint() -> dict:
    if os.path.exists(CHECKPOINT_FILE):
        with open(CHECKPOINT_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            return {
                "seed_cursor": data.get("seed_cursor", 0),
                "seed_puuids": data.get("seed_puuids", []),
                "puuid_offsets": data.get("puuid_offsets", {}),
            }
    return {
        "seed_cursor": 0,
        "seed_puuids": [],
        "puuid_offsets": {},
    }


def save_checkpoint(state: dict) -> None:
    tmp_path = f"{CHECKPOINT_FILE}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
    os.replace(tmp_path, CHECKPOINT_FILE)


def build_seed_puuids(max_diamond_pages: int = 4) -> list[str]:
    challenger = lol_watcher.league.challenger_by_queue(platform_region, "RANKED_SOLO_5x5")
    grandmaster = lol_watcher.league.grandmaster_by_queue(platform_region, "RANKED_SOLO_5x5")
    master = lol_watcher.league.masters_by_queue(platform_region, "RANKED_SOLO_5x5")

    diamond_entries = []
    for division in ("I", "II", "III", "IV"):
        for page in range(1, max_diamond_pages + 1):
            try:
                entries = lol_watcher.league.entries(
                    platform_region, "RANKED_SOLO_5x5", "DIAMOND", division, page=page
                )
                if not entries:
                    break
                diamond_entries.extend(entries)
                time.sleep(0.1)
            except ApiError:
                break

    all_entries = (
        challenger.get("entries", [])
        + grandmaster.get("entries", [])
        + master.get("entries", [])
        + diamond_entries
    )
    print(f"Total raw league entries fetched: {len(all_entries)}")

    puuids: list[str] = []
    seen = set()

    for entry in all_entries:
        puuid = entry.get("puuid")
        if not puuid:
            summoner_id = entry.get("summonerId")
            if not summoner_id:
                continue
            try:
                summoner = lol_watcher.summoner.by_id(platform_region, summoner_id)
                puuid = summoner.get("puuid")
                time.sleep(0.05)
            except ApiError:
                continue

        if puuid and puuid not in seen:
            seen.add(puuid)
            puuids.append(puuid)

    random.shuffle(puuids)
    return puuids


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


def harvest_high_elo_data(
    batch_seeds: int = 500,
    matches_per_seed: int = 20,
    include_timeline: bool = False,
):
    db: Session = SessionLocal()
    checkpoint = load_checkpoint()

    try:
        # Top up the seed pool whenever fewer than `batch_seeds` remain ahead of `seed_cursor`
        remaining_seeds = len(checkpoint["seed_puuids"]) - checkpoint["seed_cursor"]
        if remaining_seeds < batch_seeds:
            print("Expanding seed pool from Challenger -> Diamond IV...")
            fresh_puuids = build_seed_puuids(max_diamond_pages=4)
            existing_pool = set(checkpoint["seed_puuids"])
            new_unique_seeds = [p for p in fresh_puuids if p not in existing_pool]
            checkpoint["seed_puuids"].extend(new_unique_seeds)
            save_checkpoint(checkpoint)
            print(f"Added {len(new_unique_seeds)} new seed PUUIDs (total pool: {len(checkpoint['seed_puuids'])})")

        existing_ids = {
            row[0] for row in db.query(models.MatchRecord.match_id).distinct().all() if row[0]
        }
        scanned_matches = set(existing_ids)
        saved_matches = 0

        start_idx = checkpoint["seed_cursor"]
        end_idx = min(start_idx + batch_seeds, len(checkpoint["seed_puuids"]))
        print(f"Resuming from seed index {start_idx} up to {end_idx} (DB unique matches: {len(existing_ids)})")

        for idx in range(start_idx + 1, end_idx + 1):
            puuid = checkpoint["seed_puuids"][idx - 1]
            checkpoint["seed_cursor"] = idx

            offset = checkpoint["puuid_offsets"].get(puuid, 0)

            try:
                match_ids = lol_watcher.match.matchlist_by_puuid(
                    cluster_region,
                    puuid,
                    start=offset,
                    count=matches_per_seed,
                    queue=420,
                )
                checkpoint["puuid_offsets"][puuid] = offset + len(match_ids)

                for m_id in match_ids:
                    if m_id in scanned_matches:
                        continue
                    scanned_matches.add(m_id)

                    if db.query(models.MatchRecord).filter_by(match_id=m_id).first():
                        continue

                    match_data = lol_watcher.match.by_id(cluster_region, m_id)
                    info = match_data["info"]

                    skill_orders_by_pid = {}
                    if include_timeline:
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
                        role_bound_item = s_player.get("roleBoundItem", 0)
                        if role_bound_item:
                            raw_items.append(role_bound_item)

                        duration_mins = max(1.0, info["gameDuration"] / 60.0)
                        total_cs = s_player.get("totalMinionsKilled", 0) + s_player.get("neutralMinionsKilled", 0)

                        perks = s_player.get("perks", {})
                        styles = perks.get("styles", [])
                        primary_style = styles[0].get("style") if len(styles) > 0 else None
                        keystone_id = (
                            styles[0]["selections"][0].get("perk")
                            if len(styles) > 0 and styles[0].get("selections")
                            else None
                        )
                        sub_style = styles[1].get("style") if len(styles) > 1 else None

                        all_perks = []
                        for style in styles:
                            for sel in style.get("selections", []):
                                all_perks.append(sel.get("perk"))
                        stat_perks = perks.get("statPerks", {})
                        all_perks.extend([
                            stat_perks.get("offense"),
                            stat_perks.get("flex"),
                            stat_perks.get("defense"),
                        ])

                        new_match = models.MatchRecord(
                            match_id=m_id,
                            puuid=p_puuid,
                            queue_id=info.get("queueId"),
                            champion_name=s_player["championName"],
                            outcome="Victory" if is_win else "Defeat",
                            win=is_win,
                            kills=kills,
                            deaths=deaths,
                            assists=assists,
                            kda_ratio=round((kills + assists) / max(1, deaths), 2),
                            items_json=json.dumps(raw_items),
                            game_mode=info["gameMode"],
                            game_duration_seconds=info["gameDuration"],
                            cs_total=total_cs,
                            cs_per_min=round(total_cs / duration_mins, 1),
                            vision_score=s_player.get("visionScore", 0),
                            role_played=s_player.get("individualPosition", "UNKNOWN"),
                            primary_style=primary_style,
                            keystone_id=keystone_id,
                            sub_style=sub_style,
                            summoner1_id=s_player.get("summoner1Id"),
                            summoner2_id=s_player.get("summoner2Id"),
                            runes_json=json.dumps(all_perks),
                            skill_order_json=json.dumps(skill_orders_by_pid.get(p_id, [])),
                            champLevel = s_player.get("champLevel")
                        )
                        db.add(new_match)

                    db.commit()
                    saved_matches += 1
                    if saved_matches % 10 == 0:
                        save_checkpoint(checkpoint)
                        print(f"[Seed {idx}/{end_idx}] Saved {saved_matches} new matches...")
                    time.sleep(0.15)

                save_checkpoint(checkpoint)

            except ApiError as err:
                db.rollback()
                save_checkpoint(checkpoint)
                print(f"[Riot API Error] {err}")
                continue
            except Exception as e:
                db.rollback()
                save_checkpoint(checkpoint)
                print(f"[Error] {e}")
                continue

        print(f"Batch complete. Newly saved matches: {saved_matches}")

    finally:
        save_checkpoint(checkpoint)
        db.close()
        print("Harvesting complete.")


if __name__ == "__main__":
    harvest_high_elo_data()