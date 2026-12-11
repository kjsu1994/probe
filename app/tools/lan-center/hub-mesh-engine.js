/* =========================================================================
   Good ETC Studio OS — LAN Mesh Discovery & Hub WebSocket File Relay Engine
   (Zero-Build Module 1/3: Zero-Conf UDP/HTTP Mesh, /hub Rooms & Chunked Relay)
   ========================================================================= */
(function () {
  "use strict";

  const App = window.GoodEtcApp;
  const UI = window.GoodEtcUI;

  const HUB_CHUNK_SIZE = 24 * 1024; // 24KB raw -> ~33KB Base64 JSON (safe under 64KB proxy/legacy limits)
  const P2P_CHUNK_SIZE = 32 * 1024;
  const CLOUD_MAX_FILE_BYTES = 200 * 1024 * 1024; // 200MB (protects Render 100GB/mo free tier)
  const LOCAL_MAX_FILE_BYTES = 1024 * 1024 * 1024; // 1GB on Local LAN / Single-EXE
  const P2P_MAX_FILE_BYTES = 1024 * 1024 * 1024; // 1GB on Serverless WebRTC P2P (0MB server traffic)
  const MAX_RECV_CACHE_BYTES = 1536 * 1024 * 1024; // 1.5GB RAM budget (always keeps latest 1GB file intact)
  const MAX_RECV_CACHE_COUNT = 10;

  function revokeTransferBlob(tr) {
    if (!tr) return;
    if (tr.blobUrl) {
      try {
        URL.revokeObjectURL(tr.blobUrl);
      } catch (_e) {}
      tr.blobUrl = "";
    }
    if (Array.isArray(tr.chunks)) tr.chunks = [];
  }

  function pruneRecvTransfers(map, protectId) {
    const completed = Array.from(map.values()).filter(
      (t) => t.done && t.blobUrl,
    );
    let totalBytes = completed.reduce(
      (acc, t) => acc + (Number(t.size) || 0),
      0,
    );
    let remaining = completed.length;
    let evicted = 0;

    for (const tr of completed) {
      if (tr.id === protectId) continue;
      const overCount = remaining > MAX_RECV_CACHE_COUNT;
      const overBytes = totalBytes > MAX_RECV_CACHE_BYTES && remaining > 1;
      if (!overCount && !overBytes) break;
      revokeTransferBlob(tr);
      map.delete(tr.id);
      totalBytes -= Number(tr.size) || 0;
      remaining -= 1;
      evicted += 1;
    }
    if (evicted > 0) {
      UI.showToast(
        `브라우저 메모리 보호를 위해 오래된 임시 파일 ${evicted}건을 자동 정리했습니다.`,
        "info",
        3400,
      );
    }
  }

  function clearRecvMap(map) {
    let count = 0;
    for (const tr of map.values()) {
      revokeTransferBlob(tr);
      count += 1;
    }
    map.clear();
    return count;
  }

  function getRecvCacheStats(map) {
    let count = 0;
    let bytes = 0;
    for (const tr of map.values()) {
      if (tr.done && tr.blobUrl) {
        count += 1;
        bytes += Number(tr.size) || 0;
      }
    }
    return { count, bytes };
  }

  window.addEventListener("pagehide", () => {
    for (const tr of hub.recvTransfers.values()) revokeTransferBlob(tr);
    for (const tr of p2p.recvTransfers.values()) revokeTransferBlob(tr);
  });

  function isLocalLanEndpoint(ep) {
    if (!ep) return false;
    return !ep.isSecure && App.isPrivateLanHost(ep.host);
  }

  function getHubFileLimit() {
    if (hub.connected && isLocalLanEndpoint(hub.endpoint)) {
      return { bytes: LOCAL_MAX_FILE_BYTES, label: "로컬 LAN · 최대 1GB" };
    }
    if (hub.connected) {
      return { bytes: CLOUD_MAX_FILE_BYTES, label: "클라우드 · 최대 200MB" };
    }
    const env = App.detectAppEnvironment();
    return env.needsWss
      ? { bytes: CLOUD_MAX_FILE_BYTES, label: "클라우드 · 최대 200MB" }
      : { bytes: LOCAL_MAX_FILE_BYTES, label: "로컬 LAN · 최대 1GB" };
  }

  /* ---- Shared WebSocket Hub State ---- */
  const hub = {
    ws: null,
    connected: false,
    connecting: false,
    statusText: "허브 미연결",
    clientId: "",
    name: "",
    host: "",
    port: "",
    hostName: "",
    source: "", // ethernet-auto | local-self | cloud-auto | manual | subnet-scan
    endpoint: null,
    rooms: [],
    currentRoom: null,
    participants: [],
    sendTransfers: new Map(),
    recvTransfers: new Map(),
    chatLog: [],
    listeners: new Set(),
    manualDisconnect: false,
    reconnectAttempt: 0,
    reconnectTimer: null,
    pendingJoinRoomId: "",
    pendingJoinPin: "",
    lastJoinedDropRoomId: "",
    lastJoinedDropPin: "",
  };

  /* ---- Zero-Conf Ethernet Mesh Discovery State ---- */
  const mesh = {
    autoConnect: App.getLanAutoConnect(),
    discoveryActive: false,
    discoveryError: "",
    udpPort: 47000,
    selfNode: null,
    interfaces: [],
    peers: [],
    scannedPeers: [],
    recommendedHub: null,
    probing: false,
    scanning: false,
    scanProgress: 0,
    scanTotal: 0,
    lastUpdatedAt: 0,
    pollTimer: null,
    bootstrapped: false,
    autoConnectPromise: null,
    resolvedApiBase: "",
  };

  /* ---- Serverless WebRTC P2P State ---- */
  const p2p = {
    pc: null,
    dc: null,
    role: "", // "host" | "guest"
    state: "idle", // idle | gathering | waiting-answer | connecting | open | closed
    statusText: "대기 중 (서버 없이 브라우저끼리 직접 연결)",
    localCode: "",
    sendTransfers: new Map(),
    recvTransfers: new Map(),
    chatLog: [],
    listeners: new Set(),
  };

  function getCurrentNickname() {
    return (
      String(
        hub.name || App.storage.get(App.STORAGE_KEYS.lanName, "") || "",
      ).trim() || "Player"
    );
  }

  function updateHubNickname(rawName, opts = {}) {
    const clean = String(rawName || "")
      .trim()
      .slice(0, 24);
    if (!clean) return getCurrentNickname();
    hub.name = clean;
    App.storage.set(App.STORAGE_KEYS.lanName, clean);
    if (hub.connected && hub.ws && hub.ws.readyState === WebSocket.OPEN) {
      hubSend({
        type: "hello",
        name: clean,
        runtime: App.gameIsLauncherShell() ? "exe" : "web",
        pageHost: window.location.hostname || "",
        pagePort: window.location.port || "",
        gameHost: hub.endpoint ? getDisplayHubHost(hub.endpoint) : hub.host,
        gamePort: hub.port,
      });
    }
    emitHub();
    if (!opts.silent) {
      UI.showToast(`닉네임을 '${clean}'(으)로 변경했습니다.`, "success");
    }
    return clean;
  }

  async function promptNicknameChange() {
    const cur = getCurrentNickname();
    const next = await UI.showPrompt(
      "닉네임 변경",
      "공유방 참여자 목록과 채팅·파일 전송에 표시되는 이름입니다.",
      cur,
      { placeholder: "새 닉네임 (최대 24자)", okText: "변경" },
    );
    if (next === null) return cur;
    const trimmed = next.trim();
    if (!trimmed) {
      UI.showToast("닉네임을 입력해 주세요.", "warn");
      return cur;
    }
    if (trimmed === cur) return cur;
    return updateHubNickname(trimmed);
  }

  function leaveHubRoom(silent = false) {
    if (!hub.currentRoom) return;
    const leftName = hub.currentRoom.name || hub.currentRoom.id;
    hub.lastJoinedDropRoomId = "";
    hub.lastJoinedDropPin = "";
    hub.pendingJoinRoomId = "";
    hub.pendingJoinPin = "";
    hubSend({ type: "leave_room" });
    hub.currentRoom = null;
    hub.participants = [];
    hub.chatLog = [];
    emitHub();
    if (!silent) {
      UI.showToast(`'${leftName}' 방에서 나갔습니다.`, "info");
    }
  }

  function markInterruptedTransfers(sendMap, recvMap, reason = "연결 끊김") {
    for (const tr of sendMap.values()) {
      if (!tr.done && !tr.failed && !tr.cancelled) {
        tr.failed = true;
        tr.error = reason;
      }
    }
    for (const tr of recvMap.values()) {
      if (!tr.done && !tr.failed && !tr.cancelled) {
        tr.failed = true;
        tr.error = reason;
        tr.chunks = [];
      }
    }
  }

  function finalizeReceivedTransfer(tr, map, isP2p = false) {
    const expectedChunks = Math.max(1, Number(tr.totalChunks) || 1);
    const ordered = [];
    let missing = 0;
    for (let i = 0; i < expectedChunks; i += 1) {
      if (tr.chunks[i]) ordered.push(tr.chunks[i]);
      else missing += 1;
    }
    const blob = new Blob(ordered, { type: tr.mime });
    tr.chunks = [];

    const sizeMismatch =
      tr.size > 0 && (blob.size === 0 || blob.size !== tr.size);
    if ((tr.size > 0 && missing > 0) || sizeMismatch) {
      tr.failed = true;
      tr.done = false;
      tr.error =
        blob.size === 0
          ? "수신 데이터 없음 (0 B)"
          : `불완전 수신 (${App.formatBytes(blob.size)} / ${App.formatBytes(tr.size)})`;
      UI.showToast(`파일 수신 실패: ${tr.name} — ${tr.error}`, "error", 4200);
      return false;
    }

    tr.done = true;
    tr.failed = false;
    tr.error = "";
    tr.receivedBytes = blob.size;
    tr.blobUrl = URL.createObjectURL(blob);
    pruneRecvTransfers(map, tr.id);
    UI.showToast(
      `${isP2p ? "P2P " : ""}파일 수신 완료: ${tr.name} (${App.formatBytes(blob.size)})`,
      "success",
    );
    return true;
  }

  function emitHub() {
    hub.listeners.forEach((fn) => {
      try {
        fn();
      } catch (_err) {
        // ignore
      }
    });
  }

  function emitP2p() {
    p2p.listeners.forEach((fn) => {
      try {
        fn();
      } catch (_err) {
        // ignore
      }
    });
  }

  function hubSend(payload) {
    if (!hub.ws || hub.ws.readyState !== WebSocket.OPEN) return false;
    hub.ws.send(JSON.stringify(payload));
    return true;
  }

  function buildInviteUrl(tool = "lanCenter", roomId = "", pin = "") {
    try {
      const url = new URL(window.location.href);
      url.search = "";
      url.hash = "";
      if (hub.host) url.searchParams.set("lanHost", hub.host);
      if (hub.port) url.searchParams.set("lanPort", hub.port);
      if (roomId) url.searchParams.set("lanRoom", roomId);
      if (pin) url.searchParams.set("lanPin", pin);
      url.searchParams.set("tool", tool);
      return url.toString();
    } catch (_err) {
      return window.location.href;
    }
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return btoa(binary);
  }

  function base64ToUint8Array(b64) {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }

  function hasActiveTransfer() {
    for (const tr of hub.sendTransfers.values()) {
      if (!tr.done) return true;
    }
    for (const tr of hub.recvTransfers.values()) {
      if (!tr.done) return true;
    }
    return false;
  }

  function clearReconnectTimer() {
    if (hub.reconnectTimer) {
      clearTimeout(hub.reconnectTimer);
      hub.reconnectTimer = null;
    }
  }

  function getDisplayHubHost(ep) {
    if (!ep) return "";
    if (
      (ep.host === "127.0.0.1" || ep.host === "localhost") &&
      mesh.selfNode?.ip &&
      mesh.selfNode.ip !== "127.0.0.1"
    ) {
      return mesh.selfNode.ip;
    }
    return ep.host;
  }

  function syncActiveHubStorage(connected) {
    if (!hub.endpoint || !hub.endpoint.host) {
      App.setActiveLanHub(null);
      return;
    }
    const advertiseHost = getDisplayHubHost(hub.endpoint);
    const isSecure = Boolean(hub.endpoint.isSecure);
    const port = String(hub.endpoint.port || (isSecure ? "443" : "7000"));
    const omitPort =
      (isSecure && port === "443") || (!isSecure && port === "80");
    const wsOrigin = `${isSecure ? "wss" : "ws"}://${advertiseHost}${omitPort ? "" : `:${port}`}`;
    const info = {
      host: advertiseHost,
      port,
      hostName: hub.hostName || advertiseHost,
      isSecure,
      wsOrigin,
      connected: Boolean(connected),
      source: hub.source || "manual",
    };
    App.setActiveLanHub(info);
    if (connected && !isSecure) {
      App.setLastLanHub(info);
    }
  }

  function isSameNodeTarget(targetIp, targetPort, isSelfNode = false) {
    if (!hub.endpoint) return false;
    const env = App.detectAppEnvironment();
    const curPort = String(hub.endpoint.port || "7000");
    const nextPort = String(targetPort || "7000");
    if (
      isSelfNode &&
      !env.isFile &&
      env.localApiBase &&
      mesh.resolvedApiBase === env.localApiBase &&
      hub.endpoint.host === env.hostname &&
      curPort === String(env.port || (env.isHttps ? "443" : "80"))
    ) {
      return true;
    }
    if (curPort !== nextPort) return false;
    if (
      isSelfNode &&
      (hub.endpoint.host === "127.0.0.1" ||
        hub.endpoint.host === "localhost" ||
        hub.endpoint.host === targetIp)
    ) {
      return true;
    }
    return hub.endpoint.host === targetIp;
  }

  function getMergedNearbyNodes() {
    const map = new Map();
    if (mesh.selfNode) {
      const k = `${mesh.selfNode.ip}:${mesh.selfNode.port}`;
      map.set(k, Object.assign({}, mesh.selfNode, { isSelf: true }));
    }
    for (const p of mesh.peers) {
      const k = `${p.ip}:${p.port}`;
      map.set(k, Object.assign({}, p, { isSelf: false }));
    }
    for (const p of mesh.scannedPeers) {
      const k = `${p.ip}:${p.port}`;
      if (!map.has(k)) {
        map.set(k, Object.assign({}, p, { isSelf: false, viaScan: true }));
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if ((b.rooms || 0) !== (a.rooms || 0))
        return (b.rooms || 0) - (a.rooms || 0);
      if ((b.clients || 0) !== (a.clients || 0))
        return (b.clients || 0) - (a.clients || 0);
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return String(a.hostName || a.ip).localeCompare(
        String(b.hostName || b.ip),
      );
    });
  }

  async function probeHealthFast(host, port = "7000", timeoutMs = 450) {
    const cleanHost = String(host || "").trim();
    const cleanPort = String(port || "7000").trim() || "7000";
    if (!cleanHost) return null;
    const isSecure = cleanPort === "443" || !App.isPrivateLanHost(cleanHost);
    const url = `${isSecure ? "https" : "http"}://${cleanHost}${cleanPort === "443" || cleanPort === "80" ? "" : `:${cleanPort}`}/health`;
    const ctrl =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (!data || data.service !== "good-etc-hub") return null;
      return {
        nodeId: data.nodeId || `scan_${cleanHost}_${cleanPort}`,
        hostName: data.hostName || cleanHost,
        ip: cleanHost,
        port: Number(data.port || cleanPort),
        startedAt: Number(data.startedAt || Date.now() / 1000),
        rooms: Number(data.rooms || 0),
        dropRooms: Number(data.dropRooms || 0),
        gameRooms: Number(data.gameRooms || 0),
        clients: Number(data.clients || 0),
        isSelf: false,
        viaScan: true,
      };
    } catch (_err) {
      if (timer) clearTimeout(timer);
      return null;
    }
  }

  function getDiscoveryApiCandidates(env) {
    if (env.needsWss) return [];
    const list = [];
    const add = (base) => {
      const clean = String(base || "").replace(/\/+$/, "");
      if (clean && !list.includes(clean)) list.push(clean);
    };
    if (mesh.resolvedApiBase) add(mesh.resolvedApiBase);
    if (env.localApiBase) add(env.localApiBase);
    add("http://127.0.0.1:7000");
    return list;
  }

  async function fetchLanDiscoveryFrom(base, triggerProbe, timeoutMs) {
    const url = `${base}${triggerProbe ? "/api/lan/probe" : "/api/lan/peers"}`;
    const ctrl =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        method: triggerProbe ? "POST" : "GET",
        mode: "cors",
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (!data || !data.ok || !data.self) return null;
      return data;
    } catch (_err) {
      if (timer) clearTimeout(timer);
      return null;
    }
  }

  async function refreshLanPeers(triggerProbe = false) {
    const env = App.detectAppEnvironment();
    const candidates = getDiscoveryApiCandidates(env);
    if (!candidates.length) return null;
    mesh.probing = true;
    emitHub();
    try {
      for (const base of candidates) {
        const isKnown = base === mesh.resolvedApiBase;
        const data = await fetchLanDiscoveryFrom(
          base,
          triggerProbe,
          isKnown ? 3200 : 1200,
        );
        if (data) {
          mesh.resolvedApiBase = base;
          mesh.discoveryActive = Boolean(data.discoveryActive);
          mesh.discoveryError = String(data.discoveryError || "");
          mesh.udpPort = Number(data.udpPort || 47000);
          mesh.selfNode = data.self || null;
          mesh.interfaces = Array.isArray(data.interfaces)
            ? data.interfaces
            : [];
          mesh.peers = Array.isArray(data.peers) ? data.peers : [];
          mesh.recommendedHub = data.recommendedHub || null;
          mesh.lastUpdatedAt = Date.now();
          return data;
        }
      }
      mesh.resolvedApiBase = "";
      mesh.discoveryActive = false;
      return null;
    } finally {
      mesh.probing = false;
      emitHub();
    }
  }

  async function selectLocalLanInterface(ip) {
    const base =
      mesh.resolvedApiBase || App.detectAppEnvironment().localApiBase;
    if (!base) return null;
    try {
      const res = await fetch(`${base}/api/lan/interface`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: String(ip || "").trim() }),
      });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (data && data.ok) {
        mesh.selfNode = data.self || mesh.selfNode;
        mesh.interfaces = Array.isArray(data.interfaces)
          ? data.interfaces
          : mesh.interfaces;
        mesh.peers = Array.isArray(data.peers) ? data.peers : mesh.peers;
        mesh.recommendedHub = data.recommendedHub || mesh.recommendedHub;
        syncActiveHubStorage(hub.connected);
        emitHub();
      }
      return data;
    } catch (_err) {
      return null;
    }
  }

  async function scanEthernetSubnet(prefixRaw, portRaw = "7000") {
    const env = App.detectAppEnvironment();
    if (env.needsWss) {
      UI.showToast(
        "HTTPS 웹에서는 보안상 로컬 IP 스캔이 차단됩니다. 로컬/EXE에서 사용하세요.",
        "warn",
        3800,
      );
      return [];
    }
    const cleanPrefix = String(prefixRaw || "")
      .trim()
      .replace(/\.$/, "")
      .split(".")
      .slice(0, 3)
      .join(".");
    if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(cleanPrefix)) {
      UI.showToast(
        "스캔할 대역 앞 3자리를 입력하세요 (예: 192.168.0).",
        "warn",
      );
      return [];
    }
    const port = String(portRaw || "7000").trim() || "7000";
    if (mesh.scanning) return mesh.scannedPeers;
    mesh.scanning = true;
    mesh.scanProgress = 0;
    mesh.scanTotal = 254;
    emitHub();

    const ips = [];
    for (let i = 1; i <= 254; i += 1) ips.push(`${cleanPrefix}.${i}`);
    const found = [];
    const concurrency = 36;
    let cursor = 0;

    async function worker() {
      while (cursor < ips.length) {
        const idx = cursor++;
        const ip = ips[idx];
        const hit = await probeHealthFast(ip, port, 420);
        if (hit) found.push(hit);
        mesh.scanProgress += 1;
        if (mesh.scanProgress % 18 === 0 || mesh.scanProgress === ips.length) {
          emitHub();
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    mesh.scanning = false;
    mesh.scannedPeers = found;
    emitHub();
    if (found.length) {
      UI.showToast(
        `${cleanPrefix}.* 대역에서 Good ETC 허브 ${found.length}대를 찾았습니다!`,
        "success",
      );
    } else {
      UI.showToast(
        `${cleanPrefix}.* 대역에서 응답한 허브가 없습니다. 방화벽 허용(.bat)을 확인하세요.`,
        "info",
        3800,
      );
    }
    return found;
  }

  function connectToNode(node, opts = {}) {
    if (!node || !node.ip) return;
    const env = App.detectAppEnvironment();
    let connectHost = node.isSelf ? "127.0.0.1" : node.ip;
    let connectPort = String(node.port || "7000");

    // Behind Docker/Nginx reverse proxy (e.g. http://192.168.1.72:8085 or http://localhost:8085),
    // connect through the active page origin so both Host and Mac/LAN colleagues work over 1 port!
    if (
      node.isSelf &&
      !env.isFile &&
      env.localApiBase &&
      mesh.resolvedApiBase === env.localApiBase &&
      env.hostname
    ) {
      connectHost = env.hostname;
      connectPort = env.port || (env.isHttps ? "443" : "80");
    }

    return connectHub(connectHost, connectPort, hub.name, {
      hostName: node.hostName || connectHost,
      source: opts.source || (node.isSelf ? "local-self" : "ethernet-auto"),
      silentToast: Boolean(opts.silentToast),
      joinRoomId: opts.joinRoomId || "",
      joinPin: opts.joinPin || "",
    });
  }

  function evaluateAutoMeshSwitch(snapshot) {
    if (!snapshot || !snapshot.recommendedHub) return;
    if (!mesh.autoConnect || hub.manualDisconnect) return;
    // Never interrupt an active room or ongoing file transfer!
    if (hub.currentRoom || hasActiveTransfer()) return;
    const rec = snapshot.recommendedHub;
    if (hub.connected && isSameNodeTarget(rec.ip, rec.port, rec.isSelf)) return;
    if (hub.connecting) return;

    // Auto-switch if disconnected OR if another PC on the Ethernet has active rooms/elected lead
    if (
      !hub.connected ||
      (!rec.isSelf && !isSameNodeTarget(rec.ip, rec.port, false))
    ) {
      connectToNode(rec, {
        source: rec.isSelf ? "local-self" : "ethernet-auto",
        silentToast: Boolean(rec.isSelf && !hub.connected),
      });
    }
  }

  function startMeshPolling() {
    if (!mesh.resolvedApiBase || mesh.pollTimer) return;
    mesh.pollTimer = setInterval(async () => {
      if (document.hidden || !mesh.resolvedApiBase) return;
      const snap = await refreshLanPeers(false);
      if (snap) evaluateAutoMeshSwitch(snap);
    }, 4000);
  }

  async function ensureAutoConnect(opts = {}) {
    if (mesh.autoConnectPromise && !opts.force) {
      return mesh.autoConnectPromise;
    }
    const task = _runEnsureAutoConnect(opts);
    mesh.autoConnectPromise = task;
    try {
      return await task;
    } finally {
      if (mesh.autoConnectPromise === task) mesh.autoConnectPromise = null;
    }
  }

  async function _runEnsureAutoConnect(opts = {}) {
    const env = App.detectAppEnvironment();
    const params = App.gameLauncherParams();
    const force = Boolean(opts.force);

    if (hub.connected && !force) {
      startMeshPolling();
      return true;
    }
    if (hub.connecting && !force) return false;

    // 1. Explicit invite URL (?lanHost=...) always takes top priority
    const urlHost = params.get("lanHost");
    if (urlHost && (!mesh.bootstrapped || force)) {
      mesh.bootstrapped = true;
      await connectHub(urlHost, params.get("lanPort") || "", hub.name, {
        source: "invite-link",
        joinRoomId: params.get("lanRoom") || "",
        joinPin: params.get("lanPin") || "",
      });
      return true;
    }

    if (!force && (!mesh.autoConnect || hub.manualDisconnect)) {
      if (env.localApiBase) {
        await refreshLanPeers(false);
        startMeshPolling();
      }
      return false;
    }

    mesh.bootstrapped = true;

    // 2. Internet HTTPS (GitHub Pages / external web) -> auto-connect to default Render cloud hub
    if (env.needsWss) {
      const cloudHost = App.getCloudHubHost();
      if (cloudHost) {
        await connectHub(cloudHost, "443", hub.name, {
          hostName: cloudHost,
          source: "cloud-auto",
        });
        return true;
      }
      return false;
    }

    // 3. Local EXE / Python HTTP server (current origin OR background 127.0.0.1:7000)
    //    Works seamlessly even when opened via static dev server (e.g. localhost:8085)!
    const snap = await refreshLanPeers(true);
    if (snap && snap.recommendedHub) {
      startMeshPolling();
      await connectToNode(snap.recommendedHub, {
        source: snap.recommendedHub.isSelf ? "local-self" : "ethernet-auto",
        silentToast: Boolean(snap.recommendedHub.isSelf),
      });
      return true;
    }

    // 4. Static local HTTP (e.g. localhost:8085) or file:// without local server.py:
    //    (a) Probe last known Ethernet hub fast (480ms)
    const lastLan = App.getLastLanHub();
    if (lastLan && !lastLan.isSecure && lastLan.host) {
      const hit = await probeHealthFast(lastLan.host, lastLan.port, 480);
      if (hit) {
        mesh.scannedPeers = [hit];
        await connectToNode(hit, { source: "ethernet-auto" });
        return true;
      }
    }
    //    (b) If online, seamlessly auto-connect to default Render cloud hub (good-etc-hub.onrender.com)
    if (typeof navigator === "undefined" || navigator.onLine !== false) {
      const cloudHost = App.getCloudHubHost();
      if (cloudHost) {
        await connectHub(cloudHost, "443", hub.name, {
          hostName: cloudHost,
          source: "cloud-auto",
        });
        return true;
      }
    }
    return false;
  }

  async function connectHub(hostRaw, portRaw, nameRaw, options = {}) {
    clearReconnectTimer();
    disconnectHub(true, { keepReconnectIntent: true });
    hub.manualDisconnect = false;
    const env = App.detectAppEnvironment();
    const trimmedHost = String(hostRaw || "").trim();
    if (env.needsWss && !trimmedHost) {
      UI.showToast(
        "클라우드 서버 주소(예: good-etc-hub.onrender.com)를 입력하거나 서버 없는 P2P 탭을 이용하세요.",
        "warn",
        4200,
      );
      return;
    }

    const ep = App.parseNetworkEndpoint(trimmedHost, portRaw, { path: "/hub" });
    const name =
      String(nameRaw || "").trim() ||
      App.storage.get(App.STORAGE_KEYS.lanName, "") ||
      `User-${Math.floor(100 + Math.random() * 899)}`;

    App.storage.set(App.STORAGE_KEYS.lanName, name);
    hub.name = name;
    hub.host = trimmedHost || ep.host;
    hub.port = String(portRaw || "").trim() || ep.port;
    hub.hostName =
      String(options.hostName || "").trim() || getDisplayHubHost(ep);
    hub.source = String(options.source || "manual");
    hub.endpoint = ep;
    if (options.joinRoomId) {
      hub.pendingJoinRoomId = String(options.joinRoomId).trim();
      hub.pendingJoinPin = String(options.joinPin || "").trim();
    }

    if (ep.isMixedBlocked) {
      UI.showToast(
        "GitHub Pages(HTTPS)에서는 평문 ws:// 로컬 IP가 차단됩니다. 클라우드 wss:// 주소를 사용하거나 서버 없는 P2P 탭을 이용하세요.",
        "warn",
        5200,
      );
    }

    // Friendly wake-up probe for free cloud servers (Render cold start 20~40s)
    if (ep.isSecure && /onrender\.com|fly\.dev|railway\.app/i.test(ep.host)) {
      hub.connecting = true;
      hub.statusText = "클라우드 서버 깨우는 중... (최대 30초 소요)";
      emitHub();
      const wake = await App.wakeCloudServer(ep);
      if (!wake.ok) {
        hub.connecting = false;
        hub.statusText = `클라우드 응답 대기 실패 (${wake.error})`;
        emitHub();
        if (!options.silentToast) {
          UI.showToast(
            `클라우드 서버 확인 실패: ${wake.error}. 주소가 맞는지 확인 후 다시 시도하세요.`,
            "warn",
            4200,
          );
        }
        return;
      }
    }

    hub.connecting = true;
    hub.statusText = `연결 중... (${hub.hostName || ep.display})`;
    emitHub();

    try {
      const ws = new WebSocket(ep.wsUrl);
      hub.ws = ws;

      ws.onopen = () => {
        if (hub.ws !== ws) return;
        hub.connected = true;
        hub.connecting = false;
        hub.reconnectAttempt = 0;
        const displayHost = getDisplayHubHost(ep);
        const labelPrefix =
          hub.source === "cloud-auto"
            ? "클라우드 자동 연결"
            : hub.source === "ethernet-auto"
              ? "이더넷 자동 합류"
              : hub.source === "local-self"
                ? "내 PC 허브 연결됨"
                : "연결됨";
        hub.statusText = `${labelPrefix} (${hub.hostName && hub.hostName !== displayHost ? `${hub.hostName} · ` : ""}${displayHost})`;
        syncActiveHubStorage(true);
        hubSend({
          type: "hello",
          name: hub.name,
          runtime: env.mode,
          pageHost: env.hostname,
          pagePort: env.port,
          gameHost: displayHost,
          gamePort: ep.port,
        });
        hubSend({ type: "room_list" });
        if (hub.pendingJoinRoomId) {
          const rid = hub.pendingJoinRoomId;
          const pin = hub.pendingJoinPin;
          hub.pendingJoinRoomId = "";
          hub.pendingJoinPin = "";
          hubSend({ type: "join_room", roomId: rid, pin });
        }
        if (!options.silentToast) {
          const toastMsg =
            hub.source === "ethernet-auto"
              ? `같은 이더넷의 '${hub.hostName}' 허브에 자동 연결되었습니다!`
              : hub.source === "cloud-auto"
                ? `기본 클라우드 허브(${displayHost})에 자동 연결되었습니다!`
                : `통합 허브에 연결되었습니다 (${displayHost})`;
          UI.showToast(toastMsg, "success");
        }
        emitHub();
      };

      ws.onmessage = (event) => {
        if (hub.ws !== ws) return;
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch (_err) {
          return;
        }
        handleHubMessage(msg);
      };

      ws.onerror = () => {
        if (hub.ws !== ws) return;
        hub.connecting = false;
        hub.statusText = "연결 실패";
        if (!options.silentToast && hub.reconnectAttempt === 0) {
          UI.showToast(
            `허브 연결 실패 (${ep.wsUrl}) — 서버 실행 여부와 주소를 확인하세요.`,
            "error",
            4200,
          );
        }
        emitHub();
      };

      ws.onclose = () => {
        if (hub.ws !== ws) return;
        const prevDropRoom =
          hub.currentRoom?.feature === "drop"
            ? hub.currentRoom.id
            : hub.lastJoinedDropRoomId;
        const wasConnected = hub.connected;
        hub.connected = false;
        hub.connecting = false;
        hub.currentRoom = null;
        hub.participants = [];
        hub.ws = null;
        markInterruptedTransfers(
          hub.sendTransfers,
          hub.recvTransfers,
          "연결 끊김",
        );
        syncActiveHubStorage(false);
        if (
          hub.statusText.includes("연결") ||
          hub.statusText.includes("합류")
        ) {
          hub.statusText = "허브 미연결";
        }
        emitHub();

        // Resilient auto-reconnect & Ethernet failover
        if (!hub.manualDisconnect && mesh.autoConnect && wasConnected) {
          hub.reconnectAttempt += 1;
          if (hub.reconnectAttempt <= 3) {
            const delayMs =
              [1200, 2400, 4500][hub.reconnectAttempt - 1] || 4500;
            hub.statusText = `연결 복구 중... (${hub.reconnectAttempt}/3)`;
            emitHub();
            hub.reconnectTimer = setTimeout(async () => {
              if (hub.manualDisconnect || hub.connected) return;
              if (hub.reconnectAttempt >= 2 && env.localApiBase) {
                const snap = await refreshLanPeers(true);
                if (snap?.recommendedHub) {
                  connectToNode(snap.recommendedHub, {
                    source: snap.recommendedHub.isSelf
                      ? "local-self"
                      : "ethernet-auto",
                    silentToast: false,
                    joinRoomId: prevDropRoom || "",
                    joinPin: hub.lastJoinedDropPin || "",
                  });
                  return;
                }
              }
              connectHub(hub.host, hub.port, hub.name, {
                hostName: hub.hostName,
                source: hub.source,
                silentToast: true,
                joinRoomId: prevDropRoom || "",
                joinPin: hub.lastJoinedDropPin || "",
              });
            }, delayMs);
          }
        }
      };
    } catch (err) {
      hub.connecting = false;
      hub.statusText = "연결 오류";
      UI.showToast(`연결 오류: ${err.message}`, "error");
      emitHub();
    }
  }

  function disconnectHub(silent = false, opts = {}) {
    clearReconnectTimer();
    if (!opts.keepReconnectIntent) {
      hub.manualDisconnect = true;
      hub.reconnectAttempt = 0;
    }
    if (hub.ws) {
      const oldWs = hub.ws;
      hub.ws = null;
      try {
        oldWs.close();
      } catch (_err) {
        // ignore
      }
    }
    hub.connected = false;
    hub.connecting = false;
    hub.currentRoom = null;
    hub.participants = [];
    hub.statusText = "허브 미연결";
    if (!opts.keepReconnectIntent) {
      syncActiveHubStorage(false);
    }
    if (!silent) UI.showToast("허브 연결을 종료했습니다.", "info");
    emitHub();
  }

  function handleHubMessage(msg) {
    const type = msg.type;
    if (type === "hub_info") {
      hub.clientId = msg.id || "";
    } else if (type === "room_list") {
      hub.rooms = Array.isArray(msg.rooms) ? msg.rooms : [];
    } else if (type === "room_joined") {
      const prevId = hub.currentRoom?.id || "";
      hub.currentRoom = msg.room || {
        id: msg.roomId,
        name: msg.name || msg.roomId,
        feature: msg.feature || "drop",
      };
      if (hub.currentRoom?.id) {
        App.storage.set(App.STORAGE_KEYS.lanLastRoom, hub.currentRoom.id);
        if (hub.currentRoom.feature === "drop") {
          hub.lastJoinedDropRoomId = hub.currentRoom.id;
        }
      }
      hub.participants = Array.isArray(msg.participants)
        ? msg.participants
        : [];
      if (prevId !== hub.currentRoom.id) {
        hub.chatLog = [
          {
            system: true,
            text: `'${hub.currentRoom.name}' 방에 입장했습니다.`,
          },
        ];
      }
    } else if (type === "room_left") {
      if (!msg.roomId || hub.currentRoom?.id === msg.roomId) {
        hub.currentRoom = null;
        hub.participants = [];
        hub.chatLog = [];
      }
    } else if (type === "presence") {
      hub.participants = Array.isArray(msg.participants)
        ? msg.participants
        : [];
    } else if (type === "hub_error") {
      UI.showToast(msg.message || "허브 요청 오류", "warn");
    } else if (type === "chat_message") {
      hub.chatLog.push({
        from: msg.senderName || msg.fromName || msg.name || "참여자",
        text: String(msg.message ?? msg.text ?? ""),
        mine: Boolean(
          (msg.senderId || msg.fromId) &&
            (msg.senderId || msg.fromId) === hub.clientId,
        ),
      });
    } else if (type === "file_offer") {
      hub.recvTransfers.set(msg.transferId, {
        id: msg.transferId,
        name: msg.fileName || msg.name || "received-file",
        size: Number(msg.fileSize ?? msg.size) || 0,
        mime: msg.fileType || msg.mime || "application/octet-stream",
        totalChunks: Math.max(1, Number(msg.totalChunks) || 1),
        from: msg.senderName || msg.fromName || "상대방",
        chunks: [],
        received: 0,
        receivedBytes: 0,
        done: false,
        failed: false,
        cancelled: false,
        error: "",
        blobUrl: "",
      });
    } else if (type === "file_chunk") {
      const tr = hub.recvTransfers.get(msg.transferId);
      if (
        tr &&
        !tr.done &&
        !tr.failed &&
        !tr.cancelled &&
        typeof msg.data === "string"
      ) {
        const idx = Number(msg.chunkIndex ?? msg.index ?? tr.received);
        if (Number.isInteger(idx) && idx >= 0 && !tr.chunks[idx]) {
          const bytes = base64ToUint8Array(msg.data);
          tr.chunks[idx] = bytes;
          tr.received += 1;
          tr.receivedBytes = (tr.receivedBytes || 0) + bytes.byteLength;
        }
      }
    } else if (type === "file_cancel") {
      const tr = hub.recvTransfers.get(msg.transferId);
      if (tr && !tr.done) {
        tr.cancelled = true;
        tr.failed = false;
        tr.error = "상대가 전송을 취소함";
        tr.chunks = [];
        UI.showToast(`상대가 '${tr.name}' 전송을 취소했습니다.`, "info");
      }
    } else if (type === "file_done") {
      const tr = hub.recvTransfers.get(msg.transferId);
      if (tr && !tr.cancelled) {
        finalizeReceivedTransfer(tr, hub.recvTransfers, false);
      }
    }
    emitHub();
  }

  function cancelSendTransfer(transferId) {
    const rec = hub.sendTransfers.get(transferId);
    if (!rec || rec.done || rec.failed || rec.cancelled) return;
    rec.cancelled = true;
    rec.error = "전송 취소됨";
    hubSend({ type: "file_cancel", transferId });
    emitHub();
    UI.showToast(`'${rec.name}' 전송을 취소했습니다.`, "info");
  }

  async function sendDropFiles(fileList) {
    if (!hub.connected || !hub.currentRoom) {
      UI.showToast("먼저 공유방에 입장하세요.", "warn");
      return;
    }
    const othersCount = hub.participants.filter(
      (p) => p.id !== hub.clientId,
    ).length;
    if (hub.participants.length > 0 && othersCount === 0) {
      UI.showToast(
        "방에 다른 참여자가 아직 없습니다. 초대 링크를 공유하고 상대가 입장한 뒤 파일을 올려주세요.",
        "warn",
        4200,
      );
      return;
    }
    const limit = getHubFileLimit();
    const isCloud = Boolean(hub.endpoint?.isSecure);
    const maxBuffered = isCloud ? 256 * 1024 : 1024 * 1024;
    for (const file of Array.from(fileList || [])) {
      if (file.size > limit.bytes) {
        UI.showToast(
          `'${file.name}'은(는) 한도(${App.formatBytes(limit.bytes)})를 초과합니다. 대용량은 P2P 직통 모드를 이용하세요.`,
          "warn",
          4200,
        );
        continue;
      }
      const sendWs = hub.ws;
      if (!sendWs || sendWs.readyState !== WebSocket.OPEN) break;

      const transferId = `tr_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
      const totalChunks = Math.max(1, Math.ceil(file.size / HUB_CHUNK_SIZE));
      const record = {
        id: transferId,
        name: file.name,
        size: file.size,
        sent: 0,
        sentBytes: 0,
        totalChunks,
        done: false,
        failed: false,
        cancelled: false,
        error: "",
      };
      hub.sendTransfers.set(transferId, record);
      emitHub();

      const offered = hubSend({
        type: "file_offer",
        transferId,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || "application/octet-stream",
        totalChunks,
      });
      if (!offered) {
        record.failed = true;
        record.error = "연결 끊김";
        emitHub();
        break;
      }

      // Stream 24KB chunks one at a time via file.slice() to keep frames < 34KB and RAM low
      for (let i = 0; i < totalChunks; i += 1) {
        if (record.cancelled) break;
        if (
          !hub.connected ||
          hub.ws !== sendWs ||
          sendWs.readyState !== WebSocket.OPEN
        ) {
          record.failed = true;
          record.error = "연결 끊김";
          break;
        }
        while (sendWs.bufferedAmount > maxBuffered) {
          await new Promise((r) => setTimeout(r, 15));
          if (
            record.cancelled ||
            !hub.connected ||
            hub.ws !== sendWs ||
            sendWs.readyState !== WebSocket.OPEN
          ) {
            break;
          }
        }
        if (record.cancelled) break;
        if (
          !hub.connected ||
          hub.ws !== sendWs ||
          sendWs.readyState !== WebSocket.OPEN
        ) {
          record.failed = true;
          record.error = "연결 끊김";
          break;
        }
        const start = i * HUB_CHUNK_SIZE;
        const end = Math.min(file.size, start + HUB_CHUNK_SIZE);
        const slice = await file.slice(start, end).arrayBuffer();
        const ok = hubSend({
          type: "file_chunk",
          transferId,
          chunkIndex: i,
          totalChunks,
          data: arrayBufferToBase64(slice),
        });
        if (!ok) {
          record.failed = true;
          record.error = "전송 실패";
          break;
        }
        record.sent = i + 1;
        record.sentBytes = end;
        if (i % 6 === 0 || i === totalChunks - 1) emitHub();
        if (isCloud && i % 4 === 3) {
          await new Promise((r) => setTimeout(r, 4));
        }
      }

      if (record.cancelled) {
        emitHub();
        continue;
      }
      if (
        !record.failed &&
        hub.connected &&
        hub.ws === sendWs &&
        sendWs.readyState === WebSocket.OPEN
      ) {
        // Wait briefly for buffered chunks to flush before sending file_done
        let waitTicks = 0;
        while (
          sendWs.bufferedAmount > 0 &&
          sendWs.readyState === WebSocket.OPEN &&
          waitTicks < 120
        ) {
          await new Promise((r) => setTimeout(r, 20));
          waitTicks += 1;
        }
        if (sendWs.readyState === WebSocket.OPEN && hub.ws === sendWs) {
          hubSend({ type: "file_done", transferId });
          record.done = true;
          emitHub();
          UI.showToast(`파일 전송 완료: ${file.name}`, "success");
        } else {
          record.failed = true;
          record.error = "전송 중 연결 끊김";
          emitHub();
          UI.showToast(`파일 전송 실패: ${file.name} (연결 끊김)`, "error");
        }
      } else {
        record.failed = true;
        if (!record.error) record.error = "연결 끊김";
        emitHub();
        UI.showToast(`파일 전송 실패: ${file.name}`, "error");
      }
    }
  }

  const exported = {
    HUB_CHUNK_SIZE,
    CLOUD_MAX_FILE_BYTES,
    LOCAL_MAX_FILE_BYTES,
    MAX_RECV_CACHE_BYTES,
    MAX_RECV_CACHE_COUNT,
    hub,
    mesh,
    p2p,
    revokeTransferBlob,
    pruneRecvTransfers,
    clearRecvMap,
    getRecvCacheStats,
    isLocalLanEndpoint,
    getHubFileLimit,
    getCurrentNickname,
    updateHubNickname,
    promptNicknameChange,
    leaveHubRoom,
    markInterruptedTransfers,
    finalizeReceivedTransfer,
    emitHub,
    emitP2p,
    hubSend,
    buildInviteUrl,
    arrayBufferToBase64,
    base64ToUint8Array,
    hasActiveTransfer,
    clearReconnectTimer,
    getDisplayHubHost,
    syncActiveHubStorage,
    isSameNodeTarget,
    getMergedNearbyNodes,
    probeHealthFast,
    getDiscoveryApiCandidates,
    fetchLanDiscoveryFrom,
    refreshLanPeers,
    selectLocalLanInterface,
    scanEthernetSubnet,
    connectToNode,
    evaluateAutoMeshSwitch,
    startMeshPolling,
    ensureAutoConnect,
    connectHub,
    disconnectHub,
    handleHubMessage,
    cancelSendTransfer,
    sendDropFiles,
  };

  window.GoodEtcLanCore = exported;
})();
