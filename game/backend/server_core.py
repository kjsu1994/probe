"""ArenaServer composition class and CLI main() entry coroutine."""

from __future__ import annotations

import argparse
import asyncio
import os
import socket
import time
import uuid
from pathlib import Path
from typing import Any

try:
    from game.backend.constants import (
        LAN_DISCOVERY_PORT,
        PARTY_GAME_TYPES,
        ROOT,
        TICK_RATE,
    )
except ImportError:
    from backend.constants import (  # type: ignore
        LAN_DISCOVERY_PORT,
        PARTY_GAME_TYPES,
        ROOT,
        TICK_RATE,
    )

try:
    from game.backend.models import ArenaRoom, HubClient, HubRoom
except ImportError:
    from backend.models import ArenaRoom, HubClient, HubRoom  # type: ignore

try:
    from game.backend.lan_discovery import LanDiscoveryService, get_primary_lan_ip
except ImportError:
    from backend.lan_discovery import LanDiscoveryService, get_primary_lan_ip  # type: ignore

try:
    from game.backend.http_api import HttpStorageApiMixin
except ImportError:
    from backend.http_api import HttpStorageApiMixin  # type: ignore

try:
    from game.backend.ws_hub import WsHubMixin
except ImportError:
    from backend.ws_hub import WsHubMixin  # type: ignore

try:
    from game.backend.arena import ArenaModeMixin
except ImportError:
    from backend.arena import ArenaModeMixin  # type: ignore

try:
    from game.backend.fortress import FortressMatch, FortressServerMixin
except ImportError:
    from backend.fortress import FortressMatch, FortressServerMixin  # type: ignore

try:
    from game.backend.defense import DefenseRoom, DefenseServerMixin
except ImportError:
    from backend.defense import DefenseRoom, DefenseServerMixin  # type: ignore

try:
    from game.backend.party import PartyRoom, PartyServerMixin
except ImportError:
    from backend.party import PartyRoom, PartyServerMixin  # type: ignore


class ArenaServer(
    HttpStorageApiMixin,
    WsHubMixin,
    ArenaModeMixin,
    FortressServerMixin,
    DefenseServerMixin,
    PartyServerMixin,
):
    def __init__(
        self, game_root: Path | str = ROOT, home_path: Path | str | None = None
    ) -> None:
        self.game_root = Path(game_root).resolve()
        self.home_path = Path(home_path).resolve() if home_path else None
        self.arena_rooms: dict[str, ArenaRoom] = {}
        self.fortress_rooms: dict[str, FortressMatch] = {}
        self.defense_rooms: dict[str, DefenseRoom] = {}
        self.party_rooms: dict[str, PartyRoom] = {}
        self.hub_clients: dict[str, HubClient] = {}
        self.hub_rooms: dict[str, HubRoom] = {}
        self.rpg_save_path = self.default_user_data_dir() / "saves" / "rpg_save.json"
        self.local_storage_path = (
            self.default_user_data_dir() / "storage" / "local_storage.json"
        )
        self.rpg_save_lock = asyncio.Lock()
        self.local_storage_lock = asyncio.Lock()
        self.next_hub_client_id = 1
        self.running = True
        self.node_id = uuid.uuid4().hex[:10]
        self.host_name = (
            os.environ.get("LAN_HOST_NAME", "").strip()
            or socket.gethostname()
            or "GoodETC-PC"
        )
        self.started_at = time.time()
        self.listen_port = 7000
        self.preferred_lan_ip = os.environ.get("LAN_ADVERTISE_IP", "").strip()
        self.lan_discovery: LanDiscoveryService | None = None

    async def start_lan_discovery(
        self, listen_port: int, udp_port: int = LAN_DISCOVERY_PORT
    ) -> None:
        self.listen_port = int(listen_port)
        self.lan_discovery = LanDiscoveryService(
            self, listen_port=self.listen_port, udp_port=udp_port
        )
        await self.lan_discovery.start()

    async def stop_lan_discovery(self) -> None:
        if self.lan_discovery:
            await self.lan_discovery.stop()
            self.lan_discovery = None

    def default_user_data_dir(self) -> Path:
        if os.name == "nt":
            base = os.environ.get("APPDATA") or str(Path.home() / "AppData" / "Roaming")
            return Path(base) / "Good_ETC"
        return Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")) / "good_etc"

    def clean_room_id(self, value: Any, fallback: str = "MAIN") -> str:
        raw = str(value or "").strip().upper()
        clean = "".join(ch for ch in raw if ch.isalnum())
        return (clean or fallback)[:16]

    def ensure_arena_room(self, room_id: str) -> ArenaRoom:
        room_id = self.clean_room_id(room_id)
        if room_id not in self.arena_rooms:
            self.arena_rooms[room_id] = ArenaRoom(id=room_id)
        return self.arena_rooms[room_id]

    def ensure_fortress_match(self, room_id: str) -> FortressMatch:
        room_id = self.clean_room_id(room_id)
        if room_id not in self.fortress_rooms:
            self.fortress_rooms[room_id] = FortressMatch(room_id=room_id)
        return self.fortress_rooms[room_id]

    def ensure_defense_room(self, room_id: str) -> DefenseRoom:
        room_id = self.clean_room_id(room_id)
        if room_id not in self.defense_rooms:
            self.defense_rooms[room_id] = DefenseRoom(room_id=room_id)
        return self.defense_rooms[room_id]

    def ensure_party_room(self, room_id: str, game_type: str = "kart") -> PartyRoom:
        room_id = self.clean_room_id(room_id)
        game_type = game_type if game_type in PARTY_GAME_TYPES else "kart"
        if room_id not in self.party_rooms:
            self.party_rooms[room_id] = PartyRoom(room_id=room_id, game_type=game_type)
        return self.party_rooms[room_id]

    def room_has_activity(self, room_id: str) -> bool:
        arena_room = self.arena_rooms.get(room_id)
        fortress_room = self.fortress_rooms.get(room_id)
        defense_room = self.defense_rooms.get(room_id)
        party_room = self.party_rooms.get(room_id)
        return (
            any(client.room_id == room_id for client in self.hub_clients.values())
            or bool(arena_room and arena_room.clients)
            or bool(fortress_room and fortress_room.clients)
            or bool(defense_room and defense_room.clients)
            or bool(party_room and party_room.clients)
        )

    async def cleanup_hub_room_if_empty(self, room_id: str) -> None:
        room_id = self.clean_room_id(room_id)
        if room_id not in self.hub_rooms:
            return
        if self.room_has_activity(room_id):
            await self.broadcast_hub_room_list()
            return
        self.hub_rooms.pop(room_id, None)
        await self.broadcast_hub_room_list()


    async def game_loop(self) -> None:
        last = time.monotonic()
        while self.running:
            now = time.monotonic()
            dt = min(0.05, now - last)
            last = now
            self.update_players(dt, now)
            for match in list(self.fortress_rooms.values()):
                match.update(dt, now)
            for room in list(self.defense_rooms.values()):
                room.update(dt)
            for room in list(self.party_rooms.values()):
                room.update(dt, now)
            await self.broadcast_state()
            await self.broadcast_fortress_state()
            await self.broadcast_defense_state()
            await self.broadcast_party_state()
            await asyncio.sleep(1 / TICK_RATE)



async def main() -> None:
    parser = argparse.ArgumentParser(description="Run the LAN Arena server.")
    parser.add_argument("--host", default=os.environ.get("LAN_ARENA_HOST", "0.0.0.0"))
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("PORT") or os.environ.get("LAN_ARENA_PORT") or "7000"),
    )
    args = parser.parse_args()

    arena = ArenaServer()
    server = await asyncio.start_server(arena.handle_connection, args.host, args.port)
    await arena.start_lan_discovery(args.port)
    sockets = ", ".join(str(sock.getsockname()) for sock in server.sockets or [])
    lan_ip = get_primary_lan_ip()
    print(f"LAN Arena listening on {sockets}")
    print(f"Open http://localhost:{args.port}/ on the host PC.")
    print(f"LAN users can open http://{lan_ip}:{args.port}/ (UDP discovery port {LAN_DISCOVERY_PORT}).")

    loop_task = asyncio.create_task(arena.game_loop())
    try:
        async with server:
            await server.serve_forever()
    except KeyboardInterrupt:
        arena.running = False
    finally:
        arena.running = False
        await arena.stop_lan_discovery()
        loop_task.cancel()
        try:
            await loop_task
        except asyncio.CancelledError:
            pass
