import json
import os
import time
from collections import Counter

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
import httpx
from riotwatcher import ApiError, LolWatcher, RiotWatcher
from sqlalchemy.orm import Session

from database import get_db
import itr
from itr import (
    CORE_QUEUES,
    get_item_details,
    get_rune_details,
    get_spell_details,
)
import models

load_dotenv()

RIOT_API_KEY = os.getenv("RIOT_API_KEY")
router = APIRouter(tags=["Analytics & Matches"])

lol_watcher = LolWatcher(RIOT_API_KEY)
riot_watcher = RiotWatcher(RIOT_API_KEY)

CLUSTER_MAPPING = {
    "americas": "americas",
    "na": "americas",
    "na1": "americas",
    "br1": "americas",
    "europe": "europe",
    "euw1": "europe",
    "asia": "asia",
    "kr": "asia",
}

PLATFORM_MAPPING = {
    "americas": "na1",
    "na": "na1",
    "na1": "na1",
    "br1": "br1",
    "europe": "euw1",
    "euw1": "euw1",
    "asia": "kr",
    "kr": "kr",
}

# Standard / Tier 2 boot IDs
TIER2_BOOTS_IDS = {3006, 3009, 3020, 3047, 3111, 3117, 3158}

# 2026 Role Quest Tier 3 upgraded boot IDs
TIER3_BOOTS_IDS = {3170, 3171, 3172, 3173, 3174, 3175, 3176}

ALL_BOOTS_IDS = TIER2_BOOTS_IDS | TIER3_BOOTS_IDS

# Jungle companion / pet IDs (verify any extra pet/quest IDs in your DB if needed)
JUNGLE_PET_IDS = {1101, 1102, 1103, 1105, 1106, 1107}

STARTER_IDS = {1054, 1055, 1056, 1083, 1120, 2003, 2033, 3858, 3859, 3860, 3865}

COMPONENT_EXCLUSIONS = {
    1018, 1036, 1037, 1042, 1052, 1053, 1011, 1028, 1029, 1031,
    1033, 1038, 1043, 1057, 1058, 2003, 2019, 2055, 2422, 3024,
    3044, 3051, 3057, 3066, 3067, 3070, 3076, 3077, 3082, 3086,
    3108, 3113, 3114, 3123, 3133, 3134, 3140, 3145, 3147, 3155,
    3191, 3211, 3340, 3363, 3364, 3801, 3802, 3803, 4630, 4632,
    4642, 6660, 6670,
}

CHAMPION_TIPS_CACHE: dict[str, dict] = {}


def _resolve_ddragon_champion_id(champion_name: str) -> str:
    clean_query = "".join(ch for ch in champion_name.strip().lower() if ch.isalnum())
    aliases = {
        "wukong": "MonkeyKing",
        "nunuwillump": "Nunu",
        "renataglasc": "Renata",
    }
    if clean_query in aliases:
        return aliases[clean_query]

    for champ in itr.CHAMPION_MAP.values():
        champ_id = str(champ.get("id", ""))
        champ_display = str(champ.get("name", ""))
        norm_id = "".join(ch for ch in champ_id.lower() if ch.isalnum())
        norm_name = "".join(ch for ch in champ_display.lower() if ch.isalnum())
        if clean_query in (norm_id, norm_name) and champ_id:
            return champ_id

    return champion_name.strip()


def normalize_role_variants(role: str) -> list[str]:
    role_upper = role.strip().upper()
    if role_upper in ["BOT", "BOTTOM", "ADC"]:
        return ["BOT", "BOTTOM"]
    if role_upper in ["MID", "MIDDLE"]:
        return ["MID", "MIDDLE"]
    if role_upper in ["SUP", "SUPPORT", "UTILITY"]:
        return ["SUP", "UTILITY"]
    if role_upper in ["JG", "JUNGLE"]:
        return ["JG", "JUNGLE"]
    return [role_upper]


def parse_item_ids(items_json_str: str | None) -> list[int]:
    if not items_json_str:
        return []
    try:
        parsed = json.loads(items_json_str)
    except (TypeError, ValueError):
        return []
    if not isinstance(parsed, list):
        return []
    ids: list[int] = []
    for x in parsed:
        if isinstance(x, bool):
            continue
        if isinstance(x, (int, float)):
            ids.append(int(x))
        elif isinstance(x, str) and x.strip().isdigit():
            ids.append(int(x.strip()))
    return ids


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


def resolve_item_metadata(item_id: int) -> dict:
    item_info = get_item_details([item_id])
    name, icon = "Unknown", ""
    if isinstance(item_info, dict):
        details = item_info.get(str(item_id)) or item_info.get(item_id, {})
        name = details.get("name", "Unknown")
        icon = details.get("icon", "")
    elif isinstance(item_info, list) and len(item_info) > 0:
        name = item_info[0].get("name", "Unknown")
        icon = item_info[0].get("icon", "")
    return {"item_id": item_id, "name": name, "icon": icon}


def resolve_spell_metadata(spell_id: int) -> dict:
    spell_info = get_spell_details([spell_id])
    name, icon = f"Spell {spell_id}", ""
    if isinstance(spell_info, dict):
        details = spell_info.get(str(spell_id)) or spell_info.get(spell_id, {})
        name = details.get("name", name)
        icon = details.get("icon", "")
    elif isinstance(spell_info, list) and len(spell_info) > 0:
        name = spell_info[0].get("name", name)
        icon = spell_info[0].get("icon", "")
    return {"spell_id": spell_id, "name": name, "icon": icon}


@router.get("/api/player/{region}/{game_name}/{tag_line}")
def get_or_fetch_player(region: str, game_name: str, tag_line: str, db: Session = Depends(get_db)):
    clean_region = region.strip().lower()
    cluster_region = CLUSTER_MAPPING.get(clean_region, "americas")
    platform_region = PLATFORM_MAPPING.get(clean_region, "na1")

    db_player = (
        db.query(models.Player)
        .filter(
            models.Player.game_name.ilike(game_name),
            models.Player.tag_line.ilike(tag_line),
        )
        .first()
    )

    if db_player:
        if db_player.summoner_level == 0:
            try:
                summoner_info = lol_watcher.summoner.by_puuid(platform_region, db_player.puuid)
                db_player.summoner_level = summoner_info.get("summonerLevel", 0)
                db.commit()
                db.refresh(db_player)
            except ApiError as err:
                print(f"[RIOT API WARNING] {err}")
        return {"source": "database_cache", "data": db_player}

    try:
        account = riot_watcher.account.by_riot_id(cluster_region, game_name, tag_line)
        level = 0
        try:
            summoner_info = lol_watcher.summoner.by_puuid(platform_region, account["puuid"])
            level = summoner_info.get("summonerLevel", 0)
        except ApiError as err:
            print(f"[RIOT API WARNING] {err}")

        db_player = db.get(models.Player, account["puuid"])
        if db_player:
            db_player.game_name = account["gameName"]
            db_player.tag_line = account["tagLine"]
            db_player.summoner_level = level or db_player.summoner_level
        else:
            db_player = models.Player(
                puuid=account["puuid"],
                game_name=account["gameName"],
                tag_line=account["tagLine"],
                summoner_level=level,
            )
            db.add(db_player)
        db.commit()
        db.refresh(db_player)
    except ApiError as err:
        raise HTTPException(status_code=400, detail=f"Could not fetch account: {err}")

    return {"source": "live_api_fetch", "data": db_player}


@router.get("/api/rank/{region}/{game_name}/{tag_line}")
async def get_player_rank_by_riot_id(region: str, game_name: str, tag_line: str):
    clean_region = region.strip().lower()
    cluster_region = CLUSTER_MAPPING.get(clean_region, "americas")
    platform_region = PLATFORM_MAPPING.get(clean_region, "na1")

    try:
        account = riot_watcher.account.by_riot_id(cluster_region, game_name, tag_line)
        puuid = account["puuid"]

        async with httpx.AsyncClient(timeout=10.0) as client:
            headers = {"X-Riot-Token": RIOT_API_KEY}
            url = f"https://{platform_region}.api.riotgames.com/lol/league/v4/entries/by-puuid/{puuid}"
            res = await client.get(url, headers=headers)
            league_entries = res.json() if res.status_code == 200 else []

        solo_queue = next((e for e in league_entries if e["queueType"] == "RANKED_SOLO_5x5"), None)
        flex_queue = next((e for e in league_entries if e["queueType"] == "RANKED_FLEX_SR"), None)

        def format_queue(entry):
            if not entry:
                return {
                    "tier": "UNRANKED",
                    "rank": "",
                    "lp": 0,
                    "wins": 0,
                    "losses": 0,
                    "winrate": 0.0,
                }
            wins, losses = entry["wins"], entry["losses"]
            total = max(1, wins + losses)
            return {
                "tier": entry["tier"],
                "rank": entry["rank"],
                "lp": entry["leaguePoints"],
                "wins": wins,
                "losses": losses,
                "winrate": round((wins / total) * 100, 1),
            }

        return {
            "game_name": game_name,
            "tag_line": tag_line,
            "puuid": puuid,
            "solo_duo": format_queue(solo_queue),
            "flex": format_queue(flex_queue),
        }
    except ApiError as err:
        raise HTTPException(status_code=400, detail=f"Could not retrieve rank: {err}")


@router.get("/api/matches/{region}/{puuid}")
def get_player_matches(region: str, puuid: str, count: int = 20, start: int = 0, queue: int | None = None):
    clean_puuid = puuid.strip()
    cluster_region = CLUSTER_MAPPING.get(region.strip().lower(), "americas")
    kwargs = {"region": cluster_region, "puuid": clean_puuid, "start": start, "count": min(count, 100)}
    if queue is not None and queue in CORE_QUEUES:
        kwargs["queue"] = queue
    try:
        match_ids = lol_watcher.match.matchlist_by_puuid(**kwargs)
        return {"puuid": clean_puuid, "queue_filter": queue, "match_ids": match_ids}
    except ApiError as err:
        raise HTTPException(status_code=400, detail="Could not fetch match list.")


@router.post("/api/matches/{region}/{puuid}/batch-cache")
def batch_cache_matches(
    region: str,
    puuid: str,
    count: int = 200,
    queue: int | None = None,
    db: Session = Depends(get_db),
):
    clean_puuid = puuid.strip()
    cluster_region = CLUSTER_MAPPING.get(region.strip().lower(), "americas")

    target_count = min(max(count, 1), 500)
    match_ids = []
    start = 0
    chunk_size = 100

    try:
        while len(match_ids) < target_count:
            current_fetch_count = min(chunk_size, target_count - len(match_ids))
            kwargs = {
                "region": cluster_region,
                "puuid": clean_puuid,
                "start": start,
                "count": current_fetch_count,
            }
            if queue is not None and queue in CORE_QUEUES:
                kwargs["queue"] = queue

            chunk_ids = lol_watcher.match.matchlist_by_puuid(**kwargs)
            if not chunk_ids:
                break

            match_ids.extend(chunk_ids)
            start += len(chunk_ids)

            if len(chunk_ids) < current_fetch_count:
                break
    except ApiError as err:
        raise HTTPException(status_code=400, detail=f"Could not retrieve match list for batch caching: {err}")

    cached_count = 0
    for match_id in match_ids:
        if db.query(models.MatchRecord).filter_by(match_id=match_id).first():
            continue
        try:
            match_data = lol_watcher.match.by_id(cluster_region, match_id)
            info = match_data["info"]

            skill_orders_by_pid = {}
            try:
                timeline_data = lol_watcher.match.timeline_by_match(cluster_region, match_id)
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
                    match_id=match_id,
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
                )
                db.add(new_match)

            db.commit()
            cached_count += 1
            time.sleep(0.12)
        except Exception:
            db.rollback()
            continue

    return {
        "status": "success",
        "total_matches_scanned": len(match_ids),
        "newly_cached_matches": cached_count,
    }


@router.get("/api/match/{region}/{match_id}/timeline/summary")
def get_all_participants_timeline_summary(
    region: str,
    match_id: str,
    start_minute: float = 0.0,
    end_minute: float = 60.0,
):
    cluster_region = CLUSTER_MAPPING.get(region.strip().lower(), "americas")

    try:
        match_data = lol_watcher.match.by_id(cluster_region, match_id)
        participants_raw = match_data.get("info", {}).get("participants", [])

        if not participants_raw:
            raise HTTPException(status_code=404, detail="Match details found, but participant list is empty")

        participant_map = {}
        for p in participants_raw:
            p_id = p["participantId"]
            game_name = p.get("riotIdGameName") or p.get("summonerName") or "Unknown"
            tag_line = p.get("riotIdTagline") or ""

            participant_map[p_id] = {
                "participant_id": p_id,
                "puuid": p.get("puuid", ""),
                "game_name": game_name,
                "tag_line": tag_line,
                "champion_name": p.get("championName", "Unknown"),
                "team_id": p.get("teamId"),
                "role": p.get("individualPosition", "UNKNOWN"),
            }

        timeline_data = lol_watcher.match.timeline_by_match(cluster_region, match_id)

    except HTTPException as he:
        raise he
    except ApiError as err:
        raise HTTPException(status_code=400, detail=f"Riot API Error: {err}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

    SKILL_SLOT_MAP = {1: "Q", 2: "W", 3: "E", 4: "R"}
    players_timeline = {p_id: {"item_events": [], "skill_events": []} for p_id in participant_map}

    frames = timeline_data.get("info", {}).get("frames", [])
    for frame in frames:
        timestamp_min = round(frame.get("timestamp", 0) / 60000.0, 1)

        if timestamp_min < start_minute or timestamp_min > end_minute:
            continue

        for event in frame.get("events", []):
            p_id = event.get("participantId")
            if p_id in players_timeline:
                event_type = event.get("type")

                if event_type in ["ITEM_PURCHASED", "ITEM_SOLD", "ITEM_UNDO"]:
                    item_id = event.get("itemId")
                    item_info = (
                        get_item_details([item_id])[0]
                        if item_id
                        else {"id": 0, "name": "Empty", "icon": ""}
                    )
                    players_timeline[p_id]["item_events"].append({
                        "minute": timestamp_min,
                        "action": event_type,
                        "item": item_info,
                    })

                elif event_type == "SKILL_LEVEL_UP":
                    raw_slot = event.get("skillSlot")
                    players_timeline[p_id]["skill_events"].append({
                        "minute": timestamp_min,
                        "skill_slot": raw_slot,
                        "skill_letter": SKILL_SLOT_MAP.get(raw_slot, "?"),
                        "level_up_type": event.get("levelUpType"),
                    })

    timeline_summary = [
        {"player": p_info, "timeline": players_timeline[p_id]}
        for p_id, p_info in participant_map.items()
    ]

    return {
        "match_id": match_id,
        "time_range": {"start_minute": start_minute, "end_minute": end_minute},
        "participants_timeline": timeline_summary,
    }


@router.get("/api/player/{region}/{game_name}/{tag_line}/premade-stats")
def get_player_premade_stats(region: str, game_name: str, tag_line: str, count: int = 15):
    cluster_region = CLUSTER_MAPPING.get(region.strip().lower(), "americas")

    try:
        account_data = riot_watcher.account.by_riot_id(cluster_region, game_name, tag_line)
        puuid = account_data["puuid"]

        match_ids = lol_watcher.match.matchlist_by_puuid(cluster_region, puuid, count=count)
        if not match_ids:
            return {"game_name": game_name, "tag_line": tag_line, "frequent_duos": []}

        teammate_tracker = {}

        for m_id in match_ids:
            match_data = lol_watcher.match.by_id(cluster_region, m_id)
            participants = match_data.get("info", {}).get("participants", [])

            target_participant = next((p for p in participants if p["puuid"] == puuid), None)
            if not target_participant:
                continue

            target_team_id = target_participant["teamId"]
            target_won = target_participant["win"]

            for p in participants:
                if p["teamId"] == target_team_id and p["puuid"] != puuid:
                    mate_puuid = p["puuid"]
                    mate_name = p.get("riotIdGameName") or p.get("summonerName") or "Unknown"
                    mate_tag = p.get("riotIdTagline") or ""
                    champion_played = p.get("championName", "Unknown")

                    if mate_puuid not in teammate_tracker:
                        teammate_tracker[mate_puuid] = {
                            "game_name": mate_name,
                            "tag_line": mate_tag,
                            "games_together": 0,
                            "wins": 0,
                            "champions_played": Counter(),
                        }

                    teammate_tracker[mate_puuid]["games_together"] += 1
                    if target_won:
                        teammate_tracker[mate_puuid]["wins"] += 1
                    teammate_tracker[mate_puuid]["champions_played"][champion_played] += 1

        frequent_duos = []
        for mate_puuid, data in teammate_tracker.items():
            if data["games_together"] >= 2:
                win_rate = round((data["wins"] / data["games_together"]) * 100, 1)
                most_common_champ = (
                    data["champions_played"].most_common(1)[0][0]
                    if data["champions_played"]
                    else "Unknown"
                )

                frequent_duos.append({
                    "puuid": mate_puuid,
                    "game_name": data["game_name"],
                    "tag_line": data["tag_line"],
                    "games_together": data["games_together"],
                    "wins": data["wins"],
                    "losses": data["games_together"] - data["wins"],
                    "win_rate": win_rate,
                    "frequent_champion": most_common_champ,
                })

        frequent_duos.sort(key=lambda x: x["games_together"], reverse=True)

        return {
            "target_player": {"game_name": game_name, "tag_line": tag_line},
            "matches_analyzed": len(match_ids),
            "frequent_duos": frequent_duos,
        }

    except ApiError as err:
        raise HTTPException(status_code=400, detail=f"Riot API Error: {err}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@router.get("/api/recommendations/items")
def get_item_recommendations(
    champion_name: str,
    role: str,
    db: Session = Depends(get_db),
):
    try:
        role_upper = role.strip().upper()
        role_variants = normalize_role_variants(role)
        all_matches = (
            db.query(models.MatchRecord)
            .filter(
                models.MatchRecord.champion_name.ilike(champion_name),
                models.MatchRecord.role_played.in_(role_variants),
                models.MatchRecord.role_played != "Invalid",
            )
            .all()
        )

        total_games = len(all_matches)
        if total_games == 0:
            return {
                "champion": champion_name.capitalize(),
                "role": role_upper,
                "sample_size": 0,
                "message": "No cached matches found for this champion/role in DB. Run batch-cache or datacollect first.",
            }

        starter_stats: dict[int, dict[str, int]] = {}
        pet_stats: dict[int, dict[str, int]] = {}
        boot_stats: dict[int, dict[str, int]] = {}
        slot_stats: dict[int, dict[int, dict[str, int]]] = {
            i: {} for i in range(1, 7)
        }

        is_mid_role = role_upper in {"MID", "MIDDLE"}
        is_jungle_role = role_upper in {"JG", "JUNGLE"}

        for match in all_matches:
            win = 1 if match.win else 0
            all_item_ids = parse_item_ids(match.items_json)
            core_slots = all_item_ids[:6]

            for item_id in set(core_slots):
                if item_id in STARTER_IDS:
                    starter_stats.setdefault(item_id, {"wins": 0, "games": 0})
                    starter_stats[item_id]["games"] += 1
                    starter_stats[item_id]["wins"] += win

            if is_jungle_role:
                pets_found = [item_id for item_id in all_item_ids if item_id in JUNGLE_PET_IDS]
                if pets_found:
                    chosen_pet = pets_found[-1]
                    pet_stats.setdefault(chosen_pet, {"wins": 0, "games": 0})
                    pet_stats[chosen_pet]["games"] += 1
                    pet_stats[chosen_pet]["wins"] += win

            boots_found = [item_id for item_id in all_item_ids if item_id in ALL_BOOTS_IDS]
            if boots_found:
                if is_mid_role:
                    tier3_found = [b for b in boots_found if b in TIER3_BOOTS_IDS]
                    chosen_boot = tier3_found[-1] if tier3_found else boots_found[-1]
                else:
                    chosen_boot = boots_found[-1]

                boot_stats.setdefault(chosen_boot, {"wins": 0, "games": 0})
                boot_stats[chosen_boot]["games"] += 1
                boot_stats[chosen_boot]["wins"] += win

            excluded_ids = STARTER_IDS | JUNGLE_PET_IDS | ALL_BOOTS_IDS | COMPONENT_EXCLUSIONS
            completed_legendaries = [
                item_id for item_id in core_slots if item_id > 0 and item_id not in excluded_ids
            ]

            for slot_num, item_id in enumerate(completed_legendaries[:6], start=1):
                slot_stats[slot_num].setdefault(item_id, {"wins": 0, "games": 0})
                slot_stats[slot_num][item_id]["games"] += 1
                slot_stats[slot_num][item_id]["wins"] += win

        def format_item_bucket(stats_dict: dict[int, dict[str, int]], top_n: int = 3, min_games: int = 1):
            ranked = []
            for item_id, data in stats_dict.items():
                if data["games"] < min_games:
                    continue
                meta = resolve_item_metadata(item_id)
                win_rate = round((data["wins"] / data["games"]) * 100, 1)
                pick_rate = round((data["games"] / total_games) * 100, 1)
                ranked.append({
                    **meta,
                    "win_rate": f"{win_rate:.1f}%",
                    "pick_rate": f"{pick_rate:.1f}%",
                    "matches": data["games"],
                })
            ranked.sort(key=lambda x: x["matches"], reverse=True)
            return ranked[:top_n]

        build_progression = {
            f"item_{slot}": format_item_bucket(slot_stats[slot], top_n=3)
            for slot in range(1, 7)
        }

        recommended_6_item_build = []
        seen_items = set()
        for slot in range(1, 7):
            for candidate in build_progression[f"item_{slot}"]:
                if candidate["item_id"] not in seen_items:
                    seen_items.add(candidate["item_id"])
                    recommended_6_item_build.append({
                        "slot": slot,
                        **candidate,
                    })
                    break

        payload = {
            "champion": champion_name.capitalize(),
            "role": role_upper,
            "sample_size": total_games,
            "starting_items": format_item_bucket(starter_stats, top_n=3),
            "boots": format_item_bucket(boot_stats, top_n=3),
            "recommended_6_item_build": recommended_6_item_build,
            "build_progression_by_slot": build_progression,
        }
        if is_jungle_role:
            payload["jungle_pets"] = format_item_bucket(pet_stats, top_n=3)

        return payload

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@router.get("/api/recommendations/runes/{champion_name}")
def get_rune_recommendations(champion_name: str, role: str = "TOP", db: Session = Depends(get_db)):
    try:
        role_variants = normalize_role_variants(role)
        all_matches = (
            db.query(models.MatchRecord)
            .filter(
                models.MatchRecord.champion_name.ilike(champion_name),
                models.MatchRecord.role_played.in_(role_variants),
                models.MatchRecord.role_played != "Invalid",
            )
            .all()
        )

        total_games = len(all_matches)
        if total_games == 0:
            return {
                "champion": champion_name.capitalize(),
                "role": role.upper(),
                "sample_size": 0,
                "message": "No cached matches found for this champion/role in DB. Run batch-cache first.",
            }

        rune_combo_stats = {}

        for match in all_matches:
            if not match.keystone_id:
                continue
            win = 1 if match.win else 0
            p_style = match.primary_style or 0
            s_style = match.sub_style or 0
            k_id = match.keystone_id

            combo_key = (p_style, k_id, s_style)
            rune_combo_stats.setdefault(combo_key, {"wins": 0, "games": 0, "full_perks": Counter()})
            rune_combo_stats[combo_key]["games"] += 1
            rune_combo_stats[combo_key]["wins"] += win

            raw_perks = getattr(match, "runes_json", None)
            if raw_perks:
                rune_combo_stats[combo_key]["full_perks"][raw_perks] += 1

        ranked_runes = []
        for (p_style, k_id, s_style), data in rune_combo_stats.items():
            games = data["games"]
            wins = data["wins"]
            win_rate = round((wins / games) * 100, 1) if games > 0 else 0.0
            pick_rate = round((games / total_games) * 100, 1)

            rune_details = get_rune_details(
                primary_style=p_style,
                keystone_id=k_id,
                sub_style=s_style,
            )

            most_common_perks = []
            if data["full_perks"]:
                top_perk_str = data["full_perks"].most_common(1)[0][0]
                most_common_perks = json.loads(top_perk_str)

            ranked_runes.append({
                "primary_style": p_style,
                "keystone_id": k_id,
                "sub_style": s_style,
                "details": rune_details,
                "sub_runes_and_shards": most_common_perks,
                "matches": games,
                "pick_rate": f"{pick_rate:.1f}%",
                "win_rate": f"{win_rate:.1f}%",
            })

        ranked_runes.sort(key=lambda x: x["matches"], reverse=True)

        return {
            "champion": champion_name.capitalize(),
            "role": role.upper(),
            "sample_size": total_games,
            "recommended_runes": ranked_runes[:3],
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@router.get("/api/recommendations/complete/{champion_name}")
def get_complete_champion_overview(champion_name: str, role: str = "TOP", db: Session = Depends(get_db)):
    try:
        role_variants = normalize_role_variants(role)
        all_matches = (
            db.query(models.MatchRecord)
            .filter(
                models.MatchRecord.champion_name.ilike(champion_name),
                models.MatchRecord.role_played.in_(role_variants),
                models.MatchRecord.role_played != "Invalid",
            )
            .all()
        )

        total_games = len(all_matches)
        if total_games == 0:
            raise HTTPException(status_code=404, detail=f"No match data found for {champion_name} ({role}).")

        total_wins = sum(1 for m in all_matches if m.win)
        overall_win_rate = round((total_wins / total_games) * 100, 1)

        spell_stats = {}
        skill_stats = {}

        for m in all_matches:
            win = 1 if m.win else 0

            s1 = getattr(m, "summoner1_id", None)
            s2 = getattr(m, "summoner2_id", None)
            if s1 and s2:
                pair = tuple(sorted([s1, s2]))
                spell_stats.setdefault(pair, {"wins": 0, "games": 0})
                spell_stats[pair]["games"] += 1
                spell_stats[pair]["wins"] += win

            skill_json = getattr(m, "skill_order_json", None)
            if skill_json:
                order_list = json.loads(skill_json)
                if order_list:
                    order_str = " > ".join(order_list)
                    skill_stats.setdefault(order_str, {"wins": 0, "games": 0})
                    skill_stats[order_str]["games"] += 1
                    skill_stats[order_str]["wins"] += win

        top_spells = []
        for (s1, s2), data in sorted(spell_stats.items(), key=lambda x: x[1]["games"], reverse=True)[:2]:
            wr = round((data["wins"] / data["games"]) * 100, 1)
            pr = round((data["games"] / total_games) * 100, 1)
            top_spells.append({
                "spells": [resolve_spell_metadata(s1), resolve_spell_metadata(s2)],
                "win_rate": f"{wr:.1f}%",
                "pick_rate": f"{pr:.1f}%",
                "matches": data["games"],
            })

        top_skills = []
        for order_str, data in sorted(skill_stats.items(), key=lambda x: x[1]["games"], reverse=True)[:2]:
            wr = round((data["wins"] / data["games"]) * 100, 1)
            pr = round((data["games"] / total_games) * 100, 1)
            top_skills.append({
                "priority_order": order_str,
                "sequence": order_str.split(" > "),
                "win_rate": f"{wr:.1f}%",
                "pick_rate": f"{pr:.1f}%",
                "matches": data["games"],
            })

        items_payload = get_item_recommendations(champion_name=champion_name, role=role, db=db)
        runes_payload = get_rune_recommendations(champion_name=champion_name, role=role, db=db)

        response = {
            "champion": champion_name.capitalize(),
            "role": role.upper(),
            "sample_size": total_games,
            "overall_win_rate": f"{overall_win_rate:.1f}%",
            "summoner_spells": top_spells,
            "ability_max_order": top_skills,
            "boots": items_payload.get("boots", []),
            "starting_items": items_payload.get("starting_items", []),
            "recommended_6_item_build": items_payload.get("recommended_6_item_build", []),
            "build_progression_by_slot": items_payload.get("build_progression_by_slot", {}),
            "recommended_runes": runes_payload.get("recommended_runes", []),
        }
        if "jungle_pets" in items_payload:
            response["jungle_pets"] = items_payload["jungle_pets"]

        return response

    except HTTPException as he:
        raise he
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@router.get("/api/counters/{champion_name}")
def get_champion_counters(
    champion_name: str,
    role: str = "TOP",
    min_games: int = 5,
    db: Session = Depends(get_db),
):
    try:
        min_games_threshold = max(1, min_games)
        role_variants = normalize_role_variants(role)

        target_matches = (
            db.query(models.MatchRecord)
            .filter(
                models.MatchRecord.champion_name.ilike(champion_name),
                models.MatchRecord.role_played.in_(role_variants),
                models.MatchRecord.role_played != "Invalid",
            )
            .all()
        )

        if not target_matches:
            return {
                "champion": champion_name.capitalize(),
                "role": role.upper(),
                "min_games": min_games_threshold,
                "total_matches_analyzed": 0,
                "matchups": [],
                "message": "No cached matches found for this champion/role in DB. Run batch-cache first.",
            }

        unique_match_ids = {m.match_id for m in target_matches}

        candidate_opponents = (
            db.query(models.MatchRecord)
            .filter(
                models.MatchRecord.match_id.in_(unique_match_ids),
                models.MatchRecord.role_played.in_(role_variants),
                models.MatchRecord.role_played != "Invalid",
            )
            .all()
        )

        opponents_by_match: dict[str, list[models.MatchRecord]] = {}
        for row in candidate_opponents:
            opponents_by_match.setdefault(row.match_id, []).append(row)

        matchup_stats: dict[str, dict[str, int]] = {}

        for target_match in target_matches:
            match_rows = opponents_by_match.get(target_match.match_id, [])
            opponent_record = next(
                (r for r in match_rows if r.puuid != target_match.puuid),
                None,
            )

            if opponent_record:
                enemy_champ = opponent_record.champion_name
                if enemy_champ not in matchup_stats:
                    matchup_stats[enemy_champ] = {"games": 0, "wins": 0}
                matchup_stats[enemy_champ]["games"] += 1
                if target_match.win:
                    matchup_stats[enemy_champ]["wins"] += 1

        matchups = []
        for enemy_champ, stats in matchup_stats.items():
            games = stats["games"]
            if games < min_games_threshold:
                continue
            wins = stats["wins"]
            win_rate = round((wins / games) * 100, 1)
            loss_rate = round(100.0 - win_rate, 1)
            matchups.append({
                "enemy_champion": enemy_champ,
                "games_played": games,
                "win_rate": f"{win_rate:.1f}%",
                "loss_rate": f"{loss_rate:.1f}%",
            })

        matchups.sort(key=lambda x: (float(x["win_rate"].rstrip("%")), -x["games_played"]))

        return {
            "champion": champion_name.capitalize(),
            "role": role.upper(),
            "min_games": min_games_threshold,
            "total_matches_analyzed": len(unique_match_ids),
            "matchups": matchups,
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")


@router.get("/api/champions/{champion_name}/tips")
async def get_champion_tips(champion_name: str):
    """Fetch official Data Dragon ally_tips and enemy_tips for a champion."""
    version = itr.DDRAGON_VERSION
    ddragon_id = _resolve_ddragon_champion_id(champion_name)
    cache_key = f"{version}:{ddragon_id.lower()}"

    if cache_key in CHAMPION_TIPS_CACHE:
        return CHAMPION_TIPS_CACHE[cache_key]

    url = f"https://ddragon.leagueoflegends.com/cdn/{version}/data/en_US/champion/{ddragon_id}.json"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url)
            if response.status_code == 404:
                raise HTTPException(
                    status_code=404,
                    detail=f"Champion '{champion_name}' was not found in Data Dragon.",
                )
            response.raise_for_status()
            payload = response.json()
    except HTTPException:
        raise
    except httpx.HTTPError as err:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to fetch champion tips from Data Dragon: {str(err)}",
        )

    champ_data = payload.get("data", {}).get(ddragon_id)
    if not champ_data:
        raise HTTPException(
            status_code=404,
            detail=f"No Data Dragon detail entry returned for '{ddragon_id}'.",
        )

    result = {
        "champion_id": ddragon_id,
        "champion_name": champ_data.get("name", champion_name),
        "title": champ_data.get("title", ""),
        "tags": champ_data.get("tags", []),
        "ally_tips": champ_data.get("allytips", []),
        "enemy_tips": champ_data.get("enemytips", []),
        "source": "data_dragon",
        "version": version,
    }
    CHAMPION_TIPS_CACHE[cache_key] = result
    return result