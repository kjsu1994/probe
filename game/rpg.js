/* Good ETC RPG (Module 5/5): 2D Canvas World/Entity/VFX Renderer, Input Bindings & Boot Entry */
function draw() {
  if (!state) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  syncRpgFx(dt);
  if (!rpgFx || !rpgFx.isHitstopped()) {
    update(dt);
  }
  updateCamera();
  const shake = rpgFx ? rpgFx.getCameraOffset() : { x: 0, y: 0 };
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.save();
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x + shake.x, -camera.y + shake.y);
  drawWorld();
  drawQuestCompass();
  drawDrops();
  drawExpeditionNodes();
  drawMemoryFragments();
  drawForageNodes();
  drawSecretLandmarks();
  drawTreasureSites();
  drawCampsites();
  drawRestoredRelics();
  drawWorldEvent();
  drawHazards();
  drawPortals();
  drawNpcs();
  drawEnemies();
  drawCompanion();
  drawPlayer();
  drawEffects();
  if (rpgFx) rpgFx.renderWorld(ctx);
  drawSpeechBubble();
  ctx.restore();
  if (rpgFx) {
    rpgFx.renderScreenOverlay(ctx, window.innerWidth, window.innerHeight);
  }
  drawMinimap();
  drawBossBar();
  renderHud();
  requestAnimationFrame(draw);
}

function updateCamera() {
  const viewW = window.innerWidth / camera.scale;
  const viewH = window.innerHeight / camera.scale;
  const zone = currentZone();
  camera.x +=
    (clamp(state.player.x - viewW / 2, 0, Math.max(0, zone.w - viewW)) -
      camera.x) *
    0.14;
  camera.y +=
    (clamp(state.player.y - viewH / 2, 0, Math.max(0, zone.h - viewH)) -
      camera.y) *
    0.14;
}

function drawWorld() {
  const zone = currentZone();
  const grad = ctx.createLinearGradient(0, 0, zone.w, zone.h);
  zone.floor.forEach((color, index) =>
    grad.addColorStop(index / Math.max(1, zone.floor.length - 1), color),
  );
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, zone.w, zone.h);
  ctx.strokeStyle = "rgba(255,255,255,.055)";
  ctx.lineWidth = 1;
  for (let x = 0; x < zone.w; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, zone.h);
    ctx.stroke();
  }
  for (let y = 0; y < zone.h; y += 96) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(zone.w, y);
    ctx.stroke();
  }
  for (let i = 0; i < 90; i += 1) {
    const x = ((i * 353) % zone.w) + Math.sin(i) * 16;
    const y = ((i * 197) % zone.h) + Math.cos(i) * 16;
    ctx.fillStyle = i % 4 === 0 ? `${zone.accent}33` : "rgba(255,255,255,.07)";
    ctx.beginPath();
    ctx.ellipse(x, y, 18 + (i % 5) * 7, 8 + (i % 3) * 4, i, 0, Math.PI * 2);
    ctx.fill();
  }
  // Warm atmospheric dappled light pools & drifting firefly motes
  const t = performance.now() * 0.001;
  for (let i = 0; i < 18; i += 1) {
    const lx = ((i * 421) % Math.max(200, zone.w - 160)) + 80;
    const ly = ((i * 283) % Math.max(200, zone.h - 160)) + 80;
    const pool = ctx.createRadialGradient(lx, ly, 12, lx, ly, 165);
    pool.addColorStop(0, `${zone.accent}1f`);
    pool.addColorStop(0.6, `${zone.accent}09`);
    pool.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(lx, ly, 165, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 36; i += 1) {
    const fx =
      (((i * 239 + Math.sin(t * 0.55 + i) * 42) % zone.w) + zone.w) % zone.w;
    const fy =
      (((i * 173 + Math.cos(t * 0.72 + i * 1.3) * 34) % zone.h) + zone.h) %
      zone.h;
    const glow = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 2.1));
    ctx.fillStyle = `rgba(255, 246, 198, ${glow})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 2.2 + (i % 3) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  drawZoneLandmarks(zone);
  drawWeather(zone);
  drawExpeditionRift(zone);
  drawEchoTrialRift(zone);
}

function drawExpeditionRift(zone) {
  const expedition = activeExpedition();
  if (!expedition || expedition.zone !== zone.id) return;
  const modifier = expeditionModifier(expedition);
  const now = performance.now() / 1000;
  ctx.save();
  ctx.globalAlpha = 0.68;
  ctx.strokeStyle = modifier?.color || zone.accent;
  ctx.fillStyle = `${modifier?.color || zone.accent}22`;
  ctx.lineWidth = 5;
  for (let i = 0; i < 7; i += 1) {
    const x = zone.w * (0.18 + ((i * 0.13) % 0.64));
    const y = zone.h * (0.22 + ((i * 0.19) % 0.56));
    const r = 42 + ((i * 17 + expedition.floor * 9) % 46);
    ctx.beginPath();
    ctx.ellipse(
      x + Math.sin(now + i) * 18,
      y + Math.cos(now * 0.8 + i) * 18,
      r,
      r * 0.42,
      now * 0.2 + i,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
  }
  ctx.setLineDash([24, 18]);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(zone.w * 0.12, zone.h * 0.18);
  ctx.bezierCurveTo(
    zone.w * 0.36,
    zone.h * 0.12,
    zone.w * 0.55,
    zone.h * 0.84,
    zone.w * 0.88,
    zone.h * 0.58,
  );
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawEchoTrialRift(zone) {
  const trial = activeEchoTrial();
  if (!trial || trial.zone !== zone.id) return;
  const modifier = echoTrialModifier(trial);
  const now = performance.now() / 1000;
  ctx.save();
  ctx.globalAlpha = 0.58;
  ctx.strokeStyle = modifier.color;
  ctx.fillStyle = `${modifier.color}22`;
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i += 1) {
    const x = zone.w * (0.26 + ((i * 0.17) % 0.48));
    const y = zone.h * (0.24 + ((i * 0.23) % 0.52));
    const radius = 68 + i * 18 + Math.sin(now * 1.8 + i) * 9;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = `${modifier.color}11`;
  }
  ctx.restore();
}

function drawZoneLandmarks(zone) {
  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.strokeStyle = `${zone.accent}55`;
  ctx.lineWidth = 18;
  ctx.setLineDash([42, 28]);
  ctx.beginPath();
  ctx.moveTo(160, zone.h * 0.52);
  ctx.bezierCurveTo(
    zone.w * 0.28,
    zone.h * 0.34,
    zone.w * 0.58,
    zone.h * 0.72,
    zone.w - 160,
    zone.h * 0.5,
  );
  ctx.stroke();
  ctx.setLineDash([]);
  const seed = zone.id.split("").reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  for (let i = 0; i < 34; i += 1) {
    const x = ((seed * 97 + i * 311) % (zone.w - 180)) + 90;
    const y = ((seed * 53 + i * 197) % (zone.h - 180)) + 90;
    if (zone.id === "lumen") drawBuilding(x, y, zone.accent);
    else if (zone.id === "greenwood") drawTreeCluster(x, y, zone.accent);
    else if (zone.id === "saltwind") drawDockCrate(x, y, zone.accent);
    else if (zone.id === "embermine") drawMineDetail(x, y, zone.accent);
    else if (zone.id === "snowveil") drawSnowStone(x, y, zone.accent);
    else if (zone.id === "veilkeep") drawKeepPillar(x, y, zone.accent);
    else if (zone.id === "eclipse") drawCrystal(x, y, zone.accent);
    else drawRuneCircle(x, y, zone.accent);
  }
  ctx.restore();
}

function drawBuilding(x, y, color) {
  ctx.fillStyle = "rgba(9,18,31,.62)";
  ctx.fillRect(x - 34, y - 24, 68, 52);
  ctx.fillStyle = `${color}55`;
  ctx.beginPath();
  ctx.moveTo(x - 44, y - 24);
  ctx.lineTo(x, y - 58);
  ctx.lineTo(x + 44, y - 24);
  ctx.closePath();
  ctx.fill();
}

function drawTreeCluster(x, y, color) {
  ctx.fillStyle = "rgba(12,30,22,.72)";
  ctx.fillRect(x - 6, y - 10, 12, 34);
  ctx.fillStyle = `${color}88`;
  [-18, 0, 18].forEach((offset) => {
    ctx.beginPath();
    ctx.arc(x + offset, y - 20, 22, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawDockCrate(x, y, color) {
  ctx.fillStyle = "rgba(7,24,38,.66)";
  ctx.fillRect(x - 40, y - 8, 80, 16);
  ctx.fillStyle = `${color}77`;
  ctx.fillRect(x - 22, y - 34, 44, 30);
  ctx.strokeStyle = "rgba(255,255,255,.18)";
  ctx.strokeRect(x - 22, y - 34, 44, 30);
}

function drawMineDetail(x, y, color) {
  ctx.strokeStyle = `${color}66`;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - 38, y + 28);
  ctx.lineTo(x + 38, y - 28);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,122,62,.2)";
  ctx.beginPath();
  ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnowStone(x, y, color) {
  ctx.fillStyle = "rgba(240,249,255,.18)";
  ctx.beginPath();
  ctx.ellipse(x, y, 36, 18, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `${color}77`;
  ctx.stroke();
}

function drawKeepPillar(x, y, color) {
  ctx.fillStyle = "rgba(25,25,48,.72)";
  ctx.fillRect(x - 14, y - 54, 28, 88);
  ctx.fillStyle = `${color}55`;
  ctx.fillRect(x - 28, y - 62, 56, 14);
}

function drawCrystal(x, y, color) {
  ctx.fillStyle = `${color}66`;
  ctx.beginPath();
  ctx.moveTo(x, y - 48);
  ctx.lineTo(x + 24, y - 6);
  ctx.lineTo(x + 8, y + 38);
  ctx.lineTo(x - 24, y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawRuneCircle(x, y, color) {
  ctx.strokeStyle = `${color}88`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `${color}55`;
  ctx.fillRect(x - 4, y - 28, 8, 56);
}

function drawWeather(zone) {
  const now = performance.now() / 1000;
  const kind =
    zone.id === "snowveil"
      ? "snow"
      : zone.id === "embermine"
        ? "ember"
        : zone.id === "greenwood"
          ? "leaf"
          : zone.id === "eclipse"
            ? "ash"
            : "";
  if (!kind) return;
  for (let i = 0; i < 42; i += 1) {
    const x = (i * 173 + now * (kind === "snow" ? 36 : 58)) % zone.w;
    const y = (i * 251 + now * (kind === "snow" ? 62 : 34)) % zone.h;
    ctx.fillStyle =
      kind === "snow"
        ? "rgba(235,250,255,.55)"
        : kind === "ember"
          ? "rgba(255,186,90,.45)"
          : kind === "leaf"
            ? "rgba(139,230,111,.35)"
            : "rgba(208,140,255,.28)";
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      kind === "snow" ? 3 : 5,
      kind === "leaf" ? 9 : 3,
      now + i,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

function drawPortals() {
  currentZone().portals.forEach((portal) => {
    ctx.save();
    ctx.translate(portal.x, portal.y);
    const pulse = 0.72 + Math.sin(performance.now() / 380) * 0.16;
    ctx.strokeStyle = currentZone().accent;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.ellipse(0, 0, 48 * pulse, 72 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.fillRect(-34, -10, 68, 20);
    ctx.fillStyle = "#eef6ff";
    ctx.font = "700 15px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(portal.label, 0, -82);
    ctx.restore();
  });
}

function drawNpcs() {
  currentZone().npc.forEach((npc) => {
    ctx.save();
    ctx.translate(npc.x, npc.y);
    const idlePhase = performance.now() / 620 + npc.x * 0.01;
    const bob = Math.sin(idlePhase) * 2;
    drawShadow(0, 20, 28);
    ctx.translate(0, bob);
    const near = distance(state.player.x, state.player.y, npc.x, npc.y) < 96;
    const bodyColor = npc.shop ? "#ffba5a" : currentZone().accent;
    const roleColor = npcRoleColor(npc, bodyColor);
    const bondLevel = npcBondEntry(npc.id).level || 0;
    const status = npcFieldStatus(npc, near);
    if (bondLevel) {
      ctx.strokeStyle = `${bodyColor}99`;
      ctx.fillStyle = `${bodyColor}16`;
      ctx.lineWidth = 2 + Math.min(3, bondLevel);
      ctx.beginPath();
      ctx.ellipse(
        0,
        -10,
        34 + bondLevel * 3,
        18 + bondLevel,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.stroke();
    }
    drawNpcFootwork(roleColor, idlePhase, near, bondLevel);
    const npcGrad = ctx.createLinearGradient(-18, -36, 18, 22);
    npcGrad.addColorStop(0, bodyColor);
    npcGrad.addColorStop(1, "rgba(17,24,39,.86)");
    ctx.fillStyle = npcGrad;
    ctx.beginPath();
    ctx.roundRect(-18, -36, 36, 58, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.34)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.2)";
    ctx.fillRect(-14, -28, 28, 9);
    ctx.fillStyle = "#f8dcc4";
    ctx.beginPath();
    ctx.arc(0, -44, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = npc.shop ? "#7a4218" : "#263a4d";
    ctx.fillRect(-12, -56, 24, 7);
    drawNpcFace(npc, roleColor, idlePhase, near);
    ctx.fillStyle = npc.shop ? "#6b3516" : "#1d2838";
    ctx.fillRect(-20, -8, 6, 24);
    ctx.fillRect(14, -8, 6, 24);
    if (npc.shop) {
      ctx.fillStyle = "#fff7b3";
      ctx.fillRect(12, 8, 18, 14);
    }
    drawNpcOutfitDetails(npc, roleColor, bob, bondLevel);
    drawNpcAmbientGesture(npc, roleColor, idlePhase, status);
    drawNpcRoleGlyph(npc, roleColor, bondLevel);
    drawNpcInteractionCue(npc, roleColor, near, bondLevel);
    drawNpcStatusBanner(status, near, bondLevel);
    if (near) {
      ctx.strokeStyle = `${currentZone().accent}cc`;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, -10, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = "rgba(8, 16, 30, 0.72)";
    ctx.beginPath();
    ctx.roundRect(
      -Math.max(26, npc.name.length * 8 + 10),
      -80,
      Math.max(52, npc.name.length * 16 + 20),
      20,
      7,
    );
    ctx.fill();
    ctx.fillStyle = "#eef6ff";
    ctx.font = "800 13px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(npc.name, 0, -66);
    ctx.fillStyle = "#a8bdd5";
    ctx.font = "12px Malgun Gothic, sans-serif";
    ctx.fillText(
      `${npc.shop ? "상점" : npc.role}${bondLevel ? ` · 인연${bondLevel}` : ""}`,
      0,
      38,
    );
    if (near) {
      ctx.fillStyle = "#fff7b3";
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.fillText("Space/E", 0, 56);
    }
    ctx.restore();
  });
}

function npcFieldStatus(npc, near = false) {
  const quest = currentQuest();
  if (quest?.npc === npc.id) {
    const ready = questReady(quest);
    return {
      glyph: ready ? "!" : "?",
      label: ready ? "완료 보고" : quest.type === "talk" ? "첫 단서" : "의뢰인",
      color: ready ? "#f8f871" : "#48a5ff",
      important: true,
    };
  }
  const bond = npcBondSpec(npc.id);
  const entry = bond ? npcBondEntry(npc.id) : null;
  if (bond && npcBondUnlocked(bond) && entry.level < 5) {
    const cost = npcBondGiftCost(bond);
    const ready =
      state.player.gold >= cost.gold &&
      (state.player.inventory?.[cost.material] || 0) >= cost.count;
    if (ready) {
      return {
        glyph: "인",
        label: "인연 선물",
        color: "#fff7b3",
        important: true,
      };
    }
  }
  if (npc.shop) {
    return {
      glyph: "상",
      label: "상점",
      color: "#ffba5a",
      important: near,
    };
  }
  return {
    glyph: near ? "E" : "말",
    label: near ? "대화 가능" : npc.role || "주민",
    color: npcRoleColor(npc, currentZone().accent),
    important: near,
  };
}

function drawNpcFootwork(color, idlePhase, near, bondLevel) {
  const step = Math.sin(idlePhase * 1.4);
  ctx.save();
  ctx.strokeStyle = `${color}88`;
  ctx.fillStyle = near ? "rgba(255,247,179,.16)" : `${color}12`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 24, 28 + bondLevel * 2, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(17,24,39,.68)";
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.roundRect(side * 9 - 6, 15 + step * side * 1.4, 12, 13, 4);
    ctx.fill();
  });
  ctx.restore();
}

function drawNpcFace(npc, color, idlePhase, near) {
  const lookAngle = Math.atan2(state.player.y - npc.y, state.player.x - npc.x);
  const eyeShift = near ? clamp(Math.cos(lookAngle) * 2.2, -2.2, 2.2) : 0;
  const blink = Math.sin(idlePhase * 0.55 + npc.y * 0.01) > 0.96;
  ctx.save();
  ctx.fillStyle = "#111827";
  if (blink) {
    ctx.fillRect(-7 + eyeShift, -45, 5, 1.6);
    ctx.fillRect(4 + eyeShift, -45, 5, 1.6);
  } else {
    ctx.beginPath();
    ctx.arc(-5 + eyeShift, -45, 2, 0, Math.PI * 2);
    ctx.arc(7 + eyeShift, -45, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = `${color}cc`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(1 + eyeShift * 0.3, -39, 4, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.restore();
}

function drawNpcAmbientGesture(npc, color, idlePhase, status) {
  const sway = Math.sin(idlePhase * 1.2);
  ctx.save();
  ctx.strokeStyle = `${color}bb`;
  ctx.fillStyle = `${color}44`;
  ctx.lineWidth = 2;
  if (status.important) {
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, -14, 40 + Math.abs(sway) * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (npc.shop) {
    ctx.fillStyle = "#fff7b3";
    ctx.beginPath();
    ctx.moveTo(-27, -26 + sway * 2);
    ctx.lineTo(-18, -32 + sway * 2);
    ctx.lineTo(-10, -26 + sway * 2);
    ctx.lineTo(-18, -20 + sway * 2);
    ctx.closePath();
    ctx.fill();
  } else if (/기록|사제|영웅|서고/.test(npc.role || "")) {
    ctx.beginPath();
    ctx.roundRect(20, -36 + sway * 2, 15, 20, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.42)";
    ctx.beginPath();
    ctx.moveTo(24, -30 + sway * 2);
    ctx.lineTo(31, -30 + sway * 2);
    ctx.moveTo(24, -25 + sway * 2);
    ctx.lineTo(30, -25 + sway * 2);
    ctx.stroke();
  } else if (/파수|순찰|추적|정찰|방패|기사|선장/.test(npc.role || "")) {
    ctx.beginPath();
    ctx.moveTo(-27, -22);
    ctx.quadraticCurveTo(-40, -14 + sway * 3, -34, 3);
    ctx.stroke();
  }
  ctx.restore();
}

function drawNpcStatusBanner(status, near, bondLevel) {
  if (!status.important && !near && bondLevel <= 0) return;
  const width = Math.max(48, status.label.length * 10 + 24);
  const y = near ? -116 : -108;
  const pulse = 1 + Math.sin(performance.now() / 180) * 0.04;
  ctx.save();
  ctx.globalAlpha = near || status.important ? 0.96 : 0.68;
  ctx.fillStyle = "rgba(9,18,31,.88)";
  ctx.strokeStyle = `${status.color}cc`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect((-width / 2) * pulse, y, width * pulse, 22, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = status.color;
  ctx.font = "900 11px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${status.glyph} ${status.label}`, 0, y + 15);
  ctx.restore();
}

function drawNpcOutfitDetails(npc, color, bob, bondLevel) {
  const role = npc.role || "";
  const sway = Math.sin(performance.now() / 520 + npc.x * 0.015);
  ctx.save();
  ctx.strokeStyle = "rgba(17,24,39,.54)";
  ctx.lineWidth = 2;
  ctx.fillStyle = `${color}88`;
  if (npc.shop || /상|보급|시장/.test(role)) {
    ctx.beginPath();
    ctx.moveTo(-15, -18);
    ctx.lineTo(15, -18);
    ctx.lineTo(11, 12);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff7b3";
    ctx.beginPath();
    ctx.arc(20 + sway * 2, 12, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(17 + sway * 2, 14, 6, 10);
  } else if (/기록|사제|영웅/.test(role)) {
    ctx.fillStyle = `${color}55`;
    ctx.beginPath();
    ctx.moveTo(-17, -30);
    ctx.quadraticCurveTo(-31, -4 + bob, -22, 24);
    ctx.lineTo(0, 15 + bob * 0.4);
    ctx.lineTo(22, 24);
    ctx.quadraticCurveTo(31, -4 - bob, 17, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = `${color}bb`;
    ctx.beginPath();
    ctx.arc(0, -52, 18, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  } else if (/대장|장인|광부|무기|장비/.test(role)) {
    ctx.fillStyle = "rgba(255,255,255,.24)";
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.roundRect(side * 11 - 5, -30, 10, 13, 3);
      ctx.fill();
      ctx.stroke();
    });
    ctx.strokeStyle = `${color}dd`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(23, -12);
    ctx.lineTo(35, -28 + sway * 3);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(32, -32 + sway * 3, 8, 9);
  } else if (/파수|순찰|추적|정찰|방패|기사|선장/.test(role)) {
    ctx.fillStyle = `${color}66`;
    ctx.beginPath();
    ctx.moveTo(-22, -15);
    ctx.lineTo(-34, -5);
    ctx.lineTo(-30, 17);
    ctx.lineTo(-17, 21);
    ctx.lineTo(-12, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = `${color}cc`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, -8);
    ctx.lineTo(34, -24 + sway * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = `${color}44`;
    ctx.beginPath();
    ctx.ellipse(0, -19, 19, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (bondLevel >= 4) {
    ctx.strokeStyle = "#fff7b3";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(0, -11, 31 + bondLevel, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawNpcInteractionCue(npc, color, near, bondLevel) {
  const pulse = 1 + Math.sin(performance.now() / 240 + npc.x * 0.01) * 0.08;
  const active = near || bondLevel > 0;
  if (!active) return;
  ctx.save();
  ctx.globalAlpha = near ? 0.96 : 0.62;
  ctx.strokeStyle = near ? "#fff7b3" : `${color}aa`;
  ctx.fillStyle = near ? "rgba(255,247,179,.18)" : `${color}16`;
  ctx.lineWidth = near ? 3 : 2;
  ctx.beginPath();
  ctx.roundRect(-18 * pulse, -84 * pulse, 36 * pulse, 22 * pulse, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = near ? "#fff7b3" : color;
  ctx.font = "900 12px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  const role = npc.role || "";
  const glyph = npc.shop
    ? "상"
    : /기록|사제|영웅/.test(role)
      ? "서"
      : /대장|장인|광부|무기|장비/.test(role)
        ? "공"
        : /파수|순찰|추적|정찰|방패|기사|선장/.test(role)
          ? "수"
          : /연금|정보|밀상|시장/.test(role)
            ? "약"
            : "말";
  ctx.fillText(glyph, 0, -69 * pulse);
  if (bondLevel >= 3) {
    ctx.fillStyle = `${color}cc`;
    ctx.beginPath();
    ctx.arc(23, -80, 3 + Math.min(3, bondLevel), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function npcRoleColor(npc, fallback) {
  if (npc.shop) return "#ffba5a";
  const role = npc.role || "";
  if (/기록|사제|영웅/.test(role)) return "#d8f7ff";
  if (/대장|장인|광부|무기|장비/.test(role)) return "#f8f871";
  if (/파수|순찰|추적|정찰|방패|기사|선장/.test(role)) return "#53e2a8";
  if (/연금|정보|밀상|시장/.test(role)) return "#d08cff";
  return fallback;
}

function drawNpcRoleGlyph(npc, color, bondLevel) {
  const role = npc.role || "";
  ctx.save();
  ctx.strokeStyle = "rgba(17,24,39,.56)";
  ctx.lineWidth = 3;
  ctx.fillStyle = color;
  if (npc.shop || /상|보급|무기|장비/.test(role)) {
    ctx.beginPath();
    ctx.roundRect(15, 2, 18, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(24, 2, 6, Math.PI, Math.PI * 2);
    ctx.stroke();
  } else if (/기록|사제|영웅/.test(role)) {
    ctx.beginPath();
    ctx.roundRect(-30, -12, 18, 24, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.52)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-25, -6);
    ctx.lineTo(-17, -6);
    ctx.moveTo(-25, 0);
    ctx.lineTo(-18, 0);
    ctx.stroke();
  } else if (/연금|정보|밀상|시장/.test(role)) {
    ctx.beginPath();
    ctx.moveTo(-27, 12);
    ctx.lineTo(-20, -12);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.38)";
    ctx.fillRect(-23, 1, 7, 4);
  } else {
    ctx.beginPath();
    ctx.moveTo(-28, 0);
    ctx.quadraticCurveTo(-22, -16, -14, 0);
    ctx.quadraticCurveTo(-20, 12, -28, 0);
    ctx.fill();
    ctx.stroke();
  }
  if (bondLevel) {
    ctx.fillStyle = "#fff7b3";
    ctx.beginPath();
    ctx.arc(0, -64, 3 + Math.min(5, bondLevel), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDrops() {
  state.drops
    .filter((drop) => drop.zone === state.zone)
    .forEach((drop) => {
      ctx.save();
      ctx.translate(drop.x, drop.y);
      const item = ITEMS[drop.item];
      const pulse = 10 + Math.sin(performance.now() / 160) * 2;
      const color =
        drop.kind === "quest"
          ? "#f8f871"
          : drop.kind === "item"
            ? rarityInfo(item).color
            : "#ffba5a";
      drawLootBeam(drop, item, color, pulse);
      drawDropGlyph(drop, item, color, pulse);
      if (drop.count > 1) {
        ctx.fillStyle = "#eef6ff";
        ctx.font = "900 11px Malgun Gothic, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`x${drop.count}`, 0, 24);
      }
      if (
        drop.kind === "quest" ||
        isGearItem(item) ||
        item?.type === "rune" ||
        item?.rarity === "legend"
      ) {
        ctx.fillStyle = "#eef6ff";
        ctx.font = "900 11px Malgun Gothic, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(drop.label || item?.name || "", 0, -32);
      }
      ctx.restore();
    });
}

function drawLootBeam(drop, item, color, pulse) {
  if (drop.kind !== "quest" && drop.kind !== "item") return;
  const strong =
    drop.kind === "quest" ||
    isGearItem(item) ||
    item?.type === "rune" ||
    ["epic", "legend"].includes(item?.rarity);
  if (!strong) return;
  const beam = ctx.createLinearGradient(0, -86, 0, 18);
  beam.addColorStop(0, `${color}00`);
  beam.addColorStop(0.45, `${color}66`);
  beam.addColorStop(1, `${color}00`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.ellipse(0, -34, pulse * 1.45, 64, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `${color}88`;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, pulse * 1.85, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawDropGlyph(drop, item, color, pulse) {
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(255,255,255,.36)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (item?.type === "material") {
    ctx.moveTo(0, -pulse);
    ctx.lineTo(pulse, 0);
    ctx.lineTo(0, pulse);
    ctx.lineTo(-pulse, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.28)";
    ctx.fillRect(-3, -pulse * 0.62, 6, pulse * 1.24);
    return;
  }
  if (item?.type === "rune") {
    for (let i = 0; i < 6; i += 1) {
      const angle = -Math.PI / 2 + (i / 6) * Math.PI * 2;
      const x = Math.cos(angle) * pulse;
      const y = Math.sin(angle) * pulse;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.42)";
    ctx.beginPath();
    ctx.moveTo(-pulse * 0.45, 0);
    ctx.lineTo(0, -pulse * 0.5);
    ctx.lineTo(pulse * 0.45, 0);
    ctx.lineTo(0, pulse * 0.5);
    ctx.closePath();
    ctx.stroke();
    return;
  }
  if (item?.type === "weapon") {
    ctx.roundRect(-pulse * 0.18, -pulse * 1.35, pulse * 0.36, pulse * 2.2, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.34)";
    ctx.fillRect(-pulse * 0.9, pulse * 0.32, pulse * 1.8, 4);
    return;
  }
  if (item?.type === "armor") {
    ctx.moveTo(0, -pulse * 1.18);
    ctx.lineTo(pulse * 0.9, -pulse * 0.48);
    ctx.lineTo(pulse * 0.6, pulse * 0.96);
    ctx.lineTo(0, pulse * 1.32);
    ctx.lineTo(-pulse * 0.6, pulse * 0.96);
    ctx.lineTo(-pulse * 0.9, -pulse * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }
  if (item?.type === "charm") {
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.32)";
    ctx.beginPath();
    ctx.arc(0, -pulse * 0.08, pulse * 0.45, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.arc(0, 0, pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawExpeditionNodes() {
  const expedition = activeExpedition();
  if (!expedition || expedition.zone !== state.zone) return;
  const nearest = nearestExpeditionNode();
  const now = performance.now();
  (state.expeditionNodes || []).forEach((node) => {
    const meta = expeditionNodeMeta(node.kind);
    const pulse = 1 + Math.sin(now / 260 + (node.phase || 0)) * 0.12;
    const near = nearest?.id === node.id && nearest.d < 104;
    ctx.save();
    ctx.translate(node.x, node.y);
    drawShadow(0, 20, 30);
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = near ? "#fff7b3" : `${meta.color}dd`;
    ctx.fillStyle = `${meta.color}42`;
    ctx.lineWidth = near ? 4 : 2;
    ctx.beginPath();
    if (node.kind === "cache") {
      ctx.roundRect(-22 * pulse, -18 * pulse, 44 * pulse, 34 * pulse, 6);
    } else if (node.kind === "shrine") {
      ctx.moveTo(0, -30 * pulse);
      ctx.lineTo(26 * pulse, 12 * pulse);
      ctx.lineTo(0, 30 * pulse);
      ctx.lineTo(-26 * pulse, 12 * pulse);
      ctx.closePath();
    } else if (node.kind === "seal") {
      ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
    } else {
      ctx.moveTo(0, -26 * pulse);
      ctx.lineTo(22 * pulse, 0);
      ctx.lineTo(0, 26 * pulse);
      ctx.lineTo(-22 * pulse, 0);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#eef6ff";
    ctx.font = "900 13px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(meta.label, 0, -40);
    ctx.fillStyle = "#a8bdd5";
    ctx.font = "12px Malgun Gothic, sans-serif";
    ctx.fillText(meta.title, 0, 48);
    if (near) {
      ctx.fillStyle = "#fff7b3";
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.fillText("Space/E", 0, 66);
    }
    ctx.restore();
  });
}

function drawMemoryFragments() {
  const fragments = visibleMemoryFragments();
  if (!fragments.length) return;
  const nearest = nearestMemoryFragment();
  const now = performance.now();
  fragments.forEach((fragment) => {
    const pulse = 1 + Math.sin(now / 280 + fragment.x * 0.01) * 0.12;
    const near = nearest?.id === fragment.id && nearest.d < 108;
    ctx.save();
    ctx.translate(fragment.x, fragment.y);
    drawShadow(0, 20, 26);
    ctx.strokeStyle = near ? "#fff7b3" : "rgba(183,236,255,.86)";
    ctx.fillStyle = near ? "rgba(248,248,113,.22)" : "rgba(72,165,255,.2)";
    ctx.lineWidth = near ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(0, -26 * pulse);
    ctx.lineTo(22 * pulse, -4 * pulse);
    ctx.lineTo(12 * pulse, 24 * pulse);
    ctx.lineTo(-14 * pulse, 22 * pulse);
    ctx.lineTo(-22 * pulse, -4 * pulse);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#b7ecff";
    ctx.font = "900 13px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(fragment.label, 0, -38);
    if (near) {
      ctx.fillStyle = "#fff7b3";
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.fillText("Space/E", 0, 48);
    }
    ctx.restore();
  });
}

function drawForageNodes() {
  forageNodesForZone().forEach((node) => {
    const ready = forageNodeReady(node);
    const near = distance(state.player.x, state.player.y, node.x, node.y) < 108;
    const pulse = 1 + Math.sin(performance.now() / 420 + node.x * 0.01) * 0.08;
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.globalAlpha = ready ? 1 : 0.42;
    drawShadow(0, 18, 24);
    ctx.fillStyle = `${node.color}24`;
    ctx.strokeStyle = `${node.color}${ready ? "dd" : "77"}`;
    ctx.lineWidth = ready ? 3 : 2;
    ctx.beginPath();
    if (node.kind === "ore") {
      ctx.moveTo(-24 * pulse, 10);
      ctx.lineTo(-8, -28 * pulse);
      ctx.lineTo(18 * pulse, -18);
      ctx.lineTo(26, 12 * pulse);
      ctx.closePath();
    } else if (node.kind === "relic") {
      ctx.ellipse(0, -6, 24 * pulse, 32 * pulse, 0.2, 0, Math.PI * 2);
    } else {
      ctx.ellipse(0, 0, 34 * pulse, 18 * pulse, -0.25, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = node.color;
    if (node.kind === "ore") {
      ctx.fillRect(-6, -20, 12, 34);
      ctx.fillRect(-18, -4, 36, 9);
    } else {
      for (let i = 0; i < 5; i += 1) {
        const a = (Math.PI * 2 * i) / 5 + performance.now() / 1800;
        ctx.beginPath();
        ctx.ellipse(
          Math.cos(a) * 13,
          Math.sin(a) * 9 - 7,
          7,
          13,
          a,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.fillStyle = "#eef6ff";
    ctx.font = "800 12px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(node.label, 0, -42);
    ctx.fillStyle = "#a8bdd5";
    ctx.font = "11px Malgun Gothic, sans-serif";
    ctx.fillText(ITEMS[node.item]?.name || node.item, 0, 38);
    if (near) {
      ctx.fillStyle = ready ? "#fff7b3" : "#a8bdd5";
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.fillText(ready ? "Space/E 채집" : "재생성 중", 0, 56);
    }
    ctx.restore();
  });
}

function drawSecretLandmarks() {
  const secrets = visibleSecretLandmarks();
  if (!secrets.length) return;
  const nearest = nearestSecretLandmark();
  const now = performance.now();
  secrets.forEach((secret) => {
    const near = nearest?.id === secret.id && nearest.d < 112;
    const pulse = 1 + Math.sin(now / 300 + secret.zoneIndex) * 0.1;
    ctx.save();
    ctx.translate(secret.x, secret.y);
    drawShadow(0, 22, 28);
    ctx.globalAlpha = 0.94;
    ctx.strokeStyle = near ? "#fff7b3" : `${secret.color}dd`;
    ctx.fillStyle = `${secret.color}${near ? "38" : "24"}`;
    ctx.lineWidth = near ? 4 : 2.4;
    ctx.beginPath();
    if (secret.key === "cache") {
      ctx.roundRect(-26 * pulse, -18 * pulse, 52 * pulse, 36 * pulse, 7);
    } else if (secret.key === "inscription") {
      ctx.moveTo(0, -34 * pulse);
      ctx.lineTo(26 * pulse, -8 * pulse);
      ctx.lineTo(18 * pulse, 30 * pulse);
      ctx.lineTo(-18 * pulse, 30 * pulse);
      ctx.lineTo(-26 * pulse, -8 * pulse);
      ctx.closePath();
    } else {
      ctx.moveTo(0, -34 * pulse);
      ctx.lineTo(30 * pulse, 4 * pulse);
      ctx.lineTo(8 * pulse, 30 * pulse);
      ctx.lineTo(-28 * pulse, 16 * pulse);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.24)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 2);
    ctx.lineTo(16, 2);
    ctx.moveTo(0, -18);
    ctx.lineTo(0, 22);
    ctx.stroke();
    ctx.fillStyle = secret.color;
    ctx.font = "900 13px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(secret.label, 0, -46);
    ctx.fillStyle = "#a8bdd5";
    ctx.font = "11px Malgun Gothic, sans-serif";
    ctx.fillText("지역 탐색", 0, 44);
    if (near) {
      ctx.fillStyle = "#fff7b3";
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.fillText("Space/E 조사", 0, 62);
    }
    ctx.restore();
  });
}

function drawTreasureSites() {
  const sites = visibleTreasureSites();
  if (!sites.length) return;
  const nearest = nearestTreasureSite();
  const now = performance.now();
  sites.forEach((site) => {
    const near = nearest?.id === site.id && nearest.d < 116;
    const pulse = 1 + Math.sin(now / 260 + site.stageIndex) * 0.12;
    ctx.save();
    ctx.translate(site.x, site.y);
    drawShadow(0, 24, 32);
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = near ? "#fff7b3" : `${site.color}dd`;
    ctx.fillStyle = `${site.color}${near ? "3d" : "24"}`;
    ctx.lineWidth = near ? 4.5 : 2.6;
    ctx.beginPath();
    if (site.key === "cache") {
      ctx.roundRect(-30 * pulse, -18 * pulse, 60 * pulse, 36 * pulse, 7);
    } else if (site.key === "relic") {
      ctx.moveTo(0, -36 * pulse);
      ctx.lineTo(32 * pulse, -4 * pulse);
      ctx.lineTo(18 * pulse, 30 * pulse);
      ctx.lineTo(-18 * pulse, 30 * pulse);
      ctx.lineTo(-32 * pulse, -4 * pulse);
      ctx.closePath();
    } else {
      ctx.arc(0, 0, 32 * pulse, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.3)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, -2);
    ctx.lineTo(-2, 12);
    ctx.lineTo(20, -14);
    ctx.stroke();
    ctx.fillStyle = site.color;
    ctx.font = "900 13px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(site.label, 0, -48);
    ctx.fillStyle = "#a8bdd5";
    ctx.font = "11px Malgun Gothic, sans-serif";
    ctx.fillText(`지도 ${site.fragments}/${site.required}`, 0, 46);
    if (near) {
      ctx.fillStyle = "#fff7b3";
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.fillText("Space/E 발굴", 0, 64);
    }
    ctx.restore();
  });
}

function drawCampsites() {
  const camps = visibleCampsites();
  if (!camps.length) return;
  const nearest = nearestCampsite();
  const now = performance.now();
  camps.forEach((camp) => {
    const near = nearest?.id === camp.id && nearest.d < 118;
    const flame = 1 + Math.sin(now / 180 + camp.zoneIndex) * 0.12;
    ctx.save();
    ctx.translate(camp.x, camp.y);
    drawShadow(0, 24, 40);
    ctx.globalAlpha = 0.98;
    ctx.strokeStyle = near ? "#fff7b3" : `${camp.color}dd`;
    ctx.fillStyle = "rgba(9,18,31,.58)";
    ctx.lineWidth = near ? 4.5 : 2.5;
    ctx.beginPath();
    ctx.roundRect(-46, -24, 92, 52, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = `${camp.color}22`;
    ctx.beginPath();
    ctx.ellipse(0, 4, 60, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `${camp.color}99`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-38, 20);
    ctx.lineTo(-18, -12);
    ctx.lineTo(2, 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(18, 18);
    ctx.lineTo(38, -8);
    ctx.lineTo(48, 18);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,186,90,.92)";
    ctx.beginPath();
    ctx.ellipse(0, -2, 12 * flame, 22 * flame, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = camp.color;
    ctx.beginPath();
    ctx.ellipse(0, 2, 7 * flame, 14 * flame, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.32)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, 18);
    ctx.lineTo(18, -12);
    ctx.moveTo(-16, -12);
    ctx.lineTo(20, 18);
    ctx.stroke();
    ctx.fillStyle = camp.color;
    ctx.font = "900 13px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(camp.label, 0, -48);
    ctx.fillStyle = "#a8bdd5";
    ctx.font = "11px Malgun Gothic, sans-serif";
    ctx.fillText("지역 야영지", 0, 46);
    if (near) {
      ctx.fillStyle = "#fff7b3";
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.fillText("Space/E 휴식", 0, 64);
    }
    ctx.restore();
  });
}

function drawRestoredRelics() {
  const relics = restoredRelicsForZone();
  if (!relics.length) return;
  const nearest = nearestRestoredRelic();
  const now = performance.now();
  relics.forEach((relic) => {
    const near = nearest?.id === relic.id && nearest.d < 116;
    const pulse = 1 + Math.sin(now / 260 + relic.stageIndex) * 0.1;
    const glow = near ? 0.96 : 0.72;
    ctx.save();
    ctx.translate(relic.x, relic.y);
    ctx.globalAlpha = glow;
    drawShadow(0, 24, 34);
    ctx.strokeStyle = near ? "#fff7b3" : `${relic.color}dd`;
    ctx.fillStyle = `${relic.color}${near ? "36" : "22"}`;
    ctx.lineWidth = near ? 5 : 3;
    ctx.setLineDash(near ? [] : [9, 7]);
    ctx.beginPath();
    if (relic.key === "memory") {
      ctx.moveTo(0, -34 * pulse);
      ctx.lineTo(28 * pulse, -4 * pulse);
      ctx.lineTo(12 * pulse, 32 * pulse);
      ctx.lineTo(-20 * pulse, 24 * pulse);
      ctx.lineTo(-30 * pulse, -6 * pulse);
    } else if (relic.key === "ward") {
      ctx.moveTo(0, -38 * pulse);
      ctx.lineTo(32 * pulse, -16 * pulse);
      ctx.lineTo(24 * pulse, 26 * pulse);
      ctx.lineTo(0, 42 * pulse);
      ctx.lineTo(-24 * pulse, 26 * pulse);
      ctx.lineTo(-32 * pulse, -16 * pulse);
    } else {
      ctx.ellipse(0, 0, 34 * pulse, 40 * pulse, 0.18, 0, Math.PI * 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = `${relic.color}99`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 48 * pulse, now / 1200, now / 1200 + Math.PI * 1.4);
    ctx.stroke();
    ctx.fillStyle = "#eef6ff";
    ctx.font = "900 13px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    const glyph =
      relic.key === "memory" ? "기억" : relic.key === "ward" ? "수호" : "균열";
    ctx.fillText(glyph, 0, 4);
    ctx.fillStyle = relic.color;
    ctx.font = "900 12px Malgun Gothic, sans-serif";
    ctx.fillText(relic.name, 0, -54);
    if (near) {
      ctx.fillStyle = "#fff7b3";
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.fillText("Space/E", 0, 62);
    }
    ctx.restore();
  });
}

function drawWorldEvent() {
  if (activeNamedHunt()) return;
  const event = activeWorldEvent();
  if (!event) return;
  const meta = worldEventMeta(event.kind);
  const interactive = Boolean(meta.interactive);
  const near = interactive
    ? distance(state.player.x, state.player.y, event.x, event.y) < 116
    : false;
  const pulse = 1 + Math.sin(performance.now() / 230) * 0.12;
  ctx.save();
  ctx.translate(event.x, event.y);
  drawShadow(0, 24, 42);
  ctx.strokeStyle = near ? "#fff7b3" : `${meta.color}dd`;
  ctx.fillStyle = `${meta.color}36`;
  ctx.lineWidth = near ? 5 : 3;
  ctx.beginPath();
  if (interactive) {
    ctx.roundRect(-34 * pulse, -26 * pulse, 68 * pulse, 52 * pulse, 8);
  } else {
    ctx.arc(0, 0, 38 * pulse, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = meta.color;
  ctx.font = "900 15px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(meta.label, 0, -52);
  ctx.fillStyle = "#eef6ff";
  ctx.font = "800 13px Malgun Gothic, sans-serif";
  ctx.fillText(meta.title, 0, 48);
  ctx.fillStyle = "#a8bdd5";
  ctx.font = "12px Malgun Gothic, sans-serif";
  const progress = interactive
    ? "Space/E"
    : `${event.progress || 0}/${event.required}`;
  ctx.fillText(progress, 0, 66);
  ctx.restore();
}

function drawHazards() {
  state.hazards.forEach((hazard) => {
    ctx.save();
    const armed = hazard.delay <= 0;
    const color = hazard.color || "#ff5f6d";
    ctx.globalAlpha = armed ? 0.72 : 0.44;
    ctx.strokeStyle = color;
    ctx.fillStyle = armed ? `${color}44` : `${color}18`;
    ctx.lineWidth = armed ? 5 : 3;
    if (hazard.type === "line") {
      ctx.translate(hazard.x, hazard.y);
      ctx.rotate(hazard.angle || 0);
      ctx.beginPath();
      ctx.roundRect(
        0,
        -(hazard.width || 32) / 2,
        hazard.length || 120,
        hazard.width || 32,
        8,
      );
      ctx.fill();
      ctx.stroke();
      if (!armed) {
        ctx.strokeStyle = "rgba(255,255,255,.45)";
        ctx.setLineDash([12, 10]);
        ctx.strokeRect(
          0,
          -(hazard.width || 32) / 2,
          hazard.length || 120,
          hazard.width || 32,
        );
      }
    } else if (hazard.type === "projectile") {
      ctx.beginPath();
      ctx.arc(hazard.x, hazard.y, hazard.radius || 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.38)";
      ctx.beginPath();
      ctx.arc(
        hazard.x - (hazard.vx || 0) * 0.018,
        hazard.y - (hazard.vy || 0) * 0.018,
        (hazard.radius || 14) * 0.45,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    } else {
      const pulse = 1 + Math.sin(performance.now() / 120) * 0.08;
      ctx.beginPath();
      ctx.arc(
        hazard.x,
        hazard.y,
        (hazard.radius || 40) * pulse,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.stroke();
      if (!armed) {
        ctx.strokeStyle = "rgba(255,255,255,.52)";
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(hazard.x, hazard.y, hazard.radius || 40, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
}

function drawEnemies() {
  state.enemies.forEach((enemy) => {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    const bob = Math.sin((enemy.step || 0) + (enemy.phase || 0)) * 3;
    const profile = enemyVisualProfile(enemy);
    const affix = enemyEliteAffix(enemy);
    drawShadow(0, profile.shadowY, profile.shadowRadius);
    drawEnemyGroundAura(enemy, profile);
    drawEnemySeparationCue(enemy);
    drawEnemyResearchAura(enemy, profile);
    drawEnemyHuntPlanMark(enemy, profile);
    drawEnemyEchoTrialAura(enemy, profile);
    drawEnemyNamedHuntAura(enemy, profile);
    ctx.translate(0, bob);
    drawEnemyMotionLines(enemy, profile);
    if (affix) {
      const pulse = 1 + Math.sin(performance.now() / 180 + enemy.phase) * 0.08;
      ctx.strokeStyle = `${affix.color}aa`;
      ctx.fillStyle = `${affix.color}18`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.ellipse(0, -8, 34 * pulse, 48 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = affix.color;
      ctx.font = "900 12px Malgun Gothic, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(affix.name, 0, -66);
    }
    if (enemy.windup > 0) drawEnemyAttackIntent(enemy, profile);
    if (enemy.swing > 0) {
      ctx.strokeStyle = "rgba(255,245,180,.78)";
      ctx.lineWidth = enemy.boss ? 9 : 6;
      ctx.beginPath();
      ctx.arc(0, -8, enemy.boss ? 82 : 58, -0.4, Math.PI * 0.8);
      ctx.stroke();
    }
    if (enemy.cast > 0) {
      ctx.strokeStyle = `${enemy.color}dd`;
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, -8, enemy.boss ? 68 : 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = enemy.hit > 0 ? "#fff" : profile.bodyColor;
    ctx.beginPath();
    ctx.roundRect(
      enemy.boss ? -30 : -20,
      enemy.boss ? -46 : -32,
      enemy.boss ? 60 : 40,
      enemy.boss ? 72 : 52,
      12,
    );
    ctx.fill();
    const shine = ctx.createLinearGradient(-24, -46, 24, 18);
    shine.addColorStop(0, "rgba(255,255,255,.28)");
    shine.addColorStop(0.55, "rgba(255,255,255,.04)");
    shine.addColorStop(1, "rgba(0,0,0,.18)");
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.roundRect(
      enemy.boss ? -30 : -20,
      enemy.boss ? -46 : -32,
      enemy.boss ? 60 : 40,
      enemy.boss ? 72 : 52,
      12,
    );
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.36)";
    ctx.lineWidth = 4;
    ctx.stroke();
    drawEnemyBodyDepth(enemy, profile);
    drawEnemyLimbMotion(enemy, profile, bob);
    drawEnemyDetail(enemy, profile, bob);
    drawEnemyWeaponCue(enemy, profile);
    drawEnemyResearchWeakpoint(enemy, profile);
    ctx.fillStyle = "rgba(255,255,255,.26)";
    ctx.fillRect(
      enemy.boss ? -20 : -14,
      enemy.boss ? -34 : -24,
      enemy.boss ? 40 : 28,
      9,
    );
    ctx.fillStyle = "#101827";
    ctx.beginPath();
    ctx.arc(-8, enemy.boss ? -16 : -12, 3, 0, Math.PI * 2);
    ctx.arc(10, enemy.boss ? -16 : -12, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111827";
    ctx.fillRect(-24, -58, 48, 6);
    ctx.fillStyle = "#ff5f6d";
    ctx.fillRect(-24, -58, 48 * Math.max(0, enemy.hp / enemy.maxHp), 6);
    if (enemy.boss || affix) {
      ctx.fillStyle = "#eef6ff";
      ctx.font = enemy.boss
        ? "800 14px Malgun Gothic, sans-serif"
        : "800 12px Malgun Gothic, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(enemy.name, 0, enemy.boss ? -72 : -82);
    }
    ctx.restore();
  });
}

function enemyVisualProfile(enemy) {
  const boss = !!enemy.boss;
  const profiles = {
    slime: { bodyColor: "#55e6b4", accent: "#b9ffe5", family: "beast" },
    wolf: { bodyColor: "#78d661", accent: "#d6ff93", family: "beast" },
    thorn: { bodyColor: "#7fe597", accent: "#fff7b3", family: "spirit" },
    raider: { bodyColor: "#dd8a3d", accent: "#fff0b8", family: "soldier" },
    mist: { bodyColor: "#56d7ff", accent: "#d8f7ff", family: "spirit" },
    golem: { bodyColor: "#b96035", accent: "#ffba5a", family: "construct" },
    wraith: { bodyColor: "#a8dfff", accent: "#e9fbff", family: "spirit" },
    knight: { bodyColor: "#a875df", accent: "#f0d7ff", family: "soldier" },
    shade: { bodyColor: "#d94b68", accent: "#ffd0dc", family: "spirit" },
    archon: { bodyColor: "#e9df73", accent: "#ffffff", family: "celestial" },
    stalker: { bodyColor: "#66dc88", accent: "#d3ffdd", family: "beast" },
    duelist: { bodyColor: "#df845e", accent: "#fff0dc", family: "soldier" },
    siren: { bodyColor: "#53cdeb", accent: "#dcf9ff", family: "celestial" },
    automaton: {
      bodyColor: "#9873df",
      accent: "#eadcff",
      family: "construct",
    },
    alchemist: { bodyColor: "#bf77de", accent: "#ffe6a8", family: "soldier" },
    sentinel: {
      bodyColor: "#ded36b",
      accent: "#ffffff",
      family: "construct",
    },
    seraph: { bodyColor: "#d4eff6", accent: "#fff7b3", family: "celestial" },
    voidbeast: { bodyColor: "#8969db", accent: "#f0d7ff", family: "spirit" },
  };
  const profile = profiles[enemy.type] || {
    bodyColor: enemy.color,
    accent: "#eef6ff",
    family: "beast",
  };
  return {
    ...profile,
    shadowY: boss ? 30 : profile.family === "spirit" ? 28 : 24,
    shadowRadius: boss ? 54 : profile.family === "construct" ? 38 : 32,
  };
}

function drawEnemySeparationCue(enemy) {
  if (!enemy.separateFlash) return;
  const ratio = clamp(enemy.separateFlash / 0.28, 0, 1);
  const radius = enemyRadius(enemy) + 14 + (1 - ratio) * 12;
  ctx.save();
  ctx.globalAlpha = 0.24 + ratio * 0.46;
  ctx.strokeStyle = "#53e2a8";
  ctx.fillStyle = "rgba(83,226,168,.08)";
  ctx.lineWidth = enemy.boss ? 4 : 3;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.ellipse(
    0,
    enemy.boss ? 31 : 25,
    radius * 1.18,
    radius * 0.36,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawEnemyAttackIntent(enemy, profile) {
  const progress = 1 - enemy.windup / (enemy.windupMax || enemy.windup || 1);
  const pulse = 1 + progress * 0.16;
  const radius = (enemy.boss ? 76 : 54) * pulse;
  const angle =
    enemy.windupAngle ||
    Math.atan2(state.player.y - enemy.y, state.player.x - enemy.x);
  const fillColor = enemy.boss
    ? "rgba(255,95,109,.24)"
    : "rgba(255,95,109,.16)";
  ctx.save();
  ctx.strokeStyle = enemy.boss
    ? "rgba(255,186,90,.88)"
    : "rgba(255,95,109,.76)";
  ctx.fillStyle = fillColor;
  ctx.lineWidth = enemy.boss ? 5 : 3;
  ctx.beginPath();
  ctx.arc(0, -8, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.rotate(angle);
  ctx.fillStyle = enemy.boss ? "rgba(255,186,90,.2)" : `${profile.bodyColor}22`;
  ctx.strokeStyle = enemy.boss
    ? "rgba(255,245,180,.9)"
    : "rgba(255,245,180,.72)";
  ctx.beginPath();
  ctx.moveTo(20, -16);
  ctx.lineTo(radius + (enemy.boss ? 64 : 42), 0);
  ctx.lineTo(20, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawEnemyGroundAura(enemy, profile) {
  const healthRate = enemy.maxHp ? enemy.hp / enemy.maxHp : 1;
  const pulse = 1 + Math.sin(performance.now() / 240 + enemy.phase) * 0.08;
  ctx.save();
  ctx.fillStyle = `${profile.bodyColor}12`;
  ctx.strokeStyle = `${profile.accent}55`;
  ctx.lineWidth = enemy.boss ? 3 : 2;
  ctx.setLineDash(profile.family === "spirit" ? [6, 8] : []);
  ctx.beginPath();
  ctx.ellipse(
    0,
    enemy.boss ? 30 : 24,
    (enemy.boss ? 58 : 38) * pulse,
    (enemy.boss ? 18 : 12) * pulse,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  if (healthRate < 0.35) {
    ctx.strokeStyle = "rgba(255,95,109,.62)";
    ctx.beginPath();
    ctx.arc(0, enemy.boss ? 3 : 0, enemy.boss ? 48 : 34, 0.15, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemyResearchAura(enemy, profile) {
  const tier = bestiaryResearchTier(enemy.type);
  if (!tier) return;
  const color = tier >= 4 ? "#f8f871" : tier >= 3 ? "#b7ecff" : "#53e2a8";
  const pulse = 1 + Math.sin(performance.now() / 210 + enemy.phase) * 0.08;
  const radius = enemy.boss ? 64 : 42;
  ctx.save();
  ctx.globalAlpha = 0.42 + tier * 0.08;
  ctx.strokeStyle = color;
  ctx.fillStyle = `${color}14`;
  ctx.lineWidth = 1.5 + tier * 0.35;
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  ctx.ellipse(
    0,
    enemy.boss ? 30 : 25,
    radius * pulse,
    (enemy.boss ? 22 : 15) * pulse,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < tier; i += 1) {
    const angle = performance.now() / 640 + i * ((Math.PI * 2) / tier);
    const x = Math.cos(angle) * (radius * 0.72);
    const y = (enemy.boss ? 30 : 25) + Math.sin(angle) * 10;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 2.5 + tier * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawEnemyHuntPlanMark(enemy, profile) {
  const plan = activeHuntPlanForEnemy(enemy);
  if (!plan) return;
  const color = plan.type.color;
  const pulse = 1 + Math.sin(performance.now() / 170 + enemy.phase) * 0.09;
  const radius = enemy.boss ? 72 : 48;
  const y = enemy.boss ? 32 : 27;
  ctx.save();
  ctx.globalAlpha = 0.86;
  ctx.strokeStyle = color;
  ctx.fillStyle = `${color}18`;
  ctx.lineWidth = enemy.boss ? 4 : 3;
  ctx.setLineDash([12, 7]);
  ctx.beginPath();
  ctx.ellipse(
    0,
    y,
    radius * pulse,
    (enemy.boss ? 25 : 17) * pulse,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(performance.now() / 720 + enemy.phase);
  for (let i = 0; i < 4; i += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(radius * 0.52, y * 0.12);
    ctx.lineTo(radius * 0.82, y * 0.12);
    ctx.stroke();
  }
  ctx.rotate(-(performance.now() / 720 + enemy.phase));
  ctx.fillStyle = "#101827";
  ctx.strokeStyle = `${color}dd`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-23, enemy.boss ? -94 : -76, 46, 18, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = "900 11px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(plan.type.label, 0, enemy.boss ? -81 : -63);
  ctx.restore();
}

function drawEnemyEchoTrialAura(enemy, profile) {
  if (!enemy.echoTrial) return;
  const color = enemy.color || profile.accent;
  const pulse = 1 + Math.sin(performance.now() / 180 + enemy.phase) * 0.08;
  const radius = enemy.boss ? 86 : 58;
  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.strokeStyle = `${color}cc`;
  ctx.fillStyle = `${color}12`;
  ctx.lineWidth = enemy.boss ? 4 : 3;
  ctx.setLineDash([16, 8]);
  ctx.beginPath();
  ctx.ellipse(
    0,
    enemy.boss ? 32 : 26,
    radius * pulse,
    (enemy.boss ? 29 : 20) * pulse,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 3; i += 1) {
    const angle = performance.now() / 520 + enemy.phase + i * 2.094;
    const x = Math.cos(angle) * radius * 0.54;
    const y = (enemy.boss ? 30 : 24) + Math.sin(angle) * 14;
    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(17,24,39,.62)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x + 6, y);
    ctx.lineTo(x, y + 7);
    ctx.lineTo(x - 6, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = "#101827";
  ctx.strokeStyle = `${color}dd`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-15, enemy.boss ? -104 : -86, 30, 20, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = "900 12px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("회", 0, enemy.boss ? -90 : -72);
  ctx.restore();
}

function drawEnemyNamedHuntAura(enemy, profile) {
  if (!enemy.namedHuntId) return;
  const hunt = namedHuntSpec(enemy.namedHuntId);
  const color = hunt?.color || profile.accent;
  const pulse = 1 + Math.sin(performance.now() / 150 + enemy.phase) * 0.08;
  const radius = enemy.boss ? 92 : 62;
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = `${color}dd`;
  ctx.fillStyle = `${color}16`;
  ctx.lineWidth = enemy.boss ? 5 : 3;
  ctx.setLineDash([6, 5, 18, 5]);
  ctx.beginPath();
  ctx.ellipse(
    0,
    enemy.boss ? 34 : 26,
    radius * pulse,
    31 * pulse,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#101827";
  ctx.strokeStyle = `${color}ee`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-18, enemy.boss ? -112 : -92, 36, 22, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = "900 12px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("강", 0, enemy.boss ? -97 : -77);
  ctx.beginPath();
  ctx.moveTo(-22, enemy.boss ? -118 : -98);
  ctx.lineTo(0, enemy.boss ? -134 : -112);
  ctx.lineTo(22, enemy.boss ? -118 : -98);
  ctx.stroke();
  ctx.restore();
}

function drawEnemyMotionLines(enemy, profile) {
  if (enemy.windup > 0 || enemy.cast > 0 || enemy.swing > 0) return;
  const gap = distance(enemy.x, enemy.y, state.player.x, state.player.y);
  if (gap < 120 || gap > 720) return;
  const angle = Math.atan2(state.player.y - enemy.y, state.player.x - enemy.x);
  const lines = profile.family === "beast" ? 4 : 3;
  ctx.save();
  ctx.rotate(angle + Math.PI);
  ctx.strokeStyle = `${profile.accent}55`;
  ctx.lineWidth = profile.family === "construct" ? 3 : 2;
  for (let i = 0; i < lines; i += 1) {
    const y = -22 + i * 13;
    ctx.beginPath();
    ctx.moveTo(22 + i * 4, y);
    ctx.lineTo(44 + i * 7, y + Math.sin(enemy.step || 0) * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemyBodyDepth(enemy, profile) {
  const boss = !!enemy.boss;
  const w = boss ? 60 : 40;
  const h = boss ? 72 : 52;
  const x = boss ? -30 : -20;
  const y = boss ? -46 : -32;
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(255,255,255,.18)";
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 7, w * 0.36, h * 0.52, 7);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.18)";
  ctx.beginPath();
  ctx.roundRect(x + w * 0.58, y + 10, w * 0.28, h * 0.64, 7);
  ctx.fill();
  ctx.strokeStyle = `${profile.accent}66`;
  ctx.lineWidth = boss ? 3 : 2;
  ctx.beginPath();
  ctx.moveTo(x + 7, y + h - 9);
  ctx.quadraticCurveTo(0, y + h + 4, x + w - 7, y + h - 9);
  ctx.stroke();
  if (enemy.boss) {
    ctx.strokeStyle = `${profile.accent}88`;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.ellipse(0, -10, 42, 54, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawEnemyLimbMotion(enemy, profile, bob = 0) {
  const boss = !!enemy.boss;
  const swing = Math.sin((enemy.step || 0) + enemy.phase);
  const armLength = boss ? 40 : 28;
  const legLength = boss ? 30 : 22;
  const active = enemy.windup > 0 || enemy.swing > 0 || enemy.cast > 0;
  ctx.save();
  ctx.strokeStyle = "rgba(17,24,39,.58)";
  ctx.lineCap = "round";
  ctx.lineWidth = boss ? 8 : 6;
  [-1, 1].forEach((side) => {
    const armY = boss ? -22 : -14;
    const attackReach = active && side > 0 ? 14 : 0;
    ctx.beginPath();
    ctx.moveTo(side * (boss ? 28 : 18), armY);
    ctx.quadraticCurveTo(
      side * (34 + attackReach),
      armY + 10 + swing * side * 5,
      side * armLength,
      armY + 27 + swing * side * 4,
    );
    ctx.stroke();
  });
  ctx.strokeStyle = `${profile.accent}99`;
  ctx.lineWidth = boss ? 4 : 3;
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.moveTo(side * (boss ? 15 : 10), boss ? 24 : 18);
    ctx.quadraticCurveTo(
      side * (18 + Math.abs(swing) * 4),
      legLength + bob * 0.4,
      side * (boss ? 25 : 17),
      legLength + 10 - swing * side * 4,
    );
    ctx.stroke();
  });
  if (profile.family === "construct") {
    ctx.fillStyle = `${profile.accent}66`;
    [-1, 1].forEach((side) => {
      ctx.fillRect(side * (boss ? 33 : 23) - 4, boss ? 2 : 4, 8, 16);
    });
  }
  ctx.restore();
}

function drawEnemyWeaponCue(enemy, profile) {
  if (
    ![
      "raider",
      "knight",
      "duelist",
      "alchemist",
      "sentinel",
      "archon",
    ].includes(enemy.type)
  )
    return;
  const bossReach = enemy.boss ? 1.25 : 1;
  ctx.save();
  ctx.strokeStyle = "rgba(17,24,39,.62)";
  ctx.lineWidth = enemy.type === "duelist" ? 4 : 6;
  ctx.beginPath();
  if (enemy.type === "alchemist") {
    ctx.moveTo(18, -24);
    ctx.lineTo(28, 16);
    ctx.stroke();
    ctx.fillStyle = profile.accent;
    ctx.beginPath();
    ctx.arc(30, 18, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(18, -8);
    ctx.lineTo((enemy.type === "duelist" ? 58 : 48) * bossReach, -22);
    ctx.stroke();
    ctx.strokeStyle = profile.accent;
    ctx.lineWidth = enemy.type === "duelist" ? 2 : 3;
    ctx.beginPath();
    ctx.moveTo(22, -9);
    ctx.lineTo((enemy.type === "duelist" ? 60 : 50) * bossReach, -23);
    ctx.stroke();
  }
  if (["knight", "sentinel", "archon"].includes(enemy.type)) {
    ctx.fillStyle = `${profile.accent}88`;
    ctx.beginPath();
    ctx.moveTo(-26, -15);
    ctx.lineTo(-40, -5);
    ctx.lineTo(-34, 16);
    ctx.lineTo(-20, 18);
    ctx.lineTo(-16, -6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawEnemyResearchWeakpoint(enemy, profile) {
  const tier = bestiaryResearchTier(enemy.type);
  if (tier < 3) return;
  const color = tier >= 4 ? "#f8f871" : "#b7ecff";
  const y = enemy.boss ? -18 : -12;
  const size = enemy.boss ? 10 : 8;
  const pulse = 1 + Math.sin(performance.now() / 160 + enemy.phase) * 0.12;
  ctx.save();
  ctx.fillStyle = `${color}dd`;
  ctx.strokeStyle = "rgba(17,24,39,.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, y - size * pulse);
  ctx.lineTo(size * pulse, y);
  ctx.lineTo(0, y + size * pulse);
  ctx.lineTo(-size * pulse, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (tier >= 4) {
    ctx.fillStyle = "#111827";
    ctx.font = "900 9px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("약", 0, y + 3);
  }
  ctx.restore();
}

function drawEnemyDetail(enemy, profile = enemyVisualProfile(enemy), bob = 0) {
  ctx.save();
  ctx.strokeStyle = "rgba(17,24,39,.58)";
  ctx.lineWidth = enemy.boss ? 7 : 5;
  ctx.fillStyle = `${profile.accent}44`;
  if (enemy.type === "slime") {
    ctx.fillStyle = "rgba(255,255,255,.28)";
    [-12, 4, 17].forEach((x, index) => {
      ctx.beginPath();
      ctx.arc(
        x,
        -4 + index * 5 + Math.sin(bob + index) * 2,
        5 + index,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    });
    ctx.fillStyle = "#fff7b3";
    ctx.beginPath();
    ctx.moveTo(-10, -38);
    ctx.lineTo(-4, -50);
    ctx.lineTo(2, -38);
    ctx.lineTo(9, -50);
    ctx.lineTo(14, -37);
    ctx.closePath();
    ctx.fill();
  } else if (["wolf", "stalker"].includes(enemy.type)) {
    ctx.fillStyle = "rgba(255,255,255,.2)";
    ctx.beginPath();
    ctx.moveTo(-18, -34);
    ctx.lineTo(-6, -54);
    ctx.lineTo(2, -32);
    ctx.moveTo(18, -34);
    ctx.lineTo(8, -54);
    ctx.lineTo(-2, -32);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, 10);
    ctx.quadraticCurveTo(48, 8, 42, -18);
    ctx.stroke();
    if (enemy.type === "stalker") {
      ctx.strokeStyle = `${profile.accent}99`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-20, 14);
      ctx.quadraticCurveTo(-44, 4, -36, -18);
      ctx.stroke();
    }
  } else if (enemy.type === "thorn") {
    ctx.strokeStyle = `${profile.accent}aa`;
    ctx.lineWidth = 3;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(side * 12, 16);
      ctx.lineTo(side * 28, -32);
      ctx.lineTo(side * 18, -20);
      ctx.moveTo(side * 22, -14);
      ctx.lineTo(side * 38, -24);
      ctx.stroke();
    });
  } else if (["golem", "automaton", "sentinel"].includes(enemy.type)) {
    ctx.strokeStyle = "rgba(255,255,255,.28)";
    ctx.beginPath();
    ctx.moveTo(-16, -18);
    ctx.lineTo(18, 16);
    ctx.moveTo(18, -18);
    ctx.lineTo(-14, 18);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.22)";
    ctx.fillRect(-8, 2, 16, 12);
    if (enemy.type === "automaton") {
      ctx.strokeStyle = profile.accent;
      ctx.lineWidth = 2;
      [-11, 11].forEach((x) => {
        ctx.beginPath();
        ctx.arc(x, -4, 8, 0, Math.PI * 2);
        ctx.stroke();
      });
    }
    if (enemy.type === "sentinel") {
      ctx.fillStyle = `${profile.accent}aa`;
      ctx.beginPath();
      for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
        const x = Math.cos(a) * 17;
        const y = -18 + Math.sin(a) * 17;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
  } else if (["mist", "wraith", "shade", "voidbeast"].includes(enemy.type)) {
    ctx.strokeStyle = `${profile.accent}aa`;
    ctx.beginPath();
    ctx.arc(0, -10, enemy.boss ? 42 : 30, 0.2, Math.PI * 1.45);
    ctx.stroke();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = profile.bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 20, enemy.boss ? 40 : 28, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = `${profile.accent}88`;
    [-1, 0, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(side * 9, 12);
      ctx.quadraticCurveTo(side * 30, 34, side * 15, 45);
      ctx.stroke();
    });
  } else if (["siren", "seraph", "archon"].includes(enemy.type)) {
    ctx.fillStyle = "rgba(255,255,255,.24)";
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.moveTo(side * 12, -18);
      ctx.quadraticCurveTo(side * 58, -40, side * 34, 12);
      ctx.quadraticCurveTo(side * 22, 2, side * 12, -18);
      ctx.fill();
    });
    ctx.strokeStyle = `${profile.accent}aa`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -52, enemy.boss ? 24 : 17, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (
    ["raider", "knight", "duelist", "alchemist"].includes(enemy.type)
  ) {
    ctx.strokeStyle = `${profile.accent}aa`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-13, -24);
    ctx.lineTo(13, -24);
    ctx.moveTo(-10, -14);
    ctx.lineTo(10, -14);
    ctx.stroke();
    if (enemy.type === "alchemist") {
      ctx.fillStyle = "#53e2a8";
      ctx.fillRect(-17, 6, 8, 14);
      ctx.fillStyle = "#ffba5a";
      ctx.fillRect(9, 8, 8, 12);
    }
  } else {
    ctx.strokeStyle = "rgba(255,255,255,.24)";
    ctx.beginPath();
    ctx.moveTo(-22, 6);
    ctx.lineTo(22, 6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCompanion() {
  const companion = activeCompanion();
  const pos = state.companionPosition;
  if (!companion || !pos) return;
  const { spec, entry } = companion;
  const bob = Math.sin(pos.phase || 0) * 2.4;
  ctx.save();
  ctx.translate(pos.x, pos.y + bob);
  drawShadow(0, 22, 26);
  if (pos.attackFlash > 0 && pos.attackTarget) {
    ctx.strokeStyle = `${spec.color}cc`;
    ctx.lineWidth = spec.melee ? 8 : 5;
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(pos.attackTarget.x - pos.x, pos.attackTarget.y - pos.y - 24);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath();
  ctx.roundRect(-15, -30, 30, 44, 8);
  ctx.fill();
  const robe = ctx.createLinearGradient(-14, -34, 14, 18);
  robe.addColorStop(0, spec.color);
  robe.addColorStop(1, "rgba(17,24,39,.88)");
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.roundRect(-12, -32, 24, 42, 8);
  ctx.fill();
  drawCompanionMotionDetails(spec, entry, bob);
  drawCompanionSigil(spec, entry);
  ctx.fillStyle = "#e8c19a";
  ctx.beginPath();
  ctx.arc(0, -42, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.arc(0, -47, 11, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = spec.color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (spec.melee) {
    ctx.moveTo(14, -18);
    ctx.lineTo(33, -34);
  } else {
    ctx.moveTo(14, -20);
    ctx.lineTo(30, 4);
  }
  ctx.stroke();
  ctx.fillStyle = "#eef6ff";
  ctx.font = "800 11px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${spec.name} Lv.${entry.level || 1}`, 0, -58);
  ctx.restore();
}

function drawCompanionMotionDetails(spec, entry, bob = 0) {
  const rank = Math.min(5, entry.level || 1);
  const sway = Math.sin((state.playSeconds || 0) * 3 + rank);
  ctx.save();
  ctx.strokeStyle = `${spec.accent}99`;
  ctx.fillStyle = `${spec.color}33`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, -27);
  ctx.quadraticCurveTo(-25, -2 + bob, -16, 18);
  ctx.lineTo(0, 9 + bob * 0.4);
  ctx.lineTo(16, 18);
  ctx.quadraticCurveTo(25, -2 - bob, 12, -27);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = spec.melee ? `${spec.color}dd` : `${spec.accent}dd`;
  ctx.lineWidth = spec.melee ? 4 : 3;
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.moveTo(side * 11, -17);
    ctx.quadraticCurveTo(
      side * (21 + rank),
      -5 + sway * side * 2,
      side * (21 + rank * 2),
      11 + sway * side * 2,
    );
    ctx.stroke();
  });
  if (rank >= 4) {
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(0, -55, 3 + rank * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCompanionSigil(spec, entry) {
  const rank = Math.min(5, entry.level || 1);
  ctx.save();
  ctx.strokeStyle = `${spec.accent}aa`;
  ctx.fillStyle = `${spec.color}44`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -12, 17, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = spec.accent;
  for (let i = 0; i < rank; i += 1) {
    const x = -8 + i * 4;
    ctx.beginPath();
    ctx.arc(x, -12, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!spec.melee) {
    ctx.strokeStyle = `${spec.color}cc`;
    ctx.beginPath();
    ctx.arc(0, -45, 17, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer() {
  const p = state.player;
  const weapon = ITEMS[p.equipment?.weapon];
  const armor = ITEMS[p.equipment?.armor];
  const charm = ITEMS[p.equipment?.charm];
  const armorColor = armor ? rarityInfo(armor).color : currentZone().accent;
  const weaponColor = weapon ? rarityInfo(weapon).color : "#eef6ff";
  const walk = Math.sin(p.walkPhase || 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  drawShadow(0, 25, 36);
  drawPlayerActiveBuffAuras();
  drawPlayerRelicAura();
  drawPlayerHurtFlash(p.hurtFlash || 0);
  drawPlayerMotionAfterimage(p, armorColor, weaponColor);
  const setAura = activeEquipmentSets().filter(
    (set) => set.activeBonuses.length,
  );
  if (setAura.length) {
    const now = performance.now() / 1000;
    setAura.slice(0, 2).forEach((set, index) => {
      ctx.save();
      ctx.rotate(now * (index % 2 ? -0.7 : 0.7));
      ctx.strokeStyle = `${set.color}88`;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.ellipse(0, -6, 46 + index * 9, 22 + index * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }
  const craftedGlow = [
    p.equipment?.weapon,
    p.equipment?.armor,
    p.equipment?.charm,
  ].filter(isCraftedGear);
  if (craftedGlow.length) {
    const now = performance.now() / 1000;
    ctx.save();
    ctx.strokeStyle = "rgba(255,186,90,.72)";
    ctx.fillStyle = "rgba(255,248,113,.78)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(
      0,
      -7,
      36 + craftedGlow.length * 5,
      16 + craftedGlow.length * 2,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    craftedGlow.slice(0, 3).forEach((_, index) => {
      const angle = now * 1.4 + (index / craftedGlow.length) * Math.PI * 2;
      const x = Math.cos(angle) * (28 + index * 7);
      const y = Math.sin(angle) * 13 - 14;
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 5, y);
      ctx.lineTo(x, y + 6);
      ctx.lineTo(x - 5, y);
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
  }
  drawPlayerRuneOrbit();
  drawPlayerCharmOrbit(charm);
  ctx.translate(0, walk * 2);
  if (p.invuln > 0) {
    ctx.strokeStyle = "rgba(255,255,255,.72)";
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -10, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (p.oathShield > 0) {
    ctx.strokeStyle = "rgba(83,226,168,.72)";
    ctx.fillStyle = "rgba(83,226,168,.08)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -10, 48 + Math.sin(performance.now() / 120) * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (p.dashTime > 0) {
    ctx.strokeStyle = "rgba(72,165,255,.45)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-p.dashVx * 70, -p.dashVy * 70 - 6);
    ctx.lineTo(0, -6);
    ctx.stroke();
  }
  ctx.rotate(p.facing);
  drawPlayerFootwork(walk, p.dashTime > 0, armorColor);
  drawPlayerCloak(armor, armorColor, walk);
  ctx.strokeStyle = "rgba(0,0,0,.34)";
  ctx.lineWidth = 5;
  ctx.fillStyle = "#1c293d";
  ctx.beginPath();
  ctx.roundRect(-18, -28, 36, 54, 8);
  ctx.fill();
  ctx.stroke();
  const armorGrad = ctx.createLinearGradient(-16, -32, 16, 24);
  armorGrad.addColorStop(0, armorColor);
  armorGrad.addColorStop(1, "rgba(17,24,39,.82)");
  ctx.fillStyle = armorGrad;
  ctx.fillRect(-10, -34, 20, 23);
  drawArmorPanels(armor, armorColor);
  ctx.fillStyle = "#d08cff";
  ctx.fillRect(-20, -10 + walk * 2, 7, 26);
  ctx.fillRect(13, -10 - walk * 2, 7, 26);
  ctx.fillStyle = "#263a4d";
  ctx.fillRect(-12, 18 - walk * 2, 8, 18);
  ctx.fillRect(4, 18 + walk * 2, 8, 18);
  drawPlayerStanceDetails(
    p,
    weapon,
    armor,
    charm,
    armorColor,
    weaponColor,
    walk,
  );
  ctx.fillStyle = "#d9b08c";
  ctx.beginPath();
  ctx.arc(0, -42, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2c1f31";
  ctx.beginPath();
  ctx.arc(0, -47, 14, Math.PI, Math.PI * 2);
  ctx.fill();
  drawPlayerFaceHighlights(weaponColor, armorColor, charm);
  drawPlayerEquipmentCrest(weapon, armor, charm, weaponColor, armorColor);
  drawPlayerWeapon(weapon, weaponColor);
  if (attackFlash > 0) {
    drawPlayerAttackTrail(weapon, weaponColor);
  }
  ctx.restore();
}

function drawPlayerHurtFlash(flash) {
  if (flash <= 0) return;
  const alpha = Math.max(0, Math.min(1, flash / 0.34));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "rgba(255,95,109,.88)";
  ctx.fillStyle = "rgba(255,95,109,.16)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, -12, 44 + (1 - alpha) * 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.68)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-24, -38);
  ctx.lineTo(20, 20);
  ctx.moveTo(24, -34);
  ctx.lineTo(-18, 16);
  ctx.stroke();
  ctx.restore();
}

function drawPlayerMotionAfterimage(player, armorColor, weaponColor) {
  const moving = Math.abs(Math.sin(player.walkPhase || 0)) > 0.74;
  const dashing = player.dashTime > 0;
  if (!moving && !dashing) return;
  const vx = Math.cos(player.facing || 0);
  const vy = Math.sin(player.facing || 0);
  const copies = dashing ? 4 : 2;
  ctx.save();
  for (let index = copies; index >= 1; index -= 1) {
    const distanceBack = index * (dashing ? 19 : 9);
    ctx.save();
    ctx.globalAlpha = (dashing ? 0.2 : 0.08) * (copies - index + 1);
    ctx.translate(-vx * distanceBack, -vy * distanceBack);
    ctx.rotate(player.facing || 0);
    ctx.fillStyle = index % 2 ? `${armorColor}88` : `${weaponColor}77`;
    ctx.beginPath();
    ctx.roundRect(-15, -32, 30, 50, 8);
    ctx.fill();
    ctx.strokeStyle = `${weaponColor}66`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(12, -2);
    ctx.lineTo(46, -2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawPlayerStanceDetails(
  player,
  weapon,
  armor,
  charm,
  armorColor,
  weaponColor,
  walk,
) {
  const moving = Math.abs(walk) > 0.2 || player.dashTime > 0;
  const legendary = [weapon, armor, charm].some(
    (item) => item?.rarity === "legend",
  );
  ctx.save();
  ctx.strokeStyle = "rgba(17,24,39,.58)";
  ctx.fillStyle = `${armorColor}aa`;
  ctx.lineWidth = 2;
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.roundRect(side * 12 - 5, -31 + walk * side, 10, 13, 3);
    ctx.fill();
    ctx.stroke();
  });
  ctx.strokeStyle = `${weaponColor}aa`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-16, 7 + walk * 1.5);
  ctx.quadraticCurveTo(-29, 16 + walk * 2, -25, 31);
  ctx.moveTo(16, 7 - walk * 1.5);
  ctx.quadraticCurveTo(29, 16 - walk * 2, 25, 31);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.26)";
  ctx.fillRect(-7, -28, 14, 4);
  ctx.fillStyle = `${weaponColor}88`;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(8, 1);
  ctx.lineTo(0, 10);
  ctx.lineTo(-8, 1);
  ctx.closePath();
  ctx.fill();
  if (moving) {
    ctx.strokeStyle = `${armorColor}77`;
    ctx.lineWidth = 2;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(side * 11, 39 + walk * side, 11, 4, side * 0.18, 0, Math.PI);
      ctx.stroke();
    });
  }
  if (legendary) {
    ctx.strokeStyle = "rgba(248,248,113,.72)";
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.ellipse(0, -38, 23, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawPlayerRelicAura() {
  const relics = restoredRelicsForZone().slice(0, 3);
  if (!relics.length) return;
  const now = performance.now() / 1000;
  ctx.save();
  ctx.setLineDash([7, 8]);
  relics.forEach((relic, index) => {
    const angle = now * (0.45 + index * 0.12) + index * ((Math.PI * 2) / 3);
    const radius = 40 + index * 9;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * 15 - 16;
    ctx.strokeStyle = `${relic.color}66`;
    ctx.fillStyle = `${relic.color}aa`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -16, radius, 15 + index * 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    if (relic.key === "ward") {
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 7, y - 2);
      ctx.lineTo(x + 5, y + 8);
      ctx.lineTo(x, y + 12);
      ctx.lineTo(x - 5, y + 8);
      ctx.lineTo(x - 7, y - 2);
    } else if (relic.key === "rift") {
      ctx.arc(x, y, 7, 0, Math.PI * 2);
    } else {
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + 7, y);
      ctx.lineTo(x, y + 8);
      ctx.lineTo(x - 7, y);
    }
    ctx.closePath();
    ctx.fill();
  });
  ctx.setLineDash([]);
  ctx.restore();
}

function drawPlayerActiveBuffAuras() {
  const buffs = activeBuffs();
  if (!buffs.length) return;
  const now = performance.now() / 1000;
  buffs.slice(0, 3).forEach((buff, index) => {
    const stats = buff.stats || {};
    const color = stats.dropChance
      ? "#f8f871"
      : stats.atk || stats.basicDamage || stats.skillDamage
        ? "#ff5f6d"
        : stats.def || stats.damageReduce
          ? "#53e2a8"
          : stats.xpBonus
            ? "#b7ecff"
            : "#d08cff";
    ctx.save();
    ctx.rotate(now * (index % 2 ? -0.9 : 0.9) + index);
    ctx.strokeStyle = `${color}77`;
    ctx.fillStyle = `${color}10`;
    ctx.lineWidth = 2;
    ctx.setLineDash([5 + index * 2, 8]);
    ctx.beginPath();
    ctx.ellipse(0, -8, 34 + index * 9, 15 + index * 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  });
}

function drawPlayerFootwork(walk, dashing, armorColor) {
  ctx.save();
  ctx.strokeStyle = dashing ? "rgba(72,165,255,.75)" : `${armorColor}66`;
  ctx.lineWidth = dashing ? 4 : 2;
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.ellipse(
      side * 10,
      31 + walk * side * 2,
      dashing ? 18 : 12,
      5,
      side * 0.25,
      0,
      Math.PI * 1.55,
    );
    ctx.stroke();
  });
  ctx.restore();
}

function drawPlayerFaceHighlights(weaponColor, armorColor, charm) {
  ctx.fillStyle = "#101827";
  ctx.beginPath();
  ctx.arc(-5, -42, 2, 0, Math.PI * 2);
  ctx.arc(6, -42, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `${weaponColor}bb`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-11, -32);
  ctx.quadraticCurveTo(0, -25, 11, -32);
  ctx.stroke();
  ctx.fillStyle = `${armorColor}99`;
  ctx.beginPath();
  ctx.moveTo(-15, -46);
  ctx.lineTo(0, -62);
  ctx.lineTo(15, -46);
  ctx.lineTo(8, -49);
  ctx.lineTo(0, -42);
  ctx.lineTo(-8, -49);
  ctx.closePath();
  ctx.fill();
  if (charm) {
    const color = rarityInfo(charm).color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(-17, -28, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayerEquipmentCrest(
  weapon,
  armor,
  charm,
  weaponColor,
  armorColor,
) {
  const items = [weapon, armor, charm].filter(Boolean);
  if (!items.length) return;
  const legendaryCount = items.filter(
    (item) => item.rarity === "legend",
  ).length;
  const epicCount = items.filter((item) => item.rarity === "epic").length;
  ctx.save();
  ctx.strokeStyle = "rgba(17,24,39,.68)";
  ctx.lineWidth = 2;
  items.slice(0, 3).forEach((item, index) => {
    const color = rarityInfo(item).color;
    const x = -12 + index * 12;
    const y = -7 + Math.sin(performance.now() / 240 + index) * 1.5;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y + 5);
    ctx.lineTo(x - 5, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (item.rarity === "legend") {
      ctx.strokeStyle = `${color}aa`;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(17,24,39,.68)";
    }
  });
  if (legendaryCount || epicCount >= 2) {
    const haloColor = legendaryCount ? "#f8f871" : "#d08cff";
    ctx.strokeStyle = `${haloColor}88`;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.ellipse(0, -37, 27, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = `${weaponColor}aa`;
  ctx.fillStyle = `${armorColor}55`;
  ctx.beginPath();
  ctx.arc(0, -18, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawPlayerRuneOrbit() {
  const runes = equippedRuneIds();
  if (!runes.length) return;
  const now = performance.now() / 1000;
  ctx.save();
  runes.forEach((id, index) => {
    const item = ITEMS[id];
    const color = rarityInfo(item).color;
    const angle =
      now * (0.9 + index * 0.12) + (index / runes.length) * Math.PI * 2;
    const x = Math.cos(angle) * 48;
    const y = Math.sin(angle) * 18 - 18;
    ctx.fillStyle = `${color}cc`;
    ctx.strokeStyle = "rgba(255,255,255,.34)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
      const px = x + Math.cos(a) * 7;
      const py = y + Math.sin(a) * 7;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();
}

function drawPlayerCharmOrbit(charm) {
  if (!charm) return;
  const color = rarityInfo(charm).color;
  const now = performance.now() / 1000;
  const x = Math.cos(now * 1.3) * 38;
  const y = Math.sin(now * 1.3) * 10 - 16;
  ctx.save();
  ctx.strokeStyle = `${color}88`;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.ellipse(0, -16, 40, 16, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.38)";
  ctx.beginPath();
  ctx.arc(x - 2, y - 2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayerCloak(armor, armorColor, walk) {
  if (!armor) return;
  ctx.fillStyle = `${armorColor}44`;
  ctx.strokeStyle = `${armorColor}88`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, -26);
  ctx.quadraticCurveTo(-32, 6 + walk * 2, -20, 38);
  ctx.lineTo(0, 28 + walk * 2);
  ctx.lineTo(20, 38);
  ctx.quadraticCurveTo(32, 6 - walk * 2, 14, -26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawArmorPanels(armor, armorColor) {
  if (!armor) return;
  ctx.fillStyle = "rgba(255,255,255,.28)";
  ctx.fillRect(-8, -29, 16, 4);
  ctx.strokeStyle = `${armorColor}dd`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, -20);
  ctx.lineTo(12, -20);
  ctx.moveTo(-9, -12);
  ctx.lineTo(9, -12);
  ctx.stroke();
  if (armor.rarity === "legend") {
    ctx.fillStyle = `${armorColor}55`;
    ctx.beginPath();
    ctx.arc(0, -22, 14, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayerWeapon(weapon, weaponColor) {
  const legendary = weapon?.rarity === "legend";
  const reach = legendary ? 62 : weapon?.rarity === "epic" ? 54 : 46;
  ctx.strokeStyle = "rgba(17,24,39,.55)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(18 + reach, -1);
  ctx.stroke();
  ctx.strokeStyle = weaponColor;
  ctx.lineWidth = legendary ? 6 : 5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(18 + reach, -1);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.5)";
  ctx.fillRect(26, -5, Math.min(30, reach - 12), 2);
  ctx.fillStyle = "#111827";
  ctx.fillRect(10, -8, 9, 16);
  if (legendary) {
    ctx.strokeStyle = `${weaponColor}aa`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(18 + reach * 0.72, -1, 18, -0.4, 0.4);
    ctx.stroke();
  }
}

function drawPlayerAttackTrail(weapon, weaponColor) {
  const power = clamp(attackFlash / 0.34, 0, 1);
  const legendary = weapon?.rarity === "legend";
  const epic = weapon?.rarity === "epic";
  const outer = legendary ? 186 : epic ? 176 : 164;
  const inner = legendary ? 104 : 94;
  ctx.save();
  ctx.globalAlpha = 0.55 + power * 0.35;
  const trail = ctx.createRadialGradient(18, 0, inner * 0.25, 18, 0, outer);
  trail.addColorStop(0, `${weaponColor}22`);
  trail.addColorStop(0.55, `${weaponColor}99`);
  trail.addColorStop(1, "rgba(248,248,113,0)");
  ctx.strokeStyle = trail;
  ctx.lineWidth = legendary ? 13 : epic ? 11 : 9;
  ctx.beginPath();
  ctx.arc(8, 0, attackFlash > 0.24 ? outer : inner, -0.72, 0.72);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.66)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(12, 0, attackFlash > 0.24 ? outer * 0.82 : inner * 0.82, -0.58, 0.58);
  ctx.stroke();
  if (legendary || epic) {
    ctx.fillStyle = legendary ? "#f8f871" : weaponColor;
    for (let i = 0; i < 4; i += 1) {
      const angle = -0.52 + i * 0.35 + power * 0.18;
      const radius = (attackFlash > 0.24 ? outer : inner) * (0.62 + i * 0.08);
      const x = Math.cos(angle) * radius + 8;
      const y = Math.sin(angle) * radius;
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 4, y);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x - 4, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  attackFlash = Math.max(0, attackFlash - 0.04);
}

function drawQuestCompass() {
  const target = questTarget();
  if (!target) return;
  const player = state.player;
  ctx.save();
  ctx.strokeStyle = "rgba(248,248,113,.42)";
  ctx.fillStyle = "rgba(248,248,113,.2)";
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.moveTo(player.x, player.y - 24);
  ctx.lineTo(target.x, target.y - 24);
  ctx.stroke();
  ctx.setLineDash([]);
  const pulse = 1 + Math.sin(performance.now() / 220) * 0.12;
  ctx.beginPath();
  ctx.arc(target.x, target.y - 28, 42 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = currentZone().accent;
  ctx.stroke();
  ctx.fillStyle = "#fff7b3";
  ctx.font = "900 13px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(target.label, target.x, target.y - 124);
  ctx.restore();
}

function questTarget() {
  const expedition = activeExpedition();
  if (expedition) {
    if (expedition.zone !== state.zone) {
      const direct = currentZone().portals.find(
        (portal) => portal.to === expedition.zone,
      );
      const portal = direct || currentZone().portals[0];
      return portal
        ? {
            x: portal.x,
            y: portal.y,
            label: "균열 방향",
          }
        : null;
    }
    const node = nearestExpeditionNode();
    if (node) {
      const meta = expeditionNodeMeta(node.kind);
      return { x: node.x, y: node.y, label: meta.label };
    }
    const expeditionEnemy =
      state.enemies.find((enemy) => enemy.expeditionBoss) ||
      state.enemies.find((enemy) => enemy.expedition);
    if (expeditionEnemy)
      return {
        x: expeditionEnemy.x,
        y: expeditionEnemy.y,
        label: expeditionEnemy.expeditionBoss ? "수호자" : "균열 목표",
      };
  }
  const namedHunt = activeNamedHunt();
  if (namedHunt) {
    if (namedHunt.zone !== state.zone) {
      const direct = currentZone().portals.find(
        (portal) => portal.to === namedHunt.zone,
      );
      const portal = direct || currentZone().portals[0];
      return portal
        ? {
            x: portal.x,
            y: portal.y,
            label: "강적 방향",
          }
        : null;
    }
    const namedEnemy = state.enemies.find(
      (enemy) => enemy.namedHuntId === namedHunt.id,
    );
    return namedEnemy
      ? { x: namedEnemy.x, y: namedEnemy.y, label: "네임드 강적" }
      : { x: namedHunt.x, y: namedHunt.y, label: "강적 소환지" };
  }
  const event = activeWorldEvent();
  if (event && !namedHunt) {
    const meta = worldEventMeta(event.kind);
    if (meta.interactive) return { x: event.x, y: event.y, label: meta.label };
    const eventEnemy = state.enemies.find((enemy) => enemy.eventTarget);
    return eventEnemy
      ? { x: eventEnemy.x, y: eventEnemy.y, label: meta.label }
      : { x: event.x, y: event.y, label: meta.label };
  }
  const quest = currentQuest();
  if (!quest) return null;
  if (quest.zone !== state.zone) {
    const direct = currentZone().portals.find(
      (portal) => portal.to === quest.zone,
    );
    const portal = direct || currentZone().portals[0];
    return portal
      ? {
          x: portal.x,
          y: portal.y,
          label: `${zoneMap[quest.zone]?.name || "다음 지역"} 방향`,
        }
      : null;
  }
  if (quest.type === "talk") {
    const npc = findNpcById(quest.npc);
    return npc ? { x: npc.x, y: npc.y, label: `${npc.name}와 대화` } : null;
  }
  if (quest.type === "collect") {
    const drop = state.drops.find(
      (item) => item.zone === state.zone && item.kind === "quest",
    );
    if (drop) return { x: drop.x, y: drop.y, label: quest.item };
    const anyEnemy = state.enemies[0];
    if (anyEnemy) return { x: anyEnemy.x, y: anyEnemy.y, label: "수집품 단서" };
  }
  const enemy = state.enemies.find((item) => item.type === quest.enemy);
  if (enemy) return { x: enemy.x, y: enemy.y, label: enemy.name };
  const npc = findNpcById(quest.npc);
  return npc ? { x: npc.x, y: npc.y, label: "의뢰인" } : null;
}

function drawEffects() {
  state.effects.forEach((effect) => {
    ctx.save();
    const alpha = Math.max(0, Math.min(1, effect.ttl / (effect.maxTtl || 1)));
    ctx.globalAlpha = alpha;
    if (effect.kind === "oath") {
      ctx.translate(effect.x, effect.y);
      ctx.rotate(effect.angle || 0);
      ctx.strokeStyle = effect.color;
      ctx.fillStyle = `${effect.color}24`;
      ctx.lineWidth = effect.effectKind === "line" ? 10 : 5;
      if (effect.effectKind === "line") {
        ctx.beginPath();
        ctx.moveTo(18, -12);
        ctx.lineTo(effect.range || 280, 0);
        ctx.lineTo(18, 12);
        ctx.stroke();
      } else if (effect.effectKind === "ring") {
        ctx.beginPath();
        ctx.arc(
          0,
          -6,
          (effect.range || 160) * (1 - alpha * 0.25),
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();
      } else if (effect.effectKind === "burst") {
        const radius = (effect.range || 220) * (1 - alpha * 0.2);
        ctx.beginPath();
        for (let i = 0; i < 12; i += 1) {
          const a = (Math.PI * 2 * i) / 12;
          const r = i % 2 ? radius * 0.72 : radius;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, effect.range || 180, -0.74, 0.74);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (effect.kind === "combatSpark") {
      const progress = 1 - alpha;
      const heavy =
        effect.sparkKind === "skillHit" ||
        effect.sparkKind === "bossHurt" ||
        effect.sparkKind === "bossTell";
      ctx.translate(effect.x, effect.y);
      ctx.rotate(effect.angle || 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (effect.sparkKind === "tell" || effect.sparkKind === "bossTell") {
        const radius = (heavy ? 38 : 26) + progress * (heavy ? 24 : 16);
        ctx.strokeStyle = heavy
          ? "rgba(255,186,90,.9)"
          : "rgba(255,95,109,.86)";
        ctx.fillStyle = heavy ? "rgba(255,186,90,.14)" : "rgba(255,95,109,.12)";
        ctx.lineWidth = heavy ? 5 : 3;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -radius - 12);
        ctx.lineTo(radius + 12, 0);
        ctx.lineTo(0, radius + 12);
        ctx.lineTo(-radius - 12, 0);
        ctx.closePath();
        ctx.stroke();
      } else if (
        effect.sparkKind === "hurt" ||
        effect.sparkKind === "bossHurt"
      ) {
        const radius = (heavy ? 34 : 24) + progress * 20;
        ctx.strokeStyle = "rgba(255,95,109,.9)";
        ctx.fillStyle = "rgba(255,95,109,.14)";
        ctx.lineWidth = heavy ? 6 : 4;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,.78)";
        ctx.beginPath();
        ctx.moveTo(-radius * 0.56, -radius * 0.38);
        ctx.lineTo(radius * 0.5, radius * 0.44);
        ctx.moveTo(radius * 0.46, -radius * 0.42);
        ctx.lineTo(-radius * 0.5, radius * 0.38);
        ctx.stroke();
      } else {
        const length = heavy ? 54 : 38;
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = heavy ? 7 : 5;
        for (let i = 0; i < (heavy ? 5 : 3); i += 1) {
          const offset = (i - 2) * 10 * (effect.spread || 1);
          ctx.beginPath();
          ctx.moveTo(-length * 0.35, offset - progress * 8);
          ctx.quadraticCurveTo(0, offset - 18, length * 0.58, offset + 4);
          ctx.stroke();
        }
        ctx.fillStyle = "#ffffff";
        for (let i = 0; i < (heavy ? 8 : 5); i += 1) {
          const angle = (Math.PI * 2 * i) / (heavy ? 8 : 5);
          const dotRadius = 18 + progress * (heavy ? 28 : 18);
          ctx.beginPath();
          ctx.arc(
            Math.cos(angle) * dotRadius,
            Math.sin(angle) * dotRadius * 0.55,
            heavy ? 3.2 : 2.4,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      ctx.restore();
      return;
    }
    ctx.fillStyle = effect.color;
    ctx.font = "900 18px Malgun Gothic, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(effect.text, effect.x, effect.y - (1 - effect.ttl) * 36);
    ctx.restore();
  });
}

function drawSpeechBubble() {
  if (!speechBubble) return;
  const npc = findNpcById(speechBubble.npcId);
  const x = npc?.x ?? speechBubble.x ?? state.player.x;
  const y = npc?.y ?? speechBubble.y ?? state.player.y;
  const line = speechBubble.lines[speechBubble.index] || "";
  const lines = wrapCanvasText(line, 320);
  const width = 360;
  const height = 68 + lines.length * 22;
  const bx = x - width / 2;
  const by = y - 150 - lines.length * 8;
  ctx.save();
  ctx.fillStyle = "rgba(8,17,30,.94)";
  ctx.strokeStyle = `${currentZone().accent}cc`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, width, height, 8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 12, by + height);
  ctx.lineTo(x, by + height + 18);
  ctx.lineTo(x + 12, by + height);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = currentZone().accent;
  ctx.font = "900 14px Malgun Gothic, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    `${speechBubble.name}${speechBubble.role ? ` · ${speechBubble.role}` : ""}`,
    bx + 18,
    by + 24,
  );
  ctx.fillStyle = "#eef6ff";
  ctx.font = "700 16px Malgun Gothic, sans-serif";
  lines.forEach((text, index) =>
    ctx.fillText(text, bx + 18, by + 54 + index * 22),
  );
  ctx.fillStyle = "#a8bdd5";
  ctx.font = "12px Malgun Gothic, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("Space/E 다음", bx + width - 18, by + height - 14);
  ctx.restore();
}

function drawBossBar() {
  const boss = state.enemies.find((enemy) => enemy.boss);
  if (!boss) return;
  const width = Math.min(620, window.innerWidth - 40);
  const x = (window.innerWidth - width) / 2;
  const y = 18;
  ctx.save();
  ctx.fillStyle = "rgba(9,18,31,.84)";
  ctx.strokeStyle = "rgba(255,255,255,.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, width, 38, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ff5f6d";
  ctx.fillRect(
    x + 12,
    y + 22,
    (width - 24) * Math.max(0, boss.hp / boss.maxHp),
    8,
  );
  ctx.fillStyle = "#eef6ff";
  ctx.font = "900 15px Malgun Gothic, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(boss.name, x + width / 2, y + 16);
  ctx.restore();
}

function drawMinimap() {
  const zone = currentZone();
  const compact = window.innerWidth <= 760;
  const w = compact ? 116 : 176;
  const h = compact ? 78 : 124;
  const x = window.innerWidth - w - 14;
  const y = compact ? 112 : window.innerHeight - h - 18;
  ctx.save();
  ctx.fillStyle = "rgba(9,18,31,.78)";
  ctx.strokeStyle = "rgba(255,255,255,.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  const sx = w / zone.w;
  const sy = h / zone.h;
  ctx.fillStyle = zone.accent;
  ctx.beginPath();
  ctx.arc(x + state.player.x * sx, y + state.player.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff5f6d";
  state.enemies.forEach((enemy) =>
    ctx.fillRect(x + enemy.x * sx - 2, y + enemy.y * sy - 2, 4, 4),
  );
  if (activeExpedition()?.zone === state.zone) {
    ctx.fillStyle = "#53e2a8";
    (state.expeditionNodes || []).forEach((node) => {
      ctx.beginPath();
      ctx.arc(x + node.x * sx, y + node.y * sy, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  restoredRelicsForZone(zone.id).forEach((relic) => {
    ctx.fillStyle = relic.color;
    ctx.beginPath();
    ctx.arc(x + relic.x * sx, y + relic.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#b7ecff";
  visibleMemoryFragments().forEach((fragment) => {
    ctx.beginPath();
    ctx.arc(x + fragment.x * sx, y + fragment.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#ffba5a";
  visibleSecretLandmarks(zone.id).forEach((secret) => {
    ctx.beginPath();
    ctx.arc(x + secret.x * sx, y + secret.y * sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#f8f871";
  visibleTreasureSites(zone.id).forEach((site) => {
    ctx.beginPath();
    ctx.arc(x + site.x * sx, y + site.y * sy, 3.6, 0, Math.PI * 2);
    ctx.fill();
  });
  visibleCampsites(zone.id).forEach((camp) => {
    ctx.fillStyle = camp.color;
    ctx.beginPath();
    ctx.arc(x + camp.x * sx, y + camp.y * sy, 3.8, 0, Math.PI * 2);
    ctx.fill();
  });
  const namedHunt = activeNamedHunt();
  if (namedHunt?.zone === zone.id) {
    ctx.fillStyle = namedHunt.color;
    ctx.beginPath();
    ctx.arc(x + namedHunt.x * sx, y + namedHunt.y * sy, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#53e2a8";
  forageNodesForZone(zone)
    .filter((node) => forageNodeReady(node))
    .forEach((node) => {
      ctx.beginPath();
      ctx.arc(x + node.x * sx, y + node.y * sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  const event = activeWorldEvent();
  if (event) {
    ctx.fillStyle = worldEventMeta(event.kind).color;
    ctx.beginPath();
    ctx.arc(x + event.x * sx, y + event.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  state.drops
    .filter((drop) => drop.zone === zone.id)
    .forEach((drop) => {
      const item = ITEMS[drop.item];
      const strong =
        drop.kind === "quest" ||
        isGearItem(item) ||
        item?.type === "rune" ||
        ["epic", "legend"].includes(item?.rarity);
      const color =
        drop.kind === "quest"
          ? "#f8f871"
          : drop.kind === "item"
            ? rarityInfo(item).color
            : "#ffba5a";
      const px = x + drop.x * sx;
      const py = y + drop.y * sy;
      ctx.fillStyle = color;
      ctx.strokeStyle = strong ? "#eef6ff" : "rgba(255,255,255,.42)";
      ctx.lineWidth = strong ? 1.8 : 1;
      ctx.beginPath();
      if (strong) {
        ctx.moveTo(px, py - 4.8);
        ctx.lineTo(px + 4.8, py);
        ctx.lineTo(px, py + 4.8);
        ctx.lineTo(px - 4.8, py);
        ctx.closePath();
      } else {
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
    });
  ctx.fillStyle = "#f8f871";
  currentZone().npc.forEach((npc) =>
    ctx.fillRect(x + npc.x * sx - 2, y + npc.y * sy - 2, 4, 4),
  );
  ctx.restore();
}

function drawShadow(x, y, r) {
  ctx.fillStyle = "rgba(0,0,0,.32)";
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
}

function showEffect(x, y, text, color = "#eef6ff") {
  state.effects.push({ x, y, text, color, ttl: 1 });
  state.effects = state.effects.slice(-60);
}

function showCombatSpark(x, y, color = "#fffbba", sparkKind = "slash") {
  const heavy =
    sparkKind === "skillHit" ||
    sparkKind === "bossHurt" ||
    sparkKind === "bossTell";
  const ttl = heavy ? 0.58 : 0.42;
  state.effects.push({
    kind: "combatSpark",
    sparkKind,
    x,
    y,
    color,
    ttl,
    maxTtl: ttl,
    angle: Math.random() * Math.PI * 2,
    spread: heavy ? 1.25 : 1,
  });
  state.effects = state.effects.slice(-80);
}

function showSkillEffect(art, hitCount = 0) {
  const player = state.player;
  state.effects.push({
    kind: "oath",
    effectKind: art.effectKind || "arc",
    x: player.x,
    y: player.y,
    angle: player.facing,
    range: art.range,
    color: hitCount ? art.color : "#a8bdd5",
    ttl: 0.42,
    maxTtl: 0.42,
  });
  state.effects = state.effects.slice(-60);
}

function toast(message) {
  window.clearTimeout(toastTimer);
  ui.toast.textContent = message;
  ui.toast.classList.add("show");
  toastTimer = window.setTimeout(() => ui.toast.classList.remove("show"), 2200);
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h) return `${h}시간 ${m}분`;
  if (m) return `${m}분`;
  return `${total}초`;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeAngle(angle) {
  let next = angle;
  while (next > Math.PI) next -= Math.PI * 2;
  while (next < -Math.PI) next += Math.PI * 2;
  return next;
}

function escapeHtml(value) {
  return String(value || "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

function wrapCanvasText(text, maxWidth) {
  const words = String(text || "").split(" ");
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function bindEvents() {
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (
      [
        "arrowup",
        "arrowdown",
        "arrowleft",
        "arrowright",
        " ",
        "spacebar",
        "shift",
      ].includes(key) ||
      ((event.ctrlKey || event.metaKey) && key === "s")
    )
      event.preventDefault();
    keys.add(key);
    if ((key === " " || key === "e") && speechBubble) {
      advanceSpeechBubble();
      return;
    }
    if (key === " " && interactionTarget()) {
      interact();
      return;
    }
    if (key === "j" || key === " ") attack(false);
    if (key === "k") attack(true, "cleave");
    if (key === "2") attack(true, "spear");
    if (key === "3") attack(true, "ward");
    if (key === "4") attack(true, "rupture");
    if (key === "e") interact();
    if (key === "shift") dash();
    if (key === "1") useItem("smallPotion");
    if (key === "i") openInventory();
    if (key === "q") openQuestLog();
    if (key === "g") openStats();
    if (key === "p") openSpecializations();
    if (key === "l") openExpedition();
    if (key === "c") openCrafting();
    if (key === "z") openAlchemy();
    if (key === "u") openEnhance();
    if (key === "b") openBestiary();
    if (key === "n") openContracts();
    if (key === "f") openBounties();
    if (key === "o") openCompanions();
    if (key === "x") openBonds();
    if (key === "r") openSanctuary();
    if (key === "y") openRunes();
    if (key === "v") openChronicles();
    if (key === "t") openTitles();
    if (key === "m") openTravel();
    if (key === "h" || key === "?") openHelp();
    if (key === "s" && (event.ctrlKey || event.metaKey)) saveGame(true);
    if (key === "escape") closeModal();
  });
  window.addEventListener("keyup", (event) =>
    keys.delete(event.key.toLowerCase()),
  );
  canvas.addEventListener("pointermove", (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    const worldX = camera.x + event.clientX / camera.scale;
    const worldY = camera.y + event.clientY / camera.scale;
    state.player.facing = Math.atan2(
      worldY - state.player.y,
      worldX - state.player.x,
    );
  });
  canvas.addEventListener("pointerdown", () => attack(false));
  ui.oathArts.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-oath-art]");
    if (button) attack(true, button.dataset.oathArt);
  });
  ui.quickGuide.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-quick-action]");
    if (button) runQuickGuideAction(button.dataset.quickAction);
  });
  ui.journey.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-quick-action]");
    if (button) runQuickGuideAction(button.dataset.quickAction);
  });
  document.querySelectorAll("[data-rpg-panel-toggle]").forEach((button) => {
    button.addEventListener("click", () =>
      toggleInfoPanel(button.dataset.rpgPanelToggle),
    );
  });
  document.getElementById("rpgSave").onclick = () => saveGame(true);
  document.getElementById("rpgQuest").onclick = openQuestLog;
  document.getElementById("rpgDecisions").onclick = openOathDecisions;
  document.getElementById("rpgSideStories").onclick = openSideStories;
  document.getElementById("rpgTrials").onclick = openRegionTrials;
  document.getElementById("rpgBag").onclick = openInventory;
  document.getElementById("rpgStatsButton").onclick = openStats;
  document.getElementById("rpgSpecialize").onclick = openSpecializations;
  document.getElementById("rpgTactics").onclick = openTactics;
  document.getElementById("rpgExpedition").onclick = openExpedition;
  document.getElementById("rpgEchoTrials").onclick = openEchoTrials;
  document.getElementById("rpgCrafting").onclick = openCrafting;
  document.getElementById("rpgAlchemy").onclick = openAlchemy;
  document.getElementById("rpgEnhance").onclick = openEnhance;
  document.getElementById("rpgContracts").onclick = openContracts;
  document.getElementById("rpgBounties").onclick = openBounties;
  document.getElementById("rpgArmory").onclick = openArmory;
  document.getElementById("rpgCampaigns").onclick = openCampaigns;
  document.getElementById("rpgHuntPlans").onclick = openHuntPlans;
  document.getElementById("rpgNamedHunts").onclick = openNamedHunts;
  document.getElementById("rpgCamps").onclick = openCamps;
  document.getElementById("rpgPatrols").onclick = openPatrols;
  document.getElementById("rpgTreasures").onclick = openTreasures;
  document.getElementById("rpgBestiary").onclick = openBestiary;
  document.getElementById("rpgCompanions").onclick = openCompanions;
  document.getElementById("rpgBonds").onclick = openBonds;
  document.getElementById("rpgSanctuary").onclick = openSanctuary;
  document.getElementById("rpgRunes").onclick = openRunes;
  document.getElementById("rpgChronicles").onclick = openChronicles;
  document.getElementById("rpgRelics").onclick = openRelics;
  document.getElementById("rpgTitles").onclick = openTitles;
  document.getElementById("rpgJournal").onclick = openJournal;
  document.getElementById("rpgGoalAudit").onclick = openGoalAudit;
  document.getElementById("rpgHelp").onclick = openHelp;
  ui.modal.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.close !== undefined) return closeModal();
    if (button.dataset.choice !== undefined) {
      const choice = ui.modal._choices?.[Number(button.dataset.choice)];
      choice?.action?.();
    }
    if (button.dataset.buy) buyItem(button.dataset.buy);
    if (button.dataset.use) useItem(button.dataset.use);
    if (button.dataset.equip) equipItem(button.dataset.equip);
    if (button.dataset.loadoutApply !== undefined)
      applyGearLoadout(button.dataset.loadoutApply);
    if (button.dataset.loadoutSave !== undefined)
      saveGearLoadout(button.dataset.loadoutSave);
    if (button.dataset.loadoutClear !== undefined)
      clearGearLoadout(button.dataset.loadoutClear);
    if (button.dataset.salvage) salvageGearItem(button.dataset.salvage);
    if (button.dataset.enhance) enhanceItem(button.dataset.enhance);
    if (button.dataset.armory) claimArmoryRecord(button.dataset.armory);
    if (button.dataset.armoryHelp !== undefined) openArmoryHelp();
    if (button.dataset.campaign) claimCampaign(button.dataset.campaign);
    if (button.dataset.campaignHelp !== undefined) openCampaignHelp();
    if (button.dataset.tactic) claimTacticManual(button.dataset.tactic);
    if (button.dataset.tacticHelp !== undefined) openTacticHelp();
    if (button.dataset.craft) craftRecipe(button.dataset.craft);
    if (button.dataset.alchemy) brewAlchemyRecipe(button.dataset.alchemy);
    if (button.dataset.runeEquip) equipRune(button.dataset.runeEquip);
    if (button.dataset.runeRemove !== undefined)
      removeRune(button.dataset.runeRemove);
    if (button.dataset.specialization)
      investSpecialization(button.dataset.specialization);
    if (button.dataset.expeditionStart)
      startExpedition(button.dataset.expeditionStart);
    if (button.dataset.expeditionAbandon !== undefined) abandonExpedition();
    if (button.dataset.echoStart) startEchoTrial(button.dataset.echoStart);
    if (button.dataset.echoAbandon !== undefined) abandonEchoTrial();
    if (button.dataset.contract) claimContract(button.dataset.contract);
    if (button.dataset.bounty) claimBounty(button.dataset.bounty);
    if (button.dataset.namedStart) startNamedHunt(button.dataset.namedStart);
    if (button.dataset.namedAbandon !== undefined) abandonNamedHunt();
    if (button.dataset.namedHelp !== undefined) openNamedHuntHelp();
    if (button.dataset.campHelp !== undefined) openCampHelp();
    if (button.dataset.campRest) {
      const camp = nearestCampsite();
      if (camp?.id === button.dataset.campRest) restAtCampsite(camp);
    }
    if (button.dataset.patrol) claimPatrolOperation(button.dataset.patrol);
    if (button.dataset.patrolHelp !== undefined) openPatrolHelp();
    if (button.dataset.huntSelect) selectHuntPlan(button.dataset.huntSelect);
    if (button.dataset.huntClaim) claimHuntPlan(button.dataset.huntClaim);
    if (button.dataset.huntAbandon !== undefined) abandonHuntPlan();
    if (button.dataset.decision)
      chooseOathDecision(button.dataset.decision, button.dataset.decisionPath);
    if (button.dataset.regionTrial)
      claimRegionTrial(button.dataset.regionTrial);
    if (button.dataset.chronicle) claimChronicle(button.dataset.chronicle);
    if (button.dataset.relic) claimRelic(button.dataset.relic);
    if (button.dataset.companion) selectCompanion(button.dataset.companion);
    if (button.dataset.companionMission)
      claimCompanionMission(button.dataset.companionMission);
    if (button.dataset.bondGift) improveNpcBond(button.dataset.bondGift);
    if (button.dataset.sideStory) claimSideStory(button.dataset.sideStory);
    if (button.dataset.sanctuary) upgradeSanctuary(button.dataset.sanctuary);
    if (button.dataset.title) equipTitle(button.dataset.title);
    if (button.dataset.bestiary)
      claimBestiaryReward(button.dataset.bestiary, button.dataset.milestone);
    if (button.dataset.regionReward)
      claimRegionReward(
        button.dataset.regionReward,
        button.dataset.regionThreshold,
      );
    if (button.dataset.commendation)
      claimCommendation(button.dataset.commendation);
    if (button.dataset.actMastery) claimActMastery(button.dataset.actMastery);
    if (button.dataset.treasureHelp !== undefined) openTreasureHelp();
    if (button.dataset.stat) addStatPoint(button.dataset.stat);
    if (button.dataset.skillUp !== undefined) upgradeSkill();
    if (button.dataset.travel) {
      const zoneId = button.dataset.travel;
      closeModal();
      changeZone(zoneId);
    }
  });
}

(async function start() {
  resize();
  bindEvents();
  mountRpgQuickNav();
  await loadGame();
  syncTitleUnlocks(false);
  const quest = currentQuest();
  if (quest && state.questIndex === 0 && state.questProgress === 0) {
    showDialogue(quest.title, quest.intro, [
      { label: "서약을 시작한다", primary: true, action: closeModal },
    ]);
  }
  lastFrame = performance.now();
  requestAnimationFrame(draw);
})();
