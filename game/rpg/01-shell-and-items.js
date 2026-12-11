/* Good ETC RPG (Module 1/5): Shell Layout, Panel State, Items, Crafting, Companions & Boss Rewards */
const params = new URLSearchParams(window.location.search);
const assetVersion = params.get("v") || "20260601storage";
const storage = window.goodEtcStorage || localStorage;
const SAVE_KEY = "good_etc_rpg_save_v1";
const PANEL_PREF_KEY = "good_etc_rpg_panels_v1";
const SAVE_API = "/api/rpg/save";
const MIN_FINAL_PLAY_SECONDS = 30 * 60 * 60;
const PLAYER_BODY_RADIUS = 26;
const ENEMY_BODY_RADIUS = 30;
const BOSS_BODY_RADIUS = 46;
const PLAYER_ENEMY_BODY_PADDING = 10;
const canvasScale = window.devicePixelRatio || 1;

const shell = document.querySelector(".arena-shell");
shell.className = "rpg-shell";
shell.innerHTML = `
  <style>
    .rpg-shell {
      position: relative;
      width: 100vw;
      height: 100dvh;
      min-height: 100svh;
      overflow: hidden;
      touch-action: none;
      background:
        radial-gradient(circle at 24% 18%, rgba(83,226,168,.16), transparent 30%),
        radial-gradient(circle at 78% 20%, rgba(255,188,84,.12), transparent 28%),
        linear-gradient(140deg, #06121d 0%, #111827 48%, #1d1530 100%);
    }
    .rpg-quick-nav {
      position: fixed;
      top: max(10px, env(safe-area-inset-top, 0px));
      left: 50%;
      transform: translateX(-50%);
      z-index: 25;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,.16);
      background: rgba(9,17,32,.82);
      backdrop-filter: blur(14px);
      box-shadow: 0 10px 26px rgba(0,0,0,.36);
    }
    .rpg-quick-nav button {
      height: 28px;
      padding: 0 10px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,.14);
      background: rgba(255,255,255,.08);
      color: #eef6ff;
      font-size: .74rem;
      font-weight: 800;
      cursor: pointer;
    }
    .rpg-quick-nav button:hover {
      background: rgba(83,226,168,.22);
      border-color: rgba(83,226,168,.45);
    }
    .rpg-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    .rpg-panel {
      position: absolute;
      z-index: 3;
      border: 1px solid rgba(255,255,255,.14);
      background: rgba(11,20,35,.86);
      color: #eef6ff;
      box-shadow: 0 18px 60px rgba(0,0,0,.34);
      backdrop-filter: blur(14px);
      border-radius: 8px;
    }
    .rpg-panel-toggle {
      min-width: 42px;
      min-height: 32px;
      border: 1px solid rgba(255,255,255,.16);
      border-radius: 8px;
      background: rgba(255,255,255,.1);
      color: #eef6ff;
      font-weight: 900;
      cursor: pointer;
    }
    .rpg-top .rpg-panel-toggle,
    .rpg-side .rpg-panel-toggle {
      position: absolute;
      top: 8px;
      right: 8px;
      z-index: 2;
    }
    .rpg-top .rpg-panel-body,
    .rpg-side .rpg-panel-body {
      padding-top: 26px;
    }
    .rpg-panel.is-collapsed {
      width: auto;
      min-width: 48px;
      max-height: none;
      overflow: visible;
      padding: 6px;
    }
    .rpg-panel.is-collapsed .rpg-panel-body {
      display: none;
    }
    .rpg-panel.is-collapsed .rpg-panel-toggle {
      position: static;
    }
    .rpg-top {
      top: 14px;
      left: 14px;
      width: min(312px, calc(100vw - 28px));
      max-height: calc(100dvh - 76px);
      overflow: auto;
      padding: 12px;
      border-radius: 14px;
    }
    .rpg-side {
      top: 14px;
      right: 14px;
      width: min(328px, calc(100vw - 28px));
      max-height: calc(100dvh - 76px);
      overflow: auto;
      padding: 12px;
      border-radius: 14px;
    }
    .rpg-more-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid rgba(255,255,255,.12);
    }
    .rpg-more-grid.hidden {
      display: none;
    }
    .rpg-more-grid button {
      min-height: 32px;
      border: 1px solid rgba(255,255,255,.13);
      border-radius: 8px;
      background: rgba(255,255,255,.07);
      color: #eef6ff;
      font-size: .78rem;
      font-weight: 800;
      cursor: pointer;
    }
    .rpg-more-grid button:hover {
      background: rgba(83,226,168,.18);
      border-color: rgba(83,226,168,.42);
    }
    .rpg-bottom {
      left: 50%;
      bottom: 16px;
      transform: translateX(-50%);
      width: min(760px, calc(100vw - 32px));
      max-height: 104px;
      overflow: auto;
      padding: 10px 12px;
      display: block;
      gap: 10px;
      color: #a8bdd5;
      font-size: .84rem;
    }
    .rpg-bottom .rpg-panel-toggle {
      display: block;
      margin: 0 auto 8px;
    }
    .rpg-bottom .rpg-panel-body {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      justify-content: center;
    }
    .rpg-bottom.is-collapsed {
      width: auto;
      padding: 6px 8px;
    }
    .rpg-bottom.is-collapsed .rpg-panel-toggle {
      margin-bottom: 0;
    }
    .rpg-brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .rpg-mark {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: conic-gradient(from 40deg, #53e2a8, #48a5ff, #d08cff, #ffba5a, #53e2a8);
      box-shadow: 0 0 30px rgba(83,226,168,.42);
      flex: 0 0 auto;
    }
    .rpg-panel h1,
    .rpg-panel h2,
    .rpg-panel p {
      margin: 0;
    }
    .rpg-panel h1 {
      font-size: 1.18rem;
    }
    .rpg-panel h2 {
      margin-bottom: 8px;
      font-size: .98rem;
    }
    .rpg-muted {
      color: #a8bdd5;
      font-size: .82rem;
    }
    .rpg-bars {
      display: grid;
      gap: 6px;
      margin-top: 12px;
    }
    .rpg-bar {
      height: 9px;
      overflow: hidden;
      border-radius: 999px;
      background: rgba(255,255,255,.1);
    }
    .rpg-bar span {
      display: block;
      height: 100%;
      border-radius: inherit;
    }
    .rpg-hp span { background: linear-gradient(90deg, #ff5f6d, #ffba5a); }
    .rpg-mp span { background: linear-gradient(90deg, #48a5ff, #d08cff); }
    .rpg-xp span { background: linear-gradient(90deg, #53e2a8, #f8f871); }
    .rpg-actions {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-top: 12px;
    }
    .rpg-actions button,
    .rpg-modal button {
      min-height: 36px;
      border: 1px solid rgba(255,255,255,.14);
      border-radius: 8px;
      background: rgba(255,255,255,.08);
      color: #eef6ff;
      font-weight: 900;
      cursor: pointer;
    }
    .rpg-actions button.primary,
    .rpg-modal button.primary {
      background: #53e2a8;
      color: #062016;
      border-color: transparent;
    }
    .rpg-skillbar {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
      margin-top: 10px;
    }
    .rpg-skillbar button {
      min-height: 42px;
      border: 1px solid rgba(255,255,255,.14);
      border-radius: 8px;
      background: rgba(255,255,255,.075);
      color: #eef6ff;
      font-weight: 900;
      cursor: pointer;
    }
    .rpg-skillbar button[disabled] {
      opacity: .48;
      cursor: not-allowed;
    }
    .rpg-stat-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin: 10px 0;
      max-height: 226px;
      overflow: auto;
      padding-right: 2px;
    }
    .rpg-stat-grid span,
    .rpg-pill {
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 8px;
      padding: 8px;
      background: rgba(255,255,255,.06);
    }
    .rpg-quest {
      display: grid;
      gap: 8px;
      margin-top: 10px;
    }
    .rpg-focus {
      display: grid;
      gap: 8px;
      margin: 10px 0;
      padding: 10px;
      border: 1px solid rgba(83,226,168,.22);
      border-radius: 8px;
      background: rgba(83,226,168,.08);
    }
    .rpg-focus-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    .rpg-focus-head strong {
      display: block;
      color: #eef6ff;
      font-size: .94rem;
      line-height: 1.35;
    }
    .rpg-focus-head span {
      flex: 0 0 auto;
      color: #53e2a8;
      font-size: .76rem;
      font-weight: 900;
    }
    .rpg-focus-list {
      display: grid;
      gap: 6px;
    }
    .rpg-focus-item {
      display: grid;
      gap: 3px;
      padding: 7px 8px;
      border-left: 3px solid var(--focus-color, #48a5ff);
      border-radius: 8px;
      background: rgba(255,255,255,.055);
    }
    .rpg-focus-item.is-ready {
      background: rgba(255,186,90,.1);
    }
    .rpg-focus-item strong {
      color: #eef6ff;
      font-size: .82rem;
    }
    .rpg-focus-item span {
      color: #a8bdd5;
      font-size: .76rem;
      line-height: 1.35;
    }
    .rpg-focus-item button {
      justify-self: start;
      min-height: 26px;
      margin-top: 3px;
      padding: 4px 8px;
      border: 1px solid rgba(255,255,255,.16);
      border-radius: 7px;
      background: rgba(255,255,255,.08);
      color: #eef6ff;
      font-size: .74rem;
      font-weight: 900;
      cursor: pointer;
    }
    .rpg-focus-item.is-ready button {
      background: rgba(255,186,90,.18);
      border-color: rgba(255,186,90,.32);
    }
    .rpg-journey {
      display: grid;
      gap: 7px;
      margin: 10px 0;
      padding: 10px;
      border: 1px solid rgba(72,165,255,.22);
      border-radius: 8px;
      background: rgba(72,165,255,.075);
    }
    .rpg-journey-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      color: #eef6ff;
      font-size: .82rem;
      font-weight: 900;
    }
    .rpg-journey-head span {
      color: #a8bdd5;
      font-size: .74rem;
    }
    .rpg-journey-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 7px 8px;
      align-items: center;
      padding: 7px 8px;
      border: 1px solid rgba(255,255,255,.1);
      border-radius: 8px;
      background: rgba(255,255,255,.045);
    }
    .rpg-journey-row strong,
    .rpg-journey-row small {
      display: block;
    }
    .rpg-journey-row strong {
      color: #eef6ff;
      font-size: .8rem;
    }
    .rpg-journey-row small {
      color: #a8bdd5;
      font-size: .72rem;
      line-height: 1.35;
    }
    .rpg-journey-row em {
      color: var(--journey-color, #48a5ff);
      font-style: normal;
      font-size: .76rem;
      font-weight: 900;
    }
    .rpg-journey-row button {
      min-height: 28px;
      padding: 4px 8px;
      border: 1px solid rgba(255,255,255,.16);
      border-radius: 7px;
      background: rgba(255,255,255,.08);
      color: #eef6ff;
      font-size: .72rem;
      font-weight: 900;
      cursor: pointer;
    }
    .rpg-journey-bar {
      grid-column: 1 / -1;
      height: 6px;
      overflow: hidden;
      border-radius: 999px;
      background: rgba(255,255,255,.11);
    }
    .rpg-journey-bar span {
      display: block;
      width: var(--journey-progress, 0%);
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--journey-color, #48a5ff), rgba(255,255,255,.9));
    }
    .rpg-inventory {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      margin-top: 10px;
    }
    .rpg-modal-wrap {
      position: absolute;
      inset: 0;
      z-index: 10;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 18px;
      background: rgba(0,0,0,.32);
    }
    .rpg-modal-wrap.show {
      display: flex;
    }
    .rpg-modal {
      width: min(720px, calc(100vw - 36px));
      max-height: min(720px, calc(100vh - 36px));
      overflow: auto;
      border: 1px solid rgba(255,255,255,.16);
      border-radius: 8px;
      background: rgba(9,18,31,.96);
      color: #eef6ff;
      padding: 18px;
      box-shadow: 0 30px 90px rgba(0,0,0,.48);
    }
    .rpg-modal .lines {
      display: grid;
      gap: 10px;
      line-height: 1.55;
    }
    .rpg-modal .choice-grid {
      display: grid;
      gap: 8px;
      margin-top: 14px;
    }
    .rpg-modal .item-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 10px;
      margin-top: 14px;
    }
    .rpg-modal .item-card {
      display: grid;
      gap: 7px;
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 8px;
      padding: 10px;
      background: rgba(255,255,255,.055);
    }
    .rpg-modal .item-card button {
      width: 100%;
    }
    .rpg-toast {
      position: absolute;
      left: 50%;
      top: 22%;
      transform: translateX(-50%);
      z-index: 9;
      min-width: min(420px, calc(100vw - 32px));
      border-radius: 8px;
      padding: 12px 14px;
      border: 1px solid rgba(255,255,255,.18);
      background: rgba(9,18,31,.9);
      text-align: center;
      color: #eef6ff;
      opacity: 0;
      transition: opacity .18s ease;
      pointer-events: none;
    }
    .rpg-toast.show { opacity: 1; }
    @media (max-width: 760px) {
      .rpg-side {
        top: 56px;
        right: 12px;
        bottom: auto;
        width: min(320px, calc(100vw - 24px));
        max-height: min(48dvh, 360px);
      }
      .rpg-top {
        top: 56px;
        left: 12px;
        width: min(320px, calc(100vw - 24px));
        max-height: min(52dvh, 380px);
      }
      .rpg-bottom {
        display: none;
      }
      .rpg-actions { grid-template-columns: repeat(3, 1fr); }
    }
  </style>
  <canvas id="rpgCanvas" class="rpg-canvas" aria-label="서약의 연대기 RPG"></canvas>
  <section class="rpg-panel rpg-top" aria-label="RPG 상태">
    <button type="button" class="rpg-panel-toggle" data-rpg-panel-toggle="left" aria-controls="rpgLeftPanelBody">상태 접기</button>
    <div class="rpg-panel-body" id="rpgLeftPanelBody">
      <div class="rpg-brand">
        <span class="rpg-mark"></span>
        <div>
          <h1>서약의 연대기</h1>
          <p class="rpg-muted" id="rpgLocation">불러오는 중</p>
        </div>
      </div>
      <div class="rpg-bars">
        <div class="rpg-bar rpg-hp"><span id="rpgHpBar"></span></div>
        <div class="rpg-bar rpg-mp"><span id="rpgMpBar"></span></div>
        <div class="rpg-bar rpg-xp"><span id="rpgXpBar"></span></div>
      </div>
      <div class="rpg-skillbar" id="rpgOathArts"></div>
      <div class="rpg-actions">
        <button type="button" class="primary" id="rpgSave">저장</button>
        <button type="button" id="rpgQuest">퀘스트</button>
        <button type="button" id="rpgBag">가방</button>
        <button type="button" id="rpgStatsButton">성장</button>
        <button type="button" id="rpgMoreToggle" aria-expanded="false">메뉴 ▾</button>
        <button type="button" id="rpgHelp">?</button>
      </div>
      <div class="rpg-more-grid hidden" id="rpgMoreGrid" aria-label="RPG 전체 메뉴">
        <button type="button" id="rpgDecisions">결의</button>
        <button type="button" id="rpgSideStories">외전</button>
        <button type="button" id="rpgTrials">시험</button>
        <button type="button" id="rpgSpecialize">전문화</button>
        <button type="button" id="rpgTactics">전술</button>
        <button type="button" id="rpgExpedition">던전</button>
        <button type="button" id="rpgEchoTrials">회상전</button>
        <button type="button" id="rpgCrafting">공방</button>
        <button type="button" id="rpgAlchemy">연금</button>
        <button type="button" id="rpgEnhance">강화</button>
        <button type="button" id="rpgContracts">의뢰</button>
        <button type="button" id="rpgBounties">수배</button>
        <button type="button" id="rpgArmory">장비록</button>
        <button type="button" id="rpgCampaigns">원정</button>
        <button type="button" id="rpgHuntPlans">계획</button>
        <button type="button" id="rpgNamedHunts">강적</button>
        <button type="button" id="rpgTreasures">보물</button>
        <button type="button" id="rpgBestiary">도감</button>
        <button type="button" id="rpgCompanions">동료</button>
        <button type="button" id="rpgBonds">인연</button>
        <button type="button" id="rpgSanctuary">성소</button>
        <button type="button" id="rpgCamps">야영</button>
        <button type="button" id="rpgPatrols">순찰</button>
        <button type="button" id="rpgRunes">각인</button>
        <button type="button" id="rpgChronicles">연대기</button>
        <button type="button" id="rpgRelics">유물</button>
        <button type="button" id="rpgTitles">칭호</button>
        <button type="button" id="rpgJournal">서고</button>
        <button type="button" id="rpgGoalAudit">진단</button>
      </div>
      <p class="rpg-muted" id="rpgSaveStatus">저장 준비 중</p>
    </div>
  </section>
  <section class="rpg-panel rpg-side" aria-label="캐릭터와 퀘스트">
    <button type="button" class="rpg-panel-toggle" data-rpg-panel-toggle="right" aria-controls="rpgRightPanelBody">정보 접기</button>
    <div class="rpg-panel-body" id="rpgRightPanelBody">
      <h2 id="rpgHeroName">영웅</h2>
      <div class="rpg-focus" id="rpgQuickGuide"></div>
      <div class="rpg-journey" id="rpgJourney"></div>
      <div class="rpg-stat-grid" id="rpgStats"></div>
      <div class="rpg-quest" id="rpgQuestBox"></div>
      <div class="rpg-inventory" id="rpgInventoryMini"></div>
    </div>
  </section>
  <section class="rpg-panel rpg-bottom" aria-label="조작">
    <button type="button" class="rpg-panel-toggle" data-rpg-panel-toggle="bottom" aria-controls="rpgBottomPanelBody">조작 접기</button>
    <div class="rpg-panel-body" id="rpgBottomPanelBody">
      <span>WASD/방향키 이동</span>
      <span>J 공격 · NPC 앞 Space 대화</span>
      <span>K/2/3/4 서약 전술</span>
      <span>E 대화/포털/상점</span>
      <span>Shift 회피</span>
      <span>1 물약</span>
      <span>C 공방 · Z 연금 · U 강화 · B 도감 · N 의뢰 · F 수배 · 전술/장비록/원정/계획/강적/보물/야영/순찰/결의/외전/시험 버튼</span>
      <span>P 전문화 · L 던전 · 회상전 버튼 · O 동료 · X 인연 · R 성소 · Y 각인 · V 연대기 · T 칭호</span>
      <span>Ctrl+S 저장</span>
    </div>
  </section>
  <div class="rpg-toast" id="rpgToast"></div>
  <div class="rpg-modal-wrap" id="rpgModalWrap">
    <div class="rpg-modal" id="rpgModal"></div>
  </div>`;

const canvas = document.getElementById("rpgCanvas");
const ctx = canvas.getContext("2d");
const ui = {
  location: document.getElementById("rpgLocation"),
  hp: document.getElementById("rpgHpBar"),
  mp: document.getElementById("rpgMpBar"),
  xp: document.getElementById("rpgXpBar"),
  oathArts: document.getElementById("rpgOathArts"),
  stats: document.getElementById("rpgStats"),
  quickGuide: document.getElementById("rpgQuickGuide"),
  journey: document.getElementById("rpgJourney"),
  quest: document.getElementById("rpgQuestBox"),
  inventory: document.getElementById("rpgInventoryMini"),
  saveStatus: document.getElementById("rpgSaveStatus"),
  heroName: document.getElementById("rpgHeroName"),
  toast: document.getElementById("rpgToast"),
  modalWrap: document.getElementById("rpgModalWrap"),
  modal: document.getElementById("rpgModal"),
  panels: {
    left: document.querySelector(".rpg-top"),
    right: document.querySelector(".rpg-side"),
    bottom: document.querySelector(".rpg-bottom"),
  },
};

const PANEL_LABELS = {
  left: "상태",
  right: "정보",
  bottom: "조작",
};

let panelState = readPanelState();

function defaultPanelState() {
  const compact = window.innerWidth <= 760;
  return { left: compact, right: true, bottom: true };
}

function readPanelState() {
  try {
    const raw = storage.getItem(PANEL_PREF_KEY);
    const fallback = defaultPanelState();
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    return Object.fromEntries(
      Object.keys(fallback).map((key) => [
        key,
        typeof saved[key] === "boolean" ? saved[key] : fallback[key],
      ]),
    );
  } catch {
    return defaultPanelState();
  }
}

function savePanelState() {
  try {
    storage.setItem(PANEL_PREF_KEY, JSON.stringify(panelState));
  } catch {
    // Panel state is only a convenience preference.
  }
}

function applyPanelState(panel) {
  const element = ui.panels[panel];
  if (!element) return;
  const collapsed = Boolean(panelState[panel]);
  const button = element.querySelector("[data-rpg-panel-toggle]");
  element.classList.toggle("is-collapsed", collapsed);
  if (button) {
    const label = PANEL_LABELS[panel] || "패널";
    button.textContent = collapsed ? `${label} 펼치기` : `${label} 접기`;
    button.setAttribute("aria-expanded", String(!collapsed));
  }
}

function applyPanelStates() {
  Object.keys(PANEL_LABELS).forEach(applyPanelState);
}

function toggleInfoPanel(panel) {
  if (!Object.prototype.hasOwnProperty.call(panelState, panel)) return;
  panelState = { ...panelState, [panel]: !panelState[panel] };
  applyPanelState(panel);
  savePanelState();
}

applyPanelStates();

const ITEMS = {
  smallPotion: {
    name: "하급 회복약",
    type: "potion",
    heal: 120,
    price: 35,
    rarity: "common",
    desc: "전투 중 잃은 HP를 빠르게 회복합니다.",
  },
  manaDew: {
    name: "마나 이슬",
    type: "mana",
    mana: 90,
    price: 42,
    rarity: "common",
    desc: "서약기 사용에 필요한 MP를 회복합니다.",
  },
  oathTonic: {
    name: "서약 강장제",
    type: "buff",
    price: 130,
    rarity: "rare",
    desc: "HP/MP를 회복하고 짧은 보호막 시간을 얻습니다.",
  },
  greenHerb: {
    name: "루멘 약초",
    type: "material",
    price: 26,
    rarity: "common",
    desc: "초반 야영식과 회복 연금의 기본이 되는 싱그러운 약초입니다.",
  },
  tideKelp: {
    name: "조류 다시마",
    type: "material",
    price: 44,
    rarity: "common",
    desc: "항구와 습지의 물길에서 채집되는 MP 회복 재료입니다.",
  },
  mooncapMushroom: {
    name: "월갓 버섯",
    type: "material",
    price: 96,
    rarity: "rare",
    desc: "밤 사냥 전 집중력을 높이는 요리에 쓰이는 푸른 버섯입니다.",
  },
  emberPepper: {
    name: "잿불 고추",
    type: "material",
    price: 130,
    rarity: "rare",
    desc: "광산과 사막에서 자라 공격적인 야영식의 열기를 더합니다.",
  },
  frostLotus: {
    name: "설련",
    type: "material",
    price: 260,
    rarity: "epic",
    desc: "설원과 고지대에서 피는 방어 연금의 핵심 꽃입니다.",
  },
  riftBloom: {
    name: "균열화",
    type: "material",
    price: 420,
    rarity: "epic",
    desc: "균열에 물든 지역에서 드물게 피어 서약 전술을 증폭합니다.",
  },
  dawnGinseng: {
    name: "새벽 인삼",
    type: "material",
    price: 880,
    rarity: "legend",
    desc: "최후반 지역 채집으로 얻는 전설 야영식 재료입니다.",
  },
  fieldRation: {
    name: "야영 보급식",
    type: "food",
    heal: 80,
    price: 70,
    rarity: "common",
    buff: {
      duration: 360,
      stats: { xpGain: 0.025, healingPower: 0.04 },
    },
    desc: "짧은 사냥 전에 먹는 기본 보급식입니다. 경험치와 회복 효율이 오릅니다.",
  },
  hunterStew: {
    name: "사냥꾼 매운 스튜",
    type: "food",
    heal: 120,
    price: 180,
    rarity: "rare",
    buff: {
      duration: 480,
      stats: { atk: 8, basicDamage: 0.04 },
    },
    desc: "강적과 현상수배 표적을 추적할 때 먹는 공격형 야영식입니다.",
  },
  wardTea: {
    name: "수호 차",
    type: "food",
    mana: 80,
    price: 220,
    rarity: "rare",
    buff: {
      duration: 520,
      stats: { def: 8, damageReduce: 0.035 },
    },
    desc: "보스 예고 공격을 버티기 위해 마시는 방어형 차입니다.",
  },
  sageElixir: {
    name: "현자의 영약",
    type: "food",
    mana: 140,
    price: 420,
    rarity: "epic",
    buff: {
      duration: 600,
      stats: { skillDamage: 0.06, mpRegen: 0.75 },
    },
    desc: "서약 전술을 오래 굴리는 빌드를 위한 마력 영약입니다.",
  },
  dawnBanquet: {
    name: "새벽 만찬",
    type: "food",
    heal: 220,
    mana: 160,
    price: 980,
    rarity: "legend",
    buff: {
      duration: 900,
      stats: { atk: 10, def: 10, dropChance: 0.012, goldGain: 0.04 },
    },
    desc: "장기 균열 탐험과 후반 보스전을 위해 준비하는 전설 야영식입니다.",
  },
  oathSteel: {
    name: "서약 강철",
    type: "material",
    price: 95,
    rarity: "common",
    desc: "무기 강화에 쓰이는 기본 금속 재료입니다.",
  },
  guardianThread: {
    name: "수호 실타래",
    type: "material",
    price: 90,
    rarity: "common",
    desc: "방어구의 결계를 촘촘하게 묶는 강화 재료입니다.",
  },
  starDust: {
    name: "별가루",
    type: "material",
    price: 260,
    rarity: "rare",
    desc: "부적과 서약 장비의 힘을 깨우는 희귀 재료입니다.",
  },
  abyssCore: {
    name: "심연 핵",
    type: "material",
    price: 680,
    rarity: "epic",
    desc: "영웅 등급 이상 장비를 고강화할 때 필요한 응축 재료입니다.",
  },
  dawnPrism: {
    name: "새벽 프리즘",
    type: "material",
    price: 1450,
    rarity: "legend",
    desc: "전설 장비의 마지막 강화 단계에 쓰이는 빛의 결정입니다.",
  },
  mossRune: {
    name: "이끼 생명 각인",
    type: "rune",
    vit: 1,
    healingPower: 0.03,
    price: 360,
    rarity: "rare",
    desc: "밤이끼의 회복력을 장비 위에 새기는 초반 생존 각인입니다.",
  },
  huntRune: {
    name: "그늘 사냥 각인",
    type: "rune",
    agi: 2,
    basicDamage: 0.025,
    price: 520,
    rarity: "rare",
    desc: "빠른 기본 공격과 추격 플레이에 맞는 늑대 발톱 각인입니다.",
  },
  thornRune: {
    name: "가시 수호 각인",
    type: "rune",
    def: 3,
    damageReduce: 0.012,
    price: 620,
    rarity: "rare",
    desc: "근접 피해를 버티기 쉽게 만드는 방어형 각인입니다.",
  },
  tideRune: {
    name: "조류 마력 각인",
    type: "rune",
    wis: 2,
    mpRegen: 0.35,
    price: 920,
    rarity: "rare",
    desc: "서약 전술을 자주 쓰는 빌드에 어울리는 마력 각인입니다.",
  },
  emberRune: {
    name: "잿불 맹공 각인",
    type: "rune",
    atk: 5,
    str: 2,
    price: 1380,
    rarity: "epic",
    desc: "강한 한 방과 기본 공격 화력을 끌어올리는 붉은 각인입니다.",
  },
  frostRune: {
    name: "설휘 결계 각인",
    type: "rune",
    def: 4,
    wis: 1,
    damageReduce: 0.016,
    price: 1680,
    rarity: "epic",
    desc: "보스의 강한 패턴을 버티기 위한 설원 결계 각인입니다.",
  },
  eclipseRune: {
    name: "월식 탐색 각인",
    type: "rune",
    agi: 2,
    dropChance: 0.006,
    goldGain: 0.025,
    price: 2600,
    rarity: "epic",
    desc: "희귀 장비와 골드를 노리는 장기 파밍형 각인입니다.",
  },
  dawnRune: {
    name: "새벽 서약 각인",
    type: "rune",
    str: 1,
    vit: 1,
    wis: 1,
    agi: 1,
    skillDamage: 0.035,
    price: 6200,
    rarity: "legend",
    desc: "최후반 서약 전술 피해와 모든 기본 능력을 보정하는 전설 각인입니다.",
  },
  ironBlade: {
    name: "무쇠 장검",
    type: "weapon",
    atk: 7,
    price: 210,
    rarity: "common",
    desc: "루멘 대장간의 표준 장검입니다.",
  },
  moonBlade: {
    name: "월광검",
    type: "weapon",
    atk: 18,
    agi: 1,
    price: 740,
    rarity: "rare",
    desc: "월식의 빛을 받아 검격이 조금 더 빨라집니다.",
  },
  emberBlade: {
    name: "잿불 절단검",
    type: "weapon",
    atk: 28,
    str: 2,
    price: 1280,
    rarity: "epic",
    desc: "강한 일격에 특화된 붉은 광맥의 검입니다.",
  },
  starforgedBlade: {
    name: "성련검",
    type: "weapon",
    atk: 42,
    str: 3,
    agi: 2,
    price: 5200,
    rarity: "legend",
    desc: "기원의 탑에서만 완성되는 서약자의 검입니다.",
  },
  guardCoat: {
    name: "수호자의 코트",
    type: "armor",
    def: 7,
    price: 260,
    rarity: "common",
    desc: "가벼운 방어구라 초반 탐험에 적합합니다.",
  },
  runeMail: {
    name: "룬 메일",
    type: "armor",
    def: 16,
    vit: 1,
    price: 840,
    rarity: "rare",
    desc: "각인된 룬이 충격을 흘려보냅니다.",
  },
  oathMantle: {
    name: "서약의 망토",
    type: "armor",
    def: 25,
    wis: 2,
    price: 2300,
    rarity: "epic",
    desc: "오래 버틴 서약자에게만 반응하는 망토입니다.",
  },
  greenSigil: {
    name: "녹음 인장",
    type: "charm",
    vit: 2,
    price: 620,
    rarity: "rare",
    desc: "숲의 생명력으로 방어와 체력을 보조합니다.",
  },
  tideCharm: {
    name: "푸른 조류 부적",
    type: "charm",
    wis: 2,
    price: 960,
    rarity: "rare",
    desc: "MP 회복과 서약기 운용을 돕는 항구의 부적입니다.",
  },
  emberCore: {
    name: "잿불 핵",
    type: "charm",
    str: 2,
    price: 1180,
    rarity: "epic",
    desc: "기본 공격의 체감 화력을 끌어올립니다.",
  },
  snowSigil: {
    name: "설휘 각인",
    type: "charm",
    def: 4,
    wis: 1,
    price: 1780,
    rarity: "epic",
    desc: "강한 보스전에서 버티기 쉬운 방어형 부적입니다.",
  },
  eclipseRing: {
    name: "월식 반지",
    type: "charm",
    atk: 8,
    agi: 2,
    price: 3200,
    rarity: "legend",
    desc: "연속 공격과 회피 플레이에 맞춘 반지입니다.",
  },
  dawnRelic: {
    name: "새벽 성물",
    type: "charm",
    atk: 10,
    def: 6,
    str: 2,
    vit: 2,
    wis: 2,
    agi: 2,
    price: 9000,
    rarity: "legend",
    desc: "모든 장을 관통하는 최종 보상 성물입니다.",
  },
  rangerSaber: {
    name: "숲지기 곡검",
    type: "weapon",
    atk: 13,
    agi: 1,
    price: 520,
    rarity: "rare",
    desc: "숲길 정찰대가 쓰는 빠른 곡검입니다.",
  },
  tideSpear: {
    name: "조류 장창",
    type: "weapon",
    atk: 24,
    wis: 1,
    price: 1120,
    rarity: "rare",
    desc: "항구 전투에 맞춘 긴 사거리의 창입니다.",
  },
  basaltAegis: {
    name: "현무암 견갑",
    type: "armor",
    def: 22,
    vit: 2,
    price: 1380,
    rarity: "epic",
    desc: "광산 열기에도 버티는 묵직한 방어구입니다.",
  },
  silverWard: {
    name: "은빛 결계복",
    type: "armor",
    def: 33,
    wis: 2,
    price: 2380,
    rarity: "epic",
    desc: "망령의 일격을 흘리는 의식용 갑주입니다.",
  },
  dawnPlate: {
    name: "새벽 판금갑",
    type: "armor",
    def: 44,
    vit: 3,
    wis: 1,
    price: 4200,
    rarity: "legend",
    desc: "최후반 결계전에 맞춘 상점제 전설 방어구입니다.",
  },
  oathThread: {
    name: "서약 매듭끈",
    type: "charm",
    wis: 1,
    agi: 1,
    price: 430,
    rarity: "rare",
    desc: "초반 서약기와 회피 운용을 돕는 부적입니다.",
  },
  slimeCrown: {
    name: "밤이끼 왕관",
    type: "charm",
    vit: 1,
    wis: 1,
    price: 0,
    rarity: "rare",
    desc: "밤이끼 슬라임이 낮은 확률로 남기는 말랑한 왕관입니다.",
  },
  wolfClaw: {
    name: "그늘 발톱검",
    type: "weapon",
    atk: 10,
    agi: 2,
    price: 0,
    rarity: "rare",
    desc: "그늘 늑대의 발톱을 덧댄 짧은 검입니다.",
  },
  thornMantle: {
    name: "가시 망토",
    type: "armor",
    def: 13,
    vit: 2,
    price: 0,
    rarity: "rare",
    desc: "가시 망령의 잔가지가 엮인 방어구입니다.",
  },
  raiderCutlass: {
    name: "약탈자 커틀러스",
    type: "weapon",
    atk: 17,
    str: 1,
    agi: 1,
    price: 0,
    rarity: "rare",
    desc: "항구 약탈자가 애용하는 넓은 곡도입니다.",
  },
  mistVeil: {
    name: "안개 장막복",
    type: "armor",
    def: 12,
    wis: 3,
    price: 0,
    rarity: "rare",
    desc: "안개 혼령의 결을 붙잡아 만든 가벼운 의복입니다.",
  },
  golemCoreGuard: {
    name: "골렘 핵갑",
    type: "armor",
    def: 25,
    str: 2,
    price: 0,
    rarity: "epic",
    desc: "잿불 골렘의 핵 조각이 박힌 튼튼한 갑주입니다.",
  },
  wraithLantern: {
    name: "망령 등불",
    type: "charm",
    def: 3,
    wis: 3,
    price: 0,
    rarity: "epic",
    desc: "설원 망령의 한기가 깃든 푸른 등불입니다.",
  },
  knightOathblade: {
    name: "성채 맹세검",
    type: "weapon",
    atk: 34,
    def: 4,
    price: 0,
    rarity: "epic",
    desc: "검은 성채 기사의 맹세문이 새겨진 대검입니다.",
  },
  shadeBand: {
    name: "월식 고리",
    type: "charm",
    atk: 7,
    agi: 3,
    price: 4100,
    rarity: "epic",
    desc: "월식의 그림자가 남긴 검은 반지입니다.",
  },
  archonHalo: {
    name: "별집행 후광검",
    type: "weapon",
    atk: 48,
    wis: 3,
    price: 6500,
    rarity: "legend",
    desc: "별을 삼킨 집행자의 후광을 검날로 굳힌 전설 무기입니다.",
  },
  stalkerVeil: {
    name: "심연 추적자의 베일",
    type: "armor",
    def: 18,
    agi: 2,
    price: 0,
    rarity: "epic",
    desc: "심연 추적자의 기척을 감춘 베일입니다.",
  },
  duelistRapier: {
    name: "황혼 결투검",
    type: "weapon",
    atk: 31,
    agi: 3,
    price: 0,
    rarity: "epic",
    desc: "황혼 결투사가 쓰던 날렵한 찌르기 검입니다.",
  },
  sirenPearl: {
    name: "폭풍 진주",
    type: "charm",
    wis: 4,
    agi: 1,
    price: 3800,
    rarity: "epic",
    desc: "폭풍 세이렌의 노래가 잠긴 진주입니다.",
  },
  automatonGear: {
    name: "흑요 태엽갑",
    type: "armor",
    def: 31,
    str: 1,
    vit: 2,
    price: 0,
    rarity: "epic",
    desc: "흑요 자동인형의 태엽 장갑을 이어 만든 갑주입니다.",
  },
  alchemistBand: {
    name: "연금술사의 문장띠",
    type: "charm",
    atk: 5,
    wis: 4,
    price: 3600,
    rarity: "epic",
    desc: "서약기 위력을 끌어올리는 연금 문장입니다.",
  },
  sentinelPlate: {
    name: "성좌 감시자 흉갑",
    type: "armor",
    def: 40,
    vit: 3,
    price: 5400,
    rarity: "legend",
    desc: "성좌 감시자의 별무늬 판금 흉갑입니다.",
  },
  seraphFeather: {
    name: "별비 깃장식",
    type: "charm",
    atk: 6,
    wis: 2,
    agi: 3,
    price: 0,
    rarity: "legend",
    desc: "별비 세라프가 떨어뜨리는 희귀한 깃장식입니다.",
  },
  voidCrown: {
    name: "공허관",
    type: "charm",
    atk: 12,
    def: 8,
    wis: 3,
    price: 7600,
    rarity: "legend",
    desc: "무저갱 괴수의 중심핵이 왕관처럼 굳은 성물입니다.",
  },
  verdantOathEdge: {
    name: "녹음 서약검",
    type: "weapon",
    atk: 26,
    vit: 2,
    agi: 2,
    basicDamage: 0.04,
    price: 0,
    rarity: "epic",
    desc: "초록숲과 루멘 성소의 재료를 맞물려 만든 공방 전용 검입니다.",
  },
  wardkeeperHarness: {
    name: "수호대 전투갑",
    type: "armor",
    def: 29,
    vit: 3,
    damageReduce: 0.025,
    price: 0,
    rarity: "epic",
    desc: "성소 병영의 결계술을 실전형 판갑에 엮은 제작 방어구입니다.",
  },
  tideglassVow: {
    name: "조류유리 맹세부적",
    type: "charm",
    def: 3,
    wis: 4,
    mpRegen: 0.45,
    price: 0,
    rarity: "epic",
    desc: "항구의 기억 조각과 별가루를 녹여 만든 서약 부적입니다.",
  },
  riftbreakerGreatsword: {
    name: "균열파쇄 대검",
    type: "weapon",
    atk: 52,
    str: 4,
    skillDamage: 0.045,
    price: 0,
    rarity: "legend",
    desc: "균열 기록과 심연 핵을 단조해 수호자 보스전에 맞춘 전설 대검입니다.",
  },
  dawnweaveMantle: {
    name: "새벽직조 망토갑",
    type: "armor",
    def: 47,
    vit: 3,
    wis: 2,
    healingPower: 0.06,
    price: 0,
    rarity: "legend",
    desc: "새벽 프리즘과 수호 실타래를 층층이 직조한 장기 여정용 갑옷입니다.",
  },
  oathsmithSeal: {
    name: "서약공 장인 인장",
    type: "charm",
    atk: 9,
    def: 7,
    str: 2,
    wis: 2,
    dropChance: 0.012,
    price: 0,
    rarity: "legend",
    desc: "공방의 모든 제작식을 증명한 장인이 지니는 전설 인장입니다.",
  },
};

const RARITY = {
  common: { label: "일반", color: "#a8bdd5" },
  rare: { label: "희귀", color: "#48a5ff" },
  epic: { label: "영웅", color: "#d08cff" },
  legend: { label: "전설", color: "#f8f871" },
};

const EQUIPMENT_SETS = [
  {
    id: "oathguard",
    name: "서약 수호 세트",
    color: "#53e2a8",
    items: ["ironBlade", "guardCoat", "runeMail", "greenSigil", "oathThread"],
    bonuses: [
      { count: 2, text: "방어 +4, 체력 +2", stats: { def: 4, vit: 2 } },
      {
        count: 3,
        text: "피해 감소 +6%, MP 회복 +0.8",
        stats: { damageReduce: 0.06, mpRegen: 0.8 },
      },
    ],
  },
  {
    id: "tidecaller",
    name: "조류술사 세트",
    color: "#42d7ff",
    items: ["tideSpear", "tideCharm", "mistVeil", "sirenPearl"],
    bonuses: [
      { count: 2, text: "지혜 +3, 민첩 +1", stats: { wis: 3, agi: 1 } },
      {
        count: 3,
        text: "서약기 비용 -5, 재사용 -0.35초",
        stats: { skillCost: 5, skillCd: 0.35 },
      },
    ],
  },
  {
    id: "emberforge",
    name: "잿불 단조 세트",
    color: "#ffba5a",
    items: ["emberBlade", "emberCore", "basaltAegis", "golemCoreGuard"],
    bonuses: [
      { count: 2, text: "공격 +8, 힘 +2", stats: { atk: 8, str: 2 } },
      {
        count: 3,
        text: "기본 공격 피해 +8%, 장비 드롭률 +1.2%",
        stats: { basicDamage: 0.08, dropChance: 0.012 },
      },
    ],
  },
  {
    id: "eclipseshade",
    name: "월식 그림자 세트",
    color: "#d08cff",
    items: ["wolfClaw", "shadeBand", "stalkerVeil", "eclipseRing", "voidCrown"],
    bonuses: [
      { count: 2, text: "민첩 +3, 공격 +5", stats: { agi: 3, atk: 5 } },
      {
        count: 3,
        text: "경험치 +6%, 골드 +6%",
        stats: { xpGain: 0.06, goldGain: 0.06 },
      },
    ],
  },
  {
    id: "dawnarchon",
    name: "새벽 집행자 세트",
    color: "#f8f871",
    items: [
      "starforgedBlade",
      "dawnPlate",
      "dawnRelic",
      "seraphFeather",
      "archonHalo",
      "sentinelPlate",
    ],
    bonuses: [
      {
        count: 2,
        text: "모든 기본 스탯 +2",
        stats: { str: 2, vit: 2, wis: 2, agi: 2 },
      },
      {
        count: 3,
        text: "서약기 피해 +12%, 피해 감소 +8%",
        stats: { skillDamage: 0.12, damageReduce: 0.08 },
      },
    ],
  },
  {
    id: "oathsmith",
    name: "서약 공방 세트",
    color: "#ffba5a",
    items: [
      "verdantOathEdge",
      "wardkeeperHarness",
      "tideglassVow",
      "riftbreakerGreatsword",
      "dawnweaveMantle",
      "oathsmithSeal",
    ],
    bonuses: [
      {
        count: 2,
        text: "공격 +6, 방어 +6, 장비 드롭률 +0.8%",
        stats: { atk: 6, def: 6, dropChance: 0.008 },
      },
      {
        count: 3,
        text: "기본 공격 피해 +7%, 서약기 피해 +7%, 피해 감소 +4%",
        stats: {
          basicDamage: 0.07,
          skillDamage: 0.07,
          damageReduce: 0.04,
        },
      },
    ],
  },
];

const CRAFTING_RECIPES = [
  {
    id: "expedition_tonics",
    name: "원정 보급 묶음",
    desc: "긴 사냥과 균열 탐험 전에 회복약과 마나 이슬을 강장제로 정제합니다.",
    output: "oathTonic",
    outputCount: 2,
    gold: 180,
    materials: { smallPotion: 2, manaDew: 1, starDust: 1 },
    unlock: { questIndex: 4 },
  },
  {
    id: "verdant_oath_edge",
    name: "녹음 서약검 단조",
    desc: "초반 지역을 다시 안정화하며 얻은 재료로 빠른 전투용 검을 제작합니다.",
    output: "verdantOathEdge",
    gold: 920,
    materials: { oathSteel: 6, starDust: 2 },
    unlock: { questIndex: 8, stability: { lumen: 25 } },
    unique: true,
  },
  {
    id: "wardkeeper_harness",
    name: "수호대 전투갑 재단",
    desc: "성소 수호 병영의 결계 실타래를 전투갑으로 엮습니다.",
    output: "wardkeeperHarness",
    gold: 1260,
    materials: { guardianThread: 8, starDust: 3 },
    unlock: { questIndex: 14, sanctuary: { wardens: 1 } },
    unique: true,
  },
  {
    id: "tideglass_vow",
    name: "조류유리 맹세부적 세공",
    desc: "항구와 습지의 기억을 부적에 새겨 서약기 운용을 보완합니다.",
    output: "tideglassVow",
    gold: 1620,
    materials: { starDust: 6, abyssCore: 1 },
    unlock: { questIndex: 22, memories: 8 },
    unique: true,
  },
  {
    id: "rune_cache",
    name: "각인 보관함 조율",
    desc: "몬스터 각인 연구를 바탕으로 희귀 각인을 하나 더 엮습니다.",
    output: "eclipseRune",
    gold: 2400,
    materials: { starDust: 8, abyssCore: 2 },
    unlock: { questIndex: 34, runes: 3 },
  },
  {
    id: "riftbreaker_greatsword",
    name: "균열파쇄 대검 단조",
    desc: "균열 층을 돌파한 기록과 심연 핵을 합쳐 수호자용 대검을 만듭니다.",
    output: "riftbreakerGreatsword",
    gold: 5200,
    materials: { oathSteel: 14, abyssCore: 5 },
    unlock: { questIndex: 42, expeditions: 2, sanctuary: { forge: 2 } },
    unique: true,
  },
  {
    id: "dawnweave_mantle",
    name: "새벽직조 망토갑 직조",
    desc: "후반 지역의 새벽 프리즘을 수호 실타래와 겹쳐 전설 방어구로 만듭니다.",
    output: "dawnweaveMantle",
    gold: 6400,
    materials: { guardianThread: 16, abyssCore: 4, dawnPrism: 1 },
    unlock: { questIndex: 56, chronicles: 24, sanctuary: { dawnaltar: 1 } },
    unique: true,
  },
  {
    id: "oathsmith_seal",
    name: "서약공 장인 인장 완성",
    desc: "제작 장비, 기억, 연대기, 성소 재건을 한 인장에 모아 최종 제작 목표를 완성합니다.",
    output: "oathsmithSeal",
    gold: 9200,
    materials: { starDust: 18, abyssCore: 6, dawnPrism: 2 },
    unlock: {
      questIndex: 68,
      memories: 24,
      chronicles: 36,
      crafted: 5,
      sanctuaryTotal: 12,
    },
    unique: true,
  },
];

const ALCHEMY_RECIPES = [
  {
    id: "field_ration",
    name: "야영 보급식 조리",
    desc: "채집한 루멘 약초를 회복약과 함께 말려 짧은 사냥용 보급식으로 만듭니다.",
    output: "fieldRation",
    outputCount: 2,
    gold: 45,
    materials: { greenHerb: 2, smallPotion: 1 },
    unlock: {},
  },
  {
    id: "hunter_stew",
    name: "사냥꾼 매운 스튜",
    desc: "잿불 고추와 월갓 버섯으로 현상수배와 강적 사냥 전에 먹는 공격식을 끓입니다.",
    output: "hunterStew",
    outputCount: 1,
    gold: 160,
    materials: { greenHerb: 2, emberPepper: 1, mooncapMushroom: 1 },
    unlock: { questIndex: 8 },
  },
  {
    id: "ward_tea",
    name: "수호 차 우림",
    desc: "조류 다시마와 설련을 우려 보스 예고 공격을 버티는 방어 차를 만듭니다.",
    output: "wardTea",
    outputCount: 1,
    gold: 220,
    materials: { tideKelp: 3, frostLotus: 1, manaDew: 1 },
    unlock: { questIndex: 18, stability: { greenwood: 25 } },
  },
  {
    id: "sage_elixir",
    name: "현자의 영약 정제",
    desc: "균열화와 별가루를 정제해 서약 전술 운용 시간을 늘리는 영약을 만듭니다.",
    output: "sageElixir",
    outputCount: 1,
    gold: 520,
    materials: { riftBloom: 2, starDust: 3, mooncapMushroom: 2 },
    unlock: { questIndex: 34, chronicles: 10 },
  },
  {
    id: "dawn_banquet",
    name: "새벽 만찬 준비",
    desc: "새벽 인삼, 균열화, 프리즘을 장기 원정용 전설 만찬으로 완성합니다.",
    output: "dawnBanquet",
    outputCount: 1,
    gold: 1280,
    materials: { dawnGinseng: 2, riftBloom: 3, dawnPrism: 1 },
    unlock: { questIndex: 58, expeditions: 2, memories: 20 },
  },
];

const FORAGE_NODE_TYPES = {
  herb: {
    label: "약초 군락",
    color: "#53e2a8",
    cooldown: 300,
  },
  ore: {
    label: "광물 더미",
    color: "#a8bdd5",
    cooldown: 420,
  },
  relic: {
    label: "유적 화초",
    color: "#d08cff",
    cooldown: 540,
  },
};

const OATH_ARTS = [
  {
    id: "cleave",
    key: "K",
    name: "서약 참격",
    unlock: 0,
    cost: 36,
    cooldown: 5.5,
    minCooldown: 2.6,
    range: 180,
    arc: 1.35,
    multiplier: 2.4,
    color: "#d08cff",
    desc: "전방 넓은 범위를 베어 여러 적을 동시에 타격합니다.",
  },
  {
    id: "spear",
    key: "2",
    name: "별빛 투창",
    unlock: 2,
    cost: 46,
    cooldown: 7.2,
    minCooldown: 3.2,
    range: 390,
    arc: 0.32,
    multiplier: 3.35,
    color: "#48a5ff",
    effectKind: "line",
    desc: "긴 직선 궤적으로 멀리 있는 강적을 꿰뚫습니다.",
  },
  {
    id: "ward",
    key: "3",
    name: "수호 결계",
    unlock: 4,
    cost: 42,
    cooldown: 10.5,
    minCooldown: 5.8,
    range: 160,
    arc: Math.PI,
    multiplier: 1.45,
    color: "#53e2a8",
    effectKind: "ring",
    shield: 2.2,
    desc: "주변 적을 밀어내며 짧은 보호막과 무적 시간을 얻습니다.",
  },
  {
    id: "rupture",
    key: "4",
    name: "균열 폭쇄",
    unlock: 7,
    cost: 58,
    cooldown: 13.5,
    minCooldown: 7.2,
    range: 230,
    arc: Math.PI,
    multiplier: 2.05,
    color: "#ffba5a",
    effectKind: "burst",
    slow: 1.6,
    desc: "주변 균열을 터뜨려 넓은 범위에 큰 피해와 둔화를 줍니다.",
  },
];

const COMPANIONS = [
  {
    id: "lia",
    name: "리아",
    role: "루멘 기록관",
    color: "#f8f871",
    accent: "#53e2a8",
    unlockQuest: 0,
    range: 360,
    cooldown: 2.8,
    damage: 0.42,
    stats: { xpGain: 0.02, wis: 1 },
    growth: { xpGain: 0.001, wis: 0.15 },
    story:
      "사라진 영웅들의 이름을 기록하며 서약자의 여정을 처음부터 따라옵니다.",
    passive: "경험치 획득과 지혜를 조금 올립니다.",
  },
  {
    id: "bran",
    name: "브란",
    role: "회색 방패",
    color: "#48a5ff",
    accent: "#a8bdd5",
    unlockQuest: 12,
    range: 150,
    cooldown: 3.3,
    damage: 0.56,
    melee: true,
    stats: { def: 3, damageReduce: 0.025 },
    growth: { def: 0.35, damageReduce: 0.001 },
    story: "몰락한 성채의 방패병으로, 강적의 돌진을 막는 데 익숙합니다.",
    passive: "방어와 피해 감소를 올립니다.",
  },
  {
    id: "sera",
    name: "세라",
    role: "조류 사제",
    color: "#53e2a8",
    accent: "#42d7ff",
    unlockQuest: 28,
    range: 310,
    cooldown: 7.4,
    damage: 0.34,
    heal: 86,
    stats: { mpRegen: 0.55, vit: 1 },
    growth: { mpRegen: 0.025, vit: 0.12 },
    story: "항구의 조류 성소를 지키던 사제로, 위험한 전투 중 회복을 돕습니다.",
    passive: "MP 회복과 체력을 올리고, 전투 중 낮은 체력을 회복합니다.",
  },
  {
    id: "kael",
    name: "카엘",
    role: "잿불 사냥꾼",
    color: "#ffba5a",
    accent: "#ff5f6d",
    unlockQuest: 44,
    range: 390,
    cooldown: 2.45,
    damage: 0.5,
    stats: { atk: 5, dropChance: 0.006 },
    growth: { atk: 0.45, dropChance: 0.0003 },
    story: "잿불 단조장에서 괴수의 흔적을 추적하던 사냥꾼입니다.",
    passive: "공격과 장비 드롭률을 올립니다.",
  },
  {
    id: "nyx",
    name: "닉스",
    role: "월식 정찰자",
    color: "#d08cff",
    accent: "#111827",
    unlockQuest: 60,
    range: 430,
    cooldown: 2.15,
    damage: 0.54,
    stats: { agi: 2, goldGain: 0.035 },
    growth: { agi: 0.18, goldGain: 0.0012 },
    story:
      "월식림의 그림자 길을 아는 정찰자로, 후반 지역에서 빠른 교전을 돕습니다.",
    passive: "민첩과 골드 획득량을 올립니다.",
  },
];

const COMPANION_MISSION_STAGES = [
  {
    companion: "lia",
    stages: [
      {
        key: "names",
        title: "사라진 이름 대조",
        desc: "리아와 함께 기억 조각을 대조해 영웅서기의 빈 이름을 복원합니다.",
        goal: "기억 조각 4개 수집",
        required: 4,
        progress: () => collectedMemoryCount(),
        stats: { xpGain: 0.01, wis: 0.4 },
        reward: { xp: 420, gold: 180, item: "starDust" },
      },
      {
        key: "index",
        title: "지역 색인 정리",
        desc: "각 지역 연대기를 엮어 다음 장의 숨은 근거를 찾습니다.",
        goal: "지역 연대기 6개 완료",
        required: 6,
        progress: () => claimedChronicleCount(),
        stats: { xpGain: 0.015, skillDamage: 0.012 },
        reward: { xp: 720, gold: 260, item: "abyssCore" },
      },
      {
        key: "choice",
        title: "결의의 원문",
        desc: "완료한 장의 결의를 기록해 영웅서기의 주석을 완성합니다.",
        goal: "서약 결의 6개 선택",
        required: 6,
        progress: () => totalOathDecisionCount(),
        stats: { wis: 1, xpGain: 0.02, skillDamage: 0.018 },
        reward: { xp: 1180, gold: 420, item: "dawnPrism", renown: 2 },
      },
    ],
  },
  {
    companion: "bran",
    stages: [
      {
        key: "shieldline",
        title: "회색 방패선",
        desc: "브란과 전선을 정리해 성소로 이어지는 방패선을 복구합니다.",
        goal: "몬스터 120마리 처치",
        required: 120,
        progress: () => totalBestiaryKills(),
        stats: { def: 1.5, damageReduce: 0.006 },
        reward: { xp: 520, gold: 220, item: "guardianThread" },
      },
      {
        key: "wanted",
        title: "방패 현상수배",
        desc: "위험 표적의 공격 방식을 분석해 브란의 방어 반격을 강화합니다.",
        goal: "현상수배 5회 완료",
        required: 5,
        progress: () => totalBountyClaims(),
        stats: { def: 2, vit: 0.8 },
        reward: { xp: 840, gold: 360, item: "oathSteel", itemCount: 2 },
      },
      {
        key: "citadel",
        title: "성소 방벽 재건",
        desc: "성소 시설을 되살려 브란이 지킬 수 있는 실제 방어 거점을 세웁니다.",
        goal: "성소 재건 합계 10단계",
        required: 10,
        progress: () => sanctuaryTotalLevel(),
        stats: { def: 3, damageReduce: 0.012, healingPower: 0.012 },
        reward: { xp: 1260, gold: 520, item: "dawnPrism", renown: 2 },
      },
    ],
  },
  {
    companion: "sera",
    stages: [
      {
        key: "herbs",
        title: "조류 약초 지도",
        desc: "세라와 야영 보급을 정리해 보스전 전 준비 루프를 안정화합니다.",
        goal: "채집 20회 완료",
        required: 20,
        progress: () => totalForageHarvests(),
        stats: { healingPower: 0.018, mpRegen: 0.12 },
        reward: { xp: 500, gold: 170, item: "greenHerb", itemCount: 3 },
      },
      {
        key: "camp",
        title: "회복 야영식",
        desc: "연금과 야영식 기록을 쌓아 장기 탐험 중 회복 효율을 높입니다.",
        goal: "연금/요리 10회 제작",
        required: 10,
        progress: () => totalAlchemyBrews(),
        stats: { healingPower: 0.025, vit: 0.6 },
        reward: { xp: 780, gold: 260, item: "wardTea" },
      },
      {
        key: "vows",
        title: "주민을 위한 기도",
        desc: "지역 주민의 후일담을 세라와 정리해 회복 서약의 의미를 남깁니다.",
        goal: "외전 기록 8개 완료",
        required: 8,
        progress: () => claimedSideStoryCount(),
        stats: { mpRegen: 0.28, healingPower: 0.035, xpGain: 0.01 },
        reward: { xp: 1120, gold: 410, item: "dawnGinseng", renown: 2 },
      },
    ],
  },
  {
    companion: "kael",
    stages: [
      {
        key: "tracks",
        title: "정예 흔적 추적",
        desc: "카엘과 정예의 발자국을 추적해 같은 필드 전투의 변수를 읽습니다.",
        goal: "정예 몬스터 15마리 처치",
        required: 15,
        progress: () => totalEliteKills(),
        stats: { atk: 1.8, dropChance: 0.002 },
        reward: { xp: 760, gold: 320, item: "oathSteel", itemCount: 2 },
      },
      {
        key: "arsenal",
        title: "전설 사냥감",
        desc: "희귀 장비 수집을 카엘의 사냥 기록으로 남겨 전리품 감각을 끌어올립니다.",
        goal: "전설 장비 1개 보유",
        required: 1,
        progress: () => ownedLegendaryEquipmentCount(),
        stats: { atk: 2.4, dropChance: 0.004 },
        reward: { xp: 1040, gold: 520, item: "starDust", itemCount: 2 },
      },
      {
        key: "mastery",
        title: "무구 사냥술",
        desc: "여러 장비를 오래 다뤄 카엘과 함께 장비별 사냥 방식을 체득합니다.",
        goal: "장비 숙련 총합 18",
        required: 18,
        progress: () => totalGearMasteryLevel(),
        stats: { atk: 3.2, basicDamage: 0.022, dropChance: 0.005 },
        reward: { xp: 1460, gold: 680, item: "abyssCore", renown: 2 },
      },
    ],
  },
  {
    companion: "nyx",
    stages: [
      {
        key: "riftstep",
        title: "그림자 균열 답사",
        desc: "닉스와 균열 길을 표시해 후반 지역의 이동 판단을 빠르게 만듭니다.",
        goal: "균열 정복 기록 2개",
        required: 2,
        progress: () => (state.expeditionLog || []).length,
        stats: { agi: 0.8, goldGain: 0.01 },
        reward: { xp: 900, gold: 420, item: "abyssCore" },
      },
      {
        key: "signals",
        title: "돌발 신호 해독",
        desc: "지역 돌발 사건의 신호를 정리해 빠른 판단과 보상 회수를 돕습니다.",
        goal: "지역 돌발 사건 6회 해결",
        required: 6,
        progress: () => (state.worldEventLog || []).length,
        stats: { agi: 1.2, goldGain: 0.016, dropChance: 0.002 },
        reward: { xp: 1180, gold: 560, item: "riftBloom", itemCount: 2 },
      },
      {
        key: "deepmap",
        title: "월식 심층 지도",
        desc: "후반 지역의 외전과 균열 기록을 하나로 엮어 닉스의 정찰망을 완성합니다.",
        goal: "외전 기록 16개 완료",
        required: 16,
        progress: () => claimedSideStoryCount(),
        stats: { agi: 1.8, goldGain: 0.022, skillDamage: 0.018 },
        reward: { xp: 1680, gold: 780, item: "dawnPrism", renown: 3 },
      },
    ],
  },
];

const COMPANION_MISSIONS = COMPANION_MISSION_STAGES.flatMap((group) =>
  group.stages.map((stage, index) => ({
    ...stage,
    id: `${group.companion}_${stage.key}`,
    companion: group.companion,
    stage: index + 1,
  })),
);

const BOSS_REWARDS = [
  "greenSigil",
  "tideCharm",
  "emberBlade",
  "snowSigil",
  "oathMantle",
  "eclipseRing",
  "starforgedBlade",
  "dawnRelic",
  "oathTonic",
  "shadeBand",
  "duelistRapier",
  "stalkerVeil",
  "sirenPearl",
  "automatonGear",
  "alchemistBand",
  "sentinelPlate",
  "seraphFeather",
  "voidCrown",
  "archonHalo",
  "dawnRelic",
];
