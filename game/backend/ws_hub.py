"""RFC 6455 WebSocket framing helpers and /hub room & Share&Drop relay mixin."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import math
import random
import time
from typing import Any

try:
    from game.backend.constants import GUID, MAX_WS_FRAME_BYTES, PARTY_GAME_TYPES
except ImportError:
    from backend.constants import GUID, MAX_WS_FRAME_BYTES, PARTY_GAME_TYPES  # type: ignore

try:
    from game.backend.models import HubClient, HubRoom
except ImportError:
    from backend.models import HubClient, HubRoom  # type: ignore


class WsHubMixin:
    def safe_float(self, value: Any, fallback: float) -> float:
        try:
            result = float(value)
        except (TypeError, ValueError):
            return fallback
        if not math.isfinite(result):
            return fallback
        return result

    def safe_int(self, value: Any, fallback: int) -> int:
        try:
            result = int(value)
        except (TypeError, ValueError):
            return fallback
        return result

    async def read_ws_message(
        self,
        reader: asyncio.StreamReader,
        writer: asyncio.StreamWriter | None = None,
        write_lock: asyncio.Lock | None = None,
    ) -> str | None:
        fragments: list[bytes] = []
        total_len = 0
        in_text_msg = False

        while True:
            first = await reader.readexactly(2)
            fin = bool(first[0] & 0x80)
            opcode = first[0] & 0x0F
            masked = bool(first[1] & 0x80)
            length = first[1] & 0x7F
            if length == 126:
                length = int.from_bytes(await reader.readexactly(2), "big")
            elif length == 127:
                length = int.from_bytes(await reader.readexactly(8), "big")
            if length > MAX_WS_FRAME_BYTES:
                raise ConnectionError("Frame too large")
            mask = await reader.readexactly(4) if masked else b""
            payload = await reader.readexactly(length)
            if masked:
                payload = bytes(
                    byte ^ mask[index % 4] for index, byte in enumerate(payload)
                )

            if opcode == 8:
                return None
            if opcode == 9:
                # RFC 6455: Reply to PING with PONG immediately to keep cloud proxy connections healthy
                if writer is not None and not writer.is_closing():
                    pong_payload = payload[:125]
                    pong_frame = bytes([0x8A, len(pong_payload)]) + pong_payload
                    try:
                        if write_lock is not None:
                            async with write_lock:
                                writer.write(pong_frame)
                                await writer.drain()
                        else:
                            writer.write(pong_frame)
                            await writer.drain()
                    except OSError:
                        return None
                continue
            if opcode == 10:
                continue

            if opcode == 1:
                fragments = [payload]
                total_len = len(payload)
                in_text_msg = True
                if fin:
                    return payload.decode("utf-8")
                continue

            if opcode == 0 and in_text_msg:
                total_len += len(payload)
                if total_len > MAX_WS_FRAME_BYTES:
                    raise ConnectionError("Message too large")
                fragments.append(payload)
                if fin:
                    return b"".join(fragments).decode("utf-8")
                continue

            if fin:
                return ""

    async def send_json(
        self,
        writer: asyncio.StreamWriter,
        data: dict[str, Any],
        lock: asyncio.Lock,
    ) -> None:
        payload = json.dumps(data, separators=(",", ":")).encode("utf-8")
        frame = self.build_ws_frame(payload)
        async with lock:
            writer.write(frame)
            await writer.drain()

    def build_ws_frame(self, payload: bytes) -> bytes:
        length = len(payload)
        if length < 126:
            header = bytes([0x81, length])
        elif length < 65536:
            header = bytes([0x81, 126]) + length.to_bytes(2, "big")
        else:
            header = bytes([0x81, 127]) + length.to_bytes(8, "big")
        return header + payload


    async def handle_hub_websocket(
        self,
        reader: asyncio.StreamReader,
        writer: asyncio.StreamWriter,
        headers: dict[str, str],
    ) -> None:
        key = headers.get("sec-websocket-key")
        if not key:
            writer.close()
            await writer.wait_closed()
            return

        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        writer.write(
            (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
            ).encode("ascii")
        )
        await writer.drain()

        client = self.create_hub_client(writer)
        self.hub_clients[client.id] = client
        await self.send_json(
            writer,
            {
                "type": "hub_welcome",
                "id": client.id,
                "serverTime": round(time.time(), 3),
            },
            client.write_lock,
        )
        await self.send_hub_info(client)
        await self.send_hub_room_list(client)

        try:
            while self.running:
                message = await self.read_ws_message(reader, writer, client.write_lock)
                if message is None:
                    break
                await self.handle_hub_message(client, message)
        except (asyncio.IncompleteReadError, ConnectionError, OSError, UnicodeDecodeError):
            pass
        finally:
            await self.remove_hub_client(client)
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass

    def create_hub_client(self, writer: asyncio.StreamWriter) -> HubClient:
        client_id = f"h{self.next_hub_client_id}"
        self.next_hub_client_id += 1
        peer_info = writer.get_extra_info("peername")
        peer = str(peer_info[0]) if peer_info else ""
        return HubClient(id=client_id, writer=writer, peer=peer)

    async def handle_hub_message(self, client: HubClient, raw: str) -> None:
        try:
            message = json.loads(raw)
        except json.JSONDecodeError:
            return

        kind = str(message.get("type") or "")
        if kind == "hello":
            client.name = self.clean_hub_name(message.get("name"))
            client.runtime = self.clean_hub_meta(message.get("runtime"), 24)
            client.page_host = self.clean_hub_meta(message.get("pageHost"), 80)
            client.page_port = self.clean_hub_meta(message.get("pagePort"), 12)
            client.game_host = self.clean_hub_meta(message.get("gameHost"), 80)
            client.game_port = self.clean_hub_meta(message.get("gamePort"), 12)
            await self.send_hub_info(client)
            if client.room_id:
                await self.broadcast_hub_presence(client.room_id)
            return

        if kind == "room_list":
            await self.send_hub_room_list(client)
            return

        if kind == "create_room":
            await self.create_hub_room(client, message)
            return

        if kind == "join_room":
            await self.join_hub_room(
                client,
                self.clean_room_id(message.get("roomId"), ""),
                str(message.get("pin") or "").strip()[:24],
            )
            return

        if kind == "leave_room":
            await self.leave_hub_room(client)
            return

        if kind == "ping":
            await self.send_json(
                client.writer,
                {
                    "type": "pong",
                    "sentAt": message.get("sentAt"),
                    "serverTime": round(time.time(), 3),
                },
                client.write_lock,
            )
            return

        if kind == "chat_message":
            await self.relay_hub_room_message(client, message)
            return

        if kind in {"file_offer", "file_chunk", "file_done", "file_cancel"}:
            await self.relay_hub_room_message(client, message, exclude=client.id)

    async def create_hub_room(
        self, client: HubClient, message: dict[str, Any]
    ) -> None:
        feature = str(message.get("feature") or "drop").strip().lower()[:24]
        if feature not in {"drop", "arena", "fortress", "defense", *PARTY_GAME_TYPES}:
            feature = "drop"
        pin = (
            ""
            if feature in {"arena", "fortress", "defense", *PARTY_GAME_TYPES}
            else str(message.get("pin") or "").strip()[:24]
        )
        room = HubRoom(
            id=self.make_hub_room_id(),
            name=str(message.get("name") or "LAN Room").strip()[:40] or "LAN Room",
            feature=feature,
            pin=pin,
            host_id=client.id,
        )
        self.hub_rooms[room.id] = room
        await self.join_hub_room(client, room.id, room.pin, is_new=True)
        await self.broadcast_hub_room_list()

    async def join_hub_room(
        self,
        client: HubClient,
        room_id: str,
        pin: str = "",
        is_new: bool = False,
    ) -> None:
        room = self.hub_rooms.get(room_id)
        if not room:
            await self.send_hub_error(client, "방을 찾을 수 없습니다.")
            return
        if room.pin and room.pin != pin:
            await self.send_hub_error(client, "PIN이 일치하지 않습니다.")
            return

        if client.room_id and client.room_id != room.id:
            await self.leave_hub_room(client, notify=False)
        client.room_id = room.id
        await self.send_json(
            client.writer,
            {
                "type": "room_joined",
                "room": self.hub_room_payload(room),
                "isNew": is_new,
                "participants": self.hub_participants(room.id),
            },
            client.write_lock,
        )
        await self.broadcast_hub_presence(room.id)
        await self.broadcast_hub_room_list()

    async def leave_hub_room(
        self, client: HubClient, notify: bool = True
    ) -> None:
        room_id = client.room_id
        if not room_id:
            return
        client.room_id = ""
        if notify:
            await self.send_json(
                client.writer,
                {"type": "room_left", "roomId": room_id},
                client.write_lock,
            )
        await self.cleanup_hub_room_if_empty(room_id)
        if room_id not in self.hub_rooms:
            return
        await self.broadcast_hub_presence(room_id)

    async def remove_hub_client(self, client: HubClient) -> None:
        room_id = client.room_id
        self.hub_clients.pop(client.id, None)
        if room_id:
            await self.cleanup_hub_room_if_empty(room_id)
            if room_id in self.hub_rooms:
                await self.broadcast_hub_presence(room_id)

    async def relay_hub_room_message(
        self,
        client: HubClient,
        message: dict[str, Any],
        exclude: str | None = None,
    ) -> None:
        room_id = client.room_id
        if not room_id or room_id not in self.hub_rooms:
            await self.send_hub_error(client, "먼저 방에 참여하세요.")
            return
        allowed = {
            "type",
            "transferId",
            "fileName",
            "fileSize",
            "fileType",
            "chunkIndex",
            "totalChunks",
            "data",
            "size",
            "message",
            "chatId",
            "sentAt",
        }
        payload = {key: message.get(key) for key in allowed if key in message}
        payload.update(
            {
                "senderId": client.id,
                "senderName": client.name,
                "roomId": room_id,
                "serverTime": round(time.time(), 3),
            }
        )
        await self.broadcast_hub_room(room_id, payload, exclude=exclude)

    def clean_hub_name(self, value: Any) -> str:
        return str(value or "Guest").strip()[:24] or "Guest"

    def clean_hub_meta(self, value: Any, limit: int = 80) -> str:
        return str(value or "").replace("\r", "").replace("\n", "").strip()[:limit]

    def make_hub_room_id(self) -> str:
        alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        while True:
            room_id = "".join(random.choice(alphabet) for _ in range(5))
            if room_id not in self.hub_rooms:
                return room_id

    def hub_room_payload(self, room: HubRoom) -> dict[str, Any]:
        hub_count = sum(
            1 for client in self.hub_clients.values() if client.room_id == room.id
        )
        arena_room = self.arena_rooms.get(room.id)
        arena_count = len(arena_room.clients) if arena_room else 0
        fortress_room = self.fortress_rooms.get(room.id)
        fortress_summary = (
            fortress_room.summary()
            if fortress_room
            else {"gameCount": 0, "playerCount": 0, "spectatorCount": 0, "ready": False}
        )
        defense_room = self.defense_rooms.get(room.id)
        defense_summary = (
            defense_room.summary()
            if defense_room
            else {"gameCount": 0, "playerCount": 0, "spectatorCount": 0, "ready": False}
        )
        party_room = self.party_rooms.get(room.id)
        party_summary = (
            party_room.summary()
            if party_room
            else {"gameCount": 0, "playerCount": 0, "spectatorCount": 0, "ready": False}
        )
        game_count = arena_count
        player_count = arena_count
        spectator_count = 0
        ready = bool(arena_count)
        if room.feature == "fortress":
            game_count = fortress_summary["gameCount"]
            player_count = fortress_summary["playerCount"]
            spectator_count = fortress_summary["spectatorCount"]
            ready = fortress_summary["ready"]
        elif room.feature == "defense":
            game_count = defense_summary["gameCount"]
            player_count = defense_summary["playerCount"]
            spectator_count = 0
            ready = defense_summary["ready"]
        elif room.feature in PARTY_GAME_TYPES:
            game_count = party_summary["gameCount"]
            player_count = party_summary["playerCount"]
            spectator_count = 0
            ready = party_summary["ready"]
        return {
            "id": room.id,
            "name": room.name,
            "feature": room.feature,
            "locked": bool(room.pin),
            "hostId": room.host_id,
            "count": hub_count,
            "hubCount": hub_count,
            "gameCount": game_count,
            "playerCount": player_count,
            "spectatorCount": spectator_count,
            "ready": ready,
            "createdAt": round(room.created_at, 3),
        }

    def hub_participants(self, room_id: str) -> list[dict[str, Any]]:
        room = self.hub_rooms.get(room_id)
        return [
            {
                "id": client.id,
                "name": client.name,
                "peer": client.peer,
                "runtime": client.runtime,
                "pageHost": client.page_host,
                "pagePort": client.page_port,
                "gameHost": client.game_host,
                "gamePort": client.game_port,
                "isHost": bool(room and client.id == room.host_id),
                "connectedAt": round(client.connected_at, 3),
            }
            for client in self.hub_clients.values()
            if client.room_id == room_id
        ]

    async def send_hub_info(self, client: HubClient) -> None:
        await self.send_json(
            client.writer,
            {
                "type": "hub_info",
                "id": client.id,
                "name": client.name,
                "peer": client.peer,
                "runtime": client.runtime,
                "pageHost": client.page_host,
                "pagePort": client.page_port,
                "gameHost": client.game_host,
                "gamePort": client.game_port,
                "serverTime": round(time.time(), 3),
            },
            client.write_lock,
        )

    async def send_hub_room_list(self, client: HubClient) -> None:
        await self.send_json(
            client.writer,
            {
                "type": "room_list",
                "rooms": [self.hub_room_payload(room) for room in self.hub_rooms.values()],
            },
            client.write_lock,
        )

    async def send_hub_error(self, client: HubClient, message: str) -> None:
        await self.send_json(
            client.writer,
            {"type": "hub_error", "message": message},
            client.write_lock,
        )

    async def broadcast_hub_room_list(self) -> None:
        if self.lan_discovery:
            self.lan_discovery.notify_state_changed()
        payload = {
            "type": "room_list",
            "rooms": [self.hub_room_payload(room) for room in self.hub_rooms.values()],
        }
        for client in list(self.hub_clients.values()):
            try:
                await self.send_json(client.writer, payload, client.write_lock)
            except (ConnectionError, OSError):
                pass

    async def broadcast_hub_presence(self, room_id: str) -> None:
        await self.broadcast_hub_room(
            room_id,
            {
                "type": "presence",
                "roomId": room_id,
                "participants": self.hub_participants(room_id),
            },
        )

    async def broadcast_hub_room(
        self,
        room_id: str,
        payload: dict[str, Any],
        exclude: str | None = None,
    ) -> None:
        for peer in list(self.hub_clients.values()):
            if peer.room_id != room_id or peer.id == exclude:
                continue
            try:
                await self.send_json(peer.writer, payload, peer.write_lock)
            except (ConnectionError, OSError):
                pass
