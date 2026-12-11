/* Good ETC RPG (Module 3/5): Progression, Save/Load, Equipment, Combat AI & World Simulation */
function xpForLevel(level) {
  return Math.floor(100 + level * level * 48);
}

function npcBondMaterial(zoneIndex, npcIndex = 0) {
  if (zoneIndex >= 14) return "dawnPrism";
  if (zoneIndex >= 9) return "abyssCore";
  if (zoneIndex >= 5) return "starDust";
  return npcIndex % 2 ? "guardianThread" : "oathSteel";
}

function npcBondStats(npc) {
  const role = `${npc.role || ""} ${npc.name || ""}`;
  if (/사제|수호자|약초|증인|성소/.test(role)) {
    return { healingPower: 0.012, mpRegen: 0.08, vit: 0.25 };
  }
  if (/대장|무기|장비|장인|보급|상|광부|단조/.test(role)) {
    return { atk: 0.75, goldGain: 0.006, dropChance: 0.0015 };
  }
  if (/기록|사서|정보|영웅|연금|서고/.test(role)) {
    return { xpGain: 0.007, wis: 0.35, skillDamage: 0.004 };
  }
  if (/기사|방패|감시|파수|추적|정찰|사냥|선장|망명/.test(role)) {
    return { def: 0.75, damageReduce: 0.004, agi: 0.25 };
  }
  return { xpGain: 0.004, goldGain: 0.004, def: 0.35 };
}

function npcBondStories(npc, zone) {
  return [
    `${npc.name}은 ${zone.name}의 ${npc.role}로서, ${zone.subtitle}에 남은 첫 단서를 조심스럽게 건넵니다.`,
    `${npc.name}과 전선의 물자를 나누며 ${zone.name} 주민들이 균열 이후 어떻게 버텼는지 들었습니다.`,
    `${npc.name}은 오래 숨겨 둔 지역 기록을 보여 주며 다음 전투에서 주의할 적의 습성을 알려 줍니다.`,
    `${zone.name}의 신뢰가 깊어지자 ${npc.name}은 서약자의 이름을 지역 방어 명단에 올렸습니다.`,
    `${npc.name}과의 인연이 완성되어 ${zone.name}의 작은 이야기가 서약의 연대기에 함께 묶였습니다.`,
  ];
}

function initialContracts() {
  return Object.fromEntries(
    Object.entries(REGIONAL_CONTRACTS).map(([zoneId, contract]) => [
      zoneId,
      {
        target: contract.target,
        progress: 0,
        claimed: false,
        tier: 1,
      },
    ]),
  );
}

function initialBounties() {
  return Object.fromEntries(
    ZONES.map((zone) => [
      zone.id,
      {
        target: bountyTarget(zone.id, 1),
        progress: 0,
        tier: 1,
        claimed: 0,
      },
    ]),
  );
}

function initialHuntPlans() {
  return { active: null, completed: 0 };
}

const REGION_STABILITY_THRESHOLDS = [25, 60, 100];

function initialRegionStability() {
  return Object.fromEntries(
    ZONES.map((zone) => [zone.id, { points: 0, claimed: [] }]),
  );
}

function initialCommendations() {
  return { claimed: [] };
}

function initialCompanions() {
  return Object.fromEntries(
    COMPANIONS.map((companion) => [
      companion.id,
      {
        unlocked: companion.unlockQuest === 0,
        level: 1,
        xp: 0,
        cooldown: 0,
      },
    ]),
  );
}

function initialCompanionMissions() {
  return { claimed: [] };
}

function initialSanctuary() {
  return Object.fromEntries(
    SANCTUARY_FACILITIES.map((facility) => [facility.id, 0]),
  );
}

function initialTitles() {
  return { unlocked: ["green_oath"], equipped: "green_oath" };
}

function initialMemories() {
  return { collected: [], rewards: [] };
}

function initialDiscoveries() {
  return { claimed: [] };
}

function initialEchoTrials() {
  return { active: null, cleared: [] };
}

function initialActMasteries() {
  return { claimed: [] };
}

function initialCampaigns() {
  return { claimed: [] };
}

function initialTactics() {
  return { claimed: [] };
}

function initialNamedHunts() {
  return { active: null, claimed: [] };
}

function initialCampsites() {
  return { claimed: [] };
}

function initialPatrols() {
  return { claimed: [] };
}

function initialArmory() {
  return { claimed: [] };
}

function initialTreasures() {
  return { fragments: {}, claimed: [] };
}

function initialChronicles() {
  return { claimed: [] };
}

function initialRelics() {
  return { claimed: [] };
}

function initialSideStories() {
  return { claimed: [] };
}

function initialRegionTrials() {
  return { claimed: [] };
}

function initialOathDecisions() {
  return { choices: {} };
}

function initialCrafting() {
  return { crafted: [] };
}

function initialAlchemy() {
  return { brewed: 0, recipes: {} };
}

function initialGathering() {
  return { harvested: 0, nodes: {}, zones: {} };
}

function initialNpcBonds() {
  return Object.fromEntries(
    NPC_BONDS.map((bond) => [bond.id, { level: 0, gifts: 0 }]),
  );
}

function oathDecisionEntry() {
  if (!state.decisions) state.decisions = initialOathDecisions();
  if (!state.decisions.choices || typeof state.decisions.choices !== "object")
    state.decisions.choices = {};
  return state.decisions;
}

function completedActCount() {
  if (state?.completed) return ACTS.length;
  return clamp(Math.floor(Number(state?.questIndex || 0) / 4), 0, ACTS.length);
}

function actMasteryId(actNo, stageKey) {
  return `act${actNo}_${stageKey}`;
}

function parseActMasteryId(id) {
  const match = String(id || "").match(/^act(\d+)_(\w+)$/);
  if (!match) return null;
  const actNo = Number(match[1]);
  const stage = ACT_MASTERY_STAGES.find((item) => item.key === match[2]);
  if (!stage || !ACTS[actNo - 1]) return null;
  return { actNo, stage };
}

function validActMasteryId(id) {
  return Boolean(parseActMasteryId(id));
}

function actMasteryClaimedIds() {
  if (!state.actMasteries) state.actMasteries = initialActMasteries();
  state.actMasteries.claimed = Array.isArray(state.actMasteries.claimed)
    ? [...new Set(state.actMasteries.claimed)].filter(validActMasteryId)
    : [];
  return state.actMasteries.claimed;
}

function claimedActMasteryCount(actNo = 0) {
  const claimed = new Set(actMasteryClaimedIds());
  return ACTS.reduce((sum, _act, index) => {
    const currentActNo = index + 1;
    if (actNo && currentActNo !== actNo) return sum;
    return (
      sum +
      ACT_MASTERY_STAGES.filter((stage) =>
        claimed.has(actMasteryId(currentActNo, stage.key)),
      ).length
    );
  }, 0);
}

function actMasteryTaskStatus(actNo) {
  const act = ACTS[actNo - 1];
  if (!act) return [];
  const zoneId = act.zone;
  const actEchoCount = clearedEchoTrialIds().filter((id) =>
    id.startsWith(`act${actNo}_`),
  ).length;
  return [
    {
      key: "main",
      label: "메인 장 보스 클리어",
      done: completedActCount() >= actNo,
    },
    {
      key: "decision",
      label: "장의 결의 선택",
      done: Boolean(oathDecisionEntry().choices?.[`act${actNo}`]),
    },
    {
      key: "memory",
      label: "지역 기억 조각",
      done: zoneMemoryCount(zoneId) >= 1,
    },
    {
      key: "secret",
      label: "지역 탐색 표식",
      done: zoneSecretDiscoveryCount(zoneId) >= 1,
    },
    {
      key: "treasure",
      label: "지역 보물지도",
      done: claimedTreasureCount(zoneId) >= 1,
    },
    {
      key: "named",
      label: "지역 네임드 강적",
      done: claimedNamedHuntCount(zoneId) >= 1,
    },
    {
      key: "camp",
      label: "지역 야영 기록",
      done: claimedCampsiteCount(zoneId) >= 1,
    },
    {
      key: "patrol",
      label: "지역 순찰 작전",
      done: claimedPatrolOperationCount(zoneId) >= 1,
    },
    {
      key: "armory",
      label: "지역 장비록",
      done: claimedArmoryRecordCount(zoneId) >= 1,
    },
    {
      key: "chronicle",
      label: "지역 연대기",
      done: zoneChronicleCount(zoneId) >= 1,
    },
    {
      key: "side",
      label: "지역 외전",
      done: zoneSideStoryClaimedCount(zoneId) >= 1,
    },
    {
      key: "trial",
      label: "지역 수호 시험",
      done: claimedRegionTrialCount(zoneId) >= 1,
    },
    {
      key: "relic",
      label: "지역 유물 복원",
      done: zoneRelicRestoredCount(zoneId) >= 1,
    },
    {
      key: "echo",
      label: "해당 장 회상전",
      done: actEchoCount >= 1,
    },
    {
      key: "commendation",
      label: "주민 감사장",
      done: claimedCommendationCount(zoneId) >= 1,
    },
    {
      key: "expedition",
      label: "지역 균열 기록",
      done: zoneExpeditionCount(zoneId) >= 1,
    },
    {
      key: "contract",
      label: "지역 의뢰",
      done: zoneContractClaims(zoneId) >= 1,
    },
    {
      key: "bounty",
      label: "지역 수배",
      done: zoneBountyClaims(zoneId) >= 1,
    },
    {
      key: "bestiary",
      label: "지역 도감 25킬",
      done: zoneBestiaryKills(zoneId) >= 25,
    },
  ];
}

function actMasteryProgress(actNo, stage) {
  const tasks = actMasteryTaskStatus(actNo);
  const current = tasks.filter((task) => task.done).length;
  return {
    current: Math.min(current, stage.required),
    required: stage.required,
    ready: current >= stage.required,
    tasks,
  };
}

function actMasteryMaterial(actNo, stageIndex) {
  if (stageIndex >= 2) {
    if (actNo >= 15) return "dawnPrism";
    if (actNo >= 9) return "abyssCore";
    return "starDust";
  }
  if (stageIndex === 1) {
    if (actNo >= 12) return "abyssCore";
    if (actNo >= 6) return "starDust";
    return "oathSteel";
  }
  if (actNo >= 14) return "dawnGinseng";
  if (actNo >= 8) return "riftBloom";
  if (actNo >= 4) return "guardianThread";
  return "greenHerb";
}

function actMasteryReward(actNo, stage) {
  const stageIndex = ACT_MASTERY_STAGES.findIndex(
    (item) => item.key === stage.key,
  );
  const material = actMasteryMaterial(actNo, stageIndex);
  return {
    xp: 220 + actNo * 90 + stageIndex * 260,
    gold: 140 + actNo * 58 + stageIndex * 180,
    renown: 1 + stageIndex,
    item: material,
    itemCount: Math.max(1, Math.ceil(actNo / 7)) + stageIndex,
  };
}

function claimActMastery(id) {
  const parsed = parseActMasteryId(id);
  if (!parsed) return;
  const { actNo, stage } = parsed;
  const claimed = actMasteryClaimedIds();
  const masteryId = actMasteryId(actNo, stage.key);
  if (claimed.includes(masteryId))
    return toast("이미 받은 영웅서기 장 보상입니다.");
  const progress = actMasteryProgress(actNo, stage);
  if (!progress.ready) return toast(`${stage.name} 조건이 아직 부족합니다.`);
  const act = ACTS[actNo - 1];
  const reward = actMasteryReward(actNo, stage);
  claimed.push(masteryId);
  giveReward(reward);
  addRegionStability(act.zone, 2 + stage.required, "actMastery");
  addJournalEntry({
    title: `영웅서기: ${act.title} ${stage.name}`,
    done: [
      `${act.title}의 ${stage.name}을 완성해 메인 기록, 지역 후일담, 탐색과 전투 기록을 한 장으로 묶었습니다.`,
      `완성 보상으로 ${rewardText(reward)}을 얻었습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${act.title} ${stage.name} 보상 수령`);
  openJournal();
}

function campaignSpec(id) {
  return OATH_CAMPAIGNS.find((campaign) => campaign.id === id) || null;
}

function validCampaignId(id) {
  return Boolean(campaignSpec(id));
}

function campaignClaimedIds() {
  if (!state.campaigns) state.campaigns = initialCampaigns();
  state.campaigns.claimed = Array.isArray(state.campaigns.claimed)
    ? [...new Set(state.campaigns.claimed)].filter(validCampaignId)
    : [];
  return state.campaigns.claimed;
}

function claimedCampaignCount(scope = "") {
  const claimed = new Set(campaignClaimedIds());
  return OATH_CAMPAIGNS.filter((campaign) => {
    if (scope && campaign.zone !== scope && campaign.act !== scope)
      return false;
    return claimed.has(campaign.id);
  }).length;
}

function campaignStageSpec(campaign) {
  return (
    OATH_CAMPAIGN_STAGES.find((stage) => stage.key === campaign?.key) || null
  );
}

function campaignProgress(campaign) {
  const stage = campaignStageSpec(campaign);
  const actNo = campaign?.act || 1;
  const zoneId = campaign?.zone || "";
  const tasks = stage
    ? stage.requirements.map((task) => ({
        key: task.key,
        label: task.label,
        done: Boolean(task.check(actNo, zoneId)),
      }))
    : [];
  const current = tasks.filter((task) => task.done).length;
  return {
    current,
    required: tasks.length,
    ready: tasks.length > 0 && current >= tasks.length,
    tasks,
  };
}

function campaignRewardItem(campaign) {
  const actNo = campaign?.act || 1;
  if (campaign?.key === "legacy") {
    if (actNo >= 15) return "dawnPrism";
    if (actNo >= 9) return "abyssCore";
    return "starDust";
  }
  if (campaign?.key === "assault") {
    if (actNo >= 14) return "abyssCore";
    if (actNo >= 7) return "guardianThread";
    return "oathSteel";
  }
  if (actNo >= 14) return "dawnGinseng";
  if (actNo >= 8) return "riftBloom";
  if (actNo >= 4) return "mooncapMushroom";
  return "fieldRation";
}

function campaignReward(campaign) {
  const stageIndex = Math.max(0, Number(campaign?.stageIndex) || 0);
  const actNo = campaign?.act || 1;
  return {
    xp: 360 + actNo * 120 + stageIndex * 360,
    gold: 220 + actNo * 70 + stageIndex * 240,
    renown: 2 + stageIndex,
    item: campaignRewardItem(campaign),
    itemCount: Math.max(1, Math.ceil(actNo / 6)) + stageIndex,
  };
}

function campaignBonus(field) {
  const claimed = new Set(campaignClaimedIds());
  return OATH_CAMPAIGNS.reduce(
    (sum, campaign) =>
      sum +
      (claimed.has(campaign.id) ? Number(campaign.stats?.[field]) || 0 : 0),
    0,
  );
}

function claimCampaign(id) {
  const campaign = campaignSpec(id);
  if (!campaign) return;
  const claimed = campaignClaimedIds();
  if (claimed.includes(campaign.id))
    return toast("이미 완료한 서약 원정입니다.");
  const progress = campaignProgress(campaign);
  if (!progress.ready) return toast("서약 원정 조건이 아직 부족합니다.");
  const reward = campaignReward(campaign);
  claimed.push(campaign.id);
  giveReward(reward);
  addRegionStability(campaign.zone, 5 + campaign.stageIndex * 3, "campaign");
  addJournalEntry({
    title: `서약 원정: ${campaign.title}`,
    done: [
      `${campaign.title}을 완료해 ${zoneMap[campaign.zone]?.name || "해당 지역"}의 보급, 전투, 서사를 다시 정리했습니다.`,
      `원정 보상으로 ${rewardText(reward)}을 얻고 ${buffStatsText(campaign.stats)} 보정이 누적되었습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${campaign.name} 완료`);
  openCampaigns();
}

function tacticManualSpec(id) {
  return TACTIC_MANUALS.find((manual) => manual.id === id) || null;
}

function validTacticManualId(id) {
  return Boolean(tacticManualSpec(id));
}

function tacticManualClaimedIds() {
  if (!state.tactics) state.tactics = initialTactics();
  state.tactics.claimed = Array.isArray(state.tactics.claimed)
    ? [...new Set(state.tactics.claimed)].filter(validTacticManualId)
    : [];
  return state.tactics.claimed;
}

function claimedTacticManualCount(scope = "") {
  const claimed = new Set(tacticManualClaimedIds());
  return TACTIC_MANUALS.filter((manual) => {
    if (scope && manual.zone !== scope && manual.key !== scope) return false;
    return claimed.has(manual.id);
  }).length;
}

function tacticManualRequirementValue(requirement, manual, field) {
  const value = requirement?.[field];
  return typeof value === "function"
    ? Math.max(0, Math.floor(Number(value(manual)) || 0))
    : Math.max(0, Math.floor(Number(value) || 0));
}

function tacticManualProgress(manual) {
  if (!manual) return { ready: false, rows: [] };
  const unlocked = state.unlockedZones?.includes(manual.zone);
  const rows = manual.requirements.map((requirement) => {
    const required = Math.max(
      1,
      tacticManualRequirementValue(requirement, manual, "target"),
    );
    const raw = tacticManualRequirementValue(requirement, manual, "current");
    return {
      label: requirement.label,
      current: Math.min(raw, required),
      raw,
      required,
      ready: raw >= required,
    };
  });
  return {
    ready: Boolean(unlocked) && rows.every((row) => row.ready),
    unlocked: Boolean(unlocked),
    rows,
  };
}

function tacticManualReward(manual) {
  const rank = (manual?.zoneIndex || 0) + 1;
  const material =
    manual?.key === "blade"
      ? rank >= 12
        ? "dawnPrism"
        : rank >= 7
          ? "abyssCore"
          : "oathSteel"
      : manual?.key === "ward"
        ? rank >= 12
          ? "dawnPrism"
          : rank >= 7
            ? "starDust"
            : "guardianThread"
        : rank >= 12
          ? "dawnGinseng"
          : rank >= 7
            ? "riftBloom"
            : "mooncapMushroom";
  return {
    xp: 240 + rank * 74 + (manual?.stageIndex || 0) * 150,
    gold: 160 + rank * 54 + (manual?.stageIndex || 0) * 110,
    renown: 1 + Math.floor(rank / 7),
    item: material,
    itemCount: rank >= 13 ? 3 : rank >= 8 ? 2 : 1,
  };
}

function tacticManualBonus(field) {
  const claimed = new Set(tacticManualClaimedIds());
  return TACTIC_MANUALS.reduce(
    (sum, manual) =>
      sum + (claimed.has(manual.id) ? Number(manual.stats?.[field]) || 0 : 0),
    0,
  );
}

function tacticManualStatsText(manual) {
  return buffStatsText(manual?.stats || {});
}

function claimTacticManual(id) {
  const manual = tacticManualSpec(id);
  if (!manual) return;
  const claimed = tacticManualClaimedIds();
  if (claimed.includes(manual.id)) return toast("이미 정리한 전술 교범입니다.");
  const progress = tacticManualProgress(manual);
  if (!progress.ready) return toast("전술 교범 조건이 아직 부족합니다.");
  const reward = tacticManualReward(manual);
  claimed.push(manual.id);
  giveReward(reward);
  addRegionStability(manual.zone, 3 + manual.stageIndex, "tactic");
  addJournalEntry({
    title: `전술 교범: ${manual.title}`,
    done: [
      `${zoneMap[manual.zone]?.name || manual.zone}의 ${manual.label} 기록을 전술 교범으로 정리했습니다.`,
      `교범 보상으로 ${rewardText(reward)}을 얻고 ${tacticManualStatsText(manual)} 보정이 누적되었습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${manual.title} 정리 완료`);
  openTactics();
}

function namedHuntEntry() {
  if (!state.namedHunts) state.namedHunts = initialNamedHunts();
  const entry = state.namedHunts;
  const activeId =
    typeof entry.active === "string" ? entry.active : entry.active?.id;
  entry.active = validNamedHuntId(activeId)
    ? {
        id: activeId,
        startedAt: Math.max(0, Number(entry.active?.startedAt) || 0),
      }
    : null;
  entry.claimed = Array.isArray(entry.claimed)
    ? [...new Set(entry.claimed)].filter(validNamedHuntId)
    : [];
  return entry;
}

function validNamedHuntId(id) {
  return REGIONAL_NAMED_HUNTS.some((hunt) => hunt.id === id);
}

function namedHuntSpec(id) {
  return REGIONAL_NAMED_HUNTS.find((hunt) => hunt.id === id) || null;
}

function namedHuntDisplayName(hunt) {
  if (!hunt) return "네임드 강적";
  return `${hunt.epithet} ${ENEMIES[hunt.target]?.name || hunt.target}`;
}

function namedHuntClaimedIds() {
  return namedHuntEntry().claimed;
}

function activeNamedHunt() {
  const active = namedHuntEntry().active;
  const spec = active ? namedHuntSpec(active.id) : null;
  if (!spec) {
    namedHuntEntry().active = null;
    return null;
  }
  return { ...spec, startedAt: active.startedAt || 0 };
}

function claimedNamedHuntCount(zoneId = "") {
  const claimed = new Set(namedHuntClaimedIds());
  return REGIONAL_NAMED_HUNTS.filter(
    (hunt) => claimed.has(hunt.id) && (!zoneId || hunt.zone === zoneId),
  ).length;
}

function namedHuntProgress(hunt) {
  const kills = zoneBestiaryKills(hunt.zone);
  const fragments = treasureFragmentCount(hunt.zone);
  const ready =
    state.unlockedZones.includes(hunt.zone) &&
    kills >= hunt.requiredKills &&
    fragments >= hunt.requiredFragments;
  return {
    ready,
    kills: Math.min(kills, hunt.requiredKills),
    fragments: Math.min(fragments, hunt.requiredFragments),
    requiredKills: hunt.requiredKills,
    requiredFragments: hunt.requiredFragments,
  };
}

function namedHuntRewardItem(hunt) {
  const pool = (MONSTER_EQUIPMENT_DROPS[hunt.target] || []).filter((id) =>
    isGearItem(ITEMS[id]),
  );
  if (pool.length) return pool[(hunt.zoneIndex + 1) % pool.length];
  if (hunt.zoneIndex >= 14) return "dawnPrism";
  if (hunt.zoneIndex >= 9) return "abyssCore";
  return "starDust";
}

function namedHuntReward(hunt) {
  const item = namedHuntRewardItem(hunt);
  const gear = isGearItem(ITEMS[item]);
  return {
    xp: 720 + (hunt.zoneIndex + 1) * 185,
    gold: 420 + (hunt.zoneIndex + 1) * 120,
    renown: 3 + Math.floor(hunt.zoneIndex / 4),
    item,
    itemCount: gear ? 1 : 3 + Math.floor(hunt.zoneIndex / 5),
  };
}

function startNamedHunt(id) {
  const hunt = namedHuntSpec(id);
  if (!hunt) return;
  if (namedHuntClaimedIds().includes(id))
    return toast("이미 토벌한 네임드 강적입니다.");
  if (activeNamedHunt()) return toast("이미 진행 중인 네임드 토벌이 있습니다.");
  const progress = namedHuntProgress(hunt);
  if (!progress.ready)
    return toast("도감 처치 기록과 지도 조각 조건이 아직 부족합니다.");
  namedHuntEntry().active = { id, startedAt: state.playSeconds };
  state.enemies = [];
  state.worldEvent = null;
  state.worldEventCooldown = Math.max(state.worldEventCooldown || 90, 90);
  if (state.zone !== hunt.zone) changeZone(hunt.zone);
  closeModal();
  toast(`${namedHuntDisplayName(hunt)} 토벌을 시작했습니다.`);
  saveGame(false);
}

function abandonNamedHunt() {
  const active = activeNamedHunt();
  if (!active) return;
  namedHuntEntry().active = null;
  state.enemies = state.enemies.filter((enemy) => !enemy.namedHuntId);
  toast(`${namedHuntDisplayName(active)} 토벌을 포기했습니다.`);
  openNamedHunts();
}

function completeNamedHunt(id, enemy) {
  const hunt = namedHuntSpec(id);
  if (!hunt) return;
  const claimed = namedHuntClaimedIds();
  if (!claimed.includes(id)) claimed.push(id);
  namedHuntEntry().active = null;
  const reward = namedHuntReward(hunt);
  giveReward(reward);
  addRegionStability(hunt.zone, 10 + Math.floor(hunt.zoneIndex / 2), "named");
  addJournalEntry({
    title: `네임드 토벌: ${namedHuntDisplayName(hunt)}`,
    done: [
      `${zoneMap[hunt.zone].name}의 강적 ${namedHuntDisplayName(hunt)}을 쓰러뜨려 지역의 남은 위협을 낮췄습니다.`,
      `토벌 보상으로 ${rewardText(reward)}을 얻었습니다.`,
    ],
  });
  showEffect(enemy.x, enemy.y - 118, "강적 토벌", hunt.color);
  syncTitleUnlocks(true);
  toast(`${namedHuntDisplayName(hunt)} 토벌 완료`);
  saveGame(false);
}

function campsiteEntry() {
  if (!state.campsites) state.campsites = initialCampsites();
  state.campsites.claimed = Array.isArray(state.campsites.claimed)
    ? [...new Set(state.campsites.claimed)].filter(validCampsiteId)
    : [];
  return state.campsites;
}

function validCampsiteId(id) {
  return REGIONAL_CAMPSITES.some((camp) => camp.id === id);
}

function campsiteSpec(id) {
  return REGIONAL_CAMPSITES.find((camp) => camp.id === id) || null;
}

function campsiteClaimedIds() {
  return campsiteEntry().claimed;
}

function claimedCampsiteCount(zoneId = "") {
  const claimed = new Set(campsiteClaimedIds());
  return REGIONAL_CAMPSITES.filter(
    (camp) => claimed.has(camp.id) && (!zoneId || camp.zone === zoneId),
  ).length;
}

function campsitesForZone(zoneId = state.zone) {
  const claimed = new Set(campsiteClaimedIds());
  return REGIONAL_CAMPSITES.filter((camp) => camp.zone === zoneId).map(
    (camp) => ({
      ...camp,
      claimed: claimed.has(camp.id),
    }),
  );
}

function visibleCampsites(zoneId = state.zone) {
  return campsitesForZone(zoneId).filter(
    (camp) => state.unlockedZones.includes(camp.zone) && !camp.claimed,
  );
}

function nearestCampsite() {
  return visibleCampsites()
    .map((camp) => ({
      ...camp,
      d: distance(state.player.x, state.player.y, camp.x, camp.y),
    }))
    .sort((a, b) => a.d - b.d)[0];
}

function campsiteRewardItem(camp) {
  if (camp.zoneIndex >= 13) return "dawnGinseng";
  if (camp.zoneIndex >= 8) return "riftBloom";
  if (camp.zoneIndex >= 4) return "mooncapMushroom";
  return "greenHerb";
}

function campsiteReward(camp) {
  return {
    xp: 180 + (camp.zoneIndex + 1) * 70,
    gold: 90 + (camp.zoneIndex + 1) * 38,
    renown: 1 + Math.floor(camp.zoneIndex / 6),
    item: campsiteRewardItem(camp),
    itemCount: 1 + Math.floor(camp.zoneIndex / 7),
  };
}

function applyCampsiteBuff(camp) {
  const id = `camp_${camp.zone}`;
  state.player.activeBuffs = activeBuffs().filter(
    (entry) => !String(entry.id || "").startsWith("camp_"),
  );
  state.player.activeBuffs.push({
    id,
    name: camp.label,
    color: camp.color,
    ttl: 900,
    stats: { ...camp.stats },
  });
  showEffect(state.player.x, state.player.y - 78, "야영 효과", camp.color);
}

function restAtCampsite(camp) {
  if (!camp || camp.d > 118) return;
  const current = campsiteSpec(camp.id);
  if (!current) return;
  const claimed = campsiteClaimedIds();
  if (claimed.includes(current.id)) return toast("이미 휴식한 야영지입니다.");
  claimed.push(current.id);
  const reward = campsiteReward(current);
  giveReward(reward);
  applyCampsiteBuff(current);
  state.player.hp = Math.min(
    state.player.maxHp,
    state.player.hp + Math.round(state.player.maxHp * 0.45),
  );
  state.player.mp = Math.min(
    state.player.maxMp,
    state.player.mp + Math.round(state.player.maxMp * 0.55),
  );
  addCompanionXp(80 + current.zoneIndex * 18);
  addRegionStability(
    current.zone,
    3 + Math.floor(current.zoneIndex / 4),
    "camp",
  );
  addJournalEntry({
    title: `야영지: ${current.title}`,
    done: [
      current.text,
      `야영 보상으로 ${rewardText(reward)}을 얻고 ${buffStatsText(current.stats)} 효과를 준비했습니다.`,
    ],
  });
  showEffect(current.x, current.y - 64, "휴식 완료", current.color);
  syncTitleUnlocks(true);
  toast(`${current.title}에서 휴식했습니다.`);
  if (modalMode === "camps") openCamps();
  saveGame(false);
}

function patrolEntry() {
  if (!state.patrols) state.patrols = initialPatrols();
  state.patrols.claimed = Array.isArray(state.patrols.claimed)
    ? [...new Set(state.patrols.claimed)].filter(validPatrolOperationId)
    : [];
  return state.patrols;
}

function validPatrolOperationId(id) {
  return REGIONAL_PATROL_OPERATIONS.some((operation) => operation.id === id);
}

function patrolOperationSpec(id) {
  return (
    REGIONAL_PATROL_OPERATIONS.find((operation) => operation.id === id) || null
  );
}

function patrolClaimedIds() {
  return patrolEntry().claimed;
}

function claimedPatrolOperationCount(zoneId = "") {
  const claimed = new Set(patrolClaimedIds());
  return REGIONAL_PATROL_OPERATIONS.filter(
    (operation) =>
      claimed.has(operation.id) && (!zoneId || operation.zone === zoneId),
  ).length;
}

function patrolOperationRequirement(operation) {
  const rank = operation.zoneIndex + 1;
  if (operation.key === "scout") {
    return {
      primary: 12 + operation.zoneIndex * 4,
      secondary: 1 + Math.floor(operation.zoneIndex / 7),
    };
  }
  if (operation.key === "supply") {
    return {
      primary: 2 + Math.floor(operation.zoneIndex / 5),
      secondary: 1 + Math.floor(operation.zoneIndex / 8),
    };
  }
  return {
    primary: 18 + rank * 4,
    secondary: 1 + Math.floor(operation.zoneIndex / 6),
  };
}

function patrolOperationProgress(operation) {
  const requirement = patrolOperationRequirement(operation);
  const unlocked = state.unlockedZones.includes(operation.zone);
  if (operation.key === "scout") {
    const primary = zoneBestiaryKills(operation.zone);
    const secondary =
      zoneMemoryCount(operation.zone) +
      zoneSecretDiscoveryCount(operation.zone);
    return {
      unlocked,
      ready:
        unlocked &&
        primary >= requirement.primary &&
        secondary >= requirement.secondary,
      primary: Math.min(primary, requirement.primary),
      primaryRequired: requirement.primary,
      primaryLabel: "지역 도감 처치",
      secondary: Math.min(secondary, requirement.secondary),
      secondaryRequired: requirement.secondary,
      secondaryLabel: "기억/탐색 기록",
    };
  }
  if (operation.key === "supply") {
    const primary =
      zoneForageCount(operation.zone) +
      claimedCampsiteCount(operation.zone) * 2;
    const secondary =
      zoneContractClaims(operation.zone) + claimedCampsiteCount(operation.zone);
    return {
      unlocked,
      ready:
        unlocked &&
        primary >= requirement.primary &&
        secondary >= requirement.secondary,
      primary: Math.min(primary, requirement.primary),
      primaryRequired: requirement.primary,
      primaryLabel: "채집/야영 보급",
      secondary: Math.min(secondary, requirement.secondary),
      secondaryRequired: requirement.secondary,
      secondaryLabel: "의뢰/야영 연결",
    };
  }
  const primary = Math.floor(regionStabilityValue(operation.zone));
  const secondary =
    zoneBountyClaims(operation.zone) +
    zoneExpeditionCount(operation.zone) +
    claimedRegionTrialCount(operation.zone) +
    claimedNamedHuntCount(operation.zone);
  return {
    unlocked,
    ready:
      unlocked &&
      primary >= requirement.primary &&
      secondary >= requirement.secondary,
    primary: Math.min(primary, requirement.primary),
    primaryRequired: requirement.primary,
    primaryLabel: "지역 안정도",
    secondary: Math.min(secondary, requirement.secondary),
    secondaryRequired: requirement.secondary,
    secondaryLabel: "수배/균열/시험/강적",
  };
}

function patrolRewardItem(operation) {
  if (operation.key === "scout") {
    if (operation.zoneIndex >= 10) return "abyssCore";
    if (operation.zoneIndex >= 5) return "starDust";
    return "guardianThread";
  }
  if (operation.key === "supply") {
    if (operation.zoneIndex >= 13) return "dawnGinseng";
    if (operation.zoneIndex >= 8) return "riftBloom";
    if (operation.zoneIndex >= 4) return "mooncapMushroom";
    return "greenHerb";
  }
  if (operation.zoneIndex >= 14) return "dawnPrism";
  if (operation.zoneIndex >= 9) return "abyssCore";
  return "oathSteel";
}

function patrolOperationReward(operation) {
  const rank = operation.zoneIndex + 1;
  const keyBonus =
    operation.key === "ward" ? 1.22 : operation.key === "supply" ? 1.08 : 1;
  return {
    xp: Math.round((190 + rank * 76 + operation.stageIndex * 130) * keyBonus),
    gold: Math.round((120 + rank * 48 + operation.stageIndex * 95) * keyBonus),
    renown: 1 + Math.floor(operation.zoneIndex / 6) + operation.stageIndex,
    item: patrolRewardItem(operation),
    itemCount: 1 + Math.floor(operation.zoneIndex / 8) + operation.stageIndex,
  };
}

function patrolStatsText(operation) {
  return buffStatsText(operation.stats);
}

function claimPatrolOperation(id) {
  const operation = patrolOperationSpec(id);
  if (!operation) return;
  const claimed = patrolClaimedIds();
  if (claimed.includes(id)) return toast("이미 완료한 순찰 작전입니다.");
  const progress = patrolOperationProgress(operation);
  if (!progress.ready)
    return toast("순찰 작전 조건이 아직 충족되지 않았습니다.");
  claimed.push(id);
  const reward = patrolOperationReward(operation);
  giveReward(reward);
  addRegionStability(
    operation.zone,
    2 + operation.stageIndex + Math.floor(operation.zoneIndex / 5),
    "patrol",
  );
  addJournalEntry({
    title: `순찰 작전: ${operation.title}`,
    done: [
      operation.text,
      `순찰 보상으로 ${rewardText(reward)}을 얻고 ${patrolStatsText(operation)} 작전 기록이 누적되었습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${operation.title} 완료`);
  openPatrols();
  saveGame(false);
}

function armoryEntry() {
  if (!state.armory) state.armory = initialArmory();
  state.armory.claimed = Array.isArray(state.armory.claimed)
    ? [...new Set(state.armory.claimed)].filter(validArmoryRecordId)
    : [];
  return state.armory;
}

function validArmoryRecordId(id) {
  return REGIONAL_ARMORY_RECORDS.some((record) => record.id === id);
}

function armoryRecordSpec(id) {
  return REGIONAL_ARMORY_RECORDS.find((record) => record.id === id) || null;
}

function armoryClaimedIds() {
  return armoryEntry().claimed;
}

function claimedArmoryRecordCount(zoneId = "") {
  const claimed = new Set(armoryClaimedIds());
  return REGIONAL_ARMORY_RECORDS.filter(
    (record) => claimed.has(record.id) && (!zoneId || record.zone === zoneId),
  ).length;
}

function regionMonsterGearIds(zoneId) {
  const zone = zoneMap[zoneId];
  if (!zone) return [];
  const ids = (zone.enemies || []).flatMap((type) =>
    monsterEquipmentDropPool(type),
  );
  return [...new Set(ids)];
}

function ownedRegionGearIds(zoneId) {
  const owned = new Set(gearCollectionIds());
  return regionMonsterGearIds(zoneId).filter((id) => owned.has(id));
}

function regionGearMasteryScore(zoneId) {
  return regionMonsterGearIds(zoneId).reduce((sum, id) => {
    const level = gearMasteryLevel(id);
    const enhance = enhancementLevel(id);
    return sum + level + enhance * 2;
  }, 0);
}

function armoryRecordRequirement(record) {
  const pool = regionMonsterGearIds(record.zone);
  const rank = record.zoneIndex + 1;
  if (record.key === "catalog") {
    return {
      primary: Math.min(1, pool.length || 1),
      secondary: 14 + record.zoneIndex * 4,
    };
  }
  return {
    primary: Math.min(2, pool.length || 1),
    secondary: 4 + Math.floor(rank / 2),
  };
}

function armoryRecordProgress(record) {
  const requirement = armoryRecordRequirement(record);
  const unlocked = state.unlockedZones.includes(record.zone);
  const owned = ownedRegionGearIds(record.zone);
  if (record.key === "catalog") {
    const kills = zoneBestiaryKills(record.zone);
    return {
      unlocked,
      ready:
        unlocked &&
        owned.length >= requirement.primary &&
        kills >= requirement.secondary,
      primary: Math.min(owned.length, requirement.primary),
      primaryRequired: requirement.primary,
      primaryLabel: "고유 장비 보유",
      secondary: Math.min(kills, requirement.secondary),
      secondaryRequired: requirement.secondary,
      secondaryLabel: "지역 도감 처치",
      owned,
    };
  }
  const score = regionGearMasteryScore(record.zone);
  return {
    unlocked,
    ready:
      unlocked &&
      owned.length >= requirement.primary &&
      score >= requirement.secondary,
    primary: Math.min(owned.length, requirement.primary),
    primaryRequired: requirement.primary,
    primaryLabel: "고유 장비 보유",
    secondary: Math.min(score, requirement.secondary),
    secondaryRequired: requirement.secondary,
    secondaryLabel: "숙련/강화 점수",
    owned,
  };
}

function armoryRewardItem(record) {
  if (record.key === "mastery") {
    if (record.zoneIndex >= 13) return "dawnPrism";
    if (record.zoneIndex >= 8) return "abyssCore";
    return "starDust";
  }
  if (record.zoneIndex >= 12) return "riftBloom";
  if (record.zoneIndex >= 6) return "mooncapMushroom";
  return record.zoneIndex % 2 ? "oathSteel" : "guardianThread";
}

function armoryRecordReward(record) {
  const rank = record.zoneIndex + 1;
  const mastery = record.key === "mastery";
  return {
    xp: 210 + rank * 82 + (mastery ? 260 : 0),
    gold: 130 + rank * 54 + (mastery ? 180 : 0),
    renown: 1 + Math.floor(record.zoneIndex / 7) + (mastery ? 1 : 0),
    item: armoryRewardItem(record),
    itemCount: 1 + Math.floor(record.zoneIndex / 8) + (mastery ? 1 : 0),
  };
}

function armoryBonus(field) {
  const claimed = new Set(armoryClaimedIds());
  return REGIONAL_ARMORY_RECORDS.reduce(
    (sum, record) =>
      sum + (claimed.has(record.id) ? Number(record.stats?.[field]) || 0 : 0),
    0,
  );
}

function claimArmoryRecord(id) {
  const record = armoryRecordSpec(id);
  if (!record) return;
  const claimed = armoryClaimedIds();
  if (claimed.includes(id)) return toast("이미 등록한 장비록입니다.");
  const progress = armoryRecordProgress(record);
  if (!progress.ready)
    return toast("장비록 등록 조건이 아직 충족되지 않았습니다.");
  claimed.push(id);
  const reward = armoryRecordReward(record);
  giveReward(reward);
  addRegionStability(record.zone, 2 + record.stageIndex, "armory");
  addJournalEntry({
    title: `지역 장비록: ${record.title}`,
    done: [
      record.text,
      `장비록 보상으로 ${rewardText(reward)}을 얻고 ${buffStatsText(record.stats)} 보정이 누적되었습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${record.title} 등록 완료`);
  openArmory();
  saveGame(false);
}

function treasureEntry() {
  if (!state.treasures) state.treasures = initialTreasures();
  if (
    !state.treasures.fragments ||
    typeof state.treasures.fragments !== "object"
  )
    state.treasures.fragments = {};
  if (!Array.isArray(state.treasures.claimed)) state.treasures.claimed = [];
  ZONES.forEach((zone) => {
    state.treasures.fragments[zone.id] = Math.max(
      0,
      Math.floor(Number(state.treasures.fragments[zone.id]) || 0),
    );
  });
  state.treasures.claimed = [...new Set(state.treasures.claimed)].filter(
    validTreasureSiteId,
  );
  return state.treasures;
}

function validTreasureSiteId(id) {
  return REGION_TREASURE_SITES.some((site) => site.id === id);
}

function treasureSiteById(id) {
  return REGION_TREASURE_SITES.find((site) => site.id === id) || null;
}

function treasureFragmentCount(zoneId = state.zone) {
  return Math.max(
    0,
    Math.floor(Number(treasureEntry().fragments[zoneId]) || 0),
  );
}

function totalTreasureFragments() {
  const entry = treasureEntry();
  return Object.values(entry.fragments).reduce(
    (sum, count) => sum + Math.max(0, Math.floor(Number(count) || 0)),
    0,
  );
}

function treasureClaimedIds() {
  return treasureEntry().claimed;
}

function claimedTreasureCount(zoneId = "") {
  const claimed = new Set(treasureClaimedIds());
  return REGION_TREASURE_SITES.filter(
    (site) => claimed.has(site.id) && (!zoneId || site.zone === zoneId),
  ).length;
}

function treasureSitesForZone(zoneId = state.zone) {
  const claimed = new Set(treasureClaimedIds());
  const fragments = treasureFragmentCount(zoneId);
  return REGION_TREASURE_SITES.filter((site) => site.zone === zoneId).map(
    (site) => ({
      ...site,
      fragments,
      ready: fragments >= site.required,
      claimed: claimed.has(site.id),
    }),
  );
}

function visibleTreasureSites(zoneId = state.zone) {
  return treasureSitesForZone(zoneId).filter(
    (site) =>
      state.unlockedZones.includes(site.zone) && site.ready && !site.claimed,
  );
}

function nearestTreasureSite() {
  return visibleTreasureSites()
    .map((site) => ({
      ...site,
      d: distance(state.player.x, state.player.y, site.x, site.y),
    }))
    .sort((a, b) => a.d - b.d)[0];
}

function treasureRewardItem(site) {
  const zone = zoneMap[site.zone];
  const gearPool = (zone?.enemies || [])
    .flatMap((type) => MONSTER_EQUIPMENT_DROPS[type] || [])
    .filter((id) => isGearItem(ITEMS[id]));
  if (site.key !== "cache" && gearPool.length) {
    return gearPool[(site.zoneIndex + site.stageIndex * 3) % gearPool.length];
  }
  if (site.key === "archive") {
    if (site.zoneIndex >= 13) return "dawnPrism";
    if (site.zoneIndex >= 8) return "abyssCore";
    return "starDust";
  }
  if (site.zoneIndex >= 12) return "riftBloom";
  if (site.zoneIndex >= 6) return "mooncapMushroom";
  return site.stageIndex % 2 ? "oathSteel" : "guardianThread";
}

function treasureReward(site) {
  const item = treasureRewardItem(site);
  const gear = isGearItem(ITEMS[item]);
  return {
    xp: 260 + (site.zoneIndex + 1) * 86 + site.stageIndex * 180,
    gold: 150 + (site.zoneIndex + 1) * 58 + site.stageIndex * 150,
    renown: 1 + site.stageIndex,
    item,
    itemCount: gear ? 1 : 1 + Math.floor(site.zoneIndex / 6) + site.stageIndex,
  };
}

function collectTreasureSite(site) {
  if (!site || site.d > 116) return;
  const current = treasureSiteById(site.id);
  if (!current) return;
  const claimed = treasureClaimedIds();
  if (claimed.includes(current.id)) return toast("이미 발굴한 보물지도입니다.");
  if (treasureFragmentCount(current.zone) < current.required)
    return toast("지도 조각이 아직 부족합니다.");
  claimed.push(current.id);
  const reward = treasureReward(current);
  giveReward(reward);
  addRegionStability(current.zone, 3 + current.stageIndex * 2, "treasure");
  addJournalEntry({
    title: `보물지도: ${current.title}`,
    done: [current.text, `발굴 보상으로 ${rewardText(reward)}을 얻었습니다.`],
  });
  showEffect(current.x, current.y - 60, current.label, current.color);
  syncTitleUnlocks(true);
  toast(`${current.title} 발굴 완료`);
  saveGame(false);
}

function rollTreasureFragment(enemy) {
  if (!enemy || enemy.echoTrialId || !zoneMap[state.zone]) return;
  const zoneSites = REGION_TREASURE_SITES.filter(
    (site) => site.zone === state.zone,
  );
  if (!zoneSites.length || claimedTreasureCount(state.zone) >= zoneSites.length)
    return;
  const before = treasureFragmentCount(state.zone);
  const nextUnclaimed = zoneSites.find(
    (site) => !treasureClaimedIds().includes(site.id),
  );
  const affix = enemyEliteAffix(enemy);
  const chance =
    0.028 +
    (enemy.boss ? 0.14 : 0) +
    (affix ? 0.025 : 0) +
    Math.min(0.018, bestiaryResearchTier(enemy.type) * 0.002) +
    huntPlanBonus(enemy, "materialDrop") * 0.35 +
    relicBonus("dropChance") * 0.4 +
    commendationBonus("dropChance") * 0.3 +
    titleBonus("dropChance") * 0.35;
  if (Math.random() > chance) return;
  treasureEntry().fragments[state.zone] = before + (enemy.boss ? 2 : 1);
  const after = treasureFragmentCount(state.zone);
  showEffect(enemy.x, enemy.y - 102, "지도 조각", "#f8f871");
  if (
    nextUnclaimed &&
    before < nextUnclaimed.required &&
    after >= nextUnclaimed.required
  ) {
    toast(
      `${zoneMap[state.zone].name} 보물지도 완성. 보물 메뉴 또는 미니맵에서 위치를 확인하세요.`,
    );
  }
}

function oathDecisionPath(key) {
  return OATH_DECISION_PATHS.find((path) => path.key === key) || null;
}

function chosenOathDecisions() {
  const choices = oathDecisionEntry().choices;
  return Object.entries(choices)
    .map(([decisionId, key]) => ({
      decision: OATH_DECISIONS.find((item) => item.id === decisionId),
      path: oathDecisionPath(key),
    }))
    .filter((entry) => entry.decision && entry.path);
}

function totalOathDecisionCount() {
  return chosenOathDecisions().length;
}

function oathDecisionPathCount(key) {
  return chosenOathDecisions().filter((entry) => entry.path.key === key).length;
}

function decisionBonus(field) {
  return chosenOathDecisions().reduce(
    (sum, entry) => sum + (Number(entry.path.stats?.[field]) || 0),
    0,
  );
}

function decisionBonusText() {
  const fields = [
    "atk",
    "def",
    "vit",
    "wis",
    "agi",
    "xpGain",
    "goldGain",
    "dropChance",
    "damageReduce",
    "healingPower",
    "skillDamage",
    "mpRegen",
  ];
  const parts = fields
    .map((field) => {
      const value = decisionBonus(field);
      return value ? statLabel(field, value) : "";
    })
    .filter(Boolean);
  return parts.join(" · ") || "아직 누적 보정이 없습니다.";
}

function oathDecisionReward(decision, path) {
  const act = decision.act || 1;
  return {
    xp: 180 + act * 55,
    gold: 120 + act * 42,
    renown: 1 + Math.floor(act / 5),
    item: path.item,
    itemCount: act >= 16 ? 3 : act >= 9 ? 2 : 1,
  };
}

function newGameState() {
  return {
    version: assetVersion,
    createdAt: new Date().toISOString(),
    savedAt: "",
    playSeconds: 0,
    zone: "lumen",
    unlockedZones: ["lumen", "greenwood"],
    player: {
      name: "서약자",
      x: 760,
      y: 980,
      level: 1,
      xp: 0,
      hp: 280,
      maxHp: 280,
      mp: 120,
      maxMp: 120,
      atk: 24,
      def: 6,
      gold: 120,
      facing: 0,
      attackCd: 0,
      skillCd: 0,
      oathCooldowns: Object.fromEntries(OATH_ARTS.map((art) => [art.id, 0])),
      dashCd: 0,
      dashTime: 0,
      dashVx: 0,
      dashVy: 0,
      invuln: 0,
      hurtFlash: 0,
      oathShield: 0,
      combo: 0,
      comboTimer: 0,
      statPoints: 0,
      skillPoints: 0,
      skillRank: 0,
      specializations: { blade: 0, ward: 0, surge: 0 },
      renown: 0,
      baseStats: { str: 5, vit: 5, wis: 4, agi: 4 },
      equipment: { weapon: "", armor: "", charm: "" },
      gearLoadouts: initialGearLoadouts(),
      runes: [],
      enhancements: {},
      gearMastery: {},
      salvagedGear: 0,
      activeBuffs: [],
      inventory: { smallPotion: 5, manaDew: 2 },
    },
    journal: [
      {
        title: "서약의 시작",
        text: "루멘 성소의 불씨에서 영웅들의 이름이 하나씩 사라지고 있다.",
      },
    ],
    questIndex: 0,
    questProgress: 0,
    contracts: initialContracts(),
    bounties: initialBounties(),
    huntPlans: initialHuntPlans(),
    bestiary: {},
    bestiaryRewards: [],
    regionStability: initialRegionStability(),
    commendations: initialCommendations(),
    companions: initialCompanions(),
    companionMissions: initialCompanionMissions(),
    activeCompanion: "lia",
    companionPosition: { x: 700, y: 1030, phase: 0, attackFlash: 0 },
    sanctuary: initialSanctuary(),
    titles: initialTitles(),
    memories: initialMemories(),
    discoveries: initialDiscoveries(),
    echoTrials: initialEchoTrials(),
    actMasteries: initialActMasteries(),
    campaigns: initialCampaigns(),
    tactics: initialTactics(),
    namedHunts: initialNamedHunts(),
    campsites: initialCampsites(),
    patrols: initialPatrols(),
    armory: initialArmory(),
    treasures: initialTreasures(),
    chronicles: initialChronicles(),
    relics: initialRelics(),
    sideStories: initialSideStories(),
    regionTrials: initialRegionTrials(),
    decisions: initialOathDecisions(),
    crafting: initialCrafting(),
    alchemy: initialAlchemy(),
    gathering: initialGathering(),
    npcBonds: initialNpcBonds(),
    expedition: null,
    expeditionLog: [],
    expeditionNodes: [],
    expeditionNodeFloor: "",
    worldEvent: null,
    worldEventCooldown: 45,
    worldEventLog: [],
    enemies: [],
    drops: [],
    effects: [],
    hazards: [],
    completed: false,
  };
}

async function loadGame() {
  const local = readLocalSave();
  if (location.protocol === "http:" || location.protocol === "https:") {
    try {
      const response = await fetch(SAVE_API, { cache: "no-store" });
      const payload = await response.json();
      if (payload?.save?.player) {
        state = normalizeSave(payload.save);
        ui.saveStatus.textContent = "EXE/로컬 서버 저장을 불러왔습니다.";
        return;
      }
    } catch {
      // localStorage fallback below
    }
  }
  state = normalizeSave(local || newGameState());
  ui.saveStatus.textContent = local
    ? "브라우저 저장을 불러왔습니다."
    : "새 이야기를 시작합니다.";
}

function readLocalSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function normalizeSave(save) {
  const fresh = newGameState();
  const next = { ...fresh, ...save };
  next.player = { ...fresh.player, ...(save?.player || {}) };
  next.player.inventory = {
    ...fresh.player.inventory,
    ...(save?.player?.inventory || {}),
  };
  next.player.equipment = {
    ...fresh.player.equipment,
    ...(save?.player?.equipment || {}),
  };
  next.player.gearLoadouts = normalizeGearLoadouts(save?.player?.gearLoadouts);
  next.player.runes = Array.isArray(save?.player?.runes)
    ? [...new Set(save.player.runes)]
        .filter((id) => ITEMS[id]?.type === "rune")
        .slice(0, 3)
    : [];
  next.player.enhancements = {
    ...fresh.player.enhancements,
    ...(save?.player?.enhancements || {}),
  };
  next.player.gearMastery =
    save?.player?.gearMastery && typeof save.player.gearMastery === "object"
      ? Object.fromEntries(
          Object.entries(save.player.gearMastery)
            .filter(([id]) => isGearItem(ITEMS[id]))
            .map(([id, entry]) => [
              id,
              {
                level: clamp(Math.floor(Number(entry?.level) || 0), 0, 10),
                xp: Math.max(0, Number(entry?.xp) || 0),
              },
            ]),
        )
      : {};
  next.player.activeBuffs = Array.isArray(save?.player?.activeBuffs)
    ? save.player.activeBuffs
        .filter((buff) => buff?.id && buff.ttl > 0)
        .map((buff) => ({
          id: String(buff.id),
          name: String(buff.name || ITEMS[buff.id]?.name || buff.id),
          color: String(buff.color || rarityInfo(ITEMS[buff.id]).color),
          ttl: clamp(Number(buff.ttl) || 0, 0, 1800),
          stats:
            buff.stats && typeof buff.stats === "object"
              ? Object.fromEntries(
                  Object.entries(buff.stats)
                    .map(([field, value]) => [field, Number(value) || 0])
                    .filter(([, value]) => value),
                )
              : {},
        }))
    : [];
  next.player.baseStats = {
    ...fresh.player.baseStats,
    ...(save?.player?.baseStats || {}),
  };
  next.player.statPoints = Number.isFinite(next.player.statPoints)
    ? next.player.statPoints
    : 0;
  next.player.skillPoints = Number.isFinite(next.player.skillPoints)
    ? next.player.skillPoints
    : 0;
  next.player.salvagedGear = Math.max(
    0,
    Math.floor(Number(next.player.salvagedGear) || 0),
  );
  next.player.skillRank = Number.isFinite(next.player.skillRank)
    ? next.player.skillRank
    : 0;
  next.player.oathCooldowns = {
    ...fresh.player.oathCooldowns,
    ...(save?.player?.oathCooldowns || {}),
  };
  OATH_ARTS.forEach((art) => {
    next.player.oathCooldowns[art.id] = Math.max(
      0,
      Number(next.player.oathCooldowns[art.id]) || 0,
    );
  });
  if (Number(next.player.skillCd) > 0)
    next.player.oathCooldowns.cleave = Math.max(
      next.player.oathCooldowns.cleave || 0,
      Number(next.player.skillCd) || 0,
    );
  next.player.specializations = {
    ...fresh.player.specializations,
    ...(save?.player?.specializations || {}),
  };
  next.player.renown = Number.isFinite(next.player.renown)
    ? next.player.renown
    : 0;
  next.player.combo = 0;
  next.player.comboTimer = 0;
  next.player.dashCd = 0;
  next.player.dashTime = 0;
  next.player.dashVx = 0;
  next.player.dashVy = 0;
  next.player.hurtFlash = 0;
  next.player.oathShield = 0;
  next.unlockedZones = Array.isArray(next.unlockedZones)
    ? [...new Set(["lumen", ...next.unlockedZones])]
    : fresh.unlockedZones;
  next.contracts = {
    ...fresh.contracts,
    ...(save?.contracts || {}),
  };
  Object.entries(REGIONAL_CONTRACTS).forEach(([zoneId, contract]) => {
    next.contracts[zoneId] = {
      target: contract.target,
      progress: 0,
      claimed: false,
      tier: 1,
      ...(next.contracts[zoneId] || {}),
    };
  });
  next.bounties = {
    ...fresh.bounties,
    ...(save?.bounties || {}),
  };
  ZONES.forEach((zone) => {
    const entry = next.bounties[zone.id] || {};
    const tier = Math.max(1, Math.floor(Number(entry.tier) || 1));
    const target = zone.enemies.includes(entry.target)
      ? entry.target
      : bountyTarget(zone.id, tier);
    next.bounties[zone.id] = {
      target,
      progress: Math.max(0, Math.floor(Number(entry.progress) || 0)),
      tier,
      claimed: Math.max(0, Math.floor(Number(entry.claimed) || 0)),
    };
  });
  next.huntPlans = normalizeHuntPlans(save?.huntPlans);
  next.bestiary =
    save?.bestiary && typeof save.bestiary === "object"
      ? save.bestiary
      : fresh.bestiary;
  next.bestiaryRewards = Array.isArray(save?.bestiaryRewards)
    ? [...new Set(save.bestiaryRewards)]
    : fresh.bestiaryRewards;
  next.regionStability = {
    ...fresh.regionStability,
    ...(save?.regionStability || {}),
  };
  ZONES.forEach((zone) => {
    const entry = next.regionStability[zone.id] || {};
    next.regionStability[zone.id] = {
      points: clamp(Number(entry.points) || 0, 0, 120),
      claimed: Array.isArray(entry.claimed)
        ? [...new Set(entry.claimed.map(Number).filter(Boolean))]
        : [],
    };
  });
  const savedCommendations = save?.commendations || {};
  next.commendations = {
    claimed: Array.isArray(savedCommendations.claimed)
      ? [...new Set(savedCommendations.claimed)].filter((id) =>
          REGION_COMMENDATIONS.some((item) => item.id === id),
        )
      : [],
  };
  next.companions = {
    ...fresh.companions,
    ...(save?.companions || {}),
  };
  COMPANIONS.forEach((companion) => {
    const entry = next.companions[companion.id] || {};
    next.companions[companion.id] = {
      unlocked:
        Boolean(entry.unlocked) ||
        Number(next.questIndex || 0) >= companion.unlockQuest,
      level: clamp(Number(entry.level) || 1, 1, 30),
      xp: Math.max(0, Number(entry.xp) || 0),
      cooldown: Math.max(0, Number(entry.cooldown) || 0),
    };
  });
  if (!next.companions[next.activeCompanion]?.unlocked) {
    next.activeCompanion =
      COMPANIONS.find((companion) => next.companions[companion.id]?.unlocked)
        ?.id || "lia";
  }
  const savedCompanionMissions = save?.companionMissions || {};
  next.companionMissions = {
    claimed: Array.isArray(savedCompanionMissions.claimed)
      ? [...new Set(savedCompanionMissions.claimed)].filter((id) =>
          COMPANION_MISSIONS.some((mission) => mission.id === id),
        )
      : [],
  };
  next.companionPosition = {
    ...fresh.companionPosition,
    ...(save?.companionPosition || {}),
  };
  next.companionPosition.x = Number.isFinite(next.companionPosition.x)
    ? next.companionPosition.x
    : next.player.x - 64;
  next.companionPosition.y = Number.isFinite(next.companionPosition.y)
    ? next.companionPosition.y
    : next.player.y + 52;
  next.companionPosition.phase = 0;
  next.companionPosition.attackFlash = 0;
  next.sanctuary = {
    ...fresh.sanctuary,
    ...(save?.sanctuary || {}),
  };
  SANCTUARY_FACILITIES.forEach((facility) => {
    next.sanctuary[facility.id] = clamp(
      Math.floor(Number(next.sanctuary[facility.id]) || 0),
      0,
      4,
    );
  });
  const savedTitles = save?.titles || {};
  const unlockedTitles = Array.isArray(savedTitles.unlocked)
    ? savedTitles.unlocked
    : Array.isArray(savedTitles)
      ? savedTitles
      : [];
  next.titles = {
    unlocked: [...new Set(["green_oath", ...unlockedTitles])].filter((id) =>
      OATH_TITLES.some((title) => title.id === id),
    ),
    equipped: savedTitles.equipped || save?.equippedTitle || "green_oath",
  };
  if (!next.titles.unlocked.includes(next.titles.equipped))
    next.titles.equipped = next.titles.unlocked[0] || "green_oath";
  const savedMemories = save?.memories || {};
  next.memories = {
    collected: Array.isArray(savedMemories.collected)
      ? [...new Set(savedMemories.collected)].filter((id) =>
          MEMORY_FRAGMENTS.some((fragment) => fragment.id === id),
        )
      : [],
    rewards: Array.isArray(savedMemories.rewards)
      ? [...new Set(savedMemories.rewards.map(Number).filter(Boolean))]
      : [],
  };
  const savedDiscoveries = save?.discoveries || {};
  next.discoveries = {
    claimed: Array.isArray(savedDiscoveries.claimed)
      ? [...new Set(savedDiscoveries.claimed)].filter((id) =>
          REGION_SECRETS.some((secret) => secret.id === id),
        )
      : [],
  };
  const savedEchoTrials = save?.echoTrials || {};
  const savedEchoActive =
    typeof savedEchoTrials.active === "string"
      ? savedEchoTrials.active
      : savedEchoTrials.active?.id;
  next.echoTrials = {
    active: ECHO_TRIALS.some((trial) => trial.id === savedEchoActive)
      ? {
          id: savedEchoActive,
          startedAt: Math.max(
            0,
            Number(savedEchoTrials.active?.startedAt) || 0,
          ),
        }
      : null,
    cleared: Array.isArray(savedEchoTrials.cleared)
      ? [...new Set(savedEchoTrials.cleared)].filter((id) =>
          ECHO_TRIALS.some((trial) => trial.id === id),
        )
      : [],
  };
  const savedActMasteries = save?.actMasteries || {};
  next.actMasteries = {
    claimed: Array.isArray(savedActMasteries.claimed)
      ? [...new Set(savedActMasteries.claimed)].filter((id) =>
          validActMasteryId(id),
        )
      : [],
  };
  const savedCampaigns = save?.campaigns || {};
  next.campaigns = {
    claimed: Array.isArray(savedCampaigns.claimed)
      ? [...new Set(savedCampaigns.claimed)].filter(validCampaignId)
      : [],
  };
  const savedTactics = save?.tactics || {};
  next.tactics = {
    claimed: Array.isArray(savedTactics.claimed)
      ? [...new Set(savedTactics.claimed)].filter(validTacticManualId)
      : [],
  };
  const savedNamedHunts = save?.namedHunts || {};
  const savedNamedActive =
    typeof savedNamedHunts.active === "string"
      ? savedNamedHunts.active
      : savedNamedHunts.active?.id;
  next.namedHunts = {
    active: validNamedHuntId(savedNamedActive)
      ? {
          id: savedNamedActive,
          startedAt: Math.max(
            0,
            Number(savedNamedHunts.active?.startedAt) || 0,
          ),
        }
      : null,
    claimed: Array.isArray(savedNamedHunts.claimed)
      ? [...new Set(savedNamedHunts.claimed)].filter(validNamedHuntId)
      : [],
  };
  const savedCampsites = save?.campsites || {};
  next.campsites = {
    claimed: Array.isArray(savedCampsites.claimed)
      ? [...new Set(savedCampsites.claimed)].filter(validCampsiteId)
      : [],
  };
  const savedPatrols = save?.patrols || {};
  next.patrols = {
    claimed: Array.isArray(savedPatrols.claimed)
      ? [...new Set(savedPatrols.claimed)].filter(validPatrolOperationId)
      : [],
  };
  const savedArmory = save?.armory || {};
  next.armory = {
    claimed: Array.isArray(savedArmory.claimed)
      ? [...new Set(savedArmory.claimed)].filter(validArmoryRecordId)
      : [],
  };
  const savedTreasures = save?.treasures || {};
  next.treasures = {
    fragments: {},
    claimed: Array.isArray(savedTreasures.claimed)
      ? [...new Set(savedTreasures.claimed)].filter((id) =>
          validTreasureSiteId(id),
        )
      : [],
  };
  ZONES.forEach((zone) => {
    next.treasures.fragments[zone.id] = Math.max(
      0,
      Math.floor(Number(savedTreasures.fragments?.[zone.id]) || 0),
    );
  });
  const savedChronicles = save?.chronicles || {};
  next.chronicles = {
    claimed: Array.isArray(savedChronicles.claimed)
      ? [...new Set(savedChronicles.claimed)].filter((id) =>
          REGIONAL_CHRONICLES.some((item) => item.id === id),
        )
      : [],
  };
  const savedRelics = save?.relics || {};
  next.relics = {
    claimed: Array.isArray(savedRelics.claimed)
      ? [...new Set(savedRelics.claimed)].filter((id) =>
          REGION_RELICS.some((item) => item.id === id),
        )
      : [],
  };
  const savedSideStories = save?.sideStories || {};
  next.sideStories = {
    claimed: Array.isArray(savedSideStories.claimed)
      ? [...new Set(savedSideStories.claimed)].filter((id) =>
          SIDE_STORIES.some((item) => item.id === id),
        )
      : [],
  };
  const savedRegionTrials = save?.regionTrials || {};
  next.regionTrials = {
    claimed: Array.isArray(savedRegionTrials.claimed)
      ? [...new Set(savedRegionTrials.claimed)].filter((id) =>
          REGION_TRIALS.some((trial) => trial.id === id),
        )
      : [],
  };
  const savedDecisions = save?.decisions || {};
  const validPathKeys = new Set(OATH_DECISION_PATHS.map((path) => path.key));
  next.decisions = { choices: {} };
  Object.entries(savedDecisions.choices || {}).forEach(([id, key]) => {
    if (
      OATH_DECISIONS.some((decision) => decision.id === id) &&
      validPathKeys.has(key)
    ) {
      next.decisions.choices[id] = key;
    }
  });
  const savedCrafting = save?.crafting || {};
  next.crafting = {
    crafted: Array.isArray(savedCrafting.crafted)
      ? [...new Set(savedCrafting.crafted)].filter((id) =>
          CRAFTING_RECIPES.some((recipe) => recipe.id === id),
        )
      : [],
  };
  const savedAlchemy = save?.alchemy || {};
  next.alchemy = {
    brewed: Math.max(0, Math.floor(Number(savedAlchemy.brewed) || 0)),
    recipes: {},
  };
  ALCHEMY_RECIPES.forEach((recipe) => {
    next.alchemy.recipes[recipe.id] = Math.max(
      0,
      Math.floor(Number(savedAlchemy.recipes?.[recipe.id]) || 0),
    );
  });
  const savedGathering = save?.gathering || {};
  next.gathering = {
    harvested: Math.max(0, Math.floor(Number(savedGathering.harvested) || 0)),
    nodes: {},
    zones: {},
  };
  Object.entries(savedGathering.nodes || {}).forEach(([id, entry]) => {
    const readyAt = Number(entry?.readyAt) || 0;
    if (readyAt > 0) {
      next.gathering.nodes[id] = {
        readyAt: clamp(readyAt, 0, Math.max(0, next.playSeconds || 0) + 1800),
      };
    }
  });
  ZONES.forEach((zone) => {
    next.gathering.zones[zone.id] = Math.max(
      0,
      Math.floor(Number(savedGathering.zones?.[zone.id]) || 0),
    );
  });
  next.npcBonds = {
    ...fresh.npcBonds,
    ...(save?.npcBonds || {}),
  };
  NPC_BONDS.forEach((bond) => {
    const entry = next.npcBonds[bond.id] || {};
    next.npcBonds[bond.id] = {
      level: clamp(Math.floor(Number(entry.level) || 0), 0, 5),
      gifts: Math.max(0, Math.floor(Number(entry.gifts) || 0)),
    };
  });
  next.expedition =
    save?.expedition && typeof save.expedition === "object"
      ? {
          ...save.expedition,
          kills: Math.max(0, save.expedition.kills || 0),
          floor: Math.max(1, save.expedition.floor || 1),
        }
      : null;
  next.expeditionLog = Array.isArray(save?.expeditionLog)
    ? save.expeditionLog.slice(0, 40)
    : fresh.expeditionLog;
  next.expeditionNodes = [];
  next.expeditionNodeFloor = "";
  next.worldEvent =
    save?.worldEvent &&
    typeof save.worldEvent === "object" &&
    zoneMap[save.worldEvent.zone]
      ? {
          ...save.worldEvent,
          ttl: clamp(save.worldEvent.ttl || 0, 0, 360),
          progress: Math.max(0, save.worldEvent.progress || 0),
        }
      : null;
  next.worldEventCooldown = Number.isFinite(save?.worldEventCooldown)
    ? clamp(save.worldEventCooldown, 20, 360)
    : fresh.worldEventCooldown;
  next.worldEventLog = Array.isArray(save?.worldEventLog)
    ? save.worldEventLog.slice(0, 40)
    : fresh.worldEventLog;
  next.journal = Array.isArray(next.journal)
    ? next.journal.slice(0, 140)
    : fresh.journal;
  next.enemies = [];
  next.drops = Array.isArray(next.drops) ? next.drops.slice(0, 60) : [];
  next.effects = [];
  next.hazards = [];
  return next;
}

async function saveGame(manual = false) {
  const payload = {
    ...state,
    savedAt: new Date().toISOString(),
    enemies: [],
    expeditionNodes: [],
    expeditionNodeFloor: "",
    effects: [],
    hazards: [],
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  let remote = false;
  if (location.protocol === "http:" || location.protocol === "https:") {
    try {
      const response = await fetch(SAVE_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      remote = response.ok;
    } catch {
      remote = false;
    }
  }
  ui.saveStatus.textContent =
    (remote ? "EXE/로컬 서버 저장 완료" : "브라우저 저장 완료") +
    ` · ${new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}`;
  if (manual)
    toast(
      remote
        ? "저장했습니다. EXE에서는 사용자 데이터 폴더에 보관됩니다."
        : "저장했습니다. 현재 브라우저 저장소에 보관됩니다.",
    );
}

function currentZone() {
  return zoneMap[state.zone] || zoneMap.lumen;
}

function currentQuest() {
  return QUESTS[state.questIndex] || null;
}

function activeExpedition() {
  return state.expedition?.active ? state.expedition : null;
}

function expeditionModifier(expedition = activeExpedition()) {
  return expedition
    ? EXPEDITION_MODIFIERS.find((item) => item.id === expedition.modifier)
    : null;
}

function echoTrialEntry() {
  if (!state.echoTrials) state.echoTrials = initialEchoTrials();
  const entry = state.echoTrials;
  const activeId =
    typeof entry.active === "string" ? entry.active : entry.active?.id;
  entry.active = ECHO_TRIALS.some((trial) => trial.id === activeId)
    ? {
        id: activeId,
        startedAt: Math.max(0, Number(entry.active?.startedAt) || 0),
      }
    : null;
  entry.cleared = Array.isArray(entry.cleared)
    ? [...new Set(entry.cleared)].filter((id) =>
        ECHO_TRIALS.some((trial) => trial.id === id),
      )
    : [];
  return entry;
}

function echoTrialSpec(id) {
  return ECHO_TRIALS.find((trial) => trial.id === id) || null;
}

function echoTrialTierInfo(trial) {
  return ECHO_TRIAL_TIERS[trial?.tierIndex || 0] || ECHO_TRIAL_TIERS[0];
}

function clearedEchoTrialIds() {
  return echoTrialEntry().cleared;
}

function echoTrialCleared(trial) {
  return Boolean(trial && clearedEchoTrialIds().includes(trial.id));
}

function clearedEchoTrialCount(zoneId = "") {
  const cleared = new Set(clearedEchoTrialIds());
  return ECHO_TRIALS.filter(
    (trial) => cleared.has(trial.id) && (!zoneId || trial.zone === zoneId),
  ).length;
}

function previousEchoTrial(trial) {
  if (!trial || trial.tierIndex <= 0) return null;
  return ECHO_TRIALS.find(
    (item) => item.act === trial.act && item.tierIndex === trial.tierIndex - 1,
  );
}

function echoTrialUnlocked(trial) {
  if (!trial || completedActCount() < trial.act) return false;
  const previous = previousEchoTrial(trial);
  return !previous || clearedEchoTrialIds().includes(previous.id);
}

function echoTrialUnlockText(trial) {
  if (!trial) return "";
  if (completedActCount() < trial.act) return trial.unlock;
  const previous = previousEchoTrial(trial);
  if (previous && !clearedEchoTrialIds().includes(previous.id))
    return previous.title;
  return "도전 가능";
}

function activeEchoTrial() {
  const active = echoTrialEntry().active;
  const trial = active ? echoTrialSpec(active.id) : null;
  return trial
    ? {
        ...trial,
        startedAt: Math.max(0, Number(active.startedAt) || 0),
      }
    : null;
}

function echoTrialModifier(trial) {
  const tier = echoTrialTierInfo(trial);
  const actScale = 1 + Math.max(0, (trial?.act || 1) - 1) * 0.035;
  return {
    color: tier.color,
    hp: tier.hp * actScale,
    atk: tier.atk * (1 + Math.max(0, (trial?.act || 1) - 1) * 0.022),
    def: tier.def + Math.floor((trial?.act || 1) / 3),
    reward: tier.reward,
  };
}

function echoTrialMaterial(trial) {
  const rank = trial?.act || 1;
  const tierIndex = trial?.tierIndex || 0;
  if (tierIndex >= 2) {
    if (rank >= 14) return "dawnPrism";
    if (rank >= 9) return "abyssCore";
    return "starDust";
  }
  if (tierIndex === 1) {
    if (rank >= 10) return "abyssCore";
    if (rank >= 5) return "starDust";
    return "oathSteel";
  }
  if (rank >= 12) return "dawnGinseng";
  if (rank >= 8) return "riftBloom";
  if (rank >= 4) return "guardianThread";
  return "greenHerb";
}

function echoTrialReward(trial, repeat = false) {
  const tier = echoTrialTierInfo(trial);
  const rank = trial?.act || 1;
  const rewardMult = tier.reward * (repeat ? 0.45 : 1);
  const material = echoTrialMaterial(trial);
  return {
    xp: Math.round((320 + rank * 95) * rewardMult),
    gold: Math.round((180 + rank * 62) * rewardMult),
    ...(repeat ? {} : { renown: tier.renown }),
    item:
      !repeat && (trial?.tierIndex || 0) === 0
        ? BOSS_REWARDS[rank - 1] || material
        : material,
    itemCount: repeat
      ? 1
      : Math.max(1, Math.ceil(rank / 7)) + (trial?.tierIndex >= 2 ? 1 : 0),
  };
}

function expeditionNodeMeta(kind) {
  return (
    EXPEDITION_NODE_TYPES.find((item) => item.kind === kind) ||
    EXPEDITION_NODE_TYPES[0]
  );
}

function worldEventMeta(kind) {
  return (
    WORLD_EVENT_TYPES.find((item) => item.kind === kind) || WORLD_EVENT_TYPES[0]
  );
}

function activeWorldEvent() {
  return state.worldEvent?.active && state.worldEvent.zone === state.zone
    ? state.worldEvent
    : null;
}

function companionSpec(id = state.activeCompanion) {
  return COMPANIONS.find((companion) => companion.id === id) || null;
}

function companionEntry(id = state.activeCompanion) {
  if (!state.companions) state.companions = initialCompanions();
  if (!state.companions[id])
    state.companions[id] = { unlocked: false, level: 1, xp: 0, cooldown: 0 };
  return state.companions[id];
}

function companionMissionEntry() {
  if (!state.companionMissions)
    state.companionMissions = initialCompanionMissions();
  if (!Array.isArray(state.companionMissions.claimed))
    state.companionMissions.claimed = [];
  return state.companionMissions;
}

function companionMissionClaimedIds() {
  return companionMissionEntry().claimed;
}

function companionMissionsFor(id) {
  return COMPANION_MISSIONS.filter((mission) => mission.companion === id);
}

function companionMissionProgress(mission) {
  const current = Math.max(0, Number(mission.progress?.() || 0));
  return {
    current: Math.min(current, mission.required),
    required: mission.required,
    ready: current >= mission.required,
  };
}

function claimedCompanionMissionCount(id = "") {
  const claimed = companionMissionClaimedIds();
  return id
    ? claimed.filter((missionId) =>
        companionMissionsFor(id).some((mission) => mission.id === missionId),
      ).length
    : claimed.length;
}

function companionMissionBonus(field, companionId = state.activeCompanion) {
  const claimed = new Set(companionMissionClaimedIds());
  return companionMissionsFor(companionId)
    .filter((mission) => claimed.has(mission.id))
    .reduce((sum, mission) => sum + (Number(mission.stats?.[field]) || 0), 0);
}

function activeCompanion() {
  const spec = companionSpec();
  const entry = spec ? companionEntry(spec.id) : null;
  return spec && entry?.unlocked ? { spec, entry } : null;
}

function companionXpForLevel(level) {
  return Math.floor(120 + level * level * 55);
}

function companionBonus(field) {
  const companion = activeCompanion();
  if (!companion) return 0;
  const level = companion.entry.level || 1;
  const base = companion.spec.stats?.[field] || 0;
  const growth = companion.spec.growth?.[field] || 0;
  const value =
    base +
    growth * Math.max(0, level - 1) +
    companionMissionBonus(field, companion.spec.id);
  return ["str", "vit", "wis", "agi", "atk", "def"].includes(field)
    ? Math.floor(value)
    : value;
}

function syncCompanionUnlocks(show = false) {
  if (!state.companions) state.companions = initialCompanions();
  const unlocked = [];
  COMPANIONS.forEach((companion) => {
    const entry = companionEntry(companion.id);
    if (!entry.unlocked && state.questIndex >= companion.unlockQuest) {
      entry.unlocked = true;
      entry.level = Math.max(1, entry.level || 1);
      entry.xp = Math.max(0, entry.xp || 0);
      unlocked.push(companion);
    }
  });
  if (!state.companions[state.activeCompanion]?.unlocked) {
    state.activeCompanion =
      COMPANIONS.find((companion) => state.companions[companion.id]?.unlocked)
        ?.id || "lia";
  }
  if (show && unlocked.length) {
    unlocked.forEach((companion) =>
      addJournalEntry({
        title: `${companion.name} 합류`,
        done: [
          `${companion.role} ${companion.name}이 서약자의 여정에 합류했습니다.`,
          companion.story,
        ],
      }),
    );
    toast(`${unlocked[0].name}이 동료로 합류했습니다.`);
  }
}

function sanctuaryLevel(id) {
  if (!state.sanctuary) state.sanctuary = initialSanctuary();
  return clamp(Math.floor(Number(state.sanctuary[id]) || 0), 0, 4);
}

function sanctuaryTotalLevel() {
  return SANCTUARY_FACILITIES.reduce(
    (sum, facility) => sum + sanctuaryLevel(facility.id),
    0,
  );
}

function sanctuaryBonus(field) {
  return SANCTUARY_FACILITIES.reduce((sum, facility) => {
    const level = sanctuaryLevel(facility.id);
    if (!level) return sum;
    const value =
      (facility.stats?.[field] || 0) * level +
      (facility.growth?.[field] || 0) * Math.max(0, level - 1);
    return sum + value;
  }, 0);
}

function sanctuaryCost(facility) {
  const level = sanctuaryLevel(facility.id);
  if (level >= 4) return null;
  const next = level + 1;
  const rareMaterial = next >= 4 && facility.material !== "dawnPrism";
  return {
    next,
    gold: Math.round(facility.baseGold * (1 + level * 0.82) + next * 140),
    material: facility.material,
    count: facility.baseMaterial + level * 2,
    extraMaterial: rareMaterial ? "dawnPrism" : "",
    extraCount: rareMaterial ? 1 : 0,
  };
}

function sanctuaryFacilityEffectText(facility) {
  const level = sanctuaryLevel(facility.id);
  if (!level) return "아직 보정 없음";
  const parts = Object.keys({
    ...(facility.stats || {}),
    ...(facility.growth || {}),
  })
    .map((field) => {
      const value =
        (facility.stats?.[field] || 0) * level +
        (facility.growth?.[field] || 0) * Math.max(0, level - 1);
      return statLabel(field, value);
    })
    .filter(Boolean);
  return parts.join(" · ");
}

function statLabel(field, value) {
  const labels = {
    str: "힘",
    vit: "체력",
    wis: "지혜",
    agi: "민첩",
    atk: "공격",
    def: "방어",
    xpGain: "경험치",
    goldGain: "골드",
    dropChance: "장비 드롭",
    damageReduce: "피해 감소",
    mpRegen: "MP 회복",
    healingPower: "회복 효율",
    skillDamage: "서약 전술 피해",
    basicDamage: "기본 공격 피해",
    skillCost: "서약 전술 비용 감소",
    skillCd: "서약 전술 재사용 감소",
    shopDiscount: "상점 할인",
  };
  if (!labels[field]) return "";
  if (
    [
      "xpGain",
      "goldGain",
      "dropChance",
      "damageReduce",
      "healingPower",
      "skillDamage",
      "basicDamage",
      "shopDiscount",
    ].includes(field)
  )
    return `${labels[field]} +${Math.round(value * 1000) / 10}%`;
  if (field === "mpRegen") return `${labels[field]} +${value.toFixed(1)}/초`;
  if (field === "skillCost") return `${labels[field]} +${Math.floor(value)}`;
  if (field === "skillCd") return `${labels[field]} +${value.toFixed(2)}초`;
  return `${labels[field]} +${value < 1 ? value.toFixed(1) : Math.floor(value)}`;
}

function totalBestiaryKills() {
  return Object.values(state.bestiary || {}).reduce(
    (sum, entry) => sum + (entry.kills || 0),
    0,
  );
}

function knownBestiaryTypes() {
  return Object.values(state.bestiary || {}).filter((entry) => entry.kills > 0)
    .length;
}

function totalEliteKills() {
  return Object.values(state.bestiary || {}).reduce(
    (sum, entry) => sum + (entry.eliteKills || 0),
    0,
  );
}

function bestiaryResearchTier(type) {
  const kills = Math.max(0, Math.floor(state.bestiary?.[type]?.kills || 0));
  return BESTIARY_RESEARCH_STAGES.filter((stage) => kills >= stage.kills)
    .length;
}

function totalBestiaryResearchTier() {
  return Object.keys(ENEMIES).reduce(
    (sum, type) => sum + bestiaryResearchTier(type),
    0,
  );
}

function bestiaryResearchStage(type) {
  const tier = bestiaryResearchTier(type);
  return tier > 0 ? BESTIARY_RESEARCH_STAGES[tier - 1] : null;
}

function bestiaryNextResearchStage(type) {
  const tier = bestiaryResearchTier(type);
  return BESTIARY_RESEARCH_STAGES[tier] || null;
}

function bestiaryDamageBonus(enemy) {
  return bestiaryResearchTier(enemy?.type) * 0.025;
}

function bestiaryDefenseBonus(enemy) {
  return Math.min(0.1, bestiaryResearchTier(enemy?.type) * 0.018);
}

function bestiaryDropBonus(enemy) {
  const tier = bestiaryResearchTier(enemy?.type);
  return tier >= 3 ? 0.004 + (tier - 3) * 0.003 : 0;
}

function bestiaryRewardBonus(enemy, field) {
  const tier = bestiaryResearchTier(enemy?.type);
  if (tier < 4) return 0;
  if (field === "xpGain" || field === "goldGain") return 0.018;
  return 0;
}

function bestiaryResearchBonusText(type) {
  const tier = bestiaryResearchTier(type);
  const parts = [];
  if (tier >= 1) parts.push(`피해 +${Math.round(tier * 2.5 * 10) / 10}%`);
  if (tier >= 2)
    parts.push(
      `받는 피해 -${Math.round(bestiaryDefenseBonus({ type }) * 1000) / 10}%`,
    );
  if (tier >= 3)
    parts.push(
      `고유 장비 드롭 +${Math.round(bestiaryDropBonus({ type }) * 1000) / 10}%`,
    );
  if (tier >= 4) parts.push("경험치/골드 +1.8%");
  return (
    parts.join(" · ") || "연구 단계가 열리면 해당 몬스터 대응 보정이 생깁니다."
  );
}

function bestiaryLore(type) {
  const enemy = ENEMIES[type] || {};
  const stage = bestiaryResearchStage(type);
  if (!stage)
    return `${enemy.name || "몬스터"}의 흔적을 아직 충분히 기록하지 못했습니다.`;
  return `${enemy.name} ${stage.name}: ${stage.desc}`;
}

function bountyTarget(zoneId, tier = 1) {
  const zone = zoneMap?.[zoneId] || ZONES.find((item) => item.id === zoneId);
  if (!zone?.enemies?.length) return "";
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((item) => item.id === zoneId),
  );
  return zone.enemies[(zoneIndex + Math.max(1, tier)) % zone.enemies.length];
}

function bountyEntry(zoneId = state.zone) {
  if (!state.bounties) state.bounties = initialBounties();
  if (!state.bounties[zoneId]) {
    state.bounties[zoneId] = {
      target: bountyTarget(zoneId, 1),
      progress: 0,
      tier: 1,
      claimed: 0,
    };
  }
  const entry = state.bounties[zoneId];
  entry.tier = Math.max(1, Math.floor(Number(entry.tier) || 1));
  entry.progress = Math.max(0, Math.floor(Number(entry.progress) || 0));
  entry.claimed = Math.max(0, Math.floor(Number(entry.claimed) || 0));
  if (!zoneMap[zoneId]?.enemies?.includes(entry.target)) {
    entry.target = bountyTarget(zoneId, entry.tier);
    entry.progress = 0;
  }
  return entry;
}

function bountyRequirement(zoneId = state.zone) {
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((zone) => zone.id === zoneId),
  );
  const tier = bountyEntry(zoneId).tier || 1;
  return 6 + Math.floor(zoneIndex / 2) + tier * 3;
}

function bountyReward(zoneId = state.zone) {
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((zone) => zone.id === zoneId),
  );
  const tier = bountyEntry(zoneId).tier || 1;
  const material =
    zoneIndex >= 14
      ? "dawnPrism"
      : zoneIndex >= 9
        ? "abyssCore"
        : zoneIndex >= 5
          ? "starDust"
          : tier % 2
            ? "oathSteel"
            : "guardianThread";
  return {
    xp: Math.round(180 + (zoneIndex + 1) * 58 + tier * 95),
    gold: Math.round(140 + (zoneIndex + 1) * 46 + tier * 72),
    renown: 1 + Math.floor(tier / 2),
    item: material,
    itemCount: tier >= 8 ? 2 : 1,
  };
}

function totalBountyClaims() {
  return Object.values(state.bounties || {}).reduce(
    (sum, entry) => sum + (entry.claimed || 0),
    0,
  );
}

function maxBountyTier() {
  return Math.max(
    1,
    ...Object.values(state.bounties || {}).map(
      (entry) => Number(entry.tier) || 1,
    ),
  );
}

function huntPlanId(zoneId, target, kind) {
  return `${zoneId}:${target}:${kind}`;
}

function huntPlanSpec(id) {
  const [zoneId, target, kind] = String(id || "").split(":");
  const zone = zoneMap[zoneId];
  const type = HUNT_PLAN_TYPES[kind];
  if (!zone?.enemies?.includes(target) || !ENEMIES[target] || !type)
    return null;
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((item) => item.id === zoneId),
  );
  return {
    id: huntPlanId(zoneId, target, kind),
    zoneId,
    zone,
    zoneIndex,
    target,
    enemy: ENEMIES[target],
    kind,
    type,
    title: `${zone.name} ${type.name}`,
  };
}

function normalizeHuntPlans(save) {
  const result = initialHuntPlans();
  result.completed = Math.max(0, Math.floor(Number(save?.completed) || 0));
  const active = save?.active;
  const spec = active ? huntPlanSpec(active.id) : null;
  if (spec) {
    result.active = {
      id: spec.id,
      progress: Math.max(0, Math.floor(Number(active.progress) || 0)),
      startedAt: Math.max(0, Math.floor(Number(active.startedAt) || 0)),
    };
  }
  return result;
}

function ensureHuntPlans() {
  if (!state.huntPlans || typeof state.huntPlans !== "object")
    state.huntPlans = initialHuntPlans();
  state.huntPlans.completed = Math.max(
    0,
    Math.floor(Number(state.huntPlans.completed) || 0),
  );
  if (state.huntPlans.active && !huntPlanSpec(state.huntPlans.active.id))
    state.huntPlans.active = null;
  return state.huntPlans;
}

function huntPlanResearchTarget(zone) {
  return (zone.enemies || [])
    .filter((type) => ENEMIES[type])
    .sort((left, right) => {
      const leftTier = bestiaryResearchTier(left);
      const rightTier = bestiaryResearchTier(right);
      if (leftTier !== rightTier) return leftTier - rightTier;
      const leftKills = state.bestiary?.[left]?.kills || 0;
      const rightKills = state.bestiary?.[right]?.kills || 0;
      if (leftKills !== rightKills) return leftKills - rightKills;
      return left.localeCompare(right);
    })[0];
}

function huntPlanTrophyTarget(zoneId) {
  const zone = zoneMap[zoneId];
  const bounty = state.bounties?.[zoneId];
  if (bounty?.target && zone?.enemies?.includes(bounty.target))
    return bounty.target;
  return (
    (zone?.enemies || []).find((type) => MONSTER_EQUIPMENT_DROPS[type]) ||
    zone?.enemies?.[0] ||
    ""
  );
}

function huntPlanStabilityTarget(zone, zoneIndex) {
  const enemies = (zone.enemies || []).filter((type) => ENEMIES[type]);
  if (!enemies.length) return "";
  const offset = (ensureHuntPlans().completed || 0) + zoneIndex;
  return enemies[offset % enemies.length];
}

function huntPlanCandidates() {
  const zoneIds = [
    state.zone,
    ...(Array.isArray(state.unlockedZones) ? state.unlockedZones : []),
  ].filter((zoneId, index, array) => array.indexOf(zoneId) === index);
  const cards = [];
  zoneIds
    .filter((zoneId) => zoneMap[zoneId]?.enemies?.length)
    .slice(0, 8)
    .forEach((zoneId) => {
      const zone = zoneMap[zoneId];
      const zoneIndex = Math.max(
        0,
        ZONES.findIndex((item) => item.id === zoneId),
      );
      const researchTarget = huntPlanResearchTarget(zone);
      const trophyTarget = huntPlanTrophyTarget(zoneId);
      const stabilityTarget = huntPlanStabilityTarget(zone, zoneIndex);
      [
        [researchTarget, "research"],
        [trophyTarget, "trophy"],
        [stabilityTarget, "stability"],
      ].forEach(([target, kind]) => {
        const spec = huntPlanSpec(huntPlanId(zoneId, target, kind));
        if (spec && !cards.some((item) => item.id === spec.id))
          cards.push(spec);
      });
    });
  return cards.slice(0, 15);
}

function huntPlanMaterial(spec) {
  if (MONSTER_MATERIAL_DROPS[spec.target]?.item)
    return MONSTER_MATERIAL_DROPS[spec.target].item;
  if (spec.zoneIndex >= 14) return "dawnPrism";
  if (spec.zoneIndex >= 9) return "abyssCore";
  if (spec.zoneIndex >= 5) return "starDust";
  return spec.kind === "research" ? "guardianThread" : "oathSteel";
}

function huntPlanRequirement(spec) {
  if (!spec) return 1;
  if (spec.kind === "research") {
    const kills = state?.bestiary?.[spec.target]?.kills || 0;
    const nextStage = BESTIARY_RESEARCH_STAGES.find(
      (stage) => kills < stage.kills,
    );
    return clamp(
      nextStage ? nextStage.kills - kills : 18 + spec.zoneIndex,
      6,
      38,
    );
  }
  if (spec.kind === "trophy") {
    const bountyTier = state?.bounties?.[spec.zoneId]?.tier || 1;
    return clamp(12 + spec.zoneIndex + bountyTier * 2, 10, 46);
  }
  const stabilityTier = state?.regionStability
    ? regionStabilityTier(spec.zoneId)
    : 0;
  return clamp(10 + Math.floor(spec.zoneIndex / 2) + stabilityTier * 5, 8, 34);
}

function huntPlanReward(spec) {
  const required = huntPlanRequirement(spec);
  const material = huntPlanMaterial(spec);
  const kindBonus =
    spec.kind === "trophy" ? 1.18 : spec.kind === "stability" ? 1.08 : 1;
  return {
    xp: Math.round(
      (115 + (spec.zoneIndex + 1) * 52 + required * 18) * kindBonus,
    ),
    gold: Math.round(
      (90 + (spec.zoneIndex + 1) * 44 + required * 15) * kindBonus,
    ),
    renown:
      1 + Math.floor(spec.zoneIndex / 6) + (spec.kind === "stability" ? 1 : 0),
    item: material,
    itemCount: spec.kind === "trophy" || spec.zoneIndex >= 9 ? 2 : 1,
  };
}

function activeHuntPlan() {
  const plans = ensureHuntPlans();
  const active = plans.active;
  const spec = active ? huntPlanSpec(active.id) : null;
  if (!spec) {
    plans.active = null;
    return null;
  }
  const required = huntPlanRequirement(spec);
  active.progress = clamp(
    Math.floor(Number(active.progress) || 0),
    0,
    required,
  );
  return {
    ...spec,
    progress: active.progress,
    required,
    ready: active.progress >= required,
    startedAt: active.startedAt || 0,
  };
}

function activeHuntPlanForEnemy(enemy) {
  const plan = activeHuntPlan();
  if (!plan || !enemy) return null;
  if (plan.zoneId !== state.zone || plan.target !== enemy.type) return null;
  return plan;
}

function huntPlanBonus(enemy, field) {
  const plan = activeHuntPlanForEnemy(enemy);
  if (!plan) return 0;
  const bonuses = {
    research: {
      xpGain: 0.08,
      goldGain: 0.03,
      equipmentDrop: 0.012,
      runeDrop: 0.008,
      materialDrop: 0.035,
    },
    trophy: {
      xpGain: 0.025,
      goldGain: 0.025,
      equipmentDrop: 0.035,
      runeDrop: 0.016,
      materialDrop: 0.025,
    },
    stability: {
      xpGain: 0.03,
      goldGain: 0.08,
      equipmentDrop: 0.006,
      runeDrop: 0.004,
      materialDrop: 0.08,
    },
  };
  return bonuses[plan.kind]?.[field] || 0;
}

function totalHuntPlanClaims() {
  return ensureHuntPlans().completed || 0;
}

function totalForageHarvests() {
  if (!state.gathering) state.gathering = initialGathering();
  return Math.max(0, Math.floor(Number(state.gathering.harvested) || 0));
}

function totalAlchemyBrews() {
  if (!state.alchemy) state.alchemy = initialAlchemy();
  return Math.max(0, Math.floor(Number(state.alchemy.brewed) || 0));
}

function initialGearLoadouts() {
  return GEAR_LOADOUT_SLOTS.map((slot) => ({
    id: slot.id,
    name: slot.name,
    equipment: { weapon: "", armor: "", charm: "" },
  }));
}

function cleanGearEquipment(equipment = {}, requireOwned = false) {
  const next = { weapon: "", armor: "", charm: "" };
  Object.keys(next).forEach((type) => {
    const id = String(equipment?.[type] || "");
    if (!id || ITEMS[id]?.type !== type || !isGearItem(ITEMS[id])) return;
    if (requireOwned && !gearItemAvailable(id)) return;
    next[type] = id;
  });
  return next;
}

function normalizeGearLoadouts(loadouts) {
  const source = Array.isArray(loadouts) ? loadouts : [];
  return GEAR_LOADOUT_SLOTS.map((slot, index) => {
    const raw =
      source.find((entry) => entry?.id === slot.id) || source[index] || {};
    const name = String(raw.name || slot.name)
      .trim()
      .slice(0, 12);
    return {
      id: slot.id,
      name: name || slot.name,
      equipment: cleanGearEquipment(raw.equipment || {}),
    };
  });
}

function gearLoadouts() {
  state.player.gearLoadouts = normalizeGearLoadouts(state.player.gearLoadouts);
  return state.player.gearLoadouts;
}

function gearItemAvailable(id) {
  if (!id || !isGearItem(ITEMS[id])) return false;
  return (
    (state.player.inventory?.[id] || 0) > 0 || equippedGearIds().includes(id)
  );
}

function gearCollectionIds() {
  const ids = new Set(equippedGearIds());
  Object.entries(state.player.inventory || {}).forEach(([id, count]) => {
    if (count > 0 && isGearItem(ITEMS[id])) ids.add(id);
  });
  return [...ids].sort((a, b) =>
    String(ITEMS[a]?.name || a).localeCompare(String(ITEMS[b]?.name || b)),
  );
}

function ownedGearCount() {
  return gearCollectionIds().length;
}

function ownedGearRarityCount(rarity) {
  return gearCollectionIds().filter((id) => ITEMS[id]?.rarity === rarity)
    .length;
}

function salvagedGearCount() {
  return Math.max(0, Math.floor(Number(state.player.salvagedGear) || 0));
}

function ownedSetItemCount() {
  const setItems = new Set(EQUIPMENT_SETS.flatMap((set) => set.items));
  return gearCollectionIds().filter((id) => setItems.has(id)).length;
}

function ownedLegendaryEquipmentCount() {
  return ownedGearRarityCount("legend");
}

function gearCollectionBonus(field) {
  const count = ownedGearCount();
  let total = GEAR_COLLECTION_TIERS.reduce(
    (sum, tier) => sum + (count >= tier.count ? tier.stats[field] || 0 : 0),
    0,
  );
  if (field === "dropChance") {
    total += Math.min(
      0.012,
      ownedGearRarityCount("epic") * 0.0005 +
        ownedGearRarityCount("legend") * 0.0012,
    );
  }
  if (field === "xpGain" || field === "goldGain") {
    total += Math.min(0.018, Math.floor(count / 8) * 0.003);
  }
  return total;
}

function gearMasteryEntry(id, create = true) {
  if (!isGearItem(ITEMS[id])) return { level: 0, xp: 0 };
  if (!state.player.gearMastery) state.player.gearMastery = {};
  if (!state.player.gearMastery[id] && !create) return { level: 0, xp: 0 };
  const entry = state.player.gearMastery[id] || { level: 0, xp: 0 };
  entry.level = clamp(Math.floor(Number(entry.level) || 0), 0, 10);
  entry.xp = Math.max(0, Number(entry.xp) || 0);
  state.player.gearMastery[id] = entry;
  return entry;
}

function gearMasteryLevel(id) {
  return gearMasteryEntry(id).level || 0;
}

function gearMasteryXpForLevel(id, level = gearMasteryLevel(id)) {
  const item = ITEMS[id] || {};
  const rarityMult = { common: 1, rare: 1.25, epic: 1.55, legend: 1.95 }[
    item.rarity || "common"
  ];
  return Math.round((160 + (level + 1) * (level + 1) * 95) * rarityMult);
}

function gearMasteryBonus(id, field) {
  const item = ITEMS[id];
  const level = gearMasteryEntry(id, false).level || 0;
  if (!item || !level) return 0;
  if (field === "atk" && item.type === "weapon") return level * 2;
  if (field === "def" && item.type === "armor") return level * 2;
  if (field === "atk" && item.type === "charm") return Math.floor(level / 2);
  if (field === "def" && item.type === "charm") return Math.floor(level / 2);
  if (["str", "vit", "wis", "agi"].includes(field) && item[field])
    return Math.floor((level + 1) / 3);
  return 0;
}

function gearMasteryText(id) {
  if (!isGearItem(ITEMS[id])) return "";
  const owned =
    (state.player.inventory?.[id] || 0) > 0 || equippedGearIds().includes(id);
  if (!owned && !state.player.gearMastery?.[id]) return "";
  const entry = gearMasteryEntry(id);
  if (entry.level >= 10) return "숙련 Lv.10 · 완성";
  return `숙련 Lv.${entry.level} · ${Math.floor(entry.xp)}/${gearMasteryXpForLevel(id, entry.level)}`;
}

function equippedGearIds() {
  return Object.values(state.player.equipment || {}).filter(
    (id) => id && isGearItem(ITEMS[id]),
  );
}

function addGearMasteryXp(amount = 0) {
  const ids = equippedGearIds();
  if (!ids.length || amount <= 0) return;
  const gained = Math.max(1, Math.round(amount));
  const leveled = [];
  ids.forEach((id) => {
    const entry = gearMasteryEntry(id);
    if (entry.level >= 10) return;
    entry.xp += gained;
    while (
      entry.level < 10 &&
      entry.xp >= gearMasteryXpForLevel(id, entry.level)
    ) {
      entry.xp -= gearMasteryXpForLevel(id, entry.level);
      entry.level += 1;
      leveled.push(id);
    }
    if (entry.level >= 10) entry.xp = 0;
  });
  if (leveled.length) {
    const id = leveled[0];
    showEffect(
      state.player.x,
      state.player.y - 92,
      `${ITEMS[id].name} 숙련 Lv.${gearMasteryLevel(id)}`,
      rarityInfo(ITEMS[id]).color,
    );
    syncTitleUnlocks(true);
  }
}

function totalGearMasteryLevel() {
  return Object.values(state.player.gearMastery || {}).reduce(
    (sum, entry) => sum + (Number(entry.level) || 0),
    0,
  );
}

function maxGearMasteryLevel() {
  return Math.max(
    0,
    ...Object.values(state.player.gearMastery || {}).map(
      (entry) => Number(entry.level) || 0,
    ),
  );
}

function npcBondSpec(id) {
  return NPC_BONDS.find((bond) => bond.id === id) || null;
}

function npcBondEntry(id) {
  if (!state.npcBonds) state.npcBonds = initialNpcBonds();
  if (!state.npcBonds[id]) state.npcBonds[id] = { level: 0, gifts: 0 };
  const entry = state.npcBonds[id];
  entry.level = clamp(Math.floor(Number(entry.level) || 0), 0, 5);
  entry.gifts = Math.max(0, Math.floor(Number(entry.gifts) || 0));
  return entry;
}

function totalNpcBondLevel() {
  return NPC_BONDS.reduce(
    (sum, bond) => sum + (npcBondEntry(bond.id).level || 0),
    0,
  );
}

function maxNpcBondLevel() {
  return Math.max(0, ...NPC_BONDS.map((bond) => npcBondEntry(bond.id).level));
}

function completedNpcBondCount() {
  return NPC_BONDS.filter((bond) => npcBondEntry(bond.id).level >= 5).length;
}

function npcBondBonus(field) {
  return NPC_BONDS.reduce((sum, bond) => {
    const level = npcBondEntry(bond.id).level || 0;
    return sum + (bond.stats?.[field] || 0) * level;
  }, 0);
}

function npcBondUnlocked(bond) {
  return Boolean(bond && state.unlockedZones.includes(bond.zone));
}

function npcBondGiftCost(bond) {
  const level = npcBondEntry(bond.id).level || 0;
  const next = Math.min(5, level + 1);
  return {
    gold: Math.round(120 + (bond.zoneIndex + 1) * 52 + next * next * 58),
    material: bond.material,
    count: 1 + Math.floor((bond.zoneIndex + next + bond.npcIndex) / 5),
  };
}

function npcBondEffectText(bond, level = npcBondEntry(bond.id).level) {
  const parts = Object.entries(bond.stats || {})
    .filter(([field, value]) => {
      const total = value * Math.max(1, level);
      return (
        !["str", "vit", "wis", "agi", "atk", "def"].includes(field) ||
        Math.floor(total) > 0
      );
    })
    .map(([field, value]) => statLabel(field, value * Math.max(1, level)))
    .filter(Boolean);
  return parts.join(" · ");
}

function craftedRecipeIds() {
  if (!state.crafting) state.crafting = initialCrafting();
  state.crafting.crafted = Array.isArray(state.crafting.crafted)
    ? [...new Set(state.crafting.crafted)].filter((id) =>
        CRAFTING_RECIPES.some((recipe) => recipe.id === id),
      )
    : [];
  return state.crafting.crafted;
}

function craftedRecipeCount() {
  return craftedRecipeIds().length;
}

function craftedLegendaryRecipeCount() {
  return CRAFTING_RECIPES.filter(
    (recipe) =>
      craftedRecipeIds().includes(recipe.id) &&
      ITEMS[recipe.output]?.rarity === "legend",
  ).length;
}

function isCraftedGear(id) {
  return CRAFTING_RECIPES.some(
    (recipe) => recipe.output === id && isGearItem(ITEMS[id]),
  );
}

function recipeUnlockStatus(recipe) {
  const unlock = recipe.unlock || {};
  const checks = [];
  if (unlock.questIndex)
    checks.push({
      text: `메인 ${unlock.questIndex}개 완료`,
      ok: state.questIndex >= unlock.questIndex,
    });
  if (unlock.memories)
    checks.push({
      text: `기억 조각 ${unlock.memories}개`,
      ok: collectedMemoryCount() >= unlock.memories,
    });
  if (unlock.chronicles)
    checks.push({
      text: `지역 연대기 ${unlock.chronicles}개`,
      ok: claimedChronicleCount() >= unlock.chronicles,
    });
  if (unlock.expeditions)
    checks.push({
      text: `균열 정복 ${unlock.expeditions}회`,
      ok: (state.expeditionLog || []).length >= unlock.expeditions,
    });
  if (unlock.runes)
    checks.push({
      text: `각인 ${unlock.runes}종 보유`,
      ok: ownedRuneCount() >= unlock.runes,
    });
  if (unlock.crafted)
    checks.push({
      text: `제작 ${unlock.crafted}회 완료`,
      ok: craftedRecipeCount() >= unlock.crafted,
    });
  if (unlock.sanctuaryTotal)
    checks.push({
      text: `성소 재건 합계 ${unlock.sanctuaryTotal}`,
      ok: sanctuaryTotalLevel() >= unlock.sanctuaryTotal,
    });
  Object.entries(unlock.stability || {}).forEach(([zoneId, value]) => {
    checks.push({
      text: `${zoneMap[zoneId]?.name || zoneId} 안정도 ${value}`,
      ok: regionStabilityValue(zoneId) >= value,
    });
  });
  Object.entries(unlock.sanctuary || {}).forEach(([facilityId, value]) => {
    const facility = SANCTUARY_FACILITIES.find(
      (item) => item.id === facilityId,
    );
    checks.push({
      text: `${facility?.name || facilityId} Lv.${value}`,
      ok: sanctuaryLevel(facilityId) >= value,
    });
  });
  return checks;
}

function recipeUnlocked(recipe) {
  return recipeUnlockStatus(recipe).every((item) => item.ok);
}

function recipeCostStatus(recipe) {
  const costs = [
    {
      text: `${recipe.gold || 0}G`,
      ok: state.player.gold >= (recipe.gold || 0),
    },
    ...Object.entries(recipe.materials || {}).map(([id, count]) => ({
      text: `${ITEMS[id]?.name || id} ${state.player.inventory[id] || 0}/${count}`,
      ok: (state.player.inventory[id] || 0) >= count,
    })),
  ];
  return costs;
}

function recipeAffordable(recipe) {
  return recipeCostStatus(recipe).every((item) => item.ok);
}

function recipeAlreadyCrafted(recipe) {
  return Boolean(recipe.unique && craftedRecipeIds().includes(recipe.id));
}

function recipeStatusText(recipe) {
  const unlocks = recipeUnlockStatus(recipe);
  const unlockText = unlocks.length
    ? unlocks
        .map((item) => `${item.ok ? "완료" : "필요"} ${item.text}`)
        .join(" · ")
    : "기본 해금";
  const costs = recipeCostStatus(recipe)
    .map((item) => `${item.ok ? "보유" : "부족"} ${item.text}`)
    .join(" · ");
  return { unlockText, costText: costs || "비용 없음" };
}

function craftRecipe(id) {
  const recipe = CRAFTING_RECIPES.find((item) => item.id === id);
  if (!recipe) return;
  if (!recipeUnlocked(recipe))
    return toast("아직 제작 조건이 충족되지 않았습니다.");
  if (recipeAlreadyCrafted(recipe))
    return toast("이미 완성한 고유 제작식입니다.");
  if (!recipeAffordable(recipe)) return toast("제작 재료나 골드가 부족합니다.");
  state.player.gold -= recipe.gold || 0;
  Object.entries(recipe.materials || {}).forEach(([itemId, count]) => {
    state.player.inventory[itemId] =
      (state.player.inventory[itemId] || 0) - count;
  });
  addInventoryItem(recipe.output, recipe.outputCount || 1);
  if (recipe.unique) craftedRecipeIds().push(recipe.id);
  const item = ITEMS[recipe.output];
  showEffect(
    state.player.x,
    state.player.y - 92,
    `${item.name} 제작`,
    rarityInfo(item).color,
  );
  addJournalEntry({
    title: `공방 제작: ${recipe.name}`,
    done: [
      `${recipe.desc} ${item.name}${recipe.outputCount ? ` x${recipe.outputCount}` : ""}을 완성했습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${item.name} 제작 완료`);
  openCrafting();
}

function brewAlchemyRecipe(id) {
  const recipe = ALCHEMY_RECIPES.find((item) => item.id === id);
  if (!recipe) return;
  if (!recipeUnlocked(recipe))
    return toast("아직 연금 제작 조건이 충족되지 않았습니다.");
  if (!recipeAffordable(recipe)) return toast("연금 재료나 골드가 부족합니다.");
  if (!state.alchemy) state.alchemy = initialAlchemy();
  if (!state.alchemy.recipes) state.alchemy.recipes = {};
  state.player.gold -= recipe.gold || 0;
  Object.entries(recipe.materials || {}).forEach(([itemId, count]) => {
    state.player.inventory[itemId] =
      (state.player.inventory[itemId] || 0) - count;
  });
  addInventoryItem(recipe.output, recipe.outputCount || 1);
  state.alchemy.brewed = totalAlchemyBrews() + 1;
  state.alchemy.recipes[recipe.id] =
    (state.alchemy.recipes[recipe.id] || 0) + 1;
  const item = ITEMS[recipe.output];
  showEffect(
    state.player.x,
    state.player.y - 92,
    `${item.name} 완성`,
    rarityInfo(item).color,
  );
  if ((state.alchemy.recipes[recipe.id] || 0) === 1) {
    addJournalEntry({
      title: `연금 제작: ${recipe.name}`,
      done: [
        `${recipe.desc} ${item.name}${recipe.outputCount ? ` x${recipe.outputCount}` : ""}을 준비했습니다.`,
      ],
    });
  }
  syncTitleUnlocks(true);
  toast(`${item.name} 제작 완료`);
  openAlchemy();
}

function ownedRuneCount() {
  return Object.entries(state.player.inventory || {}).filter(
    ([id, count]) => count > 0 && ITEMS[id]?.type === "rune",
  ).length;
}

function runeSlotCount() {
  return (
    1 + (state.questIndex >= 28 ? 1 : 0) + (state.questIndex >= 56 ? 1 : 0)
  );
}

function equippedRuneIds() {
  state.player.runes = Array.isArray(state.player.runes)
    ? [...new Set(state.player.runes)]
        .filter(
          (id) =>
            ITEMS[id]?.type === "rune" && (state.player.inventory[id] || 0) > 0,
        )
        .slice(0, runeSlotCount())
    : [];
  return state.player.runes;
}

function runeBonus(field) {
  return equippedRuneIds().reduce(
    (sum, id) => sum + (ITEMS[id]?.[field] || 0),
    0,
  );
}

function runeEffectText(id) {
  const item = ITEMS[id] || {};
  const parts = Object.keys(item)
    .filter(
      (field) => !["name", "type", "price", "rarity", "desc"].includes(field),
    )
    .map((field) => statLabel(field, item[field]))
    .filter(Boolean);
  return parts.join(" · ");
}

function titleSpec(id = state.titles?.equipped) {
  return OATH_TITLES.find((title) => title.id === id) || null;
}

function unlockedTitleIds() {
  if (!state.titles) state.titles = initialTitles();
  state.titles.unlocked = Array.isArray(state.titles.unlocked)
    ? [...new Set(["green_oath", ...state.titles.unlocked])]
    : ["green_oath"];
  return state.titles.unlocked;
}

function titleBonus(field) {
  const title = titleSpec();
  return title && unlockedTitleIds().includes(title.id)
    ? title.stats?.[field] || 0
    : 0;
}

function titleEffectText(title) {
  const parts = Object.entries(title.stats || {})
    .map(([field, value]) => statLabel(field, value))
    .filter(Boolean);
  return parts.length ? parts.join(" · ") : "보정 없음";
}

function syncTitleUnlocks(show = false) {
  const unlocked = unlockedTitleIds();
  const newly = [];
  OATH_TITLES.forEach((title) => {
    if (!unlocked.includes(title.id) && title.condition()) {
      unlocked.push(title.id);
      newly.push(title);
    }
  });
  state.titles.unlocked = [...new Set(unlocked)];
  if (
    !state.titles.equipped ||
    !state.titles.unlocked.includes(state.titles.equipped)
  )
    state.titles.equipped = state.titles.unlocked[0] || "green_oath";
  if (show && newly.length) {
    toast(`칭호 획득: ${newly[0].name}`);
    newly.forEach((title) =>
      addJournalEntry({
        title: `칭호 획득: ${title.name}`,
        done: [title.desc, `효과: ${titleEffectText(title)}`],
      }),
    );
  }
}

function collectedMemoryIds() {
  if (!state.memories) state.memories = initialMemories();
  state.memories.collected = Array.isArray(state.memories.collected)
    ? [...new Set(state.memories.collected)]
    : [];
  return state.memories.collected;
}

function collectedMemoryCount() {
  return collectedMemoryIds().length;
}

function chronicleClaimedIds() {
  if (!state.chronicles) state.chronicles = initialChronicles();
  state.chronicles.claimed = Array.isArray(state.chronicles.claimed)
    ? [...new Set(state.chronicles.claimed)]
    : [];
  return state.chronicles.claimed;
}

function claimedChronicleCount() {
  return chronicleClaimedIds().length;
}

function relicClaimedIds() {
  if (!state.relics) state.relics = initialRelics();
  state.relics.claimed = Array.isArray(state.relics.claimed)
    ? [...new Set(state.relics.claimed)].filter((id) =>
        REGION_RELICS.some((relic) => relic.id === id),
      )
    : [];
  return state.relics.claimed;
}

function restoredRelicCount() {
  return relicClaimedIds().length;
}

function sideStoryClaimedIds() {
  if (!state.sideStories) state.sideStories = initialSideStories();
  state.sideStories.claimed = Array.isArray(state.sideStories.claimed)
    ? [...new Set(state.sideStories.claimed)].filter((id) =>
        SIDE_STORIES.some((story) => story.id === id),
      )
    : [];
  return state.sideStories.claimed;
}

function claimedSideStoryCount() {
  return sideStoryClaimedIds().length;
}

function regionTrialClaimedIds() {
  if (!state.regionTrials) state.regionTrials = initialRegionTrials();
  state.regionTrials.claimed = Array.isArray(state.regionTrials.claimed)
    ? [...new Set(state.regionTrials.claimed)].filter((id) =>
        REGION_TRIALS.some((trial) => trial.id === id),
      )
    : [];
  return state.regionTrials.claimed;
}

function claimedRegionTrialCount(zoneId = "") {
  const claimed = new Set(regionTrialClaimedIds());
  return REGION_TRIALS.filter(
    (trial) => claimed.has(trial.id) && (!zoneId || trial.zone === zoneId),
  ).length;
}

function regionTrialRequired(trial) {
  const rank = trial.zoneIndex + 1;
  if (trial.metric === "ward") return 45 + trial.zoneIndex * 4;
  if (trial.metric === "supply") return 4 + Math.floor(rank / 2);
  if (trial.metric === "record") return 3 + Math.floor(rank / 4);
  return 1;
}

function regionTrialCurrent(trial) {
  if (trial.metric === "ward") {
    return (
      Math.floor(regionStabilityValue(trial.zone)) +
      zoneBestiaryKills(trial.zone)
    );
  }
  if (trial.metric === "supply") return zoneForageCount(trial.zone);
  if (trial.metric === "record") {
    return (
      zoneMemoryCount(trial.zone) +
      zoneChronicleCount(trial.zone) +
      zoneSideStoryClaimedCount(trial.zone) +
      zoneExpeditionCount(trial.zone)
    );
  }
  return 0;
}

function regionTrialProgress(trial) {
  const required = regionTrialRequired(trial);
  const current = Math.max(0, regionTrialCurrent(trial));
  return {
    current: Math.min(current, required),
    required,
    ready: current >= required,
  };
}

function trialBonus(field) {
  const claimed = new Set(regionTrialClaimedIds());
  return REGION_TRIALS.filter((trial) => claimed.has(trial.id)).reduce(
    (sum, trial) => sum + (Number(trial.stats?.[field]) || 0),
    0,
  );
}

function regionTrialReward(trial) {
  const rank = trial.zoneIndex + 1;
  const material =
    trial.material === "greenHerb" && rank >= 10
      ? "riftBloom"
      : trial.material === "greenHerb" && rank >= 5
        ? "mooncapMushroom"
        : trial.material === "starDust" && rank >= 12
          ? "abyssCore"
          : trial.material === "guardianThread" && rank >= 14
            ? "dawnPrism"
            : trial.material;
  return {
    xp: 240 + rank * 70 + trial.stageIndex * 110,
    gold: 180 + rank * 48 + trial.stageIndex * 90,
    renown: 1 + Math.floor(rank / 6),
    item: material,
    itemCount: rank >= 13 ? 3 : rank >= 7 ? 2 : 1,
  };
}

function zoneSideStoryClaimedCount(zoneId) {
  const claimed = new Set(sideStoryClaimedIds());
  return SIDE_STORIES.filter(
    (story) => story.zone === zoneId && claimed.has(story.id),
  ).length;
}

function zoneForageCount(zoneId) {
  if (!state.gathering) state.gathering = initialGathering();
  if (!state.gathering.zones) state.gathering.zones = {};
  state.gathering.zones[zoneId] = Math.max(
    0,
    Math.floor(Number(state.gathering.zones[zoneId]) || 0),
  );
  return state.gathering.zones[zoneId];
}

function zoneNpcBondLevel(zoneId) {
  return NPC_BONDS.filter((bond) => bond.zone === zoneId).reduce(
    (sum, bond) => sum + (npcBondEntry(bond.id).level || 0),
    0,
  );
}

function zoneBestiaryKills(zoneId) {
  const zone = zoneMap[zoneId];
  if (!zone?.enemies) return 0;
  return zone.enemies.reduce(
    (sum, type) => sum + (state.bestiary?.[type]?.kills || 0),
    0,
  );
}

function zoneMemoryCount(zoneId) {
  const collected = new Set(collectedMemoryIds());
  return MEMORY_FRAGMENTS.filter(
    (fragment) => fragment.zone === zoneId && collected.has(fragment.id),
  ).length;
}

function zoneChronicleCount(zoneId) {
  const claimed = new Set(chronicleClaimedIds());
  return REGIONAL_CHRONICLES.filter(
    (entry) => entry.zone === zoneId && claimed.has(entry.id),
  ).length;
}

function zoneRelicRestoredCount(zoneId) {
  const claimed = new Set(relicClaimedIds());
  return REGION_RELICS.filter(
    (relic) => relic.zone === zoneId && claimed.has(relic.id),
  ).length;
}

function zoneContractClaims(zoneId) {
  return Math.max(
    0,
    Math.floor(Number(state.contracts?.[zoneId]?.tier) || 1) - 1,
  );
}

function zoneBountyClaims(zoneId) {
  return Math.max(
    0,
    Math.floor(Number(state.bounties?.[zoneId]?.claimed) || 0),
  );
}

function zoneExpeditionCount(zoneId) {
  const zone = zoneMap[zoneId];
  return (state.expeditionLog || []).filter(
    (entry) => entry.zone === zoneId || entry.title?.includes(zone?.name || ""),
  ).length;
}

function commendationClaimedIds() {
  if (!state.commendations) state.commendations = initialCommendations();
  state.commendations.claimed = Array.isArray(state.commendations.claimed)
    ? [...new Set(state.commendations.claimed)].filter((id) =>
        REGION_COMMENDATIONS.some((item) => item.id === id),
      )
    : [];
  return state.commendations.claimed;
}

function claimedCommendationCount(zoneId = "") {
  const claimed = new Set(commendationClaimedIds());
  return REGION_COMMENDATIONS.filter(
    (entry) => claimed.has(entry.id) && (!zoneId || entry.zone === zoneId),
  ).length;
}

function regionCommendationScore(zoneId) {
  if (!zoneMap[zoneId]) return 0;
  const score =
    Math.min(38, regionStabilityValue(zoneId) * 0.32) +
    zoneNpcBondLevel(zoneId) * 4 +
    zoneSideStoryClaimedCount(zoneId) * 7 +
    Math.min(14, zoneContractClaims(zoneId) * 4) +
    Math.min(18, zoneBountyClaims(zoneId) * 3) +
    claimedRegionTrialCount(zoneId) * 6 +
    zoneRelicRestoredCount(zoneId) * 7 +
    zoneChronicleCount(zoneId) * 5 +
    zoneMemoryCount(zoneId) * 5 +
    zoneSecretDiscoveryCount(zoneId) * 6 +
    claimedTreasureCount(zoneId) * 6 +
    claimedNamedHuntCount(zoneId) * 7 +
    claimedCampsiteCount(zoneId) * 5 +
    claimedPatrolOperationCount(zoneId) * 4 +
    claimedArmoryRecordCount(zoneId) * 4 +
    claimedCampaignCount(zoneId) * 3 +
    Math.min(12, zoneExpeditionCount(zoneId) * 6) +
    Math.min(12, clearedEchoTrialCount(zoneId) * 3) +
    Math.min(18, Math.floor(zoneBestiaryKills(zoneId) / 12)) +
    Math.min(8, Math.floor(zoneForageCount(zoneId) / 3));
  return clamp(Math.floor(score), 0, 140);
}

function commendationProgress(entry) {
  const current = regionCommendationScore(entry.zone);
  return {
    current: Math.min(current, entry.required),
    required: entry.required,
    ready: current >= entry.required,
  };
}

function commendationReward(entry) {
  const rank = entry.zoneIndex + 1;
  const material =
    entry.key === "legacy"
      ? rank >= 12
        ? "dawnPrism"
        : rank >= 7
          ? "abyssCore"
          : "starDust"
      : entry.key === "defense"
        ? rank >= 10
          ? "abyssCore"
          : "oathSteel"
        : rank >= 9
          ? "riftBloom"
          : "greenHerb";
  return {
    xp: 220 + rank * 80 + entry.stageIndex * 160,
    gold: 180 + rank * 58 + entry.stageIndex * 120,
    renown: 1 + Math.floor(rank / 7) + (entry.key === "legacy" ? 1 : 0),
    item: material,
    itemCount: rank >= 13 ? 3 : rank >= 7 ? 2 : 1,
  };
}

function commendationTotalStats(zoneId = "") {
  const claimed = new Set(commendationClaimedIds());
  return REGION_COMMENDATIONS.filter(
    (entry) => claimed.has(entry.id) && (!zoneId || entry.zone === zoneId),
  ).reduce((stats, entry) => {
    Object.entries(entry.stats || {}).forEach(([field, value]) => {
      stats[field] = (stats[field] || 0) + (Number(value) || 0);
    });
    return stats;
  }, {});
}

function commendationBonus(field, zoneId = state.zone) {
  return Number(commendationTotalStats(zoneId)[field]) || 0;
}

function shopDiscount(zoneId = state.zone) {
  return clamp(
    commendationBonus("shopDiscount", zoneId) + titleBonus("shopDiscount"),
    0,
    0.28,
  );
}

function shopItemPrice(item, zoneId = state.zone) {
  const base = Math.max(1, Math.floor(Number(item?.price) || 1));
  return Math.max(1, Math.round(base * (1 - shopDiscount(zoneId))));
}

function claimCommendation(id) {
  const entry = REGION_COMMENDATIONS.find((item) => item.id === id);
  if (!entry) return;
  const claimed = commendationClaimedIds();
  if (claimed.includes(entry.id)) return toast("이미 받은 감사장입니다.");
  const progress = commendationProgress(entry);
  if (!progress.ready) return toast("아직 지역 감사장 조건이 부족합니다.");
  claimed.push(entry.id);
  const reward = commendationReward(entry);
  giveReward(reward);
  addRegionStability(entry.zone, 2 + entry.stageIndex, "commendation");
  addJournalEntry({
    title: `감사장: ${entry.title}`,
    done: [
      `${zoneMap[entry.zone].name} 주민들이 ${entry.label} 기록을 감사장으로 묶었습니다.`,
      `${entry.desc} 지역 보정 ${buffStatsText(entry.stats)}이 열렸습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${entry.title}을 받았습니다.`);
  openJournal();
}

function sideStoryRequired(story) {
  const zoneRank = story.zoneIndex + 1;
  if (story.metric === "bond") return Math.min(5, 1 + Math.floor(zoneRank / 5));
  if (story.metric === "preparation")
    return 4 + Math.floor(story.zoneIndex / 2);
  if (story.metric === "zoneKills") return 18 + story.zoneIndex * 4;
  if (story.metric === "records") return 2 + Math.floor(story.zoneIndex / 5);
  return 1;
}

function sideStoryProgress(story) {
  const required = sideStoryRequired(story);
  let current = 0;
  if (story.metric === "bond") current = zoneNpcBondLevel(story.zone);
  if (story.metric === "preparation")
    current = zoneForageCount(story.zone) + totalAlchemyBrews();
  if (story.metric === "zoneKills") current = zoneBestiaryKills(story.zone);
  if (story.metric === "records")
    current =
      zoneMemoryCount(story.zone) +
      zoneChronicleCount(story.zone) +
      zoneExpeditionCount(story.zone);
  return {
    current: Math.min(required, current),
    required,
    ready: current >= required,
  };
}

function sideStoryReward(story) {
  const zoneRank = story.zoneIndex + 1;
  const stageRank = story.stageIndex + 1;
  const lateMaterial =
    story.key === "afterrift" && zoneRank >= 10
      ? "dawnPrism"
      : story.key === "supply" && zoneRank >= 8
        ? "riftBloom"
        : story.material;
  return {
    xp: 260 + zoneRank * 74 + stageRank * 120,
    gold: 160 + zoneRank * 55 + stageRank * 72,
    renown: 1 + Math.floor(zoneRank / 4) + Math.floor(stageRank / 2),
    item: lateMaterial,
    itemCount: story.stageIndex >= 2 || zoneRank >= 9 ? 2 : 1,
  };
}

function sideStoryEpilogue(story) {
  const zone = zoneMap[story.zone] || currentZone();
  const stage = SIDE_STORY_STAGES.find((item) => item.key === story.key);
  const lead = `${zone.name}의 ${stage?.name || "외전"} 기록이 서고에 더해졌습니다.`;
  if (story.key === "witness")
    return [
      lead,
      "주민의 이름과 사연이 전선 기록에 남아, 이 지역이 단순한 사냥터가 아니라 지켜야 할 장소로 이어졌습니다.",
    ];
  if (story.key === "supply")
    return [
      lead,
      "채집한 재료와 야영 준비가 순찰 보급로를 안정시켜 다음 장의 전투를 버틸 기반이 되었습니다.",
    ];
  if (story.key === "shadow")
    return [
      lead,
      "남은 몬스터의 습성과 출몰지를 도감에 정리해, 같은 전투를 반복해도 더 빠르게 판단할 수 있게 되었습니다.",
    ];
  return [
    lead,
    "기억 조각, 연대기, 균열 기록이 맞물리며 메인 서약이 지나간 뒤에도 지역에 남은 균열의 결말이 드러났습니다.",
  ];
}

function chronicleReward(entry) {
  const zoneRank = entry.zoneIndex + 1;
  const stageRank = entry.stageIndex + 1;
  const lateMaterial =
    entry.key === "stability" && zoneRank < 11 ? "abyssCore" : entry.material;
  return {
    xp: 240 + zoneRank * 62 + stageRank * 145,
    gold: 150 + zoneRank * 48 + stageRank * 88,
    renown: 1 + stageRank + Math.floor(zoneRank / 5),
    item: lateMaterial,
    itemCount: stageRank >= 4 ? 2 : 1,
  };
}

function chronicleProgress(entry) {
  if (!entry) return { current: 0, required: 1, ready: false };
  if (entry.key === "memory") {
    const collected = new Set(collectedMemoryIds());
    const count = MEMORY_FRAGMENTS.filter(
      (fragment) => fragment.zone === entry.zone && collected.has(fragment.id),
    ).length;
    return {
      current: Math.min(entry.required, count),
      required: entry.required,
      ready: count >= entry.required,
    };
  }
  if (entry.key === "contract") {
    const tier = state.contracts?.[entry.zone]?.tier || 1;
    const count = Math.max(0, tier - 1);
    return {
      current: Math.min(entry.required, count),
      required: entry.required,
      ready: count >= entry.required,
    };
  }
  if (entry.key === "rift") {
    const done = (state.expeditionLog || []).some((item) => {
      const zone = zoneMap[entry.zone];
      return item.zone === entry.zone || item.title?.includes(zone?.name || "");
    });
    return { current: done ? 1 : 0, required: 1, ready: done };
  }
  if (entry.key === "stability") {
    const value = Math.floor(regionStabilityValue(entry.zone));
    return {
      current: Math.min(entry.required, value),
      required: entry.required,
      ready: value >= entry.required,
    };
  }
  return { current: 0, required: 1, ready: false };
}

function relicRequirement(relic) {
  if (!relic) return 1;
  if (relic.metric === "memory")
    return clamp(2 + Math.floor(relic.zoneIndex / 5), 2, 5);
  if (relic.metric === "ward")
    return clamp(2 + Math.floor(relic.zoneIndex / 4), 2, 6);
  if (relic.metric === "rift")
    return clamp(2 + Math.floor(relic.zoneIndex / 5), 2, 6);
  return 1;
}

function relicCurrent(relic) {
  if (!relic) return 0;
  if (relic.metric === "memory")
    return zoneMemoryCount(relic.zone) + regionStabilityTier(relic.zone);
  if (relic.metric === "ward")
    return (
      zoneSideStoryClaimedCount(relic.zone) +
      claimedRegionTrialCount(relic.zone) +
      zoneContractClaims(relic.zone)
    );
  if (relic.metric === "rift")
    return (
      zoneChronicleCount(relic.zone) +
      zoneExpeditionCount(relic.zone) +
      zoneBountyClaims(relic.zone)
    );
  return 0;
}

function relicProgress(relic) {
  const required = relicRequirement(relic);
  const current = Math.max(0, relicCurrent(relic));
  return {
    current: Math.min(required, current),
    required,
    ready: current >= required,
  };
}

function relicMaterial(relic) {
  if (relic.key === "memory") {
    if (relic.zoneIndex >= 12) return "dawnGinseng";
    if (relic.zoneIndex >= 8) return "riftBloom";
    if (relic.zoneIndex >= 4) return "starDust";
    return relic.material;
  }
  if (relic.key === "ward") {
    if (relic.zoneIndex >= 13) return "dawnPrism";
    if (relic.zoneIndex >= 8) return "abyssCore";
    if (relic.zoneIndex >= 4) return "starDust";
    return relic.material;
  }
  if (relic.zoneIndex >= 14) return "dawnPrism";
  if (relic.zoneIndex >= 7) return "abyssCore";
  return relic.material;
}

function relicCost(relic) {
  const rank = relic.zoneIndex + 1;
  return {
    gold: 220 + rank * 85 + relic.stageIndex * 180,
    material: relicMaterial(relic),
    count: clamp(2 + Math.floor(rank / 3) + relic.stageIndex, 2, 10),
  };
}

function relicReward(relic) {
  const rank = relic.zoneIndex + 1;
  const material = relicMaterial(relic);
  return {
    xp: 360 + rank * 96 + relic.stageIndex * 180,
    gold: 190 + rank * 62 + relic.stageIndex * 120,
    renown: 1 + Math.floor(rank / 5) + (relic.key === "rift" ? 1 : 0),
    item: material,
    itemCount: relic.zoneIndex >= 10 ? 2 : 1,
  };
}

function relicCostReady(cost) {
  return (
    state.player.gold >= cost.gold &&
    (state.player.inventory[cost.material] || 0) >= cost.count
  );
}

function relicBonus(field) {
  const claimed = new Set(relicClaimedIds());
  return REGION_RELICS.filter((relic) => claimed.has(relic.id)).reduce(
    (sum, relic) => sum + (Number(relic.stats?.[field]) || 0),
    0,
  );
}

function relicLore(relic) {
  const zone = zoneMap[relic.zone] || currentZone();
  if (relic.key === "memory")
    return `${zone.name}의 사라진 이름과 전투 전조가 ${relic.name}에 새겨졌습니다. 기억 조각을 되찾을수록 이 지역의 길과 적을 더 또렷하게 읽습니다.`;
  if (relic.key === "ward")
    return `${zone.name}의 주민 후일담과 수호 시험이 ${relic.name}에 묶였습니다. 지켜 낸 이야기 자체가 다음 전투의 방패가 됩니다.`;
  return `${zone.name}의 균열, 수배 표적, 연대기 기록이 ${relic.name} 안에서 봉인되었습니다. 위험한 전리품의 흐름을 추적하는 감각이 남습니다.`;
}

function restoredRelicsForZone(zoneId = state.zone) {
  const zone = zoneMap[zoneId];
  if (!zone) return [];
  const claimed = new Set(relicClaimedIds());
  return REGION_RELICS.filter(
    (relic) => relic.zone === zoneId && claimed.has(relic.id),
  ).map((relic) => {
    const seed = (relic.zoneIndex + 3) * (relic.stageIndex + 7);
    return {
      ...relic,
      x: clamp(
        zone.w * (0.22 + relic.stageIndex * 0.24) + Math.sin(seed) * 96,
        130,
        zone.w - 130,
      ),
      y: clamp(
        zone.h * (0.66 - relic.stageIndex * 0.17) + Math.cos(seed * 1.7) * 92,
        130,
        zone.h - 130,
      ),
    };
  });
}

function nearestRestoredRelic() {
  return restoredRelicsForZone()
    .map((relic) => ({
      ...relic,
      d: distance(state.player.x, state.player.y, relic.x, relic.y),
    }))
    .sort((a, b) => a.d - b.d)[0];
}

function inspectRestoredRelic(relic) {
  if (!relic) return;
  showEffect(relic.x, relic.y - 54, relic.name, relic.color);
  showDialogue(`복원 유물: ${relic.title}`, [
    relicLore(relic),
    `복원 보정: ${buffStatsText(relic.stats)}.`,
    "유물 메뉴에서 다른 지역의 복원 조건과 보상을 확인할 수 있습니다.",
  ]);
}

function memoryFragmentById(id) {
  return MEMORY_FRAGMENTS.find((fragment) => fragment.id === id) || null;
}

function secretDiscoveryClaimedIds() {
  if (!state.discoveries) state.discoveries = initialDiscoveries();
  state.discoveries.claimed = Array.isArray(state.discoveries.claimed)
    ? [...new Set(state.discoveries.claimed)].filter((id) =>
        REGION_SECRETS.some((secret) => secret.id === id),
      )
    : [];
  return state.discoveries.claimed;
}

function discoveredSecretCount(zoneId = "") {
  const claimed = new Set(secretDiscoveryClaimedIds());
  return REGION_SECRETS.filter(
    (secret) => claimed.has(secret.id) && (!zoneId || secret.zone === zoneId),
  ).length;
}

function zoneSecretDiscoveryCount(zoneId) {
  return discoveredSecretCount(zoneId);
}

function visibleSecretLandmarks(zoneId = state.zone) {
  const claimed = new Set(secretDiscoveryClaimedIds());
  return REGION_SECRETS.filter(
    (secret) =>
      secret.zone === zoneId &&
      state.unlockedZones.includes(secret.zone) &&
      !claimed.has(secret.id),
  );
}

function nearestSecretLandmark() {
  return visibleSecretLandmarks()
    .map((secret) => ({
      ...secret,
      d: distance(state.player.x, state.player.y, secret.x, secret.y),
    }))
    .sort((a, b) => a.d - b.d)[0];
}

function secretLandmarkMaterial(secret) {
  const rank = secret.zoneIndex + 1;
  if (secret.key === "cache") {
    if (rank >= 14) return "dawnPrism";
    if (rank >= 9) return "abyssCore";
    if (rank >= 5) return "starDust";
    return rank % 2 ? "guardianThread" : "oathSteel";
  }
  if (secret.key === "inscription") {
    if (rank >= 12) return "dawnGinseng";
    if (rank >= 8) return "riftBloom";
    if (rank >= 4) return "frostLotus";
    return "mooncapMushroom";
  }
  if (rank >= 11) return "riftBloom";
  if (rank >= 6) return "emberPepper";
  return rank % 2 ? "tideKelp" : "greenHerb";
}

function secretLandmarkReward(secret) {
  const rank = secret.zoneIndex + 1;
  return {
    xp: 150 + rank * 62 + secret.stageIndex * 90,
    gold: 90 + rank * 38 + secret.stageIndex * 70,
    renown: secret.key === "inscription" || rank >= 10 ? 2 : 1,
    item: secretLandmarkMaterial(secret),
    itemCount: rank >= 12 ? 3 : rank >= 6 ? 2 : 1,
  };
}

function collectSecretLandmark(secret) {
  if (!secret || secretDiscoveryClaimedIds().includes(secret.id)) return;
  secretDiscoveryClaimedIds().push(secret.id);
  const reward = secretLandmarkReward(secret);
  giveReward(reward);
  addRegionStability(secret.zone, 1 + secret.stageIndex, "discovery");
  addJournalEntry({
    title: `지역 탐색: ${secret.title}`,
    done: [
      secret.text,
      `탐색 보상으로 ${rewardText(reward)}을 얻고 ${zoneMap[secret.zone].name} 감사 점수에 기록했습니다.`,
    ],
  });
  showEffect(secret.x, secret.y - 58, secret.label, secret.color);
  syncTitleUnlocks(true);
  toast(
    `${secret.title} 조사 완료 ${discoveredSecretCount()}/${REGION_SECRETS.length}`,
  );
}

function visibleMemoryFragments() {
  const collected = new Set(collectedMemoryIds());
  return MEMORY_FRAGMENTS.filter(
    (fragment) =>
      fragment.zone === state.zone &&
      state.unlockedZones.includes(fragment.zone) &&
      !collected.has(fragment.id),
  );
}

function nearestMemoryFragment() {
  return visibleMemoryFragments()
    .map((fragment) => ({
      ...fragment,
      d: distance(state.player.x, state.player.y, fragment.x, fragment.y),
    }))
    .sort((a, b) => a.d - b.d)[0];
}

function memoryRewardMilestones() {
  return [6, 14, 24, MEMORY_FRAGMENTS.length];
}

function collectMemoryFragment(fragment) {
  if (!fragment || collectedMemoryIds().includes(fragment.id)) return;
  state.memories.collected.push(fragment.id);
  const count = collectedMemoryCount();
  addJournalEntry({
    title: `기억 조각: ${fragment.title}`,
    done: [fragment.text],
  });
  giveReward({
    xp: 180 + count * 18,
    gold: 90 + count * 12,
    renown: count % 4 === 0 ? 2 : 1,
  });
  addRegionStability(fragment.zone, 2, "memory");
  claimMemoryMilestoneRewards();
  syncTitleUnlocks(true);
  toast(`기억 조각 수집 ${count}/${MEMORY_FRAGMENTS.length}`);
}

function forageMaterialForZone(zoneIndex, kind, slot = 0) {
  if (kind === "ore") {
    if (zoneIndex >= 14 && slot % 2) return "dawnPrism";
    if (zoneIndex >= 9) return "abyssCore";
    if (zoneIndex >= 5) return "starDust";
    return zoneIndex % 2 ? "guardianThread" : "oathSteel";
  }
  if (kind === "relic") {
    if (zoneIndex >= 13) return "dawnGinseng";
    if (zoneIndex >= 9) return "riftBloom";
    if (zoneIndex >= 5) return "frostLotus";
    return "mooncapMushroom";
  }
  if (zoneIndex >= 15) return "dawnGinseng";
  if (zoneIndex >= 11) return "riftBloom";
  if (zoneIndex >= 7) return "frostLotus";
  if (zoneIndex >= 3) return "emberPepper";
  return zoneIndex % 2 ? "tideKelp" : "greenHerb";
}

function forageNodesForZone(zone = currentZone()) {
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((item) => item.id === zone.id),
  );
  const pattern = ["herb", "ore", "herb", "relic"];
  return pattern.map((kind, index) => {
    const seed = (zoneIndex + 3) * (index + 5);
    const x = clamp(
      zone.w * (0.16 + ((seed * 0.173) % 0.68)),
      160,
      zone.w - 160,
    );
    const y = clamp(
      zone.h * (0.18 + ((seed * 0.229) % 0.62)),
      160,
      zone.h - 160,
    );
    const meta = FORAGE_NODE_TYPES[kind] || FORAGE_NODE_TYPES.herb;
    const item = forageMaterialForZone(zoneIndex, kind, index);
    return {
      id: `${zone.id}-${kind}-${index}`,
      zone: zone.id,
      kind,
      label: meta.label,
      color: meta.color,
      cooldown: Math.max(240, meta.cooldown - regionStabilityTier(zone.id) * 8),
      item,
      count:
        kind === "ore" && ITEMS[item]?.rarity === "legend"
          ? 1
          : 1 + (zoneIndex >= 6 && index % 2 === 0 ? 1 : 0),
      x,
      y,
    };
  });
}

function forageNodeEntry(node) {
  if (!state.gathering) state.gathering = initialGathering();
  if (!state.gathering.nodes) state.gathering.nodes = {};
  if (!state.gathering.nodes[node.id])
    state.gathering.nodes[node.id] = { readyAt: 0 };
  state.gathering.nodes[node.id].readyAt = Math.max(
    0,
    Number(state.gathering.nodes[node.id].readyAt) || 0,
  );
  return state.gathering.nodes[node.id];
}

function forageNodeReady(node) {
  return (forageNodeEntry(node).readyAt || 0) <= state.playSeconds;
}

function nearestForageNode() {
  return forageNodesForZone()
    .map((node) => ({
      ...node,
      d: distance(state.player.x, state.player.y, node.x, node.y),
    }))
    .sort((a, b) => a.d - b.d)[0];
}

function collectForageNode(node) {
  if (!node || node.d > 108) return;
  const entry = forageNodeEntry(node);
  if (!forageNodeReady(node)) {
    const left = Math.max(1, entry.readyAt - state.playSeconds);
    return toast(
      `${node.label}은 ${formatTime(left)} 뒤 다시 채집할 수 있습니다.`,
    );
  }
  const item = ITEMS[node.item];
  const bonusChance =
    0.12 +
    Math.min(0.18, regionStabilityTier(node.zone) * 0.025) +
    titleBonus("dropChance");
  const count = node.count + (Math.random() < bonusChance ? 1 : 0);
  addInventoryItem(node.item, count);
  if (Math.random() < 0.18 + Math.min(0.12, state.questIndex * 0.002)) {
    const zoneIndex = Math.max(
      0,
      ZONES.findIndex((zone) => zone.id === node.zone),
    );
    const extra =
      zoneIndex >= 10
        ? "riftBloom"
        : zoneIndex >= 5
          ? "mooncapMushroom"
          : "greenHerb";
    if (extra !== node.item) addInventoryItem(extra, 1);
  }
  entry.readyAt = state.playSeconds + node.cooldown;
  state.gathering.harvested = totalForageHarvests() + 1;
  state.gathering.zones = state.gathering.zones || {};
  state.gathering.zones[node.zone] = zoneForageCount(node.zone) + 1;
  addRegionStability(node.zone, 1, "");
  syncTitleUnlocks(true);
  showEffect(
    node.x,
    node.y - 46,
    `${item?.name || node.item} x${count}`,
    node.color,
  );
  toast(`${node.label} 채집: ${item?.name || node.item} x${count}`);
}

function claimMemoryMilestoneRewards() {
  if (!state.memories) state.memories = initialMemories();
  state.memories.rewards = Array.isArray(state.memories.rewards)
    ? state.memories.rewards
    : [];
  const count = collectedMemoryCount();
  memoryRewardMilestones().forEach((milestone) => {
    if (count < milestone || state.memories.rewards.includes(milestone)) return;
    state.memories.rewards.push(milestone);
    const reward = {
      xp: milestone * 95,
      gold: milestone * 42,
      item:
        milestone >= 24
          ? "dawnPrism"
          : milestone >= 14
            ? "abyssCore"
            : "starDust",
      renown: Math.ceil(milestone / 6),
    };
    giveReward(reward);
    addJournalEntry({
      title: `기억 복원 ${milestone}개`,
      done: [
        `${milestone}개의 기억 조각이 서고에 이어져 잊힌 서약의 문장이 복원되었습니다.`,
        `보상: ${rewardText(reward)}`,
      ],
    });
  });
}

function questReady(quest = currentQuest()) {
  if (!quest) return false;
  if (quest.minPlaySeconds && state.playSeconds < quest.minPlaySeconds)
    return false;
  return state.questProgress >= quest.required;
}

function questObjectiveText(quest = currentQuest()) {
  if (!quest) return "모든 이야기를 완료했습니다.";
  if (quest.minPlaySeconds && state.playSeconds < quest.minPlaySeconds) {
    return `서약 기록 ${formatTime(state.playSeconds)} / ${formatTime(quest.minPlaySeconds)}를 채워 최종 결계를 여세요.`;
  }
  if (quest.type === "talk") return `${npcName(quest.npc)}와 대화`;
  if (quest.type === "hunt")
    return `${ENEMIES[quest.enemy].name} 처치 ${state.questProgress}/${quest.required}`;
  if (quest.type === "collect")
    return `${quest.item} 수집 ${state.questProgress}/${quest.required}`;
  if (quest.type === "boss")
    return `${ENEMIES[quest.enemy].name} 격파 ${state.questProgress}/${quest.required}`;
  return "-";
}

function npcName(id) {
  return (
    ZONES.flatMap((zone) => zone.npc || []).find((npc) => npc.id === id)
      ?.name || id
  );
}

function addQuestProgress(amount = 1) {
  const quest = currentQuest();
  if (!quest || state.completed) return;
  state.questProgress = Math.min(quest.required, state.questProgress + amount);
  if (questReady(quest)) toast("목표 완료. 의뢰인에게 돌아가세요.");
}

function advanceQuest() {
  const quest = currentQuest();
  if (!quest || !questReady(quest)) return;
  showDialogue(quest.final ? "엔딩" : "퀘스트 완료", quest.done, [
    {
      label: quest.final ? "엔딩 기록 저장" : "다음 장으로",
      action: () => completeQuest(quest, true),
    },
  ]);
}

function completeQuest(quest = currentQuest(), closeCurrentModal = false) {
  if (!quest || !questReady(quest)) return;
  giveReward(quest.reward);
  unlockNextZone(quest);
  addJournalEntry(quest);
  addRegionStability(quest.zone, quest.final ? 12 : 5, "quest");
  syncTitleUnlocks(true);
  if (closeCurrentModal) closeModal();
  if (quest.final) {
    state.completed = true;
    toast("서약의 연대기를 완료했습니다.");
  } else {
    state.questIndex += 1;
    state.questProgress = 0;
    syncCompanionUnlocks(true);
    moveToQuestZone();
    const next = currentQuest();
    next &&
      startSpeechBubble(findNpcById(next.npc), next.intro, () =>
        toast("새 퀘스트가 시작되었습니다."),
      );
  }
  saveGame(false);
}

function giveReward(reward = {}) {
  const player = state.player;
  player.gold += reward.gold || 0;
  player.xp += reward.xp || 0;
  if (reward.item) {
    addInventoryItem(reward.item, reward.itemCount || 1);
    if (["weapon", "armor", "charm"].includes(ITEMS[reward.item]?.type))
      equipItem(reward.item);
  }
  if (Array.isArray(reward.items)) {
    reward.items.forEach((id) => {
      addInventoryItem(id, 1);
    });
  }
  player.renown += reward.renown || 1;
  let leveled = false;
  while (player.xp >= xpForLevel(player.level)) {
    player.xp -= xpForLevel(player.level);
    player.level += 1;
    player.maxHp += 38;
    player.maxMp += 14;
    player.atk += 4;
    player.def += 2;
    player.statPoints += 3;
    player.skillPoints += 1;
    player.hp = player.maxHp;
    player.mp = player.maxMp;
    leveled = true;
  }
  toast(
    `보상: 경험치 ${reward.xp || 0}, 골드 ${reward.gold || 0}` +
      (reward.item ? `, ${ITEMS[reward.item].name}` : "") +
      (leveled ? " · 레벨 업! 성장 포인트 +3, 서약 포인트 +1" : ""),
  );
}

function addInventoryItem(id, count = 1) {
  if (!id || !ITEMS[id]) return;
  state.player.inventory[id] =
    (state.player.inventory[id] || 0) + Math.max(1, count || 1);
}

function addJournalEntry(quest) {
  const title = quest.final ? "서약 완성" : quest.title;
  const text = quest.done.join(" ");
  state.journal = [
    { title, text, time: formatTime(state.playSeconds) },
    ...(state.journal || []),
  ].slice(0, 140);
}

function regionStabilityEntry(zoneId = state.zone) {
  if (!state.regionStability) state.regionStability = initialRegionStability();
  if (!state.regionStability[zoneId])
    state.regionStability[zoneId] = { points: 0, claimed: [] };
  return state.regionStability[zoneId];
}

function regionStabilityValue(zoneId = state.zone) {
  return clamp(regionStabilityEntry(zoneId).points || 0, 0, 120);
}

function regionStabilityTier(zoneId = state.zone) {
  const value = regionStabilityValue(zoneId);
  return REGION_STABILITY_THRESHOLDS.filter((threshold) => value >= threshold)
    .length;
}

function addRegionStability(zoneId, amount, reason = "진행") {
  if (!zoneMap[zoneId] || !amount) return;
  const entry = regionStabilityEntry(zoneId);
  const before = entry.points || 0;
  entry.points = clamp(before + amount, 0, 120);
  if (entry.points <= before) return;
  const crossed = REGION_STABILITY_THRESHOLDS.filter(
    (threshold) => before < threshold && entry.points >= threshold,
  );
  if (state.zone === zoneId) {
    showEffect(
      state.player.x,
      state.player.y - 86,
      `안정도 +${entry.points - before}`,
      zoneMap[zoneId].accent,
    );
  }
  if (crossed.length) {
    toast(
      `${zoneMap[zoneId].name} 안정도 ${crossed[crossed.length - 1]} 달성. 서고에서 보상을 받을 수 있습니다.`,
    );
  } else if (reason) {
    toast(`${zoneMap[zoneId].name} 안정도 +${entry.points - before}`);
  }
}

function regionReward(zoneId, threshold) {
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((zone) => zone.id === zoneId),
  );
  const material =
    threshold >= 100
      ? "dawnPrism"
      : zoneIndex >= 8
        ? "abyssCore"
        : threshold >= 60
          ? "starDust"
          : "oathSteel";
  return {
    xp: Math.round((180 + zoneIndex * 42) * (threshold / 25)),
    gold: Math.round((120 + zoneIndex * 35) * (threshold / 25)),
    renown: Math.max(1, Math.floor(threshold / 25)),
    item: material,
    itemCount: threshold >= 100 ? 2 : 1,
  };
}

function regionPassiveText(zoneId = state.zone) {
  const tier = regionStabilityTier(zoneId);
  if (!tier) return "아직 지역 패시브가 없습니다.";
  return [
    `지역 전투 보정 ${tier}단계`,
    `공격 +${Math.floor(tier / 2)}`,
    `방어 +${tier}`,
    `경험치/골드 +${tier * 2}%`,
  ].join(" · ");
}

function regionBonus(field, zoneId = state.zone) {
  const tier = regionStabilityTier(zoneId);
  if (field === "atk") return Math.floor(tier / 2);
  if (field === "def") return tier;
  if (field === "xpGain" || field === "goldGain") return tier * 0.02;
  return 0;
}

function claimRegionReward(zoneId, threshold) {
  const entry = regionStabilityEntry(zoneId);
  const value = regionStabilityValue(zoneId);
  const level = Number(threshold);
  if (!REGION_STABILITY_THRESHOLDS.includes(level)) return;
  if (value < level) return toast("지역 안정도가 아직 부족합니다.");
  if ((entry.claimed || []).includes(level))
    return toast("이미 받은 안정도 보상입니다.");
  entry.claimed = [...(entry.claimed || []), level];
  giveReward(regionReward(zoneId, level));
  toast(`${zoneMap[zoneId].name} 안정도 ${level} 보상을 받았습니다.`);
  openJournal();
}

function unlockNextZone(quest) {
  const act = ACTS[Math.min(ACTS.length - 1, quest.act || 1)];
  if (act?.zone && !state.unlockedZones.includes(act.zone))
    state.unlockedZones.push(act.zone);
  const zone = currentZone();
  zone.portals.forEach((portal) => {
    if (!state.unlockedZones.includes(portal.to))
      state.unlockedZones.push(portal.to);
  });
}

function moveToQuestZone() {
  const quest = currentQuest();
  if (!quest || quest.zone === state.zone) return;
  changeZone(quest.zone);
}

function changeZone(zoneId) {
  if (!zoneMap[zoneId]) return;
  const echoTrial = activeEchoTrial();
  const cancelEchoTrial = echoTrial && echoTrial.zone !== zoneId;
  if (!state.unlockedZones.includes(zoneId)) state.unlockedZones.push(zoneId);
  state.zone = zoneId;
  state.player.x = 420;
  state.player.y = Math.min(currentZone().h - 420, currentZone().h / 2);
  if (state.companionPosition) {
    state.companionPosition.x = state.player.x - 64;
    state.companionPosition.y = state.player.y + 52;
    state.companionPosition.attackFlash = 0;
  }
  state.enemies = [];
  state.hazards = [];
  state.expeditionNodes = [];
  state.expeditionNodeFloor = "";
  if (cancelEchoTrial) state.echoTrials.active = null;
  if (state.worldEvent?.zone !== zoneId) {
    state.worldEvent = null;
    state.worldEventCooldown = Math.min(state.worldEventCooldown || 80, 45);
  }
  state.drops = state.drops.filter((drop) => drop.zone === zoneId);
  toast(`${currentZone().name}에 도착했습니다.`);
}

function updateWorldEvent(dt) {
  if (activeExpedition()) return;
  if (activeEchoTrial()) return;
  if (activeNamedHunt()) return;
  const event = activeWorldEvent();
  if (!event) {
    state.worldEventCooldown = Math.max(
      0,
      (state.worldEventCooldown || 90) - dt,
    );
    if (state.worldEventCooldown <= 0 && state.playSeconds > 90) {
      startWorldEvent();
    }
    return;
  }
  event.ttl = Math.max(0, (event.ttl || 0) - dt);
  if (event.ttl <= 0) {
    toast(`${worldEventMeta(event.kind).title} 시간이 지나 사라졌습니다.`);
    state.worldEvent = null;
    state.worldEventCooldown = 90 + Math.random() * 110;
  }
}

function startWorldEvent() {
  const zone = currentZone();
  if (!zone?.enemies?.length) {
    state.worldEventCooldown = 90;
    return;
  }
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((item) => item.id === zone.id),
  );
  const type =
    WORLD_EVENT_TYPES[
      (zoneIndex + Math.floor(state.playSeconds / 180)) %
        WORLD_EVENT_TYPES.length
    ];
  const point = randomEventPoint(zone);
  const target =
    zone.enemies[
      (zoneIndex + Math.floor(state.player.level / 2)) % zone.enemies.length
    ];
  state.worldEvent = {
    active: true,
    id: `event-${Date.now()}-${Math.random()}`,
    kind: type.kind,
    zone: zone.id,
    x: point.x,
    y: point.y,
    target,
    progress: 0,
    required: type.targetKills || 1,
    ttl: type.duration,
    startedAt: new Date().toISOString(),
  };
  state.worldEventCooldown = 0;
  toast(`${type.title}: ${type.desc}`);
}

function randomEventPoint(zone) {
  for (let i = 0; i < 18; i += 1) {
    const x = 220 + Math.random() * (zone.w - 440);
    const y = 220 + Math.random() * (zone.h - 440);
    if (distance(x, y, state.player.x, state.player.y) > 380) return { x, y };
  }
  return { x: zone.w * 0.58, y: zone.h * 0.46 };
}

function nearestWorldEvent() {
  if (activeNamedHunt()) return null;
  const event = activeWorldEvent();
  if (!event || !worldEventMeta(event.kind).interactive) return null;
  return {
    ...event,
    d: distance(state.player.x, state.player.y, event.x, event.y),
  };
}

function completeWorldEvent(reason = "완료") {
  const event = activeWorldEvent();
  if (!event) return;
  const meta = worldEventMeta(event.kind);
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((zone) => zone.id === event.zone),
  );
  const material =
    zoneIndex >= 13
      ? "dawnPrism"
      : zoneIndex >= 8
        ? "abyssCore"
        : zoneIndex >= 4
          ? "starDust"
          : "oathSteel";
  const materialCount = Math.max(1, Math.ceil((zoneIndex + 1) / 5));
  addInventoryItem(material, materialCount);
  if (event.kind === "sanctuary") {
    state.player.hp = state.player.maxHp;
    state.player.mp = state.player.maxMp;
    state.player.invuln = Math.max(state.player.invuln || 0, 3.2);
  }
  giveReward({
    xp: Math.round((meta.reward?.xp || 0) * (1 + zoneIndex * 0.08)),
    gold: Math.round((meta.reward?.gold || 0) * (1 + zoneIndex * 0.06)),
    renown: meta.reward?.renown || 1,
  });
  addRegionStability(event.zone, event.kind === "elite" ? 7 : 6, "event");
  showEffect(
    event.x,
    event.y - 58,
    `${ITEMS[material].name} x${materialCount}`,
    meta.color,
  );
  state.worldEventLog = [
    {
      title: meta.title,
      zone: currentZone().name,
      reason,
      time: formatTime(state.playSeconds),
    },
    ...(state.worldEventLog || []),
  ].slice(0, 40);
  addJournalEntry({
    title: `${currentZone().name} ${meta.title}`,
    done: [
      `${meta.title}을 해결해 ${currentZone().name}의 불안정한 흐름을 가라앉혔습니다.`,
    ],
  });
  state.worldEvent = null;
  state.worldEventCooldown = 100 + Math.random() * 140;
  toast(`${meta.title} 해결. ${ITEMS[material].name} x${materialCount} 획득`);
}

function recordWorldEventKill(enemy) {
  const event = activeWorldEvent();
  if (!event || worldEventMeta(event.kind).interactive) return;
  if (enemy.type !== event.target && !enemy.eventTarget) return;
  event.progress = Math.min(event.required, (event.progress || 0) + 1);
  showEffect(
    enemy.x,
    enemy.y - 74,
    `사건 ${event.progress}/${event.required}`,
    worldEventMeta(event.kind).color,
  );
  if (event.progress >= event.required) completeWorldEvent("전투 완료");
}

function spawnEnemies() {
  const zone = currentZone();
  const quest = currentQuest();
  const expedition = activeExpedition();
  const expeditionHere = expedition && expedition.zone === zone.id;
  const echoTrial = activeEchoTrial();
  const echoHere = echoTrial && echoTrial.zone === zone.id;
  const namedHunt = activeNamedHunt();
  const namedHere =
    namedHunt && namedHunt.zone === zone.id && !expeditionHere && !echoHere;
  const worldEvent = activeWorldEvent();
  const combatEvent =
    worldEvent && !namedHere && !worldEventMeta(worldEvent.kind).interactive;
  const expeditionBossActive =
    expeditionHere && (expedition.kills || 0) >= expedition.required;
  const targetType = echoHere
    ? echoTrial.boss
    : expeditionHere
      ? expeditionBossActive
        ? expedition.bossType
        : expedition.target
      : namedHere
        ? namedHunt.target
        : combatEvent
          ? worldEvent.target
          : quest &&
              quest.zone === zone.id &&
              (quest.type === "hunt" ||
                (quest.type === "boss" &&
                  (!quest.minPlaySeconds ||
                    state.playSeconds >= quest.minPlaySeconds)))
            ? quest.enemy
            : null;
  const bossActive =
    Boolean(echoHere) ||
    Boolean(namedHere) ||
    expeditionBossActive ||
    (quest?.type === "boss" && quest.zone === zone.id && targetType);
  const modifier = expeditionHere ? expeditionModifier(expedition) : null;
  const echoModifier = echoHere ? echoTrialModifier(echoTrial) : null;
  const maxEnemies = bossActive
    ? 1
    : expeditionHere
      ? Math.round(10 * (modifier?.spawn || 1))
      : combatEvent
        ? 11
        : 9;
  if (state.enemies.length >= maxEnemies) return;
  if (bossActive && state.enemies.some((enemy) => enemy.boss)) return;
  const type =
    targetType ||
    bountySpawnTarget(zone) ||
    zone.enemies[Math.floor(Math.random() * zone.enemies.length)];
  const spec = ENEMIES[type];
  const boss = bossActive;
  const point = namedHere
    ? { x: namedHunt.x, y: namedHunt.y }
    : randomSpawnPoint(zone);
  const floorScale = expeditionHere
    ? 1 + Math.max(0, (expedition.floor || 1) - 1) * 0.11
    : 1;
  const eventScale = combatEvent
    ? worldEvent.kind === "elite"
      ? 1.28
      : 1.12
    : 1;
  const affix = chooseEliteAffix({
    boss,
    expeditionHere,
    combatEvent,
    worldEvent,
  });
  const hpMult = affix?.hp || 1;
  const atkMult = affix?.atk || 1;
  const maxHp = Math.round(
    spec.hp *
      (boss ? 3.2 : 1) *
      (1 + Math.max(0, state.player.level - 1) * 0.08) *
      floorScale *
      eventScale *
      (namedHere ? 1.55 : 1) *
      (modifier?.enemyHp || 1) *
      (echoModifier?.hp || 1) *
      hpMult,
  );
  state.enemies.push({
    id: `e${Date.now()}${Math.random()}`,
    type,
    name: boss
      ? echoHere
        ? `${echoTrial.tierName} 회상 ${spec.name}`
        : namedHere
          ? namedHuntDisplayName(namedHunt)
          : expeditionBossActive
            ? `균열 수호자 ${spec.name}`
            : `결계 수호자 ${spec.name}`
      : affix
        ? `${affix.name} ${expeditionHere ? `균열 ${spec.name}` : spec.name}`
        : expeditionHere
          ? `균열 ${spec.name}`
          : spec.name,
    x: point.x,
    y: point.y,
    hp: maxHp,
    maxHp,
    atk: Math.round(
      spec.atk *
        (boss ? 1.35 : 1) *
        (1 + Math.max(0, state.player.level - 1) * 0.05) *
        floorScale *
        eventScale *
        (namedHere ? 1.18 : 1) *
        (modifier?.enemyAtk || 1) *
        (echoModifier?.atk || 1) *
        atkMult,
    ),
    def:
      spec.def +
      (boss ? 8 : 0) +
      (namedHere ? 5 + Math.floor(namedHunt.zoneIndex / 2) : 0) +
      (affix?.def || 0) +
      (echoModifier?.def || 0),
    color:
      echoModifier?.color ||
      (namedHere ? namedHunt.color : "") ||
      affix?.color ||
      (combatEvent ? worldEventMeta(worldEvent.kind).color : spec.color),
    affix: affix?.id || "",
    boss,
    hit: 0,
    attackCd: 0,
    specialCd: 0.9 + Math.random() * 2.1,
    windup: 0,
    expedition: Boolean(expeditionHere),
    expeditionBoss: Boolean(expeditionBossActive),
    echoTrial: Boolean(echoHere),
    echoTrialId: echoHere ? echoTrial.id : "",
    namedHunt: Boolean(namedHere),
    namedHuntId: namedHere ? namedHunt.id : "",
    eventTarget: Boolean(combatEvent),
    step: Math.random() * Math.PI * 2,
    phase: Math.random() * Math.PI * 2,
  });
}

function chooseEliteAffix({ boss, expeditionHere, combatEvent, worldEvent }) {
  if (boss) return null;
  const forcedEvent = combatEvent && worldEvent?.kind === "elite";
  const progressChance = Math.min(0.16, Math.max(0, state.questIndex) * 0.0018);
  const stabilityChance = regionStabilityTier(state.zone) * 0.012;
  const baseChance = forcedEvent
    ? 0.5
    : expeditionHere
      ? 0.18
      : 0.045 + progressChance + stabilityChance;
  if (Math.random() > baseChance) return null;
  return ELITE_AFFIXES[Math.floor(Math.random() * ELITE_AFFIXES.length)];
}

function enemyEliteAffix(enemy) {
  return ELITE_AFFIXES.find((affix) => affix.id === enemy?.affix) || null;
}

function bountySpawnTarget(zone) {
  const entry = bountyEntry(zone.id);
  if (!entry?.target) return "";
  if (entry.progress >= bountyRequirement(zone.id)) return "";
  const baseChance = activeWorldEvent() ? 0.08 : 0.18;
  return Math.random() < baseChance ? entry.target : "";
}

function randomSpawnPoint(zone) {
  for (let i = 0; i < 30; i += 1) {
    const x = 160 + Math.random() * (zone.w - 320);
    const y = 160 + Math.random() * (zone.h - 320);
    if (distance(x, y, state.player.x, state.player.y) > 520) return { x, y };
  }
  return { x: zone.w * 0.7, y: zone.h * 0.5 };
}

function enemyRadius(enemy) {
  return enemy?.boss ? BOSS_BODY_RADIUS : ENEMY_BODY_RADIUS;
}

function playerEnemySeparation(enemy) {
  return PLAYER_BODY_RADIUS + enemyRadius(enemy) + PLAYER_ENEMY_BODY_PADDING;
}

function markEnemySeparated(enemy) {
  enemy.separateFlash = Math.max(enemy.separateFlash || 0, 0.28);
  if ((enemy.separateCueCd || 0) > 0) return;
  enemy.separateCueCd = 0.9;
  showEffect(enemy.x, enemy.y - (enemy.boss ? 86 : 64), "거리 확보", "#53e2a8");
}

function pushEnemyOutOfPlayer(enemy, extra = 0, showCue = false) {
  const player = state.player;
  const minGap = playerEnemySeparation(enemy) + extra;
  let dx = enemy.x - player.x;
  let dy = enemy.y - player.y;
  let gap = Math.hypot(dx, dy);
  if (gap >= minGap) return false;
  if (gap < 0.001) {
    dx = Math.cos(player.facing + Math.PI);
    dy = Math.sin(player.facing + Math.PI);
    gap = 1;
  }
  const nx = dx / gap;
  const ny = dy / gap;
  const zone = currentZone();
  enemy.x = clamp(player.x + nx * minGap, 50, zone.w - 50);
  enemy.y = clamp(player.y + ny * minGap, 50, zone.h - 50);
  if (distance(enemy.x, enemy.y, player.x, player.y) < minGap) {
    const fallbackGap = minGap + 8;
    const candidates = Array.from({ length: 8 }, (_, index) => {
      const angle = (Math.PI * 2 * index) / 8;
      return {
        x: clamp(player.x + Math.cos(angle) * fallbackGap, 50, zone.w - 50),
        y: clamp(player.y + Math.sin(angle) * fallbackGap, 50, zone.h - 50),
      };
    });
    const best = candidates.sort(
      (a, b) =>
        distance(b.x, b.y, player.x, player.y) -
        distance(a.x, a.y, player.x, player.y),
    )[0];
    enemy.x = best.x;
    enemy.y = best.y;
  }
  if (showCue) markEnemySeparated(enemy);
  return true;
}

function nudgeEnemyFromPlayer(enemy, extra = 0) {
  const player = state.player;
  const zone = currentZone();
  const minGap = playerEnemySeparation(enemy) + extra;
  let dx = enemy.x - player.x;
  let dy = enemy.y - player.y;
  let gap = Math.hypot(dx, dy);
  if (gap < 0.001) {
    dx = Math.cos(player.facing);
    dy = Math.sin(player.facing);
    gap = 1;
  }
  const nx = dx / gap;
  const ny = dy / gap;
  const targetGap = Math.max(minGap, gap + extra);
  enemy.x = clamp(player.x + nx * targetGap, 50, zone.w - 50);
  enemy.y = clamp(player.y + ny * targetGap, 50, zone.h - 50);
  pushEnemyOutOfPlayer(enemy, 0, true);
  markEnemySeparated(enemy);
}

function update(dt) {
  if (!state || modalMode) return;
  state.playSeconds += dt;
  ensureExpeditionNodes();
  const player = state.player;
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.skillCd = Math.max(0, player.skillCd - dt);
  if (!player.oathCooldowns)
    player.oathCooldowns = Object.fromEntries(
      OATH_ARTS.map((art) => [art.id, 0]),
    );
  OATH_ARTS.forEach((art) => {
    player.oathCooldowns[art.id] = Math.max(
      0,
      (player.oathCooldowns[art.id] || 0) - dt,
    );
  });
  player.skillCd = player.oathCooldowns.cleave || 0;
  player.dashCd = Math.max(0, (player.dashCd || 0) - dt);
  player.dashTime = Math.max(0, (player.dashTime || 0) - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.hurtFlash = Math.max(0, (player.hurtFlash || 0) - dt);
  player.oathShield = Math.max(0, (player.oathShield || 0) - dt);
  updateBuffs(dt);
  player.mp = Math.min(
    player.maxMp,
    player.mp +
      dt *
        (3.5 +
          specializationRank("surge") * 0.32 +
          itemBonus("mpRegen") +
          gearCollectionBonus("mpRegen") +
          setBonus("mpRegen") +
          runeBonus("mpRegen") +
          buffBonus("mpRegen") +
          companionBonus("mpRegen") +
          npcBondBonus("mpRegen") +
          sanctuaryBonus("mpRegen") +
          decisionBonus("mpRegen") +
          trialBonus("mpRegen") +
          patrolBonus("mpRegen") +
          armoryBonus("mpRegen") +
          campaignBonus("mpRegen") +
          tacticManualBonus("mpRegen") +
          commendationBonus("mpRegen") +
          titleBonus("mpRegen")),
  );
  player.comboTimer = Math.max(0, (player.comboTimer || 0) - dt);
  if (player.comboTimer <= 0) player.combo = 0;
  updatePlayer(dt);
  updateWorldEvent(dt);
  if (
    Math.random() <
    dt * 2.1 * (expeditionModifier(activeExpedition())?.spawn || 1)
  )
    spawnEnemies();
  updateEnemies(dt);
  updateCompanion(dt);
  updateHazards(dt);
  updateDrops();
  state.effects = state.effects
    .map((effect) => ({ ...effect, ttl: effect.ttl - dt }))
    .filter((effect) => effect.ttl > 0);
  if (Date.now() - lastSaveAt > 30000) {
    lastSaveAt = Date.now();
    saveGame(false);
  }
}

function updatePlayer(dt) {
  const player = state.player;
  let dx =
    Number(keys.has("arrowright") || keys.has("d")) -
    Number(keys.has("arrowleft") || keys.has("a"));
  let dy =
    Number(keys.has("arrowdown") || keys.has("s")) -
    Number(keys.has("arrowup") || keys.has("w"));
  const moving = Boolean(dx || dy);
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  if (dx || dy) player.facing = Math.atan2(dy, dx);
  let speed = 245 + statValue("agi") * 3;
  const zone = currentZone();
  if (player.dashTime > 0) {
    dx = player.dashVx || Math.cos(player.facing);
    dy = player.dashVy || Math.sin(player.facing);
    speed = 720 + statValue("agi") * 10;
  }
  player.x = clamp(player.x + dx * speed * dt, 40, zone.w - 40);
  player.y = clamp(player.y + dy * speed * dt, 40, zone.h - 40);
  player.walkPhase =
    (player.walkPhase || 0) +
    (moving || player.dashTime > 0 ? dt * 10 : dt * 2);
  state.enemies.forEach((enemy) => pushEnemyOutOfPlayer(enemy, 0, true));
}

function updateEnemies(dt) {
  const player = state.player;
  state.enemies.forEach((enemy) => {
    enemy.hit = Math.max(0, enemy.hit - dt);
    enemy.swing = Math.max(0, (enemy.swing || 0) - dt);
    enemy.cast = Math.max(0, (enemy.cast || 0) - dt);
    enemy.slow = Math.max(0, (enemy.slow || 0) - dt);
    enemy.separateFlash = Math.max(0, (enemy.separateFlash || 0) - dt);
    enemy.separateCueCd = Math.max(0, (enemy.separateCueCd || 0) - dt);
    enemy.attackCd = Math.max(0, enemy.attackCd - dt);
    enemy.specialCd = Math.max(0, (enemy.specialCd || 0) - dt);
    const windupBefore = enemy.windup || 0;
    enemy.windup = Math.max(0, windupBefore - dt);
    let gap = distance(enemy.x, enemy.y, player.x, player.y);
    updateEnemySpecial(enemy, gap);
    const affix = enemyEliteAffix(enemy);
    if (gap < 720) {
      const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      const speed =
        (enemy.windup > 0 ? 18 : enemy.boss ? 110 : 135) *
        (enemy.slow > 0 ? 0.45 : 1) *
        (affix?.speed || 1);
      const stopGap = playerEnemySeparation(enemy);
      const travel = Math.min(speed * dt, Math.max(0, gap - stopGap));
      enemy.x += Math.cos(angle) * travel;
      enemy.y += Math.sin(angle) * travel;
      enemy.step = (enemy.step || 0) + travel * 0.08;
    }
    pushEnemyOutOfPlayer(enemy, 0, true);
    gap = distance(enemy.x, enemy.y, player.x, player.y);
    const attackGap = playerEnemySeparation(enemy) + (enemy.boss ? 18 : 12);
    if (gap <= attackGap && enemy.attackCd <= 0 && enemy.windup <= 0) {
      enemy.windup = enemy.boss ? 0.62 : 0.42;
      enemy.windupMax = enemy.windup;
      enemy.windupAngle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      enemy.attackCd = enemy.boss ? 1.1 : 1.35;
      showCombatSpark(
        enemy.x + Math.cos(enemy.windupAngle) * 28,
        enemy.y + Math.sin(enemy.windupAngle) * 28 - 10,
        enemy.color || "#ff5f6d",
        enemy.boss ? "bossTell" : "tell",
      );
    }
    if (windupBefore > 0 && enemy.windup <= 0 && gap <= attackGap + 12) {
      enemy.swing = 0.18;
      const dealt = Math.max(
        6,
        Math.round(enemy.atk * (1 - bestiaryDefenseBonus(enemy))) - totalDef(),
      );
      hurtPlayer(dealt, enemy);
      if (affix?.leech) {
        const healed = Math.max(4, Math.round(enemy.maxHp * affix.leech));
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + healed);
        showEffect(enemy.x, enemy.y - 64, `흡혈 +${healed}`, affix.color);
      }
    }
  });
  state.enemies = state.enemies.filter((enemy) => enemy.hp > 0);
}

function updateCompanion(dt) {
  syncCompanionUnlocks(false);
  const companion = activeCompanion();
  if (!companion) return;
  const { spec, entry } = companion;
  const player = state.player;
  const pos = state.companionPosition || {
    x: player.x - 64,
    y: player.y + 52,
    phase: 0,
    attackFlash: 0,
  };
  state.companionPosition = pos;
  const desiredAngle = player.facing + Math.PI * 0.78;
  const targetX = player.x + Math.cos(desiredAngle) * 72;
  const targetY = player.y + Math.sin(desiredAngle) * 54 + 18;
  const dx = targetX - pos.x;
  const dy = targetY - pos.y;
  const gap = Math.hypot(dx, dy);
  if (gap > 360) {
    pos.x = player.x - 64;
    pos.y = player.y + 52;
  } else if (gap > 2) {
    const speed = Math.min(gap, (230 + statValue("agi") * 2) * dt);
    pos.x += (dx / gap) * speed;
    pos.y += (dy / gap) * speed;
    pos.phase = (pos.phase || 0) + speed * 0.08;
  }
  entry.cooldown = Math.max(0, (entry.cooldown || 0) - dt);
  pos.attackFlash = Math.max(0, (pos.attackFlash || 0) - dt);
  if (entry.cooldown > 0) return;
  if (spec.heal && player.hp < player.maxHp * 0.62) {
    const heal = Math.round(spec.heal + (entry.level || 1) * 6);
    player.hp = Math.min(player.maxHp, player.hp + heal);
    entry.cooldown = Math.max(4.8, spec.cooldown - (entry.level || 1) * 0.05);
    pos.attackFlash = 0.42;
    showEffect(player.x, player.y - 58, `+${heal}`, spec.color);
    return;
  }
  const target = state.enemies
    .filter((enemy) => distance(pos.x, pos.y, enemy.x, enemy.y) <= spec.range)
    .sort(
      (a, b) =>
        distance(pos.x, pos.y, a.x, a.y) - distance(pos.x, pos.y, b.x, b.y),
    )[0];
  if (!target) return;
  const dealt = Math.max(
    3,
    Math.round(
      totalAtk() * spec.damage +
        (entry.level || 1) * 3.4 -
        target.def * (spec.melee ? 0.45 : 0.3),
    ),
  );
  target.hp -= dealt;
  target.hit = 0.16;
  entry.cooldown = Math.max(1.25, spec.cooldown - (entry.level || 1) * 0.035);
  pos.attackFlash = 0.34;
  pos.attackTarget = { x: target.x, y: target.y, ttl: 0.22 };
  showEffect(target.x, target.y - 44, `-${dealt}`, spec.color);
  if (target.hp <= 0) killEnemy(target);
}

function updateEnemySpecial(enemy, gap) {
  const canCast =
    enemy.specialCd <= 0 &&
    gap < (enemy.boss || enemy.expedition ? 780 : 520) &&
    !enemy.windup;
  if (!canCast) return;
  const spec = enemySpecialSpec(enemy);
  if (!spec) {
    enemy.specialCd = 2.4 + Math.random() * 2.2;
    return;
  }
  const player = state.player;
  enemy.specialCd =
    spec.cooldown *
    (enemy.boss ? 0.82 : 1) *
    (enemy.expedition ? 0.88 : 1) *
    (enemyEliteAffix(enemy)?.specialCd || 1);
  enemy.cast = 0.34;
  if (spec.kind === "circle") {
    addHazard({
      type: spec.type || "circle",
      x: player.x + (Math.random() * 120 - 60),
      y: player.y + (Math.random() * 120 - 60),
      radius: spec.radius * (enemy.boss ? 1.18 : 1),
      delay: spec.delay,
      ttl: spec.ttl,
      damage: Math.max(8, Math.round(enemy.atk * spec.damage)),
      color: spec.color || enemy.color,
      label: spec.label,
    });
  } else if (spec.kind === "line") {
    const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    addHazard({
      type: "line",
      x: enemy.x,
      y: enemy.y,
      angle,
      length: spec.length * (enemy.boss ? 1.16 : 1),
      width: spec.width,
      delay: spec.delay,
      ttl: spec.ttl,
      damage: Math.max(8, Math.round(enemy.atk * spec.damage)),
      color: spec.color || enemy.color,
      label: spec.label,
    });
  } else if (spec.kind === "projectile") {
    const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    addHazard({
      type: "projectile",
      x: enemy.x,
      y: enemy.y - 8,
      vx: Math.cos(angle) * spec.speed,
      vy: Math.sin(angle) * spec.speed,
      radius: spec.radius,
      delay: 0,
      ttl: spec.ttl,
      damage: Math.max(8, Math.round(enemy.atk * spec.damage)),
      color: spec.color || enemy.color,
      label: spec.label,
    });
  }
  showEffect(enemy.x, enemy.y - 72, spec.label, spec.color || enemy.color);
}

function enemySpecialSpec(enemy) {
  const common = {
    slime: {
      kind: "circle",
      type: "pool",
      label: "산성 웅덩이",
      radius: 52,
      delay: 0.48,
      ttl: 1.2,
      damage: 0.72,
      cooldown: 4.2,
      color: "#53e2a8",
    },
    wolf: {
      kind: "line",
      label: "그늘 돌진",
      length: 210,
      width: 36,
      delay: 0.36,
      ttl: 0.36,
      damage: 0.9,
      cooldown: 3.8,
      color: "#8be66f",
    },
    thorn: {
      kind: "circle",
      type: "snare",
      label: "가시 폭발",
      radius: 64,
      delay: 0.62,
      ttl: 0.9,
      damage: 0.88,
      cooldown: 4.4,
      color: "#9cffb4",
    },
    raider: {
      kind: "projectile",
      label: "투척 단검",
      radius: 12,
      speed: 420,
      ttl: 1.6,
      damage: 0.78,
      cooldown: 3.4,
      color: "#ffba5a",
    },
    mist: {
      kind: "circle",
      type: "mist",
      label: "안개 장막",
      radius: 78,
      delay: 0.7,
      ttl: 1.15,
      damage: 0.92,
      cooldown: 4.1,
      color: "#42d7ff",
    },
    golem: {
      kind: "line",
      label: "지진 파동",
      length: 260,
      width: 54,
      delay: 0.72,
      ttl: 0.45,
      damage: 1.05,
      cooldown: 4.8,
      color: "#d66b34",
    },
    wraith: {
      kind: "projectile",
      label: "빙혼탄",
      radius: 16,
      speed: 360,
      ttl: 2.0,
      damage: 0.94,
      cooldown: 3.7,
      color: "#b7ecff",
    },
    knight: {
      kind: "line",
      label: "성채 참격",
      length: 240,
      width: 48,
      delay: 0.48,
      ttl: 0.4,
      damage: 1.08,
      cooldown: 3.9,
      color: "#d08cff",
    },
    shade: {
      kind: "circle",
      type: "void",
      label: "월식 낙인",
      radius: 84,
      delay: 0.58,
      ttl: 1.2,
      damage: 1.08,
      cooldown: 3.6,
      color: "#ff5f6d",
    },
    archon: {
      kind: "line",
      label: "별빛 처형",
      length: 360,
      width: 58,
      delay: 0.72,
      ttl: 0.55,
      damage: 1.22,
      cooldown: 3.4,
      color: "#f8f871",
    },
    stalker: {
      kind: "line",
      label: "심연 급습",
      length: 270,
      width: 42,
      delay: 0.32,
      ttl: 0.34,
      damage: 1.02,
      cooldown: 3.3,
      color: "#7cff9b",
    },
    duelist: {
      kind: "line",
      label: "결투 찌르기",
      length: 300,
      width: 34,
      delay: 0.28,
      ttl: 0.32,
      damage: 1.08,
      cooldown: 3.2,
      color: "#ff9f6e",
    },
    siren: {
      kind: "circle",
      type: "song",
      label: "폭풍 노래",
      radius: 96,
      delay: 0.82,
      ttl: 1.4,
      damage: 1.04,
      cooldown: 4.0,
      color: "#69dcff",
    },
    automaton: {
      kind: "projectile",
      label: "태엽 포탄",
      radius: 18,
      speed: 330,
      ttl: 2.2,
      damage: 1.05,
      cooldown: 3.5,
      color: "#b987ff",
    },
    alchemist: {
      kind: "circle",
      type: "alchemy",
      label: "연금 폭발",
      radius: 88,
      delay: 0.68,
      ttl: 1.05,
      damage: 1.12,
      cooldown: 3.7,
      color: "#d08cff",
    },
    sentinel: {
      kind: "line",
      label: "성좌 광선",
      length: 390,
      width: 52,
      delay: 0.74,
      ttl: 0.5,
      damage: 1.2,
      cooldown: 3.3,
      color: "#f8f871",
    },
    seraph: {
      kind: "circle",
      type: "starfall",
      label: "별비 낙하",
      radius: 98,
      delay: 0.66,
      ttl: 1.2,
      damage: 1.16,
      cooldown: 3.3,
      color: "#d8f7ff",
    },
    voidbeast: {
      kind: "circle",
      type: "abyss",
      label: "무저갱 포식",
      radius: 112,
      delay: 0.78,
      ttl: 1.35,
      damage: 1.28,
      cooldown: 3.1,
      color: "#9f7cff",
    },
  };
  return common[enemy.type] || null;
}

function addHazard(hazard) {
  state.hazards.push({
    id: `h${Date.now()}${Math.random()}`,
    active: false,
    hit: false,
    ...hazard,
  });
  state.hazards = state.hazards.slice(-42);
}

function updateHazards(dt) {
  const player = state.player;
  state.hazards = state.hazards
    .map((hazard) => {
      const next = { ...hazard };
      if (next.delay > 0) {
        next.delay -= dt;
        if (next.delay <= 0) next.active = true;
      } else {
        next.active = true;
      }
      if (next.type === "projectile" && next.active) {
        next.x += (next.vx || 0) * dt;
        next.y += (next.vy || 0) * dt;
      }
      next.ttl -= dt;
      if (next.active && !next.hit && hazardHitsPlayer(next, player)) {
        next.hit = true;
        hurtPlayer(next.damage || 8);
        showEffect(player.x, player.y - 54, next.label || "피격", next.color);
      }
      return next;
    })
    .filter((hazard) => hazard.ttl > 0);
}

function hazardHitsPlayer(hazard, player) {
  if (hazard.type === "line") {
    const dx = player.x - hazard.x;
    const dy = player.y - hazard.y;
    const along = Math.cos(hazard.angle) * dx + Math.sin(hazard.angle) * dy;
    const side = Math.abs(
      -Math.sin(hazard.angle) * dx + Math.cos(hazard.angle) * dy,
    );
    return (
      along >= 0 &&
      along <= (hazard.length || 0) &&
      side <= (hazard.width || 0) / 2 + PLAYER_BODY_RADIUS
    );
  }
  return (
    distance(player.x, player.y, hazard.x, hazard.y) <=
    (hazard.radius || 20) + PLAYER_BODY_RADIUS
  );
}

function updateDrops() {
  const player = state.player;
  state.drops = state.drops.filter((drop) => {
    if (drop.zone !== state.zone) return true;
    if (distance(player.x, player.y, drop.x, drop.y) > 34) return true;
    if (drop.kind === "gold") player.gold += drop.value;
    if (drop.kind === "quest") addQuestProgress(1);
    if (drop.kind === "item") {
      const item = ITEMS[drop.item];
      const wasOwned =
        (player.inventory[drop.item] || 0) > 0 ||
        equippedGearIds().includes(drop.item);
      const comparison = isGearItem(item) ? gearComparison(drop.item) : null;
      player.inventory[drop.item] =
        (player.inventory[drop.item] || 0) + (drop.count || 1);
      if (isGearItem(item)) {
        const deltaText =
          comparison && comparison.currentId !== drop.item
            ? ` · 착용 대비 ${comparison.delta > 0 ? "+" : ""}${comparison.delta}`
            : "";
        toast(`${item.name} 획득${deltaText}. 가방에서 장착할 수 있습니다.`);
        showEffect(
          drop.x,
          drop.y - 36,
          wasOwned
            ? "장비 추가 획득"
            : comparison?.delta > 6
              ? "장비 추천!"
              : "신규 장비",
          rarityInfo(item).color,
        );
      } else if (item?.type === "rune") {
        toast(`${item.name} 획득. 각인 메뉴에서 장착할 수 있습니다.`);
      }
      syncTitleUnlocks(true);
    }
    showEffect(
      drop.x,
      drop.y,
      drop.kind === "gold" ? `+${drop.value}G` : drop.label,
      drop.kind === "item" ? rarityInfo(ITEMS[drop.item]).color : "#f8f871",
    );
    return false;
  });
}

function dash() {
  if (modalMode || speechBubble) return;
  const player = state.player;
  if ((player.dashCd || 0) > 0) return;
  let dx =
    Number(keys.has("arrowright") || keys.has("d")) -
    Number(keys.has("arrowleft") || keys.has("a"));
  let dy =
    Number(keys.has("arrowdown") || keys.has("s")) -
    Number(keys.has("arrowup") || keys.has("w"));
  const len = Math.hypot(dx, dy);
  if (len) {
    dx /= len;
    dy /= len;
  } else {
    dx = Math.cos(player.facing);
    dy = Math.sin(player.facing);
  }
  player.dashVx = dx;
  player.dashVy = dy;
  player.dashTime = 0.18;
  player.dashCd = Math.max(0.75, 1.05 - statValue("agi") * 0.02);
  player.invuln = Math.max(
    player.invuln,
    0.22 + specializationRank("ward") * 0.015,
  );
  showEffect(player.x, player.y - 44, "회피", "#48a5ff");
}

function oathArtById(id) {
  return OATH_ARTS.find((art) => art.id === id) || OATH_ARTS[0];
}

function oathArtUnlocked(art) {
  return (state.player.skillRank || 0) >= (art.unlock || 0);
}

function oathArtCost(art) {
  return Math.max(
    Math.ceil(art.cost * 0.52),
    art.cost -
      statValue("wis") -
      (state.player.skillRank || 0) -
      specializationRank("surge") -
      itemBonus("skillCost") -
      gearCollectionBonus("skillCost") -
      buffBonus("skillCost") -
      npcBondBonus("skillCost") -
      setBonus("skillCost") -
      runeBonus("skillCost") -
      decisionBonus("skillCost") -
      trialBonus("skillCost") -
      commendationBonus("skillCost"),
  );
}

function oathArtCooldown(art) {
  return Math.max(
    art.minCooldown || 2.6,
    art.cooldown -
      (state.player.skillRank || 0) * 0.24 -
      specializationRank("surge") * 0.08 -
      itemBonus("skillCd") -
      gearCollectionBonus("skillCd") -
      buffBonus("skillCd") -
      npcBondBonus("skillCd") -
      setBonus("skillCd") -
      runeBonus("skillCd") -
      decisionBonus("skillCd") -
      trialBonus("skillCd") -
      commendationBonus("skillCd"),
  );
}

function oathCooldownValue(id) {
  const player = state.player;
  if (!player.oathCooldowns)
    player.oathCooldowns = Object.fromEntries(
      OATH_ARTS.map((art) => [art.id, 0]),
    );
  return player.oathCooldowns[id] || 0;
}

function attack(skill = false, artId = "cleave") {
  if (modalMode || speechBubble) return;
  const player = state.player;
  let art = null;
  if (skill) {
    art = oathArtById(artId);
    if (!oathArtUnlocked(art))
      return toast(`${art.name}은 서약기 Lv.${art.unlock}에 열립니다.`);
    const cooldown = oathCooldownValue(art.id);
    if (cooldown > 0)
      return toast(`${art.name} 준비 중입니다. ${cooldown.toFixed(1)}초`);
    const cost = oathArtCost(art);
    if (player.mp < cost) return toast("마나가 부족합니다.");
    player.mp -= cost;
    player.oathCooldowns[art.id] = oathArtCooldown(art);
    player.skillCd = player.oathCooldowns.cleave || 0;
    if (art.shield) {
      player.oathShield = Math.max(
        player.oathShield || 0,
        art.shield + specializationRank("ward") * 0.08,
      );
      player.invuln = Math.max(
        player.invuln,
        0.48 + specializationRank("ward") * 0.02,
      );
    }
  } else {
    if (player.attackCd > 0) return;
    player.attackCd = Math.max(0.22, 0.34 - statValue("agi") * 0.006);
  }
  attackFlash = skill ? 0.34 : 0.18;
  const range = skill ? art.range : 92;
  const arc = skill ? art.arc : 0.9;
  const damage = Math.round(
    totalAtk() *
      (skill
        ? art.multiplier +
          (player.skillRank || 0) * 0.18 +
          specializationRank("surge") * 0.12 +
          itemBonus("skillDamage") +
          gearCollectionBonus("skillDamage") +
          setBonus("skillDamage") +
          runeBonus("skillDamage") +
          buffBonus("skillDamage") +
          companionBonus("skillDamage") +
          npcBondBonus("skillDamage") +
          sanctuaryBonus("skillDamage") +
          decisionBonus("skillDamage") +
          trialBonus("skillDamage") +
          patrolBonus("skillDamage") +
          armoryBonus("skillDamage") +
          campaignBonus("skillDamage") +
          tacticManualBonus("skillDamage") +
          relicBonus("skillDamage") +
          commendationBonus("skillDamage") +
          titleBonus("skillDamage")
        : 1 +
          specializationRank("blade") * 0.025 +
          itemBonus("basicDamage") +
          gearCollectionBonus("basicDamage") +
          setBonus("basicDamage") +
          runeBonus("basicDamage") +
          buffBonus("basicDamage") +
          companionBonus("basicDamage") +
          npcBondBonus("basicDamage") +
          sanctuaryBonus("basicDamage") +
          decisionBonus("basicDamage") +
          trialBonus("basicDamage") +
          patrolBonus("basicDamage") +
          armoryBonus("basicDamage") +
          campaignBonus("basicDamage") +
          tacticManualBonus("basicDamage") +
          commendationBonus("basicDamage") +
          titleBonus("basicDamage")) +
      Math.random() * 12,
  );
  let hitCount = 0;
  state.enemies.forEach((enemy) => {
    const gap = distance(player.x, player.y, enemy.x, enemy.y);
    const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
    const delta = Math.abs(normalizeAngle(angle - player.facing));
    const bodyContact = gap <= playerEnemySeparation(enemy) + 10;
    if (bodyContact || (gap <= range + enemyRadius(enemy) && delta <= arc)) {
      const studiedDamage = Math.round(
        damage * (1 + bestiaryDamageBonus(enemy)),
      );
      const dealt = Math.max(4, studiedDamage - enemy.def);
      enemy.hp -= dealt;
      enemy.hit = 0.16;
      if (skill && art.slow) enemy.slow = Math.max(enemy.slow || 0, art.slow);
      if (bodyContact) nudgeEnemyFromPlayer(enemy, skill ? 42 : 26);
      else if (skill && art.shield && gap > 0) nudgeEnemyFromPlayer(enemy, 34);
      hitCount += 1;
      showCombatSpark(
        enemy.x,
        enemy.y - (enemy.boss ? 34 : 24),
        skill ? art.color : weaponHitColor(),
        skill ? "skillHit" : "slash",
      );
      showEffect(
        enemy.x,
        enemy.y - 28,
        `-${dealt}`,
        skill ? art.color : "#fffbba",
      );
      if (enemy.hp <= 0) killEnemy(enemy);
    }
  });
  if (skill) {
    showSkillEffect(art, hitCount);
    if (hitCount) showEffect(player.x, player.y - 52, art.name, art.color);
    else showEffect(player.x, player.y - 52, "빗나감", "#a8bdd5");
  }
  if (hitCount) {
    player.combo = Math.min(99, (player.combo || 0) + hitCount);
    player.comboTimer = 4.5;
    if (specializationRank("blade") && !skill)
      player.mp = Math.min(
        player.maxMp,
        player.mp + hitCount * specializationRank("blade") * 0.45,
      );
    if (player.combo >= 8)
      showEffect(player.x, player.y - 72, `${player.combo}연격`, "#53e2a8");
  }
}

function weaponHitColor() {
  const weapon = ITEMS[state.player.equipment?.weapon];
  return weapon ? rarityInfo(weapon).color : "#fffbba";
}

function killEnemy(enemy) {
  const spec = ENEMIES[enemy.type];
  const affix = enemyEliteAffix(enemy);
  const comboBonus = 1 + Math.min(0.28, (state.player.combo || 0) * 0.012);
  const xp = Math.round(
    spec.xp *
      (enemy.boss ? 4.2 : 1) *
      (affix?.reward || 1) *
      comboBonus *
      (1 +
        itemBonus("xpGain") +
        gearCollectionBonus("xpGain") +
        setBonus("xpGain") +
        regionBonus("xpGain") +
        runeBonus("xpGain") +
        buffBonus("xpGain") +
        companionBonus("xpGain") +
        npcBondBonus("xpGain") +
        sanctuaryBonus("xpGain") +
        decisionBonus("xpGain") +
        trialBonus("xpGain") +
        bestiaryRewardBonus(enemy, "xpGain") +
        huntPlanBonus(enemy, "xpGain") +
        patrolBonus("xpGain") +
        armoryBonus("xpGain") +
        campaignBonus("xpGain") +
        tacticManualBonus("xpGain") +
        relicBonus("xpGain") +
        commendationBonus("xpGain") +
        titleBonus("xpGain")),
  );
  const gold = Math.round(
    spec.gold *
      (enemy.boss ? 3.6 : 1) *
      (affix?.gold || affix?.reward || 1) *
      comboBonus *
      (1 +
        itemBonus("goldGain") +
        gearCollectionBonus("goldGain") +
        setBonus("goldGain") +
        regionBonus("goldGain") +
        runeBonus("goldGain") +
        buffBonus("goldGain") +
        companionBonus("goldGain") +
        npcBondBonus("goldGain") +
        sanctuaryBonus("goldGain") +
        decisionBonus("goldGain") +
        trialBonus("goldGain") +
        bestiaryRewardBonus(enemy, "goldGain") +
        huntPlanBonus(enemy, "goldGain") +
        patrolBonus("goldGain") +
        armoryBonus("goldGain") +
        campaignBonus("goldGain") +
        tacticManualBonus("goldGain") +
        relicBonus("goldGain") +
        commendationBonus("goldGain") +
        titleBonus("goldGain")),
  );
  giveReward({ xp, gold });
  addCompanionXp(Math.max(4, Math.round(xp * (enemy.boss ? 0.26 : 0.16))));
  addGearMasteryXp(Math.max(3, Math.round(xp * (enemy.boss ? 0.08 : 0.045))));
  recordEnemyDefeat(enemy);
  if (affix) {
    addRegionStability(state.zone, 1, "");
    showEffect(enemy.x, enemy.y - 84, `${affix.name} 정예 격파`, affix.color);
  }
  syncTitleUnlocks(true);
  handleExpeditionKill(enemy, xp, gold);
  if (!enemy.echoTrialId) recordWorldEventKill(enemy);
  rollTreasureFragment(enemy);
  const equipmentDrop = rollMonsterEquipment(enemy);
  if (equipmentDrop) {
    const item = ITEMS[equipmentDrop];
    state.drops.push({
      zone: state.zone,
      x: enemy.x + Math.random() * 44 - 22,
      y: enemy.y + Math.random() * 44 - 22,
      kind: "item",
      item: equipmentDrop,
      label: item?.name || equipmentDrop,
    });
    showEffect(enemy.x, enemy.y - 58, "장비 드롭!", rarityInfo(item).color);
  }
  const materialDrop = rollMonsterMaterial(enemy);
  if (materialDrop) {
    state.drops.push({
      zone: state.zone,
      x: enemy.x + Math.random() * 52 - 26,
      y: enemy.y + Math.random() * 52 - 26,
      kind: "item",
      item: materialDrop.item,
      count: materialDrop.count,
      label: `${ITEMS[materialDrop.item]?.name || materialDrop.item} x${materialDrop.count}`,
    });
  }
  const runeDrop = rollMonsterRune(enemy);
  if (runeDrop) {
    const item = ITEMS[runeDrop];
    state.drops.push({
      zone: state.zone,
      x: enemy.x + Math.random() * 56 - 28,
      y: enemy.y + Math.random() * 56 - 28,
      kind: "item",
      item: runeDrop,
      label: item?.name || runeDrop,
    });
    showEffect(enemy.x, enemy.y - 76, "각인 발견!", rarityInfo(item).color);
  }
  if (enemy.echoTrialId) {
    completeEchoTrial(enemy.echoTrialId, enemy, xp, gold);
    return;
  }
  if (enemy.namedHuntId) {
    completeNamedHunt(enemy.namedHuntId, enemy);
    return;
  }
  const quest = currentQuest();
  if (
    quest?.zone === state.zone &&
    quest.enemy === enemy.type &&
    (quest.type === "hunt" || quest.type === "boss")
  ) {
    addQuestProgress(1);
  }
  if (Math.random() < 0.22 || quest?.type === "collect") {
    const collectQuest = currentQuest();
    const rareItem =
      collectQuest?.type !== "collect" && !enemy.boss && Math.random() < 0.08
        ? Math.random() < 0.55
          ? "smallPotion"
          : "manaDew"
        : "";
    state.drops.push({
      zone: state.zone,
      x: enemy.x + Math.random() * 38 - 19,
      y: enemy.y + Math.random() * 38 - 19,
      kind: rareItem
        ? "item"
        : collectQuest?.type === "collect" && collectQuest.zone === state.zone
          ? "quest"
          : "gold",
      value: Math.max(8, Math.round(gold * 0.45)),
      item: rareItem,
      label: rareItem ? ITEMS[rareItem].name : collectQuest?.item || "골드",
    });
  }
}

function addCompanionXp(amount = 0) {
  const companion = activeCompanion();
  if (!companion || amount <= 0) return;
  const { spec, entry } = companion;
  if ((entry.level || 1) >= 30) return;
  entry.xp = (entry.xp || 0) + amount;
  let leveled = false;
  while (
    (entry.level || 1) < 30 &&
    entry.xp >= companionXpForLevel(entry.level || 1)
  ) {
    entry.xp -= companionXpForLevel(entry.level || 1);
    entry.level = (entry.level || 1) + 1;
    leveled = true;
  }
  if (leveled) {
    showEffect(
      state.companionPosition?.x || state.player.x,
      (state.companionPosition?.y || state.player.y) - 56,
      `${spec.name} Lv.${entry.level}`,
      spec.color,
    );
    syncTitleUnlocks(true);
  }
}

function rollMonsterMaterial(enemy) {
  const rule = MONSTER_MATERIAL_DROPS[enemy.type];
  if (!rule || !ITEMS[rule.item]) return null;
  const chance =
    rule.chance +
    (enemy.boss ? 0.18 : 0) +
    (enemy.affix ? 0.035 : 0) +
    huntPlanBonus(enemy, "materialDrop") +
    patrolBonus("dropChance") * 0.35 +
    armoryBonus("dropChance") * 0.35 +
    campaignBonus("dropChance") * 0.35 +
    tacticManualBonus("dropChance") * 0.35 +
    relicBonus("dropChance") * 0.5 +
    commendationBonus("dropChance") * 0.4;
  if (Math.random() > chance) return null;
  const spread = Math.max(0, rule.max - rule.min);
  const count = rule.min + Math.floor(Math.random() * (spread + 1));
  return {
    item: rule.item,
    count: count + (enemy.boss ? 1 : 0) + (enemy.affix ? 1 : 0),
  };
}

function rollMonsterRune(enemy) {
  const pool = (MONSTER_RUNE_DROPS[enemy.type] || []).filter(
    (id) => ITEMS[id]?.type === "rune",
  );
  if (!pool.length) return "";
  const baseChance = enemy.boss ? 0.11 : 0.018;
  const progressBonus = Math.min(
    0.018,
    Math.floor(state.questIndex / 16) * 0.003,
  );
  if (
    Math.random() >
    baseChance +
      progressBonus +
      runeBonus("dropChance") * 0.6 +
      buffBonus("dropChance") * 0.35 +
      npcBondBonus("dropChance") * 0.4 +
      bestiaryDropBonus(enemy) * 0.5 +
      huntPlanBonus(enemy, "runeDrop") +
      patrolBonus("dropChance") * 0.35 +
      armoryBonus("dropChance") * 0.35 +
      campaignBonus("dropChance") * 0.35 +
      tacticManualBonus("dropChance") * 0.35 +
      relicBonus("dropChance") * 0.45 +
      commendationBonus("dropChance") * 0.35 +
      (enemyEliteAffix(enemy)?.drop || 0) * 0.5
  )
    return "";
  return pool[Math.floor(Math.random() * pool.length)] || "";
}

function monsterEquipmentDropPool(type) {
  return [
    ...new Set(
      (MONSTER_EQUIPMENT_DROPS[type] || []).filter((id) =>
        isGearItem(ITEMS[id]),
      ),
    ),
  ];
}

function monsterEquipmentDropChance(enemy = {}) {
  const type = enemy.type || "";
  if (!monsterEquipmentDropPool(type).length) return 0;
  const affix = enemyEliteAffix(enemy);
  const baseChance = enemy.boss ? 0.16 : 0.045;
  const renownBonus = Math.min(0.025, (state.player.renown || 0) * 0.00035);
  const expeditionBonus = enemy.expedition
    ? expeditionModifier()?.drop || 0
    : 0;
  return clamp(
    baseChance +
      renownBonus +
      expeditionBonus +
      (affix?.drop || 0) +
      bestiaryDropBonus(enemy) +
      itemBonus("dropChance") +
      gearCollectionBonus("dropChance") +
      setBonus("dropChance") +
      runeBonus("dropChance") +
      buffBonus("dropChance") +
      companionBonus("dropChance") +
      npcBondBonus("dropChance") +
      sanctuaryBonus("dropChance") +
      decisionBonus("dropChance") +
      trialBonus("dropChance") +
      huntPlanBonus(enemy, "equipmentDrop") +
      patrolBonus("dropChance") +
      armoryBonus("dropChance") +
      campaignBonus("dropChance") +
      tacticManualBonus("dropChance") +
      relicBonus("dropChance") +
      commendationBonus("dropChance") +
      titleBonus("dropChance"),
    0,
    0.85,
  );
}

function chanceText(value) {
  return `${Math.round(value * 1000) / 10}%`;
}

function monsterGearLootSummary(type) {
  const ids = monsterEquipmentDropPool(type);
  if (!ids.length) {
    return {
      names: "없음",
      status: "이 몬스터는 고유 장비 드롭이 없습니다.",
    };
  }
  const owned = new Set(gearCollectionIds());
  const ownedIds = ids.filter((id) => owned.has(id));
  const missingIds = ids.filter((id) => !owned.has(id));
  return {
    names: ids
      .map((id) => `${gearName(id)} ${owned.has(id) ? "[획득]" : "[미획득]"}`)
      .join(", "),
    status: `고유 장비 ${ownedIds.length}/${ids.length} 획득 · 미획득 ${missingIds.map(gearName).join(", ") || "없음"} · 일반 기대 ${chanceText(monsterEquipmentDropChance({ type }))} · 보스 기대 ${chanceText(monsterEquipmentDropChance({ type, boss: true }))}`,
  };
}

function recordEnemyDefeat(enemy) {
  const entry = state.bestiary[enemy.type] || { kills: 0 };
  const beforeKills = entry.kills || 0;
  entry.kills = (entry.kills || 0) + 1;
  entry.lastSeen = state.zone;
  if (enemy.boss) entry.bossKills = (entry.bossKills || 0) + 1;
  if (enemy.affix) entry.eliteKills = (entry.eliteKills || 0) + 1;
  state.bestiary[enemy.type] = entry;
  const stage = BESTIARY_RESEARCH_STAGES.find(
    (item) => beforeKills < item.kills && entry.kills >= item.kills,
  );
  if (stage) {
    const spec = ENEMIES[enemy.type];
    showEffect(enemy.x, enemy.y - 104, `연구: ${stage.name}`, "#b7ecff");
    addJournalEntry({
      title: `${spec.name} ${stage.name}`,
      done: [`${spec.name}의 ${stage.name}를 서고에 남겼습니다.`, stage.desc],
    });
    toast(`${spec.name} 연구 단계: ${stage.name}`);
  }
  const contract = REGIONAL_CONTRACTS[state.zone];
  const progress = state.contracts[state.zone];
  if (contract && progress && contract.target === enemy.type) {
    progress.progress = Math.min(
      contractRequirement(state.zone),
      (progress.progress || 0) + 1,
    );
    if (progress.progress >= contractRequirement(state.zone)) {
      toast(`${contract.title} 완료. 의뢰 메뉴에서 보상을 받으세요.`);
    }
  }
  recordBountyDefeat(enemy);
  recordHuntPlanDefeat(enemy);
}

function recordBountyDefeat(enemy) {
  const entry = bountyEntry(state.zone);
  if (!entry || entry.target !== enemy.type) return;
  const required = bountyRequirement(state.zone);
  const amount = enemy.boss ? 3 : enemy.affix ? 2 : 1;
  const before = entry.progress || 0;
  entry.progress = Math.min(required, before + amount);
  if (before < required && entry.progress >= required) {
    toast(
      `${zoneMap[state.zone].name} 현상수배 완료. 수배 메뉴에서 보상을 받으세요.`,
    );
    showEffect(enemy.x, enemy.y - 94, "수배 완료", "#ffba5a");
  }
}

function recordHuntPlanDefeat(enemy) {
  const plans = ensureHuntPlans();
  const active = plans.active;
  const spec = activeHuntPlanForEnemy(enemy);
  if (!active || !spec) return;
  const required = spec.required;
  let amount = enemy.boss ? 3 : enemy.affix ? 2 : 1;
  if (spec.kind === "research") amount += 1;
  if (spec.kind === "trophy" && enemy.affix) amount += 1;
  if (spec.kind === "stability" && enemy.boss) amount += 1;
  const before = active.progress || 0;
  active.progress = Math.min(required, before + amount);
  if (active.progress > before) {
    showEffect(
      enemy.x,
      enemy.y - 88,
      `계획 +${active.progress - before}`,
      spec.type.color,
    );
  }
  if (before < required && active.progress >= required) {
    showEffect(enemy.x, enemy.y - 112, "계획 완료", spec.type.color);
    toast(`${spec.title} 완료. 계획 메뉴에서 보상을 받으세요.`);
  }
}

function contractRequirement(zoneId) {
  const base = REGIONAL_CONTRACTS[zoneId];
  const progress = state.contracts[zoneId] || {};
  const tier = Math.max(1, progress.tier || 1);
  return (base?.required || 12) + (tier - 1) * 8;
}

function contractReward(zoneId) {
  const base = REGIONAL_CONTRACTS[zoneId]?.reward || {};
  const tier = Math.max(1, state.contracts[zoneId]?.tier || 1);
  return {
    xp: Math.round((base.xp || 0) * (1 + (tier - 1) * 0.42)),
    gold: Math.round((base.gold || 0) * (1 + (tier - 1) * 0.34)),
    renown: (base.renown || 1) + Math.floor((tier - 1) / 2),
    item: base.item,
  };
}

function rollMonsterEquipment(enemy) {
  const pool = monsterEquipmentDropPool(enemy.type);
  if (!pool.length) return "";
  if (Math.random() > monsterEquipmentDropChance(enemy)) return "";
  return pool[Math.floor(Math.random() * pool.length)] || "";
}

function hurtPlayer(amount, source = null) {
  const player = state.player;
  if (player.invuln > 0) return;
  const reduced = Math.max(
    1,
    Math.round(
      amount *
        (player.oathShield > 0 ? 0.55 : 1) *
        (1 -
          Math.min(
            0.42,
            specializationRank("ward") * 0.018 +
              itemBonus("damageReduce") +
              gearCollectionBonus("damageReduce") +
              setBonus("damageReduce") +
              runeBonus("damageReduce") +
              buffBonus("damageReduce") +
              companionBonus("damageReduce") +
              npcBondBonus("damageReduce") +
              sanctuaryBonus("damageReduce") +
              decisionBonus("damageReduce") +
              trialBonus("damageReduce") +
              patrolBonus("damageReduce") +
              armoryBonus("damageReduce") +
              campaignBonus("damageReduce") +
              tacticManualBonus("damageReduce") +
              relicBonus("damageReduce") +
              commendationBonus("damageReduce") +
              titleBonus("damageReduce"),
          )),
    ),
  );
  player.hp -= reduced;
  player.invuln = 0.75 + specializationRank("ward") * 0.015;
  player.hurtFlash = 0.34;
  showCombatSpark(
    player.x,
    player.y - 24,
    source?.color || "#ff5f6d",
    source?.boss ? "bossHurt" : "hurt",
  );
  showEffect(player.x, player.y - 34, `피격 -${reduced}`, "#ff5f6d");
  if (player.hp <= 0) {
    const echoTrial = activeEchoTrial();
    const namedHunt = activeNamedHunt();
    if (echoTrial) {
      echoTrialEntry().active = null;
      state.enemies = state.enemies.filter((enemy) => !enemy.echoTrialId);
    }
    if (namedHunt) {
      namedHuntEntry().active = null;
      state.enemies = state.enemies.filter((enemy) => !enemy.namedHuntId);
    }
    player.hp = Math.round(player.maxHp * 0.62);
    player.mp = Math.round(player.maxMp * 0.55);
    player.combo = 0;
    player.comboTimer = 0;
    player.gold = Math.max(
      0,
      player.gold - Math.max(20, Math.round(player.gold * 0.08)),
    );
    changeZone("lumen");
    toast(
      echoTrial
        ? `${echoTrial.title}에 실패하고 루멘 성소에서 다시 일어났습니다. 일부 골드를 잃었습니다.`
        : namedHunt
          ? `${namedHuntDisplayName(namedHunt)} 토벌에 실패하고 루멘 성소에서 다시 일어났습니다. 일부 골드를 잃었습니다.`
          : "쓰러졌지만 루멘 성소에서 다시 일어났습니다. 일부 골드를 잃었습니다.",
    );
  }
}

function interact() {
  if (modalMode) return;
  if (speechBubble) return advanceSpeechBubble();
  const target = interactionTarget();
  if (target?.type === "npc") return talkToNpc(target.npc);
  if (target?.type === "expeditionNode")
    return claimExpeditionNode(target.node);
  if (target?.type === "secret") return collectSecretLandmark(target.secret);
  if (target?.type === "treasure") return collectTreasureSite(target.site);
  if (target?.type === "camp") return restAtCampsite(target.camp);
  if (target?.type === "memory") return collectMemoryFragment(target.memory);
  if (target?.type === "forage") return collectForageNode(target.node);
  if (target?.type === "relic") return inspectRestoredRelic(target.relic);
  if (target?.type === "worldEvent") return completeWorldEvent("조사 완료");
  if (target?.type === "portal") return openTravel(target.portal.to);
  toast("가까운 대상이 없습니다.");
}

function interactionTarget() {
  const npc = nearestNpc();
  if (npc && npc.d < 96) return { type: "npc", npc };
  const node = nearestExpeditionNode();
  if (node && node.d < 104) return { type: "expeditionNode", node };
  const secret = nearestSecretLandmark();
  if (secret && secret.d < 112) return { type: "secret", secret };
  const treasure = nearestTreasureSite();
  if (treasure && treasure.d < 116) return { type: "treasure", site: treasure };
  const camp = nearestCampsite();
  if (camp && camp.d < 118) return { type: "camp", camp };
  const memory = nearestMemoryFragment();
  if (memory && memory.d < 108) return { type: "memory", memory };
  const forage = nearestForageNode();
  if (forage && forage.d < 108) return { type: "forage", node: forage };
  const relic = nearestRestoredRelic();
  if (relic && relic.d < 116) return { type: "relic", relic };
  const event = nearestWorldEvent();
  if (event && event.d < 116) return { type: "worldEvent", event };
  const portal = currentZone().portals.find(
    (item) => distance(state.player.x, state.player.y, item.x, item.y) < 105,
  );
  if (portal) return { type: "portal", portal };
  return null;
}

function nearestNpc() {
  return currentZone()
    .npc.map((npc) => ({
      ...npc,
      d: distance(state.player.x, state.player.y, npc.x, npc.y),
    }))
    .sort((a, b) => a.d - b.d)[0];
}

function nearestExpeditionNode() {
  const expedition = activeExpedition();
  if (!expedition || expedition.zone !== state.zone) return null;
  return (state.expeditionNodes || [])
    .map((node) => ({
      ...node,
      d: distance(state.player.x, state.player.y, node.x, node.y),
    }))
    .sort((a, b) => a.d - b.d)[0];
}

function talkToNpc(npc) {
  const quest = currentQuest();
  if (npc.shop) {
    return startSpeechBubble(
      npc,
      [
        `${npc.role} ${npc.name}: 필요한 장비와 소모품을 준비해 두었습니다.`,
        "보스 보상으로 얻은 장비는 가방에서 다시 착용할 수 있습니다.",
      ],
      () => openShop(npc),
    );
  }
  if (quest && quest.npc === npc.id) {
    if (quest.type === "talk" && state.questProgress < quest.required) {
      return startSpeechBubble(npc, quest.intro, () => {
        state.questProgress = quest.required;
        completeQuest(quest);
      });
    }
    if (questReady(quest))
      return startSpeechBubble(npc, quest.done, () => completeQuest(quest));
    return startSpeechBubble(
      npc,
      quest.intro.concat([
        `현재 목표: ${questObjectiveText(quest)}`,
        `왜 해야 하나: ${quest.reason || "다음 장을 열기 위한 핵심 단계입니다."}`,
        `예상 보상: ${rewardText(quest.reward)}`,
      ]),
    );
  }
  startSpeechBubble(npc, [
    `${npc.role} ${npc.name}: 지금은 ${currentZone().name}의 상황을 살피고 있습니다.`,
    "퀘스트 목표를 따라가면 다시 도움이 필요할 때가 올 겁니다.",
  ]);
}

function startSpeechBubble(npc, lines = [], onDone = null) {
  const speaker = npc || {
    id: "system",
    name: "서약",
    role: "기록",
    x: state.player.x,
    y: state.player.y,
  };
  speechBubble = {
    npcId: speaker.id,
    name: speaker.name || "서약",
    role: speaker.role || "",
    x: speaker.x,
    y: speaker.y,
    lines: lines.filter(Boolean),
    index: 0,
    onDone,
  };
}

function advanceSpeechBubble() {
  if (!speechBubble) return false;
  if (speechBubble.index < speechBubble.lines.length - 1) {
    speechBubble.index += 1;
    return true;
  }
  const done = speechBubble.onDone;
  speechBubble = null;
  done?.();
  return true;
}

function findNpcById(id) {
  return currentZone().npc.find((npc) => npc.id === id) || null;
}
