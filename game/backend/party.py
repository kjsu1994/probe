"""Party Arcade (/party: kart, bomb, snake, coin) room engine and WebSocket mixin."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import math
import random
import time
from typing import Any
from urllib.parse import parse_qs

try:
    from game.backend.constants import (
        COLORS,
        GUID,
        PARTY_GAME_CONFIGS,
        PARTY_GAME_TYPES,
        PARTY_HEIGHT,
        PARTY_PLAYER_RADIUS,
        PARTY_SNAKE_SELF_SAFE_POINTS,
        PARTY_SNAKE_SPAWN_SAFE_SECONDS,
        PARTY_SNAKE_TRAIL_POINT_GAP,
        PARTY_WIDTH,
        party_clamp,
        party_distance,
        party_distance_to_polyline,
        party_in_bomb_blast,
    )
except ImportError:
    from backend.constants import (  # type: ignore
        COLORS,
        GUID,
        PARTY_GAME_CONFIGS,
        PARTY_GAME_TYPES,
        PARTY_HEIGHT,
        PARTY_PLAYER_RADIUS,
        PARTY_SNAKE_SELF_SAFE_POINTS,
        PARTY_SNAKE_SPAWN_SAFE_SECONDS,
        PARTY_SNAKE_TRAIL_POINT_GAP,
        PARTY_WIDTH,
        party_clamp,
        party_distance,
        party_distance_to_polyline,
        party_in_bomb_blast,
    )

try:
    from game.backend.models import (
        PartyBlock,
        PartyBomb,
        PartyClient,
        PartyEffect,
        PartyPickup,
    )
except ImportError:
    from backend.models import (  # type: ignore
        PartyBlock,
        PartyBomb,
        PartyClient,
        PartyEffect,
        PartyPickup,
    )


class PartyRoom:
    def __init__(self, room_id: str, game_type: str = "kart") -> None:
        self.room_id = room_id
        self.game_type = game_type if game_type in PARTY_GAME_TYPES else "kart"
        self.config = PARTY_GAME_CONFIGS[self.game_type]
        self.clients: dict[str, PartyClient] = {}
        self.host_id = ""
        self.next_client_id = 1
        self.next_pickup_id = 1
        self.next_bomb_id = 1
        self.next_block_id = 1
        self.pickups: list[PartyPickup] = []
        self.bombs: list[PartyBomb] = []
        self.blocks: list[PartyBlock] = []
        self.kart_oils: list[dict[str, Any]] = []
        self.effects: list[PartyEffect] = []
        self.started_at = time.time()
        self.ends_at = self.started_at + float(self.config["duration"])
        self.finished = False
        self.winner_id = ""
        self.winner_name = ""
        self.status = f"{self.config['name']} 방이 열렸습니다."
        self.seed_pickups()
        self.seed_blocks()

    def create_client(self, writer: asyncio.StreamWriter) -> PartyClient:
        client = PartyClient(
            id=f"g{self.next_client_id}",
            writer=writer,
            room_id=self.room_id,
            game_type=self.game_type,
            color=COLORS[(self.next_client_id - 1) % len(COLORS)],
        )
        self.next_client_id += 1
        self.place_client(client)
        return client

    def add_client(self, client: PartyClient) -> None:
        self.clients[client.id] = client
        self.ensure_host()
        self.status = f"{client.name}님이 참가했습니다."

    def remove_client(self, client: PartyClient) -> None:
        self.clients.pop(client.id, None)
        if client.id == self.host_id:
            self.host_id = ""
        self.ensure_host()

    def ensure_host(self) -> None:
        if self.host_id in self.clients:
            return
        oldest = sorted(self.clients.values(), key=lambda client: client.connected_at)
        self.host_id = oldest[0].id if oldest else ""

    def summary(self) -> dict[str, Any]:
        return {
            "gameCount": len(self.clients),
            "playerCount": len(self.clients),
            "spectatorCount": 0,
            "ready": bool(self.clients),
        }

    def restart(self, client: PartyClient) -> str:
        if client.id != self.host_id:
            return "방장만 라운드를 다시 시작할 수 있습니다."
        self.pickups.clear()
        self.bombs.clear()
        self.blocks.clear()
        self.kart_oils.clear()
        self.effects.clear()
        self.started_at = time.time()
        self.ends_at = self.started_at + float(self.config["duration"])
        self.finished = False
        self.winner_id = ""
        self.winner_name = ""
        self.seed_pickups()
        self.seed_blocks()
        for player in self.clients.values():
            player.score = 0
            player.lap = 0
            player.checkpoint = 0
            player.trail.clear()
            player.alive = True
            player.vx = 0
            player.vy = 0
            player.cooldown_until = 0
            player.boosted_until = 0
            player.shield_until = 0
            player.snake_spawn_safe_until = 0
            player.snake_bite_until = 0
            player.drift_charge = 0
            player.drifting = False
            player.draft_charge = 0
            player.drafting = False
            player.oil_spin_until = 0
            player.bomb_power = 0
            player.bomb_limit = 1
            player.bomb_kick_until = 0.0
            player.bomb_remote = 0
            player.coin_combo = 0
            player.coin_combo_until = 0
            player.magnet_until = 0
            player.frenzy_until = 0
            player.coin_bank_until = 0
            player.kart_pad_cooldowns.clear()
            player.action_latched = False
            self.place_client(player)
        self.status = "라운드를 다시 시작했습니다."
        return ""

    def place_client(self, client: PartyClient) -> None:
        index = max(0, self.next_client_id - 1)
        if self.game_type == "kart":
            client.x = 580 + (index % 4) * 46
            client.y = 1590 + (index // 4) * 48
            client.angle = 0
        else:
            margin = 90
            for _ in range(80):
                client.x = random.uniform(margin, PARTY_WIDTH - margin)
                client.y = random.uniform(margin, PARTY_HEIGHT - margin)
                if not self.client_hits_block(client.x, client.y) and (
                    self.game_type != "snake" or self.snake_spawn_clear(client, client.x, client.y)
                ):
                    break
            client.angle = random.uniform(-math.pi, math.pi)
        client.vx = 0
        client.vy = 0
        client.alive = True
        client.respawn_at = 0
        client.shield_until = 0
        client.snake_spawn_safe_until = (
            time.monotonic() + PARTY_SNAKE_SPAWN_SAFE_SECONDS if self.game_type == "snake" else 0
        )
        client.snake_bite_until = 0
        client.drift_charge = 0
        client.drifting = False
        client.draft_charge = 0
        client.drafting = False
        client.oil_spin_until = 0
        client.coin_combo = 0
        client.coin_combo_until = 0
        client.magnet_until = 0
        client.frenzy_until = 0
        client.coin_bank_until = 0
        client.bomb_remote = 0
        client.kart_pad_cooldowns.clear()
        client.action_latched = False
        client.trail = [(client.x, client.y)]

    def snake_spawn_clear(self, client: PartyClient, x: float, y: float) -> bool:
        for other in self.clients.values():
            if other.id == client.id or not other.alive:
                continue
            if party_distance(x, y, other.x, other.y) < 160:
                return False
            for trail_x, trail_y in other.trail[-80:]:
                if party_distance(x, y, trail_x, trail_y) < 90:
                    return False
        return True

    def seed_pickups(self) -> None:
        target = {"kart": 18, "bomb": 24, "snake": 60, "coin": 54}[self.game_type]
        while len(self.pickups) < target:
            kind = "coin"
            value = 1
            if self.game_type == "kart":
                kind, value = self.random_kart_pickup()
            elif self.game_type == "snake":
                roll = random.random()
                if roll < 0.12:
                    kind = "boost"
                    value = 2
                elif roll < 0.22:
                    kind = "gem"
                    value = 3
                elif roll < 0.29:
                    kind = "shield"
                elif roll < 0.34:
                    kind = "feast"
                    value = 8
            elif self.game_type == "coin":
                kind, value = self.random_coin_pickup()
            elif self.game_type == "bomb":
                kind, value = self.random_bomb_pickup()
            self.pickups.append(
                PartyPickup(
                    id=self.next_pickup_id,
                    x=random.uniform(80, PARTY_WIDTH - 80),
                    y=random.uniform(80, PARTY_HEIGHT - 80),
                    kind=kind,
                    value=value,
                )
            )
            self.next_pickup_id += 1

    def random_kart_pickup(self) -> tuple[str, int]:
        roll = random.random()
        if roll < 0.18:
            return ("nitro", 1)
        if roll < 0.38:
            return ("oil", 1)
        if roll < 0.62:
            return ("boost", 1)
        return ("coin", 2 if random.random() < 0.25 else 1)

    def random_bomb_pickup(self) -> tuple[str, int]:
        roll = random.random()
        if roll < 0.18:
            return ("flame", 1)
        if roll < 0.34:
            return ("bombup", 1)
        if roll < 0.5:
            return ("speed", 1)
        if roll < 0.62:
            return ("kick", 1)
        if roll < 0.74:
            return ("remote", 1)
        return ("coin", 2 if random.random() < 0.35 else 1)

    def random_coin_pickup(self) -> tuple[str, int]:
        roll = random.random()
        if roll < 0.1:
            return ("shield", 1)
        if roll < 0.2:
            return ("magnet", 1)
        if roll < 0.28:
            return ("frenzy", 1)
        if roll < 0.44:
            return ("gem", 5)
        return ("coin", 3 if random.random() < 0.2 else 1)

    def seed_blocks(self) -> None:
        if self.game_type != "bomb" or self.blocks:
            return
        for x in range(320, PARTY_WIDTH - 260, 220):
            for y in range(280, PARTY_HEIGHT - 220, 220):
                if (x // 220 + y // 220) % 5 == 0:
                    continue
                if any(
                    party_distance(x, y, spawn_x, spawn_y) < 260
                    for spawn_x, spawn_y in (
                        (420, 420),
                        (PARTY_WIDTH - 420, 420),
                        (420, PARTY_HEIGHT - 420),
                        (PARTY_WIDTH - 420, PARTY_HEIGHT - 420),
                    )
                ):
                    continue
                self.blocks.append(PartyBlock(id=self.next_block_id, x=float(x), y=float(y)))
                self.next_block_id += 1

    def client_hits_block(self, x: float, y: float) -> bool:
        if self.game_type != "bomb":
            return False
        return any(
            abs(x - block.x) < block.size / 2 + PARTY_PLAYER_RADIUS
            and abs(y - block.y) < block.size / 2 + PARTY_PLAYER_RADIUS
            for block in self.blocks
        )

    def handle_message(self, client: PartyClient, raw: str) -> str:
        try:
            message = json.loads(raw)
        except json.JSONDecodeError:
            return ""
        kind = str(message.get("type") or "")
        if kind == "party_join":
            client.name = str(message.get("name") or "Player").strip()[:18] or "Player"
            return ""
        if kind == "party_input":
            client.input = {
                "up": bool(message.get("up")),
                "down": bool(message.get("down")),
                "left": bool(message.get("left")),
                "right": bool(message.get("right")),
                "action": bool(message.get("action")),
            }
            return ""
        if kind == "party_restart":
            return self.restart(client)
        return ""

    def update(self, dt: float, now: float) -> None:
        self.effects = [effect for effect in self.effects if self.tick_effect(effect, dt)]
        if self.finished:
            return
        if now >= self.ends_at:
            self.finish_round("시간 종료")
            return
        self.seed_pickups()
        if self.game_type == "kart":
            self.update_kart(dt, now)
        elif self.game_type == "bomb":
            self.update_walkers(dt, now)
            self.update_bombs(dt, now)
        elif self.game_type == "snake":
            self.update_snakes(dt, now)
        else:
            self.update_walkers(dt, now)
            self.update_coin_pickups(dt, now)
            self.update_coin_hazards(now)
            self.update_coin_banks(now)
        self.collect_pickups(now)

    def tick_effect(self, effect: PartyEffect, dt: float) -> bool:
        effect.ttl -= dt
        return effect.ttl > 0

    def add_effect(
        self,
        x: float,
        y: float,
        kind: str,
        color: str,
        ttl: float = 0.8,
        text: str = "",
    ) -> None:
        self.effects.append(PartyEffect(x=x, y=y, kind=kind, color=color, ttl=ttl, text=text))
        self.effects = self.effects[-48:]

    def kart_boost_pads(self) -> list[dict[str, float | str]]:
        checkpoints = self.config.get("track", [])
        pads: list[dict[str, float | str]] = []
        if self.game_type != "kart" or len(checkpoints) < 2:
            return pads
        for pad_number, index in enumerate(range(0, len(checkpoints), 2), start=1):
            start = checkpoints[index]
            end = checkpoints[(index + 1) % len(checkpoints)]
            start_x, start_y = float(start[0]), float(start[1])
            end_x, end_y = float(end[0]), float(end[1])
            pads.append(
                {
                    "id": f"pad{pad_number}",
                    "x": start_x * 0.48 + end_x * 0.52,
                    "y": start_y * 0.48 + end_y * 0.52,
                    "angle": math.atan2(end_y - start_y, end_x - start_x),
                }
            )
        return pads

    def apply_kart_boost_pad(self, client: PartyClient, now: float) -> None:
        for pad in self.kart_boost_pads():
            pad_id = str(pad["id"])
            if now < client.kart_pad_cooldowns.get(pad_id, 0):
                continue
            if party_distance(client.x, client.y, float(pad["x"]), float(pad["y"])) > 58:
                continue
            client.boosted_until = max(client.boosted_until, now + 1.15)
            client.kart_pad_cooldowns[pad_id] = now + 3.0
            client.score += 2
            self.add_effect(client.x, client.y, "pad", client.color, 0.65, "PAD")

    def drop_kart_oil(self, client: PartyClient, now: float) -> None:
        rear_x = party_clamp(client.x - math.cos(client.angle) * 42, 42, PARTY_WIDTH - 42)
        rear_y = party_clamp(client.y - math.sin(client.angle) * 42, 42, PARTY_HEIGHT - 42)
        self.kart_oils.append(
            {
                "id": f"oil{int(now * 1000)}-{client.id}",
                "ownerId": client.id,
                "x": rear_x,
                "y": rear_y,
                "radius": 38.0,
                "ttl": now + 11.0,
                "armUntil": now + 0.65,
            }
        )
        self.kart_oils = self.kart_oils[-14:]
        self.add_effect(rear_x, rear_y, "oil", "#111827", 0.7, "OIL")

    def update_kart_oils(self, now: float) -> None:
        self.kart_oils = [oil for oil in self.kart_oils if float(oil.get("ttl", 0)) > now]

    def apply_kart_oil(self, client: PartyClient, now: float) -> None:
        if now < client.oil_spin_until:
            return
        for oil in self.kart_oils:
            if str(oil.get("ownerId") or "") == client.id:
                continue
            if float(oil.get("armUntil", 0)) > now:
                continue
            radius = float(oil.get("radius", 38.0))
            if party_distance(client.x, client.y, float(oil["x"]), float(oil["y"])) > radius + 12:
                continue
            client.oil_spin_until = now + 0.9
            client.drifting = False
            client.draft_charge = 0
            client.boosted_until = min(client.boosted_until, now + 0.22)
            client.vx *= 0.48
            client.vy *= 0.48
            client.score = max(0, client.score - 2)
            oil["ttl"] = min(float(oil.get("ttl", now + 0.45)), now + 0.45)
            self.add_effect(client.x, client.y, "oil", "#111827", 0.9, "SLIP")
            return

    def update_kart(self, dt: float, now: float) -> None:
        checkpoints = self.config["track"]
        self.update_kart_oils(now)
        for client in self.clients.values():
            controls = client.input
            oil_spinning = now < client.oil_spin_until
            turn = 0.0 if oil_spinning else float(controls.get("right", False)) - float(controls.get("left", False))
            if turn:
                client.angle += turn * 3.2 * dt
            if oil_spinning:
                client.angle += 8.6 * dt
            throttle = 0.0 if oil_spinning else float(controls.get("up", False)) - 0.5 * float(controls.get("down", False))
            boost = 1.45 if now < client.boosted_until and not oil_spinning else 1.0
            speed = math.hypot(client.vx, client.vy)
            action = False if oil_spinning else bool(controls.get("action"))
            can_drift = action and abs(turn) > 0 and throttle > 0 and speed > 90 and now >= client.cooldown_until
            if can_drift:
                client.drifting = True
                client.drift_charge = min(1.65, client.drift_charge + dt * (0.75 + speed / 440))
                client.angle += turn * 0.85 * dt
            elif client.action_latched and not action:
                if client.drift_charge >= 0.42:
                    boost_duration = min(1.6, 0.45 + client.drift_charge * 0.78)
                    client.boosted_until = now + boost_duration
                    client.cooldown_until = now + 1.15
                    boost = 1.45
                    self.add_effect(client.x, client.y, "boost", client.color, 0.7, "MINI")
                client.drift_charge = 0
                client.drifting = False
            else:
                client.drifting = False
                if not action:
                    client.drift_charge = max(0, client.drift_charge - dt * 1.8)
            client.action_latched = action
            track_distance = party_distance_to_polyline(client.x, client.y, checkpoints)
            on_track = track_distance <= 62
            grip = 0.38 if oil_spinning else (0.82 if on_track else 0.48) if client.drifting else (1.0 if on_track else 0.58)
            accel = 520 * throttle * boost * grip
            client.vx += math.cos(client.angle) * accel * dt
            client.vy += math.sin(client.angle) * accel * dt
            speed = math.hypot(client.vx, client.vy)
            drift_limit = 0.92 if client.drifting else 1.0
            oil_limit = 0.54 if oil_spinning else 1.0
            max_speed = float(self.config["speed"]) * boost * drift_limit * oil_limit * (1.0 if on_track else 0.68)
            if speed > max_speed:
                client.vx = client.vx / speed * max_speed
                client.vy = client.vy / speed * max_speed
            drag = 0.988 if on_track else 0.965
            client.vx *= drag
            client.vy *= drag
            self.move_client(client, client.vx * dt, client.vy * dt)
            self.apply_kart_boost_pad(client, now)
            self.apply_kart_oil(client, now)
            self.update_kart_draft(client, dt, now, on_track)
            target = checkpoints[client.checkpoint % len(checkpoints)]
            if party_distance(client.x, client.y, float(target[0]), float(target[1])) < 72:
                client.checkpoint += 1
                client.score += 8
                self.add_effect(client.x, client.y, "checkpoint", client.color, 0.55, "CHECK")
                if client.checkpoint >= len(checkpoints):
                    client.checkpoint = 0
                    client.lap += 1
                    client.score += 100
                    self.add_effect(client.x, client.y, "lap", client.color, 0.9, f"{client.lap} LAP")
                    self.status = f"{client.name}님이 {client.lap}바퀴를 완료했습니다."
                    if client.lap >= int(self.config["laps"]):
                        self.finish_round(f"{client.name}님 완주")
                        return

    def update_kart_draft(
        self,
        client: PartyClient,
        dt: float,
        now: float,
        on_track: bool,
    ) -> None:
        if self.game_type != "kart" or not client.alive:
            return
        if now < client.oil_spin_until:
            client.drafting = False
            client.draft_charge = 0
            return
        speed = math.hypot(client.vx, client.vy)
        forward_x = math.cos(client.angle)
        forward_y = math.sin(client.angle)
        candidates: list[tuple[float, PartyClient]] = []
        for other in self.clients.values():
            if other.id == client.id or not other.alive:
                continue
            dx = other.x - client.x
            dy = other.y - client.y
            ahead = dx * forward_x + dy * forward_y
            lateral = abs(dx * -forward_y + dy * forward_x)
            gap = math.hypot(dx, dy)
            same_direction = math.cos(other.angle - client.angle)
            if ahead > 42 and ahead < 230 and lateral < 74 and gap < 240 and same_direction > 0.55:
                candidates.append((gap, other))
        can_draft = bool(candidates) and on_track and speed > 118 and not client.drifting
        if not can_draft:
            client.drafting = False
            client.draft_charge = max(0.0, client.draft_charge - dt * 0.75)
            return
        client.drafting = True
        client.draft_charge = min(1.35, client.draft_charge + dt)
        if client.draft_charge < 1.18:
            return
        client.boosted_until = max(client.boosted_until, now + 1.05)
        client.draft_charge = 0
        client.drafting = False
        client.score += 3
        self.add_effect(client.x, client.y, "draft", client.color, 0.72, "DRAFT")

    def update_walkers(self, dt: float, now: float) -> None:
        speed = float(self.config["speed"])
        for client in self.clients.values():
            if not self.ensure_alive(client, now):
                continue
            controls = client.input
            dx = float(controls.get("right", False)) - float(controls.get("left", False))
            dy = float(controls.get("down", False)) - float(controls.get("up", False))
            length = math.hypot(dx, dy)
            if length:
                dx /= length
                dy /= length
                client.angle = math.atan2(dy, dx)
            if (
                self.game_type == "coin"
                and controls.get("action")
                and length
                and now >= client.cooldown_until
            ):
                client.boosted_until = now + 0.32
                client.cooldown_until = now + 3.0
                self.add_effect(client.x, client.y, "dash", client.color, 0.45, "DASH")
            boost_factor = 1.0
            if self.game_type == "coin" and now < client.boosted_until:
                boost_factor = 2.15
            elif self.game_type == "bomb" and now < client.boosted_until:
                boost_factor = 1.28
            move_speed = speed * boost_factor
            self.move_client(client, dx * move_speed * dt, dy * move_speed * dt)
            if self.game_type == "bomb":
                if length:
                    self.try_kick_bomb(client, dx, dy, now)
                self.maybe_drop_bomb(client, now)

    def update_snakes(self, dt: float, now: float) -> None:
        speed = float(self.config["speed"])
        for client in self.clients.values():
            if not self.ensure_alive(client, now):
                continue
            controls = client.input
            dx = float(controls.get("right", False)) - float(controls.get("left", False))
            dy = float(controls.get("down", False)) - float(controls.get("up", False))
            if dx or dy:
                next_angle = math.atan2(dy, dx)
                if math.cos(next_angle - client.angle) > -0.35:
                    client.angle = next_angle
            if controls.get("action") and now >= client.cooldown_until:
                client.boosted_until = now + 0.75
                client.cooldown_until = now + 3.2
                self.add_effect(client.x, client.y, "boost", client.color, 0.55, "SPRINT")
            hunt_speed = 1.08 if now < client.frenzy_until else 1.0
            move_speed = speed * hunt_speed * (1.5 if now < client.boosted_until else 1.0)
            self.move_client(
                client,
                math.cos(client.angle) * move_speed * dt,
                math.sin(client.angle) * move_speed * dt,
                bounce=False,
            )
            if (
                client.x <= PARTY_PLAYER_RADIUS
                or client.x >= PARTY_WIDTH - PARTY_PLAYER_RADIUS
                or client.y <= PARTY_PLAYER_RADIUS
                or client.y >= PARTY_HEIGHT - PARTY_PLAYER_RADIUS
            ):
                if self.guard_snake(client, now, "벽"):
                    continue
                self.knock_out(client, now, "벽에 닿았습니다.")
                continue
            self.append_snake_trail(client)
            limit = 22 + min(90, client.score * 2)
            client.trail = client.trail[-limit:]
            if now < client.snake_spawn_safe_until:
                continue
            for other in self.clients.values():
                if not other.alive:
                    continue
                if other.id != client.id and now < other.snake_spawn_safe_until:
                    continue
                trail = (
                    other.trail[:-PARTY_SNAKE_SELF_SAFE_POINTS]
                    if other.id == client.id
                    else other.trail
                )
                hit_index = next(
                    (
                        index
                        for index, (x, y) in enumerate(trail)
                        if party_distance(client.x, client.y, x, y) < 13
                    ),
                    None,
                )
                if hit_index is None:
                    continue
                if other.id != client.id and self.try_snake_bite(client, other, hit_index, now):
                    break
                if self.guard_snake(client, now, "꼬리"):
                    break
                self.knock_out(client, now, "꼬리에 부딪혔습니다.")
                break

    def append_snake_trail(self, client: PartyClient) -> None:
        if not client.trail or party_distance(client.x, client.y, *client.trail[-1]) >= PARTY_SNAKE_TRAIL_POINT_GAP:
            client.trail.append((client.x, client.y))

    def guard_snake(self, client: PartyClient, now: float, label: str) -> bool:
        if self.game_type != "snake" or now >= client.shield_until:
            return False
        client.shield_until = 0
        client.x = party_clamp(client.x, PARTY_PLAYER_RADIUS + 8, PARTY_WIDTH - PARTY_PLAYER_RADIUS - 8)
        client.y = party_clamp(client.y, PARTY_PLAYER_RADIUS + 8, PARTY_HEIGHT - PARTY_PLAYER_RADIUS - 8)
        client.angle = math.atan2(PARTY_HEIGHT / 2 - client.y, PARTY_WIDTH / 2 - client.x)
        client.trail = client.trail[-14:]
        self.add_effect(client.x, client.y, "shield", "#69dcff", 0.85, f"{label} 방어")
        return True

    def try_snake_bite(
        self,
        client: PartyClient,
        other: PartyClient,
        hit_index: int,
        now: float,
    ) -> bool:
        if (
            self.game_type != "snake"
            or now >= client.boosted_until
            or now < client.snake_bite_until
            or not other.trail
        ):
            return False
        cut_count = min(hit_index + 1, max(0, len(other.trail) - 14))
        if cut_count < 5:
            return False
        cut_trail = other.trail[:cut_count]
        other.trail = other.trail[cut_count:]
        reward = min(14, max(3, cut_count // 6))
        client.score += reward
        other.score = max(0, other.score - max(1, reward // 2))
        client.snake_bite_until = now + 0.75
        for index, (x, y) in enumerate(cut_trail[::10]):
            self.pickups.append(
                PartyPickup(
                    id=self.next_pickup_id,
                    x=x,
                    y=y,
                    kind="gem" if index % 2 == 0 else "coin",
                    value=3 if index % 2 == 0 else 1,
                )
            )
            self.next_pickup_id += 1
        self.pickups = self.pickups[-48:]
        self.add_effect(client.x, client.y, "bite", client.color, 0.75, f"CUT +{reward}")
        self.add_effect(other.x, other.y, "cut", other.color, 0.65, "TAIL CUT")
        return True

    def update_moving_bomb(self, bomb: PartyBomb, dt: float) -> None:
        speed = math.hypot(bomb.vx, bomb.vy)
        if speed < 8:
            bomb.vx = 0.0
            bomb.vy = 0.0
            return
        next_x = bomb.x + bomb.vx * dt
        next_y = bomb.y + bomb.vy * dt
        if self.bomb_blocked(bomb, next_x, next_y):
            bomb.vx = 0.0
            bomb.vy = 0.0
            return
        bomb.x = next_x
        bomb.y = next_y

    def try_kick_bomb(self, client: PartyClient, dir_x: float, dir_y: float, now: float) -> None:
        if self.game_type != "bomb" or now >= client.bomb_kick_until:
            return
        horizontal = abs(dir_x) >= abs(dir_y)
        kick_x = math.copysign(1.0, dir_x if horizontal and dir_x else math.cos(client.angle))
        kick_y = 0.0
        if not horizontal:
            kick_x = 0.0
            kick_y = math.copysign(1.0, dir_y if dir_y else math.sin(client.angle))
        target = next(
            (
                bomb
                for bomb in self.bombs
                if bomb.ttl > 0
                and bomb.blast_ttl <= 0
                and party_distance(client.x, client.y, bomb.x, bomb.y) < 46
            ),
            None,
        )
        if not target:
            return
        current_speed = math.hypot(target.vx, target.vy)
        same_direction = (
            (kick_x == 0 or math.copysign(1.0, target.vx or kick_x) == kick_x)
            and (kick_y == 0 or math.copysign(1.0, target.vy or kick_y) == kick_y)
        )
        if (
            current_speed > 24
            and same_direction
        ):
            return
        if self.bomb_blocked(target, target.x + kick_x * 20, target.y + kick_y * 20):
            return
        target.vx = kick_x * 380
        target.vy = kick_y * 380
        self.add_effect(target.x, target.y, "kick", client.color, 0.5, "KICK")

    def bomb_blocked(self, bomb: PartyBomb, x: float, y: float) -> bool:
        if x < 34 or x > PARTY_WIDTH - 34 or y < 34 or y > PARTY_HEIGHT - 34:
            return True
        if any(
            abs(x - block.x) < block.size / 2 + 22 and abs(y - block.y) < block.size / 2 + 22
            for block in self.blocks
        ):
            return True
        return any(
            other.id != bomb.id
            and other.ttl > 0
            and other.blast_ttl <= 0
            and party_distance(x, y, other.x, other.y) < 34
            for other in self.bombs
        )

    def update_bombs(self, dt: float, now: float) -> None:
        alive: list[PartyBomb] = []
        for bomb in self.bombs:
            if bomb.blast_ttl > 0:
                bomb.blast_ttl -= dt
                if bomb.blast_ttl > 0:
                    alive.append(bomb)
                continue
            self.update_moving_bomb(bomb, dt)
            bomb.ttl -= dt
            if bomb.ttl > 0:
                alive.append(bomb)
                continue
            bomb.blast_ttl = 0.35
            alive.append(bomb)
            self.add_effect(bomb.x, bomb.y, "blast", "#ffba5a", 0.5, "BOOM")
            self.trigger_bomb_chain(bomb)
            self.destroy_bomb_blocks(bomb)
            owner = self.clients.get(bomb.owner_id)
            for client in self.clients.values():
                if not client.alive:
                    continue
                if party_in_bomb_blast(client.x, client.y, bomb.x, bomb.y, bomb.radius):
                    self.knock_out(client, now, "폭발에 맞았습니다.")
                    if owner and owner.id != client.id:
                        owner.score += 5
        self.bombs = alive

    def trigger_bomb_chain(self, bomb: PartyBomb) -> None:
        for other in self.bombs:
            if other.id == bomb.id or other.blast_ttl > 0 or other.ttl <= 0:
                continue
            if not party_in_bomb_blast(other.x, other.y, bomb.x, bomb.y, bomb.radius):
                continue
            other.ttl = 0
            self.add_effect(other.x, other.y, "chain", "#ff5f6d", 0.45, "CHAIN")

    def destroy_bomb_blocks(self, bomb: PartyBomb) -> None:
        remaining: list[PartyBlock] = []
        for block in self.blocks:
            if party_in_bomb_blast(block.x, block.y, bomb.x, bomb.y, bomb.radius):
                self.add_effect(block.x, block.y, "block", "#ffba5a", 0.65, "BREAK")
                if random.random() < 0.36:
                    kind, value = self.random_bomb_pickup()
                    self.pickups.append(
                        PartyPickup(
                            id=self.next_pickup_id,
                            x=block.x,
                            y=block.y,
                            kind=kind,
                            value=value,
                        )
                    )
                    self.next_pickup_id += 1
            else:
                remaining.append(block)
        self.blocks = remaining

    def update_coin_hazards(self, now: float) -> None:
        for hazard in self.hazards(now):
            for client in self.clients.values():
                if client.alive and party_distance(client.x, client.y, hazard["x"], hazard["y"]) < hazard["radius"] + 8:
                    if now < client.shield_until:
                        client.shield_until = 0
                        self.add_effect(client.x, client.y, "shield", "#69dcff", 0.75, "SAFE")
                        continue
                    self.knock_out(client, now, "위험 구역에 닿았습니다.")

    def coin_banks(self, now: float) -> list[dict[str, float | bool | str]]:
        if self.game_type != "coin":
            return []
        phase_time = now - self.started_at
        phase = int(phase_time // 7)
        return [
            {
                "id": "bank-a",
                "kind": "bank",
                "x": PARTY_WIDTH * 0.24 + math.sin(phase_time * 0.28) * 150,
                "y": PARTY_HEIGHT * 0.38 + math.cos(phase_time * 0.33) * 120,
                "radius": 62,
                "active": phase % 3 != 1,
            },
            {
                "id": "bank-b",
                "kind": "bank",
                "x": PARTY_WIDTH * 0.7 + math.cos(phase_time * 0.24) * 170,
                "y": PARTY_HEIGHT * 0.32 + math.sin(phase_time * 0.31) * 125,
                "radius": 58,
                "active": phase % 3 != 2,
            },
            {
                "id": "bank-c",
                "kind": "bank",
                "x": PARTY_WIDTH * 0.52 + math.sin(phase_time * 0.2) * 210,
                "y": PARTY_HEIGHT * 0.73 + math.cos(phase_time * 0.27) * 105,
                "radius": 64,
                "active": phase % 3 != 0,
            },
            {
                "id": "vault",
                "kind": "vault",
                "x": PARTY_WIDTH * 0.5 + math.sin(phase_time * 0.18) * 330,
                "y": PARTY_HEIGHT * 0.48 + math.cos(phase_time * 0.22) * 240,
                "radius": 50,
                "active": phase % 4 == 0,
            },
        ]

    def update_coin_banks(self, now: float) -> None:
        if self.game_type != "coin":
            return
        banks = self.coin_banks(now)
        for client in self.clients.values():
            if not client.alive or now < client.coin_bank_until:
                continue
            bank = next(
                (
                    item
                    for item in banks
                    if item["active"]
                    and party_distance(client.x, client.y, float(item["x"]), float(item["y"])) < float(item["radius"])
                ),
                None,
            )
            if not bank:
                continue
            combo = client.coin_combo if now <= client.coin_combo_until else 0
            is_vault = bank.get("kind") == "vault"
            required_combo = 6 if is_vault else 3
            if combo < required_combo and now >= client.frenzy_until:
                continue
            cash_combo = max(required_combo, combo)
            multiplier = 2 if now < client.frenzy_until else 1
            if is_vault:
                bonus = min(120, 20 + cash_combo * 5) * multiplier
            else:
                bonus = min(70, 8 + cash_combo * 3) * multiplier
            client.score += bonus
            client.coin_combo = 0
            client.coin_combo_until = 0
            client.coin_bank_until = now + (7.5 if is_vault else 5.5)
            self.add_effect(
                float(bank["x"]),
                float(bank["y"]),
                "bank",
                "#d08cff" if is_vault else "#ffd166",
                0.9,
                f"{'금고' if is_vault else 'BANK'} +{bonus}",
            )

    def update_coin_pickups(self, dt: float, now: float) -> None:
        if self.game_type != "coin":
            return
        magnet_players = [
            client
            for client in self.clients.values()
            if client.alive and now < client.magnet_until
        ]
        if not magnet_players:
            return
        for pickup in self.pickups:
            if pickup.kind not in {"coin", "gem"}:
                continue
            target = min(
                magnet_players,
                key=lambda client: party_distance(client.x, client.y, pickup.x, pickup.y),
            )
            gap = party_distance(target.x, target.y, pickup.x, pickup.y)
            if gap <= 1 or gap > 260:
                continue
            pull = min(gap, (310 + max(0, 260 - gap) * 2.4) * dt)
            pickup.x += (target.x - pickup.x) / gap * pull
            pickup.y += (target.y - pickup.y) / gap * pull

    def coin_pickup_score(self, collector: PartyClient, pickup: PartyPickup, now: float) -> int:
        if now <= collector.coin_combo_until:
            collector.coin_combo += 1
        else:
            collector.coin_combo = 1
        collector.coin_combo_until = now + 2.6
        combo_bonus = min(6, collector.coin_combo // 4)
        multiplier = 2 if now < collector.frenzy_until else 1
        return max(1, (pickup.value + combo_bonus) * multiplier)

    def collect_pickups(self, now: float) -> None:
        remaining: list[PartyPickup] = []
        for pickup in self.pickups:
            collector = next(
                (
                    client
                    for client in self.clients.values()
                    if client.alive and party_distance(client.x, client.y, pickup.x, pickup.y) < 28
                ),
                None,
            )
            if not collector:
                remaining.append(pickup)
                continue
            if pickup.kind == "boost":
                collector.boosted_until = max(collector.boosted_until, now + 1.6)
                collector.score += 3
                self.add_effect(pickup.x, pickup.y, "boost", collector.color, 0.65, "BOOST")
            elif pickup.kind == "nitro":
                collector.boosted_until = max(collector.boosted_until, now + 2.6)
                collector.score += 5
                self.add_effect(pickup.x, pickup.y, "nitro", collector.color, 0.8, "NITRO")
            elif pickup.kind == "oil":
                collector.score += 2
                self.drop_kart_oil(collector, now)
            elif pickup.kind == "shield":
                collector.shield_until = max(collector.shield_until, now + 5.0)
                collector.score += 1
                self.add_effect(pickup.x, pickup.y, "shield", "#69dcff", 0.75, "SHIELD")
            elif pickup.kind == "magnet":
                collector.magnet_until = max(collector.magnet_until, now + 6.0)
                collector.score += 2
                self.add_effect(pickup.x, pickup.y, "magnet", "#42d7ff", 0.75, "MAGNET")
            elif pickup.kind == "frenzy":
                collector.frenzy_until = max(collector.frenzy_until, now + 5.0)
                collector.coin_combo = max(collector.coin_combo, 3)
                collector.coin_combo_until = now + 2.6
                collector.score += 3
                self.add_effect(pickup.x, pickup.y, "frenzy", "#ffd166", 0.85, "FEVER")
            elif pickup.kind == "feast":
                collector.score += pickup.value
                collector.boosted_until = max(
                    collector.boosted_until,
                    now + (1.2 if self.game_type == "snake" else 0.9),
                )
                if self.game_type == "snake":
                    collector.frenzy_until = max(collector.frenzy_until, now + 5.5)
                    collector.cooldown_until = now
                    self.add_effect(pickup.x, pickup.y, "feast", "#ffd166", 0.9, "사냥 모드")
                else:
                    self.add_effect(pickup.x, pickup.y, "feast", "#ffd166", 0.9, f"+{pickup.value}")
            elif pickup.kind == "flame":
                collector.bomb_power = min(5, collector.bomb_power + 1)
                collector.score += 2
                self.add_effect(pickup.x, pickup.y, "flame", "#ff5f6d", 0.7, f"화력 {collector.bomb_power + 1}")
            elif pickup.kind == "bombup":
                collector.bomb_limit = min(4, collector.bomb_limit + 1)
                collector.score += 2
                self.add_effect(pickup.x, pickup.y, "bombup", "#f5fbff", 0.7, f"폭탄 {collector.bomb_limit}")
            elif pickup.kind == "speed":
                collector.boosted_until = max(collector.boosted_until, now + 3.2)
                collector.score += 2
                self.add_effect(pickup.x, pickup.y, "speed", "#42d7ff", 0.7, "SPEED")
            elif pickup.kind == "kick":
                collector.bomb_kick_until = max(collector.bomb_kick_until, now + 12.0)
                collector.score += 2
                self.add_effect(pickup.x, pickup.y, "kick", "#8be66f", 0.7, "KICK")
            elif pickup.kind == "remote":
                collector.bomb_remote = min(3, collector.bomb_remote + 1)
                collector.score += 2
                self.add_effect(pickup.x, pickup.y, "remote", "#d08cff", 0.7, f"원격 {collector.bomb_remote}")
            else:
                gained = (
                    self.coin_pickup_score(collector, pickup, now)
                    if self.game_type == "coin"
                    else pickup.value
                )
                if self.game_type == "snake" and now < collector.frenzy_until and pickup.kind in {"coin", "gem"}:
                    gained += 1
                collector.score += gained
                effect_text = f"+{gained}"
                if self.game_type == "coin" and collector.coin_combo >= 4:
                    effect_text = f"{effect_text} x{min(7, collector.coin_combo)}"
                self.add_effect(
                    pickup.x,
                    pickup.y,
                    "gem" if pickup.kind == "gem" else "pickup",
                    collector.color,
                    0.65,
                    effect_text,
                )
        self.pickups = remaining

    def detonate_remote_bomb(self, client: PartyClient) -> bool:
        if client.bomb_remote <= 0:
            return False
        candidates = [
            bomb
            for bomb in self.bombs
            if bomb.owner_id == client.id and bomb.ttl > 0 and bomb.blast_ttl <= 0
        ]
        if not candidates:
            return False
        target = min(candidates, key=lambda bomb: bomb.id)
        target.ttl = 0
        target.vx = 0
        target.vy = 0
        client.bomb_remote = max(0, client.bomb_remote - 1)
        self.add_effect(target.x, target.y, "remote", client.color, 0.55, "REMOTE")
        return True

    def maybe_drop_bomb(self, client: PartyClient, now: float) -> None:
        action = bool(client.input.get("action"))
        if not action:
            client.action_latched = False
            return
        if client.action_latched or now < client.cooldown_until:
            return
        active_bombs = sum(
            1
            for bomb in self.bombs
            if bomb.owner_id == client.id and bomb.ttl > 0 and bomb.blast_ttl <= 0
        )
        if active_bombs >= client.bomb_limit:
            if self.detonate_remote_bomb(client):
                client.cooldown_until = now + 0.18
                client.action_latched = True
                return
            client.action_latched = True
            return
        client.action_latched = True
        client.cooldown_until = now + 1.0
        bomb_x = round(client.x / 40) * 40
        bomb_y = round(client.y / 40) * 40
        radius = 96 + min(5, client.bomb_power) * 24
        self.bombs.append(
            PartyBomb(
                id=self.next_bomb_id,
                owner_id=client.id,
                x=bomb_x,
                y=bomb_y,
                radius=radius,
            )
        )
        self.add_effect(
            bomb_x,
            bomb_y,
            "bomb",
            client.color,
            0.5,
            "BOMB",
        )
        self.next_bomb_id += 1

    def move_client(self, client: PartyClient, dx: float, dy: float, bounce: bool = True) -> None:
        previous_x = client.x
        previous_y = client.y
        client.x += dx
        client.y += dy
        if bounce:
            if client.x < PARTY_PLAYER_RADIUS or client.x > PARTY_WIDTH - PARTY_PLAYER_RADIUS:
                client.vx *= -0.35
            if client.y < PARTY_PLAYER_RADIUS or client.y > PARTY_HEIGHT - PARTY_PLAYER_RADIUS:
                client.vy *= -0.35
        client.x = party_clamp(client.x, PARTY_PLAYER_RADIUS, PARTY_WIDTH - PARTY_PLAYER_RADIUS)
        client.y = party_clamp(client.y, PARTY_PLAYER_RADIUS, PARTY_HEIGHT - PARTY_PLAYER_RADIUS)
        if self.client_hits_block(client.x, client.y):
            client.x = previous_x
            client.y = previous_y
            client.vx *= -0.25
            client.vy *= -0.25

    def knock_out(self, client: PartyClient, now: float, reason: str) -> None:
        client.alive = False
        client.respawn_at = now + 1.7
        client.trail.clear()
        client.score = max(0, client.score - 2)
        self.add_effect(client.x, client.y, "down", client.color, 0.85, "-2")
        self.status = f"{client.name}님이 {reason}"

    def ensure_alive(self, client: PartyClient, now: float) -> bool:
        if client.alive:
            return True
        if now < client.respawn_at:
            return False
        self.place_client(client)
        self.add_effect(client.x, client.y, "respawn", client.color, 0.9, "READY")
        return True

    def finish_round(self, reason: str) -> None:
        leader = self.leader()
        self.finished = True
        self.winner_id = leader.id if leader else ""
        self.winner_name = leader.name if leader else ""
        if leader:
            self.status = f"{reason}. {leader.name}님 승리. 방장이 라운드를 다시 시작할 수 있습니다."
        else:
            self.status = f"{reason}. 라운드를 다시 시작하세요."

    def leader(self) -> PartyClient | None:
        if not self.clients:
            return None
        if self.game_type == "kart":
            return max(
                self.clients.values(),
                key=lambda client: (client.lap, client.checkpoint, client.score),
            )
        return max(self.clients.values(), key=lambda client: client.score)

    def hazards(self, now: float) -> list[dict[str, float]]:
        if self.game_type == "kart":
            self.update_kart_oils(now)
            return [
                {
                    "id": str(oil.get("id", "")),
                    "kind": "oil",
                    "ownerId": str(oil.get("ownerId", "")),
                    "x": round(float(oil["x"]), 1),
                    "y": round(float(oil["y"]), 1),
                    "radius": round(float(oil.get("radius", 38.0)), 1),
                    "ttl": round(max(0.0, float(oil.get("ttl", 0)) - now), 2),
                }
                for oil in self.kart_oils
            ]
        if self.game_type != "coin":
            return []
        phase = now - self.started_at
        return [
            {
                "x": PARTY_WIDTH * 0.28 + math.sin(phase * 0.72) * 320,
                "y": PARTY_HEIGHT * 0.28 + math.cos(phase * 0.5) * 210,
                "radius": 64,
            },
            {
                "x": PARTY_WIDTH * 0.72 + math.cos(phase * 0.55) * 360,
                "y": PARTY_HEIGHT * 0.68 + math.sin(phase * 0.68) * 260,
                "radius": 76,
            },
            {
                "x": PARTY_WIDTH * 0.5 + math.sin(phase * 0.42) * 430,
                "y": PARTY_HEIGHT * 0.52 + math.cos(phase * 0.61) * 300,
                "radius": 58,
            },
        ]

    def state(self) -> dict[str, Any]:
        now = time.time()
        return {
            "type": "party_state",
            "roomId": self.room_id,
            "game": self.game_type,
            "config": self.config,
            "width": PARTY_WIDTH,
            "height": PARTY_HEIGHT,
            "hostId": self.host_id,
            "status": self.status,
            "startedAt": round(self.started_at, 3),
            "finished": self.finished,
            "winnerId": self.winner_id,
            "winnerName": self.winner_name,
            "remaining": 0 if self.finished else max(0, math.ceil(self.ends_at - now)),
            "scores": [
                {
                    "id": client.id,
                    "name": client.name,
                    "score": client.score,
                    "lap": client.lap,
                    "checkpoint": client.checkpoint,
                }
                for client in sorted(
                    self.clients.values(),
                    key=lambda item: (item.lap, item.checkpoint, item.score)
                    if self.game_type == "kart"
                    else (item.score, 0, 0),
                    reverse=True,
                )
            ],
            "boostPads": self.kart_boost_pads() if self.game_type == "kart" else [],
            "players": [
                {
                    "id": client.id,
                    "name": client.name,
                    "color": client.color,
                    "x": round(client.x, 2),
                    "y": round(client.y, 2),
                    "vx": round(client.vx, 2),
                    "vy": round(client.vy, 2),
                    "angle": round(client.angle, 4),
                    "score": client.score,
                    "lap": client.lap,
                    "checkpoint": client.checkpoint,
                    "alive": client.alive,
                    "isHost": client.id == self.host_id,
                    "boosted": now < client.boosted_until,
                    "biting": now < client.snake_bite_until,
                    "drifting": client.drifting,
                    "driftCharge": round(client.drift_charge, 2),
                    "drafting": client.drafting,
                    "draftCharge": round(client.draft_charge, 2),
                    "oilSpin": max(0, round(client.oil_spin_until - now, 1)),
                    "shielded": now < client.shield_until,
                    "shield": max(0, round(client.shield_until - now, 1)),
                    "bombPower": client.bomb_power,
                    "bombLimit": client.bomb_limit,
                    "bombKick": max(0, round(client.bomb_kick_until - now, 1)),
                    "bombRemote": client.bomb_remote,
                    "combo": client.coin_combo if now <= client.coin_combo_until else 0,
                    "comboTime": max(0, round(client.coin_combo_until - now, 1)),
                    "magnet": max(0, round(client.magnet_until - now, 1)),
                    "frenzy": max(0, round(client.frenzy_until - now, 1)),
                    "bankCooldown": max(0, round(client.coin_bank_until - now, 1)),
                    "cooldown": max(0, round(client.cooldown_until - now, 1)),
                    "trail": [[round(x, 1), round(y, 1)] for x, y in client.trail[-120:]],
                }
                for client in self.clients.values()
            ],
            "pickups": [
                {
                    "id": pickup.id,
                    "x": round(pickup.x, 1),
                    "y": round(pickup.y, 1),
                    "kind": pickup.kind,
                    "value": pickup.value,
                }
                for pickup in self.pickups
            ],
            "bombs": [
                {
                    "id": bomb.id,
                    "ownerId": bomb.owner_id,
                    "x": round(bomb.x, 1),
                    "y": round(bomb.y, 1),
                    "vx": round(bomb.vx, 1),
                    "vy": round(bomb.vy, 1),
                    "ttl": round(max(0, bomb.ttl), 2),
                    "blastTtl": round(max(0, bomb.blast_ttl), 2),
                    "radius": bomb.radius,
                }
                for bomb in self.bombs
            ],
            "blocks": [
                {
                    "id": block.id,
                    "x": round(block.x, 1),
                    "y": round(block.y, 1),
                    "size": round(block.size, 1),
                }
                for block in self.blocks
            ],
            "hazards": self.hazards(now),
            "banks": [
                {
                    "id": bank["id"],
                    "kind": str(bank.get("kind", "bank")),
                    "x": round(float(bank["x"]), 1),
                    "y": round(float(bank["y"]), 1),
                    "radius": float(bank["radius"]),
                    "active": bool(bank["active"]),
                }
                for bank in self.coin_banks(now)
            ],
            "effects": [
                {
                    "x": round(effect.x, 1),
                    "y": round(effect.y, 1),
                    "kind": effect.kind,
                    "color": effect.color,
                    "ttl": round(max(0, effect.ttl), 3),
                    "text": effect.text,
                }
                for effect in self.effects
            ],
            "serverTime": round(now, 3),
        }



class PartyServerMixin:
    async def handle_party_websocket(
        self,
        reader: asyncio.StreamReader,
        writer: asyncio.StreamWriter,
        headers: dict[str, str],
        query: str,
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

        values = parse_qs(query)
        room_id = self.clean_room_id(values.get("room", ["MAIN"])[0])
        game_type = str(values.get("game", ["kart"])[0]).strip().lower()
        room = self.ensure_party_room(room_id, game_type)
        client = room.create_client(writer)
        room.add_client(client)
        await self.send_json(
            writer,
            {
                "type": "party_welcome",
                "id": client.id,
                "roomId": room_id,
                "game": room.game_type,
                "isHost": client.id == room.host_id,
            },
            client.write_lock,
        )
        await self.broadcast_hub_room_list()

        try:
            while self.running:
                message = await self.read_ws_message(reader)
                if message is None:
                    break
                error = room.handle_message(client, message)
                if error:
                    await self.send_json(
                        client.writer,
                        {"type": "party_error", "message": error},
                        client.write_lock,
                    )
        except (asyncio.IncompleteReadError, ConnectionError, OSError, UnicodeDecodeError):
            pass
        finally:
            room.remove_client(client)
            if not room.clients:
                self.party_rooms.pop(room_id, None)
            await self.cleanup_hub_room_if_empty(room_id)
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass


    async def broadcast_party_state(self) -> None:
        for room_id, room in list(self.party_rooms.items()):
            if not room.clients:
                continue
            state = room.state()
            stale: list[str] = []
            for client in list(room.clients.values()):
                try:
                    await self.send_json(
                        client.writer,
                        {**state, "clientId": client.id, "isHost": client.id == room.host_id},
                        client.write_lock,
                    )
                except (ConnectionError, OSError):
                    stale.append(client.id)
            for client_id in stale:
                client = room.clients.get(client_id)
                if client:
                    room.remove_client(client)
            if not room.clients:
                self.party_rooms.pop(room_id, None)
                await self.cleanup_hub_room_if_empty(room_id)
