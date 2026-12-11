"""Fortress (/fortress) turn-based artillery match engine and WebSocket mixin."""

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
        FORTRESS_DEFAULT_POWER,
        FORTRESS_DEFAULT_WEAPON,
        FORTRESS_GRAVITY,
        FORTRESS_HEIGHT,
        FORTRESS_MOVE_BUDGET_MAX,
        FORTRESS_MOVE_COST,
        FORTRESS_POWER_MAX,
        FORTRESS_POWER_MIN,
        FORTRESS_PROJECTILE_BASE_SPEED,
        FORTRESS_PROJECTILE_POWER_SCALE,
        FORTRESS_WEAPONS,
        FORTRESS_WIDTH,
        GUID,
    )
except ImportError:
    from backend.constants import (  # type: ignore
        FORTRESS_DEFAULT_POWER,
        FORTRESS_DEFAULT_WEAPON,
        FORTRESS_GRAVITY,
        FORTRESS_HEIGHT,
        FORTRESS_MOVE_BUDGET_MAX,
        FORTRESS_MOVE_COST,
        FORTRESS_POWER_MAX,
        FORTRESS_POWER_MIN,
        FORTRESS_PROJECTILE_BASE_SPEED,
        FORTRESS_PROJECTILE_POWER_SCALE,
        FORTRESS_WEAPONS,
        FORTRESS_WIDTH,
        GUID,
    )

try:
    from game.backend.models import FortressClient
except ImportError:
    from backend.models import FortressClient  # type: ignore


class FortressMatch:
    def __init__(self, room_id: str = "MAIN") -> None:
        self.room_id = room_id
        self.clients: dict[str, FortressClient] = {}
        self.slots: list[str | None] = [None, None]
        self.next_client_id = 1
        self.terrain: list[int] = []
        self.players: list[dict[str, Any]] = []
        self.turn = 0
        self.wind = 0
        self.projectiles: list[dict[str, Any]] = []
        self.projectile: dict[str, Any] | None = None
        self.explosion: dict[str, Any] | None = None
        self.impact_marks: list[dict[str, Any]] = []
        self.supply_crates: list[dict[str, Any]] = []
        self.next_supply_id = 1
        self.turn_count = 1
        self.game_over = False
        self.status = ""
        self.turn_delay_at = 0.0
        self.reset()

    def create_client(self, writer: asyncio.StreamWriter) -> FortressClient:
        client = FortressClient(
            id=f"f{self.next_client_id}",
            writer=writer,
            room_id=self.room_id,
        )
        self.next_client_id += 1
        return client

    def add_client(self, client: FortressClient, role: str) -> None:
        self.clients[client.id] = client
        if role == "spectator":
            client.slot = -1
            return
        if role == "host" and self.slots[0] is None:
            self.reset()
            self.assign_slot(client, 0)
            return
        if self.slots[1] is None:
            self.assign_slot(client, 1)
            return
        if self.slots[0] is None:
            self.assign_slot(client, 0)

    def assign_slot(self, client: FortressClient, slot: int) -> None:
        previous = self.slots[slot]
        if previous and previous in self.clients:
            self.clients[previous].slot = -1
        self.slots[slot] = client.id
        client.slot = slot

    def remove_client(self, client: FortressClient) -> None:
        vacated_slot: int | None = None
        for index, client_id in enumerate(self.slots):
            if client_id == client.id:
                self.slots[index] = None
                vacated_slot = index
        self.clients.pop(client.id, None)
        if vacated_slot is not None:
            self.promote_spectator(vacated_slot)
        if not self.ready():
            self.set_projectiles([])
            self.turn_delay_at = 0.0

    def promote_spectator(self, slot: int) -> None:
        spectator = min(
            (client for client in self.clients.values() if client.slot < 0),
            key=lambda client: client.connected_at,
            default=None,
        )
        if not spectator:
            return
        self.assign_slot(spectator, slot)
        self.status = f"관전자가 P{slot + 1}로 참여했습니다."

    def ready(self) -> bool:
        return all(self.slots)

    def summary(self) -> dict[str, Any]:
        player_count = sum(1 for slot in self.slots if slot)
        spectator_count = sum(1 for client in self.clients.values() if client.slot < 0)
        return {
            "gameCount": len(self.clients),
            "playerCount": player_count,
            "spectatorCount": spectator_count,
            "ready": self.ready(),
        }

    def reset(self) -> None:
        self.players = [
            self.create_player("P1", "#53e2a8", 420, 45, 8, 82),
            self.create_player("P2", "#ffbc54", 4780, 135, 98, 172),
        ]
        self.build_terrain()
        self.place_players()
        self.turn = 0
        self.wind = self.random_wind()
        self.set_projectiles([])
        self.explosion = None
        self.impact_marks = []
        self.supply_crates = []
        self.next_supply_id = 1
        self.turn_count = 1
        self.spawn_supply_crate(force=True)
        self.game_over = False
        self.turn_delay_at = 0.0
        self.status = "P1 턴. 이동, 포각, 파워를 조절하세요."

    def create_player(
        self,
        name: str,
        color: str,
        x: int,
        angle: int,
        min_angle: int,
        max_angle: int,
    ) -> dict[str, Any]:
        return {
            "name": name,
            "color": color,
            "x": x,
            "y": 0,
            "angle": angle,
            "minAngle": min_angle,
            "maxAngle": max_angle,
            "power": FORTRESS_DEFAULT_POWER,
            "moveLeft": FORTRESS_MOVE_BUDGET_MAX,
            "weapon": FORTRESS_DEFAULT_WEAPON,
            "health": 100,
            "shield": False,
            "fallDamage": 0,
            "fallFlash": 0.0,
            "activeItem": "",
            "items": {"repair": 1, "shield": 1, "power": 1},
        }

    def random_wind(self) -> int:
        return round((random.random() * 2 - 1) * 70)

    def build_terrain(self) -> None:
        self.terrain = []
        for x in range(FORTRESS_WIDTH + 1):
            y = (
                770
                + math.sin(x / 135) * 62
                + math.sin(x / 57) * 28
                + math.sin(x / 310) * 48
                + math.sin(x / 730) * 76
            )
            self.terrain.append(self.clamp(round(y), 560, FORTRESS_HEIGHT - 85))
        for _ in range(4):
            for x in range(1, len(self.terrain) - 1):
                self.terrain[x] = round(
                    (self.terrain[x - 1] + self.terrain[x] * 2 + self.terrain[x + 1])
                    / 4
                )

    def terrain_at(self, x: float) -> int:
        return self.terrain[self.clamp(round(x), 0, FORTRESS_WIDTH)]

    def place_players(self) -> None:
        for player in self.players:
            player["y"] = self.terrain_at(player["x"]) - 18
        self.place_supply_crates()

    def place_supply_crates(self) -> None:
        for crate in self.supply_crates:
            crate["y"] = self.terrain_at(float(crate["x"])) - 27

    def spawn_supply_crate(self, force: bool = False) -> None:
        if not force and (len(self.supply_crates) >= 3 or random.random() > 0.58):
            return
        for _ in range(40):
            x = random.uniform(360, FORTRESS_WIDTH - 360)
            if all(abs(x - player["x"]) > 170 for player in self.players):
                break
        else:
            x = FORTRESS_WIDTH / 2
        kind = random.choices(
            ["repair", "shield", "power"],
            weights=[0.46, 0.28, 0.26],
            k=1,
        )[0]
        self.supply_crates.append(
            {
                "id": self.next_supply_id,
                "x": round(x, 1),
                "y": self.terrain_at(x) - 27,
                "kind": kind,
            }
        )
        self.next_supply_id += 1

    def current_player(self) -> dict[str, Any]:
        return self.players[self.turn]

    def set_projectiles(self, projectiles: list[dict[str, Any]]) -> None:
        self.projectiles = projectiles
        self.projectile = projectiles[0] if projectiles else None

    def has_projectiles(self) -> bool:
        return bool(self.projectiles)

    def weapon_config(self, key: str | None) -> dict[str, Any]:
        return FORTRESS_WEAPONS.get(str(key or ""), FORTRESS_WEAPONS[FORTRESS_DEFAULT_WEAPON])

    def weapon_key(self, key: str | None) -> str:
        return str(key or "") if str(key or "") in FORTRESS_WEAPONS else FORTRESS_DEFAULT_WEAPON

    def handle_message(self, client: FortressClient, raw: str) -> None:
        try:
            message = json.loads(raw)
        except json.JSONDecodeError:
            return
        if message.get("type") != "fortress_action":
            return
        self.handle_action(client, message)

    def handle_action(self, client: FortressClient, message: dict[str, Any]) -> None:
        action = str(message.get("action") or "")
        if action == "reset" and client.slot in (0, 1):
            self.reset()
            return
        if (
            client.slot != self.turn
            or not self.ready()
            or self.game_over
            or self.has_projectiles()
            or self.turn_delay_at
        ):
            return
        if action == "move":
            self.move_player(self.safe_float(message.get("delta"), 0))
        elif action == "angle":
            self.adjust_angle(self.safe_float(message.get("delta"), 0))
        elif action == "power":
            self.adjust_power(self.safe_float(message.get("delta"), 0))
        elif action == "weapon":
            self.select_weapon(str(message.get("weapon") or ""))
        elif action == "fire":
            self.fire()
        elif action == "item":
            self.use_item(str(message.get("item") or ""))

    def move_player(self, delta: float) -> None:
        player = self.current_player()
        other = self.players[1 - self.turn]
        if int(player.get("moveLeft", 0)) < FORTRESS_MOVE_COST:
            self.status = f"{player['name']} 이동 게이지가 부족합니다."
            return
        delta = self.clamp(delta, -20, 20)
        next_x = self.clamp(player["x"] + delta, 50, FORTRESS_WIDTH - 50)
        if abs(next_x - other["x"]) < 72:
            return
        player["x"] = next_x
        player["y"] = self.terrain_at(player["x"]) - 18
        player["moveLeft"] = max(0, int(player.get("moveLeft", 0)) - FORTRESS_MOVE_COST)
        self.collect_supply_crates(player)

    def adjust_angle(self, delta: float) -> None:
        player = self.current_player()
        player["angle"] = self.clamp(
            player["angle"] + delta,
            player["minAngle"],
            player["maxAngle"],
        )

    def adjust_power(self, delta: float) -> None:
        player = self.current_player()
        player["power"] = self.clamp(
            player["power"] + delta,
            FORTRESS_POWER_MIN,
            FORTRESS_POWER_MAX,
        )

    def select_weapon(self, weapon: str) -> None:
        weapon = self.weapon_key(weapon)
        player = self.current_player()
        player["weapon"] = weapon
        self.status = f"{player['name']} {self.weapon_config(weapon)['name']} 선택."

    def use_item(self, item: str) -> None:
        player = self.current_player()
        items = player["items"]
        if item not in items or items[item] <= 0:
            return
        if item == "repair":
            items["repair"] -= 1
            player["health"] = min(100, player["health"] + 25)
            self.status = f"{player['name']} 체력 25 회복."
            self.finish_turn_soon()
            return
        if item == "shield":
            items["shield"] -= 1
            player["shield"] = True
            self.status = f"{player['name']} 보호막 사용."
            self.finish_turn_soon()
            return
        player["activeItem"] = "" if player["activeItem"] == "power" else "power"
        self.status = (
            f"{player['name']} 강화탄 장전."
            if player["activeItem"]
            else f"{player['name']} 강화탄 취소."
        )

    def collect_supply_crates(self, player: dict[str, Any]) -> None:
        remaining: list[dict[str, Any]] = []
        collected: dict[str, Any] | None = None
        for crate in self.supply_crates:
            if collected is None and math.hypot(player["x"] - crate["x"], player["y"] - crate["y"]) < 42:
                collected = crate
                continue
            remaining.append(crate)
        self.supply_crates = remaining
        if not collected:
            return
        kind = str(collected.get("kind") or "")
        if kind not in player["items"]:
            kind = "repair"
        player["items"][kind] = int(player["items"].get(kind, 0)) + 1
        label = {"repair": "수리", "shield": "보호막", "power": "강화탄"}[kind]
        self.status = f"{player['name']} 보급상자 획득: {label} +1"

    def fire(self) -> None:
        player = self.current_player()
        weapon_key = self.weapon_key(player.get("weapon"))
        weapon = self.weapon_config(weapon_key)
        radians = (player["angle"] * math.pi) / 180
        speed = (
            FORTRESS_PROJECTILE_BASE_SPEED
            + float(player.get("power", FORTRESS_DEFAULT_POWER)) * FORTRESS_PROJECTILE_POWER_SCALE
        ) * float(weapon["speed"])
        power_shot = player["activeItem"] == "power" and player["items"]["power"] > 0
        if power_shot:
            player["items"]["power"] -= 1
        player["activeItem"] = ""
        self.set_projectiles(
            [
                self.create_projectile(
                    owner=self.turn,
                    x=player["x"] + math.cos(radians) * 31,
                    y=player["y"] - 21 - math.sin(radians) * 31,
                    vx=math.cos(radians) * speed,
                    vy=-math.sin(radians) * speed,
                    weapon_key=weapon_key,
                    powered=power_shot,
                )
            ]
        )
        self.status = f"{player['name']} {weapon['name']} 발사."

    def create_projectile(
        self,
        owner: int,
        x: float,
        y: float,
        vx: float,
        vy: float,
        weapon_key: str,
        powered: bool = False,
        split_done: bool = False,
        radius: float | None = None,
        damage: float | None = None,
        carve: float | None = None,
        age: float = 0.0,
    ) -> dict[str, Any]:
        weapon_key = self.weapon_key(weapon_key)
        weapon = self.weapon_config(weapon_key)
        boost = 1.22 if powered else 1.0
        return {
            "owner": owner,
            "x": x,
            "y": y,
            "vx": vx,
            "vy": vy,
            "weapon": weapon_key,
            "color": weapon["color"],
            "radius": radius if radius is not None else round(float(weapon["radius"]) * boost),
            "damage": damage if damage is not None else round(float(weapon["damage"]) * boost),
            "carve": carve if carve is not None else float(weapon["carve"]) * (1.14 if powered else 1.0),
            "splitAt": weapon.get("splitAt", 0),
            "splitDone": split_done,
            "age": age,
            "trail": [(x, y)],
        }

    def finish_turn_soon(self) -> None:
        self.turn_delay_at = time.monotonic() + 0.65

    def next_turn(self) -> None:
        self.current_player()["activeItem"] = ""
        self.turn = 1 - self.turn
        self.turn_count += 1
        self.current_player()["moveLeft"] = FORTRESS_MOVE_BUDGET_MAX
        self.wind = self.random_wind()
        if self.turn_count % 2 == 0:
            self.spawn_supply_crate()
        self.turn_delay_at = 0.0
        self.status = f"{self.current_player()['name']} 턴. 이동, 포각, 파워를 조절하세요."

    def update(self, dt: float, now: float) -> None:
        if self.turn_delay_at and now >= self.turn_delay_at and not self.projectile:
            self.next_turn()
        if self.ready():
            self.update_projectiles(dt)
        for player in self.players:
            player["fallFlash"] = max(0.0, float(player.get("fallFlash", 0.0)) - dt)
        if self.explosion:
            self.explosion["age"] += dt
            if self.explosion["age"] > 0.55:
                self.explosion = None

    def update_projectiles(self, dt: float) -> None:
        active: list[dict[str, Any]] = []
        exploded = False
        for shot in list(self.projectiles):
            shot["age"] += dt
            trail = list(shot.get("trail") or [])
            trail.append((shot["x"], shot["y"]))
            shot["trail"] = trail[-22:]
            shot["vx"] += self.wind * 0.22 * dt
            shot["vy"] += FORTRESS_GRAVITY * dt
            shot["x"] += shot["vx"] * dt
            shot["y"] += shot["vy"] * dt

            if self.should_split_projectile(shot):
                active.extend(self.split_projectile(shot))
                continue

            if self.projectile_hit_player(shot):
                exploded = True
                continue

            if shot["x"] < 0 or shot["x"] > FORTRESS_WIDTH or shot["y"] > FORTRESS_HEIGHT:
                self.explode_projectile(
                    shot,
                    self.clamp(shot["x"], 0, FORTRESS_WIDTH),
                    self.clamp(shot["y"], 0, FORTRESS_HEIGHT),
                )
                exploded = True
                continue

            if shot["y"] >= self.terrain_at(shot["x"]):
                self.explode_projectile(shot, shot["x"], shot["y"])
                exploded = True
                continue

            active.append(shot)

        self.set_projectiles([] if self.game_over else active)
        if exploded and not self.game_over and not self.projectiles:
            self.finish_turn_soon()

    def should_split_projectile(self, shot: dict[str, Any]) -> bool:
        return bool(shot.get("splitAt")) and not shot.get("splitDone") and shot["age"] >= shot["splitAt"]

    def split_projectile(self, shot: dict[str, Any]) -> list[dict[str, Any]]:
        speed = math.hypot(shot["vx"], shot["vy"]) * 0.92
        angle = math.atan2(shot["vy"], shot["vx"])
        weapon = self.weapon_config("split")
        self.status = "분열탄이 갈라졌습니다."
        return [
            self.create_projectile(
                owner=shot["owner"],
                x=shot["x"],
                y=shot["y"],
                vx=math.cos(angle + offset) * speed,
                vy=math.sin(angle + offset) * speed,
                weapon_key="split",
                split_done=True,
                radius=float(weapon["childRadius"]),
                damage=float(weapon["childDamage"]),
                carve=float(weapon["childCarve"]),
                age=shot["age"],
            )
            for offset in (-0.18, 0, 0.18)
        ]

    def projectile_hit_player(self, shot: dict[str, Any]) -> bool:
        for index, player in enumerate(self.players):
            if index == shot["owner"] and shot["age"] < 0.18:
                continue
            if math.hypot(shot["x"] - player["x"], shot["y"] - player["y"]) <= 24:
                self.explode_projectile(shot, shot["x"], shot["y"])
                return True
        return False

    def explode_projectile(self, shot: dict[str, Any], x: float, y: float) -> None:
        previous_y = [float(player["y"]) for player in self.players]
        self.explosion = {"x": x, "y": y, "radius": shot["radius"], "age": 0.0}
        self.impact_marks.append(
            {
                "x": x,
                "y": y,
                "radius": shot["radius"],
                "weapon": self.weapon_key(shot.get("weapon")),
                "color": shot.get("color")
                or self.weapon_config(str(shot.get("weapon") or ""))["color"],
            }
        )
        self.impact_marks = self.impact_marks[-18:]
        self.carve_terrain(x, y, shot["radius"], shot.get("carve", 1.0))
        self.apply_explosion_damage(x, y, shot["radius"], shot["damage"])
        self.place_players()
        self.apply_fall_damage(previous_y)

    def carve_terrain(self, cx: float, cy: float, radius: float, carve: float = 1.0) -> None:
        start = self.clamp(math.floor(cx - radius), 0, FORTRESS_WIDTH)
        end = self.clamp(math.ceil(cx + radius), 0, FORTRESS_WIDTH)
        for x in range(start, end + 1):
            dx = x - cx
            depth = math.sqrt(max(0, radius * radius - dx * dx)) * 0.72 * carve
            self.terrain[x] = self.clamp(
                max(self.terrain[x], round(cy + depth)),
                0,
                FORTRESS_HEIGHT - 30,
            )

    def apply_explosion_damage(
        self, cx: float, cy: float, radius: float, max_damage: float
    ) -> None:
        hits: list[str] = []
        for player in self.players:
            distance = math.hypot(player["x"] - cx, player["y"] - cy)
            if distance > radius + 24:
                continue
            damage = round(max_damage * (1 - min(distance, radius) / radius))
            damage = max(8, damage)
            if player["shield"]:
                damage = math.ceil(damage * 0.45)
                player["shield"] = False
            player["health"] = max(0, player["health"] - damage)
            hits.append(f"{player['name']} -{damage}")

        self.status = ", ".join(hits) if hits else "빗나감."
        loser = next((player for player in self.players if player["health"] <= 0), None)
        if loser:
            self.game_over = True
            winner = next(player for player in self.players if player is not loser)
            self.status = f"{winner['name']} 승리. R 키로 다시 시작."

    def apply_fall_damage(self, previous_y: list[float]) -> None:
        if self.game_over:
            return
        hits: list[str] = []
        for index, player in enumerate(self.players):
            fall = float(player["y"]) - previous_y[index]
            if fall < 42 or player["health"] <= 0:
                player["fallDamage"] = 0
                continue
            damage = min(28, max(4, round((fall - 32) / 6)))
            if player["shield"]:
                damage = math.ceil(damage * 0.45)
                player["shield"] = False
            player["health"] = max(0, player["health"] - damage)
            player["fallDamage"] = damage
            player["fallFlash"] = 1.05
            hits.append(f"{player['name']} 낙하 -{damage}")
        if hits:
            self.status = (
                f"{self.status} · {', '.join(hits)}"
                if self.status
                else ", ".join(hits)
            )
        loser = next((player for player in self.players if player["health"] <= 0), None)
        if loser:
            self.game_over = True
            winner = next(player for player in self.players if player is not loser)
            self.status = f"{winner['name']} 승리. R 키로 다시 시작."

    def status_text(self) -> str:
        if not self.ready():
            return "상대를 기다리는 중입니다."
        return self.status

    def state(self) -> dict[str, Any]:
        return {
            "type": "fortress_state",
            "world": {"width": FORTRESS_WIDTH, "height": FORTRESS_HEIGHT},
            "terrain": self.terrain,
            "players": [
                {
                    **player,
                    "connected": self.slots[index] is not None,
                    "x": round(player["x"], 2),
                    "y": round(player["y"], 2),
                    "angle": round(player["angle"], 2),
                    "power": round(player["power"], 2),
                    "moveLeft": int(player.get("moveLeft", FORTRESS_MOVE_BUDGET_MAX)),
                    "weapon": self.weapon_key(player.get("weapon")),
                    "items": dict(player["items"]),
                }
                for index, player in enumerate(self.players)
            ],
            "turn": self.turn,
            "wind": self.wind,
            "projectile": self.visible_projectile(),
            "projectiles": self.visible_projectiles(),
            "explosion": self.visible_explosion(),
            "impactMarks": self.visible_impact_marks(),
            "supplyCrates": self.visible_supply_crates(),
            "gameOver": self.game_over,
            "ready": self.ready(),
            "turnLocked": bool(self.turn_delay_at),
            "status": self.status_text(),
        }

    def visible_projectile(self) -> dict[str, Any] | None:
        projectiles = self.visible_projectiles()
        return projectiles[0] if projectiles else None

    def visible_projectiles(self) -> list[dict[str, Any]]:
        return [
            {
                "owner": shot["owner"],
                "x": round(shot["x"], 2),
                "y": round(shot["y"], 2),
                "vx": round(shot["vx"], 2),
                "vy": round(shot["vy"], 2),
                "radius": shot["radius"],
                "damage": shot["damage"],
                "weapon": self.weapon_key(shot.get("weapon")),
                "color": shot.get("color"),
                "age": round(shot["age"], 3),
                "trail": [
                    [round(float(x), 2), round(float(y), 2)]
                    for x, y in shot.get("trail", [])[-22:]
                ],
            }
            for shot in self.projectiles
        ]

    def visible_explosion(self) -> dict[str, Any] | None:
        if not self.explosion:
            return None
        return {
            "x": round(self.explosion["x"], 2),
            "y": round(self.explosion["y"], 2),
            "radius": self.explosion["radius"],
            "age": round(self.explosion["age"], 3),
        }

    def visible_impact_marks(self) -> list[dict[str, Any]]:
        return [
            {
                "x": round(mark["x"], 2),
                "y": round(mark["y"], 2),
                "radius": round(mark["radius"], 2),
                "weapon": self.weapon_key(mark.get("weapon")),
                "color": mark.get("color"),
            }
            for mark in self.impact_marks[-18:]
        ]

    def visible_supply_crates(self) -> list[dict[str, Any]]:
        return [
            {
                "id": int(crate["id"]),
                "x": round(float(crate["x"]), 2),
                "y": round(float(crate["y"]), 2),
                "kind": str(crate.get("kind") or "repair"),
            }
            for crate in self.supply_crates
        ]

    def safe_float(self, value: Any, fallback: float) -> float:
        try:
            result = float(value)
        except (TypeError, ValueError):
            return fallback
        return result if math.isfinite(result) else fallback

    def clamp(self, value: float, minimum: float, maximum: float) -> Any:
        return max(minimum, min(maximum, value))



class FortressServerMixin:
    async def handle_fortress_websocket(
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
        role = values.get("role", ["client"])[0]
        room_id = self.clean_room_id(values.get("room", ["MAIN"])[0])
        match = self.ensure_fortress_match(room_id)
        client = match.create_client(writer)
        match.add_client(client, role)
        await self.send_json(
            writer,
            {
                "type": "fortress_welcome",
                "id": client.id,
                "slot": client.slot,
                "roomId": room_id,
            },
            client.write_lock,
        )
        await self.broadcast_hub_room_list()

        try:
            while self.running:
                message = await self.read_ws_message(reader)
                if message is None:
                    break
                match.handle_message(client, message)
        except (asyncio.IncompleteReadError, ConnectionError, OSError, UnicodeDecodeError):
            pass
        finally:
            match.remove_client(client)
            if not match.clients:
                self.fortress_rooms.pop(room_id, None)
            await self.cleanup_hub_room_if_empty(room_id)
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass


    async def broadcast_fortress_state(self) -> None:
        for room_id, match in list(self.fortress_rooms.items()):
            if not match.clients:
                continue
            state = match.state()
            stale: list[str] = []
            for client in list(match.clients.values()):
                try:
                    await self.send_json(
                        client.writer,
                        {**state, "slot": client.slot, "roomId": room_id},
                        client.write_lock,
                    )
                except (ConnectionError, OSError):
                    stale.append(client.id)
            for client_id in stale:
                client = match.clients.get(client_id)
                if client:
                    match.remove_client(client)
            if not match.clients:
                self.fortress_rooms.pop(room_id, None)
                await self.cleanup_hub_room_if_empty(room_id)
