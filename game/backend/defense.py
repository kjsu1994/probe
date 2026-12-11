"""Co-op Tower Defense (/defense) room engine and WebSocket mixin."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import math
import time
from typing import Any
from urllib.parse import parse_qs

try:
    from game.backend.constants import (
        COLORS,
        DEFENSE_AUTO_START_SECONDS,
        DEFENSE_BASE_HEALTH,
        DEFENSE_BOSS_WAVES,
        DEFENSE_CELL,
        DEFENSE_COLUMNS,
        DEFENSE_DEFAULT_MAP_ID,
        DEFENSE_ENEMY_TYPES,
        DEFENSE_HEIGHT,
        DEFENSE_MAPS,
        DEFENSE_MAX_WAVE,
        DEFENSE_ROWS,
        DEFENSE_SKILLS,
        DEFENSE_SPEED_OPTIONS,
        DEFENSE_START_RESOURCES,
        DEFENSE_TOWERS,
        DEFENSE_WIDTH,
        GUID,
        build_defense_path_cells,
        defense_cell_center,
    )
except ImportError:
    from backend.constants import (  # type: ignore
        COLORS,
        DEFENSE_AUTO_START_SECONDS,
        DEFENSE_BASE_HEALTH,
        DEFENSE_BOSS_WAVES,
        DEFENSE_CELL,
        DEFENSE_COLUMNS,
        DEFENSE_DEFAULT_MAP_ID,
        DEFENSE_ENEMY_TYPES,
        DEFENSE_HEIGHT,
        DEFENSE_MAPS,
        DEFENSE_MAX_WAVE,
        DEFENSE_ROWS,
        DEFENSE_SKILLS,
        DEFENSE_SPEED_OPTIONS,
        DEFENSE_START_RESOURCES,
        DEFENSE_TOWERS,
        DEFENSE_WIDTH,
        GUID,
        build_defense_path_cells,
        defense_cell_center,
    )

try:
    from game.backend.models import (
        DefenseClient,
        DefenseEffect,
        DefenseEnemy,
        DefenseShot,
        DefenseTower,
    )
except ImportError:
    from backend.models import (  # type: ignore
        DefenseClient,
        DefenseEffect,
        DefenseEnemy,
        DefenseShot,
        DefenseTower,
    )


class DefenseRoom:
    def __init__(self, room_id: str = "MAIN") -> None:
        self.room_id = room_id
        self.clients: dict[str, DefenseClient] = {}
        self.host_id = ""
        self.next_client_id = 1
        self.next_tower_id = 1
        self.next_enemy_id = 1
        self.next_shot_id = 1
        self.towers: dict[int, DefenseTower] = {}
        self.enemies: list[DefenseEnemy] = []
        self.shots: list[DefenseShot] = []
        self.effects: list[DefenseEffect] = []
        self.wave = 0
        self.phase = "build"
        self.map_id = DEFENSE_DEFAULT_MAP_ID
        self.map_name = str(DEFENSE_MAPS[DEFENSE_DEFAULT_MAP_ID]["name"])
        self.path_points = list(DEFENSE_MAPS[DEFENSE_DEFAULT_MAP_ID]["pathPoints"])
        self.path_cells = build_defense_path_cells(self.path_points)
        self.path_pixels = [defense_cell_center(x, y) for x, y in self.path_points]
        self.base_health_max = DEFENSE_BASE_HEALTH
        self.base_health = self.base_health_max
        self.start_resources = DEFENSE_START_RESOURCES
        self.max_wave = DEFENSE_MAX_WAVE
        self.spawn_remaining = 0
        self.spawn_total = 0
        self.spawn_timer = 0.0
        self.auto_start_at = 0.0
        self.game_speed = 1
        self.last_ping: dict[str, Any] | None = None
        self.status = "타워를 배치하고 방장이 웨이브를 시작하세요."

    def apply_map(self, map_id: str) -> None:
        config = DEFENSE_MAPS.get(map_id, DEFENSE_MAPS[DEFENSE_DEFAULT_MAP_ID])
        self.map_id = map_id if map_id in DEFENSE_MAPS else DEFENSE_DEFAULT_MAP_ID
        self.map_name = str(config["name"])
        self.path_points = list(config["pathPoints"])
        self.path_cells = build_defense_path_cells(self.path_points)
        self.path_pixels = [defense_cell_center(x, y) for x, y in self.path_points]
        self.base_health_max = int(config.get("baseHealth", DEFENSE_BASE_HEALTH))
        self.base_health = self.base_health_max
        self.start_resources = int(config.get("startResources", DEFENSE_START_RESOURCES))

    def configure(self, client: DefenseClient, map_id: str) -> str:
        if client.id != self.host_id:
            return "방장만 맵을 변경할 수 있습니다."
        if self.wave > 0 or self.towers or self.phase != "build":
            return "맵은 1웨이브 시작 전, 타워를 배치하기 전에만 변경할 수 있습니다."
        if map_id not in DEFENSE_MAPS:
            return "알 수 없는 맵입니다."
        self.apply_map(map_id)
        for player in self.clients.values():
            player.resources = self.start_resources
            player.kills = 0
            player.score = 0
        self.status = f"{self.map_name} 맵이 선택되었습니다."
        self.add_effect(
            DEFENSE_WIDTH / 2,
            DEFENSE_HEIGHT / 2,
            "map",
            "#62e6ff",
            0.9,
            self.map_name,
        )
        return ""

    def create_client(self, writer: asyncio.StreamWriter) -> DefenseClient:
        client = DefenseClient(
            id=f"d{self.next_client_id}",
            writer=writer,
            room_id=self.room_id,
            color=COLORS[(self.next_client_id - 1) % len(COLORS)],
            resources=self.start_resources,
        )
        self.next_client_id += 1
        return client

    def add_client(self, client: DefenseClient) -> None:
        self.clients[client.id] = client
        self.ensure_host()

    def remove_client(self, client: DefenseClient) -> None:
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

    def start_wave(self, client: DefenseClient) -> str:
        if client.id != self.host_id:
            return "방장만 웨이브를 시작할 수 있습니다."
        return self.begin_wave()

    def set_game_speed(self, client: DefenseClient, speed: int) -> str:
        if client.id != self.host_id:
            return "방장만 게임 속도를 변경할 수 있습니다."
        if speed not in DEFENSE_SPEED_OPTIONS:
            return "지원하지 않는 게임 속도입니다."
        self.game_speed = speed
        self.status = f"게임 속도 {speed}배"
        return ""

    def begin_wave(self) -> str:
        if self.phase == "wave":
            return "이미 웨이브가 진행 중입니다."
        if self.phase in {"win", "defeat"}:
            return "게임이 끝났습니다. 새 방을 만들어 다시 시작하세요."
        if self.wave >= self.max_wave:
            return "모든 웨이브를 완료했습니다."
        self.wave += 1
        self.phase = "wave"
        self.auto_start_at = 0.0
        self.spawn_remaining = self.wave_spawn_count(self.wave)
        self.spawn_total = self.spawn_remaining
        self.spawn_timer = 0.0
        self.status = f"{self.wave} 웨이브 시작."
        start_x, start_y = self.path_pixels[0]
        self.add_effect(start_x, start_y, "wave", "#ffd166", 1.0, f"W{self.wave}")
        return ""

    def schedule_auto_start(self) -> None:
        if self.phase == "build" and 0 < self.wave < self.max_wave:
            self.auto_start_at = time.time() + DEFENSE_AUTO_START_SECONDS
        else:
            self.auto_start_at = 0.0

    def build_tower(
        self, client: DefenseClient, tower_type: str, cell_x: int, cell_y: int
    ) -> str:
        tower_config = DEFENSE_TOWERS.get(tower_type)
        if not tower_config:
            return "알 수 없는 타워입니다."
        if self.phase != "build":
            return "웨이브 사이 건설 시간에만 타워를 지을 수 있습니다."
        if not self.can_place(cell_x, cell_y):
            return "이 위치에는 타워를 지을 수 없습니다."
        cost = int(tower_config["cost"])
        if client.resources < cost:
            return "자원이 부족합니다."
        client.resources -= cost
        tower = DefenseTower(
            id=self.next_tower_id,
            owner_id=client.id,
            tower_type=tower_type,
            cell_x=cell_x,
            cell_y=cell_y,
        )
        self.towers[tower.id] = tower
        self.next_tower_id += 1
        tower_x, tower_y = defense_cell_center(cell_x, cell_y)
        self.add_effect(
            tower_x,
            tower_y,
            "build",
            str(tower_config["color"]),
            0.7,
            "BUILD",
        )
        self.status = f"{client.name}님이 {tower_config['name']} 타워를 배치했습니다."
        return ""

    def upgrade_tower(self, client: DefenseClient, tower_id: int) -> str:
        tower = self.towers.get(tower_id)
        if not tower:
            return "타워를 찾을 수 없습니다."
        if tower.owner_id != client.id:
            return "자신의 타워만 업그레이드할 수 있습니다."
        if self.phase != "build":
            return "웨이브 사이 건설 시간에만 업그레이드할 수 있습니다."
        if tower.level >= 3:
            return "이미 최대 단계입니다."
        cost = self.upgrade_cost(tower)
        if client.resources < cost:
            return "자원이 부족합니다."
        client.resources -= cost
        tower.level += 1
        tower_x, tower_y = defense_cell_center(tower.cell_x, tower.cell_y)
        self.add_effect(tower_x, tower_y, "upgrade", "#f8f871", 0.7, f"Lv{tower.level}")
        self.status = f"{client.name}님이 타워를 {tower.level}단계로 업그레이드했습니다."
        return ""

    def sell_tower(self, client: DefenseClient, tower_id: int) -> str:
        tower = self.towers.get(tower_id)
        if not tower:
            return "타워를 찾을 수 없습니다."
        if tower.owner_id != client.id:
            return "자신의 타워만 판매할 수 있습니다."
        if self.phase != "build":
            return "웨이브 사이 건설 시간에만 판매할 수 있습니다."
        refund = int(self.tower_total_cost(tower) * 0.6)
        client.resources += refund
        self.towers.pop(tower.id, None)
        tower_x, tower_y = defense_cell_center(tower.cell_x, tower.cell_y)
        self.add_effect(tower_x, tower_y, "sell", "#c8f7ff", 0.65, f"+{refund}")
        self.status = f"{client.name}님이 타워를 판매했습니다. +{refund}"
        return ""

    def use_skill(self, client: DefenseClient, skill_type: str) -> str:
        config = DEFENSE_SKILLS.get(skill_type)
        if not config:
            return "알 수 없는 전술 스킬입니다."
        if self.phase in {"win", "defeat"}:
            return "게임이 끝난 뒤에는 전술 스킬을 사용할 수 없습니다."
        now = time.time()
        remaining = float(client.skill_cooldowns.get(skill_type, 0.0)) - now
        if remaining > 0:
            return f"{config['name']} 재사용 대기 중입니다. {math.ceil(remaining)}초"
        cost = int(config["cost"])
        if client.resources < cost:
            return "자원이 부족합니다."
        if skill_type in {"airstrike", "freeze"} and not self.enemies:
            return "대상 적이 없습니다."
        if skill_type == "repair" and self.base_health >= self.base_health_max:
            return "기지가 이미 최대 체력입니다."

        client.resources -= cost
        client.skill_cooldowns[skill_type] = now + float(config["cooldown"])
        if skill_type == "airstrike":
            self.use_airstrike(client, config)
        elif skill_type == "freeze":
            self.use_freeze(client, config)
        elif skill_type == "repair":
            self.use_repair(client, config)
        return ""

    def front_enemy(self) -> DefenseEnemy | None:
        return max(
            self.enemies,
            key=lambda enemy: (enemy.segment, enemy.x + enemy.y),
            default=None,
        )

    def use_airstrike(self, client: DefenseClient, config: dict[str, Any]) -> None:
        target = self.front_enemy()
        if not target:
            return
        radius = float(config["radius"])
        damage = float(config["damage"])
        affected = [
            enemy
            for enemy in list(self.enemies)
            if math.hypot(enemy.x - target.x, enemy.y - target.y) <= radius
        ]
        self.add_effect(target.x, target.y, "airstrike", str(config["color"]), 1.05, "포격")
        for enemy in affected:
            if enemy in self.enemies:
                self.damage_enemy(enemy, damage, client.id)
        self.status = f"{client.name}님이 포격 지원을 호출했습니다."

    def use_freeze(self, client: DefenseClient, config: dict[str, Any]) -> None:
        target = self.front_enemy()
        if not target:
            return
        radius = float(config["radius"])
        duration = float(config["duration"])
        count = 0
        for enemy in self.enemies:
            if math.hypot(enemy.x - target.x, enemy.y - target.y) <= radius:
                enemy.slow_until = max(enemy.slow_until, duration)
                count += 1
        self.add_effect(target.x, target.y, "freeze", str(config["color"]), 1.05, "빙결")
        self.status = f"{client.name}님이 빙결장으로 적 {count}기를 묶었습니다."

    def use_repair(self, client: DefenseClient, config: dict[str, Any]) -> None:
        before = self.base_health
        self.base_health = min(self.base_health_max, self.base_health + int(config["heal"]))
        end_x, end_y = self.path_pixels[-1]
        self.add_effect(end_x, end_y, "repair", str(config["color"]), 1.05, f"+{self.base_health - before}")
        self.status = f"{client.name}님이 기지를 긴급 수리했습니다. +{self.base_health - before}"

    def can_place(self, cell_x: int, cell_y: int) -> bool:
        if cell_x < 0 or cell_x >= DEFENSE_COLUMNS or cell_y < 0 or cell_y >= DEFENSE_ROWS:
            return False
        if (cell_x, cell_y) in self.path_cells:
            return False
        return all(
            tower.cell_x != cell_x or tower.cell_y != cell_y
            for tower in self.towers.values()
        )

    def upgrade_cost(self, tower: DefenseTower) -> int:
        base = int(DEFENSE_TOWERS[tower.tower_type]["cost"])
        return int(base * (0.75 + tower.level * 0.5))

    def tower_total_cost(self, tower: DefenseTower) -> int:
        base = int(DEFENSE_TOWERS[tower.tower_type]["cost"])
        total = base
        for level in range(1, tower.level):
            total += int(base * (0.75 + level * 0.5))
        return total

    def update(self, dt: float) -> None:
        sim_dt = dt * self.game_speed if self.phase == "wave" else dt
        for shot in self.shots:
            shot.ttl -= sim_dt
        self.shots = [shot for shot in self.shots if shot.ttl > 0]
        self.effects = [effect for effect in self.effects if self.tick_effect(effect, sim_dt)]
        if (
            self.phase == "build"
            and self.auto_start_at
            and self.clients
            and time.time() >= self.auto_start_at
        ):
            self.begin_wave()
        if self.phase != "wave":
            return
        self.spawn_timer -= sim_dt
        while self.spawn_remaining > 0 and self.spawn_timer <= 0:
            self.spawn_enemy()
            self.spawn_remaining -= 1
            self.spawn_timer += max(0.32, 0.84 - self.wave * 0.03)
        self.update_enemies(sim_dt)
        self.update_towers(sim_dt)
        if self.base_health <= 0:
            self.phase = "defeat"
            self.enemies.clear()
            self.status = "기지가 파괴되었습니다."
            return
        if self.spawn_remaining <= 0 and not self.enemies:
            if self.wave >= self.max_wave:
                self.phase = "win"
                self.status = "모든 웨이브를 막아냈습니다."
                self.auto_start_at = 0.0
            else:
                self.phase = "build"
                bonus = 45 + self.wave * 12
                for client in self.clients.values():
                    client.resources += bonus
                self.status = f"{self.wave} 웨이브 완료. 전원 +{bonus}"
                self.add_effect(
                    DEFENSE_WIDTH / 2,
                    DEFENSE_HEIGHT / 2,
                    "reward",
                    "#8be66f",
                    1.0,
                    f"+{bonus}",
                )
                self.schedule_auto_start()

    def tick_effect(self, effect: DefenseEffect, dt: float) -> bool:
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
        self.effects.append(
            DefenseEffect(x=x, y=y, kind=kind, color=color, ttl=ttl, text=text)
        )
        self.effects = self.effects[-64:]

    def wave_spawn_count(self, wave: int) -> int:
        player_bonus = max(0, len(self.clients) - 1) * 2
        boss_bonus = 1 if wave in DEFENSE_BOSS_WAVES else 0
        return 6 + wave * 2 + player_bonus + boss_bonus

    def wave_enemy_counts(self, wave: int) -> dict[str, int]:
        total = self.wave_spawn_count(wave)
        counts = {"normal": total}
        if wave >= 4:
            counts["runner"] = max(1, total // 5)
            counts["normal"] -= counts["runner"]
        if wave >= 6:
            counts["tank"] = max(1, total // 7)
            counts["normal"] -= counts["tank"]
        if wave >= 8:
            counts["shield"] = max(1, total // 8)
            counts["normal"] -= counts["shield"]
        if wave in DEFENSE_BOSS_WAVES:
            counts["boss"] = 1
            counts["normal"] -= 1
        counts["normal"] = max(0, counts["normal"])
        return {kind: count for kind, count in counts.items() if count > 0}

    def wave_preview(self) -> dict[str, Any]:
        next_wave = min(self.wave + 1, self.max_wave)
        counts = self.wave_enemy_counts(next_wave) if self.wave < self.max_wave else {}
        enemies = [
            {
                "type": kind,
                "name": DEFENSE_ENEMY_TYPES.get(kind, {}).get("name", kind),
                "count": count,
                "color": DEFENSE_ENEMY_TYPES.get(kind, {}).get("color", "#ff5f6d"),
            }
            for kind, count in counts.items()
        ]
        return {
            "wave": next_wave,
            "boss": next_wave in DEFENSE_BOSS_WAVES,
            "enemies": enemies,
        }

    def enemy_kind_for_spawn(self) -> str:
        if self.wave in DEFENSE_BOSS_WAVES and self.spawn_remaining == 1:
            return "boss"
        if self.wave >= 8 and self.next_enemy_id % 8 == 0:
            return "shield"
        if self.wave >= 6 and self.next_enemy_id % 7 == 0:
            return "tank"
        if self.wave >= 4 and self.next_enemy_id % 5 == 0:
            return "runner"
        return "normal"

    def spawn_enemy(self) -> None:
        x, y = self.path_pixels[0]
        enemy_type = self.enemy_kind_for_spawn()
        base = DEFENSE_ENEMY_TYPES["normal"]
        config = DEFENSE_ENEMY_TYPES.get(enemy_type, base)
        if enemy_type == "boss":
            health = float(config["health"]) + self.wave * float(config["healthGrowth"])
            speed = float(config["speed"])
            reward = int(config["reward"]) + self.wave * int(config["rewardGrowth"])
        else:
            health = float(base["health"]) + self.wave * float(base["healthGrowth"])
            speed = float(base["speed"]) + self.wave * float(base["speedGrowth"])
            reward = int(base["reward"]) + self.wave * int(base["rewardGrowth"])
            health *= float(config.get("healthScale", 1.0))
            speed *= float(config.get("speedScale", 1.0))
            reward += int(config.get("rewardBonus", 0))
        shield = health * float(config.get("shieldScale", 0.0))
        self.enemies.append(
            DefenseEnemy(
                id=self.next_enemy_id,
                x=x,
                y=y,
                segment=0,
                health=health,
                max_health=health,
                speed=speed,
                reward=reward,
                enemy_type=enemy_type,
                shield=shield,
                max_shield=shield,
                base_damage=int(config.get("damage", 1)),
            )
        )
        self.next_enemy_id += 1

    def update_enemies(self, dt: float) -> None:
        reached: list[DefenseEnemy] = []
        for enemy in list(self.enemies):
            enemy.slow_until = max(0.0, enemy.slow_until - dt)
            enemy.marked_until = max(0.0, enemy.marked_until - dt)
            if enemy.burn_until > 0:
                enemy.burn_until = max(0.0, enemy.burn_until - dt)
                self.damage_enemy(enemy, enemy.burn_dps * dt, enemy.burn_owner_id, show_hit=False)
                if enemy not in self.enemies:
                    continue
            if (
                enemy.enemy_type == "boss"
                and not enemy.enraged
                and enemy.health / max(1, enemy.max_health) <= 0.45
            ):
                enemy.enraged = True
                self.add_effect(enemy.x, enemy.y, "rage", "#ff5f6d", 1.0, "격노")
            speed = enemy.speed * (0.55 if enemy.slow_until > 0 else 1.0)
            if enemy.enraged:
                speed *= 1.22
            remaining = speed * dt
            while remaining > 0 and enemy.segment < len(self.path_pixels) - 1:
                target_x, target_y = self.path_pixels[enemy.segment + 1]
                distance = math.hypot(target_x - enemy.x, target_y - enemy.y)
                if distance <= 0.001:
                    enemy.segment += 1
                    continue
                if distance <= remaining:
                    enemy.x, enemy.y = target_x, target_y
                    enemy.segment += 1
                    remaining -= distance
                else:
                    enemy.x += (target_x - enemy.x) / distance * remaining
                    enemy.y += (target_y - enemy.y) / distance * remaining
                    remaining = 0
            if enemy.segment >= len(self.path_pixels) - 1:
                reached.append(enemy)
        for enemy in reached:
            if enemy in self.enemies:
                self.enemies.remove(enemy)
                damage = max(1, enemy.base_damage + (1 if enemy.enraged else 0))
                self.base_health = max(0, self.base_health - damage)
                self.add_effect(
                    enemy.x,
                    enemy.y,
                    "base_hit",
                    "#ff5f6d",
                    0.9,
                    f"-{damage}",
                )
        if reached:
            self.status = f"적 {len(reached)}기가 기지에 도달했습니다."

    def update_towers(self, dt: float) -> None:
        for tower in list(self.towers.values()):
            tower.cooldown_left = max(0.0, tower.cooldown_left - dt)
            if tower.cooldown_left > 0:
                continue
            target = self.find_target(tower)
            if not target:
                continue
            config = DEFENSE_TOWERS[tower.tower_type]
            if config.get("boost"):
                continue
            level_bonus = 1 + (tower.level - 1) * 0.45
            boost = self.tower_boost_multiplier(tower)
            damage = float(config["damage"]) * level_bonus * boost
            cooldown = (
                float(config["cooldown"])
                * max(0.74, 1 - (tower.level - 1) * 0.1)
                / boost
            )
            tower.cooldown_left = cooldown
            tower_x, tower_y = defense_cell_center(tower.cell_x, tower.cell_y)
            self.add_shot(tower_x, tower_y, target.x, target.y, str(config["color"]))
            if config.get("slow"):
                target.slow_until = max(target.slow_until, float(config["slow"]))
            if config.get("splash"):
                splash = float(config["splash"])
                for enemy in list(self.enemies):
                    if math.hypot(enemy.x - target.x, enemy.y - target.y) <= splash:
                        self.apply_defense_status(enemy, tower, config)
                        self.damage_enemy(enemy, damage, tower.owner_id)
            else:
                self.apply_defense_status(target, tower, config)
                self.damage_enemy(target, damage, tower.owner_id)

    def apply_defense_status(
        self, enemy: DefenseEnemy, tower: DefenseTower, config: dict[str, Any]
    ) -> None:
        if enemy not in self.enemies:
            return
        if config.get("burn"):
            enemy.burn_until = max(enemy.burn_until, float(config["burn"]))
            enemy.burn_dps = max(enemy.burn_dps, float(config.get("burnDps", 0)))
            enemy.burn_owner_id = tower.owner_id
        if config.get("mark"):
            enemy.marked_until = max(enemy.marked_until, float(config["mark"]))
            enemy.mark_bonus = max(enemy.mark_bonus, float(config.get("markBonus", 0)))

    def find_target(self, tower: DefenseTower) -> DefenseEnemy | None:
        tower_x, tower_y = defense_cell_center(tower.cell_x, tower.cell_y)
        config = DEFENSE_TOWERS[tower.tower_type]
        tower_range = float(config["range"]) + (tower.level - 1) * 14
        targets = [
            enemy
            for enemy in self.enemies
            if math.hypot(enemy.x - tower_x, enemy.y - tower_y) <= tower_range
        ]
        return max(targets, key=lambda enemy: enemy.segment, default=None)

    def tower_boost_multiplier(self, tower: DefenseTower) -> float:
        best = 1.0
        tower_x, tower_y = defense_cell_center(tower.cell_x, tower.cell_y)
        for booster in self.towers.values():
            if booster.id == tower.id:
                continue
            config = DEFENSE_TOWERS.get(booster.tower_type, {})
            if not config.get("boost"):
                continue
            booster_x, booster_y = defense_cell_center(booster.cell_x, booster.cell_y)
            booster_range = float(config["range"]) + (booster.level - 1) * 14
            if math.hypot(tower_x - booster_x, tower_y - booster_y) <= booster_range:
                best = max(best, 1 + (float(config["boost"]) - 1) * booster.level)
        return best

    def damage_enemy(
        self,
        enemy: DefenseEnemy,
        damage: float,
        owner_id: str,
        show_hit: bool = True,
    ) -> None:
        if enemy not in self.enemies:
            return
        if enemy.marked_until > 0:
            damage *= 1 + enemy.mark_bonus
        if enemy.shield > 0:
            absorbed = min(enemy.shield, damage)
            enemy.shield -= absorbed
            damage -= absorbed
            if damage <= 0:
                if show_hit:
                    self.add_effect(enemy.x, enemy.y, "shield", "#6fe8ff", 0.45, "SHIELD")
                return
        enemy.health -= damage
        if enemy.health > 0:
            if show_hit:
                self.add_effect(enemy.x, enemy.y, "hit", "#f8f871", 0.35, f"-{int(damage)}")
            return
        self.enemies.remove(enemy)
        self.add_effect(enemy.x, enemy.y, "kill", "#ffd166", 0.8, f"+{enemy.reward}")
        owner = self.clients.get(owner_id)
        if owner:
            owner.resources += enemy.reward
            owner.kills += 1
            owner.score += enemy.reward * 10

    def add_shot(
        self, x: float, y: float, target_x: float, target_y: float, color: str
    ) -> None:
        self.shots.append(
            DefenseShot(
                id=self.next_shot_id,
                x=x,
                y=y,
                target_x=target_x,
                target_y=target_y,
                color=color,
            )
        )
        self.next_shot_id += 1

    def state(self) -> dict[str, Any]:
        auto_start_seconds = 0
        if self.auto_start_at and self.phase == "build":
            auto_start_seconds = max(0, math.ceil(self.auto_start_at - time.time()))
        return {
            "type": "defense_state",
            "roomId": self.room_id,
            "width": DEFENSE_WIDTH,
            "height": DEFENSE_HEIGHT,
            "cell": DEFENSE_CELL,
            "columns": DEFENSE_COLUMNS,
            "rows": DEFENSE_ROWS,
            "phase": self.phase,
            "wave": self.wave,
            "maxWave": self.max_wave,
            "mapId": self.map_id,
            "mapName": self.map_name,
            "maps": DEFENSE_MAPS,
            "towerTypes": DEFENSE_TOWERS,
            "enemyTypes": DEFENSE_ENEMY_TYPES,
            "skillTypes": DEFENSE_SKILLS,
            "gameSpeed": self.game_speed,
            "wavePreview": self.wave_preview(),
            "autoStartSeconds": auto_start_seconds,
            "baseHealth": self.base_health,
            "baseHealthMax": self.base_health_max,
            "status": self.status,
            "hostId": self.host_id,
            "pathPoints": [[x, y] for x, y in self.path_points],
            "pathCells": [[x, y] for x, y in sorted(self.path_cells)],
            "lastPing": self.last_ping,
            "players": [
                {
                    "id": client.id,
                    "name": client.name,
                    "color": client.color,
                    "resources": client.resources,
                    "kills": client.kills,
                    "score": client.score,
                    "skillCooldowns": {
                        key: max(0, round(until - time.time(), 1))
                        for key, until in client.skill_cooldowns.items()
                    },
                    "isHost": client.id == self.host_id,
                    "connectedAt": round(client.connected_at, 3),
                }
                for client in self.clients.values()
            ],
            "scores": [
                {
                    "id": client.id,
                    "name": client.name,
                    "kills": client.kills,
                    "score": client.score,
                }
                for client in sorted(self.clients.values(), key=lambda item: item.score, reverse=True)
            ],
            "towers": [
                {
                    "id": tower.id,
                    "ownerId": tower.owner_id,
                    "ownerName": self.clients[tower.owner_id].name
                    if tower.owner_id in self.clients
                    else "퇴장",
                    "ownerColor": self.clients[tower.owner_id].color
                    if tower.owner_id in self.clients
                    else "#f5fbff",
                    "type": tower.tower_type,
                    "cellX": tower.cell_x,
                    "cellY": tower.cell_y,
                    "level": tower.level,
                    "range": int(DEFENSE_TOWERS[tower.tower_type]["range"])
                    + (tower.level - 1) * 14,
                    "boost": round(self.tower_boost_multiplier(tower), 2),
                    "cooldownLeft": round(max(0.0, tower.cooldown_left), 2),
                }
                for tower in self.towers.values()
            ],
            "enemies": [
                {
                    "id": enemy.id,
                    "x": round(enemy.x, 2),
                    "y": round(enemy.y, 2),
                    "health": round(enemy.health, 1),
                    "maxHealth": round(enemy.max_health, 1),
                    "slowed": enemy.slow_until > 0,
                    "burning": enemy.burn_until > 0,
                    "burn": round(enemy.burn_until, 1),
                    "marked": enemy.marked_until > 0,
                    "mark": round(enemy.marked_until, 1),
                    "enraged": enemy.enraged,
                    "type": enemy.enemy_type,
                    "segment": enemy.segment,
                    "shield": round(enemy.shield, 1),
                    "maxShield": round(enemy.max_shield, 1),
                }
                for enemy in self.enemies
            ],
            "shots": [
                {
                    "id": shot.id,
                    "x": round(shot.x, 2),
                    "y": round(shot.y, 2),
                    "targetX": round(shot.target_x, 2),
                    "targetY": round(shot.target_y, 2),
                    "color": shot.color,
                    "ttl": round(max(0, shot.ttl), 3),
                }
                for shot in self.shots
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
                for effect in self.effects
            ],
            "serverTime": round(time.time(), 3),
        }



class DefenseServerMixin:
    async def handle_defense_websocket(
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
        room = self.ensure_defense_room(room_id)
        client = room.create_client(writer)
        room.add_client(client)
        await self.send_json(
            writer,
            {
                "type": "defense_welcome",
                "id": client.id,
                "roomId": room_id,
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
                await self.handle_defense_message(room, client, message)
        except (asyncio.IncompleteReadError, ConnectionError, OSError, UnicodeDecodeError):
            pass
        finally:
            room.remove_client(client)
            if not room.clients:
                self.defense_rooms.pop(room_id, None)
            await self.cleanup_hub_room_if_empty(room_id)
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass

    async def handle_defense_message(
        self, room: DefenseRoom, client: DefenseClient, raw: str
    ) -> None:
        try:
            message = json.loads(raw)
        except json.JSONDecodeError:
            return

        kind = str(message.get("type") or "")
        error = ""
        if kind == "defense_join":
            client.name = str(message.get("name") or "Player").strip()[:18] or "Player"
            return
        if kind == "defense_configure":
            error = room.configure(client, str(message.get("mapId") or "classic"))
        elif kind == "defense_ping":
            if room.phase in {"win", "defeat"}:
                error = "게임이 끝난 뒤에는 핑을 표시할 수 없습니다."
            else:
                room.last_ping = {
                    "x": self.safe_int(message.get("cellX"), -1),
                    "y": self.safe_int(message.get("cellY"), -1),
                    "clientId": client.id,
                    "name": client.name,
                    "time": round(time.time(), 3),
                }
                room.status = f"{client.name}님이 전장에 핑을 표시했습니다."
        elif kind == "defense_start_wave":
            error = room.start_wave(client)
        elif kind == "defense_speed":
            error = room.set_game_speed(client, self.safe_int(message.get("speed"), 1))
        elif kind == "defense_build":
            error = room.build_tower(
                client,
                str(message.get("towerType") or "basic"),
                self.safe_int(message.get("cellX"), -1),
                self.safe_int(message.get("cellY"), -1),
            )
        elif kind == "defense_upgrade":
            error = room.upgrade_tower(client, self.safe_int(message.get("towerId"), -1))
        elif kind == "defense_sell":
            error = room.sell_tower(client, self.safe_int(message.get("towerId"), -1))
        elif kind == "defense_skill":
            error = room.use_skill(client, str(message.get("skillType") or ""))
        if error:
            await self.send_json(
                client.writer,
                {"type": "defense_error", "message": error},
                client.write_lock,
            )


    async def broadcast_defense_state(self) -> None:
        for room_id, room in list(self.defense_rooms.items()):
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
                self.defense_rooms.pop(room_id, None)
                await self.cleanup_hub_room_if_empty(room_id)
