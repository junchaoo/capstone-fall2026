import os
import unittest
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import HTTPException
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from database import Base, migrate_match_record_columns
from models import MatchRecord


class MergeIntegrationTest(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        self.sessions = sessionmaker(bind=self.engine)

    def tearDown(self):
        self.engine.dispose()

    def test_existing_database_is_migrated_without_losing_rows(self):
        with self.engine.begin() as connection:
            connection.execute(text(
                "CREATE TABLE match_records (id INTEGER PRIMARY KEY, match_id VARCHAR, puuid VARCHAR)"
            ))
            connection.execute(text(
                "INSERT INTO match_records (id, match_id, puuid) VALUES (1, 'match', 'player')"
            ))
        migrate_match_record_columns(self.engine)
        migrate_match_record_columns(self.engine)
        columns = {column["name"] for column in inspect(self.engine).get_columns("match_records")}
        self.assertTrue({
            "queue_id", "cs_total", "cs_per_min", "vision_score", "role_played",
            "primary_style", "keystone_id", "sub_style",
        }.issubset(columns))
        with self.engine.connect() as connection:
            row = connection.execute(text(
                "SELECT match_id, puuid, queue_id, role_played FROM match_records WHERE id = 1"
            )).one()
        self.assertEqual(tuple(row), ("match", "player", None, None))

    def test_batch_cache_enriches_legacy_rows_and_adds_other_players(self):
        with patch.dict(os.environ, {"RIOT_API_KEY": "test-key"}):
            import router

        Base.metadata.create_all(self.engine)
        with self.sessions() as db:
            db.add(MatchRecord(match_id="match", puuid="p0", champion_name="Old"))
            db.commit()
            participants = [{
                "puuid": f"p{i}", "championName": "Ahri", "win": True,
                "kills": 4, "deaths": 2, "assists": 3,
                "individualPosition": "MIDDLE", "totalMinionsKilled": 100,
            } for i in range(10)]
            match = {"info": {
                "participants": participants, "gameDuration": 1200,
                "gameMode": "CLASSIC", "queueId": 420,
            }}
            with (
                patch.object(router.lol_watcher.match, "matchlist_by_puuid", return_value=["match"]),
                patch.object(router.lol_watcher.match, "by_id", return_value=match) as fetch,
                patch.object(router.time, "sleep"),
            ):
                result = router.batch_cache_matches("na", "p0", count=5, db=db)
                self.assertEqual(result["puuid"], "p0")
                self.assertEqual(result["newly_cached_matches"], 1)
                rows = db.query(MatchRecord).filter_by(match_id="match").all()
                self.assertEqual(len(rows), 10)
                self.assertEqual(next(row for row in rows if row.puuid == "p0").role_played, "MIDDLE")
                router.batch_cache_matches("na", "p0", count=5, db=db)
                fetch.assert_called_once()

    def test_existing_match_list_response_is_preserved(self):
        with patch.dict(os.environ, {"RIOT_API_KEY": "test-key"}):
            import router
        with patch.object(router.lol_watcher.match, "matchlist_by_puuid", return_value=["match"]) as fetch:
            response = router.get_player_matches("na", "p0", count=5, start=2, queue=490)
        self.assertEqual(response["mode_name"], "Quickplay / Swiftplay")
        self.assertEqual(response["start_index"], 2)
        self.assertEqual(response["count"], 1)
        fetch.assert_called_once_with(region="americas", puuid="p0", start=2, count=5)

    def test_match_details_include_cached_profile_statistics(self):
        with patch.dict(os.environ, {"RIOT_API_KEY": "test-key"}):
            import main
        Base.metadata.create_all(self.engine)
        with self.sessions() as db:
            db.add(MatchRecord(
                match_id="m", puuid="p", champion_name="Ahri", items_json="[]",
                cs_total=190, cs_per_min=7.6, vision_score=25, role_played="MIDDLE",
                primary_style=8000, keystone_id=8005, sub_style=8100,
            ))
            db.commit()
            data = main.get_match_outcome("na", "m", "p", db)["data"]
        self.assertEqual(
            [data[key] for key in ("cs_total", "cs_per_min", "vision_score", "role_played", "primary_style", "keystone_id", "sub_style")],
            [190, 7.6, 25, "MIDDLE", 8000, 8005, 8100],
        )
        self.assertEqual([rune["id"] for rune in data["runes"]], [8000, 8005, 8100])

    def test_teammate_icons_use_latest_available_match_data(self):
        with patch.dict(os.environ, {"RIOT_API_KEY": "test-key"}):
            import router

        def match(icon_a, icon_b):
            return {"info": {"participants": [
                {"puuid": "target", "teamId": 100, "win": True},
                {"puuid": "a", "teamId": 100, "riotIdGameName": "A", "championName": "Ahri", "profileIcon": icon_a},
                {"puuid": "b", "teamId": 100, "riotIdGameName": "B", "championName": "Lux", "profileIcon": icon_b},
                {"puuid": "c", "teamId": 100, "riotIdGameName": "C", "championName": "Lux"},
            ]}}

        with (
            patch.object(router.itr, "DDRAGON_VERSION", "16.22.1"),
            patch.object(router.riot_watcher.account, "by_riot_id", return_value={"puuid": "target"}),
            patch.object(router.lol_watcher.match, "matchlist_by_puuid", return_value=["new", "old"]),
            patch.object(router.lol_watcher.match, "by_id", side_effect=[match(123, None), match(456, 789)]),
        ):
            result = router.get_player_premade_stats("na", "player", "tag")
        teammates = {player["puuid"]: player for player in result["frequent_duos"]}
        self.assertEqual(teammates["a"]["profile_icon_url"], "https://ddragon.leagueoflegends.com/cdn/16.22.1/img/profileicon/123.png")
        self.assertEqual(teammates["b"]["profile_icon_url"], "https://ddragon.leagueoflegends.com/cdn/16.22.1/img/profileicon/789.png")
        self.assertIsNone(teammates["c"]["profile_icon_url"])
        self.assertEqual(teammates["a"]["games_together"], 2)


class RankIntegrationTest(unittest.IsolatedAsyncioTestCase):
    async def test_rate_limit_is_not_returned_as_unranked(self):
        with patch.dict(os.environ, {"RIOT_API_KEY": "test-key"}):
            import router
        client = AsyncMock()
        client.__aenter__.return_value = client
        client.get.return_value = httpx.Response(429)
        with (
            patch.object(router.riot_watcher.account, "by_riot_id", return_value={"puuid": "p"}),
            patch.object(router.httpx, "AsyncClient", return_value=client),
        ):
            with self.assertRaises(HTTPException) as error:
                await router.get_player_rank_by_riot_id("na1", "player", "tag")
        self.assertEqual(error.exception.status_code, 429)

    async def test_empty_successful_rank_response_is_unranked(self):
        with patch.dict(os.environ, {"RIOT_API_KEY": "test-key"}):
            import router
        client = AsyncMock()
        client.__aenter__.return_value = client
        client.get.return_value = httpx.Response(200, json=[])
        with (
            patch.object(router.riot_watcher.account, "by_riot_id", return_value={"puuid": "p"}),
            patch.object(router.httpx, "AsyncClient", return_value=client),
        ):
            data = await router.get_player_rank_by_riot_id("na1", "player", "tag")
        self.assertEqual(data["solo_duo"]["tier"], "UNRANKED")


if __name__ == "__main__":
    unittest.main()
