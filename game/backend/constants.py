"""Game & HTTP/WebSocket server constants, maps, specs, and pure math helpers."""

from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Any


STATIC_MIME_TYPES: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".glb": "model/gltf-binary",
    ".rad": "application/octet-stream",
    ".bin": "application/octet-stream",
    ".wasm": "application/wasm",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
}

GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
LAN_DISCOVERY_MAGIC = "GOOD_ETC_LAN_V1"
LAN_DISCOVERY_PORT = int(os.environ.get("LAN_DISCOVERY_PORT") or "47000")
LAN_PEER_TTL = 9.5
LAN_BEACON_INTERVAL = 2.5
VIRTUAL_NIC_KEYWORDS = (
    "vethernet",
    "wsl",
    "hyper-v",
    "docker",
    "vmware",
    "virtualbox",
    "vbox",
    "loopback",
    "bluetooth",
    "npcap",
    "zerotier",
    "tailscale",
    "wireguard",
    "hamachi",
    "vpn",
    "pseudo",
    "teredo",
)
ROOT = Path(__file__).resolve().parents[1]
ARENA_WIDTH = 5200
ARENA_HEIGHT = 3200
PLAYER_RADIUS = 18
PLAYER_SPEED = 260
BULLET_RADIUS = 5
BULLET_SPEED = 650
BULLET_TTL = 1.6
FIRE_COOLDOWN = 0.22
RESPAWN_DELAY = 1.8
TICK_RATE = 30
ARENA_PICKUP_TARGET = 28
RPG_SAVE_LIMIT = 2_000_000
LOCAL_STORAGE_LIMIT = 8_000_000
HTTP_PROXY_REQUEST_LIMIT = 1_000_000
HTTP_PROXY_RESPONSE_LIMIT = 2_000_000
HTTP_PROXY_TIMEOUT = 30
MAX_WS_FRAME_BYTES = 512 * 1024
ARENA_WEAPONS: dict[str, dict[str, Any]] = {
    "blaster": {
        "damage": 25,
        "speed": BULLET_SPEED,
        "radius": BULLET_RADIUS,
        "ttl": BULLET_TTL,
        "cooldown": FIRE_COOLDOWN,
        "count": 1,
        "spread": 0.0,
        "splash": 0.0,
    },
    "spread": {
        "damage": 14,
        "speed": 610,
        "radius": 4.6,
        "ttl": 1.08,
        "cooldown": 0.42,
        "count": 5,
        "spread": 0.34,
        "splash": 0.0,
        "ammo": 12,
        "duration": 10.0,
    },
    "rail": {
        "damage": 42,
        "speed": 930,
        "radius": 4.0,
        "ttl": 1.22,
        "cooldown": 0.62,
        "count": 1,
        "spread": 0.0,
        "splash": 0.0,
        "ammo": 7,
        "duration": 11.0,
    },
    "rocket": {
        "damage": 34,
        "speed": 430,
        "radius": 8.0,
        "ttl": 1.85,
        "cooldown": 0.66,
        "count": 1,
        "spread": 0.0,
        "splash": 82.0,
        "ammo": 5,
        "duration": 12.0,
    },
}
ARENA_CONTROL_POINT_SPECS = [
    {"id": "alpha", "x": 1300, "y": 1040, "radius": 148, "label": "A"},
    {"id": "bravo", "x": 2600, "y": 1600, "radius": 164, "label": "B"},
    {"id": "charlie", "x": 3980, "y": 2160, "radius": 148, "label": "C"},
]
ARENA_SPEED_LANES = [
    {
        "id": "north-run",
        "x": 1000,
        "y": 690,
        "w": 1640,
        "h": 64,
        "label": "북측 레인",
        "color": "#42d7ff",
        "boost": 1.18,
    },
    {
        "id": "center-cut",
        "x": 2536,
        "y": 980,
        "w": 72,
        "h": 1240,
        "label": "중앙 레인",
        "color": "#53e2a8",
        "boost": 1.16,
    },
    {
        "id": "south-run",
        "x": 2560,
        "y": 2380,
        "w": 1640,
        "h": 66,
        "label": "남측 레인",
        "color": "#d08cff",
        "boost": 1.18,
    },
]
ARENA_OBSTACLES = [
    {"x": 640, "y": 520, "w": 250, "h": 92},
    {"x": 1520, "y": 920, "w": 204, "h": 110},
    {"x": 2460, "y": 490, "w": 288, "h": 98},
    {"x": 3480, "y": 840, "w": 252, "h": 114},
    {"x": 4320, "y": 1350, "w": 300, "h": 104},
    {"x": 820, "y": 1690, "w": 276, "h": 98},
    {"x": 1980, "y": 1860, "w": 228, "h": 126},
    {"x": 3080, "y": 2240, "w": 306, "h": 92},
    {"x": 4040, "y": 2360, "w": 252, "h": 144},
    {"x": 3660, "y": 500, "w": 142, "h": 264},
    {"x": 1360, "y": 2540, "w": 288, "h": 108},
]
COLORS = [
    "#53e2a8",
    "#48a5ff",
    "#ffbc54",
    "#ff5f6d",
    "#b987ff",
    "#f8f871",
    "#55d6ff",
    "#ff8fd4",
]

FORTRESS_WIDTH = 5200
FORTRESS_HEIGHT = 1080
FORTRESS_GRAVITY = 300
FORTRESS_TICK_RATE = 30
FORTRESS_POWER_MIN = 30
FORTRESS_POWER_MAX = 170
FORTRESS_DEFAULT_POWER = 145
FORTRESS_PROJECTILE_BASE_SPEED = 260
FORTRESS_PROJECTILE_POWER_SCALE = 6.25
FORTRESS_MOVE_BUDGET_MAX = 130
FORTRESS_MOVE_COST = 10
FORTRESS_DEFAULT_WEAPON = "standard"
FORTRESS_WEAPONS: dict[str, dict[str, Any]] = {
    "standard": {
        "name": "표준탄",
        "speed": 1.0,
        "radius": 52,
        "damage": 34,
        "carve": 1.0,
        "color": "#111827",
    },
    "impact": {
        "name": "강타탄",
        "speed": 0.95,
        "radius": 42,
        "damage": 50,
        "carve": 0.82,
        "color": "#ff5f6d",
    },
    "burst": {
        "name": "광역탄",
        "speed": 0.92,
        "radius": 78,
        "damage": 26,
        "carve": 1.05,
        "color": "#69dcff",
    },
    "split": {
        "name": "분열탄",
        "speed": 1.02,
        "radius": 36,
        "damage": 22,
        "carve": 0.68,
        "color": "#b987ff",
        "splitAt": 0.72,
        "childRadius": 30,
        "childDamage": 17,
        "childCarve": 0.56,
    },
    "drill": {
        "name": "굴착탄",
        "speed": 1.05,
        "radius": 48,
        "damage": 30,
        "carve": 1.55,
        "color": "#8b5a2b",
    },
}

DEFENSE_WIDTH = 1536
DEFENSE_HEIGHT = 960
DEFENSE_CELL = 24
DEFENSE_COLUMNS = DEFENSE_WIDTH // DEFENSE_CELL
DEFENSE_ROWS = DEFENSE_HEIGHT // DEFENSE_CELL
DEFENSE_MAX_WAVE = 15
DEFENSE_BASE_HEALTH = 24
DEFENSE_START_RESOURCES = 230
DEFENSE_AUTO_START_SECONDS = 25
DEFENSE_BOSS_WAVES = {5, 10, 15}
DEFENSE_SPEED_OPTIONS = {1, 2, 3}
DEFENSE_DEFAULT_MAP_ID = "classic"
DEFENSE_MAPS: dict[str, dict[str, Any]] = {
    "classic": {
        "name": "기본 우회로",
        "baseHealth": 24,
        "startResources": 230,
        "pathPoints": [(0, 19), (10, 19), (10, 8), (25, 8), (25, 30), (43, 30), (43, 14), (63, 14)],
    },
    "harbor": {
        "name": "항구 지그재그",
        "baseHealth": 26,
        "startResources": 220,
        "pathPoints": [(0, 9), (11, 9), (11, 32), (24, 32), (24, 12), (40, 12), (40, 27), (63, 27)],
    },
    "lava": {
        "name": "용암 협곡",
        "baseHealth": 22,
        "startResources": 250,
        "pathPoints": [(0, 29), (8, 29), (8, 6), (21, 6), (21, 35), (36, 35), (36, 16), (51, 16), (51, 24), (63, 24)],
    },
}
DEFENSE_PATH_POINTS = list(DEFENSE_MAPS[DEFENSE_DEFAULT_MAP_ID]["pathPoints"])
DEFENSE_TOWERS: dict[str, dict[str, Any]] = {
    "basic": {
        "name": "기본탄",
        "cost": 55,
        "range": 150,
        "damage": 20,
        "cooldown": 0.46,
        "color": "#62e6ff",
        "desc": "빠른 단일 공격",
    },
    "slow": {
        "name": "감속",
        "cost": 75,
        "range": 145,
        "damage": 10,
        "cooldown": 0.7,
        "slow": 1.8,
        "color": "#8be66f",
        "desc": "적 이동 속도 감소",
    },
    "blast": {
        "name": "폭발",
        "cost": 100,
        "range": 138,
        "damage": 16,
        "cooldown": 1.08,
        "splash": 64,
        "burn": 2.4,
        "burnDps": 10,
        "color": "#ffba5a",
        "desc": "범위 피해와 화상",
    },
    "sniper": {
        "name": "저격",
        "cost": 125,
        "range": 250,
        "damage": 62,
        "cooldown": 1.55,
        "mark": 2.6,
        "markBonus": 0.3,
        "color": "#c8f7ff",
        "desc": "긴 사거리와 취약 표식",
    },
    "boost": {
        "name": "증폭기",
        "cost": 85,
        "range": 130,
        "damage": 0,
        "cooldown": 9.9,
        "boost": 1.24,
        "color": "#d08cff",
        "desc": "주변 타워 강화",
    },
}
DEFENSE_ENEMY_TYPES: dict[str, dict[str, Any]] = {
    "normal": {
        "name": "일반",
        "health": 44,
        "healthGrowth": 14,
        "speed": 40,
        "speedGrowth": 2.3,
        "reward": 13,
        "rewardGrowth": 3,
        "damage": 1,
        "color": "#ff5f6d",
    },
    "runner": {
        "name": "질주",
        "healthScale": 0.72,
        "speedScale": 1.42,
        "rewardBonus": 2,
        "damage": 1,
        "color": "#ff8b52",
    },
    "tank": {
        "name": "중장갑",
        "healthScale": 1.75,
        "speedScale": 0.72,
        "rewardBonus": 7,
        "damage": 2,
        "color": "#b58cff",
    },
    "shield": {
        "name": "보호막",
        "healthScale": 1.12,
        "speedScale": 0.94,
        "shieldScale": 0.45,
        "rewardBonus": 9,
        "damage": 1,
        "color": "#6fe8ff",
    },
    "boss": {
        "name": "보스",
        "health": 520,
        "healthGrowth": 70,
        "speed": 27,
        "reward": 110,
        "rewardGrowth": 7,
        "damage": 4,
        "color": "#ffd166",
    },
}
DEFENSE_SKILLS: dict[str, dict[str, Any]] = {
    "airstrike": {
        "name": "포격 지원",
        "cost": 70,
        "cooldown": 14.0,
        "radius": 120.0,
        "damage": 185.0,
        "color": "#ffba5a",
        "desc": "전방 적 주변에 범위 피해",
    },
    "freeze": {
        "name": "빙결장",
        "cost": 55,
        "cooldown": 13.0,
        "radius": 130.0,
        "duration": 4.3,
        "color": "#69dcff",
        "desc": "전방 적 주변을 감속",
    },
    "repair": {
        "name": "긴급 수리",
        "cost": 45,
        "cooldown": 16.0,
        "heal": 5,
        "color": "#8be66f",
        "desc": "기지 체력 회복",
    },
}


def defense_cell_center(cell_x: int, cell_y: int) -> tuple[float, float]:
    return ((cell_x + 0.5) * DEFENSE_CELL, (cell_y + 0.5) * DEFENSE_CELL)


def build_defense_path_cells(points: list[tuple[int, int]]) -> set[tuple[int, int]]:
    cells: set[tuple[int, int]] = set()
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        step_x = 0 if x1 == x2 else (1 if x2 > x1 else -1)
        step_y = 0 if y1 == y2 else (1 if y2 > y1 else -1)
        x, y = x1, y1
        cells.add((x, y))
        while (x, y) != (x2, y2):
            x += step_x
            y += step_y
            cells.add((x, y))
    return cells


DEFENSE_PATH_CELLS = build_defense_path_cells(DEFENSE_PATH_POINTS)
DEFENSE_PATH_PIXELS = [defense_cell_center(x, y) for x, y in DEFENSE_PATH_POINTS]

PARTY_WIDTH = 5200
PARTY_HEIGHT = 3200
PARTY_PLAYER_RADIUS = 18
PARTY_SNAKE_TRAIL_POINT_GAP = 8
PARTY_SNAKE_SELF_SAFE_POINTS = 8
PARTY_SNAKE_SPAWN_SAFE_SECONDS = 1.5
PARTY_GAME_TYPES = {"kart", "bomb", "snake", "coin"}
PARTY_GAME_CONFIGS: dict[str, dict[str, Any]] = {
    "kart": {
        "name": "카트 랠리",
        "goal": "체크포인트 3바퀴를 돌며 드리프트, 니트로, 드래프트로 추월하세요.",
        "duration": 240,
        "laps": 3,
        "speed": 360,
        "track": [
            [640, 1640],
            [1120, 760],
            [2280, 440],
            [3960, 720],
            [4640, 1660],
            [3680, 2640],
            [1860, 2820],
            [780, 2280],
        ],
    },
    "bomb": {
        "name": "폭탄 그리드",
        "goal": "폭탄을 설치하고 킥 파워업으로 폭탄을 밀어 상대를 압박하세요.",
        "duration": 180,
        "speed": 245,
    },
    "snake": {
        "name": "스네이크 배틀",
        "goal": "먹이를 모아 길어지고 질주로 상대 꼬리를 잘라 흐름을 뒤집으세요.",
        "duration": 180,
        "speed": 205,
    },
    "coin": {
        "name": "코인 러시",
        "goal": "위험 구역을 피해 콤보를 쌓고 은행 존에서 큰 보너스로 현금화하세요.",
        "duration": 150,
        "speed": 270,
    },
}


def party_clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def party_distance(ax: float, ay: float, bx: float, by: float) -> float:
    return math.hypot(ax - bx, ay - by)


def party_distance_to_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    abx = bx - ax
    aby = by - ay
    length_sq = abx * abx + aby * aby
    if length_sq <= 0:
        return party_distance(px, py, ax, ay)
    ratio = party_clamp(((px - ax) * abx + (py - ay) * aby) / length_sq, 0.0, 1.0)
    return party_distance(px, py, ax + abx * ratio, ay + aby * ratio)


def party_distance_to_polyline(px: float, py: float, points: list[list[int]]) -> float:
    if len(points) < 2:
        return 0.0
    distances: list[float] = []
    pairs = list(zip(points, points[1:])) + [(points[-1], points[0])]
    for start, end in pairs:
        distances.append(
            party_distance_to_segment(
                px,
                py,
                float(start[0]),
                float(start[1]),
                float(end[0]),
                float(end[1]),
            )
        )
    return min(distances)


def party_in_bomb_blast(px: float, py: float, bx: float, by: float, radius: float) -> bool:
    lane = 26.0
    if party_distance(px, py, bx, by) <= 34:
        return True
    horizontal = abs(py - by) <= lane and abs(px - bx) <= radius
    vertical = abs(px - bx) <= lane and abs(py - by) <= radius
    return horizontal or vertical
