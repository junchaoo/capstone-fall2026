import os
import re
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from riotwatcher import LolWatcher, RiotWatcher, ApiError
from dotenv import load_dotenv
import requests
import time

_match_cache = {}   # (match_id, puuid) -> summarized match
_id_cache = {}      # (puuid, region, count, queues) -> (timestamp, newest match IDs)
ID_CACHE_SECONDS = 60

load_dotenv()
API_KEY = os.environ.get("RIOT_API_KEY")

app = FastAPI()

# allows the Vite dev server (a different port) to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten this to your frontend's real URL before deploying
    allow_methods=["*"],
    allow_headers=["*"],
)
PRISMATIC_ID_RANGE = range(440000, 450000)
lol_watcher = LolWatcher(API_KEY)
riot_watcher = RiotWatcher(API_KEY)

_ddragon_version_cache = None
_rune_cache = None
_spell_cache = None
_augment_cache = None
_item_cache = None

def get_latest_version():
    """Data Dragon needs patch version for image URLs.
       fetch it once and then cache it """
    global _ddragon_version_cache
    if _ddragon_version_cache is None:
        versions = requests.get("https://ddragon.leagueoflegends.com/api/versions.json").json()
        _ddragon_version_cache = versions[0]
    return _ddragon_version_cache

@app.get("/api/debug/queues")
def debug_queues(puuid: str, region: str = "americas", count: int = 10, start: int = 0):
    match_ids = lol_watcher.match.matchlist_by_puuid(region, puuid, start=start, count=count)  # no queue filter
    results = []
    for match_id in match_ids:
        info = lol_watcher.match.by_id(region, match_id)["info"]
        results.append({
            "matchId": match_id,
            "queueId": info["queueId"],
            "gameMode": info["gameMode"],
            "gameType": info.get("gameType"),
            "endedAt": info.get("gameEndTimestamp"),   # milliseconds since 1970
            "players": len(info["participants"]),
        })
    return results


@app.get("/api/summoner")
def get_summoner(gameName: str, tagLine: str, region: str = "americas", platform: str = "na1"):

    try:
        account = riot_watcher.account.by_riot_id(region, gameName, tagLine)
        summoner = lol_watcher.summoner.by_puuid(platform, account["puuid"])
    except ApiError as err:
        raise HTTPException(status_code=err.response.status_code, detail=str(err))

    version = get_latest_version()
    return {
        "puuid": account["puuid"],
        "gameName": account["gameName"],
        "tagLine": account["tagLine"],
        "summonerLevel": summoner["summonerLevel"],
        "profileIconUrl": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/profileicon/{summoner['profileIconId']}.png",
    }

# 400 normal draft, 420 ranked solo/duo, 430 blind pick, 440 ranked flex
# 450 ARAM, 490 swiftplay, 1750 arena, 710 ranked 5's
GAME_QUEUES = [400, 420, 430, 440, 450, 480, 1750, 710]

@app.get("/api/matches")
def get_matches(puuid: str, region: str = "americas", count: int = 10, queues: str = ""):
    queue_ids = [int(q) for q in queues.split(",")] if queues else GAME_QUEUES

    try:
        key = (puuid, region, count, tuple(queue_ids))
        cached = _id_cache.get(key)
        if cached and time.time() - cached[0] < ID_CACHE_SECONDS:
            newest = cached[1]
        else:
            match_ids = set()
            for queue in queue_ids:
                match_ids.update(
                    lol_watcher.match.matchlist_by_puuid(region, puuid, count=count, queue=queue)
                )
            newest = sorted(match_ids, key=lambda m: int(m.split("_")[1]), reverse=True)[:count]
            _id_cache[key] = (time.time(), newest)

        matches = []
        for match_id in newest:
            if (match_id, puuid) not in _match_cache:
                raw = lol_watcher.match.by_id(region, match_id)
                try:
                    _match_cache[(match_id, puuid)] = summarize(raw, puuid)
                except (KeyError, StopIteration) as err:
                    print(f"Skipping {match_id}: {err!r}")
                    continue
            matches.append(_match_cache[(match_id, puuid)])
    except ApiError as err:
        raise HTTPException(status_code=err.response.status_code, detail=str(err))

    return matches

def get_spell_lookup():
    """maps summoner spell IDs to icon URLs. fetched once, then cached."""
    global _spell_cache
    if _spell_cache is None:
        version = get_latest_version()
        spells = requests.get(
            f"https://ddragon.leagueoflegends.com/cdn/{version}/data/en_US/summoner.json"
        ).json()["data"]

        _spell_cache = {
            int(spell["key"]): 
            {
                "iconUrl": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/spell/{spell['image']['full']}",
                "name": spell["name"],
                "description": spell["description"],
            }
            for spell in spells.values()
        }
    return _spell_cache

def get_rune_lookup():
    """maps rune and tree IDs to icon URLs. fetched once, then cached."""
    global _rune_cache
    if _rune_cache is None:
        version = get_latest_version()
        trees = requests.get(
            f"https://ddragon.leagueoflegends.com/cdn/{version}/data/en_US/runesReforged.json"
        ).json()

        lookup = {}
        for tree in trees:
            lookup[tree["id"]] = {
                "iconUrl": f"https://ddragon.leagueoflegends.com/cdn/img/{tree['icon']}",
                "name": tree["name"],
                "description": "",
            }
            for slot in tree["slots"]:
                for rune in slot["runes"]:
                    lookup[rune["id"]] = {
                        "iconUrl": f"https://ddragon.leagueoflegends.com/cdn/img/{rune['icon']}",
                        "name": rune["name"],
                        "description": clean_description(rune.get("shortDesc", "")),
                    }
        _rune_cache = lookup
    return _rune_cache

def get_item_lookup():
    """maps item IDs to name + plain-text description. fetched once, then cached."""
    global _item_cache
    if _item_cache is None:
        version = get_latest_version()
        data = requests.get(
            f"https://ddragon.leagueoflegends.com/cdn/{version}/data/en_US/item.json"
        ).json()["data"]
        _item_cache = {
            int(item_id): {
                "name": item["name"],
                "description": clean_description(item.get("description", "")),
            }
            for item_id, item in data.items()
        }
    return _item_cache

def tooltip(name, description=""):
    # 'Name - description', or just the name when there's no description
    return f"{name} - {description}" if description else name


def item_tooltip(item_id, item_info):
    item = item_info.get(item_id)
    return tooltip(item["name"], item["description"]) if item else ""

ARENA_AUGMENTS_URL = "https://raw.communitydragon.org/latest/cdragon/arena/en_us.json"
CHERRY_AUGMENTS_URL = "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/cherry-augments.json"

RARITY_VALUES = {"kSilver": 0, "kGold": 1, "kPrismatic": 2}

AUGMENT_DESCRIPTIONS = { 
    220: "When you attack, fire X bolts dealing physical damage and applying On-Hit effects at 20% effectiveness.", # fan the hammer prismatic
    226: "Gain 2/3/4 Stat Anvils!", # stats! silver
    227: "Gain 3/4/5 Stat Anvils!", # stats on stats! gold
    228: "Gain 4/5/6 Stat Anvils!", # stats on stats on stats! prismatic
    374: "Your Q gains 50/75% increased damage and 30/50% increased Healing and Shielding.\nYour Q loses 50 Ability Haste.", # rice and chicken gold
    375: "Your W gains 50/75% increased damage and 30/50% increased Healing and Shielding.\nYour W loses 50 Ability Haste.", # rice and fish gold
    376: "Your E gains 50/75% increased damage and 30/50% increased Healing and Shielding.\nYour E loses 50 Ability Haste.", # rice and pork gold
    379: "Autocast a fireball that bounces X times, damaging enemies.", # wild fire prismatic
    1034: "Gain a Spell Shield every 20/10 seconds that blocks the next enemy Ability.", # veil of warding silver
    1325: "Lose percentage Maximum Health for extra percentage True Damage.", # glass cannon prismatic
    1333: "Reaching 35% Health: gain a massive decaying shield, Movement Speed, and shrink in size.", # escape plan silver
    2009: "Gain 12.5% (+5% per 100 AP) Critical Strike Chance and 25% (+5% per 100 AP) Attack Speed.", # zealot silver
    2010: "Your Critical Strikes apply On-Hit effects an additional 1/2 time(s). Gain 25% Crit chance.", # double tap prismatic
    2016: "Basic attacks apply On-Hit damage scaling with Maximum Mana, which can Critically Strike.", # juiced silver
    2132: "Gain 10% (+3.5% per 100 AP) Omnivamp", # warlock juicebox gold
    2134: "On Ultimate cast, spawn a zone that grants 50 Ability Haste and 40% Movement Speed.\nWhile inside, it fires magic damaging missiles that deal 20% of your damage.", # surge field prismatic
    1373: "Takedowns makes you smaller and grant Ability Haste and Movement Speed.\nLose 25/0% of stacks on death.", # shrink engine gold
    390: "At the start of each round, transform into a random augment at max level.", # unstable transmutation gold
    380: "Each round, when your team triggers Combo Breaker, \nyour immobilizing effects do bonus damage based on 35/45% of your max health.", # mercy gold
    1413: "Using your ultimate Taunts nearby enemies and grants you damage reduction.", # stuck in here with me prismtaic
    1379: "Gain 100% Attack Speed. \nIncrease Sword of Blossoming Dawn's healing to 250% when you attack enemy champions.", # upgrade sword of blossoming dawn prismatic
    2107: "Damaging enemy champions with Attacks or Abilities grants stacks. At max stacks, you revive empowered upon death.", # hellbent prismatic
    1405: "Gain 150/300 Movement Speed when damaging an enemy champion with an ability, decaying over 0.75 seconds.", # speed demon silver
}

def fetch_json(url):
    try:
        return requests.get(url, timeout=10).json()
    except (requests.RequestException, ValueError):
        print("Could not load:", url)
        return None


def cdragon_asset_url(path):
    # "/lol-game-data/assets/ASSETS/UX/Kiwi/..." -> ".../game/assets/ux/kiwi/..."
    relative = path.replace("/lol-game-data/assets/", "", 1).lower()
    return f"https://raw.communitydragon.org/latest/game/{relative}"


def clean_description(text, data_values=None):
    """turns Riot's description markup into plain text."""
    if not text:
        return ""
    data_values = data_values or {}

    def fill(match):
        name, _, factor = match.group(1).partition("*")   # "DamageMod*100" -> "DamageMod", "100"
        values = data_values.get(name)
        # only trust a number when every entry agrees, since we can't tell which one applies
        if isinstance(values, list) and values and len(set(values)) == 1:
            return f"{values[0] * (float(factor) if factor else 1):g}"
        return "X"

    text = re.sub(r"@([^@]+)@", fill, text)   # swap placeholders for numbers (or "X" if augment has upgrades)
    text = re.sub(r"<br\s*/?>", "\n", text)   # keeps line breaks
    text = re.sub(r"<[^>]+>", "", text)       # tags e.g. <healing>
    text = re.sub(r"\{\{[^}]*\}\}", "", text) # leftover template tokens e.g. @HealthThreshold*100@%
    text = re.sub(r"%i:[^%]*%", "", text) 
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()

def get_augment_lookup():
    """maps augment IDs to name, icon URL and rarity. fetched once, then cached."""
    global _augment_cache
    if _augment_cache is not None:
        return _augment_cache

    arena = fetch_json(ARENA_AUGMENTS_URL)
    cherry = fetch_json(CHERRY_AUGMENTS_URL)

    lookup = {}

    # 1. the arena file 
    for aug in (arena or {}).get("augments", []):
        icon = aug.get("iconLarge") or aug.get("iconSmall")
        lookup[aug["id"]] = {
            "name": aug["name"],
            "iconUrl": f"https://raw.communitydragon.org/latest/game/{icon}" if icon else None,
            "rarity": aug.get("rarity", 0),
            "description": clean_description(aug.get("desc"), aug.get("dataValues")),
        }

    # 2. cherry-augments.json: fills in the ARAM Mayhem ("kiwi") augments that the arena file is missing.
    #    setdefault means an ID already found in the arena file is never overwritten.
    for aug in cherry or []:
        icon_path = aug.get("augmentSmallIconPath")
        lookup.setdefault(aug["id"], {
            "name": aug.get("nameTRA") or aug.get("augmentNameId", ""),
            "iconUrl": cdragon_asset_url(icon_path) if icon_path else None,
            "rarity": RARITY_VALUES.get(aug.get("rarity"), 0),
            "description": clean_description(aug.get("summaryDescription")),
        })

    # manual descriptions for augments the data files leave blank
    for aug_id, text in AUGMENT_DESCRIPTIONS.items():
        if aug_id in lookup and text:
            lookup[aug_id]["description"] = text

    if arena is not None and cherry is not None:
        _augment_cache = lookup   # only cache a complete result, so a failed download is retried
    return lookup

def arena_item(item_id, version, item_info):
    if item_id == 0:
        return None
    return {
        "iconUrl": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/item/{item_id}.png",
        "prismatic": item_id in PRISMATIC_ID_RANGE,
        "tooltip": item_tooltip(item_id, item_info),
    }

def summarize_arena_match(match, puuid):
    info = match["info"]
    player = next(p for p in info["participants"] if p["puuid"] == puuid)
    version = get_latest_version()

    # item6 (arcane sweeper) is skipped because everyone has it no matter what
    item_info = get_item_lookup()
    items = [arena_item(player.get(f"item{i}", 0), version, item_info) for i in range(6)]

    # augment slots 1-6; 0 means that slot is empty
    augment_ids = [
        player[f"playerAugment{i}"]
        for i in range(1, 7)
    ]

    augments = get_augment_lookup()
    augment_data = [
        None if aug_id == 0
        else (augments.get(aug_id) or {"name": f"Augment {aug_id}", "iconUrl": None, "rarity": 0, "description": ""})
        for aug_id in augment_ids
    ]
    


    # groups players into teams by playerSubteamId, then orders the teams by placement
    teams = {}
    for p in info["participants"]:
        team = teams.setdefault(p["playerSubteamId"], {"placement": p["placement"], "players": []})
        team["players"].append({
            "puuid": p["puuid"],
            "name": p.get("riotIdGameName") or p.get("summonerName") or "Unknown",
            "tagLine": p.get("riotIdTagline", ""),
            "championName": p["championName"],
            "championIconUrl": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/champion/{p['championName']}.png",
            "isMe": p["puuid"] == puuid,
        })
    ordered_teams = sorted(teams.values(), key=lambda t: t["placement"])

    return {
        "kind": "arena",
        "matchId": match["metadata"]["matchId"],
        "queueId": info["queueId"],
        "win": player["win"],
        "placement": player["placement"],
        "championName": player["championName"],
        "championIconUrl": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/champion/{player['championName']}.png",
        "kills": player["kills"],
        "deaths": player["deaths"],
        "assists": player["assists"],
        "gameDuration": info["gameDuration"],
        "gameEndTimestamp": info.get("gameEndTimestamp") or info["gameStartTimestamp"],
        "items": items,
        "augmentIds": augment_ids,
        "augments": augment_data,
        "teams": ordered_teams,
        "champLevel": player["champLevel"],
    }

def summarize(match, puuid):
    if match["info"]["gameMode"] == "CHERRY":
        return summarize_arena_match(match, puuid)
    return summarize_match(match, puuid)

ROLE_ORDER = {"TOP": 0, "JUNGLE": 1, "MIDDLE": 2, "BOTTOM": 3, "UTILITY": 4}
def sort_by_team_and_role(p):
    return (p["teamId"], ROLE_ORDER.get(p.get("teamPosition", ""), 5))

def summarize_match(match, puuid):
    # riot's raw match object has too much data, so return only what's needed
    info = match["info"]
    player = next(p for p in info["participants"] if p["puuid"] == puuid)
    version = get_latest_version()

    #sort by team and role. columns line up based on team roles
    ordered = sorted(info["participants"], key=sort_by_team_and_role)

    players = []
    for p in ordered:
        player_dict = {
            "puuid": p["puuid"],
            "name": p.get("riotIdGameName") or p.get("summonerName") or "Unknown",
            "tagLine": p.get("riotIdTagline", ""),
            "championName": p["championName"],
            "championIconUrl": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/champion/{p['championName']}.png",
            "teamId": p["teamId"],
            "isMe": p["puuid"] == puuid,
        }
        players.append(player_dict)

    team_kills = sum(
    p["kills"] for p in info["participants"] if p["teamId"] == player["teamId"]
    )

    spells = get_spell_lookup()
    spell_list = [spells.get(player["summoner1Id"]), spells.get(player["summoner2Id"])]
    items = [player.get(f"item{i}", 0) for i in range(7)]
    item_info = get_item_lookup()
    runes = get_rune_lookup()
    styles = {s["description"]: s for s in player["perks"]["styles"]}
    keystone = runes.get(styles["primaryStyle"]["selections"][0]["perk"])
    secondary_tree = runes.get(styles["subStyle"]["style"])

    return {
        "kind": "summonersRift",
        "matchId": match["metadata"]["matchId"],
        "championName": player["championName"],
        "championIconUrl": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/champion/{player['championName']}.png",
        "role": player.get("teamPosition", ""),
        "win": player["win"],
        "kills": player["kills"],
        "deaths": player["deaths"],
        "assists": player["assists"],
        "gameDuration": info["gameDuration"],
        "queueId": info["queueId"],
        "items": items,
        "itemIconUrls": [
            f"https://ddragon.leagueoflegends.com/cdn/{version}/img/item/{item_id}.png"
            if item_id != 0 else None
            for item_id in items
        ],
        "questItemIconUrl": (
            f"https://ddragon.leagueoflegends.com/cdn/{version}/img/item/{player['roleBoundItem']}.png"
            if player.get("roleBoundItem") else None
        ),
        "teamPosition": player.get("teamPosition", ""),
        "visionScore": player["visionScore"],
        "gameEndTimestamp": info.get("gameEndTimestamp") or info["gameStartTimestamp"],
        "summonerSpellIconUrls": [s["iconUrl"] if s else None for s in spell_list],
        "summonerSpellTooltips": [tooltip(s["name"], s["description"]) if s else "" for s in spell_list],
        "cs": player.get("totalMinionsKilled", 0) + player.get("neutralMinionsKilled", 0),
        "keystoneIconUrl": keystone["iconUrl"] if keystone else None,
        "keystoneTooltip": tooltip(keystone["name"], keystone["description"]) if keystone else "",
        "secondaryTreeIconUrl": secondary_tree["iconUrl"] if secondary_tree else None,
        "secondaryTreeTooltip": tooltip(secondary_tree["name"]) if secondary_tree else "",
        "itemTooltips": [item_tooltip(item_id, item_info) for item_id in items],
        "questItemTooltip": item_tooltip(player.get("roleBoundItem", 0), item_info),
        "champLevel": player["champLevel"],
        "players": players,
        "teamKills": team_kills,
    }   