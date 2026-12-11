import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from game.backend import (
    ArenaModeMixin,
    DefenseServerMixin,
    FortressServerMixin,
    HttpStorageApiMixin,
    PartyServerMixin,
    WsHubMixin,
)
from game.server import (
    ARENA_WIDTH,
    DEFENSE_MAPS,
    FORTRESS_WEAPONS,
    PARTY_GAME_TYPES,
    ROOT,
    ArenaServer,
    DefenseRoom,
    FortressMatch,
    PartyRoom,
    get_primary_lan_ip,
    main,
)


class GameServerModularTest(unittest.TestCase):
    def test_facade_exports_and_root_path(self) -> None:
        self.assertEqual(ROOT, (REPO_ROOT / "game").resolve())
        self.assertEqual(ARENA_WIDTH, 5200)
        self.assertIn("classic", DEFENSE_MAPS)
        self.assertIn("standard", FORTRESS_WEAPONS)
        self.assertEqual(PARTY_GAME_TYPES, {"kart", "bomb", "snake", "coin"})
        self.assertTrue(callable(get_primary_lan_ip))
        self.assertTrue(callable(main))

    def test_arena_server_mixin_composition_and_local_api_guard(self) -> None:
        self.assertTrue(issubclass(ArenaServer, HttpStorageApiMixin))
        self.assertTrue(issubclass(ArenaServer, WsHubMixin))
        self.assertTrue(issubclass(ArenaServer, ArenaModeMixin))
        self.assertTrue(issubclass(ArenaServer, FortressServerMixin))
        self.assertTrue(issubclass(ArenaServer, DefenseServerMixin))
        self.assertTrue(issubclass(ArenaServer, PartyServerMixin))

        server = ArenaServer()
        self.assertEqual(server.game_root, (REPO_ROOT / "game").resolve())
        self.assertIsInstance(server.ensure_fortress_match("room1"), FortressMatch)
        self.assertIsInstance(server.ensure_defense_room("room1"), DefenseRoom)
        self.assertIsInstance(server.ensure_party_room("room1", "kart"), PartyRoom)

        # Loopback + localhost Origin/Host security check
        ok_local, status_local, _ = ArenaServer._is_authorized_local_api_request(
            "POST",
            {"host": "127.0.0.1:7000", "origin": "http://127.0.0.1:7000", "content-type": "application/json"},
            ("127.0.0.1", 54321),
        )
        self.assertTrue(ok_local)
        self.assertEqual(status_local, "200 OK")

        ok_lan, status_lan, _ = ArenaServer._is_authorized_local_api_request(
            "GET",
            {"host": "192.168.0.10:7000"},
            ("192.168.0.55", 54321),
        )
        self.assertFalse(ok_lan)
        self.assertEqual(status_lan, "403 Forbidden")

        ok_evil_origin, status_evil, _ = ArenaServer._is_authorized_local_api_request(
            "POST",
            {"host": "127.0.0.1:7000", "origin": "https://evil.example", "content-type": "application/json"},
            ("127.0.0.1", 54321),
        )
        self.assertFalse(ok_evil_origin)
        self.assertEqual(status_evil, "403 Forbidden")


if __name__ == "__main__":
    unittest.main()
