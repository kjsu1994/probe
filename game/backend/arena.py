"""LAN Arena (/ws) multiplayer battle room simulation and WebSocket handler."""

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
        ARENA_HEIGHT,
        ARENA_OBSTACLES,
        ARENA_PICKUP_TARGET,
        ARENA_SPEED_LANES,
        ARENA_WEAPONS,
        ARENA_WIDTH,
        COLORS,
        GUID,
        PLAYER_RADIUS,
        PLAYER_SPEED,
        RESPAWN_DELAY,
    )
except ImportError:
    from backend.constants import (  # type: ignore
        ARENA_HEIGHT,
        ARENA_OBSTACLES,
        ARENA_PICKUP_TARGET,
        ARENA_SPEED_LANES,
        ARENA_WEAPONS,
        ARENA_WIDTH,
        COLORS,
        GUID,
        PLAYER_RADIUS,
        PLAYER_SPEED,
        RESPAWN_DELAY,
    )

try:
    from game.backend.models import (
        ArenaEffect,
        ArenaPickup,
        ArenaRoom,
        Bullet,
        Client,
    )
except ImportError:
    from backend.models import (  # type: ignore
        ArenaEffect,
        ArenaPickup,
        ArenaRoom,
        Bullet,
        Client,
    )


class ArenaModeMixin:
    async def handle_websocket(
        self,
        reader: asyncio.StreamReader,
        writer: asyncio.StreamWriter,
        headers: dict[str, str],
        query: str = "",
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
        room = self.ensure_arena_room(room_id)
        client = self.create_client(room, writer)
        room.clients[client.id] = client
        await self.send_json(
            writer,
            {"type": "welcome", "id": client.id, "roomId": room_id},
            client.write_lock,
        )
        await self.broadcast_hub_room_list()

        try:
            while self.running:
                message = await self.read_ws_message(reader)
                if message is None:
                    break
                self.handle_client_message(client, message)
        except (asyncio.IncompleteReadError, ConnectionError, OSError, UnicodeDecodeError):
            pass
        finally:
            room.clients.pop(client.id, None)
            if not room.clients:
                self.arena_rooms.pop(room_id, None)
            await self.cleanup_hub_room_if_empty(room_id)
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass


    def create_client(self, room: ArenaRoom, writer: asyncio.StreamWriter) -> Client:
        client_id = f"p{room.next_client_id}"
        room.next_client_id += 1
        x, y = self.random_spawn()
        return Client(
            id=client_id,
            writer=writer,
            room_id=room.id,
            color=COLORS[(room.next_client_id - 2) % len(COLORS)],
            x=x,
            y=y,
        )

    def random_spawn(self) -> tuple[float, float]:
        for _ in range(80):
            x = random.uniform(PLAYER_RADIUS + 80, ARENA_WIDTH - PLAYER_RADIUS - 80)
            y = random.uniform(PLAYER_RADIUS + 80, ARENA_HEIGHT - PLAYER_RADIUS - 80)
            if not self.arena_circle_hits_obstacle(x, y, PLAYER_RADIUS + 12):
                return (x, y)
        return (ARENA_WIDTH / 2, ARENA_HEIGHT / 2)

    def arena_circle_hits_obstacle(self, x: float, y: float, radius: float) -> bool:
        return any(self.circle_rect_intersects(x, y, radius, obstacle) for obstacle in ARENA_OBSTACLES)

    def circle_rect_intersects(self, x: float, y: float, radius: float, rect: dict[str, int]) -> bool:
        closest_x = max(float(rect["x"]), min(x, float(rect["x"] + rect["w"])))
        closest_y = max(float(rect["y"]), min(y, float(rect["y"] + rect["h"])))
        return math.hypot(x - closest_x, y - closest_y) <= radius

    def handle_client_message(self, client: Client, raw: str) -> None:
        try:
            message = json.loads(raw)
        except json.JSONDecodeError:
            return

        if message.get("type") == "join":
            name = str(message.get("name") or "Player").strip()[:18]
            client.name = name or "Player"
            return

        if message.get("type") == "input":
            client.input = {
                "up": bool(message.get("up")),
                "down": bool(message.get("down")),
                "left": bool(message.get("left")),
                "right": bool(message.get("right")),
                "fire": bool(message.get("fire")),
                "dash": bool(message.get("dash")),
                "aimX": self.safe_float(message.get("aimX"), client.x),
                "aimY": self.safe_float(message.get("aimY"), client.y),
            }


    def update_players(self, dt: float, now: float) -> None:
        for room in list(self.arena_rooms.values()):
            room.effects = [
                effect for effect in room.effects if self.tick_arena_effect(effect, dt)
            ]
            self.ensure_arena_pickups(room)
            for client in list(room.clients.values()):
                if not client.alive:
                    client.lane_boosted = False
                    if now >= client.respawn_at:
                        client.x, client.y = self.random_spawn()
                        client.health = 100
                        client.alive = True
                        client.respawn_invulnerable_until = now + 0.5
                        client.shield_until = 0
                        client.haste_until = 0
                        client.rapid_until = 0
                        client.weapon = "blaster"
                        client.weapon_until = 0
                        client.weapon_ammo = 0
                        client.stamina = 100.0
                        client.dash_until = 0
                        client.dash_cooldown_until = 0
                        client.dash_angle = 0
                        client.dash_latched = False
                        client.lane_boosted = False
                        self.add_arena_effect(
                            room,
                            client.x,
                            client.y,
                            "respawn",
                            client.color,
                            0.9,
                            "READY",
                        )
                    continue

                controls = client.input
                dx = float(controls.get("right", False)) - float(controls.get("left", False))
                dy = float(controls.get("down", False)) - float(controls.get("up", False))
                length = math.hypot(dx, dy)
                if length:
                    dx /= length
                    dy /= length
                speed_lane = self.arena_speed_lane_for(client.x, client.y)
                client.lane_boosted = bool(speed_lane)
                client.stamina = min(
                    100.0,
                    client.stamina + dt * (38.0 if speed_lane else 24.0),
                )
                if not controls.get("dash"):
                    client.dash_latched = False
                if (
                    controls.get("dash")
                    and not client.dash_latched
                    and now >= client.dash_cooldown_until
                    and client.stamina >= 36.0
                ):
                    client.dash_latched = True
                    client.stamina = max(0.0, client.stamina - 36.0)
                    client.dash_until = now + 0.18
                    client.dash_cooldown_until = now + 0.65
                    aim_x = float(controls.get("aimX", client.x + 1))
                    aim_y = float(controls.get("aimY", client.y))
                    client.dash_angle = math.atan2(dy, dx) if length else math.atan2(aim_y - client.y, aim_x - client.x)
                    self.add_arena_effect(room, client.x, client.y, "dash", client.color, 0.42, "DASH")
                dashing = now < client.dash_until
                move_x = math.cos(client.dash_angle) if dashing else dx
                move_y = math.sin(client.dash_angle) if dashing else dy
                lane_boost = float(speed_lane.get("boost", 1.18)) if speed_lane else 1.0
                speed = (
                    PLAYER_SPEED
                    * (1.32 if now < client.haste_until else 1.0)
                    * (2.65 if dashing else 1.0)
                    * lane_boost
                )
                self.move_arena_client(client, move_x * speed * dt, move_y * speed * dt)
                self.collect_arena_pickups(room, client, now)
                self.expire_arena_weapon(client, now)

                aim_x = float(controls.get("aimX", client.x + 1))
                aim_y = float(controls.get("aimY", client.y))
                client.angle = math.atan2(aim_y - client.y, aim_x - client.x)

                weapon_config = ARENA_WEAPONS.get(client.weapon, ARENA_WEAPONS["blaster"])
                cooldown = float(weapon_config["cooldown"]) * (0.55 if now < client.rapid_until else 1.0)
                if controls.get("fire") and now - client.last_fire >= cooldown:
                    self.spawn_bullet(room, client)
                    client.last_fire = now
            self.update_arena_control_points(room, dt, now)
            self.update_bullets(room, dt)

    def tick_arena_effect(self, effect: ArenaEffect, dt: float) -> bool:
        effect.ttl -= dt
        return effect.ttl > 0

    def add_arena_effect(
        self,
        room: ArenaRoom,
        x: float,
        y: float,
        kind: str,
        color: str,
        ttl: float = 0.7,
        text: str = "",
    ) -> None:
        room.effects.append(ArenaEffect(x=x, y=y, kind=kind, color=color, ttl=ttl, text=text))
        room.effects = room.effects[-36:]

    def expire_arena_weapon(self, client: Client, now: float) -> None:
        if client.weapon == "blaster":
            return
        if client.weapon_ammo > 0 and now < client.weapon_until:
            return
        client.weapon = "blaster"
        client.weapon_until = 0
        client.weapon_ammo = 0

    def update_arena_control_points(self, room: ArenaRoom, dt: float, now: float) -> None:
        for point in room.control_points:
            occupants = [
                client
                for client in room.clients.values()
                if client.alive
                and math.hypot(client.x - float(point["x"]), client.y - float(point["y"]))
                <= float(point["radius"])
            ]
            if len(occupants) != 1:
                if not point.get("ownerId"):
                    point["capture"] = max(0.0, float(point.get("capture", 0.0)) - dt * 0.32)
                continue

            client = occupants[0]
            if point.get("ownerId") == client.id:
                point["capture"] = 1.0
                if now >= float(point.get("nextScoreAt", 0.0)):
                    client.score += 1
                    client.health = min(100, client.health + 4)
                    point["nextScoreAt"] = now + 2.6
                    self.add_arena_effect(
                        room,
                        float(point["x"]),
                        float(point["y"]),
                        "control",
                        client.color,
                        0.55,
                        "+1",
                    )
                continue

            if point.get("ownerId") and float(point.get("capture", 0.0)) > 0:
                point["capture"] = max(0.0, float(point.get("capture", 0.0)) - dt * 0.78)
                if point["capture"] > 0:
                    continue
                point["ownerId"] = ""
                point["ownerName"] = ""
                point["ownerColor"] = ""

            point["capture"] = min(1.0, float(point.get("capture", 0.0)) + dt * 0.52)
            if point["capture"] >= 1.0:
                point["ownerId"] = client.id
                point["ownerName"] = client.name
                point["ownerColor"] = client.color
                point["nextScoreAt"] = now + 1.0
                client.score += 2
                self.add_arena_effect(
                    room,
                    float(point["x"]),
                    float(point["y"]),
                    "control",
                    client.color,
                    0.9,
                    f"{point['label']} 점령",
                )

    def arena_speed_lane_for(self, x: float, y: float) -> dict[str, Any] | None:
        return next(
            (
                lane
                for lane in ARENA_SPEED_LANES
                if x >= float(lane["x"])
                and x <= float(lane["x"]) + float(lane["w"])
                and y >= float(lane["y"])
                and y <= float(lane["y"]) + float(lane["h"])
            ),
            None,
        )

    def move_arena_client(self, client: Client, dx: float, dy: float) -> None:
        next_x = max(PLAYER_RADIUS, min(ARENA_WIDTH - PLAYER_RADIUS, client.x + dx))
        if not self.arena_circle_hits_obstacle(next_x, client.y, PLAYER_RADIUS):
            client.x = next_x
        next_y = max(PLAYER_RADIUS, min(ARENA_HEIGHT - PLAYER_RADIUS, client.y + dy))
        if not self.arena_circle_hits_obstacle(client.x, next_y, PLAYER_RADIUS):
            client.y = next_y

    def ensure_arena_pickups(self, room: ArenaRoom) -> None:
        kinds = [
            "heal",
            "shield",
            "haste",
            "rapid",
            "spread",
            "rail",
            "rocket",
        ]
        while len(room.pickups) < ARENA_PICKUP_TARGET:
            x, y = self.random_spawn()
            room.pickups.append(
                ArenaPickup(
                    id=room.next_pickup_id,
                    x=x,
                    y=y,
                    kind=random.choice(kinds),
                )
            )
            room.next_pickup_id += 1

    def collect_arena_pickups(self, room: ArenaRoom, client: Client, now: float) -> None:
        remaining: list[ArenaPickup] = []
        for pickup in room.pickups:
            if math.hypot(client.x - pickup.x, client.y - pickup.y) > PLAYER_RADIUS + 16:
                remaining.append(pickup)
                continue
            if pickup.kind == "heal":
                client.health = min(100, client.health + 34)
            elif pickup.kind == "shield":
                client.shield_until = now + 5.0
            elif pickup.kind == "haste":
                client.haste_until = now + 5.0
            elif pickup.kind == "rapid":
                client.rapid_until = now + 5.0
            elif pickup.kind in ARENA_WEAPONS and pickup.kind != "blaster":
                weapon_config = ARENA_WEAPONS[pickup.kind]
                client.weapon = pickup.kind
                client.weapon_until = now + float(weapon_config.get("duration", 10.0))
                client.weapon_ammo = int(weapon_config.get("ammo", 6))
            self.add_arena_effect(
                room,
                pickup.x,
                pickup.y,
                "pickup",
                client.color,
                0.65,
                pickup.kind.upper(),
            )
        room.pickups = remaining

    def spawn_bullet(self, room: ArenaRoom, client: Client) -> None:
        weapon_key = client.weapon if client.weapon in ARENA_WEAPONS else "blaster"
        weapon = ARENA_WEAPONS[weapon_key]
        count = int(weapon.get("count", 1))
        spread = float(weapon.get("spread", 0.0))
        start = -spread / 2 if count > 1 else 0.0
        step = spread / max(1, count - 1)
        for index in range(count):
            angle = client.angle + start + step * index
            speed = float(weapon["speed"])
            vx = math.cos(angle) * speed
            vy = math.sin(angle) * speed
            room.bullets.append(
                Bullet(
                    id=room.next_bullet_id,
                    owner_id=client.id,
                    x=client.x + math.cos(angle) * (PLAYER_RADIUS + 10),
                    y=client.y + math.sin(angle) * (PLAYER_RADIUS + 10),
                    vx=vx,
                    vy=vy,
                    color=client.color,
                    ttl=float(weapon["ttl"]),
                    kind=weapon_key,
                    damage=int(weapon["damage"]),
                    radius=float(weapon["radius"]),
                    splash=float(weapon.get("splash", 0.0)),
                )
            )
            room.next_bullet_id += 1
        self.add_arena_effect(
            room,
            client.x + math.cos(client.angle) * (PLAYER_RADIUS + 18),
            client.y + math.sin(client.angle) * (PLAYER_RADIUS + 18),
            "muzzle",
            client.color,
            0.16,
        )
        if weapon_key != "blaster":
            client.weapon_ammo = max(0, client.weapon_ammo - 1)
            if client.weapon_ammo <= 0:
                client.weapon = "blaster"
                client.weapon_until = 0

    def update_bullets(self, room: ArenaRoom, dt: float) -> None:
        alive_bullets: list[Bullet] = []
        players = list(room.clients.values())
        for bullet in room.bullets:
            bullet.x += bullet.vx * dt
            bullet.y += bullet.vy * dt
            bullet.ttl -= dt
            if (
                bullet.ttl <= 0
                or bullet.x < 0
                or bullet.x > ARENA_WIDTH
                or bullet.y < 0
                or bullet.y > ARENA_HEIGHT
            ):
                self.resolve_arena_bullet_impact(room, bullet)
                continue
            if self.arena_circle_hits_obstacle(bullet.x, bullet.y, bullet.radius):
                self.resolve_arena_bullet_impact(room, bullet)
                continue
            hit = self.find_bullet_hit(bullet, players)
            if hit:
                if bullet.splash > 0:
                    self.resolve_arena_bullet_impact(room, bullet)
                else:
                    self.damage_player(room, hit, bullet.owner_id, bullet.color, bullet.damage)
                continue
            alive_bullets.append(bullet)
        room.bullets = alive_bullets

    def find_bullet_hit(self, bullet: Bullet, players: list[Client]) -> Client | None:
        now = time.monotonic()
        for player in players:
            if not player.alive or player.id == bullet.owner_id:
                continue
            if now < player.respawn_invulnerable_until:
                continue
            if math.hypot(player.x - bullet.x, player.y - bullet.y) <= PLAYER_RADIUS + bullet.radius:
                return player
        return None

    def resolve_arena_bullet_impact(self, room: ArenaRoom, bullet: Bullet) -> None:
        if bullet.splash <= 0:
            self.add_arena_effect(room, bullet.x, bullet.y, "impact", bullet.color, 0.45)
            return
        self.add_arena_effect(room, bullet.x, bullet.y, "rocket", bullet.color, 0.72, "BOOM")
        for player in list(room.clients.values()):
            if not player.alive or player.id == bullet.owner_id:
                continue
            if time.monotonic() < player.respawn_invulnerable_until:
                continue
            gap = math.hypot(player.x - bullet.x, player.y - bullet.y)
            if gap > bullet.splash + PLAYER_RADIUS:
                continue
            ratio = max(0.25, 1.0 - gap / max(1.0, bullet.splash))
            damage = max(10, round(bullet.damage * ratio))
            self.damage_player(room, player, bullet.owner_id, bullet.color, damage)

    def damage_player(
        self, room: ArenaRoom, victim: Client, attacker_id: str, color: str, amount: int = 25
    ) -> None:
        now = time.monotonic()
        if now < victim.respawn_invulnerable_until:
            return
        damage = max(6, round(amount * 0.4)) if now < victim.shield_until else amount
        victim.health = max(0, victim.health - damage)
        self.add_arena_effect(
            room,
            victim.x,
            victim.y,
            "hit" if victim.health > 0 else "down",
            color,
            0.75,
            f"-{damage}",
        )
        if victim.health > 0:
            return
        victim.alive = False
        victim.respawn_at = time.monotonic() + RESPAWN_DELAY
        attacker = room.clients.get(attacker_id)
        if attacker and attacker.id != victim.id:
            attacker.score += 1

    async def broadcast_state(self) -> None:
        for room_id, room in list(self.arena_rooms.items()):
            if not room.clients:
                continue
            now = time.monotonic()
            for client in room.clients.values():
                self.expire_arena_weapon(client, now)
            state = {
                "type": "state",
                "roomId": room_id,
                "arena": {
                    "width": ARENA_WIDTH,
                    "height": ARENA_HEIGHT,
                    "obstacles": ARENA_OBSTACLES,
                    "speedLanes": ARENA_SPEED_LANES,
                },
                "players": [
                    {
                        "id": client.id,
                        "name": client.name,
                        "x": round(client.x, 2),
                        "y": round(client.y, 2),
                        "angle": round(client.angle, 4),
                        "radius": PLAYER_RADIUS,
                        "health": client.health,
                        "score": client.score,
                        "color": client.color,
                        "alive": client.alive,
                        "respawnIn": max(0, round(client.respawn_at - now, 2)),
                        "invulnerable": client.alive
                        and now < client.respawn_invulnerable_until,
                        "shielded": now < client.shield_until,
                        "hasted": now < client.haste_until,
                        "rapid": now < client.rapid_until,
                        "dashing": now < client.dash_until,
                        "laneBoosted": client.lane_boosted,
                        "stamina": round(client.stamina, 1),
                        "weapon": client.weapon,
                        "weaponAmmo": client.weapon_ammo,
                        "weaponTtl": max(0, round(client.weapon_until - now, 2)),
                    }
                    for client in room.clients.values()
                ],
                "pickups": [
                    {
                        "id": pickup.id,
                        "x": round(pickup.x, 2),
                        "y": round(pickup.y, 2),
                        "kind": pickup.kind,
                    }
                    for pickup in room.pickups
                ],
                "controlPoints": [
                    {
                        "id": point["id"],
                        "label": point["label"],
                        "x": round(float(point["x"]), 2),
                        "y": round(float(point["y"]), 2),
                        "radius": round(float(point["radius"]), 2),
                        "ownerId": point.get("ownerId", ""),
                        "ownerName": point.get("ownerName", ""),
                        "ownerColor": point.get("ownerColor", ""),
                        "capture": round(float(point.get("capture", 0.0)), 3),
                    }
                    for point in room.control_points
                ],
                "bullets": [
                    {
                        "id": bullet.id,
                        "x": round(bullet.x, 2),
                        "y": round(bullet.y, 2),
                        "vx": round(bullet.vx, 2),
                        "vy": round(bullet.vy, 2),
                        "radius": round(bullet.radius, 2),
                        "color": bullet.color,
                        "kind": bullet.kind,
                    }
                    for bullet in room.bullets
                ],
                "effects": [
                    {
                        "x": round(effect.x, 2),
                        "y": round(effect.y, 2),
                        "kind": effect.kind,
                        "color": effect.color,
                        "ttl": round(max(0, effect.ttl), 3),
                        "text": effect.text,
                    }
                    for effect in room.effects
                ],
                "serverTime": round(time.time(), 3),
            }
            stale: list[str] = []
            for client in list(room.clients.values()):
                try:
                    await self.send_json(client.writer, state, client.write_lock)
                except (ConnectionError, OSError):
                    stale.append(client.id)
            for client_id in stale:
                room.clients.pop(client_id, None)
            if not room.clients:
                self.arena_rooms.pop(room_id, None)
                await self.cleanup_hub_room_if_empty(room_id)
