"""Dataclass models for Arena, Fortress, Defense, Party, and LAN Hub rooms."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Any

try:
    from game.backend.constants import (
        ARENA_CONTROL_POINT_SPECS,
        BULLET_RADIUS,
        BULLET_TTL,
        DEFENSE_START_RESOURCES,
    )
except ImportError:
    from backend.constants import (  # type: ignore
        ARENA_CONTROL_POINT_SPECS,
        BULLET_RADIUS,
        BULLET_TTL,
        DEFENSE_START_RESOURCES,
    )


@dataclass
class Client:
    id: str
    writer: asyncio.StreamWriter
    room_id: str = "MAIN"
    name: str = "Player"
    color: str = "#53e2a8"
    x: float = 0
    y: float = 0
    angle: float = 0
    health: int = 100
    score: int = 0
    alive: bool = True
    respawn_at: float = 0
    respawn_invulnerable_until: float = 0
    last_fire: float = 0
    shield_until: float = 0
    haste_until: float = 0
    rapid_until: float = 0
    weapon: str = "blaster"
    weapon_until: float = 0
    weapon_ammo: int = 0
    stamina: float = 100.0
    dash_until: float = 0
    dash_cooldown_until: float = 0
    dash_angle: float = 0
    dash_latched: bool = False
    lane_boosted: bool = False
    input: dict[str, Any] = field(default_factory=dict)
    write_lock: asyncio.Lock = field(default_factory=asyncio.Lock)


@dataclass
class Bullet:
    id: int
    owner_id: str
    x: float
    y: float
    vx: float
    vy: float
    color: str
    ttl: float = BULLET_TTL
    kind: str = "blaster"
    damage: int = 25
    radius: float = BULLET_RADIUS
    splash: float = 0.0


@dataclass
class ArenaPickup:
    id: int
    x: float
    y: float
    kind: str


@dataclass
class ArenaEffect:
    x: float
    y: float
    kind: str
    color: str
    ttl: float = 0.7
    text: str = ""


def create_arena_control_points() -> list[dict[str, Any]]:
    return [
        {
            **spec,
            "ownerId": "",
            "ownerName": "",
            "ownerColor": "",
            "capture": 0.0,
            "nextScoreAt": 0.0,
        }
        for spec in ARENA_CONTROL_POINT_SPECS
    ]


@dataclass
class ArenaRoom:
    id: str
    clients: dict[str, Client] = field(default_factory=dict)
    bullets: list[Bullet] = field(default_factory=list)
    pickups: list[ArenaPickup] = field(default_factory=list)
    effects: list[ArenaEffect] = field(default_factory=list)
    control_points: list[dict[str, Any]] = field(default_factory=create_arena_control_points)
    next_client_id: int = 1
    next_bullet_id: int = 1
    next_pickup_id: int = 1
    created_at: float = field(default_factory=time.time)


@dataclass
class FortressClient:
    id: str
    writer: asyncio.StreamWriter
    room_id: str = "MAIN"
    slot: int = -1
    connected_at: float = field(default_factory=time.time)
    write_lock: asyncio.Lock = field(default_factory=asyncio.Lock)


@dataclass
class DefenseClient:
    id: str
    writer: asyncio.StreamWriter
    room_id: str = "MAIN"
    name: str = "Player"
    color: str = "#62e6ff"
    resources: int = DEFENSE_START_RESOURCES
    kills: int = 0
    score: int = 0
    skill_cooldowns: dict[str, float] = field(default_factory=dict)
    connected_at: float = field(default_factory=time.time)
    write_lock: asyncio.Lock = field(default_factory=asyncio.Lock)


@dataclass
class DefenseTower:
    id: int
    owner_id: str
    tower_type: str
    cell_x: int
    cell_y: int
    level: int = 1
    cooldown_left: float = 0.0


@dataclass
class DefenseEnemy:
    id: int
    x: float
    y: float
    segment: int
    health: float
    max_health: float
    speed: float
    reward: int
    enemy_type: str = "normal"
    shield: float = 0.0
    max_shield: float = 0.0
    base_damage: int = 1
    slow_until: float = 0.0
    burn_until: float = 0.0
    burn_dps: float = 0.0
    burn_owner_id: str = ""
    marked_until: float = 0.0
    mark_bonus: float = 0.0
    enraged: bool = False


@dataclass
class DefenseShot:
    id: int
    x: float
    y: float
    target_x: float
    target_y: float
    color: str
    ttl: float = 0.18


@dataclass
class DefenseEffect:
    x: float
    y: float
    kind: str
    color: str
    ttl: float = 0.8
    text: str = ""


@dataclass
class PartyClient:
    id: str
    writer: asyncio.StreamWriter
    room_id: str
    game_type: str
    name: str = "Player"
    color: str = "#53e2a8"
    x: float = 0.0
    y: float = 0.0
    vx: float = 0.0
    vy: float = 0.0
    angle: float = 0.0
    score: int = 0
    lap: int = 0
    checkpoint: int = 0
    alive: bool = True
    input: dict[str, Any] = field(default_factory=dict)
    trail: list[tuple[float, float]] = field(default_factory=list)
    respawn_at: float = 0.0
    cooldown_until: float = 0.0
    boosted_until: float = 0.0
    shield_until: float = 0.0
    snake_spawn_safe_until: float = 0.0
    snake_bite_until: float = 0.0
    drift_charge: float = 0.0
    drifting: bool = False
    draft_charge: float = 0.0
    drafting: bool = False
    oil_spin_until: float = 0.0
    bomb_power: int = 0
    bomb_limit: int = 1
    bomb_kick_until: float = 0.0
    bomb_remote: int = 0
    coin_combo: int = 0
    coin_combo_until: float = 0.0
    magnet_until: float = 0.0
    frenzy_until: float = 0.0
    coin_bank_until: float = 0.0
    kart_pad_cooldowns: dict[str, float] = field(default_factory=dict)
    action_latched: bool = False
    connected_at: float = field(default_factory=time.time)
    write_lock: asyncio.Lock = field(default_factory=asyncio.Lock)


@dataclass
class PartyPickup:
    id: int
    x: float
    y: float
    kind: str = "coin"
    value: int = 1


@dataclass
class PartyBomb:
    id: int
    owner_id: str
    x: float
    y: float
    ttl: float = 1.9
    blast_ttl: float = 0.0
    radius: float = 96.0
    vx: float = 0.0
    vy: float = 0.0


@dataclass
class PartyBlock:
    id: int
    x: float
    y: float
    size: float = 46.0


@dataclass
class PartyEffect:
    x: float
    y: float
    kind: str
    color: str
    ttl: float = 0.8
    text: str = ""


@dataclass
class HubClient:
    id: str
    writer: asyncio.StreamWriter
    name: str = "Guest"
    room_id: str = ""
    peer: str = ""
    runtime: str = ""
    page_host: str = ""
    page_port: str = ""
    game_host: str = ""
    game_port: str = ""
    connected_at: float = field(default_factory=time.time)
    write_lock: asyncio.Lock = field(default_factory=asyncio.Lock)


@dataclass
class HubRoom:
    id: str
    name: str
    feature: str
    pin: str = ""
    host_id: str = ""
    created_at: float = field(default_factory=time.time)
