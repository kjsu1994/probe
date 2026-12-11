/* Good ETC RPG (Module 2/5): Zones, Enemies, Drop Tables, Shops, 20 Acts, Quests, Trials & Titles */
const ZONES = [
  {
    id: "lumen",
    name: "루멘 마을",
    subtitle: "잔불이 꺼지지 않는 시작의 마을",
    w: 2800,
    h: 1900,
    floor: ["#17324b", "#1b3d55", "#263b4f"],
    accent: "#53e2a8",
    enemies: ["slime", "wolf"],
    npc: [
      { id: "selene", name: "셀린", role: "서약 사제", x: 620, y: 760 },
      {
        id: "doran",
        name: "도란",
        role: "대장장이",
        x: 1080,
        y: 940,
        shop: "forge",
      },
      {
        id: "mira",
        name: "미라",
        role: "물약상",
        x: 1420,
        y: 680,
        shop: "apothecary",
      },
    ],
    portals: [{ to: "greenwood", x: 2520, y: 930, label: "녹음 숲길" }],
  },
  {
    id: "greenwood",
    name: "녹음 숲길",
    subtitle: "오래된 나무와 잊힌 제단",
    w: 3200,
    h: 2200,
    floor: ["#0f2e24", "#174b32", "#233f2f"],
    accent: "#8be66f",
    enemies: ["wolf", "thorn"],
    npc: [
      { id: "rien", name: "리엔", role: "숲 파수꾼", x: 530, y: 640 },
      {
        id: "lya",
        name: "리아",
        role: "순찰 보급관",
        x: 910,
        y: 820,
        shop: "ranger",
      },
    ],
    portals: [
      { to: "lumen", x: 180, y: 1050, label: "루멘 마을" },
      { to: "saltwind", x: 2980, y: 1160, label: "솔트윈드 항구" },
    ],
  },
  {
    id: "saltwind",
    name: "솔트윈드 항구",
    subtitle: "바다 안개와 밀수꾼의 등불",
    w: 3400,
    h: 2100,
    floor: ["#123047", "#14556a", "#263a4d"],
    accent: "#42d7ff",
    enemies: ["raider", "mist"],
    npc: [
      { id: "kael", name: "카엘", role: "선장", x: 760, y: 820 },
      {
        id: "narin",
        name: "나린",
        role: "항구 무기상",
        x: 1120,
        y: 760,
        shop: "harbor",
      },
    ],
    portals: [
      { to: "greenwood", x: 210, y: 1080, label: "녹음 숲길" },
      { to: "embermine", x: 3150, y: 920, label: "잿불 광산" },
    ],
  },
  {
    id: "embermine",
    name: "잿불 광산",
    subtitle: "붉은 광맥과 무너진 승강기",
    w: 3300,
    h: 2300,
    floor: ["#2f201b", "#4a2c23", "#633320"],
    accent: "#ffba5a",
    enemies: ["golem", "raider"],
    npc: [
      { id: "oran", name: "오란", role: "광부장", x: 620, y: 760 },
      {
        id: "bram",
        name: "브람",
        role: "광산 장비상",
        x: 1000,
        y: 980,
        shop: "miner",
      },
    ],
    portals: [
      { to: "saltwind", x: 220, y: 1120, label: "솔트윈드 항구" },
      { to: "snowveil", x: 3030, y: 1620, label: "설휘 고원" },
    ],
  },
  {
    id: "snowveil",
    name: "설휘 고원",
    subtitle: "눈보라 속에 묻힌 왕가의 길",
    w: 3500,
    h: 2300,
    floor: ["#23384f", "#2f5571", "#d7eef7"],
    accent: "#b7ecff",
    enemies: ["wraith", "golem"],
    npc: [
      { id: "iyun", name: "이윤", role: "유배 기사", x: 640, y: 820 },
      {
        id: "sova",
        name: "소바",
        role: "설휘 장인",
        x: 1080,
        y: 860,
        shop: "winter",
      },
    ],
    portals: [
      { to: "embermine", x: 250, y: 1220, label: "잿불 광산" },
      { to: "veilkeep", x: 3200, y: 960, label: "베일 성채" },
    ],
  },
  {
    id: "veilkeep",
    name: "베일 성채",
    subtitle: "침묵하는 왕좌와 닫힌 서고",
    w: 3600,
    h: 2400,
    floor: ["#1a1d33", "#2c3152", "#3b3658"],
    accent: "#d08cff",
    enemies: ["knight", "wraith"],
    npc: [
      { id: "seren", name: "세렌", role: "왕실 기록관", x: 760, y: 760 },
      {
        id: "karel",
        name: "카렐",
        role: "성채 보급관",
        x: 1140,
        y: 920,
        shop: "relic",
      },
    ],
    portals: [
      { to: "snowveil", x: 250, y: 1180, label: "설휘 고원" },
      { to: "eclipse", x: 3340, y: 1320, label: "월식 협곡" },
    ],
  },
  {
    id: "eclipse",
    name: "월식 협곡",
    subtitle: "하늘의 균열이 내려앉은 전장",
    w: 3800,
    h: 2500,
    floor: ["#211525", "#3a1d41", "#4f254a"],
    accent: "#ff5f6d",
    enemies: ["shade", "knight"],
    npc: [
      { id: "avel", name: "아벨", role: "흑월 추적자", x: 820, y: 920 },
      {
        id: "ven",
        name: "벤",
        role: "월식 밀상",
        x: 1180,
        y: 1040,
        shop: "eclipseShop",
      },
    ],
    portals: [
      { to: "veilkeep", x: 260, y: 1260, label: "베일 성채" },
      { to: "origin", x: 3520, y: 1180, label: "기원의 탑" },
    ],
  },
  {
    id: "origin",
    name: "기원의 탑",
    subtitle: "서약이 별빛으로 새겨지는 마지막 문",
    w: 3200,
    h: 2600,
    floor: ["#101827", "#202a45", "#392752"],
    accent: "#f8f871",
    enemies: ["shade", "archon"],
    npc: [
      { id: "noa", name: "노아", role: "잊힌 영웅", x: 620, y: 820 },
      {
        id: "iora",
        name: "이오라",
        role: "기원 장비상",
        x: 980,
        y: 1060,
        shop: "originForge",
      },
    ],
    portals: [
      { to: "eclipse", x: 200, y: 1280, label: "월식 협곡" },
      { to: "duskbazaar", x: 3020, y: 1320, label: "황혼 시장" },
    ],
  },
  {
    id: "duskbazaar",
    name: "황혼 시장",
    subtitle: "닫힌 장막 아래 정보와 검이 거래되는 도시",
    w: 3900,
    h: 2500,
    floor: ["#241b2d", "#3d273d", "#51384a"],
    accent: "#ff9f6e",
    enemies: ["duelist", "raider"],
    npc: [
      { id: "hayan", name: "하얀", role: "시장 정보상", x: 720, y: 820 },
      {
        id: "pavo",
        name: "파보",
        role: "황혼 무기상",
        x: 1160,
        y: 980,
        shop: "bazaar",
      },
    ],
    portals: [
      { to: "origin", x: 240, y: 1260, label: "기원의 탑" },
      { to: "deepgrove", x: 3620, y: 1180, label: "심연 숲" },
    ],
  },
  {
    id: "deepgrove",
    name: "심연 숲",
    subtitle: "나무뿌리가 오래된 죄를 붙잡은 숲",
    w: 4100,
    h: 2700,
    floor: ["#0b241e", "#173525", "#28402b"],
    accent: "#7cff9b",
    enemies: ["stalker", "thorn"],
    npc: [{ id: "maeil", name: "매일", role: "심연 숲지기", x: 680, y: 880 }],
    portals: [
      { to: "duskbazaar", x: 260, y: 1350, label: "황혼 시장" },
      { to: "stormcliff", x: 3820, y: 1420, label: "폭풍 절벽" },
    ],
  },
  {
    id: "stormcliff",
    name: "폭풍 절벽",
    subtitle: "번개와 파도가 전장을 갈라놓는 절벽",
    w: 4200,
    h: 2600,
    floor: ["#10283d", "#1c4d66", "#2f6678"],
    accent: "#69dcff",
    enemies: ["siren", "mist"],
    npc: [
      { id: "rude", name: "루드", role: "절벽 파수꾼", x: 760, y: 900 },
      {
        id: "sella",
        name: "셀라",
        role: "폭풍 보급상",
        x: 1180,
        y: 1040,
        shop: "storm",
      },
    ],
    portals: [
      { to: "deepgrove", x: 260, y: 1280, label: "심연 숲" },
      { to: "obsidianLab", x: 3920, y: 1180, label: "흑요 연구소" },
    ],
  },
  {
    id: "obsidianLab",
    name: "흑요 연구소",
    subtitle: "태엽과 주문이 같은 박자로 울리는 폐쇄 구역",
    w: 4300,
    h: 2800,
    floor: ["#171c24", "#232c38", "#343248"],
    accent: "#b987ff",
    enemies: ["automaton", "alchemist"],
    npc: [{ id: "eden", name: "에덴", role: "추방 연금술사", x: 740, y: 920 }],
    portals: [
      { to: "stormcliff", x: 280, y: 1420, label: "폭풍 절벽" },
      { to: "astralLibrary", x: 3980, y: 1320, label: "성좌 서고" },
    ],
  },
  {
    id: "astralLibrary",
    name: "성좌 서고",
    subtitle: "책장이 별자리처럼 떠다니는 금지 서고",
    w: 4300,
    h: 2900,
    floor: ["#111827", "#232040", "#334155"],
    accent: "#f8f871",
    enemies: ["alchemist", "sentinel"],
    npc: [
      { id: "lias", name: "리아스", role: "성좌 사서", x: 780, y: 940 },
      {
        id: "morden",
        name: "모르덴",
        role: "서고 장비상",
        x: 1240,
        y: 1080,
        shop: "library",
      },
    ],
    portals: [
      { to: "obsidianLab", x: 280, y: 1480, label: "흑요 연구소" },
      { to: "duskcapital", x: 4020, y: 1380, label: "황혼 왕도" },
    ],
  },
  {
    id: "duskcapital",
    name: "황혼 왕도",
    subtitle: "왕관 없는 성벽과 꺼지지 않는 붉은 등",
    w: 4500,
    h: 3000,
    floor: ["#281d2f", "#3f2437", "#56334d"],
    accent: "#ff6d8f",
    enemies: ["sentinel", "duelist"],
    npc: [{ id: "arhan", name: "아르한", role: "왕도 망명자", x: 820, y: 960 }],
    portals: [
      { to: "astralLibrary", x: 300, y: 1540, label: "성좌 서고" },
      { to: "starfallGarden", x: 4180, y: 1460, label: "별비 정원" },
    ],
  },
  {
    id: "starfallGarden",
    name: "별비 정원",
    subtitle: "떨어진 별빛이 꽃잎처럼 쌓인 정원",
    w: 4400,
    h: 3000,
    floor: ["#142035", "#243a52", "#3b4167"],
    accent: "#d8f7ff",
    enemies: ["seraph", "shade"],
    npc: [{ id: "yura", name: "유라", role: "별비 수호자", x: 780, y: 920 }],
    portals: [
      { to: "duskcapital", x: 280, y: 1480, label: "황혼 왕도" },
      { to: "abyssGate", x: 4100, y: 1380, label: "무저갱 관문" },
    ],
  },
  {
    id: "abyssGate",
    name: "무저갱 관문",
    subtitle: "발밑의 그림자가 하늘보다 깊은 관문",
    w: 4600,
    h: 3100,
    floor: ["#0c101c", "#1b1830", "#2c1f3a"],
    accent: "#9f7cff",
    enemies: ["voidbeast", "archon"],
    npc: [{ id: "vahl", name: "바알", role: "관문 감시자", x: 820, y: 980 }],
    portals: [
      { to: "starfallGarden", x: 280, y: 1560, label: "별비 정원" },
      { to: "dawnspire", x: 4280, y: 1500, label: "새벽 첨탑" },
    ],
  },
  {
    id: "dawnspire",
    name: "새벽 첨탑",
    subtitle: "30시간의 서약을 완성해야 열리는 마지막 하늘",
    w: 4200,
    h: 3200,
    floor: ["#101827", "#202a45", "#4b3b6b"],
    accent: "#fff2a6",
    enemies: ["seraph", "voidbeast"],
    npc: [
      { id: "elia", name: "엘리아", role: "새벽의 증인", x: 760, y: 980 },
      {
        id: "solen",
        name: "솔렌",
        role: "최종 보급관",
        x: 1180,
        y: 1120,
        shop: "dawnForge",
      },
    ],
    portals: [{ to: "abyssGate", x: 260, y: 1600, label: "무저갱 관문" }],
  },
];
const zoneMap = Object.fromEntries(ZONES.map((zone) => [zone.id, zone]));

const NPC_BONDS = ZONES.flatMap((zone, zoneIndex) =>
  (zone.npc || []).map((npc, npcIndex) => ({
    id: npc.id,
    name: npc.name,
    role: npc.role,
    zone: zone.id,
    zoneName: zone.name,
    zoneIndex,
    npcIndex,
    shop: Boolean(npc.shop),
    color: npc.shop ? "#ffba5a" : zone.accent,
    material: npcBondMaterial(zoneIndex, npcIndex),
    stats: npcBondStats(npc),
    stories: npcBondStories(npc, zone),
  })),
);

const COMMENDATION_STAGES = [
  {
    key: "trust",
    title: "주민 감사장",
    label: "신뢰",
    required: 34,
    color: "#53e2a8",
    desc: "주민 인연, 지역 안정도, 반복 의뢰가 쌓여 지역 사람들이 서약자의 이름을 기억합니다.",
    stats: (zoneIndex) => ({
      goldGain: 0.006 + zoneIndex * 0.0005,
      shopDiscount: 0.025,
      healingPower: 0.006,
    }),
  },
  {
    key: "defense",
    title: "전선 표창",
    label: "수호",
    required: 68,
    color: "#ffba5a",
    desc: "수호 시험, 현상수배, 도감 전투 기록이 지역 방어선의 실전 경험으로 남습니다.",
    stats: (zoneIndex) => ({
      atk: 1 + Math.floor(zoneIndex / 5),
      def: 1 + Math.floor(zoneIndex / 4),
      damageReduce: 0.004,
    }),
  },
  {
    key: "legacy",
    title: "연대 휘장",
    label: "기록",
    required: 102,
    color: "#d08cff",
    desc: "기억 조각, 지역 연대기, 복원 유물, 균열 기록이 장기 서사 보상으로 묶입니다.",
    stats: (zoneIndex) => ({
      xpGain: 0.008 + zoneIndex * 0.0005,
      dropChance: 0.0025,
      skillDamage: 0.006,
    }),
  },
];

const REGION_COMMENDATIONS = ZONES.flatMap((zone, zoneIndex) =>
  COMMENDATION_STAGES.map((stage, stageIndex) => ({
    id: `${zone.id}_${stage.key}`,
    zone: zone.id,
    zoneIndex,
    stageIndex,
    key: stage.key,
    label: stage.label,
    title: `${zone.name} ${stage.title}`,
    desc: stage.desc,
    required: stage.required,
    color: stage.color,
    stats: stage.stats(zoneIndex),
  })),
);

const MEMORY_FRAGMENT_TEMPLATES = [
  {
    id: "echo",
    label: "잔향",
    px: 0.34,
    py: 0.28,
    title: (zone) => `${zone.name}의 첫 잔향`,
    text: (zone) =>
      `${zone.subtitle}. 이곳에 남은 작은 잔향은 사라진 영웅들이 처음 두려움을 이긴 순간을 비추고 있습니다.`,
  },
  {
    id: "oath",
    label: "서약",
    px: 0.72,
    py: 0.68,
    title: (zone) => `${zone.name}의 숨은 서약`,
    text: (zone) =>
      `${zone.name} 깊은 곳에서 발견한 문장은 이 지역의 균열이 단순한 재앙이 아니라 누군가의 미완성된 맹세였음을 알려줍니다.`,
  },
];

const MEMORY_FRAGMENTS = ZONES.flatMap((zone, zoneIndex) =>
  MEMORY_FRAGMENT_TEMPLATES.map((template, index) => {
    const xBias = ((zoneIndex % 5) - 2) * 34 + index * 28;
    const yBias = (((zoneIndex + index) % 4) - 1.5) * 38;
    return {
      id: `${zone.id}-${template.id}`,
      zone: zone.id,
      label: template.label,
      title: template.title(zone),
      text: template.text(zone),
      x: clamp(Math.round(zone.w * template.px + xBias), 210, zone.w - 210),
      y: clamp(Math.round(zone.h * template.py + yBias), 210, zone.h - 210),
    };
  }),
);

const SECRET_LANDMARK_TEMPLATES = [
  {
    key: "vista",
    label: "전망 표식",
    px: 0.24,
    py: 0.74,
    color: "#48a5ff",
    title: (zone) => `${zone.name} 전선 전망대`,
    text: (zone) =>
      `${zone.name}의 높은 표식에서 ${zone.subtitle}의 균열 흐름과 적의 이동로를 다시 읽었습니다.`,
  },
  {
    key: "cache",
    label: "숨은 보급함",
    px: 0.62,
    py: 0.26,
    color: "#ffba5a",
    title: (zone) => `${zone.name} 유실 보급함`,
    text: (zone) =>
      `${zone.name} 순찰대가 숨겨 둔 보급품을 찾아 장기 사냥에 필요한 재료를 회수했습니다.`,
  },
  {
    key: "inscription",
    label: "영웅 비문",
    px: 0.78,
    py: 0.66,
    color: "#d08cff",
    title: (zone) => `${zone.name} 영웅 비문`,
    text: (zone) =>
      `${zone.name}에 남은 오래된 비문이 이 지역을 지나간 서약자들의 전투 방식을 보여 줍니다.`,
  },
];

const REGION_SECRETS = ZONES.flatMap((zone, zoneIndex) =>
  SECRET_LANDMARK_TEMPLATES.map((template, index) => {
    const seed = (zoneIndex + 5) * (index + 11);
    return {
      id: `${zone.id}_${template.key}`,
      zone: zone.id,
      zoneIndex,
      stageIndex: index,
      key: template.key,
      label: template.label,
      title: template.title(zone),
      text: template.text(zone),
      color: template.color,
      x: clamp(
        Math.round(zone.w * template.px + Math.sin(seed) * 86),
        220,
        zone.w - 220,
      ),
      y: clamp(
        Math.round(zone.h * template.py + Math.cos(seed * 1.3) * 78),
        220,
        zone.h - 220,
      ),
    };
  }),
);

const TREASURE_SITE_TEMPLATES = [
  {
    key: "cache",
    label: "낡은 지도함",
    px: 0.18,
    py: 0.58,
    color: "#f8f871",
    required: 4,
    title: (zone) => `${zone.name} 낡은 지도함`,
    clue: "몬스터가 흘린 지도 조각을 맞추면 오래된 보급함 위치가 드러납니다.",
    text: (zone) =>
      `${zone.name} 순찰대가 전투 중 잃어버린 보급 지도를 복원했습니다. 단순 사냥 기록이 실제 탐색로로 이어집니다.`,
  },
  {
    key: "relic",
    label: "묻힌 장비고",
    px: 0.52,
    py: 0.78,
    color: "#ffba5a",
    required: 8,
    title: (zone) => `${zone.name} 묻힌 장비고`,
    clue: "추가 지도 조각을 모으면 지역 몬스터의 전리품 흔적이 장비고로 이어집니다.",
    text: (zone) =>
      `${zone.name}에 묻힌 장비고에서 이전 서약자들의 무구 흔적을 찾았습니다. 장비 파밍과 지역 이야기가 하나의 목표가 됩니다.`,
  },
  {
    key: "archive",
    label: "비밀 서고문",
    px: 0.77,
    py: 0.35,
    color: "#d08cff",
    required: 13,
    title: (zone) => `${zone.name} 비밀 서고문`,
    clue: "충분한 지도 조각과 전투 기록이 모이면 지역의 숨은 서고문을 열 수 있습니다.",
    text: (zone) =>
      `${zone.name}의 비밀 서고문을 열어 전리품 경로, 주민 기록, 균열 흔적을 한 장의 보물 기록으로 묶었습니다.`,
  },
];

const REGION_TREASURE_SITES = ZONES.flatMap((zone, zoneIndex) =>
  TREASURE_SITE_TEMPLATES.map((template, index) => {
    const seed = (zoneIndex + 9) * (index + 13);
    return {
      id: `${zone.id}_${template.key}`,
      zone: zone.id,
      zoneIndex,
      stageIndex: index,
      key: template.key,
      label: template.label,
      title: template.title(zone),
      clue: template.clue,
      text: template.text(zone),
      color: template.color,
      required: template.required + Math.floor(zoneIndex / 4) + index * 2,
      x: clamp(
        Math.round(zone.w * template.px + Math.sin(seed) * 118),
        240,
        zone.w - 240,
      ),
      y: clamp(
        Math.round(zone.h * template.py + Math.cos(seed * 1.17) * 96),
        240,
        zone.h - 240,
      ),
    };
  }),
);

const NAMED_HUNT_EPITHETS = [
  "잔월의",
  "붉은 갈기의",
  "검은 비늘",
  "잿빛 포효",
  "서리 이빨",
  "황혼 칼날",
  "월식의",
  "별무덤",
  "심연 흔적",
  "새벽 파수",
];

const REGIONAL_NAMED_HUNTS = ZONES.map((zone, zoneIndex) => {
  const target =
    zone.enemies[(zoneIndex + 1) % zone.enemies.length] || zone.enemies[0];
  const epithet = NAMED_HUNT_EPITHETS[zoneIndex % NAMED_HUNT_EPITHETS.length];
  const seed = (zoneIndex + 7) * 19;
  return {
    id: `${zone.id}_named`,
    zone: zone.id,
    zoneIndex,
    target,
    epithet,
    title: `${zone.name} 네임드 강적`,
    color: zone.accent,
    requiredKills: 14 + zoneIndex * 2,
    requiredFragments: Math.min(8 + Math.floor(zoneIndex / 3), 14),
    x: clamp(
      Math.round(zone.w * 0.52 + Math.sin(seed) * 220),
      260,
      zone.w - 260,
    ),
    y: clamp(
      Math.round(zone.h * 0.54 + Math.cos(seed * 1.21) * 190),
      260,
      zone.h - 260,
    ),
    desc: `${zone.subtitle}에 남은 강적입니다. 도감 전투 기록과 지도 조각을 모은 뒤 직접 소환해 장비와 전술을 시험합니다.`,
  };
});

const CAMPFIRE_STYLES = [
  {
    key: "watch",
    label: "감시 야영지",
    color: "#ffba5a",
    stats: { def: 2, damageReduce: 0.018, mpRegen: 0.35 },
    text: (zone) =>
      `${zone.name}의 감시 야영지에서 적의 야간 이동로와 다음 전투의 후퇴선을 정리했습니다.`,
  },
  {
    key: "feast",
    label: "보급 야영지",
    color: "#53e2a8",
    stats: { healingPower: 0.06, vit: 1, xpGain: 0.012 },
    text: (zone) =>
      `${zone.name}의 보급 야영지에서 주민들이 남긴 식량과 약초를 정리해 긴 여정의 체력을 되찾았습니다.`,
  },
  {
    key: "oath",
    label: "서약 야영지",
    color: "#b7ecff",
    stats: { skillDamage: 0.018, wis: 1, goldGain: 0.012 },
    text: (zone) =>
      `${zone.name}의 서약 야영지에서 동료와 지난 장의 의미를 되짚고 다음 서약 전술을 가다듬었습니다.`,
  },
];

const REGIONAL_CAMPSITES = ZONES.map((zone, zoneIndex) => {
  const style = CAMPFIRE_STYLES[zoneIndex % CAMPFIRE_STYLES.length];
  const seed = (zoneIndex + 11) * 23;
  return {
    id: `${zone.id}_camp`,
    zone: zone.id,
    zoneIndex,
    key: style.key,
    label: style.label,
    title: `${zone.name} ${style.label}`,
    color: style.color,
    stats: style.stats,
    text: style.text(zone),
    x: clamp(
      Math.round(zone.w * 0.34 + Math.sin(seed) * 185),
      250,
      zone.w - 250,
    ),
    y: clamp(
      Math.round(zone.h * 0.82 + Math.cos(seed * 1.13) * 130),
      260,
      zone.h - 260,
    ),
  };
});

const PATROL_OPERATION_TYPES = [
  {
    key: "scout",
    label: "정찰 순찰",
    color: "#48a5ff",
    stats: { agi: 1, xpGain: 0.01 },
    text: (zone) =>
      `${zone.name} 외곽을 돌며 숨은 길, 몬스터 이동 흔적, 주민 대피로를 지도에 보탰습니다.`,
  },
  {
    key: "supply",
    label: "보급 순찰",
    color: "#53e2a8",
    stats: { healingPower: 0.025, goldGain: 0.012 },
    text: (zone) =>
      `${zone.name}의 야영지와 채집지를 이어 보급품이 끊기지 않도록 순찰 동선을 정리했습니다.`,
  },
  {
    key: "ward",
    label: "수호 순찰",
    color: "#ffba5a",
    stats: { def: 1, damageReduce: 0.008 },
    text: (zone) =>
      `${zone.name}에 남은 강한 위협과 균열 잔흔을 확인해 다음 수호 작전의 기준선을 세웠습니다.`,
  },
];

const REGIONAL_PATROL_OPERATIONS = ZONES.flatMap((zone, zoneIndex) =>
  PATROL_OPERATION_TYPES.map((type, stageIndex) => ({
    id: `${zone.id}_${type.key}_patrol`,
    zone: zone.id,
    zoneIndex,
    stageIndex,
    key: type.key,
    label: type.label,
    title: `${zone.name} ${type.label}`,
    color: type.color,
    stats: type.stats,
    text: type.text(zone),
  })),
);

const ENEMIES = {
  slime: {
    name: "밤이끼 슬라임",
    hp: 70,
    atk: 9,
    def: 1,
    xp: 18,
    gold: 11,
    color: "#53e2a8",
  },
  wolf: {
    name: "그늘 늑대",
    hp: 105,
    atk: 15,
    def: 2,
    xp: 26,
    gold: 16,
    color: "#8be66f",
  },
  thorn: {
    name: "가시 망령",
    hp: 130,
    atk: 19,
    def: 4,
    xp: 34,
    gold: 22,
    color: "#9cffb4",
  },
  raider: {
    name: "항구 약탈자",
    hp: 165,
    atk: 24,
    def: 5,
    xp: 44,
    gold: 32,
    color: "#ffba5a",
  },
  mist: {
    name: "안개 혼령",
    hp: 150,
    atk: 28,
    def: 3,
    xp: 48,
    gold: 30,
    color: "#42d7ff",
  },
  golem: {
    name: "잿불 골렘",
    hp: 250,
    atk: 34,
    def: 11,
    xp: 66,
    gold: 48,
    color: "#d66b34",
  },
  wraith: {
    name: "설원 망령",
    hp: 220,
    atk: 39,
    def: 7,
    xp: 72,
    gold: 56,
    color: "#b7ecff",
  },
  knight: {
    name: "검은 성채 기사",
    hp: 310,
    atk: 46,
    def: 13,
    xp: 94,
    gold: 72,
    color: "#d08cff",
  },
  shade: {
    name: "월식의 그림자",
    hp: 360,
    atk: 56,
    def: 14,
    xp: 122,
    gold: 95,
    color: "#ff5f6d",
  },
  archon: {
    name: "별을 삼킨 집행자",
    hp: 620,
    atk: 68,
    def: 18,
    xp: 240,
    gold: 180,
    color: "#f8f871",
  },
  stalker: {
    name: "심연 추적자",
    hp: 420,
    atk: 62,
    def: 16,
    xp: 150,
    gold: 110,
    color: "#7cff9b",
  },
  duelist: {
    name: "황혼 결투사",
    hp: 450,
    atk: 70,
    def: 17,
    xp: 170,
    gold: 132,
    color: "#ff9f6e",
  },
  siren: {
    name: "폭풍 세이렌",
    hp: 480,
    atk: 74,
    def: 15,
    xp: 190,
    gold: 145,
    color: "#69dcff",
  },
  automaton: {
    name: "흑요 자동인형",
    hp: 560,
    atk: 78,
    def: 24,
    xp: 220,
    gold: 168,
    color: "#b987ff",
  },
  alchemist: {
    name: "타락 연금술사",
    hp: 520,
    atk: 84,
    def: 19,
    xp: 235,
    gold: 180,
    color: "#d08cff",
  },
  sentinel: {
    name: "성좌 감시자",
    hp: 680,
    atk: 92,
    def: 28,
    xp: 290,
    gold: 220,
    color: "#f8f871",
  },
  seraph: {
    name: "별비 세라프",
    hp: 720,
    atk: 102,
    def: 25,
    xp: 330,
    gold: 245,
    color: "#d8f7ff",
  },
  voidbeast: {
    name: "무저갱 괴수",
    hp: 900,
    atk: 118,
    def: 32,
    xp: 430,
    gold: 310,
    color: "#9f7cff",
  },
};

const MONSTER_EQUIPMENT_DROPS = {
  slime: ["slimeCrown"],
  wolf: ["wolfClaw"],
  thorn: ["thornMantle"],
  raider: ["raiderCutlass"],
  mist: ["mistVeil"],
  golem: ["golemCoreGuard"],
  wraith: ["wraithLantern"],
  knight: ["knightOathblade"],
  shade: ["shadeBand"],
  archon: ["archonHalo"],
  stalker: ["stalkerVeil"],
  duelist: ["duelistRapier"],
  siren: ["sirenPearl"],
  automaton: ["automatonGear"],
  alchemist: ["alchemistBand"],
  sentinel: ["sentinelPlate"],
  seraph: ["seraphFeather"],
  voidbeast: ["voidCrown"],
};

const ARMORY_RECORD_TYPES = [
  {
    key: "catalog",
    label: "전리품 표본",
    color: "#48a5ff",
    stats: { dropChance: 0.001, xpGain: 0.003 },
    text: (zone) =>
      `${zone.name} 몬스터가 남긴 고유 장비 표본을 장비록에 등록했습니다.`,
  },
  {
    key: "mastery",
    label: "전장 운용",
    color: "#ffba5a",
    stats: { atk: 0.45, def: 0.35, damageReduce: 0.0015 },
    text: (zone) =>
      `${zone.name} 고유 장비를 직접 강화하거나 오래 사용해 전장 운용법을 정리했습니다.`,
  },
];

const REGIONAL_ARMORY_RECORDS = ZONES.flatMap((zone, zoneIndex) =>
  ARMORY_RECORD_TYPES.map((type, stageIndex) => ({
    id: `${zone.id}_${type.key}_armory`,
    zone: zone.id,
    zoneIndex,
    stageIndex,
    key: type.key,
    label: type.label,
    title: `${zone.name} ${type.label}`,
    color: type.color,
    stats: type.stats,
    text: type.text(zone),
  })),
);

const MONSTER_RUNE_DROPS = {
  slime: ["mossRune"],
  wolf: ["huntRune"],
  thorn: ["thornRune"],
  raider: ["huntRune"],
  mist: ["tideRune"],
  golem: ["emberRune"],
  wraith: ["frostRune"],
  knight: ["thornRune", "frostRune"],
  shade: ["eclipseRune"],
  archon: ["dawnRune"],
  stalker: ["eclipseRune"],
  duelist: ["huntRune", "emberRune"],
  siren: ["tideRune"],
  automaton: ["emberRune", "frostRune"],
  alchemist: ["tideRune", "eclipseRune"],
  sentinel: ["frostRune", "dawnRune"],
  seraph: ["dawnRune"],
  voidbeast: ["eclipseRune", "dawnRune"],
};

const MONSTER_MATERIAL_DROPS = {
  slime: { item: "guardianThread", chance: 0.36, min: 1, max: 2 },
  wolf: { item: "oathSteel", chance: 0.34, min: 1, max: 2 },
  thorn: { item: "guardianThread", chance: 0.38, min: 1, max: 3 },
  raider: { item: "oathSteel", chance: 0.36, min: 1, max: 3 },
  mist: { item: "starDust", chance: 0.26, min: 1, max: 2 },
  golem: { item: "oathSteel", chance: 0.42, min: 2, max: 4 },
  wraith: { item: "starDust", chance: 0.32, min: 1, max: 3 },
  knight: { item: "guardianThread", chance: 0.34, min: 2, max: 4 },
  shade: { item: "abyssCore", chance: 0.2, min: 1, max: 2 },
  archon: { item: "dawnPrism", chance: 0.16, min: 1, max: 1 },
  stalker: { item: "abyssCore", chance: 0.22, min: 1, max: 2 },
  duelist: { item: "oathSteel", chance: 0.38, min: 2, max: 5 },
  siren: { item: "starDust", chance: 0.38, min: 2, max: 4 },
  automaton: { item: "abyssCore", chance: 0.28, min: 1, max: 3 },
  alchemist: { item: "starDust", chance: 0.42, min: 2, max: 4 },
  sentinel: { item: "dawnPrism", chance: 0.18, min: 1, max: 2 },
  seraph: { item: "dawnPrism", chance: 0.2, min: 1, max: 2 },
  voidbeast: { item: "abyssCore", chance: 0.36, min: 2, max: 4 },
};

const SHOPS = {
  apothecary: [
    "smallPotion",
    "manaDew",
    "fieldRation",
    "greenHerb",
    "oathTonic",
    "starDust",
    "mossRune",
  ],
  forge: [
    "ironBlade",
    "guardCoat",
    "oathThread",
    "moonBlade",
    "runeMail",
    "emberBlade",
    "oathSteel",
    "guardianThread",
  ],
  ranger: [
    "smallPotion",
    "manaDew",
    "rangerSaber",
    "oathThread",
    "guardianThread",
    "huntRune",
    "thornRune",
  ],
  harbor: [
    "smallPotion",
    "tideKelp",
    "wardTea",
    "tideSpear",
    "tideCharm",
    "runeMail",
    "tideRune",
  ],
  miner: [
    "smallPotion",
    "oathTonic",
    "emberPepper",
    "hunterStew",
    "emberBlade",
    "basaltAegis",
    "oathSteel",
    "emberRune",
  ],
  winter: [
    "manaDew",
    "frostLotus",
    "wardTea",
    "silverWard",
    "snowSigil",
    "oathMantle",
    "frostRune",
  ],
  relic: ["moonBlade", "runeMail", "eclipseRing", "silverWard", "eclipseRune"],
  eclipseShop: [
    "oathTonic",
    "sageElixir",
    "riftBloom",
    "starforgedBlade",
    "shadeBand",
    "basaltAegis",
    "eclipseRune",
  ],
  originForge: [
    "oathTonic",
    "starforgedBlade",
    "dawnPlate",
    "dawnRelic",
    "dawnRune",
  ],
  bazaar: ["smallPotion", "manaDew", "rangerSaber", "tideSpear", "oathThread"],
  storm: ["oathTonic", "tideSpear", "silverWard", "sirenPearl"],
  library: [
    "manaDew",
    "sageElixir",
    "alchemistBand",
    "sentinelPlate",
    "dawnPlate",
    "starDust",
    "abyssCore",
    "tideRune",
    "eclipseRune",
  ],
  dawnForge: [
    "oathTonic",
    "dawnBanquet",
    "dawnGinseng",
    "dawnPlate",
    "archonHalo",
    "voidCrown",
    "dawnRelic",
    "abyssCore",
    "dawnPrism",
    "dawnRune",
  ],
};

const ACTS = [
  {
    title: "잔불의 서약",
    zone: "lumen",
    npc: "selene",
    enemy: "slime",
    boss: "wolf",
    collect: "서약 파편",
    line: "사라진 영웅들의 이름이 성소의 불씨에서 하나씩 지워지고 있습니다.",
  },
  {
    title: "숲의 문장",
    zone: "greenwood",
    npc: "rien",
    enemy: "wolf",
    boss: "thorn",
    collect: "녹음 인장",
    line: "숲은 길을 숨기지 않습니다. 다만 준비되지 않은 자에게 침묵할 뿐입니다.",
  },
  {
    title: "항구의 배신",
    zone: "saltwind",
    npc: "kael",
    enemy: "raider",
    boss: "mist",
    collect: "푸른 항로표",
    line: "밤마다 검은 배가 들어옵니다. 선창 아래에는 왕가의 물건이 실려 있었죠.",
  },
  {
    title: "잿불 광맥",
    zone: "embermine",
    npc: "oran",
    enemy: "golem",
    boss: "raider",
    collect: "붉은 광석",
    line: "광산 아래에서 심장처럼 뛰는 소리가 납니다. 사람의 것은 아닙니다.",
  },
  {
    title: "눈 속의 왕명",
    zone: "snowveil",
    npc: "iyun",
    enemy: "wraith",
    boss: "golem",
    collect: "동토의 서신",
    line: "왕은 죽기 전 마지막 명령을 남겼습니다. 그 명령은 아직 끝나지 않았습니다.",
  },
  {
    title: "닫힌 서고",
    zone: "veilkeep",
    npc: "seren",
    enemy: "knight",
    boss: "wraith",
    collect: "금서의 장",
    line: "기록을 믿지 마세요. 승자도, 패자도, 모두가 자신에게 유리한 문장을 남깁니다.",
  },
  {
    title: "월식의 추적자",
    zone: "eclipse",
    npc: "avel",
    enemy: "shade",
    boss: "knight",
    collect: "흑월의 흔적",
    line: "그림자는 빛이 있을 때 태어납니다. 그렇다면 가장 깊은 어둠의 주인은 누구일까요.",
  },
  {
    title: "기원의 계단",
    zone: "origin",
    npc: "noa",
    enemy: "archon",
    boss: "shade",
    collect: "별의 조각",
    line: "네가 찾는 영웅서기는 책이 아니다. 선택을 버티는 사람의 기록이다.",
  },
  {
    title: "무너진 서약",
    zone: "eclipse",
    npc: "avel",
    enemy: "shade",
    boss: "archon",
    collect: "파열된 맹세",
    line: "모든 증거가 한 사람을 가리킵니다. 문제는 그 사람이 이미 죽었다는 겁니다.",
  },
  {
    title: "별의 귀환",
    zone: "origin",
    npc: "noa",
    enemy: "archon",
    boss: "archon",
    collect: "새벽의 룬",
    line: "기원의 탑은 끝이 아니라 더 오래 숨겨진 길의 입구였습니다.",
  },
  {
    title: "황혼의 거래",
    zone: "duskbazaar",
    npc: "hayan",
    enemy: "duelist",
    boss: "raider",
    collect: "암거래 장부",
    line: "황혼 시장에서는 물건보다 기억이 비싸게 팔립니다. 사라진 장부를 되찾아야 합니다.",
  },
  {
    title: "심연 숲의 심장",
    zone: "deepgrove",
    npc: "maeil",
    enemy: "stalker",
    boss: "thorn",
    collect: "검은 씨앗",
    line: "숲의 가장 깊은 뿌리가 살아 있는 사람의 이름을 빨아들이고 있습니다.",
  },
  {
    title: "폭풍 절벽의 노래",
    zone: "stormcliff",
    npc: "rude",
    enemy: "siren",
    boss: "mist",
    collect: "벼락 조각",
    line: "절벽 아래의 노래는 배를 부르는 것이 아니라 영혼을 끌어내리는 신호입니다.",
  },
  {
    title: "흑요 연구소",
    zone: "obsidianLab",
    npc: "eden",
    enemy: "automaton",
    boss: "alchemist",
    collect: "흑요 회로",
    line: "흑요 연구소는 멈춘 줄 알았던 전쟁을 태엽으로 다시 돌리고 있습니다.",
  },
  {
    title: "성좌 서고의 색인",
    zone: "astralLibrary",
    npc: "lias",
    enemy: "alchemist",
    boss: "sentinel",
    collect: "성좌 색인",
    line: "별자리는 하늘의 글자가 아니라 누군가가 고쳐 쓴 운명의 색인입니다.",
  },
  {
    title: "왕관 없는 왕도",
    zone: "duskcapital",
    npc: "arhan",
    enemy: "sentinel",
    boss: "duelist",
    collect: "왕도의 봉인",
    line: "왕도에는 왕이 없지만 명령은 아직 살아 있습니다. 봉인을 깨야 길이 열립니다.",
  },
  {
    title: "별비 정원",
    zone: "starfallGarden",
    npc: "yura",
    enemy: "seraph",
    boss: "shade",
    collect: "별비 꽃잎",
    line: "정원에 내리는 별비는 축복처럼 보이지만, 오래 맞으면 기억을 지웁니다.",
  },
  {
    title: "무저갱 관문",
    zone: "abyssGate",
    npc: "vahl",
    enemy: "voidbeast",
    boss: "archon",
    collect: "공허 열쇠",
    line: "관문은 아래로 열립니다. 내려갈수록 하늘이 멀어지는 이유를 알아내야 합니다.",
  },
  {
    title: "새벽 첨탑",
    zone: "dawnspire",
    npc: "elia",
    enemy: "seraph",
    boss: "voidbeast",
    collect: "새벽의 심장",
    line: "새벽 첨탑은 모든 서약자가 마지막으로 시험받는 하늘의 심장입니다.",
  },
  {
    title: "영웅서기의 완성",
    zone: "dawnspire",
    npc: "elia",
    enemy: "voidbeast",
    boss: "archon",
    collect: "영웅서기 원전",
    line: "마지막 문은 힘으로 열리지 않습니다. 충분히 오래, 충분히 많은 장을 살아낸 서약만이 문장을 완성합니다.",
    final: true,
  },
];

const QUESTS = ACTS.flatMap((act, actIndex) => {
  const rank = actIndex + 1;
  const base = rank * 4;
  return [
    {
      id: `act${rank}_talk`,
      act: rank,
      title: `${act.title}: 첫 단서`,
      zone: act.zone,
      npc: act.npc,
      type: "talk",
      required: 1,
      intro: [act.line, "대화를 끝까지 듣고 다음 목적지를 확인하세요."],
      done: ["좋습니다. 이제 흔적을 따라 움직일 시간입니다."],
      reason: "단서를 들어야 현재 장의 목적과 다음 전장을 알 수 있습니다.",
      reward: { xp: 40 + base * 4, gold: 30 + base },
    },
    {
      id: `act${rank}_hunt`,
      act: rank,
      title: `${act.title}: 길을 여는 전투`,
      zone: act.zone,
      npc: act.npc,
      type: "hunt",
      enemy: act.enemy,
      required: 8 + rank * 2,
      intro: [
        `${ENEMIES[act.enemy].name}들이 길목을 막고 있습니다.`,
        "전장을 정리하면 다음 증언을 들을 수 있습니다.",
      ],
      done: [
        "검의 흔적이 길을 열었습니다. 하지만 더 깊은 곳에서 낯선 기척이 납니다.",
      ],
      reason: "적을 줄이면 NPC가 움직일 수 있고 새 지역의 증언이 열립니다.",
      reward: { xp: 130 + base * 10, gold: 70 + base * 4 },
    },
    {
      id: `act${rank}_collect`,
      act: rank,
      title: `${act.title}: ${act.collect} 회수`,
      zone: act.zone,
      npc: act.npc,
      type: "collect",
      item: act.collect,
      required: 5 + rank,
      intro: [
        `${act.collect}을 모아 서약의 문장을 복원해야 합니다.`,
        "빛나는 잔해는 전장 곳곳에 흩어져 있습니다.",
      ],
      done: ["조각이 맞물리자 오래된 문장이 다시 숨을 쉽니다."],
      reason: "흩어진 물증을 모으면 서약의 문장이 복구되어 결계가 약해집니다.",
      reward: {
        xp: 160 + base * 12,
        gold: 95 + base * 5,
        item: rank % 2 ? "smallPotion" : "manaDew",
      },
    },
    {
      id: `act${rank}_boss`,
      act: rank,
      title: `${act.title}: 결계 파쇄`,
      zone: act.zone,
      npc: act.npc,
      type: "boss",
      enemy: act.boss,
      required: 1,
      minPlaySeconds: act.final ? MIN_FINAL_PLAY_SECONDS : 0,
      intro: act.final
        ? [
            `${formatTime(MIN_FINAL_PLAY_SECONDS)} 이상의 서약 기록과 모든 장의 증거가 새겨져야 마지막 문이 열립니다.`,
            "전투, 탐험, 장비 수집, 지역 해금을 이어가며 충분한 준비가 쌓이면 최종 집행자가 모습을 드러냅니다.",
          ]
        : [
            `${ENEMIES[act.boss].name}이 결계를 지키고 있습니다.`,
            "강한 공격은 피하고, 서약기로 빈틈을 찌르세요.",
          ],
      done: act.final
        ? [
            "별빛이 다시 책장 위에 내려앉습니다.",
            "당신의 이름이 마지막 영웅서기에 새겨졌습니다.",
          ]
        : ["결계가 깨졌습니다. 다음 장의 길이 열렸습니다."],
      reason: act.final
        ? "최종 집행자를 쓰러뜨려 사라진 영웅서기의 마지막 빈 칸을 채워야 합니다."
        : "수호자를 쓰러뜨려 다음 장으로 이어지는 길과 장비 보상을 엽니다.",
      reward: {
        xp: 260 + base * 20,
        gold: 160 + base * 8,
        item: BOSS_REWARDS[rank - 1] || "oathTonic",
      },
      final: act.final,
    },
  ];
});

const ECHO_TRIAL_TIERS = [
  {
    key: "memory",
    name: "기억",
    color: "#48a5ff",
    hp: 1.16,
    atk: 1.07,
    def: 2,
    reward: 1,
    renown: 1,
    desc: "처음 결계를 깼던 보스전을 다시 읽어 전투 감각과 장비 구성을 점검합니다.",
  },
  {
    key: "oath",
    name: "맹세",
    color: "#d08cff",
    hp: 1.58,
    atk: 1.24,
    def: 6,
    reward: 1.35,
    renown: 2,
    desc: "강해진 수호자를 상대하며 서약 전술, 동료, 성소 보정을 함께 시험합니다.",
  },
  {
    key: "rift",
    name: "균열",
    color: "#ffba5a",
    hp: 2.08,
    atk: 1.44,
    def: 10,
    reward: 1.75,
    renown: 3,
    desc: "최고 단계 회상전입니다. 강화 장비와 음식, 각인을 준비해야 안정적으로 돌파할 수 있습니다.",
  },
];

const ECHO_TRIALS = ACTS.flatMap((act, actIndex) => {
  const actNo = actIndex + 1;
  return ECHO_TRIAL_TIERS.map((tier, tierIndex) => ({
    id: `act${actNo}_${tier.key}`,
    act: actNo,
    tier: tier.key,
    tierIndex,
    tierName: tier.name,
    title: `${act.title}: ${tier.name} 회상전`,
    zone: act.zone,
    npc: act.npc,
    boss: act.boss,
    collect: act.collect,
    color: tier.color,
    desc: tier.desc,
    unlock:
      tierIndex === 0
        ? `${actNo}장 보스 클리어`
        : `${act.title}: ${ECHO_TRIAL_TIERS[tierIndex - 1].name} 회상전 클리어`,
  }));
});

const ACT_MASTERY_STAGES = [
  {
    key: "record",
    name: "장의 기록",
    color: "#48a5ff",
    required: 4,
    desc: "메인 장과 기본 기록을 정리해 다음 지역으로 넘어갈 준비를 마칩니다.",
  },
  {
    key: "frontline",
    name: "전선 정리",
    color: "#53e2a8",
    required: 8,
    desc: "지역 탐색, 외전, 시험, 전투 기록을 묶어 장의 남은 위협을 줄입니다.",
  },
  {
    key: "legacy",
    name: "영웅서기 주석",
    color: "#f8f871",
    required: 12,
    desc: "회상전, 유물, 감사장, 균열 기록까지 모아 한 장의 후일담을 완성합니다.",
  },
];

const OATH_CAMPAIGN_STAGES = [
  {
    key: "supply",
    name: "보급 원정",
    color: "#53e2a8",
    desc: "완료한 장의 야영지와 순찰 보급선을 다시 잇고 주민 대피로를 정리합니다.",
    stats: { xpGain: 0.006, goldGain: 0.004, healingPower: 0.004 },
    requirements: [
      {
        key: "main",
        label: "메인 장 완료",
        check: (actNo) => completedActCount() >= actNo,
      },
      {
        key: "mastery",
        label: "영웅서기 장 보상 1개",
        check: (actNo) => claimedActMasteryCount(actNo) >= 1,
      },
      {
        key: "camp",
        label: "지역 야영 기록",
        check: (_actNo, zoneId) => claimedCampsiteCount(zoneId) >= 1,
      },
      {
        key: "patrol",
        label: "지역 순찰 작전",
        check: (_actNo, zoneId) => claimedPatrolOperationCount(zoneId) >= 1,
      },
    ],
  },
  {
    key: "assault",
    name: "강습 원정",
    color: "#ff6b86",
    desc: "강적 토벌, 회상전, 고유 장비 운용 기록을 묶어 해당 장의 전투 원정을 정리합니다.",
    stats: { atk: 0.65, skillDamage: 0.003, dropChance: 0.0008 },
    requirements: [
      {
        key: "mastery",
        label: "영웅서기 장 보상 2개",
        check: (actNo) => claimedActMasteryCount(actNo) >= 2,
      },
      {
        key: "named",
        label: "지역 네임드 강적",
        check: (_actNo, zoneId) => claimedNamedHuntCount(zoneId) >= 1,
      },
      {
        key: "echo",
        label: "해당 장 회상전",
        check: (actNo) =>
          clearedEchoTrialIds().some((id) => id.startsWith(`act${actNo}_`)),
      },
      {
        key: "armory",
        label: "지역 장비록",
        check: (_actNo, zoneId) => claimedArmoryRecordCount(zoneId) >= 1,
      },
    ],
  },
  {
    key: "legacy",
    name: "서사 원정",
    color: "#f8f871",
    desc: "유물, 감사장, 외전, 균열 기록을 이어 최종 장 이후에도 남는 서사를 완성합니다.",
    stats: { def: 0.55, damageReduce: 0.002, mpRegen: 0.035 },
    requirements: [
      {
        key: "mastery",
        label: "영웅서기 장 보상 3개",
        check: (actNo) => claimedActMasteryCount(actNo) >= 3,
      },
      {
        key: "relic",
        label: "지역 유물 복원",
        check: (_actNo, zoneId) => zoneRelicRestoredCount(zoneId) >= 1,
      },
      {
        key: "commendation",
        label: "주민 감사장",
        check: (_actNo, zoneId) => claimedCommendationCount(zoneId) >= 1,
      },
      {
        key: "side",
        label: "지역 외전",
        check: (_actNo, zoneId) => zoneSideStoryClaimedCount(zoneId) >= 1,
      },
      {
        key: "rift",
        label: "지역 균열 기록",
        check: (_actNo, zoneId) => zoneExpeditionCount(zoneId) >= 1,
      },
    ],
  },
];

const OATH_CAMPAIGNS = ACTS.flatMap((act, index) => {
  const actNo = index + 1;
  return OATH_CAMPAIGN_STAGES.map((stage, stageIndex) => ({
    id: `act${actNo}_${stage.key}_campaign`,
    act: actNo,
    zone: act.zone,
    stageIndex,
    key: stage.key,
    name: stage.name,
    color: stage.color,
    title: `${act.title}: ${stage.name}`,
    desc: stage.desc,
    stats: stage.stats,
    collect: act.collect,
    npc: act.npc,
  }));
});

const TACTIC_MANUAL_STAGES = [
  {
    key: "blade",
    name: "검격 교범",
    label: "검격",
    color: "#ffba5a",
    desc: "지역 몬스터의 몸놀림과 고유 장비 운용 기록을 묶어 기본 공격 동선을 정리합니다.",
    stats: { atk: 0.7, basicDamage: 0.003, agi: 0.12 },
    requirements: [
      {
        label: "지역 몬스터 처치",
        target: (tactic) => 24 + tactic.zoneIndex * 3,
        current: (tactic) => zoneBestiaryKills(tactic.zone),
      },
      {
        label: "지역 장비록",
        target: () => 1,
        current: (tactic) => claimedArmoryRecordCount(tactic.zone),
      },
      {
        label: "검격/서약 숙련",
        target: (tactic) => 2 + Math.floor(tactic.zoneIndex / 5),
        current: () =>
          specializationRank("blade") +
          Math.floor((state.player.skillRank || 0) / 2),
      },
    ],
  },
  {
    key: "ward",
    name: "수호 교범",
    label: "수호",
    color: "#53e2a8",
    desc: "지역 방어선, 야영지, 순찰과 수호 시험 기록을 합쳐 피해를 줄이는 진형을 정리합니다.",
    stats: { def: 0.65, damageReduce: 0.002, healingPower: 0.003 },
    requirements: [
      {
        label: "지역 안정도",
        target: (tactic) => 35 + tactic.zoneIndex * 3,
        current: (tactic) => Math.floor(regionStabilityValue(tactic.zone)),
      },
      {
        label: "순찰 또는 야영",
        target: () => 1,
        current: (tactic) =>
          claimedPatrolOperationCount(tactic.zone) +
          claimedCampsiteCount(tactic.zone),
      },
      {
        label: "지역 수호 시험",
        target: () => 1,
        current: (tactic) => claimedRegionTrialCount(tactic.zone),
      },
    ],
  },
  {
    key: "oath",
    name: "서약 교범",
    label: "서약",
    color: "#b7ecff",
    desc: "연대기, 유물, 회상전, 원정 기록을 서약 전술 운용 원리로 다시 엮습니다.",
    stats: { wis: 0.18, skillDamage: 0.003, mpRegen: 0.04 },
    requirements: [
      {
        label: "지역 기록",
        target: () => 3,
        current: (tactic) =>
          zoneChronicleCount(tactic.zone) +
          zoneRelicRestoredCount(tactic.zone) +
          zoneSideStoryClaimedCount(tactic.zone),
      },
      {
        label: "회상전 또는 원정",
        target: () => 1,
        current: (tactic) =>
          clearedEchoTrialCount(tactic.zone) +
          claimedCampaignCount(tactic.zone),
      },
      {
        label: "장 완료",
        target: (tactic) => tactic.act,
        current: () => completedActCount(),
      },
    ],
  },
];

const TACTIC_MANUALS = ZONES.flatMap((zone, zoneIndex) => {
  const act = ACTS.findIndex((entry) => entry.zone === zone.id) + 1 || 1;
  return TACTIC_MANUAL_STAGES.map((stage, stageIndex) => ({
    id: `${zone.id}_${stage.key}_manual`,
    zone: zone.id,
    zoneIndex,
    act,
    key: stage.key,
    stageIndex,
    name: stage.name,
    label: stage.label,
    color: stage.color,
    desc: stage.desc,
    stats: stage.stats,
    requirements: stage.requirements,
    title: `${zone.name} ${stage.name}`,
  }));
});

const OATH_DECISION_PATHS = [
  {
    key: "ward",
    name: "수호 결의",
    color: "#53e2a8",
    motive: "주민과 성소 방어선을 먼저 복구합니다.",
    result: "지역 방어망이 정비되어 장기 생존력이 오릅니다.",
    stats: { def: 0.8, vit: 0.28, damageReduce: 0.002, healingPower: 0.002 },
    item: "guardianThread",
  },
  {
    key: "truth",
    name: "진실 결의",
    color: "#b7ecff",
    motive: "기록을 대조해 영웅서기에 남길 진실을 확정합니다.",
    result: "서고 해석이 깊어져 성장과 서약 전술 운용이 좋아집니다.",
    stats: { wis: 0.36, xpGain: 0.004, skillDamage: 0.002, mpRegen: 0.04 },
    item: "starDust",
  },
  {
    key: "frontier",
    name: "개척 결의",
    color: "#ffba5a",
    motive: "숨은 길과 보급로를 열어 다음 지역 탐험을 앞당깁니다.",
    result: "전리품과 기동 전투에 강해져 장비 수집 루프가 넓어집니다.",
    stats: { atk: 0.55, agi: 0.25, goldGain: 0.003, dropChance: 0.0008 },
    item: "oathSteel",
  },
];

const OATH_DECISIONS = ACTS.map((act, index) => {
  const actNo = index + 1;
  return {
    id: `act${actNo}`,
    act: actNo,
    zone: act.zone,
    title: `${act.title}: 장의 결의`,
    desc: `${zoneMap[act.zone]?.name || "해당 지역"}에서 ${act.collect}을 둘러싼 결정을 남깁니다. 이 선택은 되돌릴 수 없고, 영웅서기 보정으로 누적됩니다.`,
    npc: act.npc,
    line: act.line,
  };
});

const REGION_TRIAL_STAGES = [
  {
    key: "ward",
    name: "수호 시험",
    color: "#53e2a8",
    desc: "지역 안정도와 토벌 기록을 바탕으로 방어선을 완성합니다.",
    metric: "ward",
    material: "guardianThread",
    stats: { def: 0.65, damageReduce: 0.0018 },
  },
  {
    key: "supply",
    name: "보급 시험",
    color: "#ffba5a",
    desc: "지역 채집과 야영 준비를 통해 장기 탐험 보급망을 다집니다.",
    metric: "supply",
    material: "greenHerb",
    stats: { healingPower: 0.004, mpRegen: 0.035, goldGain: 0.002 },
  },
  {
    key: "record",
    name: "기록 시험",
    color: "#b7ecff",
    desc: "기억, 연대기, 외전, 균열 기록을 묶어 지역의 남은 이야기를 정리합니다.",
    metric: "record",
    material: "starDust",
    stats: { xpGain: 0.0035, skillDamage: 0.0025, dropChance: 0.0005 },
  },
];

const REGION_TRIALS = ZONES.flatMap((zone, zoneIndex) =>
  REGION_TRIAL_STAGES.map((stage, stageIndex) => ({
    id: `${zone.id}_${stage.key}`,
    zone: zone.id,
    zoneIndex,
    stageIndex,
    key: stage.key,
    name: stage.name,
    title: `${zone.name}: ${stage.name}`,
    desc: `${zone.subtitle} ${stage.desc}`,
    metric: stage.metric,
    color: stage.color,
    material: stage.material,
    stats: stage.stats,
  })),
);

const REGIONAL_CONTRACTS = Object.fromEntries(
  ZONES.map((zone, index) => {
    const target = zone.enemies[0];
    const rank = index + 1;
    return [
      zone.id,
      {
        zone: zone.id,
        title: `${zone.name} 지역 의뢰`,
        target,
        required: 12 + rank * 3,
        reason: `${zone.name}의 주민들이 ${ENEMIES[target].name} 토벌 증표를 요청했습니다.`,
        reward: {
          xp: 120 + rank * 45,
          gold: 95 + rank * 38,
          renown: 2 + Math.floor(rank / 4),
          item:
            rank > 16
              ? "dawnPrism"
              : rank > 11
                ? "abyssCore"
                : rank > 6
                  ? "starDust"
                  : rank % 2
                    ? "oathSteel"
                    : "guardianThread",
        },
      },
    ];
  }),
);

const CHRONICLE_STAGES = [
  {
    key: "memory",
    name: "기억 회수",
    desc: "지역에 숨겨진 기억 조각을 모두 찾아 서고에 복원합니다.",
    goal: "기억 조각 2개 수집",
    required: 2,
    material: "starDust",
  },
  {
    key: "contract",
    name: "주민 의뢰",
    desc: "지역 주민의 반복 의뢰를 1회 완료해 전선의 안전을 확보합니다.",
    goal: "지역 의뢰 1회 완료",
    required: 1,
    material: "guardianThread",
  },
  {
    key: "rift",
    name: "균열 기록",
    desc: "지역 균열 던전을 끝까지 돌파해 수호자 기록을 남깁니다.",
    goal: "지역 균열 1회 정복",
    required: 1,
    material: "abyssCore",
  },
  {
    key: "stability",
    name: "안정화",
    desc: "퀘스트, 사건, 던전, 의뢰를 엮어 지역 안정도를 회복합니다.",
    goal: "지역 안정도 60 달성",
    required: 60,
    material: "dawnPrism",
  },
];

const REGIONAL_CHRONICLES = ZONES.flatMap((zone, zoneIndex) =>
  CHRONICLE_STAGES.map((stage, stageIndex) => ({
    id: `${zone.id}_${stage.key}`,
    zone: zone.id,
    zoneIndex,
    stageIndex,
    key: stage.key,
    title: `${zone.name}: ${stage.name}`,
    goal: stage.goal,
    required: stage.required,
    material: stage.material,
    desc: `${zone.subtitle} ${stage.desc}`,
  })),
);

const SIDE_STORY_STAGES = [
  {
    key: "witness",
    name: "주민의 이름",
    metric: "bond",
    goal: "해당 지역 NPC 인연",
    material: "guardianThread",
    color: "#53e2a8",
  },
  {
    key: "supply",
    name: "야영 보급로",
    metric: "preparation",
    goal: "해당 지역 채집과 연금 준비",
    material: "greenHerb",
    color: "#ffba5a",
  },
  {
    key: "shadow",
    name: "남은 그림자",
    metric: "zoneKills",
    goal: "해당 지역 몬스터 도감 처치",
    material: "oathSteel",
    color: "#ff5f6d",
  },
  {
    key: "afterrift",
    name: "균열 후일담",
    metric: "records",
    goal: "해당 지역 기억/연대기/균열 기록",
    material: "abyssCore",
    color: "#d08cff",
  },
];

const SIDE_STORIES = ZONES.flatMap((zone, zoneIndex) =>
  SIDE_STORY_STAGES.map((stage, stageIndex) => ({
    id: `${zone.id}_${stage.key}`,
    zone: zone.id,
    zoneIndex,
    stageIndex,
    key: stage.key,
    metric: stage.metric,
    title: `${zone.name}: ${stage.name}`,
    goal: stage.goal,
    material: stage.material,
    color: stage.color,
    desc: `${zone.subtitle}에서 ${stage.goal}을 해결해 메인 서약 뒤에 남은 사람들의 후일담을 기록합니다.`,
  })),
);

const REGION_RELIC_STAGES = [
  {
    key: "memory",
    name: "기억 성물",
    goal: "기억 조각과 지역 안정도",
    metric: "memory",
    material: "guardianThread",
    color: "#48a5ff",
    stats: { xpGain: 0.004, wis: 0.5 },
    desc: "흩어진 기억 조각을 지역 성물에 묶어, 지나간 장의 이야기를 다시 읽을 수 있게 합니다.",
  },
  {
    key: "ward",
    name: "수호 표장",
    goal: "외전, 시험, 의뢰 기록",
    metric: "ward",
    material: "oathSteel",
    color: "#53e2a8",
    stats: { def: 0.7, damageReduce: 0.0025 },
    desc: "주민 후일담과 수호 시험을 표장에 새겨, 지역을 지킨 기록을 전투 보정으로 남깁니다.",
  },
  {
    key: "rift",
    name: "균열 성핵",
    goal: "연대기, 균열, 수배 기록",
    metric: "rift",
    material: "abyssCore",
    color: "#d08cff",
    stats: { atk: 0.55, skillDamage: 0.0025, dropChance: 0.0008 },
    desc: "균열과 수배 표적의 흔적을 성핵에 봉인해, 장비 파밍과 서약 전술 운용에 힘을 더합니다.",
  },
];

const REGION_RELICS = ZONES.flatMap((zone, zoneIndex) =>
  REGION_RELIC_STAGES.map((stage, stageIndex) => ({
    id: `${zone.id}_${stage.key}`,
    zone: zone.id,
    zoneIndex,
    stageIndex,
    key: stage.key,
    metric: stage.metric,
    title: `${zone.name}: ${stage.name}`,
    goal: stage.goal,
    material: stage.material,
    color: stage.color,
    stats: stage.stats,
    desc: `${zone.subtitle} ${stage.desc}`,
  })),
);

const BESTIARY_MILESTONES = [10, 30, 75, 150];

const BESTIARY_RESEARCH_STAGES = [
  {
    kills: 10,
    name: "조우 기록",
    desc: "출몰 위치와 기본 움직임을 기록해 초반 대응이 빨라집니다.",
  },
  {
    kills: 30,
    name: "습성 해석",
    desc: "공격 전조와 약한 방어 자세를 알아내 받는 피해를 줄입니다.",
  },
  {
    kills: 75,
    name: "약점 기록",
    desc: "약점 부위와 전리품 흔적을 정리해 고유 장비 탐색이 쉬워집니다.",
  },
  {
    kills: 150,
    name: "생태 완성",
    desc: "정예와 보스 개체의 변형까지 정리해 사냥 보상이 안정됩니다.",
  },
];

const HUNT_PLAN_TYPES = {
  research: {
    name: "생태 조사",
    label: "도감 연구",
    color: "#48a5ff",
    desc: "연구가 덜 된 몬스터를 골라 도감 단계와 전투 보정을 함께 밀어 올립니다.",
  },
  trophy: {
    name: "전리품 추적",
    label: "고유 장비",
    color: "#ffba5a",
    desc: "고유 장비와 각인을 노릴 표적을 정하고 실제 사냥 루프를 짧은 목표로 묶습니다.",
  },
  stability: {
    name: "전선 안정화",
    label: "지역 안정도",
    color: "#53e2a8",
    desc: "현재 전선의 위협 몬스터를 정리해 지역 안정도와 명성을 같이 회복합니다.",
  },
};

const OATH_SPECIALIZATIONS = {
  blade: {
    name: "검격",
    desc: "기본 공격, 연격, 근접 처치 보상이 강해지는 전투형 전문화입니다.",
    color: "#ffba5a",
  },
  ward: {
    name: "수호",
    desc: "받는 피해, 회피 후 안정성, 보스전 버티기가 강해지는 방어형 전문화입니다.",
    color: "#53e2a8",
  },
  surge: {
    name: "서약",
    desc: "서약기 피해, MP 회복, 스킬 재사용 흐름이 강해지는 마력형 전문화입니다.",
    color: "#d08cff",
  },
};

const EXPEDITION_MODIFIERS = [
  {
    id: "ember",
    name: "잿불 균열",
    desc: "적 공격력이 오르지만 장비 강화 재료 보상이 늘어납니다.",
    enemyAtk: 1.12,
    reward: 1.25,
    color: "#ffba5a",
  },
  {
    id: "frost",
    name: "설휘 균열",
    desc: "적 체력이 오르지만 보스 처치 보상이 늘어납니다.",
    enemyHp: 1.18,
    reward: 1.18,
    color: "#b7ecff",
  },
  {
    id: "eclipse",
    name: "월식 균열",
    desc: "적 수가 빠르게 늘지만 고유 장비 드롭 기대값이 조금 오릅니다.",
    spawn: 1.25,
    drop: 0.025,
    color: "#d08cff",
  },
  {
    id: "dawn",
    name: "새벽 균열",
    desc: "난이도는 표준이지만 경험치와 명성 보상이 안정적입니다.",
    reward: 1.12,
    renown: 1,
    color: "#f8f871",
  },
];

const EXPEDITION_NODE_TYPES = [
  {
    kind: "cache",
    label: "보급",
    title: "균열 보급함",
    desc: "강화 재료와 골드를 얻습니다.",
    color: "#f8f871",
  },
  {
    kind: "shrine",
    label: "성소",
    title: "회복 성소",
    desc: "HP/MP를 회복하고 짧은 보호 시간을 얻습니다.",
    color: "#53e2a8",
  },
  {
    kind: "lore",
    label: "기록",
    title: "오래된 서약 기록",
    desc: "경험치와 명성을 얻고 여정 기록에 단서를 남깁니다.",
    color: "#48a5ff",
  },
  {
    kind: "seal",
    label: "봉인",
    title: "약화 봉인석",
    desc: "현재 층의 수호자 소환 진행도를 앞당깁니다.",
    color: "#d08cff",
  },
];

const ELITE_AFFIXES = [
  {
    id: "iron",
    name: "철갑",
    desc: "체력과 방어가 높아 오래 버티지만 보상이 좋습니다.",
    color: "#a8bdd5",
    hp: 1.38,
    atk: 1.06,
    def: 7,
    speed: 0.84,
    reward: 1.25,
    drop: 0.01,
  },
  {
    id: "blood",
    name: "흡혈",
    desc: "근접 공격이 적중하면 체력을 회복합니다.",
    color: "#ff5f6d",
    hp: 1.18,
    atk: 1.18,
    speed: 1.02,
    reward: 1.28,
    leech: 0.032,
  },
  {
    id: "storm",
    name: "폭풍",
    desc: "이동과 특수 공격 흐름이 빨라 회피 타이밍을 흔듭니다.",
    color: "#48a5ff",
    hp: 1.12,
    atk: 1.12,
    speed: 1.22,
    specialCd: 0.72,
    reward: 1.32,
  },
  {
    id: "rift",
    name: "균열",
    desc: "균열 기운으로 공격력이 높고 특수 패턴이 자주 나옵니다.",
    color: "#d08cff",
    hp: 1.26,
    atk: 1.26,
    speed: 1.04,
    specialCd: 0.82,
    reward: 1.38,
    drop: 0.014,
  },
  {
    id: "gold",
    name: "황금",
    desc: "전투력은 크게 오르지 않지만 골드와 장비 기대값이 높습니다.",
    color: "#f8f871",
    hp: 1.1,
    atk: 1.04,
    speed: 0.96,
    reward: 1.16,
    gold: 1.85,
    drop: 0.018,
  },
];

const WORLD_EVENT_TYPES = [
  {
    kind: "elite",
    label: "정예",
    title: "지역 정예 추적",
    desc: "지역에 나타난 강화 몬스터를 처치하면 명성과 장비 보상이 오릅니다.",
    color: "#ff5f6d",
    duration: 260,
    targetKills: 5,
    reward: { xp: 360, gold: 240, renown: 2 },
  },
  {
    kind: "breach",
    label: "잔재",
    title: "균열 잔재 정화",
    desc: "균열에 물든 몬스터를 처치해 지역 결계를 안정시킵니다.",
    color: "#d08cff",
    duration: 240,
    targetKills: 7,
    reward: { xp: 420, gold: 180, renown: 2 },
  },
  {
    kind: "cache",
    label: "보급",
    title: "유실 보급품 회수",
    desc: "필드에 떨어진 보급품을 찾아 강화 재료와 골드를 회수합니다.",
    color: "#f8f871",
    duration: 190,
    reward: { xp: 130, gold: 330, renown: 1 },
    interactive: true,
  },
  {
    kind: "sanctuary",
    label: "성역",
    title: "서약 성역 복구",
    desc: "무너진 성역을 복구하면 회복, 보호막, 성장 보상을 얻습니다.",
    color: "#53e2a8",
    duration: 210,
    reward: { xp: 260, gold: 120, renown: 1 },
    interactive: true,
  },
];

const SANCTUARY_FACILITIES = [
  {
    id: "archive",
    name: "기록관",
    color: "#f8f871",
    material: "starDust",
    baseGold: 520,
    baseMaterial: 2,
    stats: { xpGain: 0.025, wis: 1 },
    growth: { xpGain: 0.012, wis: 0.45 },
    desc: "완료한 장과 균열 기록을 정리해 경험치와 지혜 보정을 올립니다.",
  },
  {
    id: "forge",
    name: "서약 대장간",
    color: "#ffba5a",
    material: "oathSteel",
    baseGold: 640,
    baseMaterial: 4,
    stats: { atk: 3, dropChance: 0.003 },
    growth: { atk: 1.4, dropChance: 0.001 },
    desc: "전장 장비를 재단해 공격력과 장비 획득률을 높입니다.",
  },
  {
    id: "wardens",
    name: "수호 병영",
    color: "#48a5ff",
    material: "guardianThread",
    baseGold: 610,
    baseMaterial: 4,
    stats: { def: 3, damageReduce: 0.018 },
    growth: { def: 1.25, damageReduce: 0.005 },
    desc: "수호 결계를 보강해 방어와 피해 감소를 올립니다.",
  },
  {
    id: "garden",
    name: "성역 약초원",
    color: "#53e2a8",
    material: "starDust",
    baseGold: 560,
    baseMaterial: 3,
    stats: { vit: 1, mpRegen: 0.25, healingPower: 0.06 },
    growth: { vit: 0.5, mpRegen: 0.08, healingPower: 0.018 },
    desc: "물약과 성역 회복술을 개선해 생존 지속력을 높입니다.",
  },
  {
    id: "riftgate",
    name: "균열 관측문",
    color: "#d08cff",
    material: "abyssCore",
    baseGold: 980,
    baseMaterial: 2,
    stats: { goldGain: 0.025, skillDamage: 0.025 },
    growth: { goldGain: 0.012, skillDamage: 0.01 },
    desc: "균열 흐름을 관측해 골드와 서약 전술 피해를 올립니다.",
  },
  {
    id: "dawnaltar",
    name: "새벽 제단",
    color: "#eef6ff",
    material: "dawnPrism",
    baseGold: 1600,
    baseMaterial: 1,
    stats: { str: 1, vit: 1, wis: 1, agi: 1 },
    growth: { str: 0.35, vit: 0.35, wis: 0.35, agi: 0.35 },
    desc: "후반 지역의 새벽 결정을 봉헌해 모든 기본 능력치를 올립니다.",
  },
];

const GEAR_LOADOUT_SLOTS = [
  {
    id: "hunt",
    name: "사냥",
    desc: "경험치와 드롭률 장비를 빠르게 꺼내 쓰는 프리셋입니다.",
  },
  {
    id: "guard",
    name: "수호",
    desc: "보스전과 균열 생존용 방어 장비를 저장합니다.",
  },
  {
    id: "explore",
    name: "탐험",
    desc: "채집, 의뢰, 지역 정리용 균형 장비를 저장합니다.",
  },
];

const GEAR_COLLECTION_TIERS = [
  {
    count: 6,
    stats: { atk: 1, def: 1, dropChance: 0.002 },
    text: "공격 +1, 방어 +1, 장비 드롭률 +0.2%",
  },
  {
    count: 12,
    stats: { atk: 2, def: 2, xpGain: 0.008, goldGain: 0.008 },
    text: "공격 +2, 방어 +2, 경험치/골드 +0.8%",
  },
  {
    count: 20,
    stats: { str: 1, vit: 1, wis: 1, agi: 1, dropChance: 0.003 },
    text: "기본 능력 +1, 장비 드롭률 +0.3%",
  },
  {
    count: 32,
    stats: { atk: 3, def: 3, skillDamage: 0.018, basicDamage: 0.018 },
    text: "공격/방어 +3, 기본/서약 전술 피해 +1.8%",
  },
  {
    count: 45,
    stats: { xpGain: 0.018, goldGain: 0.018, dropChance: 0.005 },
    text: "경험치/골드 +1.8%, 장비 드롭률 +0.5%",
  },
];

const OATH_TITLES = [
  {
    id: "green_oath",
    name: "초록숲의 서약자",
    color: "#53e2a8",
    desc: "초반 장을 돌파해 루멘과 초록숲의 서약을 잇습니다.",
    requirement: "메인 퀘스트 8개 완료",
    stats: { vit: 1, def: 2 },
    condition: () => state.questIndex >= 8,
  },
  {
    id: "hunter_50",
    name: "전장 사냥꾼",
    color: "#ffba5a",
    desc: "필드 전투에 익숙해진 서약자에게 주어지는 칭호입니다.",
    requirement: "몬스터 50마리 처치",
    stats: { atk: 3 },
    condition: () => totalBestiaryKills() >= 50,
  },
  {
    id: "hunter_250",
    name: "백전의 추적자",
    color: "#ff5f6d",
    desc: "수많은 전투 기록을 남긴 추적자 칭호입니다.",
    requirement: "몬스터 250마리 처치",
    stats: { atk: 6, xpGain: 0.025 },
    condition: () => totalBestiaryKills() >= 250,
  },
  {
    id: "bestiary_keeper",
    name: "도감 관리인",
    color: "#48a5ff",
    desc: "다양한 몬스터의 습성과 드롭 정보를 기록했습니다.",
    requirement: "도감에 10종 기록",
    stats: { dropChance: 0.006, wis: 1 },
    condition: () => knownBestiaryTypes() >= 10,
  },
  {
    id: "monster_ecologist",
    name: "생태 연구자",
    color: "#53e2a8",
    desc: "몬스터별 습성 연구를 쌓아 전투 판단과 전리품 추적을 정리했습니다.",
    requirement: "몬스터 연구 단계 총합 24",
    stats: { basicDamage: 0.025, damageReduce: 0.02, dropChance: 0.006 },
    condition: () => totalBestiaryResearchTier() >= 24,
  },
  {
    id: "apex_ecologist",
    name: "대륙 생태학자",
    color: "#ffffff",
    desc: "대륙 전역의 몬스터 생태를 완성해 장기 전투 지식을 남겼습니다.",
    requirement: "몬스터 연구 단계 총합 54",
    stats: { atk: 4, def: 4, xpGain: 0.025, dropChance: 0.01 },
    condition: () => totalBestiaryResearchTier() >= 54,
  },
  {
    id: "elite_hunter",
    name: "정예 추적자",
    color: "#ff5f6d",
    desc: "속성 정예 몬스터를 상대하며 전투 변수를 읽는 법을 익혔습니다.",
    requirement: "정예 몬스터 25마리 처치",
    stats: { atk: 4, def: 3, dropChance: 0.006 },
    condition: () => totalEliteKills() >= 25,
  },
  {
    id: "bounty_tracker",
    name: "현상수배 추적자",
    color: "#ffba5a",
    desc: "지역별 위험 표적을 꾸준히 추적한 서약자 칭호입니다.",
    requirement: "현상수배 8회 완료",
    stats: { atk: 4, goldGain: 0.025, dropChance: 0.006 },
    condition: () => totalBountyClaims() >= 8,
  },
  {
    id: "wanted_breaker",
    name: "수배 파쇄자",
    color: "#f8f871",
    desc: "여러 지역의 고단계 표적을 꺾어 전선의 흐름을 바꿨습니다.",
    requirement: "현상수배 최고 단계 10",
    stats: { atk: 6, def: 4, skillDamage: 0.035 },
    condition: () => maxBountyTier() >= 10,
  },
  {
    id: "named_slayer",
    name: "강적 토벌자",
    color: "#ff5f6d",
    desc: "지역마다 숨어 있던 네임드 강적을 찾아 장비와 전술로 제압했습니다.",
    requirement: "네임드 강적 8마리 토벌",
    stats: { atk: 4, def: 3, dropChance: 0.006, skillDamage: 0.018 },
    condition: () => claimedNamedHuntCount() >= 8,
  },
  {
    id: "continent_slayer",
    name: "대륙 강적 사냥꾼",
    color: "#ffffff",
    desc: "대륙 전역의 위험한 이름들을 서고에 토벌 기록으로 남겼습니다.",
    requirement: "네임드 강적 16마리 토벌",
    stats: { atk: 6, def: 5, xpGain: 0.025, dropChance: 0.01 },
    condition: () => claimedNamedHuntCount() >= 16,
  },
  {
    id: "camp_wayfarer",
    name: "야영 순례자",
    color: "#53e2a8",
    desc: "전투 사이 지역 야영지를 찾아 보급로와 동료 대화를 기록했습니다.",
    requirement: "야영지 8곳 휴식",
    stats: { healingPower: 0.04, xpGain: 0.018, mpRegen: 0.25 },
    condition: () => claimedCampsiteCount() >= 8,
  },
  {
    id: "continent_camper",
    name: "대륙 야영대장",
    color: "#ffffff",
    desc: "대륙 전역의 야영지를 정리해 긴 여정의 보급과 전술 휴식을 완성했습니다.",
    requirement: "야영지 16곳 휴식",
    stats: { def: 4, wis: 2, damageReduce: 0.018, skillDamage: 0.02 },
    condition: () => claimedCampsiteCount() >= 16,
  },
  {
    id: "patrol_commander",
    name: "전선 순찰대장",
    color: "#48a5ff",
    desc: "지역별 정찰, 보급, 수호 순찰을 묶어 전선의 빈틈을 줄였습니다.",
    requirement: "순찰 작전 15개 완료",
    stats: { agi: 2, xpGain: 0.02, dropChance: 0.005 },
    condition: () => claimedPatrolOperationCount() >= 15,
  },
  {
    id: "continent_patrol_commander",
    name: "대륙 순찰사령관",
    color: "#ffffff",
    desc: "대륙 전역의 순찰 기록을 서고에 남겨 긴 여정의 안전망을 완성했습니다.",
    requirement: "순찰 작전 42개 완료",
    stats: { atk: 4, def: 4, goldGain: 0.025, damageReduce: 0.018 },
    condition: () => claimedPatrolOperationCount() >= 42,
  },
  {
    id: "armory_curator",
    name: "장비록 관리인",
    color: "#48a5ff",
    desc: "몬스터 고유 장비를 수집하고 장비록에 전리품 표본을 정리했습니다.",
    requirement: "지역 장비록 14개 완료",
    stats: { dropChance: 0.007, xpGain: 0.02, atk: 2 },
    condition: () => claimedArmoryRecordCount() >= 14,
  },
  {
    id: "continent_armory_master",
    name: "대륙 장비감정가",
    color: "#ffffff",
    desc: "대륙 전역의 고유 장비를 운용 기록까지 남겨 장비 파밍을 장기 목표로 완성했습니다.",
    requirement: "지역 장비록 30개 완료",
    stats: { atk: 5, def: 4, dropChance: 0.012, skillDamage: 0.025 },
    condition: () => claimedArmoryRecordCount() >= 30,
  },
  {
    id: "campaign_leader",
    name: "서약 원정대장",
    color: "#ffba5a",
    desc: "완료한 장의 보급, 강습, 서사 기록을 다시 묶어 후반 원정을 이끌었습니다.",
    requirement: "서약 원정 18개 완료",
    stats: { atk: 4, def: 3, xpGain: 0.025, goldGain: 0.018 },
    condition: () => claimedCampaignCount() >= 18,
  },
  {
    id: "continent_campaigner",
    name: "대륙 원정 총사령관",
    color: "#ffffff",
    desc: "대륙 대부분의 장을 원정 기록으로 다시 정리해 긴 여정의 후일담을 완성했습니다.",
    requirement: "서약 원정 48개 완료",
    stats: { atk: 6, def: 6, dropChance: 0.012, damageReduce: 0.024 },
    condition: () => claimedCampaignCount() >= 48,
  },
  {
    id: "tactic_instructor",
    name: "전술 교관",
    color: "#b7ecff",
    desc: "지역 전투 기록을 검격, 수호, 서약 교범으로 정리해 다음 전장에 전수했습니다.",
    requirement: "전술 교범 18개 정리",
    stats: { atk: 3, def: 3, basicDamage: 0.018, skillDamage: 0.018 },
    condition: () => claimedTacticManualCount() >= 18,
  },
  {
    id: "continent_tactician",
    name: "대륙 전술가",
    color: "#ffffff",
    desc: "대륙 전역의 교범을 정리해 장비, 기록, 방어선, 회상전 준비를 하나의 전술 체계로 만들었습니다.",
    requirement: "전술 교범 42개 정리",
    stats: { atk: 5, def: 5, damageReduce: 0.018, mpRegen: 0.35 },
    condition: () => claimedTacticManualCount() >= 42,
  },
  {
    id: "oath_hunt_planner",
    name: "서약 사냥 설계자",
    color: "#48a5ff",
    desc: "도감, 전리품, 지역 안정화 목표를 직접 골라 장기 사냥 흐름을 설계했습니다.",
    requirement: "서약 사냥 계획 12회 완료",
    stats: { atk: 3, xpGain: 0.02, dropChance: 0.006 },
    condition: () => totalHuntPlanClaims() >= 12,
  },
  {
    id: "field_harvester",
    name: "들길 채집가",
    color: "#53e2a8",
    desc: "사냥 사이에 지역 재료를 살펴 장기 여정의 준비 루프를 만들었습니다.",
    requirement: "채집 25회 완료",
    stats: { healingPower: 0.04, xpGain: 0.015 },
    condition: () => totalForageHarvests() >= 25,
  },
  {
    id: "oath_alchemist",
    name: "서약 연금술사",
    color: "#d08cff",
    desc: "채집 재료를 전투 준비식과 영약으로 바꾸는 법을 익혔습니다.",
    requirement: "연금/요리 12회 제작",
    stats: { mpRegen: 0.7, dropChance: 0.005, goldGain: 0.02 },
    condition: () => totalAlchemyBrews() >= 12,
  },
  {
    id: "side_story_scribe",
    name: "외전 기록자",
    color: "#48a5ff",
    desc: "메인 서약 밖에 남은 주민, 보급로, 그림자, 균열의 후일담을 기록했습니다.",
    requirement: "외전 기록 12개 완료",
    stats: { xpGain: 0.025, wis: 2, goldGain: 0.015 },
    condition: () => claimedSideStoryCount() >= 12,
  },
  {
    id: "regional_epilogue_keeper",
    name: "지역 후일담 보관자",
    color: "#f8f871",
    desc: "여러 지역의 메인 장 이후 이야기를 이어 장기 여정의 목적을 넓혔습니다.",
    requirement: "외전 기록 32개 완료",
    stats: { atk: 4, def: 4, dropChance: 0.01, healingPower: 0.04 },
    condition: () => claimedSideStoryCount() >= 32,
  },
  {
    id: "relic_restorer",
    name: "유물 복원가",
    color: "#48a5ff",
    desc: "지역의 기억, 수호, 균열 기록을 유물로 복원해 지나간 장을 다시 의미 있는 목표로 만들었습니다.",
    requirement: "지역 유물 15개 복원",
    stats: { xpGain: 0.025, def: 2, dropChance: 0.006 },
    condition: () => restoredRelicCount() >= 15,
  },
  {
    id: "continent_relic_keeper",
    name: "대륙 유물 관리자",
    color: "#ffffff",
    desc: "대륙 전역의 복원 유물을 관리해 오래된 지역의 이야기와 전투 보정을 함께 완성했습니다.",
    requirement: "지역 유물 36개 복원",
    stats: { atk: 4, def: 4, xpGain: 0.03, goldGain: 0.03 },
    condition: () => restoredRelicCount() >= 36,
  },
  {
    id: "field_cartographer",
    name: "전선 지도 제작자",
    color: "#48a5ff",
    desc: "필드의 전망대, 보급함, 비문을 찾아 전선 지도를 넓힌 서약자입니다.",
    requirement: "지역 탐색 표식 18개 조사",
    stats: { xpGain: 0.02, agi: 1, dropChance: 0.005 },
    condition: () => discoveredSecretCount() >= 18,
  },
  {
    id: "continent_cartographer",
    name: "대륙 지도 완성자",
    color: "#ffffff",
    desc: "대륙 전역의 숨은 표식을 정리해 오래된 지역에도 다시 갈 이유를 만들었습니다.",
    requirement: "지역 탐색 표식 42개 조사",
    stats: { atk: 3, def: 3, goldGain: 0.025, skillDamage: 0.025 },
    condition: () => discoveredSecretCount() >= 42,
  },
  {
    id: "treasure_seeker",
    name: "보물지도 추적자",
    color: "#ffba5a",
    desc: "몬스터가 흘린 지도 조각을 필드 발굴과 장비 보상으로 이어 낸 서약자입니다.",
    requirement: "보물지도 12개 발굴",
    stats: { goldGain: 0.025, dropChance: 0.006, agi: 1 },
    condition: () => claimedTreasureCount() >= 12,
  },
  {
    id: "continent_treasure_keeper",
    name: "대륙 보물 관리자",
    color: "#ffffff",
    desc: "지역 전리품, 숨은 장비고, 비밀 서고문을 대륙 규모로 정리했습니다.",
    requirement: "보물지도 36개 발굴",
    stats: { atk: 4, def: 4, goldGain: 0.03, dropChance: 0.01 },
    condition: () => claimedTreasureCount() >= 36,
  },
  {
    id: "village_patron",
    name: "마을의 후원자",
    color: "#53e2a8",
    desc: "여러 지역에서 주민 감사장을 받아 전선 뒤편의 삶까지 챙긴 서약자입니다.",
    requirement: "주민 감사장 18개 수령",
    stats: { goldGain: 0.025, healingPower: 0.035, shopDiscount: 0.02 },
    condition: () => claimedCommendationCount() >= 18,
  },
  {
    id: "continent_patron",
    name: "대륙의 은인",
    color: "#ffffff",
    desc: "대륙 곳곳의 감사장과 표창을 모아 사냥, 기록, 상점 루프를 장기 목표로 묶었습니다.",
    requirement: "주민 감사장 40개 수령",
    stats: { atk: 4, def: 4, xpGain: 0.025, dropChance: 0.008 },
    condition: () => claimedCommendationCount() >= 40,
  },
  {
    id: "region_trial_guard",
    name: "지역 수호 시험관",
    color: "#53e2a8",
    desc: "해금된 지역을 다시 돌아보며 수호, 보급, 기록 시험을 수행했습니다.",
    requirement: "지역 수호 시험 12개 완료",
    stats: { def: 4, healingPower: 0.035, xpGain: 0.02 },
    condition: () => claimedRegionTrialCount() >= 12,
  },
  {
    id: "continent_warden",
    name: "대륙 수호자",
    color: "#ffffff",
    desc: "여러 지역의 남은 위협과 보급, 기록을 끝까지 정리한 칭호입니다.",
    requirement: "지역 수호 시험 36개 완료",
    stats: { atk: 5, def: 5, dropChance: 0.012, skillDamage: 0.025 },
    condition: () => claimedRegionTrialCount() >= 36,
  },
  {
    id: "oath_decider",
    name: "결의를 남긴 자",
    color: "#b7ecff",
    desc: "각 장의 결말을 전투 보정과 서고 기록으로 남긴 서약자 칭호입니다.",
    requirement: "서약 결의 8개 선택",
    stats: { wis: 1, xpGain: 0.02, skillDamage: 0.02 },
    condition: () => totalOathDecisionCount() >= 8,
  },
  {
    id: "council_architect",
    name: "연대기 설계자",
    color: "#ffffff",
    desc: "여러 장의 후속 결정을 엮어 자신만의 영웅서기 방향을 완성했습니다.",
    requirement: "서약 결의 18개 선택",
    stats: { atk: 4, def: 4, dropChance: 0.008, goldGain: 0.02 },
    condition: () => totalOathDecisionCount() >= 18,
  },
  {
    id: "chapter_scribe",
    name: "장의 편찬자",
    color: "#b7ecff",
    desc: "메인 장, 지역 기록, 탐색, 전투 후일담을 한 장씩 정리한 서약자입니다.",
    requirement: "영웅서기 장 완성 보상 18개 수령",
    stats: { xpGain: 0.025, wis: 1, goldGain: 0.018 },
    condition: () => claimedActMasteryCount() >= 18,
  },
  {
    id: "heroic_editor",
    name: "영웅서기 편집자",
    color: "#ffffff",
    desc: "대륙의 여러 장을 완성도 목표로 묶어 긴 여정의 의미를 정리했습니다.",
    requirement: "영웅서기 장 완성 보상 48개 수령",
    stats: { atk: 4, def: 4, dropChance: 0.01, skillDamage: 0.028 },
    condition: () => claimedActMasteryCount() >= 48,
  },
  {
    id: "trusted_names",
    name: "이름을 기억하는 자",
    color: "#53e2a8",
    desc: "여러 지역 NPC와 신뢰를 쌓아 전선의 이야기를 넓혔습니다.",
    requirement: "NPC 인연 단계 합계 15",
    stats: { xpGain: 0.025, goldGain: 0.02, wis: 1 },
    condition: () => totalNpcBondLevel() >= 15,
  },
  {
    id: "oath_diplomat",
    name: "서약 외교관",
    color: "#f8f871",
    desc: "완성된 인연들이 지역들을 하나의 연대기로 이어 줍니다.",
    requirement: "NPC 인연 5단계 4명",
    stats: { atk: 4, def: 4, healingPower: 0.035, dropChance: 0.008 },
    condition: () => completedNpcBondCount() >= 4,
  },
  {
    id: "memory_reader",
    name: "기억을 읽는 자",
    color: "#b7ecff",
    desc: "잊힌 지역 기록을 충분히 모아 서약의 빈칸을 메웠습니다.",
    requirement: "기억 조각 12개 수집",
    stats: { xpGain: 0.025, wis: 2 },
    condition: () => collectedMemoryCount() >= 12,
  },
  {
    id: "memory_archivist",
    name: "연대기 복원가",
    color: "#ffffff",
    desc: "대륙 전역의 기억 조각을 모아 서약의 원문에 가까워졌습니다.",
    requirement: "기억 조각 28개 수집",
    stats: { skillDamage: 0.035, goldGain: 0.025 },
    condition: () => collectedMemoryCount() >= 28,
  },
  {
    id: "rift_delver",
    name: "균열 탐험가",
    color: "#d08cff",
    desc: "여러 지역의 균열을 정복한 탐험가 칭호입니다.",
    requirement: "균열 정복 기록 3개",
    stats: { skillDamage: 0.035, mpRegen: 0.25 },
    condition: () => (state.expeditionLog || []).length >= 3,
  },
  {
    id: "echo_challenger",
    name: "회상을 넘는 자",
    color: "#48a5ff",
    desc: "완료한 장의 보스전을 다시 마주해 장비와 전술 숙련을 증명했습니다.",
    requirement: "서약 회상전 12개 클리어",
    stats: { atk: 3, def: 3, skillDamage: 0.022, xpGain: 0.018 },
    condition: () => clearedEchoTrialCount() >= 12,
  },
  {
    id: "echo_conqueror",
    name: "서약 회상 정복자",
    color: "#ffffff",
    desc: "대륙의 주요 보스 회상을 단계별로 돌파해 장기 전투 준비를 완성했습니다.",
    requirement: "서약 회상전 45개 클리어",
    stats: { atk: 5, def: 5, dropChance: 0.01, skillDamage: 0.035 },
    condition: () => clearedEchoTrialCount() >= 45,
  },
  {
    id: "sanctuary_builder",
    name: "성소 재건자",
    color: "#eef6ff",
    desc: "무너진 성소를 실질적으로 복구해 장기 성장 기반을 세웠습니다.",
    requirement: "성소 재건 합계 8단계",
    stats: { goldGain: 0.035, healingPower: 0.05 },
    condition: () => sanctuaryTotalLevel() >= 8,
  },
  {
    id: "companion_bond",
    name: "동료의 맹세",
    color: "#f8f871",
    desc: "서약 동료와 충분한 전투 경험을 나눈 칭호입니다.",
    requirement: "동료 1명 Lv.8 달성",
    stats: { mpRegen: 0.35, damageReduce: 0.015 },
    condition: () =>
      Object.values(state.companions || {}).some(
        (entry) => (entry.level || 1) >= 8,
      ),
  },
  {
    id: "companion_story_keeper",
    name: "동료담 기록자",
    color: "#b7ecff",
    desc: "동료별 임무를 수행해 각자의 이야기를 전투 보정으로 남겼습니다.",
    requirement: "동료 임무 6개 완료",
    stats: { xpGain: 0.025, healingPower: 0.025, wis: 1 },
    condition: () => claimedCompanionMissionCount() >= 6,
  },
  {
    id: "oath_party_legend",
    name: "서약 파티의 전설",
    color: "#ffffff",
    desc: "모든 동료의 장기 임무를 대부분 완수한 서약 파티 칭호입니다.",
    requirement: "동료 임무 15개 완료",
    stats: { atk: 5, def: 5, dropChance: 0.01, skillDamage: 0.03 },
    condition: () => claimedCompanionMissionCount() >= 15,
  },
  {
    id: "set_collector",
    name: "세트 수집가",
    color: "#42d7ff",
    desc: "여러 계열 장비를 모아 빌드 전환 기반을 마련했습니다.",
    requirement: "세트 장비 8종 보유",
    stats: { dropChance: 0.008, goldGain: 0.02 },
    condition: () => ownedSetItemCount() >= 8,
  },
  {
    id: "gear_curator",
    name: "무구 보관관",
    color: "#b7ecff",
    desc: "다양한 장비를 모아 상황별 장비 전환의 토대를 마련했습니다.",
    requirement: "장비 20종 보유",
    stats: { atk: 3, def: 3, dropChance: 0.006 },
    condition: () => ownedGearCount() >= 20,
  },
  {
    id: "relic_collector",
    name: "성유물 수집가",
    color: "#ffffff",
    desc: "영웅과 전설 장비를 충분히 보관해 장기 파밍의 결실을 남겼습니다.",
    requirement: "영웅/전설 장비 12종 보유",
    stats: { xpGain: 0.025, goldGain: 0.025, skillDamage: 0.025 },
    condition: () =>
      ownedGearRarityCount("epic") + ownedGearRarityCount("legend") >= 12,
  },
  {
    id: "salvage_smith",
    name: "분해 장인",
    color: "#ffba5a",
    desc: "남는 장비를 분해해 다음 강화와 제작 재료로 되돌리는 법을 익혔습니다.",
    requirement: "장비 20개 분해",
    stats: { goldGain: 0.02, dropChance: 0.006 },
    condition: () => salvagedGearCount() >= 20,
  },
  {
    id: "rune_initiate",
    name: "각인 입문자",
    color: "#53e2a8",
    desc: "몬스터와 상점에서 얻은 각인으로 장비 운용 폭을 넓혔습니다.",
    requirement: "각인 3종 보유",
    stats: { wis: 1, dropChance: 0.006 },
    condition: () => ownedRuneCount() >= 3,
  },
  {
    id: "rune_weaver",
    name: "각인 직조자",
    color: "#d08cff",
    desc: "세 개의 각인을 동시에 엮어 전투 방식을 완성했습니다.",
    requirement: "각인 3개 동시 장착",
    stats: { skillDamage: 0.04, mpRegen: 0.25 },
    condition: () => equippedRuneIds().length >= 3,
  },
  {
    id: "regional_chronicler",
    name: "지역 연대기 작가",
    color: "#b7ecff",
    desc: "여러 지역의 기억, 의뢰, 균열, 안정화 기록을 엮었습니다.",
    requirement: "지역 연대기 16개 완료",
    stats: { xpGain: 0.03, goldGain: 0.03 },
    condition: () => claimedChronicleCount() >= 16,
  },
  {
    id: "oath_cartographer",
    name: "서약 지도 제작자",
    color: "#ffffff",
    desc: "대륙 곳곳의 지역 서사를 직접 복원한 장기 탐험가 칭호입니다.",
    requirement: "지역 연대기 44개 완료",
    stats: { atk: 4, def: 4, dropChance: 0.01 },
    condition: () => claimedChronicleCount() >= 44,
  },
  {
    id: "legendary_keeper",
    name: "전설 보관자",
    color: "#f8f871",
    desc: "전설 장비를 보유한 서약자에게 주어지는 칭호입니다.",
    requirement: "전설 장비 1개 보유",
    stats: { atk: 5, def: 4 },
    condition: () => ownedLegendaryEquipmentCount() >= 1,
  },
  {
    id: "gear_bond",
    name: "장비와 맺은 맹세",
    color: "#ffba5a",
    desc: "하나의 장비를 오래 사용해 손에 익힌 서약자 칭호입니다.",
    requirement: "장비 숙련 Lv.6 달성",
    stats: { atk: 3, def: 3, xpGain: 0.02 },
    condition: () => maxGearMasteryLevel() >= 6,
  },
  {
    id: "arsenal_master",
    name: "무구의 계승자",
    color: "#ffffff",
    desc: "여러 장비를 오래 다루며 장비 운용의 폭을 넓혔습니다.",
    requirement: "장비 숙련 총합 24 달성",
    stats: { atk: 5, def: 5, skillDamage: 0.03 },
    condition: () => totalGearMasteryLevel() >= 24,
  },
  {
    id: "oathsmith_apprentice",
    name: "서약공 견습장인",
    color: "#ffba5a",
    desc: "몬스터 재료와 지역 기록을 장비 제작으로 연결한 장인 칭호입니다.",
    requirement: "공방 제작 3회 완료",
    stats: { atk: 3, dropChance: 0.008, goldGain: 0.02 },
    condition: () => craftedRecipeCount() >= 3,
  },
  {
    id: "oathsmith_master",
    name: "서약공 명장",
    color: "#f8f871",
    desc: "전설 제작식을 완성해 장비 성장의 또 다른 축을 세웠습니다.",
    requirement: "전설 제작 장비 2종 완성",
    stats: { atk: 6, def: 6, basicDamage: 0.035, skillDamage: 0.035 },
    condition: () => craftedLegendaryRecipeCount() >= 2,
  },
  {
    id: "chronicle_witness",
    name: "연대기의 증인",
    color: "#ffffff",
    desc: "장시간 여정과 주요 장을 함께 쌓아 올린 최종권 칭호입니다.",
    requirement: "30시간 기록과 주요 장 완료",
    stats: { str: 2, vit: 2, wis: 2, agi: 2, skillDamage: 0.045 },
    condition: () =>
      state.playSeconds >= MIN_FINAL_PLAY_SECONDS && state.questIndex >= 79,
  },
];

const keys = new Set();
const pointer = { x: 0, y: 0, down: false };
const camera = { x: 0, y: 0, scale: 1 };
let lastFrame = performance.now();
let lastSaveAt = 0;
let toastTimer = 0;
let attackFlash = 0;
let modalMode = "";
let speechBubble = null;
let state = null;
