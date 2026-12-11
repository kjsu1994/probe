/* Good ETC RPG (Module 4/5): Interactive Modals, Shops, Goal Audit, Quick Guide & HUD Sync */
function openShop(npc) {
  modalMode = "shop";
  const list = SHOPS[npc.shop] || [];
  const discount = shopDiscount();
  ui.modal.innerHTML = `
    <h2>${npc.name}의 상점</h2>
    <p class="rpg-muted">보유 골드: ${state.player.gold}G · 장비는 구매 후 가방에 보관되고 즉시 착용됩니다.${discount ? ` · 지역 감사 할인 ${Math.round(discount * 100)}%` : ""}</p>
    <div class="item-grid">
      ${list
        .map((id) => {
          const item = ITEMS[id];
          const price = shopItemPrice(item);
          const originalPrice =
            price < item.price
              ? ` <span class="rpg-muted">(기본 ${item.price}G)</span>`
              : "";
          return `<div class="item-card">
            <strong>${escapeHtml(item.name)} <span style="color:${rarityInfo(item).color}">[${rarityInfo(item).label}]</span></strong>
            <span>${escapeHtml(item.desc || "")}</span>
            <span class="rpg-muted">${itemStatsText(item, id)}</span>
            <button type="button" data-buy="${id}">${price}G 구매${originalPrice}</button>
          </div>`;
        })
        .join("")}
    </div>
    <div class="choice-grid">
      <button type="button" data-close>닫기</button>
    </div>`;
  ui.modalWrap.classList.add("show");
}

function openTravel(defaultZone = "") {
  modalMode = "travel";
  const options = state.unlockedZones.filter((id) => zoneMap[id]);
  ui.modal.innerHTML = `
    <h2>이동</h2>
    <p class="rpg-muted">해금된 지역으로 즉시 이동합니다. 현재 진행 중인 퀘스트 지역은 강조됩니다.</p>
    <div class="choice-grid">
      ${options
        .map(
          (id) =>
            `<button type="button" class="${id === defaultZone ? "primary" : ""}" data-travel="${id}">${zoneMap[id].name}</button>`,
        )
        .join("")}
      <button type="button" data-close>닫기</button>
    </div>`;
  ui.modalWrap.classList.add("show");
}

function openInventory() {
  modalMode = "inventory";
  const inv = Object.entries(state.player.inventory).filter(
    ([, count]) => count > 0,
  );
  const setSummary = setBonusSummaryHtml();
  const loadoutSummary = gearLoadoutSummaryHtml();
  const collectionSummary = gearCollectionSummaryHtml();
  ui.modal.innerHTML = `
    <h2>가방</h2>
    <p class="rpg-muted">소모품은 사용하고, 무기/방어구/부적은 원하는 장비로 바꿔 착용할 수 있습니다. 장비 프리셋은 현재 착용 구성을 저장해 사냥, 보스전, 탐험 상황에 빠르게 전환합니다. 남는 장비는 분해해 강화 재료와 골드로 되돌릴 수 있습니다.</p>
    ${setSummary}
    <h3>장비 프리셋</h3>
    ${loadoutSummary}
    <h3>장비 수집</h3>
    ${collectionSummary}
    <div class="item-grid">
      ${
        inv.length
          ? inv
              .map(([id, count]) => {
                const item = ITEMS[id] || { name: id, type: "misc" };
                const level = enhancementLevel(id);
                const suffix = level ? ` +${level}` : "";
                const equipped =
                  state.player.equipment?.[item.type] === id
                    ? " · 착용 중"
                    : "";
                const runeEquipped = equippedRuneIds().includes(id)
                  ? " · 각인 중"
                  : "";
                const comparisonText = isGearItem(item)
                  ? gearComparisonText(id)
                  : "";
                const action = ["weapon", "armor", "charm"].includes(item.type)
                  ? `<button type="button" data-equip="${id}">착용</button><button type="button" data-enhance="${id}">강화</button><button type="button" data-salvage="${id}" ${salvageableGearCount(id) ? "" : "disabled"}>분해</button>`
                  : item.type === "rune"
                    ? `<button type="button" data-rune-equip="${id}">각인</button>`
                    : item.type === "material"
                      ? `<button type="button" disabled>강화 재료</button>`
                      : `<button type="button" data-use="${id}">사용</button>`;
                return `<div class="item-card">
                  <strong>${escapeHtml(item.name)}${suffix} x${count}${equipped}${runeEquipped}</strong>
                  <span>${escapeHtml(item.desc || "")}</span>
                  <span class="rpg-muted">${itemStatsText(item, id)}</span>
                  ${
                    comparisonText
                      ? `<span class="rpg-muted">${escapeHtml(comparisonText)}</span>`
                      : ""
                  }
                  ${
                    isGearItem(item)
                      ? `<span class="rpg-muted">분해 보상: ${escapeHtml(salvageRewardText(id))}</span>`
                      : ""
                  }
                  ${action}
                </div>`;
              })
              .join("")
          : "<p>가방이 비어 있습니다.</p>"
      }
    </div>
    <div class="choice-grid">
      <button type="button" data-close>닫기</button>
    </div>`;
  ui.modalWrap.classList.add("show");
}

function openArmory() {
  modalMode = "armory";
  const claimed = new Set(armoryClaimedIds());
  const cards = state.unlockedZones
    .filter((zoneId) => zoneMap[zoneId])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const pool = regionMonsterGearIds(zoneId);
      const owned = ownedRegionGearIds(zoneId);
      const missing = pool.filter((id) => !owned.includes(id));
      const records = REGIONAL_ARMORY_RECORDS.filter(
        (record) => record.zone === zoneId,
      );
      const recordHtml = records
        .map((record) => {
          const progress = armoryRecordProgress(record);
          const done = claimed.has(record.id);
          const reward = armoryRecordReward(record);
          return `<div class="lines" style="margin-top:8px">
            <p><strong style="color:${record.color}">${escapeHtml(record.label)}</strong><br>${escapeHtml(record.text)}<br><span class="rpg-muted">${escapeHtml(progress.primaryLabel)} ${progress.primary}/${progress.primaryRequired} · ${escapeHtml(progress.secondaryLabel)} ${progress.secondary}/${progress.secondaryRequired}</span><br><span class="rpg-muted">보상 ${escapeHtml(rewardText(reward))} · 보정 ${escapeHtml(buffStatsText(record.stats))}</span></p>
            <button type="button" data-armory="${record.id}" ${progress.ready && !done ? "" : "disabled"}>${done ? "등록 완료" : progress.ready ? "장비록 등록" : "조건 필요"}</button>
          </div>`;
        })
        .join("");
      const ownedText = owned.map((id) => ITEMS[id]?.name || id).join(", ");
      const missingText = missing.map((id) => ITEMS[id]?.name || id).join(", ");
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 장비록 ${claimedArmoryRecordCount(zoneId)}/${records.length}</strong>
        <span>${escapeHtml(zone.subtitle)}</span>
        <span class="rpg-muted">보유: ${escapeHtml(ownedText || "아직 지역 고유 장비가 없습니다.")}</span>
        <span class="rpg-muted">미등록 후보: ${escapeHtml(missingText || "지역 고유 장비 표본을 모두 보유했습니다.")}</span>
        <span class="rpg-muted">숙련/강화 점수: ${regionGearMasteryScore(zoneId)}</span>
        ${recordHtml}
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>지역 장비록 <button type="button" data-armory-help title="지역 장비록 사용법">?</button></h2>
    <p class="rpg-muted">몬스터별 낮은 확률 고유 장비를 지역 단위로 수집하고, 직접 착용해 숙련 또는 강화를 쌓으면 장비록 보상을 받을 수 있습니다. 장비 드롭이 단순 보관이 아니라 지역별 장기 파밍 목표와 전투 보정으로 이어집니다.</p>
    <p class="rpg-muted">등록 ${claimedArmoryRecordCount()}/${REGIONAL_ARMORY_RECORDS.length} · 보유 장비 ${ownedGearCount()}종 · 숙련 총합 ${totalGearMasteryLevel()}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openArmoryHelp() {
  showDialogue("지역 장비록 사용법", [
    "각 지역에는 해당 지역 몬스터가 떨어뜨리는 고유 장비 후보가 있습니다. 전리품 표본은 지역 고유 장비를 하나 이상 보유하고 지역 도감 처치를 충분히 쌓으면 등록할 수 있습니다.",
    "전장 운용은 지역 고유 장비를 더 모은 뒤 직접 착용해 숙련을 올리거나 강화를 진행해 숙련/강화 점수를 채우면 등록할 수 있습니다.",
    "등록 보상은 경험치, 골드, 재료, 명성, 지역 안정도, 서고 기록으로 남고, 등록한 장비록 보정은 경험치, 드롭률, 공격, 방어, 피해 감소에 조금씩 누적됩니다.",
  ]);
}

function openCampaigns() {
  modalMode = "campaigns";
  const claimed = new Set(campaignClaimedIds());
  const visibleActs = ACTS.slice(0, Math.max(1, completedActCount()));
  const cards = visibleActs
    .map((act, index) => {
      const actNo = index + 1;
      const campaigns = OATH_CAMPAIGNS.filter(
        (campaign) => campaign.act === actNo,
      );
      const buttons = campaigns
        .map((campaign) => {
          const progress = campaignProgress(campaign);
          const done = claimed.has(campaign.id);
          const reward = campaignReward(campaign);
          const missing = progress.tasks
            .filter((task) => !task.done)
            .slice(0, 3)
            .map((task) => task.label)
            .join(", ");
          return `<div class="lines" style="margin-top:8px">
            <p><strong style="color:${campaign.color}">${escapeHtml(campaign.name)}</strong><br>${escapeHtml(campaign.desc)}<br><span class="rpg-muted">진행 ${progress.current}/${progress.required}${missing ? ` · 남은 조건 ${escapeHtml(missing)}` : ""}</span><br><span class="rpg-muted">보상 ${escapeHtml(rewardText(reward))} · 보정 ${escapeHtml(buffStatsText(campaign.stats))}</span></p>
            <button type="button" data-campaign="${campaign.id}" ${progress.ready && !done ? "" : "disabled"}>${done ? "원정 완료" : progress.ready ? "원정 완료 처리" : "조건 필요"}</button>
          </div>`;
        })
        .join("");
      return `<div class="item-card">
        <strong>${actNo}장 ${escapeHtml(act.title)} 원정 ${claimedCampaignCount(actNo)}/${campaigns.length}</strong>
        <span>${escapeHtml(zoneMap[act.zone]?.name || act.zone)} · ${escapeHtml(act.collect)}</span>
        <span class="rpg-muted">완료한 장의 야영, 순찰, 장비록, 강적, 회상전, 유물, 감사장, 균열 기록을 후반 원정 목표로 다시 묶습니다.</span>
        ${buttons}
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>서약 원정 <button type="button" data-campaign-help title="서약 원정 사용법">?</button></h2>
    <p class="rpg-muted">완료한 장을 보급 원정, 강습 원정, 서사 원정으로 다시 정리합니다. 이전 지역 콘텐츠를 서로 연결해 후반부에도 직접 목표를 고르고 보상을 회수할 수 있습니다.</p>
    <p class="rpg-muted">완료 ${claimedCampaignCount()}/${OATH_CAMPAIGNS.length} · 누적 보정 ${escapeHtml(
      buffStatsText(
        [
          "atk",
          "def",
          "xpGain",
          "goldGain",
          "dropChance",
          "damageReduce",
          "healingPower",
          "skillDamage",
          "mpRegen",
        ].reduce((stats, field) => {
          const value = campaignBonus(field);
          if (value) stats[field] = value;
          return stats;
        }, {}),
      ),
    )}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openCampaignHelp() {
  showDialogue("서약 원정 사용법", [
    "보급 원정은 완료한 장의 첫 장 완성도, 야영 기록, 순찰 작전을 묶어 지역 보급선을 다시 정리하는 목표입니다.",
    "강습 원정은 네임드 강적, 회상전, 장비록을 요구해 보스 준비와 고유 장비 파밍이 실제 후반 전투 목표로 이어지게 합니다.",
    "서사 원정은 유물, 주민 감사장, 외전, 균열 기록을 요구해 지역 후일담과 최종 장 이후의 긴 플레이 목적을 서고에 남깁니다.",
  ]);
}

function openTactics() {
  modalMode = "tactics";
  const claimed = new Set(tacticManualClaimedIds());
  const cards = state.unlockedZones
    .filter((zoneId) => zoneMap[zoneId])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const manuals = TACTIC_MANUALS.filter((manual) => manual.zone === zoneId);
      const manualHtml = manuals
        .map((manual) => {
          const progress = tacticManualProgress(manual);
          const done = claimed.has(manual.id);
          const reward = tacticManualReward(manual);
          const rows = progress.rows
            .map(
              (row) =>
                `${row.label} ${row.current}/${row.required}${row.ready ? "" : ""}`,
            )
            .join(" · ");
          return `<div class="lines" style="margin-top:8px">
            <p><strong style="color:${manual.color}">${escapeHtml(manual.name)}</strong><br>${escapeHtml(manual.desc)}<br><span class="rpg-muted">${escapeHtml(rows)}</span><br><span class="rpg-muted">보상 ${escapeHtml(rewardText(reward))} · 교범 보정 ${escapeHtml(tacticManualStatsText(manual))}</span></p>
            <button type="button" data-tactic="${manual.id}" ${progress.ready && !done ? "" : "disabled"}>${done ? "교범 정리 완료" : progress.ready ? "교범 정리" : "훈련 중"}</button>
          </div>`;
        })
        .join("");
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 전술 교범 ${claimedTacticManualCount(zoneId)}/${manuals.length}</strong>
        <span>${escapeHtml(zone.subtitle)}</span>
        <span class="rpg-muted">도감, 장비록, 안정도, 순찰, 시험, 연대기, 유물, 회상전, 원정 기록을 검격/수호/서약 운용 보정으로 정리합니다.</span>
        ${manualHtml}
      </div>`;
    })
    .join("");
  const summaryStats = [
    "atk",
    "def",
    "wis",
    "agi",
    "basicDamage",
    "skillDamage",
    "damageReduce",
    "healingPower",
    "mpRegen",
  ].reduce((stats, field) => {
    const value = tacticManualBonus(field);
    if (value) stats[field] = value;
    return stats;
  }, {});
  ui.modal.innerHTML = `
    <h2>전술 교범 <button type="button" data-tactic-help title="전술 교범 사용법">?</button></h2>
    <p class="rpg-muted">지역별 전투 기록을 검격, 수호, 서약 3종 교범으로 정리합니다. 단순 처치 수만 요구하지 않고 장비 운용, 지역 방어, 서고 기록, 회상전과 원정을 함께 묶어 장기 플레이 보정을 제공합니다.</p>
    <p class="rpg-muted">정리 ${claimedTacticManualCount()}/${TACTIC_MANUALS.length} · 누적 교범 보정 ${escapeHtml(buffStatsText(summaryStats))}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openTacticHelp() {
  showDialogue("전술 교범 사용법", [
    "전술 교범은 지역별 검격, 수호, 서약 훈련 목표입니다. 도감 처치, 장비록, 지역 안정도, 순찰/야영, 수호 시험, 연대기, 유물, 외전, 회상전, 원정 기록을 조합해 완료합니다.",
    "검격 교범은 몬스터 처치와 고유 장비 운용 기록을 요구하며 기본 공격과 민첩 보정으로 이어집니다.",
    "수호 교범은 안정도, 순찰/야영, 지역 수호 시험을 요구하며 방어, 피해 감소, 회복 보정을 제공합니다.",
    "서약 교범은 지역 기록, 유물/외전, 회상전 또는 원정을 요구하며 서약 전술 피해와 MP 회복 보정을 제공합니다.",
    "교범 보정은 한 번 정리하면 전역에 누적되므로, 이전 지역의 남은 기록을 다시 챙길 이유가 생깁니다.",
  ]);
}

function openCrafting() {
  modalMode = "crafting";
  const crafted = craftedRecipeIds();
  const cards = CRAFTING_RECIPES.map((recipe) => {
    const item = ITEMS[recipe.output];
    const status = recipeStatusText(recipe);
    const locked = !recipeUnlocked(recipe);
    const uniqueDone = recipeAlreadyCrafted(recipe);
    const affordable = recipeAffordable(recipe);
    const countText =
      recipe.outputCount && recipe.outputCount > 1
        ? ` x${recipe.outputCount}`
        : "";
    return `<div class="item-card">
      <strong>${escapeHtml(recipe.name)} <span style="color:${rarityInfo(item).color}">[${rarityInfo(item).label}]</span></strong>
      <span>${escapeHtml(recipe.desc)}</span>
      <span class="rpg-muted">완성품: ${escapeHtml(item.name)}${countText}</span>
      <span class="rpg-muted">${itemStatsText(item, recipe.output)}</span>
      <span class="rpg-muted">해금: ${escapeHtml(status.unlockText)}</span>
      <span class="rpg-muted">비용: ${escapeHtml(status.costText)}</span>
      <button type="button" data-craft="${recipe.id}" ${
        locked || uniqueDone || !affordable ? "disabled" : ""
      }>${uniqueDone ? "제작 완료" : locked ? "조건 필요" : affordable ? "제작" : "재료 부족"}</button>
    </div>`;
  }).join("");
  ui.modal.innerHTML = `
    <h2>서약 공방</h2>
    <p class="rpg-muted">공방은 몬스터 재료, 기억 조각, 지역 연대기, 성소 재건, 균열 기록을 장비 제작으로 묶는 장기 성장 메뉴입니다. 드롭 장비가 아니어도 직접 목표를 정해 전용 장비와 보급품을 만들 수 있습니다.</p>
    <p class="rpg-muted">완성한 고유 제작식 ${crafted.length}/${CRAFTING_RECIPES.filter((recipe) => recipe.unique).length} · 전설 제작 ${craftedLegendaryRecipeCount()}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openAlchemy() {
  modalMode = "alchemy";
  if (!state.alchemy) state.alchemy = initialAlchemy();
  const active = activeBuffs();
  const activeText = active.length
    ? active
        .map(
          (buff) =>
            `${buff.name} ${formatTime(buff.ttl)} · ${buffStatsText(buff.stats)}`,
        )
        .join("<br>")
    : "현재 적용 중인 연금/요리 효과가 없습니다.";
  const cards = ALCHEMY_RECIPES.map((recipe) => {
    const item = ITEMS[recipe.output];
    const status = recipeStatusText(recipe);
    const locked = !recipeUnlocked(recipe);
    const affordable = recipeAffordable(recipe);
    const brewed = state.alchemy.recipes?.[recipe.id] || 0;
    const countText =
      recipe.outputCount && recipe.outputCount > 1
        ? ` x${recipe.outputCount}`
        : "";
    return `<div class="item-card">
      <strong>${escapeHtml(recipe.name)} <span style="color:${rarityInfo(item).color}">[${rarityInfo(item).label}]</span></strong>
      <span>${escapeHtml(recipe.desc)}</span>
      <span class="rpg-muted">완성품: ${escapeHtml(item.name)}${countText}</span>
      <span class="rpg-muted">${itemStatsText(item, recipe.output)}</span>
      <span class="rpg-muted">해금: ${escapeHtml(status.unlockText)}</span>
      <span class="rpg-muted">비용: ${escapeHtml(status.costText)}</span>
      <span class="rpg-muted">제작 횟수: ${brewed}</span>
      <button type="button" data-alchemy="${recipe.id}" ${
        locked || !affordable ? "disabled" : ""
      }>${locked ? "조건 필요" : affordable ? "제작" : "재료 부족"}</button>
    </div>`;
  }).join("");
  ui.modal.innerHTML = `
    <h2>연금과 야영식</h2>
    <p class="rpg-muted">필드 채집 재료를 전투 준비용 음식과 영약으로 바꿉니다. 같은 계열 효과는 새로 사용한 음식으로 갱신됩니다.</p>
    <div class="lines"><p><strong>적용 중</strong><br>${activeText}</p></div>
    <p class="rpg-muted">채집 ${totalForageHarvests()}회 · 연금/요리 ${totalAlchemyBrews()}회</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openEnhance() {
  modalMode = "enhance";
  const gear = Object.entries(state.player.inventory)
    .filter(([id, count]) => count > 0 && isGearItem(ITEMS[id]))
    .map(([id]) => id);
  const equipped = Object.values(state.player.equipment || {}).filter(Boolean);
  const list = [...new Set([...equipped, ...gear])].filter((id) => ITEMS[id]);
  const setSummary = setBonusSummaryHtml();
  ui.modal.innerHTML = `
    <h2>장비 강화</h2>
    <p class="rpg-muted">몬스터가 떨어뜨리는 강화 재료와 골드로 장비를 +10까지 성장시킵니다. 강화 수치는 저장되며 장착한 장비 능력치에 바로 반영됩니다.</p>
    ${setSummary}
    <div class="item-grid">
      ${
        list.length
          ? list
              .map((id) => {
                const item = ITEMS[id];
                const level = enhancementLevel(id);
                const cost = enhancementCost(id);
                const maxed = level >= 10;
                const hasGold = state.player.gold >= cost.gold;
                const hasMaterial =
                  (state.player.inventory[cost.material] || 0) >= cost.count;
                return `<div class="item-card">
                  <strong>${escapeHtml(item.name)} +${level} <span style="color:${rarityInfo(item).color}">[${rarityInfo(item).label}]</span></strong>
                  <span>${escapeHtml(item.desc || "")}</span>
                  <span class="rpg-muted">${itemStatsText(item, id)}</span>
                  <span class="rpg-muted">다음 비용: ${maxed ? "최대 강화" : `${cost.gold}G · ${ITEMS[cost.material].name} x${cost.count}`}</span>
                  <button type="button" data-enhance="${id}" ${maxed || !hasGold || !hasMaterial ? "disabled" : ""}>강화</button>
                </div>`;
              })
              .join("")
          : "<p>강화할 장비가 없습니다. 몬스터 드롭이나 상점 구매로 장비를 얻으세요.</p>"
      }
    </div>
    <div class="choice-grid">
      <button type="button" data-close>닫기</button>
    </div>`;
  ui.modalWrap.classList.add("show");
}

function isGearItem(item) {
  return ["weapon", "armor", "charm"].includes(item?.type);
}

function salvageableGearCount(id) {
  const item = ITEMS[id];
  if (!isGearItem(item)) return 0;
  const count = Math.max(0, Math.floor(state.player.inventory?.[id] || 0));
  const equipped = state.player.equipment?.[item.type] === id ? 1 : 0;
  return Math.max(0, count - equipped);
}

function gearSalvageReward(id) {
  const item = ITEMS[id] || {};
  const rarity = item.rarity || "common";
  const rarityBonus = { common: 0, rare: 1, epic: 2, legend: 3 }[rarity] || 0;
  const typeMaterial =
    item.type === "weapon"
      ? "oathSteel"
      : item.type === "armor"
        ? "guardianThread"
        : "starDust";
  const material =
    rarity === "legend"
      ? "dawnPrism"
      : rarity === "epic"
        ? "abyssCore"
        : rarity === "rare"
          ? "starDust"
          : typeMaterial;
  return {
    material,
    count: 1 + rarityBonus + Math.floor(enhancementLevel(id) / 4),
    gold: Math.round((item.price || 120) * (0.22 + rarityBonus * 0.08)),
  };
}

function salvageRewardText(id) {
  const reward = gearSalvageReward(id);
  return `${ITEMS[reward.material]?.name || reward.material} x${reward.count}, ${reward.gold}G`;
}

function enhancementLevel(id) {
  return clamp(Math.floor(state.player.enhancements?.[id] || 0), 0, 10);
}

function enhancementCost(id) {
  const item = ITEMS[id] || {};
  const next = enhancementLevel(id) + 1;
  const rarityMult = { common: 1, rare: 1.45, epic: 2.1, legend: 3.2 }[
    item.rarity || "common"
  ];
  const material =
    next >= 9
      ? "dawnPrism"
      : next >= 6 || item.rarity === "epic" || item.rarity === "legend"
        ? "abyssCore"
        : item.type === "weapon"
          ? "oathSteel"
          : item.type === "armor"
            ? "guardianThread"
            : "starDust";
  return {
    gold: Math.round((95 + next * 62) * next * rarityMult),
    material,
    count: Math.max(1, Math.ceil(next / 2)),
  };
}

function enhanceItem(id) {
  const item = ITEMS[id];
  if (!isGearItem(item)) return;
  const level = enhancementLevel(id);
  if (level >= 10) return toast("이미 최대 강화입니다.");
  const cost = enhancementCost(id);
  if (state.player.gold < cost.gold) return toast("강화 골드가 부족합니다.");
  if ((state.player.inventory[cost.material] || 0) < cost.count)
    return toast(`${ITEMS[cost.material].name} 재료가 부족합니다.`);
  state.player.gold -= cost.gold;
  state.player.inventory[cost.material] -= cost.count;
  state.player.enhancements[id] = level + 1;
  showEffect(
    state.player.x,
    state.player.y - 72,
    `${item.name} +${level + 1}`,
    rarityInfo(item).color,
  );
  toast(`${item.name}이 +${level + 1}로 강화되었습니다.`);
  if (modalMode === "enhance") openEnhance();
  if (modalMode === "inventory") openInventory();
}

function openRunes() {
  modalMode = "runes";
  const equipped = equippedRuneIds();
  const slots = runeSlotCount();
  const runes = Object.entries(state.player.inventory || {})
    .filter(([id, count]) => count > 0 && ITEMS[id]?.type === "rune")
    .map(([id]) => id);
  const slotCards = Array.from({ length: slots }, (_, index) => {
    const id = equipped[index];
    const item = ITEMS[id];
    return `<div class="item-card">
      <strong>${index + 1}번 각인 슬롯</strong>
      ${
        item
          ? `<span style="color:${rarityInfo(item).color}">${escapeHtml(item.name)}</span>
            <span class="rpg-muted">${escapeHtml(runeEffectText(id))}</span>
            <button type="button" data-rune-remove="${index}">해제</button>`
          : '<span class="rpg-muted">비어 있음</span>'
      }
    </div>`;
  }).join("");
  const lockedText =
    slots >= 3
      ? "모든 각인 슬롯이 열렸습니다."
      : slots === 2
        ? "메인 퀘스트 56단계 이후 마지막 슬롯이 열립니다."
        : "메인 퀘스트 28단계와 56단계에서 슬롯이 하나씩 추가됩니다.";
  const runeCards = runes.length
    ? runes
        .map((id) => {
          const item = ITEMS[id];
          const active = equipped.includes(id);
          return `<div class="item-card">
            <strong style="color:${rarityInfo(item).color}">${escapeHtml(item.name)}</strong>
            <span>${escapeHtml(item.desc || "")}</span>
            <span class="rpg-muted">${escapeHtml(runeEffectText(id))}</span>
            <button type="button" data-rune-equip="${id}" ${active || equipped.length >= slots ? "disabled" : ""}>${active ? "각인 중" : "장착"}</button>
          </div>`;
        })
        .join("")
    : "<p>보유한 각인이 없습니다. 몬스터가 낮은 확률로 떨어뜨리거나 일부 상점에서 구매할 수 있습니다.</p>";
  ui.modal.innerHTML = `
    <h2>서약 각인</h2>
    <p class="rpg-muted">각인은 장비와 별개로 최대 3개까지 장착하는 장기 성장 보정입니다. 몬스터별 고유 각인 드롭과 지역 상점을 통해 빌드를 보완하세요. ${lockedText}</p>
    <div class="item-grid">${slotCards}</div>
    <h2>보유 각인</h2>
    <div class="item-grid">${runeCards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function equipRune(id) {
  const item = ITEMS[id];
  if (item?.type !== "rune" || (state.player.inventory[id] || 0) <= 0)
    return toast("보유하지 않은 각인입니다.");
  const equipped = equippedRuneIds();
  if (equipped.includes(id)) return toast("이미 장착 중인 각인입니다.");
  if (equipped.length >= runeSlotCount())
    return toast("비어 있는 각인 슬롯이 없습니다.");
  state.player.runes = [...equipped, id];
  syncTitleUnlocks(true);
  toast(`${item.name} 장착`);
  if (modalMode === "runes") openRunes();
  if (modalMode === "inventory") openInventory();
}

function removeRune(index) {
  const equipped = equippedRuneIds();
  const removed = equipped[Number(index)];
  if (!removed) return;
  state.player.runes = equipped.filter((_, i) => i !== Number(index));
  toast(`${ITEMS[removed]?.name || "각인"} 해제`);
  if (modalMode === "runes") openRunes();
}

function openQuestLog() {
  modalMode = "quest";
  const quest = currentQuest();
  const finished = QUESTS.slice(0, state.questIndex).slice(-8);
  ui.modal.innerHTML = `
    <h2>퀘스트 기록</h2>
    <div class="lines">
      <p><strong>현재:</strong> ${quest ? quest.title : "완료"}</p>
      <p>${questObjectiveText(quest)}</p>
      ${quest ? `<p><strong>왜 해야 하나:</strong> ${escapeHtml(quest.reason || "다음 장을 열기 위한 핵심 단계입니다.")}</p>` : ""}
      ${quest ? `<p><strong>예상 보상:</strong> ${rewardText(quest.reward)}</p>` : ""}
      <p>전체 진행: ${Math.min(state.questIndex + 1, QUESTS.length)} / ${QUESTS.length} · 플레이 기록 ${formatTime(state.playSeconds)}</p>
      <p>목표 분량: 최종 장은 ${formatTime(MIN_FINAL_PLAY_SECONDS)} 이상의 플레이 기록과 모든 주요 장 완료를 요구합니다.</p>
      ${finished.length ? `<p><strong>최근 완료</strong><br>${finished.map((item) => item.title).join("<br>")}</p>` : ""}
    </div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openOathDecisions() {
  modalMode = "decisions";
  const entry = oathDecisionEntry();
  const completed = completedActCount();
  const visible = OATH_DECISIONS.filter(
    (decision) => decision.act <= Math.min(ACTS.length, completed + 1),
  );
  const pathSummary = OATH_DECISION_PATHS.map(
    (path) =>
      `<span style="color:${path.color}">${escapeHtml(path.name)} ${oathDecisionPathCount(path.key)}</span>`,
  ).join(" · ");
  const cards = visible
    .map((decision) => {
      const chosen = oathDecisionPath(entry.choices[decision.id]);
      const unlocked = decision.act <= completed;
      const zone = zoneMap[decision.zone];
      const rewardPreview = OATH_DECISION_PATHS.map((path) => {
        const reward = oathDecisionReward(decision, path);
        return `<button type="button" data-decision="${decision.id}" data-decision-path="${path.key}">
          ${escapeHtml(path.name)}
          <span class="rpg-muted">${escapeHtml(path.motive)} · ${rewardText(reward)} · ${buffStatsText(path.stats)}</span>
        </button>`;
      }).join("");
      return `<div class="item-card">
        <strong>${decision.act}장. ${escapeHtml(decision.title)}</strong>
        <span>${escapeHtml(zone?.name || decision.zone)} · ${escapeHtml(decision.desc)}</span>
        <span class="rpg-muted">${escapeHtml(decision.line)}</span>
        ${
          chosen
            ? `<span style="color:${chosen.color}">${escapeHtml(chosen.name)} 선택 완료</span>
              <span class="rpg-muted">${escapeHtml(chosen.result)} · ${buffStatsText(chosen.stats)}</span>`
            : unlocked
              ? `<div class="choice-grid">${rewardPreview}</div>`
              : `<span class="rpg-muted">${decision.act}장 보스 퀘스트 완료 후 선택할 수 있습니다.</span>`
        }
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>서약 결의</h2>
    <p class="rpg-muted">각 장의 보스 결계를 깨고 나면 수호, 진실, 개척 중 하나를 선택해 후속 이야기를 남깁니다. 선택은 저장 데이터에 남고 전투/성장/보상 보정으로 누적되므로 같은 메인 장도 어떤 방향으로 마무리했는지 의미가 달라집니다.</p>
    <p class="rpg-muted">완료 ${totalOathDecisionCount()}/${OATH_DECISIONS.length} · ${pathSummary}<br>누적 보정: ${decisionBonusText()}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function chooseOathDecision(decisionId, pathKey) {
  const decision = OATH_DECISIONS.find((item) => item.id === decisionId);
  const path = oathDecisionPath(pathKey);
  if (!decision || !path) return;
  if (decision.act > completedActCount())
    return toast("해당 장을 완료한 뒤 결의를 남길 수 있습니다.");
  const entry = oathDecisionEntry();
  if (entry.choices[decision.id]) return toast("이미 남긴 결의입니다.");
  entry.choices[decision.id] = path.key;
  const reward = oathDecisionReward(decision, path);
  giveReward(reward);
  addRegionStability(decision.zone, 4, "decision");
  state.journal = [
    {
      title: `${decision.title} · ${path.name}`,
      text: `${path.motive} ${path.result}`,
      time: formatTime(state.playSeconds),
    },
    ...(state.journal || []),
  ].slice(0, 140);
  syncTitleUnlocks(true);
  toast(`${decision.title}: ${path.name}을 기록했습니다.`);
  openOathDecisions();
  saveGame(false);
}

function openSideStories() {
  modalMode = "sideStories";
  const claimed = new Set(sideStoryClaimedIds());
  const visible = SIDE_STORIES.filter((story) =>
    state.unlockedZones.includes(story.zone),
  );
  const zoneGroups = state.unlockedZones
    .filter((zoneId) => zoneMap[zoneId])
    .map((zoneId) => {
      const stories = visible.filter((story) => story.zone === zoneId);
      if (!stories.length) return "";
      return `<div class="item-card">
        <strong>${escapeHtml(zoneMap[zoneId].name)} 외전 ${zoneSideStoryClaimedCount(zoneId)}/${stories.length}</strong>
        <span>${escapeHtml(zoneMap[zoneId].subtitle)}</span>
        ${stories
          .map((story) => {
            const progress = sideStoryProgress(story);
            const done = claimed.has(story.id);
            const reward = sideStoryReward(story);
            return `<div class="lines" style="margin-top:8px">
              <p><strong style="color:${story.color}">${escapeHtml(story.title)}</strong><br>${escapeHtml(story.desc)}<br><span class="rpg-muted">${escapeHtml(story.goal)} ${progress.current}/${progress.required} · 보상 ${rewardText(reward)}</span></p>
              <button type="button" data-side-story="${story.id}" ${progress.ready && !done ? "" : "disabled"}>${done ? "기록 완료" : progress.ready ? "후일담 기록" : "진행 중"}</button>
            </div>`;
          })
          .join("")}
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>지역 외전 기록</h2>
    <p class="rpg-muted">메인 퀘스트가 지나간 지역에도 주민 인연, 보급 준비, 도감 전투, 기억/연대기/균열 후일담을 남깁니다. 외전은 단순 반복 사냥 대신 여러 성장 시스템을 엮는 장기 목표입니다.</p>
    <p class="rpg-muted">완료 ${claimedSideStoryCount()}/${SIDE_STORIES.length}</p>
    <div class="item-grid">${zoneGroups}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function claimSideStory(id) {
  const story = SIDE_STORIES.find((item) => item.id === id);
  if (!story) return;
  if (sideStoryClaimedIds().includes(id))
    return toast("이미 기록한 외전입니다.");
  const progress = sideStoryProgress(story);
  if (!progress.ready) return toast("아직 외전 조건이 충족되지 않았습니다.");
  state.sideStories.claimed.push(id);
  const reward = sideStoryReward(story);
  giveReward(reward);
  addRegionStability(story.zone, 3 + story.stageIndex, "side-story");
  addJournalEntry({
    title: `외전 기록: ${story.title}`,
    done: sideStoryEpilogue(story),
  });
  syncTitleUnlocks(true);
  toast(`${story.title} 외전을 서고에 기록했습니다.`);
  openSideStories();
}

function openRegionTrials() {
  modalMode = "regionTrials";
  const claimed = new Set(regionTrialClaimedIds());
  const zoneGroups = state.unlockedZones
    .filter((zoneId) => zoneMap[zoneId])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const trials = REGION_TRIALS.filter((trial) => trial.zone === zoneId);
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 시험 ${claimedRegionTrialCount(zoneId)}/${trials.length}</strong>
        <span>${escapeHtml(zone.subtitle)}</span>
        ${trials
          .map((trial) => {
            const progress = regionTrialProgress(trial);
            const done = claimed.has(trial.id);
            const reward = regionTrialReward(trial);
            return `<div class="lines" style="margin-top:8px">
              <p><strong style="color:${trial.color}">${escapeHtml(trial.name)}</strong><br>${escapeHtml(trial.desc)}<br><span class="rpg-muted">진행 ${progress.current}/${progress.required} · 효과 ${escapeHtml(buffStatsText(trial.stats))} · 보상 ${rewardText(reward)}</span></p>
              <button type="button" data-region-trial="${trial.id}" ${progress.ready && !done ? "" : "disabled"}>${done ? "시험 완료" : progress.ready ? "시험 보고" : "진행 중"}</button>
            </div>`;
          })
          .join("")}
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>지역 수호 시험</h2>
    <p class="rpg-muted">메인 장이 지나간 지역도 수호, 보급, 기록 시험을 통해 다시 정리합니다. 안정도와 토벌, 채집, 기억, 연대기, 외전, 균열 기록이 시험 조건으로 이어지고 완료 보정은 전역 장기 성장에 누적됩니다.</p>
    <p class="rpg-muted">완료 ${claimedRegionTrialCount()}/${REGION_TRIALS.length}</p>
    <div class="item-grid">${zoneGroups}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function claimRegionTrial(id) {
  const trial = REGION_TRIALS.find((item) => item.id === id);
  if (!trial) return;
  if (regionTrialClaimedIds().includes(id))
    return toast("이미 완료한 지역 시험입니다.");
  const progress = regionTrialProgress(trial);
  if (!progress.ready) return toast("지역 시험 조건이 아직 부족합니다.");
  regionTrialClaimedIds().push(id);
  const reward = regionTrialReward(trial);
  giveReward(reward);
  addRegionStability(trial.zone, 3 + trial.stageIndex, "trial");
  state.journal = [
    {
      title: `지역 시험: ${trial.title}`,
      text: `${trial.desc} ${trial.name} 보정이 서약의 연대기에 누적되었습니다.`,
      time: formatTime(state.playSeconds),
    },
    ...(state.journal || []),
  ].slice(0, 140);
  syncTitleUnlocks(true);
  toast(`${trial.title} 완료`);
  openRegionTrials();
  saveGame(false);
}

function openContracts() {
  modalMode = "contracts";
  const zoneIds = state.unlockedZones.filter((id) => REGIONAL_CONTRACTS[id]);
  ui.modal.innerHTML = `
    <h2>지역 의뢰</h2>
    <p class="rpg-muted">각 지역 주민 의뢰를 반복 완료하면 골드, 명성, 강화 재료를 얻습니다. 메인 퀘스트 외 장비 성장 루프입니다.</p>
    <div class="item-grid">
      ${zoneIds
        .map((zoneId) => {
          const contract = REGIONAL_CONTRACTS[zoneId];
          const progress = state.contracts[zoneId] || {};
          const required = contractRequirement(zoneId);
          const reward = contractReward(zoneId);
          const current = Math.min(required, progress.progress || 0);
          const ready = current >= required;
          return `<div class="item-card">
            <strong>${escapeHtml(contract.title)} ${progress.tier || 1}단계</strong>
            <span>${escapeHtml(contract.reason)}</span>
            <span class="rpg-muted">목표: ${ENEMIES[contract.target].name} ${current}/${required}</span>
            <span class="rpg-muted">보상: ${rewardText(reward)}</span>
            <button type="button" data-contract="${zoneId}" ${ready ? "" : "disabled"}>보상 받기</button>
          </div>`;
        })
        .join("")}
    </div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function claimContract(zoneId) {
  const contract = REGIONAL_CONTRACTS[zoneId];
  const progress = state.contracts[zoneId];
  if (!contract || !progress) return;
  const required = contractRequirement(zoneId);
  if ((progress.progress || 0) < required) return;
  giveReward(contractReward(zoneId));
  addRegionStability(
    zoneId,
    4 + Math.floor((progress.tier || 1) / 2),
    "contract",
  );
  progress.progress = 0;
  progress.tier = Math.max(1, progress.tier || 1) + 1;
  toast(`${contract.title} 보상을 받았습니다. 다음 단계가 열렸습니다.`);
  openContracts();
}

function openBounties() {
  modalMode = "bounties";
  const zoneIds = state.unlockedZones.filter((id) => zoneMap[id]);
  const cards = zoneIds
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const entry = bountyEntry(zoneId);
      const required = bountyRequirement(zoneId);
      const current = Math.min(required, entry.progress || 0);
      const ready = current >= required;
      const reward = bountyReward(zoneId);
      const target = ENEMIES[entry.target];
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 수배 ${entry.tier}단계</strong>
        <span>${escapeHtml(target?.name || entry.target)} 추적 요청</span>
        <span class="rpg-muted">목표: ${current}/${required} · 정예는 2, 보스는 3으로 기록됩니다.</span>
        <span class="rpg-muted">보상: ${rewardText(reward)}</span>
        <button type="button" data-bounty="${zoneId}" ${ready ? "" : "disabled"}>${ready ? "수배 보상 받기" : "추적 중"}</button>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>현상수배</h2>
    <p class="rpg-muted">해금된 지역마다 위험 표적을 추적합니다. 해당 몬스터를 처치하면 진행도가 오르고, 정예나 보스 표적은 더 많이 기록됩니다. 완료 후 다음 단계와 새 표적이 열립니다.</p>
    <p class="rpg-muted">완료 ${totalBountyClaims()}회 · 최고 단계 ${maxBountyTier()}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function claimBounty(zoneId) {
  const entry = bountyEntry(zoneId);
  const required = bountyRequirement(zoneId);
  if ((entry.progress || 0) < required)
    return toast("아직 현상수배 목표가 완료되지 않았습니다.");
  const oldTarget = entry.target;
  const reward = bountyReward(zoneId);
  giveReward(reward);
  entry.claimed = (entry.claimed || 0) + 1;
  entry.tier = Math.max(1, entry.tier || 1) + 1;
  entry.progress = 0;
  entry.target = bountyTarget(zoneId, entry.tier);
  addRegionStability(zoneId, 5 + Math.floor(entry.tier / 2), "bounty");
  addJournalEntry({
    title: `${zoneMap[zoneId].name} 현상수배 ${entry.tier - 1}단계 완료`,
    done: [
      `${ENEMIES[oldTarget]?.name || oldTarget} 표적을 추적해 지역의 위험을 낮췄습니다.`,
      `다음 표적은 ${ENEMIES[entry.target]?.name || entry.target}입니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${zoneMap[zoneId].name} 현상수배 보상을 받았습니다.`);
  openBounties();
}

function openNamedHunts() {
  modalMode = "namedHunts";
  const active = activeNamedHunt();
  const activeHtml = active
    ? `<div class="item-card">
        <strong style="color:${active.color}">진행 중: ${escapeHtml(namedHuntDisplayName(active))}</strong>
        <span>${escapeHtml(zoneMap[active.zone]?.name || active.zone)} · ${escapeHtml(ENEMIES[active.target]?.name || active.target)} 변종</span>
        <span class="rpg-muted">해당 지역에서 보스 슬롯으로 등장합니다. 쓰러지면 토벌 기록과 보상을 얻고, 패배하면 토벌이 취소됩니다.</span>
        <div class="choice-grid">
          <button type="button" class="primary" data-travel="${active.zone}">토벌 지역으로 이동</button>
          <button type="button" data-named-abandon>토벌 포기</button>
        </div>
      </div>`
    : "";
  const cards = state.unlockedZones
    .filter((zoneId) => zoneMap[zoneId])
    .map((zoneId) => {
      const hunt = REGIONAL_NAMED_HUNTS.find((item) => item.zone === zoneId);
      if (!hunt) return "";
      const done = namedHuntClaimedIds().includes(hunt.id);
      const progress = namedHuntProgress(hunt);
      const reward = namedHuntReward(hunt);
      const enemyName = ENEMIES[hunt.target]?.name || hunt.target;
      return `<div class="item-card">
        <strong style="color:${hunt.color}">${escapeHtml(namedHuntDisplayName(hunt))}</strong>
        <span>${escapeHtml(hunt.title)} · 기반 몬스터 ${escapeHtml(enemyName)}</span>
        <span>${escapeHtml(hunt.desc)}</span>
        <span class="rpg-muted">조건: 지역 처치 ${progress.kills}/${progress.requiredKills} · 지도 조각 ${progress.fragments}/${progress.requiredFragments}</span>
        <span class="rpg-muted">보상: ${escapeHtml(rewardText(reward))}</span>
        <button type="button" data-named-start="${hunt.id}" ${progress.ready && !done && !active ? "" : "disabled"}>${done ? "토벌 완료" : progress.ready ? "토벌 시작" : "준비 필요"}</button>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>네임드 강적 <button type="button" data-named-help title="네임드 강적 사용법">?</button></h2>
    <p class="rpg-muted">지역 도감 처치 기록과 보물지도 조각을 충분히 모으면 해당 지역의 네임드 강적을 직접 토벌할 수 있습니다. 강적은 일반 보스보다 체력과 공격이 높고, 완료 시 장비/재료 보상과 서고 기록, 지역 안정도, 장 완성도 조건이 쌓입니다.</p>
    <p class="rpg-muted">토벌 ${claimedNamedHuntCount()}/${REGIONAL_NAMED_HUNTS.length}</p>
    ${activeHtml}
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openNamedHuntHelp() {
  showDialogue("네임드 강적 사용법", [
    "각 지역에는 한 마리씩 네임드 강적이 있습니다. 지역 몬스터 처치 기록과 보물지도 조각 조건을 채우면 토벌 시작 버튼이 열립니다.",
    "토벌을 시작하면 해당 지역에 강적이 보스 슬롯으로 등장합니다. 메인 보스, 균열, 회상전과 동시에 진행하지 않도록 별도 토벌로 처리됩니다.",
    "강적을 쓰러뜨리면 장비 또는 희귀 재료, 서고 기록, 지역 안정도, 주민 감사장 점수, 영웅서기 장 완성도 조건이 쌓입니다. 패배하면 토벌은 취소되며 다시 시작할 수 있습니다.",
  ]);
}

function openHuntPlans() {
  modalMode = "huntPlans";
  const active = activeHuntPlan();
  const activeHtml = active
    ? `<div class="item-card">
        <strong style="color:${active.type.color}">${escapeHtml(active.title)}</strong>
        <span>${escapeHtml(active.enemy.name)} ${active.progress}/${active.required}</span>
        <span class="rpg-muted">${escapeHtml(active.type.desc)}</span>
        <span class="rpg-muted">보상: ${rewardText(huntPlanReward(active))}</span>
        <div class="choice-grid">
          <button type="button" data-hunt-claim="${active.id}" ${active.ready ? "" : "disabled"}>${active.ready ? "계획 보상 받기" : "진행 중"}</button>
          <button type="button" data-hunt-abandon>포기</button>
        </div>
      </div>`
    : `<div class="item-card">
        <strong>활성 계획 없음</strong>
        <span class="rpg-muted">아래 계획 중 하나를 골라 현재 사냥 목표로 지정하세요. 계획은 하나만 진행됩니다.</span>
      </div>`;
  const cards = huntPlanCandidates()
    .map((spec) => {
      const required = huntPlanRequirement(spec);
      const reward = huntPlanReward(spec);
      const trophyNames = (MONSTER_EQUIPMENT_DROPS[spec.target] || [])
        .map((id) => ITEMS[id]?.name || id)
        .join(", ");
      const disabled = active ? "disabled" : "";
      const label = active?.id === spec.id ? "진행 중" : "계획 시작";
      return `<div class="item-card">
        <strong style="color:${spec.type.color}">${escapeHtml(spec.zone.name)} · ${escapeHtml(spec.type.name)}</strong>
        <span>${escapeHtml(spec.enemy.name)} ${required}마리 추적</span>
        <span class="rpg-muted">${escapeHtml(spec.type.desc)}</span>
        <span class="rpg-muted">분류: ${escapeHtml(spec.type.label)} · 보상: ${rewardText(reward)}</span>
        ${
          trophyNames
            ? `<span class="rpg-muted">고유 전리품 후보: ${escapeHtml(trophyNames)}</span>`
            : ""
        }
        <button type="button" data-hunt-select="${escapeHtml(spec.id)}" ${disabled}>${label}</button>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>서약 사냥 계획</h2>
    <p class="rpg-muted">도감 연구, 고유 장비 파밍, 지역 안정화 중 지금 할 목표를 하나 골라 사냥합니다. 수배와 의뢰 사이에 짧게 끝나는 목표를 만들어 장기 성장 루프를 끊기지 않게 합니다.</p>
    <p class="rpg-muted">완료 ${totalHuntPlanClaims()}회 · 활성 계획은 현재 지역에서 지정 표적을 처치해야 진행됩니다.</p>
    <h3>진행 중</h3>
    <div class="item-grid">${activeHtml}</div>
    <h3>선택 가능한 계획</h3>
    <div class="item-grid">${cards || '<p class="rpg-muted">선택 가능한 계획이 없습니다.</p>'}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function selectHuntPlan(id) {
  const plans = ensureHuntPlans();
  if (activeHuntPlan())
    return toast(
      "이미 진행 중인 사냥 계획이 있습니다. 보상을 받거나 포기한 뒤 새 계획을 시작하세요.",
    );
  const spec = huntPlanSpec(id);
  if (!spec) return toast("선택할 수 없는 사냥 계획입니다.");
  plans.active = {
    id: spec.id,
    progress: 0,
    startedAt: Math.max(0, Math.floor(state.playSeconds || 0)),
  };
  toast(`${spec.enemy.name} ${spec.type.name} 계획을 시작했습니다.`);
  openHuntPlans();
  saveGame(false);
}

function abandonHuntPlan() {
  const plans = ensureHuntPlans();
  if (!plans.active) return;
  plans.active = null;
  toast("진행 중인 사냥 계획을 포기했습니다.");
  openHuntPlans();
  saveGame(false);
}

function claimHuntPlan(id) {
  const active = activeHuntPlan();
  if (!active || (id && active.id !== id))
    return toast("완료된 사냥 계획이 없습니다.");
  if (!active.ready) return toast("아직 사냥 계획 목표가 완료되지 않았습니다.");
  const reward = huntPlanReward(active);
  giveReward(reward);
  addRegionStability(
    active.zoneId,
    active.kind === "stability" ? 6 : 3,
    "huntPlan",
  );
  ensureHuntPlans().completed += 1;
  ensureHuntPlans().active = null;
  addJournalEntry({
    title: `${active.title} 완료`,
    done: [
      `${active.enemy.name} 사냥 계획을 끝내고 ${active.zone.name}의 기록을 보강했습니다.`,
      `${active.type.label} 목표가 다음 성장 방향을 정하는 단서가 되었습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${active.title} 보상을 받았습니다.`);
  openHuntPlans();
  saveGame(false);
}

function openChronicles() {
  modalMode = "chronicles";
  const claimed = new Set(chronicleClaimedIds());
  const visible = REGIONAL_CHRONICLES.filter(
    (entry) => state.unlockedZones.includes(entry.zone) && zoneMap[entry.zone],
  );
  const cards = visible
    .map((entry) => {
      const progress = chronicleProgress(entry);
      const done = claimed.has(entry.id);
      const reward = chronicleReward(entry);
      return `<div class="item-card">
        <strong>${escapeHtml(entry.title)}</strong>
        <span>${escapeHtml(entry.desc)}</span>
        <span class="rpg-muted">목표: ${escapeHtml(entry.goal)} · ${progress.current}/${progress.required}</span>
        <span class="rpg-muted">보상: ${rewardText(reward)}</span>
        <button type="button" data-chronicle="${entry.id}" ${progress.ready && !done ? "" : "disabled"}>${done ? "기록 완료" : progress.ready ? "보상 받기" : "진행 중"}</button>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>지역 연대기</h2>
    <p class="rpg-muted">각 지역마다 기억 회수, 주민 의뢰, 균열 기록, 안정화 목표를 따로 엮습니다. 메인 퀘스트와 별개로 지역을 다시 방문할 이유를 만들고, 완료 기록은 서고와 칭호에 반영됩니다.</p>
    <p class="rpg-muted">완료 ${claimed.size}/${REGIONAL_CHRONICLES.length} · 현재 해금 지역 ${state.unlockedZones.length}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function claimChronicle(id) {
  const entry = REGIONAL_CHRONICLES.find((item) => item.id === id);
  if (!entry) return;
  const claimed = chronicleClaimedIds();
  if (claimed.includes(id)) return toast("이미 완료한 지역 연대기입니다.");
  const progress = chronicleProgress(entry);
  if (!progress.ready)
    return toast("아직 지역 연대기 목표가 완료되지 않았습니다.");
  claimed.push(id);
  const reward = chronicleReward(entry);
  giveReward(reward);
  addRegionStability(entry.zone, 3 + entry.stageIndex, "chronicle");
  addJournalEntry({
    title: `지역 연대기: ${entry.title}`,
    done: [
      `${entry.desc} ${entry.goal} 목표를 완료해 ${zoneMap[entry.zone].name}의 기록을 서고에 묶었습니다.`,
      `보상: ${rewardText(reward)}`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${entry.title} 기록 완료`);
  openChronicles();
}

function openRelics() {
  modalMode = "relics";
  const claimed = new Set(relicClaimedIds());
  const zoneGroups = state.unlockedZones
    .filter((zoneId) => zoneMap[zoneId])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const relics = REGION_RELICS.filter((relic) => relic.zone === zoneId);
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 유물 ${zoneRelicRestoredCount(zoneId)}/${relics.length}</strong>
        <span>${escapeHtml(zone.subtitle)}</span>
        ${relics
          .map((relic) => {
            const progress = relicProgress(relic);
            const done = claimed.has(relic.id);
            const cost = relicCost(relic);
            const reward = relicReward(relic);
            const costReady = relicCostReady(cost);
            const costText = `${cost.gold}G · ${ITEMS[cost.material]?.name || cost.material} ${cost.count}`;
            const buttonText = done
              ? "복원 완료"
              : !progress.ready
                ? "기록 부족"
                : !costReady
                  ? "재료 부족"
                  : "유물 복원";
            return `<div class="lines" style="margin-top:8px">
              <p><strong style="color:${relic.color}">${escapeHtml(relic.title)}</strong><br>${escapeHtml(relic.desc)}<br><span class="rpg-muted">목표: ${escapeHtml(relic.goal)} ${progress.current}/${progress.required} · 비용 ${escapeHtml(costText)}</span><br><span class="rpg-muted">복원 보정: ${escapeHtml(buffStatsText(relic.stats))} · 보상 ${rewardText(reward)}</span></p>
              <button type="button" data-relic="${relic.id}" ${progress.ready && costReady && !done ? "" : "disabled"}>${buttonText}</button>
            </div>`;
          })
          .join("")}
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>지역 유물 복원</h2>
    <p class="rpg-muted">기억 조각, 지역 안정도, 외전, 시험, 의뢰, 연대기, 균열, 수배 기록을 지역 유물로 복원합니다. 복원한 유물은 영구 보정과 서고 기록으로 남아 이전 지역을 다시 찾을 이유를 만듭니다.</p>
    <p class="rpg-muted">복원 ${restoredRelicCount()}/${REGION_RELICS.length} · 유물 보정 ${escapeHtml(buffStatsText(relicTotalStats()))}</p>
    <div class="item-grid">${zoneGroups}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function relicTotalStats() {
  const claimed = new Set(relicClaimedIds());
  return REGION_RELICS.filter((relic) => claimed.has(relic.id)).reduce(
    (stats, relic) => {
      Object.entries(relic.stats || {}).forEach(([field, value]) => {
        stats[field] = (stats[field] || 0) + (Number(value) || 0);
      });
      return stats;
    },
    {},
  );
}

function claimRelic(id) {
  const relic = REGION_RELICS.find((item) => item.id === id);
  if (!relic) return;
  const claimed = relicClaimedIds();
  if (claimed.includes(id)) return toast("이미 복원한 지역 유물입니다.");
  const progress = relicProgress(relic);
  if (!progress.ready) return toast("아직 유물 복원 조건이 부족합니다.");
  const cost = relicCost(relic);
  if (!relicCostReady(cost))
    return toast(
      `유물 복원 비용이 부족합니다. ${ITEMS[cost.material]?.name || cost.material} ${cost.count}개와 ${cost.gold}G가 필요합니다.`,
    );
  state.player.gold -= cost.gold;
  state.player.inventory[cost.material] =
    (state.player.inventory[cost.material] || 0) - cost.count;
  claimed.push(id);
  const reward = relicReward(relic);
  giveReward(reward);
  addRegionStability(relic.zone, 4 + relic.stageIndex, "relic");
  addJournalEntry({
    title: `유물 복원: ${relic.title}`,
    done: [
      relicLore(relic),
      `${relic.goal} 기록을 묶어 ${buffStatsText(relic.stats)} 보정을 남겼습니다.`,
    ],
  });
  syncTitleUnlocks(true);
  toast(`${relic.title} 복원 완료`);
  openRelics();
  saveGame(false);
}

function openBestiary() {
  modalMode = "bestiary";
  const visibleEnemies = Object.keys(ENEMIES).filter((type) => {
    const seen = state.bestiary[type]?.kills > 0;
    const inUnlockedZone = ZONES.some(
      (zone) =>
        state.unlockedZones.includes(zone.id) && zone.enemies.includes(type),
    );
    return seen || inUnlockedZone;
  });
  ui.modal.innerHTML = `
    <h2>몬스터 도감</h2>
    <p class="rpg-muted">몬스터별 처치 수, 고유 장비 드롭, 생태 연구 단계, 도감 보상을 확인합니다. 생태 연구는 해당 몬스터에게 주는 피해, 받는 피해, 전리품 기대값을 조금씩 보정합니다.</p>
    <div class="item-grid">
      ${visibleEnemies
        .map((type) => {
          const enemy = ENEMIES[type];
          const entry = state.bestiary[type] || { kills: 0 };
          const kills = entry.kills || 0;
          const gearLoot = monsterGearLootSummary(type);
          const runeNames = (MONSTER_RUNE_DROPS[type] || [])
            .map((id) => ITEMS[id]?.name || id)
            .join(", ");
          const researchStage = bestiaryResearchStage(type);
          const nextResearch = bestiaryNextResearchStage(type);
          const nextMilestone =
            BESTIARY_MILESTONES.find((milestone) => kills < milestone) ||
            BESTIARY_MILESTONES[BESTIARY_MILESTONES.length - 1];
          const claimable = BESTIARY_MILESTONES.filter(
            (milestone) =>
              kills >= milestone &&
              !state.bestiaryRewards.includes(
                bestiaryRewardId(type, milestone),
              ),
          )[0];
          return `<div class="item-card">
            <strong>${escapeHtml(enemy.name)} <span style="color:${enemy.color}">●</span></strong>
            <span class="rpg-muted">처치 ${kills} · 보스 ${entry.bossKills || 0} · 정예 ${entry.eliteKills || 0}</span>
            <span>고유 장비: ${escapeHtml(gearLoot.names)}</span>
            <span class="rpg-muted">${escapeHtml(gearLoot.status)}</span>
            <span>고유 각인: ${escapeHtml(runeNames || "없음")}</span>
            <span class="rpg-muted">생태 연구 ${bestiaryResearchTier(type)}/${BESTIARY_RESEARCH_STAGES.length}: ${escapeHtml(researchStage?.name || "미기록")}</span>
            <span class="rpg-muted">${escapeHtml(bestiaryResearchBonusText(type))}</span>
            <span>${escapeHtml(bestiaryLore(type))}</span>
            <span class="rpg-muted">${
              nextResearch
                ? `다음 연구: ${Math.min(kills, nextResearch.kills)}/${nextResearch.kills} · ${escapeHtml(nextResearch.name)}`
                : "생태 연구 완료"
            }</span>
            <span class="rpg-muted">다음 도감 목표: ${Math.min(kills, nextMilestone)}/${nextMilestone}</span>
            <button type="button" data-bestiary="${type}" data-milestone="${claimable || ""}" ${claimable ? "" : "disabled"}>${claimable ? `${claimable}마리 보상` : "보상 대기"}</button>
          </div>`;
        })
        .join("")}
    </div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function bestiaryRewardId(type, milestone) {
  return `${type}:${milestone}`;
}

function claimBestiaryReward(type, milestone) {
  const entry = state.bestiary[type];
  const enemy = ENEMIES[type];
  const count = Number(milestone);
  const rewardId = bestiaryRewardId(type, count);
  if (!entry || !enemy || (entry.kills || 0) < count) return;
  if (state.bestiaryRewards.includes(rewardId)) return;
  state.bestiaryRewards.push(rewardId);
  const player = state.player;
  const xp = Math.round(enemy.xp * count * 0.55);
  const gold = Math.round(enemy.gold * count * 0.38);
  giveReward({
    xp,
    gold,
    renown: Math.max(1, Math.floor(count / 18)),
    item: count >= 75 ? MONSTER_MATERIAL_DROPS[type]?.item : "",
  });
  if (count >= 30) player.statPoints += 1;
  if (count >= 75) player.skillPoints += 1;
  toast(`${enemy.name} 도감 ${count}마리 보상을 받았습니다.`);
  openBestiary();
}

function openSpecializations() {
  modalMode = "specializations";
  const player = state.player;
  ui.modal.innerHTML = `
    <h2>서약 전문화</h2>
    <p class="rpg-muted">서약 포인트를 공용 서약기 레벨 또는 세 가지 전문화에 나누어 투자합니다. 전문화는 전투 감각을 다르게 만들어 장기 플레이 빌드를 구성합니다.</p>
    <div class="item-grid">
      ${Object.entries(OATH_SPECIALIZATIONS)
        .map(([id, spec]) => {
          const rank = specializationRank(id);
          return `<div class="item-card">
            <strong style="color:${spec.color}">${spec.name} Lv.${rank}</strong>
            <span>${escapeHtml(spec.desc)}</span>
            <span class="rpg-muted">${specializationEffectText(id, rank)}</span>
            <button type="button" data-specialization="${id}" ${(player.skillPoints || 0) <= 0 || rank >= 15 ? "disabled" : ""}>서약 포인트 투자</button>
          </div>`;
        })
        .join("")}
    </div>
    <div class="choice-grid">
      <button type="button" data-close>닫기</button>
    </div>`;
  ui.modalWrap.classList.add("show");
}

function specializationEffectText(id, rank = specializationRank(id)) {
  if (id === "blade")
    return `공격 +${rank * 2}, 기본 공격 피해 +${Math.round(rank * 2.5)}%, 기본 공격 적중 시 MP 회복`;
  if (id === "ward")
    return `방어 +${rank * 2}, 받는 피해 -${Math.round(Math.min(28, rank * 1.8))}%, 회피 무적 증가`;
  if (id === "surge")
    return `MP 회복 +${(rank * 0.32).toFixed(1)}/초, 서약기 피해/재사용/소모 개선`;
  return "";
}

function investSpecialization(id) {
  const player = state.player;
  if (!OATH_SPECIALIZATIONS[id]) return;
  if ((player.skillPoints || 0) <= 0) return toast("서약 포인트가 부족합니다.");
  if (specializationRank(id) >= 15) return toast("이미 최대 전문화입니다.");
  player.skillPoints -= 1;
  player.specializations[id] = specializationRank(id) + 1;
  toast(`${OATH_SPECIALIZATIONS[id].name} 전문화가 강화되었습니다.`);
  openSpecializations();
}

function openCompanions() {
  syncCompanionUnlocks(false);
  modalMode = "companions";
  const claimed = new Set(companionMissionClaimedIds());
  const cards = COMPANIONS.map((companion) => {
    const entry = companionEntry(companion.id);
    const active = state.activeCompanion === companion.id;
    const xpNeed = companionXpForLevel(entry.level || 1);
    const missions = companionMissionsFor(companion.id)
      .map((mission) => {
        const progress = companionMissionProgress(mission);
        const done = claimed.has(mission.id);
        return `<div class="lines" style="margin-top:8px">
          <p><strong>${mission.stage}. ${escapeHtml(mission.title)}</strong><br>${escapeHtml(mission.desc)}<br><span class="rpg-muted">${escapeHtml(mission.goal)} ${progress.current}/${progress.required} · 효과 ${escapeHtml(buffStatsText(mission.stats))} · 보상 ${rewardText(mission.reward)}</span></p>
          <button type="button" data-companion-mission="${mission.id}" ${entry.unlocked && progress.ready && !done ? "" : "disabled"}>${done ? "임무 완료" : progress.ready ? "임무 보고" : entry.unlocked ? "진행 중" : "잠김"}</button>
        </div>`;
      })
      .join("");
    return `<div class="item-card">
      <strong style="color:${companion.color}">${escapeHtml(companion.name)} Lv.${entry.level || 1}</strong>
      <span>${escapeHtml(companion.role)}</span>
      <span>${escapeHtml(companion.story)}</span>
      <span class="rpg-muted">${escapeHtml(companion.passive)}</span>
      <span class="rpg-muted">${entry.unlocked ? `숙련 ${Math.floor(entry.xp || 0)}/${xpNeed} · 임무 ${claimedCompanionMissionCount(companion.id)}/${companionMissionsFor(companion.id).length}` : `메인 퀘스트 ${companion.unlockQuest} 이후 합류`}</span>
      <button type="button" data-companion="${companion.id}" ${entry.unlocked && !active ? "" : "disabled"}>${active ? "동행 중" : entry.unlocked ? "동행 선택" : "잠김"}</button>
      ${missions}
    </div>`;
  }).join("");
  ui.modal.innerHTML = `
    <h2>서약 동료</h2>
    <p class="rpg-muted">동료는 이야기 진행에 따라 합류하고, 동행 중 전투를 보조하며 처치 경험 일부로 숙련도가 오릅니다. 동료 임무는 수집, 전투, 외전, 균열 같은 장기 목표를 각 동료의 이야기와 연결합니다.</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function claimCompanionMission(id) {
  const mission = COMPANION_MISSIONS.find((item) => item.id === id);
  if (!mission) return;
  const spec = companionSpec(mission.companion);
  const entry = companionEntry(mission.companion);
  if (!entry.unlocked) return toast("아직 합류하지 않은 동료의 임무입니다.");
  if (companionMissionClaimedIds().includes(id))
    return toast("이미 완료한 동료 임무입니다.");
  const progress = companionMissionProgress(mission);
  if (!progress.ready) return toast("동료 임무 조건이 아직 부족합니다.");
  companionMissionEntry().claimed.push(id);
  giveReward(mission.reward);
  addCompanionXp(Math.max(80, Math.round((mission.reward.xp || 300) * 0.22)));
  state.journal = [
    {
      title: `${spec.name} 임무: ${mission.title}`,
      text: `${mission.desc} ${spec.name}의 동행 보정이 강화되었습니다.`,
      time: formatTime(state.playSeconds),
    },
    ...(state.journal || []),
  ].slice(0, 140);
  syncTitleUnlocks(true);
  toast(`${spec.name} 임무 완료: ${mission.title}`);
  openCompanions();
  saveGame(false);
}

function selectCompanion(id) {
  const entry = companionEntry(id);
  const spec = companionSpec(id);
  if (!entry.unlocked || !spec) return toast("아직 합류하지 않은 동료입니다.");
  state.activeCompanion = id;
  state.companionPosition = {
    x: state.player.x - 64,
    y: state.player.y + 52,
    phase: 0,
    attackFlash: 0,
  };
  toast(`${spec.name}이 동행합니다.`);
  openCompanions();
}

function openBonds() {
  modalMode = "bonds";
  const visible = NPC_BONDS.filter((bond) => npcBondUnlocked(bond));
  const total = totalNpcBondLevel();
  const cards = visible
    .map((bond) => {
      const entry = npcBondEntry(bond.id);
      const cost = npcBondGiftCost(bond);
      const material = ITEMS[cost.material];
      const maxed = entry.level >= 5;
      const affordable =
        state.player.gold >= cost.gold &&
        (state.player.inventory[cost.material] || 0) >= cost.count;
      const nextStory =
        bond.stories[Math.min(entry.level, bond.stories.length - 1)] || "";
      return `<div class="item-card">
        <strong style="color:${bond.color}">${escapeHtml(bond.name)} 인연 ${entry.level}/5</strong>
        <span>${escapeHtml(bond.zoneName)} · ${escapeHtml(bond.role)}</span>
        <span>${escapeHtml(nextStory)}</span>
        <span class="rpg-muted">현재 보정: ${escapeHtml(entry.level ? npcBondEffectText(bond, entry.level) : "아직 없음")}</span>
        <span class="rpg-muted">다음 선물: ${cost.gold}G · ${material?.name || cost.material} ${state.player.inventory[cost.material] || 0}/${cost.count}</span>
        <button type="button" data-bond-gift="${bond.id}" ${maxed || !affordable ? "disabled" : ""}>${maxed ? "인연 완성" : affordable ? "선물하고 이야기 듣기" : "재료 부족"}</button>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>NPC 인연</h2>
    <p class="rpg-muted">해금된 지역의 NPC에게 몬스터 재료와 골드를 선물해 사이드 스토리를 열고 지역 신뢰 보정을 얻습니다. 인연은 전투, 보상, 회복, 서약기 운용에 누적 반영됩니다.</p>
    <p class="rpg-muted">인연 단계 합계 ${total}/${NPC_BONDS.length * 5} · 완성 ${completedNpcBondCount()}명</p>
    <div class="item-grid">${cards || "<p>아직 인연을 쌓을 수 있는 NPC가 없습니다.</p>"}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function improveNpcBond(id) {
  const bond = npcBondSpec(id);
  if (!bond) return;
  if (!npcBondUnlocked(bond)) return toast("아직 만난 적 없는 NPC입니다.");
  const entry = npcBondEntry(id);
  if (entry.level >= 5) return toast("이미 인연이 완성되었습니다.");
  const cost = npcBondGiftCost(bond);
  if (state.player.gold < cost.gold)
    return toast("인연 선물에 필요한 골드가 부족합니다.");
  if ((state.player.inventory[cost.material] || 0) < cost.count)
    return toast(
      `${ITEMS[cost.material]?.name || cost.material}이 부족합니다.`,
    );
  state.player.gold -= cost.gold;
  state.player.inventory[cost.material] -= cost.count;
  entry.level += 1;
  entry.gifts += 1;
  const story =
    bond.stories[Math.min(entry.level - 1, bond.stories.length - 1)];
  const xp = Math.round(120 + (bond.zoneIndex + 1) * 38 + entry.level * 72);
  state.player.xp += xp;
  state.player.renown += 1;
  addRegionStability(bond.zone, entry.level >= 5 ? 4 : 2, "bond");
  addJournalEntry({
    title: `인연 ${entry.level}/5: ${bond.name}`,
    done: [
      story,
      `${bond.zoneName}의 ${bond.role}와 신뢰를 쌓아 ${npcBondEffectText(bond, entry.level)} 보정을 얻었습니다.`,
    ],
  });
  while (state.player.xp >= xpForLevel(state.player.level)) {
    state.player.xp -= xpForLevel(state.player.level);
    state.player.level += 1;
    state.player.maxHp += 38;
    state.player.maxMp += 14;
    state.player.atk += 4;
    state.player.def += 2;
    state.player.statPoints += 3;
    state.player.skillPoints += 1;
    state.player.hp = state.player.maxHp;
    state.player.mp = state.player.maxMp;
  }
  showEffect(
    state.player.x,
    state.player.y - 86,
    `${bond.name} 인연 ${entry.level}`,
    bond.color,
  );
  syncTitleUnlocks(true);
  toast(`${bond.name} 인연 ${entry.level}/5`);
  openBonds();
}

function openSanctuary() {
  modalMode = "sanctuary";
  const cards = SANCTUARY_FACILITIES.map((facility) => {
    const level = sanctuaryLevel(facility.id);
    const cost = sanctuaryCost(facility);
    const material = cost ? ITEMS[cost.material] : null;
    const extra = cost?.extraMaterial ? ITEMS[cost.extraMaterial] : null;
    const enough =
      cost &&
      state.player.gold >= cost.gold &&
      (state.player.inventory[cost.material] || 0) >= cost.count &&
      (!cost.extraMaterial ||
        (state.player.inventory[cost.extraMaterial] || 0) >= cost.extraCount);
    const costText = cost
      ? `비용: ${cost.gold}G · ${material?.name || cost.material} ${cost.count}${extra ? ` · ${extra.name} ${cost.extraCount}` : ""}`
      : "최대 재건 완료";
    return `<div class="item-card">
      <strong style="color:${facility.color}">${escapeHtml(facility.name)} ${level}/4</strong>
      <span>${escapeHtml(facility.desc)}</span>
      <span class="rpg-muted">현재 효과: ${escapeHtml(sanctuaryFacilityEffectText(facility))}</span>
      <span class="rpg-muted">${escapeHtml(costText)}</span>
      <button type="button" data-sanctuary="${facility.id}" ${cost && enough ? "" : "disabled"}>${cost ? `${cost.next}단계 재건` : "완료"}</button>
    </div>`;
  }).join("");
  ui.modal.innerHTML = `
    <h2>서약 성소 재건</h2>
    <p class="rpg-muted">몬스터 재료와 골드를 봉헌해 성소 시설을 복구합니다. 재건 보정은 저장되며 전투, 보상, 회복, 서약 전술에 장기적으로 적용됩니다.</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function upgradeSanctuary(id) {
  const facility = SANCTUARY_FACILITIES.find((item) => item.id === id);
  if (!facility) return;
  const cost = sanctuaryCost(facility);
  if (!cost) return toast("이미 최대 단계입니다.");
  const inventory = state.player.inventory;
  if (state.player.gold < cost.gold)
    return toast("성소 재건에 필요한 골드가 부족합니다.");
  if ((inventory[cost.material] || 0) < cost.count)
    return toast(
      `${ITEMS[cost.material]?.name || cost.material}이 부족합니다.`,
    );
  if (
    cost.extraMaterial &&
    (inventory[cost.extraMaterial] || 0) < cost.extraCount
  )
    return toast(
      `${ITEMS[cost.extraMaterial]?.name || cost.extraMaterial}이 부족합니다.`,
    );
  state.player.gold -= cost.gold;
  inventory[cost.material] -= cost.count;
  if (cost.extraMaterial) inventory[cost.extraMaterial] -= cost.extraCount;
  state.sanctuary[facility.id] = cost.next;
  syncTitleUnlocks(true);
  addJournalEntry({
    title: `${facility.name} ${cost.next}단계 재건`,
    done: [
      `${facility.name}이 ${cost.next}단계로 복구되어 성소의 힘이 강해졌습니다.`,
      facility.desc,
    ],
  });
  toast(`${facility.name} ${cost.next}단계 재건 완료`);
  openSanctuary();
}

function openTitles() {
  syncTitleUnlocks(false);
  modalMode = "titles";
  const unlocked = unlockedTitleIds();
  const cards = OATH_TITLES.map((title) => {
    const owned = unlocked.includes(title.id);
    const equipped = state.titles.equipped === title.id;
    return `<div class="item-card">
      <strong style="color:${title.color}">${escapeHtml(title.name)}</strong>
      <span>${escapeHtml(title.desc)}</span>
      <span class="rpg-muted">조건: ${escapeHtml(title.requirement)}</span>
      <span class="rpg-muted">효과: ${escapeHtml(titleEffectText(title))}</span>
      <button type="button" data-title="${title.id}" ${owned && !equipped ? "" : "disabled"}>${equipped ? "장착 중" : owned ? "칭호 장착" : "미달성"}</button>
    </div>`;
  }).join("");
  ui.modal.innerHTML = `
    <h2>서약 칭호</h2>
    <p class="rpg-muted">칭호는 장기 목표 달성으로 열리고 하나만 장착할 수 있습니다. 장착한 칭호의 보정은 전투, 보상, 회복에 적용됩니다.</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function equipTitle(id) {
  const title = titleSpec(id);
  if (!title || !unlockedTitleIds().includes(id))
    return toast("아직 획득하지 않은 칭호입니다.");
  state.titles.equipped = id;
  toast(`${title.name} 칭호 장착`);
  openTitles();
}

function openEchoTrials() {
  modalMode = "echoTrials";
  const active = activeEchoTrial();
  const cleared = new Set(clearedEchoTrialIds());
  const completedActs = completedActCount();
  const visibleTrials = ECHO_TRIALS.filter(
    (trial) => trial.act <= Math.max(1, completedActs + 1),
  );
  const activeHtml = active
    ? `<div class="item-card">
        <strong style="color:${active.color}">진행 중: ${escapeHtml(active.title)}</strong>
        <span>${escapeHtml(zoneMap[active.zone]?.name || active.zone)} · ${escapeHtml(ENEMIES[active.boss]?.name || active.boss)} 수호자</span>
        <span class="rpg-muted">경과 ${formatTime(Math.max(0, state.playSeconds - active.startedAt))} · 지역을 벗어나거나 쓰러지면 중단됩니다.</span>
        <button type="button" data-travel="${active.zone}">회상전 지역으로 이동</button>
        <button type="button" data-echo-abandon>회상전 포기</button>
      </div>`
    : "";
  const cards = visibleTrials
    .map((trial) => {
      const unlocked = echoTrialUnlocked(trial);
      const done = cleared.has(trial.id);
      const tier = echoTrialTierInfo(trial);
      const reward = echoTrialReward(trial, done);
      return `<div class="item-card">
        <strong style="color:${tier.color}">${trial.act}장 ${escapeHtml(trial.tierName)} · ${escapeHtml(ACTS[trial.act - 1]?.title || trial.title)}</strong>
        <span>${escapeHtml(zoneMap[trial.zone]?.name || trial.zone)} · ${escapeHtml(ENEMIES[trial.boss]?.name || trial.boss)} 재전투</span>
        <span>${escapeHtml(trial.desc)}</span>
        <span class="rpg-muted">해금: ${escapeHtml(echoTrialUnlockText(trial))}</span>
        <span class="rpg-muted">보상: ${escapeHtml(rewardText(reward))}${done ? " · 재도전 보상" : ""}</span>
        <button type="button" data-echo-start="${trial.id}" ${unlocked && !active ? "" : "disabled"}>${done ? "재도전 시작" : unlocked ? "도전 시작" : "잠김"}</button>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>서약 회상전</h2>
    <p class="rpg-muted">완료한 장의 보스전을 기억/맹세/균열 3단계로 다시 도전합니다. 장비 강화, 각인, 음식, 성소, 동료 보정이 필요한 준비형 전투 콘텐츠이며 클리어 기록은 서고와 칭호, 지역 안정도에 남습니다.</p>
    ${activeHtml}
    <div class="item-grid">${cards || '<div class="item-card"><strong>아직 열린 회상전이 없습니다.</strong><span>메인 1장 보스를 먼저 클리어하세요.</span></div>'}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function startEchoTrial(id) {
  const trial = echoTrialSpec(id);
  if (!trial) return;
  if (activeExpedition())
    return toast("균열 던전 진행 중에는 회상전을 시작할 수 없습니다.");
  if (activeEchoTrial())
    return toast(
      "이미 진행 중인 회상전이 있습니다. 먼저 포기하거나 클리어하세요.",
    );
  if (!echoTrialUnlocked(trial))
    return toast(`아직 해금되지 않았습니다: ${echoTrialUnlockText(trial)}`);
  closeModal();
  changeZone(trial.zone);
  state.worldEvent = null;
  state.worldEventCooldown = Math.max(state.worldEventCooldown || 80, 90);
  state.enemies = [];
  state.hazards = [];
  echoTrialEntry().active = {
    id: trial.id,
    startedAt: state.playSeconds,
  };
  spawnEnemies();
  toast(
    `${trial.title}을 시작했습니다. ${ENEMIES[trial.boss]?.name || trial.boss} 수호자를 쓰러뜨리세요.`,
  );
  saveGame(false);
}

function abandonEchoTrial() {
  const trial = activeEchoTrial();
  if (!trial) return;
  echoTrialEntry().active = null;
  state.enemies = state.enemies.filter((enemy) => !enemy.echoTrialId);
  state.hazards = [];
  toast(`${trial.title}을 포기했습니다.`);
  saveGame(false);
  openEchoTrials();
}

function completeEchoTrial(id, enemy, xp, gold) {
  const trial = echoTrialSpec(id);
  if (!trial) return;
  const entry = echoTrialEntry();
  const repeat = entry.cleared.includes(trial.id);
  if (!repeat) entry.cleared.push(trial.id);
  const reward = echoTrialReward(trial, repeat);
  giveReward(reward);
  addRegionStability(trial.zone, repeat ? 2 : 5 + trial.tierIndex * 3, "echo");
  addJournalEntry({
    title: `회상전: ${trial.title}`,
    done: [
      `${zoneMap[trial.zone]?.name || trial.zone}에서 ${ENEMIES[trial.boss]?.name || trial.boss}의 ${trial.tierName} 회상을 돌파했습니다.`,
      `기본 전리품 ${xp}XP/${gold}G 외에 ${rewardText(reward)}을 얻었습니다.`,
    ],
  });
  showEffect(
    enemy.x,
    enemy.y - 96,
    repeat ? "회상 재돌파" : "회상 클리어",
    trial.color,
  );
  entry.active = null;
  state.hazards = [];
  state.enemies = state.enemies.filter((item) => !item.echoTrialId);
  syncTitleUnlocks(true);
  toast(`${trial.title} 클리어. 서고에 기록했습니다.`);
  saveGame(false);
}

function openExpedition() {
  modalMode = "expedition";
  const expedition = activeExpedition();
  if (expedition) {
    const zone = zoneMap[expedition.zone] || currentZone();
    const modifier = expeditionModifier(expedition);
    ui.modal.innerHTML = `
      <h2>균열 던전</h2>
      <div class="lines">
        <p><strong>${zone.name}</strong> · ${modifier?.name || "균열"}</p>
        <p>${modifier?.desc || ""}</p>
        <p>층 진행: ${expedition.floor}/${expedition.maxFloor} · 목표 ${ENEMIES[expedition.target]?.name || expedition.target} ${Math.min(expedition.required, expedition.kills || 0)}/${expedition.required}</p>
        <p>목표를 채우면 ${ENEMIES[expedition.bossType]?.name || expedition.bossType} 균열 수호자가 나타납니다.</p>
      </div>
      <div class="choice-grid">
        <button type="button" class="primary" data-travel="${expedition.zone}">던전 지역으로 이동</button>
        <button type="button" data-expedition-abandon>탐험 포기</button>
        <button type="button" data-close>닫기</button>
      </div>`;
    ui.modalWrap.classList.add("show");
    return;
  }

  const zoneIds = state.unlockedZones.filter((id) => zoneMap[id]);
  ui.modal.innerHTML = `
    <h2>균열 던전</h2>
    <p class="rpg-muted">해금된 지역에서 3~8층 던전을 시작합니다. 층마다 토벌 목표, 균열 수호자, 보급함·성소·기록·봉인석 탐험 노드가 있으며 강화 재료·명성·도감 진행을 함께 얻습니다.</p>
    <div class="item-grid">
      ${zoneIds
        .map((zoneId) => {
          const zone = zoneMap[zoneId];
          const depth = expeditionDepth(zoneId);
          const target = ENEMIES[zone.enemies[0]]?.name || zone.enemies[0];
          return `<div class="item-card">
            <strong>${escapeHtml(zone.name)} 균열</strong>
            <span>${escapeHtml(zone.subtitle)}</span>
            <span class="rpg-muted">권장 진행: ${depth}층 · 주 목표 ${target}</span>
            <button type="button" data-expedition-start="${zoneId}">탐험 시작</button>
          </div>`;
        })
        .join("")}
    </div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function expeditionDepth(zoneId) {
  const index = Math.max(
    0,
    ZONES.findIndex((zone) => zone.id === zoneId),
  );
  return clamp(3 + Math.floor(index / 3), 3, 8);
}

function expeditionFloorKey(expedition = activeExpedition()) {
  return expedition
    ? `${expedition.zone}:${expedition.floor}:${expedition.modifier}`
    : "";
}

function ensureExpeditionNodes() {
  const expedition = activeExpedition();
  if (!expedition || expedition.zone !== state.zone) {
    state.expeditionNodes = [];
    state.expeditionNodeFloor = "";
    return;
  }
  if (
    state.expeditionNodeFloor !== expeditionFloorKey(expedition) ||
    !Array.isArray(state.expeditionNodes)
  ) {
    placeExpeditionNodes();
  }
}

function placeExpeditionNodes() {
  const expedition = activeExpedition();
  if (!expedition || expedition.zone !== state.zone) {
    state.expeditionNodes = [];
    state.expeditionNodeFloor = "";
    return;
  }
  state.expeditionNodeFloor = expeditionFloorKey(expedition);
  state.expeditionNodes = createExpeditionNodes(expedition);
}

function createExpeditionNodes(expedition) {
  const zone = currentZone();
  const zoneIndex = Math.max(
    0,
    ZONES.findIndex((item) => item.id === zone.id),
  );
  const floor = expedition.floor || 1;
  const count = clamp(3 + Math.floor(floor / 3), 3, 5);
  return Array.from({ length: count }, (_, index) => {
    const meta =
      EXPEDITION_NODE_TYPES[
        (zoneIndex + floor + index) % EXPEDITION_NODE_TYPES.length
      ];
    const px = zone.w * (0.2 + (((index + 1) * 0.23 + floor * 0.07) % 0.56));
    const py = zone.h * (0.22 + (((index + 2) * 0.19 + floor * 0.11) % 0.54));
    let x = clamp(px + Math.sin(floor + index * 1.7) * 120, 180, zone.w - 180);
    let y = clamp(py + Math.cos(floor * 1.3 + index) * 130, 180, zone.h - 180);
    if (distance(x, y, state.player.x, state.player.y) < 260) {
      x = clamp(x + 280, 180, zone.w - 180);
      y = clamp(y + 180, 180, zone.h - 180);
    }
    return {
      id: `node-${zone.id}-${floor}-${index}`,
      zone: zone.id,
      floor,
      kind: meta.kind,
      x,
      y,
      phase: Math.random() * Math.PI * 2,
    };
  });
}

function startExpedition(zoneId) {
  const zone = zoneMap[zoneId];
  if (!zone || !state.unlockedZones.includes(zoneId)) return;
  const modifier =
    EXPEDITION_MODIFIERS[
      Math.floor(Math.random() * EXPEDITION_MODIFIERS.length)
    ];
  state.expedition = {
    active: true,
    zone: zoneId,
    floor: 1,
    maxFloor: expeditionDepth(zoneId),
    target: zone.enemies[0],
    bossType: zone.enemies[1] || zone.enemies[0],
    kills: 0,
    required: 8 + Math.floor(expeditionDepth(zoneId) * 1.5),
    modifier: modifier.id,
    startedAt: new Date().toISOString(),
  };
  closeModal();
  changeZone(zoneId);
  state.enemies = [];
  placeExpeditionNodes();
  toast(`${zone.name} ${modifier.name} 탐험을 시작했습니다.`);
}

function abandonExpedition() {
  if (!state.expedition) return;
  state.enemies = state.enemies.filter((enemy) => !enemy.expedition);
  state.expedition = null;
  state.expeditionNodes = [];
  state.expeditionNodeFloor = "";
  toast("균열 탐험을 포기했습니다.");
  closeModal();
}

function claimExpeditionNode(node) {
  const expedition = activeExpedition();
  if (!expedition || expedition.zone !== state.zone || !node) return;
  const meta = expeditionNodeMeta(node.kind);
  state.expeditionNodes = (state.expeditionNodes || []).filter(
    (item) => item.id !== node.id,
  );
  const floor = expedition.floor || 1;
  const rewardMult = expeditionModifier(expedition)?.reward || 1;
  const player = state.player;

  if (node.kind === "cache") {
    const material =
      floor >= 6 ? "abyssCore" : floor >= 3 ? "starDust" : "oathSteel";
    const count = Math.max(1, Math.ceil(floor / 3));
    const gold = Math.round((85 + floor * 38) * rewardMult);
    addInventoryItem(material, count);
    player.gold += gold;
    showEffect(
      node.x,
      node.y - 42,
      `${ITEMS[material].name} x${count}`,
      meta.color,
    );
    toast(`${meta.title}: ${ITEMS[material].name} x${count}, ${gold}G 획득`);
    return;
  }

  if (node.kind === "shrine") {
    player.hp = player.maxHp;
    player.mp = player.maxMp;
    player.invuln = Math.max(player.invuln || 0, 3.5 + floor * 0.25);
    showEffect(node.x, node.y - 42, "완전 회복", meta.color);
    toast(`${meta.title}: HP/MP 회복, 짧은 보호막 활성화`);
    return;
  }

  if (node.kind === "lore") {
    const xp = Math.round((100 + floor * 72) * rewardMult);
    giveReward({ xp, gold: 0, renown: 1 });
    addJournalEntry({
      title: `${currentZone().name} ${floor}층 기록`,
      done: [
        `${meta.title}에서 균열의 흐름과 다음 수호자의 약점을 기록했습니다.`,
      ],
    });
    showEffect(node.x, node.y - 42, `경험치 ${xp}`, meta.color);
    toast(`${meta.title}: 경험치와 명성, 여정 기록 획득`);
    return;
  }

  if (node.kind === "seal") {
    const progress = 2 + Math.floor(floor / 2);
    expedition.kills = Math.min(
      expedition.required,
      (expedition.kills || 0) + progress,
    );
    showEffect(node.x, node.y - 42, `진행 +${progress}`, meta.color);
    if (expedition.kills >= expedition.required) {
      state.enemies = [];
      toast(`${meta.title}: 봉인이 풀려 수호자가 모습을 드러냅니다.`);
    } else {
      toast(`${meta.title}: 수호자 소환 진행도 +${progress}`);
    }
  }
}

function handleExpeditionKill(enemy, xp, gold) {
  const expedition = activeExpedition();
  if (!expedition || !enemy.expedition || expedition.zone !== state.zone)
    return;
  if (enemy.expeditionBoss) {
    completeExpeditionFloor(enemy, xp, gold);
    return;
  }
  expedition.kills = Math.min(expedition.required, (expedition.kills || 0) + 1);
  if (expedition.kills >= expedition.required) {
    toast("균열 수호자가 모습을 드러냅니다.");
    state.enemies = [];
  }
}

function completeExpeditionFloor(enemy, xp, gold) {
  const expedition = activeExpedition();
  if (!expedition) return;
  const modifier = expeditionModifier(expedition);
  const rewardMult = modifier?.reward || 1;
  const material =
    expedition.floor >= expedition.maxFloor - 1
      ? "dawnPrism"
      : expedition.floor >= 4
        ? "abyssCore"
        : expedition.floor % 2
          ? "oathSteel"
          : "starDust";
  const materialCount = Math.max(1, Math.ceil(expedition.floor / 2));
  addInventoryItem(material, materialCount);
  giveReward({
    xp: Math.round(xp * rewardMult * 0.75),
    gold: Math.round(gold * rewardMult * 0.65),
    renown: (modifier?.renown || 0) + 1,
  });
  showEffect(
    enemy.x,
    enemy.y - 74,
    `${ITEMS[material].name} x${materialCount}`,
    rarityInfo(ITEMS[material]).color,
  );
  if (expedition.floor >= expedition.maxFloor) {
    completeExpedition();
    return;
  }
  expedition.floor += 1;
  expedition.kills = 0;
  expedition.required += 3;
  const zone = zoneMap[expedition.zone];
  expedition.target =
    zone.enemies[(expedition.floor - 1) % zone.enemies.length];
  expedition.bossType = zone.enemies[expedition.floor % zone.enemies.length];
  state.enemies = [];
  placeExpeditionNodes();
  toast(`균열 ${expedition.floor}층으로 내려갑니다.`);
}

function completeExpedition() {
  const expedition = activeExpedition();
  if (!expedition) return;
  const zone = zoneMap[expedition.zone] || currentZone();
  const modifier = expeditionModifier(expedition);
  const title = `${zone.name} ${modifier?.name || "균열"} 정복`;
  state.expeditionLog = [
    {
      title,
      zone: expedition.zone,
      zoneName: zone.name,
      floor: expedition.maxFloor,
      time: formatTime(state.playSeconds),
    },
    ...(state.expeditionLog || []),
  ].slice(0, 40);
  addJournalEntry({
    title,
    done: [
      `${zone.name}의 균열을 ${expedition.maxFloor}층까지 돌파해 지역 결계를 안정시켰습니다.`,
    ],
  });
  addRegionStability(expedition.zone, 9 + expedition.maxFloor, "expedition");
  syncTitleUnlocks(true);
  state.expedition = null;
  state.expeditionNodes = [];
  state.expeditionNodeFloor = "";
  state.enemies = [];
  toast(`${title}. 탐험 기록이 서고에 남았습니다.`);
}

function openStats() {
  modalMode = "stats";
  const player = state.player;
  const stats = [
    ["str", "힘", "공격 피해가 오릅니다."],
    ["vit", "체력", "최대 HP와 방어 안정성이 오릅니다."],
    ["wis", "지혜", "최대 MP와 서약기 효율이 오릅니다."],
    ["agi", "민첩", "이동/공격/회피 흐름이 빨라집니다."],
  ];
  ui.modal.innerHTML = `
    <h2>성장</h2>
    <p class="rpg-muted">성장 포인트 ${player.statPoints || 0} · 서약 포인트 ${player.skillPoints || 0} · 명성 ${player.renown || 0}</p>
    <div class="item-grid">
      ${stats
        .map(
          ([id, label, desc]) => `<div class="item-card">
            <strong>${label} ${statValue(id)}</strong>
            <span>${desc}</span>
            <button type="button" data-stat="${id}" ${(player.statPoints || 0) <= 0 ? "disabled" : ""}>+1 투자</button>
          </div>`,
        )
        .join("")}
      <div class="item-card">
        <strong>서약기 Lv.${player.skillRank || 0}</strong>
        <span>서약기의 피해량을 올리고 재사용 대기시간과 MP 부담을 낮춥니다.</span>
        <button type="button" data-skill-up ${(player.skillPoints || 0) <= 0 ? "disabled" : ""}>서약 포인트 투자</button>
      </div>
      ${OATH_ARTS.map(
        (art) => `<div class="item-card">
          <strong style="color:${art.color}">${art.key} ${escapeHtml(art.name)}</strong>
          <span>${escapeHtml(art.desc)}</span>
          <span class="rpg-muted">${oathArtUnlocked(art) ? `사용 가능 · ${oathArtCost(art)}MP · 재사용 ${oathArtCooldown(art).toFixed(1)}초` : `서약기 Lv.${art.unlock} 필요`}</span>
        </div>`,
      ).join("")}
    </div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openJournal() {
  modalMode = "journal";
  const entries = (state.journal || []).slice(0, 12);
  const collected = new Set(collectedMemoryIds());
  const masteryClaimed = new Set(actMasteryClaimedIds());
  const visibleActCount = Math.max(1, completedActCount());
  const timelineActCount = Math.min(ACTS.length, visibleActCount + 1);
  const actTimelineCards = ACTS.slice(0, timelineActCount)
    .map((act, index) => {
      const actNo = index + 1;
      const zone = zoneMap[act.zone];
      const mainDone = completedActCount() >= actNo;
      const active = currentQuest()?.act === actNo;
      const decisionDone = Boolean(
        oathDecisionEntry().choices?.[`act${actNo}`],
      );
      const metrics = [
        {
          label: "메인",
          current: mainDone ? 1 : 0,
          total: 1,
        },
        {
          label: "결의",
          current: decisionDone ? 1 : 0,
          total: 1,
        },
        {
          label: "기억",
          current: zoneMemoryCount(act.zone),
          total: MEMORY_FRAGMENTS.filter(
            (fragment) => fragment.zone === act.zone,
          ).length,
        },
        {
          label: "탐색",
          current: zoneSecretDiscoveryCount(act.zone),
          total: REGION_SECRETS.filter((secret) => secret.zone === act.zone)
            .length,
        },
        {
          label: "외전",
          current: zoneSideStoryClaimedCount(act.zone),
          total: SIDE_STORIES.filter((story) => story.zone === act.zone).length,
        },
        {
          label: "회상",
          current: clearedEchoTrialCount(act.zone),
          total: ECHO_TRIALS.filter((trial) => trial.zone === act.zone).length,
        },
        {
          label: "장비록",
          current: claimedArmoryRecordCount(act.zone),
          total: REGIONAL_ARMORY_RECORDS.filter(
            (record) => record.zone === act.zone,
          ).length,
        },
        {
          label: "전술",
          current: claimedTacticManualCount(act.zone),
          total: TACTIC_MANUALS.filter((manual) => manual.zone === act.zone)
            .length,
        },
        {
          label: "감사장",
          current: claimedCommendationCount(act.zone),
          total: REGION_COMMENDATIONS.filter((entry) => entry.zone === act.zone)
            .length,
        },
      ].filter((metric) => metric.total > 0);
      const completeCount = metrics.filter(
        (metric) => metric.current >= metric.total,
      ).length;
      const missing = metrics
        .filter((metric) => metric.current < metric.total)
        .slice(0, 4)
        .map(
          (metric) =>
            `${metric.label} ${Math.min(metric.current, metric.total)}/${metric.total}`,
        )
        .join(" · ");
      const status = mainDone
        ? missing
          ? "후일담 회수 중"
          : "장 기록 완성"
        : active
          ? "현재 진행 중"
          : "다음 장";
      return `<div class="item-card">
        <strong>${actNo}장 ${escapeHtml(act.title)} · ${escapeHtml(status)}</strong>
        <span>${escapeHtml(zone?.name || act.zone)} · ${escapeHtml(act.collect)}</span>
        <span>${escapeHtml(act.line)}</span>
        <span class="rpg-muted">기록 완성 ${completeCount}/${metrics.length}${missing ? ` · 남은 기록 ${escapeHtml(missing)}` : ""}</span>
        <div class="choice-grid">
          <button type="button" data-travel="${act.zone}" ${state.unlockedZones.includes(act.zone) ? "" : "disabled"}>${state.zone === act.zone ? "현재 지역" : state.unlockedZones.includes(act.zone) ? "지역 이동" : "미해금"}</button>
        </div>
      </div>`;
    })
    .join("");
  const actMasteryCards = ACTS.slice(0, visibleActCount)
    .map((act, index) => {
      const actNo = index + 1;
      const tasks = actMasteryTaskStatus(actNo);
      const doneTasks = tasks.filter((task) => task.done);
      const missing = tasks
        .filter((task) => !task.done)
        .slice(0, 3)
        .map((task) => task.label)
        .join(", ");
      const buttons = ACT_MASTERY_STAGES.map((stage) => {
        const id = actMasteryId(actNo, stage.key);
        const progress = actMasteryProgress(actNo, stage);
        const done = masteryClaimed.has(id);
        const reward = actMasteryReward(actNo, stage);
        const label = done
          ? `${stage.name} 완료`
          : progress.ready
            ? `${stage.name} 보상 받기`
            : `${stage.name} ${progress.current}/${progress.required}`;
        return `<button type="button" data-act-mastery="${id}" ${progress.ready && !done ? "" : "disabled"}>${label}<br><small>${escapeHtml(rewardText(reward))}</small></button>`;
      }).join("");
      return `<div class="item-card">
        <strong>${actNo}장 ${escapeHtml(act.title)} 완성도 ${doneTasks.length}/${tasks.length}</strong>
        <span>${escapeHtml(zoneMap[act.zone]?.name || act.zone)} · ${escapeHtml(act.collect)}</span>
        <span class="rpg-muted">${missing ? `남은 기록: ${escapeHtml(missing)}` : "이 장의 주요 기록을 모두 정리했습니다."}</span>
        <div class="choice-grid">${buttons}</div>
      </div>`;
    })
    .join("");
  const memoryCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const fragments = MEMORY_FRAGMENTS.filter(
        (fragment) => fragment.zone === zoneId,
      );
      const current = fragments.filter((fragment) =>
        collected.has(fragment.id),
      );
      return `<div class="item-card">
        <strong>${escapeHtml(zoneMap[zoneId].name)} 기억 ${current.length}/${fragments.length}</strong>
        <span>${escapeHtml(current.map((fragment) => fragment.label).join(", ") || "아직 수집한 기억이 없습니다.")}</span>
        <span class="rpg-muted">필드에서 푸른 기억 조각을 찾아 Space/E로 조사합니다.</span>
      </div>`;
    })
    .join("");
  const secretCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const claimed = new Set(secretDiscoveryClaimedIds());
      const secrets = REGION_SECRETS.filter((secret) => secret.zone === zoneId);
      const found = secrets.filter((secret) => claimed.has(secret.id));
      const missing = secrets.filter((secret) => !claimed.has(secret.id));
      return `<div class="item-card">
        <strong>${escapeHtml(zoneMap[zoneId].name)} 탐색 ${found.length}/${secrets.length}</strong>
        <span>${escapeHtml(found.map((secret) => secret.label).join(", ") || "아직 조사한 지역 표식이 없습니다.")}</span>
        <span class="rpg-muted">${missing.length ? `${missing[0].label} 단서가 필드와 미니맵에 남아 있습니다.` : "이 지역의 숨은 표식을 모두 조사했습니다."}</span>
      </div>`;
    })
    .join("");
  const treasureCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const fragments = treasureFragmentCount(zoneId);
      const sites = treasureSitesForZone(zoneId);
      const claimed = sites.filter((site) => site.claimed);
      const nextSite = sites.find((site) => !site.claimed);
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 보물지도 ${claimed.length}/${sites.length}</strong>
        <span>${escapeHtml(claimed.map((site) => site.label).join(", ") || "아직 발굴한 보물지도가 없습니다.")}</span>
        <span class="rpg-muted">${nextSite ? `${nextSite.label}: 지도 조각 ${Math.min(fragments, nextSite.required)}/${nextSite.required}` : "이 지역의 보물지도를 모두 발굴했습니다."}</span>
      </div>`;
    })
    .join("");
  const namedCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const hunt = REGIONAL_NAMED_HUNTS.find((item) => item.zone === zoneId);
      if (!hunt) return "";
      const done = namedHuntClaimedIds().includes(hunt.id);
      const progress = namedHuntProgress(hunt);
      return `<div class="item-card">
        <strong>${escapeHtml(zoneMap[zoneId].name)} 네임드 강적</strong>
        <span>${escapeHtml(namedHuntDisplayName(hunt))} · ${done ? "토벌 완료" : "미토벌"}</span>
        <span class="rpg-muted">지역 처치 ${progress.kills}/${progress.requiredKills} · 지도 조각 ${progress.fragments}/${progress.requiredFragments}</span>
      </div>`;
    })
    .join("");
  const armoryCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const records = REGIONAL_ARMORY_RECORDS.filter(
        (record) => record.zone === zoneId,
      );
      const claimed = new Set(armoryClaimedIds());
      const done = records.filter((record) => claimed.has(record.id));
      const nextRecord = records.find((record) => !claimed.has(record.id));
      const progress = nextRecord ? armoryRecordProgress(nextRecord) : null;
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 장비록 ${done.length}/${records.length}</strong>
        <span>${escapeHtml(done.map((record) => record.label).join(", ") || "아직 등록한 장비록이 없습니다.")}</span>
        <span class="rpg-muted">${
          nextRecord && progress
            ? `${nextRecord.label}: ${progress.primaryLabel} ${progress.primary}/${progress.primaryRequired} · ${progress.secondaryLabel} ${progress.secondary}/${progress.secondaryRequired}`
            : "이 지역의 장비록을 모두 등록했습니다."
        }</span>
      </div>`;
    })
    .join("");
  const tacticCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const manuals = TACTIC_MANUALS.filter((manual) => manual.zone === zoneId);
      const claimed = new Set(tacticManualClaimedIds());
      const done = manuals.filter((manual) => claimed.has(manual.id));
      const nextManual = manuals.find((manual) => !claimed.has(manual.id));
      const progress = nextManual ? tacticManualProgress(nextManual) : null;
      const missing = progress
        ? progress.rows
            .filter((row) => !row.ready)
            .slice(0, 2)
            .map((row) => `${row.label} ${row.current}/${row.required}`)
            .join(" · ")
        : "";
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 전술 교범 ${done.length}/${manuals.length}</strong>
        <span>${escapeHtml(done.map((manual) => manual.label).join(", ") || "아직 정리한 전술 교범이 없습니다.")}</span>
        <span class="rpg-muted">${nextManual ? `${nextManual.name}: ${escapeHtml(missing || "정리 가능")}` : "이 지역의 전술 교범을 모두 정리했습니다."}</span>
      </div>`;
    })
    .join("");
  const campCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const camps = campsitesForZone(zoneId);
      const rested = camps.filter((camp) => camp.claimed);
      const nextCamp = camps.find((camp) => !camp.claimed);
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 야영지 ${rested.length}/${camps.length}</strong>
        <span>${escapeHtml(rested.map((camp) => camp.label).join(", ") || "아직 휴식한 야영지가 없습니다.")}</span>
        <span class="rpg-muted">${nextCamp ? `${nextCamp.title}: 필드와 미니맵의 모닥불 표식에서 Space/E 휴식` : "이 지역의 야영 기록을 정리했습니다."}</span>
      </div>`;
    })
    .join("");
  const campaignCards = ACTS.slice(0, Math.max(1, completedActCount()))
    .map((act, index) => {
      const actNo = index + 1;
      const campaigns = OATH_CAMPAIGNS.filter(
        (campaign) => campaign.act === actNo,
      );
      const claimed = new Set(campaignClaimedIds());
      const done = campaigns.filter((campaign) => claimed.has(campaign.id));
      const nextCampaign = campaigns.find(
        (campaign) => !claimed.has(campaign.id),
      );
      const progress = nextCampaign ? campaignProgress(nextCampaign) : null;
      return `<div class="item-card">
        <strong>${actNo}장 원정 ${done.length}/${campaigns.length}</strong>
        <span>${escapeHtml(act.title)} · ${escapeHtml(zoneMap[act.zone]?.name || act.zone)}</span>
        <span class="rpg-muted">${
          nextCampaign && progress
            ? `${nextCampaign.name}: ${progress.current}/${progress.required}`
            : "이 장의 서약 원정을 모두 정리했습니다."
        }</span>
      </div>`;
    })
    .join("");
  const patrolCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const operations = REGIONAL_PATROL_OPERATIONS.filter(
        (operation) => operation.zone === zoneId,
      );
      const claimed = new Set(patrolClaimedIds());
      const done = operations.filter((operation) => claimed.has(operation.id));
      const nextOperation = operations.find(
        (operation) => !claimed.has(operation.id),
      );
      const nextProgress = nextOperation
        ? patrolOperationProgress(nextOperation)
        : null;
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 순찰 ${done.length}/${operations.length}</strong>
        <span>${escapeHtml(done.map((operation) => operation.label).join(", ") || "아직 완료한 순찰 작전이 없습니다.")}</span>
        <span class="rpg-muted">${
          nextOperation && nextProgress
            ? `${nextOperation.label}: ${nextProgress.primaryLabel} ${nextProgress.primary}/${nextProgress.primaryRequired} · ${nextProgress.secondaryLabel} ${nextProgress.secondary}/${nextProgress.secondaryRequired}`
            : "이 지역의 순찰 작전을 모두 정리했습니다."
        }</span>
      </div>`;
    })
    .join("");
  const echoCleared = new Set(clearedEchoTrialIds());
  const echoCards = ACTS.slice(0, Math.max(1, completedActCount()))
    .map((act, index) => {
      const actNo = index + 1;
      const trials = ECHO_TRIALS.filter((trial) => trial.act === actNo);
      const done = trials.filter((trial) => echoCleared.has(trial.id));
      const nextTrial =
        trials.find(
          (trial) => echoTrialUnlocked(trial) && !echoCleared.has(trial.id),
        ) || trials.find((trial) => !echoCleared.has(trial.id));
      return `<div class="item-card">
        <strong>${actNo}장 회상전 ${done.length}/${trials.length}</strong>
        <span>${escapeHtml(act.title)} · ${escapeHtml(zoneMap[act.zone]?.name || act.zone)}</span>
        <span class="rpg-muted">${nextTrial ? `다음 목표: ${nextTrial.tierName} 회상전` : "이 장의 회상전을 모두 정리했습니다."}</span>
      </div>`;
    })
    .join("");
  const regionCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const entry = regionStabilityEntry(zoneId);
      const value = regionStabilityValue(zoneId);
      const claimed = entry.claimed || [];
      const rewards = REGION_STABILITY_THRESHOLDS.map((threshold) => {
        const ready = value >= threshold;
        const done = claimed.includes(threshold);
        const reward = regionReward(zoneId, threshold);
        return `<button type="button" data-region-reward="${zoneId}" data-region-threshold="${threshold}" ${ready && !done ? "" : "disabled"}>${threshold} ${done ? "수령 완료" : ready ? "보상 받기" : rewardText(reward)}</button>`;
      }).join("");
      return `<div class="item-card">
        <strong>${escapeHtml(zoneMap[zoneId].name)} 안정도 ${Math.floor(value)}/100</strong>
        <span>${escapeHtml(regionPassiveText(zoneId))}</span>
        <span class="rpg-muted">메인 퀘스트, 의뢰, 돌발 사건, 균열 던전으로 상승합니다.</span>
        ${rewards}
      </div>`;
    })
    .join("");
  const commendationCards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const score = regionCommendationScore(zoneId);
      const zoneStats = commendationTotalStats(zoneId);
      const claimed = new Set(commendationClaimedIds());
      const buttons = REGION_COMMENDATIONS.filter(
        (entry) => entry.zone === zoneId,
      )
        .map((entry) => {
          const progress = commendationProgress(entry);
          const done = claimed.has(entry.id);
          const reward = commendationReward(entry);
          const label = done
            ? `${entry.label} 감사 완료`
            : progress.ready
              ? `${entry.label} 감사장 받기`
              : `${entry.label} ${progress.current}/${progress.required}`;
          return `<button type="button" data-commendation="${entry.id}" ${progress.ready && !done ? "" : "disabled"}>${label}<br><small>${escapeHtml(rewardText(reward))} · ${escapeHtml(buffStatsText(entry.stats))}</small></button>`;
        })
        .join("");
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 감사 점수 ${score}/140</strong>
        <span>${escapeHtml(zone.subtitle)}</span>
        <span class="rpg-muted">안정도, NPC 인연, 외전, 시험, 의뢰, 수배, 도감, 채집, 탐색, 보물지도, 강적, 야영, 순찰, 장비록, 원정, 연대기, 유물, 균열 기록을 합쳐 주민 감사장을 받습니다.</span>
        <span class="rpg-muted">지역 보정: ${escapeHtml(buffStatsText(zoneStats))}</span>
        <div class="choice-grid">${buttons}</div>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>서약 서고</h2>
    <p class="rpg-muted">완료한 장의 기록과 지금까지 왜 싸워왔는지 확인합니다.</p>
    <h2>장별 서사 연표 ${Math.min(state.questIndex + 1, QUESTS.length)}/${QUESTS.length}</h2>
    <div class="item-grid">${actTimelineCards}</div>
    <h2>영웅서기 장 완성 ${claimedActMasteryCount()}/${ACTS.length * ACT_MASTERY_STAGES.length}</h2>
    <div class="item-grid">${actMasteryCards}</div>
    <h2>기억 조각 ${collected.size}/${MEMORY_FRAGMENTS.length}</h2>
    <div class="item-grid">${memoryCards}</div>
    <h2>지역 탐색 ${discoveredSecretCount()}/${REGION_SECRETS.length}</h2>
    <div class="item-grid">${secretCards}</div>
    <h2>보물지도 ${claimedTreasureCount()}/${REGION_TREASURE_SITES.length}</h2>
    <div class="item-grid">${treasureCards}</div>
    <h2>네임드 강적 ${claimedNamedHuntCount()}/${REGIONAL_NAMED_HUNTS.length}</h2>
    <div class="item-grid">${namedCards}</div>
    <h2>지역 장비록 ${claimedArmoryRecordCount()}/${REGIONAL_ARMORY_RECORDS.length}</h2>
    <div class="item-grid">${armoryCards}</div>
    <h2>전술 교범 ${claimedTacticManualCount()}/${TACTIC_MANUALS.length}</h2>
    <div class="item-grid">${tacticCards}</div>
    <h2>서약 원정 ${claimedCampaignCount()}/${OATH_CAMPAIGNS.length}</h2>
    <div class="item-grid">${campaignCards}</div>
    <h2>야영지 ${claimedCampsiteCount()}/${REGIONAL_CAMPSITES.length}</h2>
    <div class="item-grid">${campCards}</div>
    <h2>지역 순찰 ${claimedPatrolOperationCount()}/${REGIONAL_PATROL_OPERATIONS.length}</h2>
    <div class="item-grid">${patrolCards}</div>
    <h2>서약 회상전 ${clearedEchoTrialCount()}/${ECHO_TRIALS.length}</h2>
    <div class="item-grid">${echoCards}</div>
    <h2>지역 안정도</h2>
    <div class="item-grid">${regionCards}</div>
    <h2>주민 감사장 ${claimedCommendationCount()}/${REGION_COMMENDATIONS.length}</h2>
    <div class="item-grid">${commendationCards}</div>
    <div class="lines">
      ${
        entries.length
          ? entries
              .map(
                (entry) =>
                  `<p><strong>${escapeHtml(entry.title)}</strong>${entry.time ? ` · ${escapeHtml(entry.time)}` : ""}<br>${escapeHtml(entry.text)}</p>`,
              )
              .join("")
          : "<p>아직 기록된 서약이 없습니다.</p>"
      }
    </div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function auditCard(title, stateText, detail, color = "#48a5ff") {
  return `<div class="item-card" style="border-color:${color}66">
    <strong style="color:${color}">${escapeHtml(title)}</strong>
    <span>${escapeHtml(stateText)}</span>
    <span class="rpg-muted">${escapeHtml(detail)}</span>
  </div>`;
}

function longPlayRouteCardsHtml() {
  const zone = currentZone();
  const quest = currentQuest();
  const zoneMetrics = zoneProgressMetrics(state.zone);
  const nextZoneMetric =
    zoneMetrics.find((metric) => metric.current < metric.total) ||
    zoneMetrics[0];
  const missingGear = regionMonsterGearIds(state.zone).filter(
    (id) => !gearCollectionIds().includes(id),
  );
  const huntPlan = activeHuntPlan();
  const echoReady = ECHO_TRIALS.find(
    (trial) =>
      echoTrialUnlocked(trial) && !clearedEchoTrialIds().includes(trial.id),
  );
  const namedReady = REGIONAL_NAMED_HUNTS.find((hunt) => {
    if (namedHuntClaimedIds().includes(hunt.id)) return false;
    return namedHuntProgress(hunt).ready;
  });
  const routes = [
    {
      title: "서사 회수 루트",
      stateText: quest ? `${quest.act}장 ${quest.title}` : "모든 메인 장 완료",
      detail:
        "메인 퀘스트를 밀고, 열린 지역에서 기억 조각, 연대기, 외전, 장별 서사 연표를 차례로 정리합니다.",
      color: zone.accent,
    },
    {
      title: "장비 파밍 루트",
      stateText: missingGear.length
        ? `${gearName(missingGear[0])}${missingGear.length > 1 ? ` 외 ${missingGear.length - 1}종` : ""}`
        : huntPlan
          ? `${huntPlan.enemy.name} ${huntPlan.progress}/${huntPlan.required}`
          : "현재 지역 고유 장비 확인 완료",
      detail:
        "사냥 계획을 켜고 도감의 고유 장비 확률을 확인한 뒤 장비록, 강화, 세트 효과, 분해 재료로 이어갑니다.",
      color: "#d08cff",
    },
    {
      title: "보스 준비 루트",
      stateText: namedReady
        ? `${namedHuntDisplayName(namedReady)} 준비 완료`
        : echoReady
          ? `${echoReady.tierName} 회상전 대기`
          : "야영/연금/각인/동료 보정 점검",
      detail:
        "야영과 연금 버프, 각인 슬롯, 동료, 성소 보정을 확인하고 회상전, 네임드 강적, 균열 수호자로 넘어갑니다.",
      color: "#ffba5a",
    },
    {
      title: "지역 안정화 루트",
      stateText: nextZoneMetric
        ? `${nextZoneMetric.label} ${Math.min(nextZoneMetric.current, nextZoneMetric.total)}/${nextZoneMetric.total}`
        : `${zone.name} 정리 완료`,
      detail:
        "의뢰, 수배, 순찰, 보물지도, 탐색 표식을 돌며 안정도와 주민 감사장 점수를 같이 올립니다.",
      color: "#53e2a8",
    },
  ];
  return routes
    .map((route) =>
      auditCard(route.title, route.stateText, route.detail, route.color),
    )
    .join("");
}

function openGoalAudit() {
  modalMode = "goalAudit";
  const gearIds = Object.keys(ITEMS).filter((id) => isGearItem(ITEMS[id]));
  const shopGearIds = [
    ...new Set(
      Object.values(SHOPS)
        .flat()
        .filter((id) => isGearItem(ITEMS[id])),
    ),
  ];
  const contentTotal =
    QUESTS.length +
    SIDE_STORIES.length +
    REGION_TRIALS.length +
    REGIONAL_CHRONICLES.length +
    REGION_RELICS.length +
    ECHO_TRIALS.length +
    ACTS.length * ACT_MASTERY_STAGES.length +
    REGIONAL_ARMORY_RECORDS.length +
    TACTIC_MANUALS.length +
    OATH_CAMPAIGNS.length +
    REGION_COMMENDATIONS.length +
    REGION_SECRETS.length +
    REGION_TREASURE_SITES.length +
    REGIONAL_NAMED_HUNTS.length +
    REGIONAL_CAMPSITES.length +
    REGIONAL_PATROL_OPERATIONS.length;
  const contentDone =
    Math.min(state.questIndex, QUESTS.length) +
    claimedSideStoryCount() +
    claimedRegionTrialCount() +
    claimedChronicleCount() +
    restoredRelicCount() +
    clearedEchoTrialCount() +
    claimedActMasteryCount() +
    claimedArmoryRecordCount() +
    claimedTacticManualCount() +
    claimedCampaignCount() +
    claimedCommendationCount() +
    discoveredSecretCount() +
    claimedTreasureCount() +
    claimedNamedHuntCount() +
    claimedCampsiteCount() +
    claimedPatrolOperationCount();
  const visualSystems = [
    "플레이어 장비 문양",
    "무기별 공격 궤적",
    "NPC 상태 말풍선",
    "몬스터 계열별 실루엣",
    "회상전/강적 오라",
    "전리품 미니맵 표식",
  ];
  const cards = [
    auditCard(
      "몬스터 겹침/전투 판정",
      `몸통 여유 ${PLAYER_ENEMY_BODY_PADDING}px · 접촉 공격 보정 적용`,
      "몬스터끼리는 분리하지 않고, 플레이어와 겹친 몬스터만 8방향 후보 위치로 밀어내며 거리 확보 이펙트를 표시합니다.",
      "#53e2a8",
    ),
    auditCard(
      "30시간 장기 플레이 조건",
      `${formatTime(state.playSeconds)} / ${formatTime(MIN_FINAL_PLAY_SECONDS)}`,
      "최종 장 보스는 30시간 기록과 주요 장 진행이 쌓여야 열립니다. 이 수치는 플레이 품질 검증을 대체하지 않고 조건 달성 여부만 보여줍니다.",
      "#f8f871",
    ),
    auditCard(
      "스토리/장기 콘텐츠 규모",
      `${ACTS.length}장 · ${QUESTS.length}개 메인 퀘스트 · 장기 항목 ${contentDone}/${contentTotal}`,
      "외전, 시험, 연대기, 유물, 회상전, 장 완성, 장비록, 전술, 원정, 감사장, 탐색, 보물, 강적, 야영, 순찰이 메인 진행과 연결됩니다.",
      "#48a5ff",
    ),
    auditCard(
      "장비 드롭/장착/상점",
      `장비 ${ownedGearCount()}/${gearIds.length}종 보유 · 상점 장비 ${shopGearIds.length}종`,
      "몬스터 고유 장비, 보스 보상, 상점 장비, 강화, 분해, 프리셋, 세트 효과, 장비 수집 보정과 가방 평가가 연결됩니다.",
      "#d08cff",
    ),
    auditCard(
      "인게임 UI/UX",
      "다음 행동 · 여정 현황 · 장별 서사 연표 · 상태 말풍선",
      "첫 사용자도 현재 목표, 장기 진행, NPC 역할, 장비 후보, 고유 장비 추적을 화면 안에서 확인할 수 있도록 정리했습니다.",
      "#ffba5a",
    ),
    auditCard(
      "시각 표현",
      `${visualSystems.length}개 핵심 표현 축 적용`,
      visualSystems.join(" · "),
      "#b7ecff",
    ),
    auditCard(
      "브라우저/EXE 폴백",
      "로컬 서버 저장 API + 직접 HTML localStorage 폴백",
      "EXE/로컬 서버에서는 사용자 데이터 폴더에 저장하고, 브라우저 HTML 직접 실행에서는 localStorage를 사용합니다.",
      "#a8bdd5",
    ),
  ].join("");
  ui.modal.innerHTML = `
    <h2>RPG 목표 달성 진단</h2>
    <p class="rpg-muted">이 화면은 현재 구현 근거를 빠르게 확인하기 위한 점검판입니다. 최종 complete 판단은 실제 플레이 흐름, 밸런스, 브라우저/EXE 표시 검증까지 마친 뒤에만 가능합니다.</p>
    <div class="item-grid">${cards}</div>
    <h2>추천 장기 루트</h2>
    <div class="item-grid">${longPlayRouteCardsHtml()}</div>
    <div class="lines">
      <p><strong>남은 검증 초점</strong><br>후반부 보상 속도, 장비 드롭 체감, 30시간 조건까지의 목표 다양성, 작은 화면에서 UI 겹침, EXE와 브라우저 간 저장/표시 차이를 더 확인해야 합니다.</p>
    </div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openCamps() {
  modalMode = "camps";
  const total = REGIONAL_CAMPSITES.length;
  const claimed = claimedCampsiteCount();
  const nearest = nearestCampsite();
  const cards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const camp = campsitesForZone(zoneId)[0];
      if (!camp) return "";
      const reward = campsiteReward(camp);
      const near = nearest?.id === camp.id && nearest.d < 118;
      const status = camp.claimed
        ? "휴식 완료"
        : state.zone === zoneId
          ? near
            ? "현재 위치에서 휴식 가능"
            : "필드와 미니맵의 모닥불 표식으로 이동"
          : "지역 이동 후 야영지 방문";
      return `<div class="item-card">
        <strong style="color:${camp.color}">${escapeHtml(camp.title)}</strong>
        <span>${escapeHtml(zone.subtitle)}</span>
        <span>${escapeHtml(camp.text)}</span>
        <span class="rpg-muted">상태: ${escapeHtml(status)} · 보상 ${escapeHtml(rewardText(reward))}</span>
        <span class="rpg-muted">휴식 효과: ${escapeHtml(buffStatsText(camp.stats))} · 15분 유지</span>
        <div class="choice-grid">
          <button type="button" data-travel="${zoneId}" ${state.zone === zoneId ? "disabled" : ""}>${state.zone === zoneId ? "현재 지역" : "이 지역으로 이동"}</button>
          <button type="button" data-camp-rest="${camp.id}" ${near && !camp.claimed ? "" : "disabled"}>${camp.claimed ? "휴식 완료" : near ? "지금 휴식" : "야영지 근처 필요"}</button>
        </div>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>지역 야영지 <button type="button" data-camp-help title="지역 야영지 사용법">?</button></h2>
    <p class="rpg-muted">해금된 지역마다 한 번씩 휴식할 수 있는 야영지가 있습니다. 필드와 미니맵의 모닥불 표식으로 이동해 Space/E를 누르면 체력과 MP를 회복하고, 지역별 야영 대화와 15분 전투 준비 효과를 얻습니다.</p>
    <p class="rpg-muted">휴식 ${claimed}/${total} · 야영 기록은 서고, 주민 감사장, 영웅서기 장 완성도, 전용 칭호 조건으로 누적됩니다.</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openCampHelp() {
  showDialogue("지역 야영지 사용법", [
    "각 지역에는 감시, 보급, 서약 성격을 가진 야영지가 하나씩 있습니다. 해금된 지역의 필드와 미니맵에 모닥불 표식으로 표시됩니다.",
    "야영지 가까이에서 Space/E를 누르면 한 번만 휴식할 수 있습니다. 휴식은 HP/MP를 회복하고 경험치, 골드, 재료, 명성, 동료 경험치, 지역 안정도와 서고 기록을 제공합니다.",
    "야영 효과는 15분 동안 유지되며 감시 야영지는 방어, 보급 야영지는 회복과 경험치, 서약 야영지는 서약 전술과 골드 보정을 제공합니다. 완료 기록은 주민 감사장과 영웅서기 장 완성도에도 반영됩니다.",
  ]);
}

function openPatrols() {
  modalMode = "patrols";
  const claimed = new Set(patrolClaimedIds());
  const cards = state.unlockedZones
    .filter((zoneId) => zoneMap[zoneId])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const operations = REGIONAL_PATROL_OPERATIONS.filter(
        (operation) => operation.zone === zoneId,
      );
      const operationHtml = operations
        .map((operation) => {
          const progress = patrolOperationProgress(operation);
          const done = claimed.has(operation.id);
          const reward = patrolOperationReward(operation);
          return `<div class="lines" style="margin-top:8px">
            <p><strong style="color:${operation.color}">${escapeHtml(operation.label)}</strong><br>${escapeHtml(operation.text)}<br><span class="rpg-muted">${escapeHtml(progress.primaryLabel)} ${progress.primary}/${progress.primaryRequired} · ${escapeHtml(progress.secondaryLabel)} ${progress.secondary}/${progress.secondaryRequired}</span><br><span class="rpg-muted">보상 ${escapeHtml(rewardText(reward))} · 작전 보정 ${escapeHtml(patrolStatsText(operation))}</span></p>
            <button type="button" data-patrol="${operation.id}" ${progress.ready && !done ? "" : "disabled"}>${done ? "작전 완료" : progress.ready ? "작전 보고" : "준비 중"}</button>
          </div>`;
        })
        .join("");
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 순찰 ${claimedPatrolOperationCount(zoneId)}/${operations.length}</strong>
        <span>${escapeHtml(zone.subtitle)}</span>
        ${operationHtml}
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>지역 순찰 작전 <button type="button" data-patrol-help title="지역 순찰 작전 사용법">?</button></h2>
    <p class="rpg-muted">해금된 지역마다 정찰, 보급, 수호 순찰을 진행합니다. 도감 처치, 기억/탐색, 채집/야영, 의뢰, 안정도, 수배, 균열, 시험, 강적 기록을 묶어 이전 지역을 다시 정리하는 장기 목표입니다.</p>
    <p class="rpg-muted">완료 ${claimedPatrolOperationCount()}/${REGIONAL_PATROL_OPERATIONS.length}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openPatrolHelp() {
  showDialogue("지역 순찰 작전 사용법", [
    "순찰 작전은 지역별 정찰, 보급, 수호 3종으로 구성됩니다. 새 몬스터만 반복해서 잡는 목표가 아니라 도감 처치, 기억 조각, 탐색 표식, 야영, 채집, 의뢰, 수배, 균열, 시험, 강적 기록을 함께 요구합니다.",
    "정찰 순찰은 지역 도감 처치와 기억/탐색 기록을 묶습니다. 보급 순찰은 채집, 야영, 지역 의뢰를 연결합니다. 수호 순찰은 안정도와 수배, 균열, 시험, 강적 기록을 확인합니다.",
    "완료하면 경험치, 골드, 재료, 명성, 지역 안정도, 서고 기록, 주민 감사장 점수, 영웅서기 장 완성도 조건과 전용 칭호 진행도가 누적됩니다.",
  ]);
}

function openTreasures() {
  modalMode = "treasures";
  const total = REGION_TREASURE_SITES.length;
  const claimed = claimedTreasureCount();
  const cards = state.unlockedZones
    .filter((id) => zoneMap[id])
    .map((zoneId) => {
      const zone = zoneMap[zoneId];
      const fragments = treasureFragmentCount(zoneId);
      const sites = treasureSitesForZone(zoneId)
        .map((site) => {
          const reward = treasureReward(site);
          const status = site.claimed
            ? "발굴 완료"
            : site.ready
              ? state.zone === zoneId
                ? "필드에 위치 표시"
                : "지역 이동 후 발굴"
              : `지도 조각 ${fragments}/${site.required}`;
          return `<p><strong style="color:${site.color}">${escapeHtml(site.title)}</strong><br>${escapeHtml(site.clue)}<br><span class="rpg-muted">${escapeHtml(status)} · 보상 ${escapeHtml(rewardText(reward))}</span></p>`;
        })
        .join("");
      return `<div class="item-card">
        <strong>${escapeHtml(zone.name)} 보물지도 ${claimedTreasureCount(zoneId)}/${TREASURE_SITE_TEMPLATES.length}</strong>
        <span>${escapeHtml(zone.subtitle)}</span>
        <span class="rpg-muted">지도 조각 ${fragments}개 · 이 지역 몬스터, 정예, 보스에게서 낮은 확률로 얻습니다.</span>
        <div class="lines">${sites}</div>
        <button type="button" data-travel="${zoneId}" ${state.zone === zoneId ? "disabled" : ""}>${state.zone === zoneId ? "현재 지역" : "이 지역으로 이동"}</button>
      </div>`;
    })
    .join("");
  ui.modal.innerHTML = `
    <h2>보물지도 <button type="button" data-treasure-help title="보물지도 사용법">?</button></h2>
    <p class="rpg-muted">지역 몬스터가 낮은 확률로 떨어뜨리는 지도 조각을 모으면 필드와 미니맵에 발굴 위치가 나타납니다. 가까이 가서 Space/E로 발굴하면 장비, 재료, 서고 기록, 지역 안정도를 얻습니다.</p>
    <p class="rpg-muted">발굴 ${claimed}/${total} · 보유 지도 조각 ${totalTreasureFragments()}</p>
    <div class="item-grid">${cards}</div>
    <div class="choice-grid"><button type="button" data-close>닫기</button></div>`;
  ui.modalWrap.classList.add("show");
}

function openTreasureHelp() {
  showDialogue("보물지도 사용법", [
    "몬스터, 정예, 보스를 처치하면 지역별 지도 조각을 낮은 확률로 얻습니다. 보스와 정예는 조금 더 높은 확률을 가집니다.",
    "지도 조각이 충분하면 해당 지역 필드와 미니맵에 낡은 지도함, 묻힌 장비고, 비밀 서고문이 표시됩니다.",
    "발굴 위치에 가까이 가서 Space/E를 누르면 보상과 서고 기록을 얻고, 주민 감사장과 영웅서기 장 완성도 조건에도 반영됩니다.",
  ]);
}

function addStatPoint(stat) {
  const player = state.player;
  if ((player.statPoints || 0) <= 0) return;
  player.baseStats[stat] = (player.baseStats[stat] || 0) + 1;
  player.statPoints -= 1;
  if (stat === "vit") {
    player.maxHp += 18;
    player.hp = Math.min(player.maxHp, player.hp + 18);
  }
  if (stat === "wis") {
    player.maxMp += 10;
    player.mp = Math.min(player.maxMp, player.mp + 10);
  }
  toast("성장 포인트를 투자했습니다.");
  openStats();
}

function upgradeSkill() {
  const player = state.player;
  if ((player.skillPoints || 0) <= 0) return;
  player.skillPoints -= 1;
  player.skillRank = (player.skillRank || 0) + 1;
  toast("서약기가 강화되었습니다.");
  openStats();
}

function openHelp() {
  showDialogue("사용 방법", [
    "서약의 연대기는 소켓을 사용하지 않는 혼자하기 액션 RPG입니다.",
    "좌측 상태 패널, 우측 정보 패널, 하단 조작 패널은 각 패널의 접기 버튼으로 접었다가 다시 펼 수 있습니다. 접힘 상태는 브라우저와 EXE 실행 환경 모두에서 다음 실행까지 유지됩니다.",
    "우측 정보 패널의 다음 행동 영역은 가까운 상호작용, 메인 목표, 체력 경고, 성장 포인트, 장비/각인 빈 슬롯, 보스전 음식 준비, 착용 대비 좋은 장비 후보, 현재 지역 미획득 고유 장비, 완료 가능한 전술/장비록/원정/순찰 같은 항목을 우선순위로 보여줍니다. 여정 현황 영역은 메인 서사, 30시간 최종 장 조건, 현재 지역 기록, 장비 수집, 장기 기록 진행도를 막대로 요약하고 관련 메뉴를 바로 엽니다.",
    "진단 버튼은 현재 구현 근거를 점검하는 화면입니다. 몬스터 겹침 보정, 30시간 조건, 스토리/장기 콘텐츠 규모, 장비 드롭/상점/장착, 인게임 UI/UX, 시각 표현, 브라우저/EXE 저장 폴백을 한곳에서 확인할 수 있고, 추천 장기 루트에서 서사 회수, 장비 파밍, 보스 준비, 지역 안정화 방향을 고를 수 있습니다.",
    "WASD/방향키로 이동하고 J로 공격합니다. NPC 가까이에서는 Space 또는 E로 말풍선 대화를 진행하고, K/2/3/4는 서약 전술, O는 동료, Shift는 짧은 회피 대시입니다.",
    "퀘스트에는 왜 해야 하는지와 예상 보상이 표시됩니다. 화면의 방향선과 미니맵을 보고 NPC, 수집품, 보스 위치로 이동하세요.",
    "결의 버튼에서는 완료한 장마다 수호/진실/개척 중 하나를 선택합니다. 선택은 되돌릴 수 없고 서고 기록, 지역 안정도, 영구 보정, 칭호 조건으로 남아 장기 진행의 방향을 만듭니다.",
    "외전 버튼에서는 지역별 후일담을 확인합니다. 주민 인연, 보급 준비, 도감 전투, 기억/연대기/균열 기록을 엮어 메인 장 이후에도 지역별 이야기를 이어갑니다.",
    "시험 버튼에서는 해금된 지역마다 수호/보급/기록 시험을 진행합니다. 안정도, 토벌, 채집, 기억, 연대기, 외전, 균열 기록을 요구하므로 이전 지역에도 다시 돌아갈 이유가 생깁니다.",
    "상점에서 물약과 장비를 구매하고, 보스 보상으로 얻은 무기/방어구/부적을 가방에서 바꿔 착용하세요. 성장 메뉴에서 레벨업 포인트를 힘/체력/지혜/민첩과 서약기에 투자할 수 있고, 서약기 레벨이 오르면 별빛 투창, 수호 결계, 균열 폭쇄가 차례로 열립니다.",
    "가방의 장비 프리셋은 현재 착용 중인 무기/방어구/부적 조합을 사냥, 수호, 탐험 슬롯에 저장합니다. 보스전이나 파밍 전에 저장한 프리셋을 눌러 빠르게 장비 구성을 바꿀 수 있습니다.",
    "가방의 분해 버튼은 착용 중인 마지막 장비를 제외한 장비를 강화 재료와 골드로 되돌립니다. 중복 드롭은 보관하거나 분해해 다음 강화와 제작 준비에 사용할 수 있습니다.",
    "동료 메뉴에서는 이야기 진행에 따라 합류한 서약 동료를 선택합니다. 동료는 전투 중 직접 따라다니며 공격, 회복, 보상 보정 같은 역할을 수행하고 동행 중 숙련도가 오릅니다.",
    "동료 메뉴의 임무는 각 동료별 3단계 장기 목표입니다. 기억, 수배, 채집, 장비, 균열, 외전 같은 기존 콘텐츠를 동료 서사와 묶고, 완료하면 해당 동료의 동행 보정이 강화됩니다.",
    "인연 메뉴는 X 키로 열 수 있습니다. 해금된 지역 NPC에게 몬스터 재료와 골드를 선물하면 사이드 스토리가 서고에 남고, 지역별 신뢰 보정이 전투와 보상에 누적됩니다.",
    "성소 메뉴에서는 몬스터가 떨어뜨린 강화 재료와 골드를 사용해 기록관, 대장간, 병영, 약초원, 균열 관측문, 새벽 제단을 재건합니다. 재건 보정은 경험치, 골드, 드롭률, 회복, 전투 능력에 누적 적용됩니다.",
    "칭호 메뉴에서는 메인 진행, 도감, 균열, 성소, 동료, 장비 수집 같은 장기 목표로 열린 칭호를 장착합니다. 칭호 하나가 전투와 보상 보정을 제공합니다.",
    "각 지역에는 푸른 기억 조각이 2개씩 숨겨져 있습니다. 가까이 가서 Space/E로 조사하면 서고에 지역 이야기가 기록되고, 누적 수집 보상과 기억 관련 칭호가 열립니다.",
    "필드의 지역 탐색 표식은 전망대, 숨은 보급함, 영웅 비문입니다. 가까이 가서 Space/E로 조사하면 보상과 서고 기록을 얻고 주민 감사장 점수도 올라갑니다.",
    "보물 버튼에서는 지역별 보물지도 진행도를 확인합니다. 몬스터가 낮은 확률로 떨어뜨리는 지도 조각을 모으면 필드와 미니맵에 발굴 위치가 나타나고, Space/E로 발굴해 장비, 재료, 서고 기록, 지역 안정도를 얻습니다.",
    "야영 버튼에서는 지역별 야영지 상태를 확인합니다. 필드와 미니맵의 모닥불 표식으로 이동해 Space/E로 휴식하면 체력/MP 회복, 야영 대화, 재료 보상, 15분 전투 준비 효과, 서고 기록과 지역 안정도를 얻습니다.",
    "순찰 버튼에서는 지역별 정찰/보급/수호 작전을 확인합니다. 도감 처치, 기억/탐색, 채집/야영, 의뢰, 안정도, 수배, 균열, 시험, 강적 기록을 묶어 이전 지역을 다시 정리하는 장기 목표입니다.",
    "지역 연대기 메뉴는 V 키로 열 수 있습니다. 지역마다 기억 회수, 주민 의뢰, 균열 기록, 안정화 목표가 따로 있어 메인 퀘스트가 지나간 지역도 탐색, 의뢰, 던전, 안정도 회복을 이어갈 이유가 생깁니다.",
    "유물 메뉴에서는 지역별 기억 성물, 수호 표장, 균열 성핵을 복원합니다. 기억 조각, 안정도, 외전, 시험, 의뢰, 연대기, 균열, 수배 기록과 재료를 함께 요구하며, 복원한 유물은 영구 보정과 서고 기록으로 남고 현재 지역 필드와 미니맵에도 표식으로 나타납니다.",
    "모든 몬스터는 자신만의 고유 장비를 낮은 확률로 떨어뜨립니다. 일반 사냥 중에는 희귀 장비를, 보스전에서는 더 높은 확률로 영웅/전설 장비를 노릴 수 있습니다.",
    "일부 몬스터는 철갑, 흡혈, 폭풍, 균열, 황금 정예 속성을 달고 등장합니다. 정예는 전투 패턴과 능력치가 달라지고 경험치, 골드, 재료, 장비 드롭 기대값이 더 좋습니다.",
    "강화 메뉴에서는 몬스터가 떨어뜨린 서약 강철, 수호 실타래, 별가루, 심연 핵, 새벽 프리즘으로 장비를 +10까지 올립니다.",
    "공방 메뉴는 C 키로 열 수 있습니다. 몬스터 재료, 지역 안정도, 기억 조각, 지역 연대기, 성소 재건, 균열 기록을 조건으로 전용 장비와 보급품을 제작합니다.",
    "필드의 약초 군락, 광물 더미, 유적 화초는 가까이 가서 Space/E로 채집합니다. 채집 재료는 Z 키의 연금과 야영식 메뉴에서 전투 준비용 음식과 영약으로 바꿀 수 있습니다.",
    "연금 음식과 영약은 일정 시간 공격, 방어, 서약 전술, 드롭률, 경험치 같은 보정을 제공합니다. 같은 음식 효과는 새로 사용한 것으로 갱신됩니다.",
    "착용 중인 무기, 방어구, 부적은 몬스터를 처치할 때마다 숙련 경험을 얻습니다. 숙련 레벨은 장비 능력치에 더해지고, 오래 사용한 장비는 관련 칭호도 열어 줍니다.",
    "보유한 장비 종류가 늘어나면 장비 수집 보정이 전역으로 누적됩니다. 희귀도 높은 장비를 많이 모으면 경험치, 골드, 장비 드롭률과 전투 보정이 조금씩 올라 장기 파밍 목표가 됩니다.",
    "장비록 버튼에서는 지역별 몬스터 고유 장비 표본과 전장 운용 기록을 등록합니다. 고유 장비를 모으고 직접 사용하거나 강화하면 경험치, 드롭률, 공격, 방어, 피해 감소 보정이 누적됩니다.",
    "원정 버튼에서는 완료한 장을 보급 원정, 강습 원정, 서사 원정으로 다시 정리합니다. 야영, 순찰, 강적, 회상전, 장비록, 유물, 감사장, 균열 기록이 후반 장기 목표로 연결됩니다.",
    "전술 버튼에서는 지역별 검격/수호/서약 교범을 정리합니다. 도감 처치, 장비록, 안정도, 순찰/야영, 시험, 연대기, 유물, 외전, 회상전, 원정 기록을 조합해 기본 공격, 방어, 회복, 서약 전술 보정을 누적합니다.",
    "같은 계열 장비 2개 이상을 착용하면 장비 세트 효과가 열립니다. 세트는 공격, 방어, 서약기 운용, 보상 획득률을 바꾸며 활성화된 세트는 가방과 HUD에 표시됩니다.",
    "각인 메뉴에서는 장비와 별개로 몬스터별 희귀 각인이나 상점 각인을 최대 3개까지 장착합니다. Y 키로 열 수 있고, 메인 퀘스트 진행에 따라 2번째와 3번째 슬롯이 열립니다. 각인은 기본 공격, 방어, 회복, 드롭률, 서약 전술 피해처럼 빌드 방향을 보완합니다.",
    "필드에 오래 머무르면 지역 돌발 사건이 발생합니다. 정예 추적과 균열 잔재는 표식 몬스터를 처치하고, 유실 보급품과 서약 성역은 표식 위치에서 Space/E로 조사해 보상을 얻습니다.",
    "메인 퀘스트, 의뢰, 돌발 사건, 균열 던전을 완료하면 지역 안정도가 오릅니다. 안정도가 쌓인 지역에서는 전투 보정과 보상 보너스가 생기고, 서고에서 단계 보상을 받을 수 있습니다.",
    "회상전 버튼에서는 완료한 장의 보스전을 기억/맹세/균열 3단계로 다시 도전합니다. 회상전은 메인 퀘스트를 다시 진행하지 않으며, 장비 강화, 각인, 음식, 성소, 동료 보정을 준비해 보상과 칭호, 서고 기록을 얻는 전투 콘텐츠입니다.",
    "서고의 주민 감사장은 안정도, NPC 인연, 외전, 시험, 의뢰, 수배, 도감, 채집, 탐색, 보물, 강적, 야영, 순찰, 장비록, 원정, 연대기, 유물, 균열 기록을 합산한 지역별 장기 목표입니다. 감사장을 받으면 해당 지역 전투 보정과 상점 할인이 열립니다.",
    "서고의 장별 서사 연표는 각 장의 제목, 핵심 수집품, 이야기 문장, 남은 기록을 한눈에 보여 주고 지역 이동 버튼을 제공합니다. 영웅서기 장 완성도는 완료한 메인 장마다 결의, 기억, 탐색, 보물, 강적, 야영, 순찰, 장비록, 외전, 시험, 연대기, 유물, 회상전, 감사장, 의뢰, 수배, 균열, 도감 기록을 한 장으로 묶습니다. 장의 기록, 전선 정리, 영웅서기 주석 보상을 받으며 이전 지역을 다시 찾는 장기 목표로 활용하세요.",
    "의뢰 메뉴는 지역별 반복 토벌 계약을 제공하고, 현상수배 메뉴는 F 키로 열어 지역별 위험 표적을 추적합니다. 도감 메뉴는 몬스터 처치 누적 보상과 고유 드롭 정보를 보여줍니다.",
    "계획 버튼에서는 도감 연구, 고유 장비 파밍, 지역 안정화 중 지금 집중할 사냥 목표를 하나 선택합니다. 활성 계획은 사이드 패널에 표시되고, 표적 몬스터에는 계획 표식이 붙으며 계획 종류에 따라 경험치, 골드, 장비/각인/재료 드롭 기대값이 달라집니다.",
    "강적 버튼에서는 지역별 네임드 강적을 확인합니다. 지역 처치 기록과 보물지도 조각 조건을 채우고 토벌을 시작하면 해당 지역에 강한 보스가 등장하며, 완료 시 장비/재료 보상과 서고 기록, 지역 안정도, 장 완성도 조건이 쌓입니다.",
    "도감의 생태 연구는 몬스터별 조우, 습성, 약점, 전리품 흔적을 단계별로 기록합니다. 연구가 쌓인 몬스터에게는 피해, 받는 피해, 고유 장비/각인 기대값, 보상 보정이 적용됩니다. 각 몬스터의 고유 장비는 획득/미획득 상태와 일반/보스 드롭 기대 확률까지 함께 표시됩니다.",
    "전문화 메뉴에서는 검격/수호/서약 빌드를 골라 기본 공격, 생존력, 서약기 운용을 다르게 성장시킬 수 있습니다.",
    "던전 메뉴의 균열 탐험은 해금된 지역마다 여러 층을 돌파하는 후반 콘텐츠입니다. 층마다 토벌 목표와 수호자 보스가 있고, 강화 재료와 명성을 안정적으로 얻습니다.",
    "균열 층 안의 보급함, 성소, 기록, 봉인석은 가까이 가서 Space/E로 조사합니다. 보급함은 재료와 골드, 성소는 회복과 보호막, 기록은 경험치와 여정 기록, 봉인석은 수호자 소환 진행도를 줍니다.",
    "강한 몬스터와 보스는 장판, 직선 광선, 투사체 같은 예고 공격을 사용합니다. 바닥 표시가 진해지기 전에 회피하거나 이동해 피해를 줄이세요.",
    "몬스터가 플레이어와 겹치면 8방향 후보 위치로 몸통 밖에 자동 분리되고 `거리 확보` 표시와 초록 분리 링이 잠깐 나타납니다. 초근접 상태의 기본 공격과 서약 전술은 방향 계산 흔들림 때문에 빗나가지 않도록 접촉 판정으로 처리됩니다.",
    "플레이 화면에서는 플레이어 이동 잔상과 장비 희귀도 문양, 복원 유물 오라, 무기별 공격 궤적, 어깨/발걸음 자세, 몬스터 계열별 실루엣, 몸통 명암, 팔다리 움직임, 이동 잔상, 공격 무기 표식, 회상전 보스 아우라, 생태 연구 분석 링과 약점 표식, 사냥 계획 표식, 초근접 분리 링, NPC 얼굴 방향, 발걸음, 손짓, 상태 말풍선, 역할 복장과 상호작용 아이콘, 동료 숙련 문양, 장비 색상, 각인/부적/연금 버프 오라가 함께 표시되므로 적과 보상을 화면에서 구분할 수 있습니다. 장비/각인/퀘스트 아이템 같은 주요 드롭은 미니맵에 별도 표식으로 표시되고, 장비 획득 시 착용 대비 평가가 즉시 안내됩니다.",
    "서고에는 완료한 장의 기록이 쌓여 다음에 이어 할 때도 이야기의 목적을 다시 확인할 수 있습니다.",
    "EXE 또는 로컬 서버에서 실행하면 저장 파일은 사용자 데이터 폴더의 Good_ETC/saves/rpg_save.json에 저장됩니다. 파일로 직접 열면 브라우저 localStorage에 저장됩니다.",
    `최종 장은 ${formatTime(MIN_FINAL_PLAY_SECONDS)} 이상의 플레이 기록과 모든 주요 장 완료를 요구하므로, 단순 반복보다 지역 해금·장비 수집·보스전 준비를 이어가는 장기 플레이를 전제로 합니다.`,
  ]);
}

function showDialogue(
  title,
  lines,
  choices = [{ label: "닫기", action: closeModal }],
) {
  modalMode = "dialogue";
  ui.modal.innerHTML = `
    <h2>${escapeHtml(title)}</h2>
    <div class="lines">${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}</div>
    <div class="choice-grid">
      ${choices.map((choice, index) => `<button type="button" class="${choice.primary ? "primary" : ""}" data-choice="${index}">${escapeHtml(choice.label)}</button>`).join("")}
    </div>`;
  ui.modalWrap.classList.add("show");
  ui.modal._choices = choices;
}

function closeModal() {
  modalMode = "";
  ui.modalWrap.classList.remove("show");
  ui.modal.innerHTML = "";
  ui.modal._choices = null;
}

function buyItem(id) {
  const item = ITEMS[id];
  if (!item) return;
  const price = shopItemPrice(item);
  if (state.player.gold < price) return toast("골드가 부족합니다.");
  state.player.gold -= price;
  state.player.inventory[id] = Math.max(
    state.player.inventory[id] || 0,
    ["weapon", "armor", "charm"].includes(item.type)
      ? 1
      : (state.player.inventory[id] || 0) + 1,
  );
  if (["weapon", "armor", "charm"].includes(item.type)) equipItem(id);
  syncTitleUnlocks(true);
  toast(`${item.name}을 구매했습니다.`);
  openShop(nearestNpc() || { name: "상점", shop: "apothecary" });
}

function equipItem(id) {
  const item = ITEMS[id];
  if (!item || !["weapon", "armor", "charm"].includes(item.type)) return;
  state.player.equipment[item.type] = id;
  toast(`${item.name} 착용`);
  if (modalMode === "inventory") openInventory();
}

function saveGearLoadout(index) {
  const loadouts = gearLoadouts();
  const slot = loadouts[Number(index)];
  if (!slot) return;
  slot.equipment = cleanGearEquipment(state.player.equipment || {});
  toast(`${slot.name} 프리셋을 현재 장비로 저장했습니다.`);
  saveGame(false);
  if (modalMode === "inventory") openInventory();
}

function applyGearLoadout(index) {
  const loadouts = gearLoadouts();
  const slot = loadouts[Number(index)];
  if (!slot) return;
  const requested = cleanGearEquipment(slot.equipment || {});
  const valid = cleanGearEquipment(requested, true);
  const requestedIds = Object.values(requested).filter(Boolean);
  const validIds = Object.values(valid).filter(Boolean);
  if (!requestedIds.length) return toast("저장된 장비가 없는 프리셋입니다.");
  if (!validIds.length)
    return toast("프리셋 장비가 현재 가방에 없어 착용할 수 없습니다.");
  state.player.equipment = { ...state.player.equipment, ...valid };
  toast(
    validIds.length === requestedIds.length
      ? `${slot.name} 프리셋을 착용했습니다.`
      : `${slot.name} 프리셋 일부 장비가 가방에 없어 제외했습니다.`,
  );
  syncTitleUnlocks(true);
  saveGame(false);
  if (modalMode === "inventory") openInventory();
}

function clearGearLoadout(index) {
  const loadouts = gearLoadouts();
  const slot = loadouts[Number(index)];
  if (!slot) return;
  slot.equipment = { weapon: "", armor: "", charm: "" };
  toast(`${slot.name} 프리셋을 비웠습니다.`);
  saveGame(false);
  if (modalMode === "inventory") openInventory();
}

function salvageGearItem(id) {
  const item = ITEMS[id];
  if (!isGearItem(item)) return;
  if (salvageableGearCount(id) <= 0)
    return toast("착용 중인 마지막 장비는 분해할 수 없습니다.");
  const reward = gearSalvageReward(id);
  state.player.inventory[id] -= 1;
  if (state.player.inventory[id] <= 0) delete state.player.inventory[id];
  state.player.inventory[reward.material] =
    (state.player.inventory[reward.material] || 0) + reward.count;
  state.player.gold += reward.gold;
  state.player.salvagedGear = salvagedGearCount() + 1;
  showEffect(
    state.player.x,
    state.player.y - 78,
    `${item.name} 분해`,
    rarityInfo(item).color,
  );
  toast(
    `${item.name} 분해: ${ITEMS[reward.material]?.name || reward.material} x${reward.count}, ${reward.gold}G`,
  );
  syncTitleUnlocks(true);
  saveGame(false);
  if (modalMode === "inventory") openInventory();
}

function useItem(id) {
  const item = ITEMS[id];
  if (!item || (state.player.inventory[id] || 0) <= 0) return;
  if (item.type === "material")
    return toast("재료는 강화, 성소 재건, 공방, 연금 메뉴에서 사용합니다.");
  const player = state.player;
  const healingScale =
    1 +
    itemBonus("healingPower") +
    gearCollectionBonus("healingPower") +
    runeBonus("healingPower") +
    buffBonus("healingPower") +
    npcBondBonus("healingPower") +
    sanctuaryBonus("healingPower") +
    decisionBonus("healingPower") +
    trialBonus("healingPower") +
    patrolBonus("healingPower") +
    armoryBonus("healingPower") +
    campaignBonus("healingPower") +
    tacticManualBonus("healingPower") +
    commendationBonus("healingPower") +
    titleBonus("healingPower");
  if (item.heal)
    player.hp = Math.min(
      player.maxHp,
      player.hp + Math.round(item.heal * healingScale),
    );
  if (item.mana)
    player.mp = Math.min(
      player.maxMp,
      player.mp + Math.round(item.mana * healingScale),
    );
  if (item.type === "buff") {
    player.hp = Math.min(
      player.maxHp,
      player.hp + Math.round(180 * healingScale),
    );
    player.mp = Math.min(
      player.maxMp,
      player.mp + Math.round(120 * healingScale),
    );
    player.invuln = Math.max(player.invuln, 2.5);
  }
  if (item.buff) applyConsumableBuff(id, item);
  player.inventory[id] -= 1;
  toast(`${item.name} 사용`);
  if (modalMode === "inventory") openInventory();
  if (modalMode === "alchemy") openAlchemy();
}

function applyConsumableBuff(id, item) {
  const buff = item.buff || {};
  if (!buff.stats) return;
  const ttl = clamp(Number(buff.duration) || 300, 30, 1800);
  state.player.activeBuffs = activeBuffs().filter((entry) => entry.id !== id);
  state.player.activeBuffs.push({
    id,
    name: item.name,
    color: rarityInfo(item).color,
    ttl,
    stats: { ...buff.stats },
  });
  showEffect(
    state.player.x,
    state.player.y - 76,
    `${item.name} 효과`,
    rarityInfo(item).color,
  );
}

function activeBuffs() {
  state.player.activeBuffs = Array.isArray(state.player.activeBuffs)
    ? state.player.activeBuffs
        .filter((buff) => buff?.ttl > 0)
        .map((buff) => ({
          ...buff,
          stats: buff.stats && typeof buff.stats === "object" ? buff.stats : {},
        }))
    : [];
  return state.player.activeBuffs;
}

function updateBuffs(dt) {
  state.player.activeBuffs = activeBuffs()
    .map((buff) => ({ ...buff, ttl: Math.max(0, (buff.ttl || 0) - dt) }))
    .filter((buff) => buff.ttl > 0);
}

function buffBonus(field) {
  return activeBuffs().reduce(
    (sum, buff) => sum + (Number(buff.stats?.[field]) || 0),
    0,
  );
}

function patrolBonus(field) {
  const claimed = new Set(patrolClaimedIds());
  return REGIONAL_PATROL_OPERATIONS.reduce(
    (sum, operation) =>
      sum +
      (claimed.has(operation.id) ? Number(operation.stats?.[field]) || 0 : 0),
    0,
  );
}

function buffStatsText(stats = {}) {
  const parts = Object.entries(stats)
    .map(([field, value]) => statLabel(field, Number(value) || 0))
    .filter(Boolean);
  return parts.join(" · ") || "효과 없음";
}

function statValue(stat) {
  return (
    (state.player.baseStats?.[stat] || 0) +
    itemBonus(stat) +
    gearCollectionBonus(stat) +
    setBonus(stat) +
    runeBonus(stat) +
    buffBonus(stat) +
    companionBonus(stat) +
    npcBondBonus(stat) +
    sanctuaryBonus(stat) +
    decisionBonus(stat) +
    trialBonus(stat) +
    patrolBonus(stat) +
    armoryBonus(stat) +
    campaignBonus(stat) +
    tacticManualBonus(stat) +
    relicBonus(stat) +
    commendationBonus(stat) +
    titleBonus(stat)
  );
}

function specializationRank(id) {
  return Math.max(0, state.player.specializations?.[id] || 0);
}

function activeEquipmentSets() {
  const equipped = new Set(
    Object.values(state.player.equipment || {}).filter(Boolean),
  );
  return EQUIPMENT_SETS.map((set) => {
    const count = set.items.filter((id) => equipped.has(id)).length;
    const activeBonuses = set.bonuses.filter((bonus) => count >= bonus.count);
    return { ...set, count, activeBonuses };
  }).filter((set) => set.count > 0);
}

function activeSetBonuses() {
  return activeEquipmentSets().flatMap((set) =>
    set.activeBonuses.map((bonus) => ({ ...bonus, set })),
  );
}

function setBonus(field) {
  return activeSetBonuses().reduce(
    (sum, bonus) => sum + (bonus.stats?.[field] || 0),
    0,
  );
}

function gearSetForItem(id) {
  return EQUIPMENT_SETS.find((set) => set.items.includes(id)) || null;
}

function setBonusSummaryHtml() {
  const sets = activeEquipmentSets().filter((set) => set.count >= 2);
  if (!sets.length)
    return '<p class="rpg-muted">장비 세트 효과: 같은 계열 장비 2개 이상을 착용하면 활성화됩니다.</p>';
  return `<div class="lines">${sets
    .map((set) => {
      const bonuses = set.activeBonuses
        .map((bonus) => `${bonus.count}세트: ${bonus.text}`)
        .join(" / ");
      return `<p><strong style="color:${set.color}">${escapeHtml(set.name)} ${set.count}개</strong><br>${escapeHtml(bonuses)}</p>`;
    })
    .join("")}</div>`;
}

function gearTypeLabel(type) {
  return { weapon: "무기", armor: "방어구", charm: "부적" }[type] || type;
}

function gearName(id) {
  return id && ITEMS[id] ? ITEMS[id].name : "미지정";
}

function gearScore(id) {
  const item = ITEMS[id];
  if (!isGearItem(item)) return 0;
  const rarityBase = { common: 0, rare: 8, epic: 20, legend: 38 }[
    item.rarity || "common"
  ];
  const weights = {
    atk: 2.4,
    def: 2.2,
    str: 5,
    vit: 4.8,
    wis: 4.6,
    agi: 4.6,
    basicDamage: 125,
    skillDamage: 125,
    damageReduce: 150,
    healingPower: 95,
    mpRegen: 10,
    dropChance: 210,
    xpGain: 52,
    goldGain: 52,
    skillCost: 7,
    skillCd: 16,
  };
  const statScore = Object.entries(weights).reduce(
    (sum, [field, weight]) =>
      sum +
      ((Number(item[field]) || 0) +
        enhancementBonus(id, field) +
        gearMasteryBonus(id, field)) *
        weight,
    0,
  );
  const set = gearSetForItem(id) ? 5 : 0;
  return Math.round((rarityBase + statScore + set) * 10) / 10;
}

function gearComparison(id) {
  const item = ITEMS[id];
  if (!isGearItem(item)) return null;
  const currentId = state.player.equipment?.[item.type] || "";
  const score = gearScore(id);
  const currentScore = currentId ? gearScore(currentId) : 0;
  return {
    id,
    item,
    type: item.type,
    score,
    currentId,
    currentScore,
    delta: Math.round((score - currentScore) * 10) / 10,
  };
}

function gearComparisonText(id) {
  const comparison = gearComparison(id);
  if (!comparison) return "";
  const slot = gearTypeLabel(comparison.type);
  if (comparison.currentId === id)
    return `장비 평가 ${comparison.score} · ${slot} 현재 착용 중`;
  if (!comparison.currentId)
    return `장비 평가 ${comparison.score} · ${slot} 빈 슬롯 대비 추천`;
  const sign = comparison.delta > 0 ? "+" : "";
  const label =
    comparison.delta > 6
      ? "추천"
      : comparison.delta > 0
        ? "소폭 상승"
        : comparison.delta === 0
          ? "동급"
          : "현재 착용 장비가 우세";
  return `장비 평가 ${comparison.score} · ${slot} 착용 대비 ${sign}${comparison.delta} (${label})`;
}

function bestGearUpgradeCandidates(limit = 3) {
  return Object.entries(state.player.inventory || {})
    .filter(([id, count]) => count > 0 && isGearItem(ITEMS[id]))
    .map(([id]) => gearComparison(id))
    .filter(
      (comparison) =>
        comparison &&
        comparison.currentId !== comparison.id &&
        comparison.delta > 6,
    )
    .sort((a, b) => b.delta - a.delta || b.score - a.score)
    .slice(0, limit);
}

function gearLoadoutSummaryHtml() {
  return `<div class="item-grid">${gearLoadouts()
    .map((entry, index) => {
      const spec = GEAR_LOADOUT_SLOTS[index] || {};
      const equipment = cleanGearEquipment(entry.equipment || {});
      const ids = Object.values(equipment).filter(Boolean);
      const missing = ids.filter((id) => !gearItemAvailable(id));
      const summary = Object.entries(equipment)
        .map(([type, id]) => {
          const missingText =
            id && !gearItemAvailable(id) ? " (가방 없음)" : "";
          return `${gearTypeLabel(type)}: ${gearName(id)}${missingText}`;
        })
        .join("<br>");
      return `<div class="item-card">
        <strong>${escapeHtml(entry.name || spec.name || "프리셋")}</strong>
        <span>${escapeHtml(spec.desc || "현재 장비 구성을 저장합니다.")}</span>
        <span class="rpg-muted">${summary}</span>
        <button type="button" data-loadout-apply="${index}" ${ids.length && !missing.length ? "" : "disabled"}>착용</button>
        <button type="button" data-loadout-save="${index}">현재 장비 저장</button>
        <button type="button" data-loadout-clear="${index}" ${ids.length ? "" : "disabled"}>비우기</button>
      </div>`;
    })
    .join("")}</div>`;
}

function gearCollectionStatsText() {
  return [
    "atk",
    "def",
    "str",
    "vit",
    "wis",
    "agi",
    "xpGain",
    "goldGain",
    "dropChance",
    "skillDamage",
    "basicDamage",
  ]
    .map((field) => {
      const value = gearCollectionBonus(field);
      return value ? statLabel(field, value) : "";
    })
    .filter(Boolean)
    .join(" · ");
}

function gearCollectionSummaryHtml() {
  const count = ownedGearCount();
  const nextTier = GEAR_COLLECTION_TIERS.find((tier) => count < tier.count);
  const activeTiers = GEAR_COLLECTION_TIERS.filter(
    (tier) => count >= tier.count,
  );
  const rarityText = `희귀 ${ownedGearRarityCount("rare")} · 영웅 ${ownedGearRarityCount("epic")} · 전설 ${ownedGearRarityCount("legend")}`;
  return `<div class="lines">
    <p><strong>장비 수집 ${count}종</strong><br>${escapeHtml(rarityText)}</p>
    <p class="rpg-muted">${gearCollectionStatsText() || "장비 6종부터 수집 보정이 열립니다."}</p>
    <p class="rpg-muted">활성 단계: ${activeTiers.length ? activeTiers.map((tier) => `${tier.count}종`).join(", ") : "없음"}${nextTier ? ` · 다음 ${nextTier.count}종: ${nextTier.text}` : " · 모든 수집 단계 활성화"}</p>
  </div>`;
}

function itemBonus(field) {
  const equipment = state.player.equipment || {};
  return Object.values(equipment).reduce(
    (sum, id) =>
      sum +
      (ITEMS[id]?.[field] || 0) +
      enhancementBonus(id, field) +
      gearMasteryBonus(id, field),
    0,
  );
}

function enhancementBonus(id, field) {
  const item = ITEMS[id];
  const level = enhancementLevel(id);
  if (!item || !level) return 0;
  if (field === "atk" && item.type === "weapon") return level * 2;
  if (field === "atk" && item.type === "charm") return level;
  if (field === "def" && item.type === "armor") return level * 2;
  if (field === "def" && item.type === "charm") return level;
  if (["str", "vit", "wis", "agi"].includes(field) && item[field])
    return Math.floor(level / 3);
  return 0;
}

function totalAtk() {
  return (
    state.player.atk +
    itemBonus("atk") +
    gearCollectionBonus("atk") +
    setBonus("atk") +
    runeBonus("atk") +
    buffBonus("atk") +
    companionBonus("atk") +
    npcBondBonus("atk") +
    sanctuaryBonus("atk") +
    decisionBonus("atk") +
    trialBonus("atk") +
    patrolBonus("atk") +
    armoryBonus("atk") +
    campaignBonus("atk") +
    tacticManualBonus("atk") +
    relicBonus("atk") +
    commendationBonus("atk") +
    titleBonus("atk") +
    regionBonus("atk") +
    specializationRank("blade") * 2 +
    Math.floor(statValue("str") * 1.8) +
    Math.floor(statValue("agi") * 0.6)
  );
}

function totalDef() {
  return (
    state.player.def +
    itemBonus("def") +
    gearCollectionBonus("def") +
    setBonus("def") +
    runeBonus("def") +
    buffBonus("def") +
    companionBonus("def") +
    npcBondBonus("def") +
    sanctuaryBonus("def") +
    decisionBonus("def") +
    trialBonus("def") +
    patrolBonus("def") +
    armoryBonus("def") +
    campaignBonus("def") +
    tacticManualBonus("def") +
    relicBonus("def") +
    commendationBonus("def") +
    titleBonus("def") +
    regionBonus("def") +
    specializationRank("ward") * 2 +
    Math.floor(statValue("vit") * 1.4)
  );
}

function rarityInfo(item) {
  return RARITY[item?.rarity || "common"] || RARITY.common;
}

function itemStatsText(item = {}, id = "") {
  const level = id ? enhancementLevel(id) : 0;
  const enhanced = (field) => enhancementBonus(id, field);
  const mastered = (field) => gearMasteryBonus(id, field);
  const text = [
    level ? `강화 +${level}` : "",
    gearMasteryText(id),
    item.atk || enhanced("atk")
      ? `공격 +${(item.atk || 0) + enhanced("atk") + mastered("atk")}`
      : mastered("atk")
        ? `공격 +${mastered("atk")}`
        : "",
    item.def || enhanced("def")
      ? `방어 +${(item.def || 0) + enhanced("def") + mastered("def")}`
      : mastered("def")
        ? `방어 +${mastered("def")}`
        : "",
    item.str || enhanced("str")
      ? `힘 +${(item.str || 0) + enhanced("str") + mastered("str")}`
      : "",
    item.vit || enhanced("vit")
      ? `체력 +${(item.vit || 0) + enhanced("vit") + mastered("vit")}`
      : "",
    item.wis || enhanced("wis")
      ? `지혜 +${(item.wis || 0) + enhanced("wis") + mastered("wis")}`
      : "",
    item.agi || enhanced("agi")
      ? `민첩 +${(item.agi || 0) + enhanced("agi") + mastered("agi")}`
      : "",
    item.heal ? `HP +${item.heal}` : "",
    item.mana ? `MP +${item.mana}` : "",
    item.buff
      ? `${formatTime(item.buff.duration || 0)} 효과: ${buffStatsText(item.buff.stats)}`
      : "",
    ...(item.type === "rune"
      ? []
      : [
          "xpGain",
          "goldGain",
          "dropChance",
          "damageReduce",
          "mpRegen",
          "healingPower",
          "skillDamage",
          "basicDamage",
          "skillCost",
          "skillCd",
        ]
          .map((field) => (item[field] ? statLabel(field, item[field]) : ""))
          .filter(Boolean)),
    item.type === "rune" ? runeEffectText(id) : "",
    gearSetForItem(id) ? `세트: ${gearSetForItem(id).name}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (text) return text;
  if (item.type === "material") return "강화 재료";
  if (
    item.type === "potion" ||
    item.type === "mana" ||
    item.type === "buff" ||
    item.type === "food"
  )
    return "소모품";
  return "";
}

function rewardText(reward = {}) {
  return [
    reward.xp ? `경험치 ${reward.xp}` : "",
    reward.gold ? `골드 ${reward.gold}` : "",
    reward.item
      ? `${ITEMS[reward.item]?.name || reward.item}${reward.itemCount ? ` x${reward.itemCount}` : ""}`
      : "",
    reward.renown ? `명성 ${reward.renown}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function quickGuideItemHtml(item) {
  const action = item.action
    ? `<button type="button" data-quick-action="${escapeHtml(item.action)}">${escapeHtml(item.actionLabel || "열기")}</button>`
    : "";
  return `<div class="rpg-focus-item ${item.ready ? "is-ready" : ""}" style="--focus-color:${item.color || "#48a5ff"}">
    <strong>${escapeHtml(item.title)}</strong>
    <span>${escapeHtml(item.text)}</span>
    ${action}
  </div>`;
}

function interactionLabel(target) {
  if (!target) return "";
  if (target.type === "npc") return `${target.npc.name} 대화`;
  if (target.type === "expeditionNode")
    return target.node.label || target.node.title || "균열 노드";
  if (target.type === "secret")
    return target.secret.title || target.secret.label || "지역 탐색";
  if (target.type === "treasure")
    return target.site.title || target.site.label || "보물 발굴";
  if (target.type === "camp")
    return target.camp.title || target.camp.label || "야영지";
  if (target.type === "memory")
    return target.memory.title || target.memory.label || "기억 조각";
  if (target.type === "forage")
    return target.node.title || target.node.label || "채집";
  if (target.type === "relic")
    return target.relic.name || target.relic.title || "복원 유물";
  if (target.type === "worldEvent")
    return worldEventMeta(target.event.kind).label || "돌발 사건";
  if (target.type === "portal")
    return `${zoneMap[target.portal.to]?.name || "다음 지역"} 이동`;
  return "상호작용";
}

function quickGuidePrepItems(context, player, hpRate) {
  const items = [];
  const seriousCombat = Boolean(
    context.echoTrial ||
      context.namedHunt ||
      context.expedition ||
      context.quest?.type === "boss",
  );
  const statPoints = Math.max(0, Math.floor(Number(player.statPoints) || 0));
  const skillPoints = Math.max(0, Math.floor(Number(player.skillPoints) || 0));
  if (statPoints || skillPoints) {
    items.push({
      title: "성장 가능",
      text: `성장 ${statPoints}P · 서약 ${skillPoints}P를 아직 투자하지 않았습니다.`,
      color: "#f8f871",
      ready: true,
      action: "stats",
      actionLabel: "성장",
    });
  }

  const slotLabels = { weapon: "무기", armor: "방어구", charm: "부적" };
  const missingSlots = Object.keys(slotLabels).filter(
    (slot) => !isGearItem(ITEMS[player.equipment?.[slot]]),
  );
  if (missingSlots.length) {
    items.push({
      title: "장비 슬롯 확인",
      text: `${missingSlots.map((slot) => slotLabels[slot]).join(", ")} 슬롯이 비어 있습니다. 상점 장비나 드롭 장비를 착용하세요.`,
      color: "#ffba5a",
      ready: true,
      action: "bag",
      actionLabel: "가방",
    });
  }
  const upgrade = bestGearUpgradeCandidates(1)[0];
  if (upgrade) {
    items.push({
      title: "장비 추천",
      text: `${gearName(upgrade.id)}이 현재 ${gearTypeLabel(upgrade.type)}보다 평가 ${upgrade.delta > 0 ? "+" : ""}${upgrade.delta} 높습니다.`,
      color: rarityInfo(upgrade.item).color,
      ready: true,
      action: "bag",
      actionLabel: "가방",
    });
  }
  const ownedGear = new Set(gearCollectionIds());
  const missingMonsterGear = regionMonsterGearIds(state.zone).filter(
    (id) => !ownedGear.has(id),
  );
  if (missingMonsterGear.length && state.questIndex >= 4) {
    items.push({
      title: "고유 장비 추적",
      text: `${currentZone().name}에서 ${gearName(missingMonsterGear[0])}${missingMonsterGear.length > 1 ? ` 외 ${missingMonsterGear.length - 1}종` : ""}을 아직 얻지 못했습니다. 도감에서 드롭 몬스터와 기대 확률을 확인하세요.`,
      color: "#d08cff",
      action: "bestiary",
      actionLabel: "도감",
    });
  }

  const runes = equippedRuneIds();
  const openRuneSlots = runeSlotCount() - runes.length;
  if (openRuneSlots > 0 && ownedRuneCount() > runes.length) {
    items.push({
      title: "각인 슬롯 여유",
      text: `비어 있는 각인 슬롯 ${openRuneSlots}개가 있습니다. 보유 각인을 장착해 빌드를 보완하세요.`,
      color: "#d08cff",
      ready: true,
      action: "runes",
      actionLabel: "각인",
    });
  }

  const potionCount = Math.max(
    0,
    Math.floor(Number(player.inventory?.smallPotion) || 0),
  );
  if (potionCount < 3 && (seriousCombat || hpRate < 0.65)) {
    items.push({
      title: "회복약 보급",
      text: `회복약 ${potionCount}개 보유 중입니다. 보스전이나 균열 전에는 여유분을 준비하세요.`,
      color: "#ff8f6b",
      ready: potionCount <= 0,
      action: "shop",
      actionLabel: "상점",
    });
  }

  const hasBuff = activeBuffs().length > 0;
  const hasBuffItem = Object.entries(player.inventory || {}).some(
    ([id, count]) => count > 0 && ["buff", "food"].includes(ITEMS[id]?.type),
  );
  if (seriousCombat && !hasBuff) {
    items.push({
      title: "전투 음식 없음",
      text: hasBuffItem
        ? "음식/영약 효과가 없습니다. 가방에서 버프 소모품을 사용하면 보스 준비가 안정됩니다."
        : "음식/영약 효과가 없습니다. 연금과 야영식으로 공격, 방어, 드롭 보정을 준비하세요.",
      color: "#53e2a8",
      ready: true,
      action: hasBuffItem ? "bag" : "alchemy",
      actionLabel: hasBuffItem ? "가방" : "연금",
    });
  }

  if (!context.huntPlan && !seriousCombat && state.questIndex >= 8) {
    items.push({
      title: "사냥 계획 없음",
      text: "도감 연구, 고유 장비 파밍, 지역 안정화 중 하나를 선택하면 사냥 보상이 방향성을 가집니다.",
      color: "#48a5ff",
      action: "hunt",
      actionLabel: "계획",
    });
  }

  return items;
}

function renderQuickGuide(context = {}) {
  const player = state.player;
  const hpRate = player.maxHp ? player.hp / player.maxHp : 1;
  const hasPotion = (player.inventory?.smallPotion || 0) > 0;
  const focusItems = [];
  let primary = "";
  if (context.interaction) {
    const label = interactionLabel(context.interaction);
    primary = `Space/E · ${label}`;
    focusItems.push({
      title: "상호작용 가능",
      text: `${label} 위치입니다. Space 또는 E로 진행하세요.`,
      color: "#53e2a8",
      ready: true,
      action: "interact",
      actionLabel: "진행",
    });
  }
  if (!primary && context.echoTrial) {
    primary = `${context.echoTrial.title} 진행 중`;
    focusItems.push({
      title: "회상전 목표",
      text: `${ENEMIES[context.echoTrial.boss]?.name || context.echoTrial.boss} 수호자를 쓰러뜨리세요.`,
      color: context.echoTrial.color,
      action: "echo",
      actionLabel: "회상전",
    });
  }
  if (!primary && context.namedHunt) {
    primary = `${namedHuntDisplayName(context.namedHunt)} 토벌`;
    focusItems.push({
      title: "네임드 강적",
      text: "전용 보스가 등장했습니다. 음식, 각인, 동료 보정을 확인하세요.",
      color: context.namedHunt.color,
      action: "named",
      actionLabel: "강적",
    });
  }
  if (!primary && context.quest) {
    primary = context.quest.title;
    focusItems.push({
      title: "메인 목표",
      text: questObjectiveText(context.quest),
      color: currentZone().accent,
      action:
        context.quest.zone && context.quest.zone !== state.zone
          ? "travelQuest"
          : "quest",
      actionLabel:
        context.quest.zone && context.quest.zone !== state.zone
          ? "지역 이동"
          : "퀘스트",
    });
  }
  if (hpRate < 0.35) {
    focusItems.push({
      title: "체력 낮음",
      text: hasPotion
        ? "회복약을 바로 사용하거나 수호 결계, 회피 대시로 먼저 생존을 확보하세요."
        : "회복약이 없습니다. 가방/상점 보급을 확인하고 수호 결계, 회피 대시로 거리를 벌리세요.",
      color: "#ff5f6d",
      ready: true,
      action: hasPotion ? "potion" : "bag",
      actionLabel: hasPotion ? "회복약" : "가방",
    });
  }
  if (context.event) {
    const meta = worldEventMeta(context.event.kind);
    focusItems.push({
      title: meta.title,
      text: meta.interactive
        ? "표식 위치에서 Space/E로 조사하면 보상이 들어옵니다."
        : `${ENEMIES[context.event.target]?.name || context.event.target} ${context.event.progress || 0}/${context.event.required}`,
      color: meta.color,
      ready: meta.interactive,
      action: meta.interactive ? "interact" : "quest",
      actionLabel: meta.interactive ? "조사" : "목표",
    });
  }
  if (context.huntPlan) {
    focusItems.push({
      title: "사냥 계획",
      text: `${context.huntPlan.enemy.name} ${context.huntPlan.progress}/${context.huntPlan.required} · ${context.huntPlan.type.label}`,
      color: context.huntPlan.type.color,
      action: "hunt",
      actionLabel: "계획",
    });
  }
  quickGuidePrepItems(context, player, hpRate).forEach((item) =>
    focusItems.push(item),
  );
  [
    context.localPatrol && {
      title: "보고 가능",
      text: `${context.localPatrol.title} · 순찰 메뉴에서 보상`,
      color: context.localPatrol.color,
      action: "patrol",
      actionLabel: "순찰",
    },
    context.localArmory && {
      title: "등록 가능",
      text: `${context.localArmory.title} · 장비록 메뉴에서 등록`,
      color: context.localArmory.color,
      action: "armory",
      actionLabel: "장비록",
    },
    context.localTactic && {
      title: "정리 가능",
      text: `${context.localTactic.title} · 전술 메뉴에서 교범 정리`,
      color: context.localTactic.color,
      action: "tactics",
      actionLabel: "전술",
    },
    context.localCampaign && {
      title: "완료 가능",
      text: `${context.localCampaign.title} · 원정 메뉴에서 완료`,
      color: context.localCampaign.color,
      action: "campaign",
      actionLabel: "원정",
    },
    context.localCommendation?.ready && {
      title: "감사장 준비",
      text: `${context.localCommendation.entry.title} · 서고에서 수령`,
      color: context.localCommendation.entry.color,
      action: "journal",
      actionLabel: "서고",
    },
  ]
    .filter(Boolean)
    .forEach((item) => focusItems.push({ ...item, ready: true }));
  if (!primary) primary = "서고에서 다음 장기 목표를 확인하세요.";
  const uniqueItems = focusItems
    .filter(
      (item, index, array) =>
        array.findIndex(
          (candidate) =>
            candidate.title === item.title && candidate.text === item.text,
        ) === index,
    )
    .slice(0, 4);
  ui.quickGuide.innerHTML = `
    <div class="rpg-focus-head">
      <div>
        <span>다음 행동</span>
        <strong>${escapeHtml(primary)}</strong>
      </div>
      <span>${escapeHtml(currentZone().name)}</span>
    </div>
    <div class="rpg-focus-list">
      ${uniqueItems.length ? uniqueItems.map(quickGuideItemHtml).join("") : quickGuideItemHtml({ title: "자유 탐색", text: "메인 퀘스트, 의뢰, 전술 교범, 보물지도 중 하나를 골라 진행하세요.", color: currentZone().accent })}
    </div>`;
}

function totalGearCatalogCount() {
  return Object.values(ITEMS).filter((item) => isGearItem(item)).length;
}

function zoneProgressMetrics(zoneId = state.zone) {
  const byZoneCount = (list) =>
    list.filter((entry) => entry.zone === zoneId).length;
  return [
    {
      label: "안정도",
      current: Math.floor(regionStabilityValue(zoneId)),
      total: 100,
    },
    {
      label: "기억",
      current: zoneMemoryCount(zoneId),
      total: byZoneCount(MEMORY_FRAGMENTS),
    },
    {
      label: "연대기",
      current: zoneChronicleCount(zoneId),
      total: byZoneCount(REGIONAL_CHRONICLES),
    },
    {
      label: "유물",
      current: zoneRelicRestoredCount(zoneId),
      total: byZoneCount(REGION_RELICS),
    },
    {
      label: "외전",
      current: zoneSideStoryClaimedCount(zoneId),
      total: byZoneCount(SIDE_STORIES),
    },
    {
      label: "시험",
      current: claimedRegionTrialCount(zoneId),
      total: byZoneCount(REGION_TRIALS),
    },
    {
      label: "탐색",
      current: zoneSecretDiscoveryCount(zoneId),
      total: byZoneCount(REGION_SECRETS),
    },
    {
      label: "보물",
      current: claimedTreasureCount(zoneId),
      total: byZoneCount(REGION_TREASURE_SITES),
    },
    {
      label: "강적",
      current: claimedNamedHuntCount(zoneId),
      total: byZoneCount(REGIONAL_NAMED_HUNTS),
    },
    {
      label: "야영",
      current: claimedCampsiteCount(zoneId),
      total: byZoneCount(REGIONAL_CAMPSITES),
    },
    {
      label: "순찰",
      current: claimedPatrolOperationCount(zoneId),
      total: byZoneCount(REGIONAL_PATROL_OPERATIONS),
    },
    {
      label: "장비록",
      current: claimedArmoryRecordCount(zoneId),
      total: byZoneCount(REGIONAL_ARMORY_RECORDS),
    },
    {
      label: "전술",
      current: claimedTacticManualCount(zoneId),
      total: byZoneCount(TACTIC_MANUALS),
    },
    {
      label: "원정",
      current: claimedCampaignCount(zoneId),
      total: byZoneCount(OATH_CAMPAIGNS),
    },
    {
      label: "감사장",
      current: claimedCommendationCount(zoneId),
      total: byZoneCount(REGION_COMMENDATIONS),
    },
  ].filter((metric) => metric.total > 0);
}

function averageProgressPercent(metrics) {
  if (!metrics.length) return 0;
  const total = metrics.reduce(
    (sum, metric) => sum + clamp((metric.current / metric.total) * 100, 0, 100),
    0,
  );
  return Math.round(total / metrics.length);
}

function incompleteMetricText(metrics, limit = 3) {
  const missing = metrics
    .filter((metric) => metric.current < metric.total)
    .slice(0, limit)
    .map(
      (metric) =>
        `${metric.label} ${Math.min(metric.current, metric.total)}/${metric.total}`,
    );
  return missing.length ? `다음: ${missing.join(" · ")}` : "현재 항목 완료";
}

function journeyProgressRows(context = {}) {
  const quest = context.quest || currentQuest();
  const completedQuests = clamp(state.questIndex, 0, QUESTS.length);
  const storyPercent = Math.round((completedQuests / QUESTS.length) * 100);
  const zoneMetrics = zoneProgressMetrics(state.zone);
  const zonePercent = averageProgressPercent(zoneMetrics);
  const gearTotal = Math.max(1, totalGearCatalogCount());
  const gearOwned = ownedGearCount();
  const recordCurrent =
    claimedActMasteryCount() +
    clearedEchoTrialCount() +
    claimedArmoryRecordCount() +
    claimedTacticManualCount() +
    claimedCampaignCount() +
    claimedCommendationCount() +
    claimedSideStoryCount() +
    restoredRelicCount() +
    claimedChronicleCount();
  const recordTotal =
    ACTS.length * ACT_MASTERY_STAGES.length +
    ECHO_TRIALS.length +
    REGIONAL_ARMORY_RECORDS.length +
    TACTIC_MANUALS.length +
    OATH_CAMPAIGNS.length +
    REGION_COMMENDATIONS.length +
    SIDE_STORIES.length +
    REGION_RELICS.length +
    REGIONAL_CHRONICLES.length;
  return [
    {
      title: "메인 서사",
      text: quest
        ? `${quest.act}장 · ${questObjectiveText(quest)}`
        : "모든 메인 장 완료",
      value: `${completedQuests}/${QUESTS.length}`,
      percent: storyPercent,
      color: currentZone().accent,
      action: "quest",
      actionLabel: "퀘스트",
    },
    {
      title: "최종 장 조건",
      text: `30시간 장기 플레이 기록 · 현재 ${formatTime(state.playSeconds)}`,
      value: `${Math.min(100, Math.round((state.playSeconds / MIN_FINAL_PLAY_SECONDS) * 100))}%`,
      percent: (state.playSeconds / MIN_FINAL_PLAY_SECONDS) * 100,
      color: "#f8f871",
      action: "journal",
      actionLabel: "서고",
    },
    {
      title: `${currentZone().name} 지역 기록`,
      text: incompleteMetricText(zoneMetrics),
      value: `${zonePercent}%`,
      percent: zonePercent,
      color: "#53e2a8",
      action: "chronicles",
      actionLabel: "연대기",
    },
    {
      title: "장비 수집",
      text: `희귀 ${ownedGearRarityCount("rare")} · 영웅 ${ownedGearRarityCount("epic")} · 전설 ${ownedGearRarityCount("legend")}`,
      value: `${gearOwned}/${gearTotal}`,
      percent: (gearOwned / gearTotal) * 100,
      color: "#d08cff",
      action: "bag",
      actionLabel: "가방",
    },
    {
      title: "장기 기록",
      text: "장 완성, 회상전, 장비록, 전술, 원정, 감사장, 외전, 유물, 연대기",
      value: `${recordCurrent}/${recordTotal}`,
      percent: (recordCurrent / Math.max(1, recordTotal)) * 100,
      color: "#48a5ff",
      action: "journal",
      actionLabel: "서고",
    },
  ];
}

function journeyProgressRowHtml(row) {
  const percent = clamp(row.percent || 0, 0, 100);
  const action = row.action
    ? `<button type="button" data-quick-action="${escapeHtml(row.action)}">${escapeHtml(row.actionLabel || "열기")}</button>`
    : "";
  return `<div class="rpg-journey-row" style="--journey-color:${row.color || "#48a5ff"};--journey-progress:${percent}%">
    <div>
      <strong>${escapeHtml(row.title)}</strong>
      <small>${escapeHtml(row.text)}</small>
    </div>
    <em>${escapeHtml(row.value)}</em>
    ${action}
    <div class="rpg-journey-bar"><span></span></div>
  </div>`;
}

function renderJourneySummary(context = {}) {
  const rows = journeyProgressRows(context);
  ui.journey.innerHTML = `
    <div class="rpg-journey-head">
      <strong>여정 현황</strong>
      <span>${escapeHtml(formatTime(state.playSeconds))}</span>
    </div>
    ${rows.map(journeyProgressRowHtml).join("")}`;
}

function runQuickGuideAction(action) {
  const quest = currentQuest();
  const handlers = {
    interact: () => interact(),
    potion: () => useItem("smallPotion"),
    bag: () => openInventory(),
    stats: () => openStats(),
    runes: () => openRunes(),
    alchemy: () => openAlchemy(),
    shop: () =>
      openShop(
        (currentZone().npc || []).find((npc) => npc.shop) || {
          name: "보급 상점",
          shop: "apothecary",
        },
      ),
    quest: () => openQuestLog(),
    travelQuest: () => openTravel(quest?.zone || ""),
    echo: () => openEchoTrials(),
    named: () => openNamedHunts(),
    hunt: () => openHuntPlans(),
    bestiary: () => openBestiary(),
    patrol: () => openPatrols(),
    armory: () => openArmory(),
    tactics: () => openTactics(),
    campaign: () => openCampaigns(),
    chronicles: () => openChronicles(),
    relics: () => openRelics(),
    journal: () => openJournal(),
  };
  const handler = handlers[action] || handlers.journal;
  handler();
}

function renderHud() {
  const player = state.player;
  const quest = currentQuest();
  ui.location.textContent = `${currentZone().name} · ${currentZone().subtitle}`;
  ui.heroName.textContent = `${player.name} Lv.${player.level}`;
  ui.hp.style.width = `${clamp((player.hp / player.maxHp) * 100, 0, 100)}%`;
  ui.mp.style.width = `${clamp((player.mp / player.maxMp) * 100, 0, 100)}%`;
  ui.xp.style.width = `${clamp((player.xp / xpForLevel(player.level)) * 100, 0, 100)}%`;
  ui.oathArts.innerHTML = OATH_ARTS.map((art) => {
    const locked = !oathArtUnlocked(art);
    const cooldown = oathCooldownValue(art.id);
    const cost = oathArtCost(art);
    const disabled = locked || cooldown > 0 || player.mp < cost;
    const stateText = locked
      ? `Lv.${art.unlock}`
      : cooldown > 0
        ? `${cooldown.toFixed(1)}초`
        : `${cost}MP`;
    return `<button type="button" data-oath-art="${art.id}" style="border-color:${art.color}88" title="${escapeHtml(art.desc)}" ${disabled ? "disabled" : ""}>${art.key} ${escapeHtml(art.name)}<br><small>${stateText}</small></button>`;
  }).join("");
  const activeContract = REGIONAL_CONTRACTS[state.zone];
  const contractProgress = activeContract ? state.contracts[state.zone] : null;
  const bounty = bountyEntry(state.zone);
  const bountyRequired = bountyRequirement(state.zone);
  const huntPlan = activeHuntPlan();
  const namedHunt = activeNamedHunt();
  const expedition = activeExpedition();
  const echoTrial = activeEchoTrial();
  const stability = regionStabilityValue(state.zone);
  const companion = activeCompanion();
  const equippedTitle = titleSpec();
  const runes = equippedRuneIds();
  const chronicleCount = claimedChronicleCount();
  const relicCount = restoredRelicCount();
  const commendationCount = claimedCommendationCount();
  const discoveryCount = discoveredSecretCount();
  const treasureCount = claimedTreasureCount();
  const namedCount = claimedNamedHuntCount();
  const campCount = claimedCampsiteCount();
  const patrolCount = claimedPatrolOperationCount();
  const armoryCount = claimedArmoryRecordCount();
  const campaignCount = claimedCampaignCount();
  const tacticCount = claimedTacticManualCount();
  const echoTrialCount = clearedEchoTrialCount();
  const actMasteryCount = claimedActMasteryCount();
  const sideStoryCount = claimedSideStoryCount();
  const craftCount = craftedRecipeCount();
  const bondLevel = totalNpcBondLevel();
  const knownBestiary = Object.values(state.bestiary || {}).reduce(
    (sum, entry) => sum + (entry.kills || 0),
    0,
  );
  const eliteKills = totalEliteKills();
  const forageCount = totalForageHarvests();
  const alchemyCount = totalAlchemyBrews();
  const buffs = activeBuffs();
  ui.stats.innerHTML = `
    <span>HP<br><strong>${Math.round(player.hp)}/${player.maxHp}</strong></span>
    <span>MP<br><strong>${Math.round(player.mp)}/${player.maxMp}</strong></span>
    <span>골드<br><strong>${player.gold}G</strong></span>
    <span>공격<br><strong>${totalAtk()}</strong></span>
    <span>방어<br><strong>${totalDef()}</strong></span>
    <span>연격<br><strong>${player.combo || 0}</strong></span>
    <span>성장<br><strong>${player.statPoints || 0}P</strong></span>
    <span>서약기<br><strong>Lv.${player.skillRank || 0}</strong></span>
    <span>전문화<br><strong>검${specializationRank("blade")} 수${specializationRank("ward")} 약${specializationRank("surge")}</strong></span>
    <span>던전<br><strong>${expedition ? `${expedition.floor}/${expedition.maxFloor}층` : "-"}</strong></span>
    <span>회상전<br><strong>${echoTrial ? echoTrial.tierName : `${echoTrialCount}/${ECHO_TRIALS.length}`}</strong></span>
    <span>의뢰<br><strong>${contractProgress ? `${Math.min(contractRequirement(state.zone), contractProgress.progress || 0)}/${contractRequirement(state.zone)}` : "-"}</strong></span>
    <span>수배<br><strong>${bounty ? `${Math.min(bountyRequired, bounty.progress || 0)}/${bountyRequired}` : "-"}</strong></span>
    <span>장비록<br><strong>${armoryCount}/${REGIONAL_ARMORY_RECORDS.length}</strong></span>
    <span>전술<br><strong>${tacticCount}/${TACTIC_MANUALS.length}</strong></span>
    <span>원정<br><strong>${campaignCount}/${OATH_CAMPAIGNS.length}</strong></span>
    <span>계획<br><strong>${huntPlan ? `${huntPlan.progress}/${huntPlan.required}` : "-"}</strong></span>
    <span>강적<br><strong>${namedHunt ? "진행" : `${namedCount}/${REGIONAL_NAMED_HUNTS.length}`}</strong></span>
    <span>야영<br><strong>${campCount}/${REGIONAL_CAMPSITES.length}</strong></span>
    <span>순찰<br><strong>${patrolCount}/${REGIONAL_PATROL_OPERATIONS.length}</strong></span>
    <span>채집<br><strong>${forageCount}</strong></span>
    <span>연금<br><strong>${alchemyCount}</strong></span>
    <span>동료<br><strong>${companion ? `${companion.spec.name} ${companion.entry.level}` : "-"}</strong></span>
    <span>인연<br><strong>${bondLevel}/${NPC_BONDS.length * 5}</strong></span>
    <span>성소<br><strong>${sanctuaryTotalLevel()}/24</strong></span>
    <span>공방<br><strong>${craftCount}/${CRAFTING_RECIPES.length}</strong></span>
    <span>각인<br><strong>${runes.length}/${runeSlotCount()}</strong></span>
    <span>연대기<br><strong>${chronicleCount}/${REGIONAL_CHRONICLES.length}</strong></span>
    <span>유물<br><strong>${relicCount}/${REGION_RELICS.length}</strong></span>
    <span>감사장<br><strong>${commendationCount}/${REGION_COMMENDATIONS.length}</strong></span>
    <span>장완성<br><strong>${actMasteryCount}/${ACTS.length * ACT_MASTERY_STAGES.length}</strong></span>
    <span>탐색<br><strong>${discoveryCount}/${REGION_SECRETS.length}</strong></span>
    <span>보물<br><strong>${treasureCount}/${REGION_TREASURE_SITES.length}</strong></span>
    <span>외전<br><strong>${sideStoryCount}/${SIDE_STORIES.length}</strong></span>
    <span>칭호<br><strong>${equippedTitle ? equippedTitle.name : "-"}</strong></span>
    <span>기억<br><strong>${collectedMemoryCount()}/${MEMORY_FRAGMENTS.length}</strong></span>
    <span>도감<br><strong>${knownBestiary}</strong></span>
    <span>정예<br><strong>${eliteKills}</strong></span>
    <span>안정<br><strong>${Math.floor(stability)}</strong></span>
    <span>기록<br><strong>${formatTime(state.playSeconds)}</strong></span>`;
  ui.quest.innerHTML = quest
    ? `<h2>${quest.title}</h2><p>${questObjectiveText(quest)}</p><p class="rpg-muted">${quest.reason || quest.intro[0]}</p><p class="rpg-muted">보상: ${rewardText(quest.reward)}</p>`
    : "<h2>완료</h2><p>모든 장을 완료했습니다.</p>";
  if (echoTrial) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${echoTrial.color}">서약 회상전</strong><br>${escapeHtml(echoTrial.title)} · ${escapeHtml(ENEMIES[echoTrial.boss]?.name || echoTrial.boss)} 수호자 처치</p>`;
  }
  const event = activeWorldEvent();
  if (event && !activeNamedHunt()) {
    const meta = worldEventMeta(event.kind);
    const eventText = meta.interactive
      ? "표식 위치에서 Space/E로 조사"
      : `${ENEMIES[event.target]?.name || event.target} ${event.progress || 0}/${event.required}`;
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${meta.color}">${meta.title}</strong><br>${eventText} · 남은 시간 ${Math.ceil((event.ttl || 0) / 60)}분</p>`;
  }
  if (bounty?.target && (bounty.progress || 0) < bountyRequired) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:#ffba5a">현상수배</strong><br>${ENEMIES[bounty.target]?.name || bounty.target} ${Math.min(bountyRequired, bounty.progress || 0)}/${bountyRequired}</p>`;
  }
  if (huntPlan) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${huntPlan.type.color}">사냥 계획</strong><br>${huntPlan.enemy.name} ${huntPlan.progress}/${huntPlan.required} · ${huntPlan.type.label}</p>`;
  }
  if (namedHunt) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${namedHunt.color}">네임드 강적</strong><br>${escapeHtml(namedHuntDisplayName(namedHunt))} 토벌 진행 중</p>`;
  }
  const localSideStory = SIDE_STORIES.find((story) => {
    if (story.zone !== state.zone || sideStoryClaimedIds().includes(story.id))
      return false;
    const progress = sideStoryProgress(story);
    return progress.current > 0 || progress.ready;
  });
  if (localSideStory) {
    const progress = sideStoryProgress(localSideStory);
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localSideStory.color}">외전 기록</strong><br>${escapeHtml(localSideStory.title)} ${progress.current}/${progress.required}</p>`;
  }
  const localSecret = visibleSecretLandmarks()[0];
  if (localSecret) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localSecret.color}">지역 탐색</strong><br>${escapeHtml(localSecret.title)} · 미발견 표식</p>`;
  }
  const localTreasure = visibleTreasureSites()[0];
  if (localTreasure) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localTreasure.color}">보물지도</strong><br>${escapeHtml(localTreasure.title)} · Space/E 발굴</p>`;
  }
  const localCamp = visibleCampsites()[0];
  if (localCamp) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localCamp.color}">지역 야영지</strong><br>${escapeHtml(localCamp.title)} · Space/E 휴식</p>`;
  }
  const localPatrol = REGIONAL_PATROL_OPERATIONS.find((operation) => {
    if (
      operation.zone !== state.zone ||
      patrolClaimedIds().includes(operation.id)
    )
      return false;
    return patrolOperationProgress(operation).ready;
  });
  if (localPatrol) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localPatrol.color}">순찰 작전</strong><br>${escapeHtml(localPatrol.title)} 보고 가능</p>`;
  }
  const localArmory = REGIONAL_ARMORY_RECORDS.find((record) => {
    if (record.zone !== state.zone || armoryClaimedIds().includes(record.id))
      return false;
    return armoryRecordProgress(record).ready;
  });
  if (localArmory) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localArmory.color}">지역 장비록</strong><br>${escapeHtml(localArmory.title)} 등록 가능</p>`;
  }
  const localTactic = TACTIC_MANUALS.find((manual) => {
    if (
      manual.zone !== state.zone ||
      tacticManualClaimedIds().includes(manual.id)
    )
      return false;
    return tacticManualProgress(manual).ready;
  });
  if (localTactic) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localTactic.color}">전술 교범</strong><br>${escapeHtml(localTactic.title)} 정리 가능</p>`;
  }
  const localCampaign = OATH_CAMPAIGNS.find((campaign) => {
    if (
      campaign.zone !== state.zone ||
      campaignClaimedIds().includes(campaign.id)
    )
      return false;
    return campaignProgress(campaign).ready;
  });
  if (localCampaign) {
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localCampaign.color}">서약 원정</strong><br>${escapeHtml(localCampaign.title)} 완료 가능</p>`;
  }
  const localCommendation = REGION_COMMENDATIONS.find(
    (entry) =>
      entry.zone === state.zone && !commendationClaimedIds().includes(entry.id),
  );
  let localCommendationProgress = null;
  if (localCommendation) {
    const progress = commendationProgress(localCommendation);
    localCommendationProgress = progress;
    ui.quest.innerHTML += `<p class="rpg-muted"><strong style="color:${localCommendation.color}">주민 감사장</strong><br>${escapeHtml(localCommendation.title)} ${progress.current}/${progress.required}</p>`;
  }
  const hudContext = {
    quest,
    echoTrial,
    expedition,
    namedHunt,
    event,
    huntPlan,
    interaction: interactionTarget(),
    localPatrol,
    localArmory,
    localTactic,
    localCampaign,
    localCommendation: localCommendation
      ? {
          entry: localCommendation,
          ready: Boolean(localCommendationProgress?.ready),
        }
      : null,
  };
  renderQuickGuide(hudContext);
  renderJourneySummary(hudContext);
  const inv = Object.entries(player.inventory).filter(([, count]) => count > 0);
  ui.inventory.innerHTML = inv
    .slice(0, 8)
    .map(
      ([id, count]) =>
        `<span class="rpg-pill">${ITEMS[id]?.name || id} x${count}</span>`,
    )
    .join("");
  const equipped = ["weapon", "armor", "charm"]
    .map((slot) => {
      const id = player.equipment?.[slot];
      if (!id) return "";
      const enhance = enhancementLevel(id);
      const mastery = gearMasteryLevel(id);
      return `${ITEMS[id]?.name || id}${enhance ? `+${enhance}` : ""}${mastery ? ` 숙련${mastery}` : ""}`;
    })
    .filter(Boolean)
    .join(" · ");
  if (equipped)
    ui.inventory.innerHTML += `<span class="rpg-pill">착용: ${equipped}</span>`;
  const activeSets = activeEquipmentSets().filter(
    (set) => set.activeBonuses.length,
  );
  if (activeSets.length)
    ui.inventory.innerHTML += `<span class="rpg-pill">세트: ${activeSets
      .map((set) => set.name)
      .join(", ")}</span>`;
  if (companion)
    ui.inventory.innerHTML += `<span class="rpg-pill">동료: ${companion.spec.name} Lv.${companion.entry.level}</span>`;
  if (bondLevel)
    ui.inventory.innerHTML += `<span class="rpg-pill">NPC 인연: ${bondLevel}</span>`;
  if (buffs.length)
    ui.inventory.innerHTML += `<span class="rpg-pill">연금 효과: ${buffs
      .map((buff) => `${buff.name} ${formatTime(buff.ttl)}`)
      .join(", ")}</span>`;
  if (runes.length)
    ui.inventory.innerHTML += `<span class="rpg-pill">각인: ${runes
      .map((id) => ITEMS[id]?.name || id)
      .join(", ")}</span>`;
}

function resize() {
  canvas.width = Math.floor(window.innerWidth * canvasScale);
  canvas.height = Math.floor(window.innerHeight * canvasScale);
  ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
  camera.scale = window.innerWidth < 780 ? 0.78 : 0.92;
}

const rpgFx = window.GoodEtcFx ? window.GoodEtcFx.createEngine() : null;
let rpgLastHp = 0;
let rpgLastLevel = 0;
let rpgLastGold = 0;
let rpgLastEffectCount = 0;

function syncRpgFx(dt) {
  if (!rpgFx || !state?.player) return;
  rpgFx.update(dt);
  const audio = window.GoodEtcFx.audio;
  const p = state.player;
  if (rpgLastHp > 0 && p.hp < rpgLastHp - 0.5) {
    rpgFx.flash("#ff5f6d", 0.34);
    rpgFx.shake(7, 0.2);
    rpgFx.spark(p.x, p.y, "#ff5f6d", 10);
    audio.play("hit", 0.9);
  }
  if (rpgLastLevel > 0 && p.level > rpgLastLevel) {
    rpgFx.confetti(p.x, p.y, 44);
    rpgFx.ring(p.x, p.y, {
      start: 10,
      end: 110,
      color: "#ffd166",
      life: 0.52,
      width: 5,
    });
    audio.play("levelup", 1);
    window.GoodEtcFx.showBanner(`LEVEL UP! Lv.${p.level}`, {
      subtext: "서약의 힘이 한층 더 깊어졌습니다",
      accent: "#ffd166",
      duration: 2400,
    });
  }
  if (rpgLastGold > 0 && p.gold > rpgLastGold) {
    rpgFx.pickup(p.x, p.y - 12, "#ffd166");
    audio.play("coin", 0.65);
  }
  const efList = state.effects || [];
  if (efList.length > rpgLastEffectCount) {
    for (let i = rpgLastEffectCount; i < efList.length; i += 1) {
      const ef = efList[i];
      if (!ef || !Number.isFinite(ef.x) || !Number.isFinite(ef.y)) continue;
      if (ef.kind === "slash" || ef.kind === "attack") {
        rpgFx.spark(ef.x, ef.y, ef.color || "#69dcff", 8);
        audio.play("shoot", 0.6);
      } else if (ef.kind === "skill" || ef.kind === "nova") {
        rpgFx.explode(ef.x, ef.y, {
          radius: ef.radius || 64,
          color: ef.color || "#c084fc",
          sound: true,
        });
      } else if (ef.kind === "dash") {
        rpgFx.smoke(ef.x, ef.y, "rgba(105, 220, 255, 0.4)", 5);
        audio.play("dash", 0.75);
      } else if (ef.kind === "heal") {
        rpgFx.pickup(ef.x, ef.y, "#53e2a8");
        audio.play("pickup", 0.8);
      }
    }
  }
  rpgLastHp = Number(p.hp || 0);
  rpgLastLevel = Number(p.level || 0);
  rpgLastGold = Number(p.gold || 0);
  rpgLastEffectCount = efList.length;
}

function mountRpgQuickNav() {
  if (shell.querySelector(".rpg-quick-nav")) return;
  const nav = document.createElement("div");
  nav.className = "rpg-quick-nav";
  nav.innerHTML = `
    <button type="button" id="rpgLobbyBtn" title="아케이드 로비로 이동">◀ 로비</button>
    <button type="button" id="rpgSoundBtn" title="효과음 켜기/끄기">🔊</button>
  `;
  shell.appendChild(nav);
  nav.querySelector("#rpgLobbyBtn").addEventListener("click", () => {
    window.GoodEtcFx?.audio.play("click", 0.8);
    window.location.href = window.GoodEtcGame
      ? window.GoodEtcGame.buildLobbyUrl()
      : "./index.html?lobby=1";
  });
  const soundBtn = nav.querySelector("#rpgSoundBtn");
  const syncMute = () => {
    const m = window.GoodEtcFx?.audio.isMuted() || false;
    soundBtn.textContent = m ? "🔇" : "🔊";
  };
  syncMute();
  soundBtn.addEventListener("click", () => {
    window.GoodEtcFx?.audio.toggleMute();
    syncMute();
  });

  // Toggleable secondary menu drawer so canvas stays wide open
  const moreToggle = document.getElementById("rpgMoreToggle");
  const moreGrid = document.getElementById("rpgMoreGrid");
  if (moreToggle && moreGrid) {
    moreToggle.addEventListener("click", () => {
      const opening = moreGrid.classList.contains("hidden");
      moreGrid.classList.toggle("hidden", !opening);
      moreToggle.setAttribute("aria-expanded", String(opening));
      moreToggle.textContent = opening ? "메뉴 ▴" : "메뉴 ▾";
    });
    moreGrid.addEventListener("click", (ev) => {
      if (ev.target.closest("button")) {
        moreGrid.classList.add("hidden");
        moreToggle.setAttribute("aria-expanded", "false");
        moreToggle.textContent = "메뉴 ▾";
      }
    });
  }

  // Mount sleek dual-thumb touch controls on touch viewports
  if (window.GoodEtcHud) {
    window.GoodEtcHud.createTouchController(shell, {
      accent: "#53e2a8",
      leftStick: true,
      rightStick: false,
      buttons: [
        { id: "rpgInteract", icon: "💬", label: "대화" },
        { id: "rpgDodge", icon: "⚡", label: "회피" },
        { id: "rpgAttack", icon: "⚔", label: "공격", primary: true },
      ],
      onLeftChange: (stick) => {
        ["w", "a", "s", "d"].forEach((k) => keys.delete(k));
        if (stick.up) keys.add("w");
        if (stick.down) keys.add("s");
        if (stick.left) keys.add("a");
        if (stick.right) keys.add("d");
      },
      onButtonChange: (id, pressed) => {
        if (!pressed) return;
        if (id === "rpgAttack") attack(false);
        if (id === "rpgDodge") dash();
        if (id === "rpgInteract") interact?.();
      },
    });
  }

  // Prevent left/right RPG HUD panel overlap on compact screens
  const topPanel = shell.querySelector(".rpg-top");
  const sidePanel = shell.querySelector(".rpg-side");
  if (topPanel && sidePanel) {
    topPanel
      .querySelector(".rpg-panel-toggle")
      ?.addEventListener("click", () => {
        if (
          window.innerWidth <= 900 &&
          !topPanel.classList.contains("is-collapsed")
        ) {
          sidePanel.classList.add("is-collapsed");
        }
      });
    sidePanel
      .querySelector(".rpg-panel-toggle")
      ?.addEventListener("click", () => {
        if (
          window.innerWidth <= 900 &&
          !sidePanel.classList.contains("is-collapsed")
        ) {
          topPanel.classList.add("is-collapsed");
        }
      });
    if (window.innerWidth <= 760) {
      sidePanel.classList.add("is-collapsed");
    }
  }
}
