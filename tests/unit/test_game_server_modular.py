import sys
import tempfile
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

        class _DummyWriter:
            def __init__(self, peer: tuple[str, int]) -> None:
                self._peer = peer

            def get_extra_info(self, name: str):
                return self._peer if name == "peername" else None

        # Loopback + localhost Origin/Host security check
        ok_local = ArenaServer._is_authorized_local_api_request(
            _DummyWriter(("127.0.0.1", 54321)),  # type: ignore[arg-type]
            {"host": "127.0.0.1:7000", "origin": "http://127.0.0.1:7000", "content-type": "application/json"},
        )
        self.assertTrue(ok_local)

        ok_lan = ArenaServer._is_authorized_local_api_request(
            _DummyWriter(("192.168.0.55", 54321)),  # type: ignore[arg-type]
            {"host": "192.168.0.10:7000"},
        )
        self.assertFalse(ok_lan)

        ok_evil_origin = ArenaServer._is_authorized_local_api_request(
            _DummyWriter(("127.0.0.1", 54321)),  # type: ignore[arg-type]
            {"host": "127.0.0.1:7000", "origin": "https://evil.example", "content-type": "application/json"},
        )
        self.assertFalse(ok_evil_origin)

    def test_atomic_write_and_backup_recovery_for_saves_and_storage(self) -> None:
        server = ArenaServer()
        self.assertIsNotNone(server.rpg_save_lock)
        self.assertIsNotNone(server.local_storage_lock)

        with tempfile.TemporaryDirectory() as tmp:
            save_path = Path(tmp) / "rpg_save.json"
            ArenaServer._atomic_write_json_dict(save_path, {"level": 10, "gold": 500})
            loaded_v1, recovered_v1 = ArenaServer._read_json_dict_with_backup(save_path)
            self.assertEqual(loaded_v1, {"level": 10, "gold": 500})
            self.assertFalse(recovered_v1)

            # Second save writes .bak of v1 before replacing with v2
            ArenaServer._atomic_write_json_dict(save_path, {"level": 12, "gold": 900})
            bak_path = save_path.with_name("rpg_save.json.bak")
            self.assertTrue(bak_path.is_file())

            # Simulate crash/corruption on primary file -> auto-recovers v1 from .bak!
            save_path.write_text("{corrupted_json", encoding="utf-8")
            recovered_data, was_recovered = ArenaServer._read_json_dict_with_backup(save_path)
            self.assertTrue(was_recovered)
            self.assertEqual(recovered_data, {"level": 10, "gold": 500})
            # And primary file is healed back to valid JSON
            healed, was_recovered_again = ArenaServer._read_json_dict_with_backup(save_path)
            self.assertFalse(was_recovered_again)
            self.assertEqual(healed, {"level": 10, "gold": 500})


if __name__ == "__main__":
    unittest.main()
