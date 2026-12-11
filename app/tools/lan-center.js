/* =========================================================================
   Good ETC Studio OS — LAN / Cloud Entry Center & Share&Drop UI Views
   (Zero-Build Module 3/3: Consumes GoodEtcLanCore & GoodEtcLanP2P)
   ========================================================================= */
(function () {
  "use strict";

  const App = window.GoodEtcApp;
  const Icons = window.GoodEtcIcons;
  const UI = window.GoodEtcUI;
  const Core = window.GoodEtcLanCore;
  const P2P = window.GoodEtcLanP2P;

  const {
    LOCAL_MAX_FILE_BYTES,
    hub,
    mesh,
    p2p,
    revokeTransferBlob,
    clearRecvMap,
    getRecvCacheStats,
    getHubFileLimit,
    getCurrentNickname,
    updateHubNickname,
    promptNicknameChange,
    leaveHubRoom,
    emitHub,
    emitP2p,
    hubSend,
    buildInviteUrl,
    getDisplayHubHost,
    isSameNodeTarget,
    getMergedNearbyNodes,
    refreshLanPeers,
    selectLocalLanInterface,
    scanEthernetSubnet,
    connectToNode,
    ensureAutoConnect,
    connectHub,
    disconnectHub,
    cancelSendTransfer,
    sendDropFiles,
  } = Core;

  const {
    closeP2p,
    p2pCreateOffer,
    p2pAcceptOffer,
    p2pCompleteWithAnswer,
    p2pSendChat,
    p2pSendFiles,
    renderEnvironmentGuideHtml,
    wireEnvGuideButtons,
  } = P2P;

  /* ---- Tool 1: 통합 입장 센터 (LAN / Cloud Entry Center) ---- */
  UI.registerTool({
    id: "lanCenter",
    title: "통합 입장 센터",
    shortTitle: "통합 입장 센터",
    subtitle:
      "로컬 PC IP · 무료 클라우드(Render) · 서버 없는 P2P 환경별 멀티 게임·파일공유 허브",
    group: "network",
    icon: "wifi",
    keywords: [
      "lan",
      "hub",
      "cloud",
      "render",
      "p2p",
      "통합",
      "입장",
      "멀티",
      "공유",
    ],
    mount(root, { buildToolHeader, wireToolHeader }) {
      const env = App.detectAppEnvironment();
      const params = App.gameLauncherParams();
      const savedCloud = App.getCloudHubHost();
      const initName =
        App.storage.get(App.STORAGE_KEYS.lanName, "") || "Player";
      const initHost =
        params.get("lanHost") ||
        (env.needsWss ? savedCloud : env.defaultHost || "127.0.0.1");
      const initPort =
        params.get("lanPort") ||
        (env.needsWss ? "443" : env.defaultPort || "7000");
      const defaultSubnetPrefix = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\./.test(
        initHost,
      )
        ? initHost.split(".").slice(0, 3).join(".")
        : "192.168.0";

      root.innerHTML = `
        ${buildToolHeader(this, {
          extraActionsHtml: `
            <button type="button" class="btn btn-sm" id="btn-lan-goto-p2p">${Icons.svg("bolt", "svg-ic-sm")} 서버 없는 P2P</button>
            <button type="button" class="btn btn-sm" id="btn-lan-goto-drop">${Icons.svg("share2", "svg-ic-sm")} Share&Drop</button>
          `,
          helpHtml:
            "<div><strong>무설정 자동 연결</strong>: 같은 이더넷·로컬 망에서는 인터넷이 없어도 주변 PC를 1~2초 내 자동 발견해 하나의 공용 허브로 자동 합류합니다. 인터넷(GitHub Pages/온라인) 환경에서는 별도 설정 변경 없이 기본 클라우드 서버(<code>good-etc-hub.onrender.com</code>)로 자동 연결되며, 연결된 허브는 Share&Drop과 게임 아케이드 전체에 자동 공유됩니다.</div>",
        })}

        <!-- Beginner-Friendly Hero Auto-Connect Status Card -->
        <div class="pane-box lan-hero-card">
          <div class="lan-hero-top">
            <div class="lan-hero-status">
              <span class="lan-pulse-dot" id="lan-pulse-dot"></span>
              <div style="min-width:0;">
                <div class="lan-hero-title" id="lan-hero-title">연결 준비 중...</div>
                <div class="lan-hero-sub" id="lan-hero-sub">같은 이더넷 PC 및 기본 허브 상태를 확인하고 있습니다.</div>
              </div>
            </div>
            <div class="lan-hero-actions">
              <label class="lan-auto-toggle" data-tip="이더넷·클라우드 자동 연결" data-tip-pos="bottom">
                <span class="u-switch"><input type="checkbox" id="chk-lan-autoconnect" ${mesh.autoConnect ? "checked" : ""} /><span class="u-switch-track"></span></span>
                <span>자동 연결</span>
              </label>
              ${
                !env.needsWss
                  ? `<button type="button" class="btn btn-sm btn-primary" id="btn-lan-probe">${Icons.svg("refresh", "svg-ic-sm")} 주변 PC 찾기</button>`
                  : ""
              }
              <button type="button" class="btn btn-sm" id="btn-lan-cloud-quick">${Icons.svg("cloud", "svg-ic-sm")} 클라우드 연결</button>
              <button type="button" class="btn btn-sm" id="btn-lan-refresh">${Icons.svg("refresh", "svg-ic-sm")} 방 새로고침</button>
              <button type="button" class="btn btn-sm" id="btn-lan-copy-share">${Icons.svg("copy", "svg-ic-sm")} 초대 링크</button>
            </div>
          </div>
          <div class="stat-strip" style="margin-top:2px;">
            <span class="badge ${env.badgeClass}">${App.escapeHtml(env.label)}</span>
            <span class="badge" id="lan-conn-badge">허브 미연결</span>
            <span class="badge" id="lan-discovery-badge">${env.needsWss ? `기본 클라우드: ${App.escapeHtml(savedCloud)}` : "이더넷 자동 탐지 대기"}</span>
            <span class="badge" id="lan-shared-sync-badge">Share&Drop · 게임 아케이드 자동 연동</span>
          </div>
        </div>

        ${
          !env.needsWss
            ? `
        <!-- Nearby Ethernet PCs Radar -->
        <div class="pane-box">
          <div class="pane-head">
            <div>
              <strong>같은 이더넷 · 로컬 주변 PC 레이더</strong>
              <span class="badge" id="lan-nearby-count" style="margin-left:6px;">0대</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" id="btn-lan-self-hub">${Icons.svg("home", "svg-ic-sm")} 내 PC 허브</button>
              <button type="button" class="btn btn-sm" id="btn-lan-fw-dl">${Icons.svg("shield", "svg-ic-sm")} 방화벽 허용 .bat</button>
            </div>
          </div>
          <div id="lan-nearby-grid" class="lan-nearby-grid"></div>
          <div id="lan-nearby-hint" class="lan-nearby-hint"></div>
        </div>
        `
            : ""
        }

        <div class="split-pane">
          <div class="pane-box">
            <div class="pane-head">
              <strong>열린 게임 · 파일공유 방 목록</strong>
              <span class="badge" id="lan-room-count">0개</span>
            </div>
            <div id="lan-room-list" style="display:flex;flex-direction:column;gap:8px;"></div>
          </div>
          <div class="pane-box">
            <div class="pane-head">
              <strong>현재 방 참여자</strong>
              <span class="badge" id="lan-peer-count">0명</span>
            </div>
            <div id="lan-peer-list" style="display:flex;flex-direction:column;gap:8px;"></div>
          </div>
        </div>

        <!-- Power-user Manual Controls tucked cleanly inside <details> -->
        <details class="details-card">
          <summary>⚙ 고급 연결 설정 (닉네임 · 수동 IP · 대역 스캔 · 이더넷 어댑터 · 클라우드 주소)</summary>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm btn-primary" id="btn-lan-connect">지정 주소로 연결</button>
              <button type="button" class="btn btn-sm" id="btn-lan-wake">${Icons.svg("activity", "svg-ic-sm")} 서버 확인·깨우기</button>
              <button type="button" class="btn btn-sm" id="btn-lan-save-cloud">${Icons.svg("cloud", "svg-ic-sm")} 클라우드 기본값 저장</button>
              <button type="button" class="btn btn-sm" id="btn-lan-disconnect">연결 해제</button>
            </div>
            <div class="form-grid-2">
              <div>
                <label class="setting-label"><span>표시 닉네임</span></label>
                <input id="lan-name" class="field" value="${App.escapeHtml(initName)}" placeholder="닉네임" />
              </div>
              <div>
                <label class="setting-label"><span>호스트 IP 또는 클라우드 도메인</span></label>
                <input id="lan-host" class="field is-mono" value="${App.escapeHtml(initHost)}" placeholder="${env.needsWss ? "good-etc-hub.onrender.com" : "예: 192.168.0.14 또는 good-etc-hub.onrender.com"}" />
              </div>
            </div>
            <div class="form-grid-2">
              <div>
                <label class="setting-label"><span>포트 (로컬 7000, 클라우드/HTTPS 443)</span></label>
                <input id="lan-port" class="field is-mono" value="${App.escapeHtml(initPort)}" placeholder="7000" />
              </div>
              <div>
                <label class="setting-label"><span>자동 생성 초대 링크</span></label>
                <input id="lan-share-url" class="field is-mono" readonly />
              </div>
            </div>
            ${
              !env.needsWss
                ? `
            <div class="form-grid-2">
              <div>
                <label class="setting-label"><span>이더넷 어댑터(NIC) 선택 (멀티 랜카드용)</span></label>
                <select id="lan-nic-select" class="field is-mono">
                  <option value="">자동 선택 (최적 이더넷 우선)</option>
                </select>
              </div>
              <div>
                <label class="setting-label"><span>수동 서브넷 고속 스캔 (UDP 차단망 · file:// 용)</span></label>
                <div style="display:flex;gap:6px;">
                  <input id="lan-subnet-prefix" class="field is-mono" style="flex:1;" value="${App.escapeHtml(defaultSubnetPrefix)}" placeholder="예: 192.168.0" />
                  <button type="button" class="btn btn-sm" id="btn-lan-subnet-scan">대역 스캔</button>
                </div>
                <div id="lan-scan-status" style="font-size:0.74rem;color:var(--text-3);margin-top:4px;"></div>
              </div>
            </div>
            `
                : ""
            }
          </div>
        </details>

        <details class="details-card">
          <summary>접속 방법 안내 (오프라인 이더넷 자동 연결 · GitHub Pages 클라우드 · 서버 없는 P2P)</summary>
          ${renderEnvironmentGuideHtml(env)}
        </details>
      `;
      wireToolHeader(root);
      wireEnvGuideButtons(root);

      const nameEl = root.querySelector("#lan-name");
      const hostEl = root.querySelector("#lan-host");
      const portEl = root.querySelector("#lan-port");
      const shareEl = root.querySelector("#lan-share-url");
      const connBadge = root.querySelector("#lan-conn-badge");
      const discoveryBadge = root.querySelector("#lan-discovery-badge");
      const pulseDot = root.querySelector("#lan-pulse-dot");
      const heroTitle = root.querySelector("#lan-hero-title");
      const heroSub = root.querySelector("#lan-hero-sub");
      const autoChk = root.querySelector("#chk-lan-autoconnect");
      const nearbyGrid = root.querySelector("#lan-nearby-grid");
      const nearbyCount = root.querySelector("#lan-nearby-count");
      const nearbyHint = root.querySelector("#lan-nearby-hint");
      const nicSelect = root.querySelector("#lan-nic-select");
      const subnetInput = root.querySelector("#lan-subnet-prefix");
      const scanStatus = root.querySelector("#lan-scan-status");
      const roomListEl = root.querySelector("#lan-room-list");
      const peerListEl = root.querySelector("#lan-peer-list");
      const roomCountEl = root.querySelector("#lan-room-count");
      const peerCountEl = root.querySelector("#lan-peer-count");

      const updateShare = () => {
        hub.host = hostEl.value.trim();
        hub.port = portEl.value.trim();
        shareEl.value = buildInviteUrl("lanCenter", hub.currentRoom?.id || "");
      };

      const render = () => {
        if (autoChk) autoChk.checked = mesh.autoConnect;
        connBadge.className = `badge ${hub.connected ? "badge-ok" : hub.connecting ? "badge-warn" : ""}`;
        connBadge.textContent = hub.statusText;
        if (hub.connected && hub.endpoint) {
          const displayHost = getDisplayHubHost(hub.endpoint);
          if (document.activeElement !== hostEl) hostEl.value = displayHost;
          if (document.activeElement !== portEl)
            portEl.value = hub.endpoint.port;
        }
        shareEl.value = buildInviteUrl("lanCenter", hub.currentRoom?.id || "");
        roomCountEl.textContent = `${hub.rooms.length}개`;
        peerCountEl.textContent = `${hub.participants.length}명`;

        if (pulseDot) {
          pulseDot.className = `lan-pulse-dot ${hub.connected ? "is-online" : hub.connecting || mesh.probing || mesh.scanning ? "is-busy" : ""}`;
        }
        if (heroTitle && heroSub) {
          if (hub.connected && hub.endpoint) {
            const disp = getDisplayHubHost(hub.endpoint);
            const isCloud = hub.endpoint.isSecure;
            heroTitle.textContent = isCloud
              ? `인터넷 클라우드 허브 연결됨 · ${disp}`
              : `이더넷 허브 연결됨 · ${hub.hostName || disp} (${disp}:${hub.endpoint.port})`;
            heroSub.textContent = isCloud
              ? `별도 설정 없이 기본 클라우드 서버에 연결되었습니다. Share&Drop과 게임 아케이드 멀티가 즉시 연동됩니다.`
              : `같은 이더넷 망의 Share&Drop · 멀티 게임 7종이 이 허브를 자동으로 공유합니다. (열린 방 ${hub.rooms.length}개)`;
          } else if (hub.connecting || mesh.probing || mesh.scanning) {
            heroTitle.textContent = mesh.scanning
              ? `이더넷 대역 스캔 중... (${mesh.scanProgress}/${mesh.scanTotal})`
              : hub.statusText || "허브 연결 중...";
            heroSub.textContent =
              "잠시만 기다려 주세요. 응답하는 허브를 찾으면 자동으로 연결됩니다.";
          } else {
            heroTitle.textContent = "허브 미연결";
            heroSub.textContent = env.needsWss
              ? `기본 클라우드(${App.getCloudHubHost()})에 연결하거나 서버 없는 P2P를 이용하세요.`
              : "상단 '주변 PC 찾기' 또는 '클라우드 연결'을 눌러 바로 시작하세요.";
          }
        }

        if (discoveryBadge && !env.needsWss) {
          if (mesh.resolvedApiBase) {
            discoveryBadge.className = `badge ${mesh.discoveryActive ? "badge-ok" : "badge-warn"}`;
            discoveryBadge.textContent = mesh.discoveryActive
              ? `UDP ${mesh.udpPort} 이더넷 자동 탐지 활성`
              : "UDP 탐지 대기 (로컬 서버)";
          } else {
            discoveryBadge.className = "badge badge-info";
            discoveryBadge.textContent =
              "정적 웹/브라우저 모드 (클라우드 자동 · 대역 스캔 지원)";
          }
        }

        if (nicSelect && mesh.interfaces.length) {
          const curVal = mesh.selfNode?.ip || "";
          const optsHtml =
            '<option value="">자동 선택 (최적 이더넷 우선)</option>' +
            mesh.interfaces
              .map(
                (it) =>
                  `<option value="${App.escapeHtml(it.ip)}" ${it.ip === curVal ? "selected" : ""}>${App.escapeHtml(it.ip)} — ${App.escapeHtml(it.name || it.kind)}${it.virtual ? " (가상)" : ""}</option>`,
              )
              .join("");
          if (nicSelect.dataset.sig !== optsHtml) {
            nicSelect.dataset.sig = optsHtml;
            nicSelect.innerHTML = optsHtml;
          }
        }

        if (scanStatus) {
          scanStatus.textContent = mesh.scanning
            ? `스캔 중... ${mesh.scanProgress}/${mesh.scanTotal}`
            : mesh.scannedPeers.length
              ? `최근 스캔 결과: ${mesh.scannedPeers.length}대 발견`
              : "";
        }

        if (nearbyGrid) {
          const nodes = getMergedNearbyNodes();
          const remoteCount = nodes.filter((n) => !n.isSelf).length;
          if (nearbyCount) nearbyCount.textContent = `${nodes.length}대`;
          if (!nodes.length) {
            nearbyGrid.innerHTML = `<div class="todo-empty">감지된 로컬 PC가 없습니다. 같은 이더넷 PC에서 GoodETC_Launcher.exe를 켜거나, 고급 설정의 '대역 스캔' 또는 '클라우드 연결'을 이용하세요.</div>`;
          } else {
            nearbyGrid.innerHTML = nodes
              .map((node) => {
                const active =
                  hub.connected &&
                  isSameNodeTarget(node.ip, node.port, node.isSelf);
                const isRec =
                  mesh.recommendedHub &&
                  mesh.recommendedHub.nodeId === node.nodeId;
                return `
                <button type="button" class="lan-peer-node ${active ? "is-active-hub" : ""}" data-connect-node="${App.escapeHtml(node.ip)}" data-node-port="${App.escapeHtml(String(node.port || 7000))}" data-node-self="${node.isSelf ? "1" : "0"}" data-node-name="${App.escapeHtml(node.hostName || node.ip)}">
                  <div class="lan-peer-node-head">
                    <strong>${App.escapeHtml(node.hostName || node.ip)}</strong>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;">
                      ${active ? '<span class="badge badge-ok">연결됨</span>' : ""}
                      ${node.isSelf ? '<span class="badge badge-info">내 PC</span>' : '<span class="badge">같은 망</span>'}
                      ${isRec && !active ? '<span class="badge badge-warn">추천</span>' : ""}
                    </div>
                  </div>
                  <div class="lan-peer-node-meta">
                    <code>${App.escapeHtml(node.ip)}:${App.escapeHtml(String(node.port || 7000))}</code>
                    <span>방 ${Number(node.rooms || 0)}개 · ${Number(node.clients || 0)}명</span>
                  </div>
                </button>
              `;
              })
              .join("");

            nearbyGrid
              .querySelectorAll("[data-connect-node]")
              .forEach((btn) => {
                btn.onclick = () => {
                  const isSelf = btn.dataset.nodeSelf === "1";
                  connectToNode(
                    {
                      ip: btn.dataset.connectNode,
                      port: Number(btn.dataset.nodePort || 7000),
                      hostName: btn.dataset.nodeName,
                      isSelf,
                    },
                    { source: isSelf ? "local-self" : "ethernet-auto" },
                  );
                };
              });
          }

          if (nearbyHint) {
            if (remoteCount === 0 && env.localApiBase) {
              nearbyHint.innerHTML = `다른 PC가 아직 안 보이나요? 상대 PC에서도 <code>GoodETC_Launcher.exe</code>를 켜고, 양쪽 PC에서 <strong>방화벽 허용 .bat</strong>(TCP 7000 + UDP ${mesh.udpPort})을 1회 관리자 실행하면 2초 안에 자동 연결됩니다.`;
            } else if (remoteCount > 0) {
              nearbyHint.innerHTML = `같은 이더넷에서 <strong>${remoteCount}대</strong>의 다른 PC를 찾았습니다! 카드를 누르면 해당 PC 허브로 즉시 전환됩니다.`;
            } else {
              nearbyHint.innerHTML = "";
            }
          }
        }

        if (!hub.rooms.length) {
          roomListEl.innerHTML = `<div class="todo-empty">${hub.connected ? "열린 방이 없습니다. Share&Drop 또는 게임 아케이드에서 방을 만들어보세요." : "허브 서버에 연결하면 실시간 방 목록이 표시됩니다."}</div>`;
        } else {
          roomListEl.innerHTML = hub.rooms
            .map((r) => {
              const isDrop = r.feature === "drop";
              const isCur = hub.currentRoom?.id === r.id;
              const count = r.participants?.length ?? r.count ?? 0;
              return `
              <div class="lan-room-card">
                <div>
                  <strong>${App.escapeHtml(r.name || r.id)}</strong>
                  <div style="display:flex;gap:6px;margin-top:4px;">
                    <span class="badge ${isDrop ? "badge-info" : "badge-ok"}">${isDrop ? "Share&Drop" : `게임: ${App.escapeHtml(r.feature)}`}</span>
                    <span class="badge">${count}명</span>
                    ${r.locked ? '<span class="badge badge-warn">PIN</span>' : ""}
                    ${isCur ? '<span class="badge badge-ok">입장 중</span>' : ""}
                  </div>
                </div>
                <div style="display:flex;gap:6px;">
                  ${isCur ? `<button type="button" class="btn btn-sm btn-danger" data-leave-cur-room>나가기</button>` : ""}
                  <button type="button" class="btn btn-sm btn-primary" data-join-room="${App.escapeHtml(r.id)}" data-join-feat="${App.escapeHtml(r.feature)}">${isCur ? "열기" : "입장"}</button>
                </div>
              </div>
            `;
            })
            .join("");

          roomListEl
            .querySelectorAll("[data-leave-cur-room]")
            .forEach((btn) => {
              btn.onclick = () => leaveHubRoom();
            });

          roomListEl.querySelectorAll("[data-join-room]").forEach((btn) => {
            btn.onclick = async () => {
              const rid = btn.dataset.joinRoom;
              const feat = btn.dataset.joinFeat;
              if (feat === "drop") {
                if (hub.currentRoom?.id === rid) {
                  UI.openTool("lanDrop", { dropMode: "hub" });
                  return;
                }
                const roomObj = hub.rooms.find((x) => x.id === rid);
                let pin = "";
                if (roomObj?.locked) {
                  const ans = await UI.showPrompt(
                    "PIN 입력",
                    "이 방의 PIN을 입력하세요.",
                    "",
                    { pin: true, placeholder: "방 PIN 코드" },
                  );
                  if (ans === null) return;
                  pin = ans.trim();
                }
                hub.lastJoinedDropPin = pin;
                hubSend({ type: "join_room", roomId: rid, pin });
                UI.openTool("lanDrop", { dropMode: "hub" });
              } else {
                const base = App.gameBaseDirHref();
                const ep =
                  hub.endpoint ||
                  App.parseNetworkEndpoint(hostEl.value, portEl.value);
                const advHost = getDisplayHubHost(ep);
                const qp = new URLSearchParams();
                if (feat && feat !== "arena") qp.set("game", feat);
                qp.set("mode", "multi");
                if (feat === "fortress") qp.set("role", "client");
                qp.set("room", rid);
                if (advHost) qp.set("host", advHost);
                if (ep.port) qp.set("port", ep.port);
                const proto = ep.isSecure ? "wss" : "ws";
                const omitPort =
                  (ep.isSecure && ep.port === "443") ||
                  (!ep.isSecure && ep.port === "80");
                qp.set(
                  "server",
                  `${proto}://${advHost}${omitPort ? "" : `:${ep.port}`}`,
                );
                qp.set("auto", "1");
                const url = `${base}index.html?${qp.toString()}`;
                window.open(url, "_blank", "noopener,noreferrer");
              }
            };
          });
        }

        if (nameEl && document.activeElement !== nameEl) {
          nameEl.value = getCurrentNickname();
        }
        if (!hub.participants.length) {
          peerListEl.innerHTML = `<div class="todo-empty">현재 입장한 방이 없거나 다른 참여자가 없습니다.</div>`;
        } else {
          peerListEl.innerHTML = hub.participants
            .map((p) => {
              const isMe = p.id === hub.clientId;
              return `
            <div class="lan-peer-card u-card-glow">
              <strong>${App.escapeHtml(p.name || p.id)}${isMe ? " (나)" : ""}</strong>
              ${p.isHost ? '<span class="badge badge-info">방장</span>' : ""}
            </div>
          `;
            })
            .join("");
        }
      };

      if (nameEl) {
        nameEl.addEventListener("change", () => {
          const val = nameEl.value.trim();
          if (val && val !== getCurrentNickname()) {
            updateHubNickname(val);
          }
        });
      }

      if (autoChk) {
        autoChk.onchange = () => {
          mesh.autoConnect = App.setLanAutoConnect(autoChk.checked);
          UI.showToast(
            mesh.autoConnect
              ? "이더넷·클라우드 자동 연결을 켰습니다."
              : "자동 연결을 껐습니다 (수동 선택 모드).",
            "info",
          );
          if (mesh.autoConnect) ensureAutoConnect({ force: false });
        };
      }

      root
        .querySelector("#btn-lan-probe")
        ?.addEventListener("click", async () => {
          const snap = await refreshLanPeers(true);
          if (snap) {
            startMeshPolling();
            const count = (snap.peers || []).length;
            UI.showToast(
              count
                ? `같은 이더넷에서 다른 PC ${count}대를 찾았습니다!`
                : "주변 탐색 완료 — 같은 망의 다른 PC가 아직 감지되지 않았습니다.",
              count ? "success" : "info",
            );
            evaluateAutoMeshSwitch(snap);
          } else {
            await scanEthernetSubnet(
              subnetInput?.value || defaultSubnetPrefix,
              "7000",
            );
          }
        });

      root.querySelector("#btn-lan-cloud-quick").onclick = () => {
        const cloudHost = App.getCloudHubHost();
        hostEl.value = cloudHost;
        portEl.value = "443";
        connectHub(cloudHost, "443", nameEl.value, {
          hostName: cloudHost,
          source: "cloud-auto",
        });
      };

      root.querySelector("#btn-lan-self-hub")?.addEventListener("click", () => {
        if (mesh.selfNode) {
          connectToNode(mesh.selfNode, { source: "local-self" });
        } else {
          connectHub("127.0.0.1", env.defaultPort || "7000", nameEl.value, {
            hostName: "내 PC",
            source: "local-self",
          });
        }
      });

      root.querySelector("#btn-lan-fw-dl")?.addEventListener("click", () => {
        const script = App.buildFirewallBatScript(
          portEl.value || "7000",
          `GoodETC_LAN_${portEl.value || "7000"}`,
          "",
          String(mesh.udpPort || 47000),
        );
        App.downloadFile("GoodETC_이더넷_방화벽허용.bat", script, "text/plain");
        UI.showToast(
          "방화벽 허용 .bat 파일을 저장했습니다. 우클릭 → '관리자 권한으로 실행'하세요.",
          "success",
          4200,
        );
      });

      nicSelect?.addEventListener("change", async () => {
        await selectLocalLanInterface(nicSelect.value);
        UI.showToast("이더넷 대표 어댑터를 변경했습니다.", "success");
      });

      root
        .querySelector("#btn-lan-subnet-scan")
        ?.addEventListener("click", () => {
          scanEthernetSubnet(
            subnetInput?.value || defaultSubnetPrefix,
            portEl.value || "7000",
          );
        });

      root.querySelector("#btn-lan-connect").onclick = () =>
        connectHub(hostEl.value, portEl.value, nameEl.value, {
          source: "manual",
        });

      root.querySelector("#btn-lan-wake").onclick = async () => {
        const raw = hostEl.value.trim();
        if (!raw) {
          UI.showToast("확인할 서버 주소를 먼저 입력하세요.", "warn");
          return;
        }
        const ep = App.parseNetworkEndpoint(raw, portEl.value, {
          path: "/hub",
        });
        hub.connecting = true;
        hub.statusText = `서버 상태 확인 중... (${ep.display})`;
        render();
        const res = await App.wakeCloudServer(ep);
        hub.connecting = false;
        if (res.ok) {
          hub.statusText = `서버 온라인 (${res.elapsedMs}ms · 방 ${res.rooms}개)`;
          UI.showToast(
            `서버 응답 정상 (${res.elapsedMs}ms)! 이제 '지정 주소로 연결'을 누르세요.`,
            "success",
          );
        } else {
          hub.statusText = `서버 미응답 (${res.error})`;
          UI.showToast(`서버 확인 실패: ${res.error}`, "warn");
        }
        render();
      };

      root.querySelector("#btn-lan-save-cloud").onclick = () => {
        const saved = App.setCloudHubHost(hostEl.value);
        if (saved) {
          UI.showToast(
            `클라우드 기본 주소를 저장했습니다: ${saved} (게임 아케이드에도 자동 적용)`,
            "success",
            3600,
          );
        } else {
          UI.showToast("저장된 클라우드 기본 주소를 비웠습니다.", "info");
        }
      };

      root.querySelector("#btn-lan-disconnect").onclick = () =>
        disconnectHub(false);
      root.querySelector("#btn-lan-refresh").onclick = () => {
        if (!hub.connected) {
          ensureAutoConnect({ force: true });
          return;
        }
        hubSend({ type: "room_list" });
      };
      root.querySelector("#btn-lan-copy-share").onclick = async () => {
        updateShare();
        await App.copyText(shareEl.value);
        UI.showToast("통합 입장 초대 링크를 복사했습니다.", "success");
      };
      root.querySelector("#btn-lan-goto-drop").onclick = () =>
        UI.openTool("lanDrop", { dropMode: "hub" });
      root.querySelector("#btn-lan-goto-p2p").onclick = () =>
        UI.openTool("lanDrop", { dropMode: "p2p" });
      hostEl.addEventListener("input", updateShare);
      portEl.addEventListener("input", updateShare);

      root._lanSetHost = (ip) => {
        hostEl.value = String(ip || "").trim();
        updateShare();
        UI.flashElement(hostEl);
      };

      hub.listeners.add(render);
      updateShare();
      render();
      // Seamless zero-config auto-connect on mount
      ensureAutoConnect({ force: false });

      if (window.GoodEtcContextMenu && !root._lanCtxWired) {
        root._lanCtxWired = true;
        window.GoodEtcContextMenu.register({
          id: "lan-room-card-menu",
          priority: 75,
          selector: ".lan-room-card",
          build({ matchedEl }) {
            const joinBtn = matchedEl.querySelector("[data-join-room]");
            if (!joinBtn) return null;
            return {
              anchor: matchedEl,
              items: [
                {
                  icon: "play",
                  label: "이 방으로 바로 입장",
                  magic: true,
                  run: () => joinBtn.click(),
                },
                {
                  icon: "copy",
                  label: "초대 링크 복사",
                  run: async () => {
                    const url = buildInviteUrl(
                      joinBtn.dataset.joinFeat === "drop"
                        ? "lanDrop"
                        : "lanCenter",
                      joinBtn.dataset.joinRoom,
                    );
                    await App.copyText(url);
                    UI.showToast("방 초대 링크를 복사했습니다.", "success");
                  },
                },
              ],
            };
          },
        });

        window.GoodEtcContextMenu.register({
          id: "lan-transfer-row-menu",
          priority: 75,
          selector: ".transfer-row",
          build({ matchedEl }) {
            const dlLink = matchedEl.querySelector("a[download]");
            const rmBtn = matchedEl.querySelector(
              "[data-recv-del], [data-p2p-recv-del]",
            );
            const nameText =
              matchedEl.querySelector("strong")?.textContent?.trim() || "";
            if (!dlLink && !rmBtn && !nameText) return null;
            return {
              anchor: matchedEl,
              items: [
                ...(dlLink
                  ? [
                      {
                        icon: "download",
                        label: "파일 다운로드",
                        magic: true,
                        run: () => dlLink.click(),
                      },
                    ]
                  : []),
                ...(nameText
                  ? [
                      {
                        icon: "copy",
                        label: "파일명 복사",
                        run: async () => {
                          await App.copyText(nameText);
                          UI.showToast("파일명을 복사했습니다.", "success");
                        },
                      },
                    ]
                  : []),
                ...(rmBtn
                  ? [
                      { type: "separator" },
                      {
                        icon: "trash",
                        label: "임시 메모리에서 제거",
                        danger: true,
                        run: () => rmBtn.click(),
                      },
                    ]
                  : []),
              ],
            };
          },
        });
      }
    },
    onActivate(section, opts) {
      if (opts && typeof opts.host === "string" && section._lanSetHost) {
        section._lanSetHost(opts.host);
      }
      ensureAutoConnect({ force: false });
    },
  });

  /* ---- Tool 2: Share&Drop (Hub Mode + Serverless WebRTC P2P Mode) ---- */
  let switchDropModeFn = null;

  UI.registerTool({
    id: "lanDrop",
    title: "Share&Drop",
    shortTitle: "Share&Drop",
    subtitle: "같은 방 참여자와 실시간 파일 전송 · 채팅",
    group: "network",
    icon: "share2",
    keywords: [
      "drop",
      "share",
      "file",
      "p2p",
      "webrtc",
      "파일",
      "공유",
      "전송",
    ],
    onActivate(_section, opts) {
      if (opts && opts.dropMode && typeof switchDropModeFn === "function") {
        switchDropModeFn(opts.dropMode);
      }
      if (!opts || opts.dropMode !== "p2p") {
        ensureAutoConnect({ force: false });
      }
    },
    mount(root, { buildToolHeader, wireToolHeader }) {
      const env = App.detectAppEnvironment();
      const lastRoom = App.storage.get(App.STORAGE_KEYS.lanLastRoom, "");
      const defaultMode = "hub";

      root.innerHTML = `
        ${buildToolHeader(this, {
          extraActionsHtml: `<button type="button" class="btn btn-sm" id="btn-drop-goto-center">${Icons.svg("wifi", "svg-ic-sm")} 입장 센터</button>`,
          helpHtml:
            "<div><strong>공유방</strong>: 같은 방에 입장한 참여자에게 파일을 실시간 전달합니다. 닉네임 칩을 눌러 표시 이름을 바로 바꿀 수 있고, <strong>Ctrl+V</strong>로 스크린샷도 즉시 보낼 수 있습니다. 서버를 거치지 않으려면 <strong>P2P 직통</strong>을 사용하세요.</div>",
        })}

        <div class="drop-topbar-row">
          <div class="pill-tabs" id="drop-mode-tabs">
            <button type="button" class="pill-tab ${defaultMode === "hub" ? "is-active" : ""}" data-drop-mode="hub">${Icons.svg("wifi", "svg-ic-sm")} 공유방</button>
            <button type="button" class="pill-tab ${defaultMode === "p2p" ? "is-active" : ""}" data-drop-mode="p2p">${Icons.svg("bolt", "svg-ic-sm")} P2P 직통</button>
          </div>
          <div class="drop-topbar-right">
            <span class="badge" id="drop-hub-badge">연결 중...</span>
            <button type="button" class="drop-nick-chip" id="btn-drop-nick" data-tip="클릭하여 닉네임 변경" data-tip-pos="bottom" data-tip-align="right">
              ${Icons.svg("users", "svg-ic-sm")}
              <span id="drop-nick-label">${App.escapeHtml(getCurrentNickname())}</span>
              <span class="drop-nick-edit">✎</span>
            </button>
          </div>
        </div>

        <!-- Mode A: Hub Room Share&Drop -->
        <div id="drop-pane-hub" class="${defaultMode === "hub" ? "" : "hidden"}" style="display:flex;flex-direction:column;gap:12px;flex:1;">
          <!-- Active Room Card (Visible ONLY while inside a room) -->
          <div id="drop-active-room" class="drop-active-room hidden">
            <div class="drop-active-room-head">
              <div class="drop-active-room-title">
                <span class="lan-pulse-dot is-ok"></span>
                <strong id="drop-active-room-name">공유방</strong>
                <button type="button" class="drop-room-code-btn" id="btn-drop-copy-code" data-tip="방 코드 복사" data-tip-pos="bottom">
                  <span id="drop-active-room-code">#-----</span>
                </button>
                <span class="badge badge-warn hidden" id="drop-active-room-lock">🔒 PIN</span>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm" id="btn-drop-copy-link">${Icons.svg("copy", "svg-ic-sm")} 초대 링크</button>
                <button type="button" class="btn btn-sm btn-danger" id="btn-drop-leave">방 나가기</button>
              </div>
            </div>
            <div class="drop-participants-row" id="drop-participants-row"></div>
          </div>

          <!-- Lobby Panel (Automatically hidden once inside a room) -->
          <div id="drop-lobby-panel" class="drop-lobby-panel">
            <div class="drop-lobby-quick">
              <button type="button" class="btn btn-sm btn-primary" id="btn-drop-quick-start">${Icons.svg("bolt", "svg-ic-sm")} 빠른 공유방 열기</button>
              <div id="drop-quick-rooms" class="drop-quick-rooms hidden" style="flex:1;padding:6px 10px;"></div>
            </div>
            <div class="pane-box" style="padding:12px;">
              <div class="form-grid-2">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <input id="drop-room-name" class="field" style="flex:1;min-width:110px;" placeholder="새 방 이름" value="공유방" />
                  <input id="drop-room-pin" class="field u-pin-field" style="width:106px;" maxlength="8" placeholder="PIN (선택)" />
                  <button type="button" class="btn btn-primary" id="btn-drop-create">방 만들기</button>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <input id="drop-join-id" class="field is-mono" style="flex:1;min-width:110px;" placeholder="방 코드 입력" value="${App.escapeHtml(lastRoom)}" />
                  <button type="button" class="btn" id="btn-drop-join">입장</button>
                </div>
              </div>
            </div>
          </div>

          <div class="split-pane">
            <div class="pane-box">
              <div class="pane-head">
                <strong>파일 전송</strong>
                <span class="badge" id="drop-zone-limit-label">최대 1GB</span>
              </div>
              <div id="drop-zone" class="drop-zone-box u-dropzone is-disabled">
                <div style="margin-bottom:6px;">${Icons.svg("upload", "svg-ic-lg")}</div>
                <strong id="drop-zone-title">공유방에 입장하면 파일을 보낼 수 있습니다</strong>
                <div id="drop-zone-sub" style="font-size:0.76rem;color:var(--text-3);margin-top:4px;">드래그 · 클릭 · Ctrl+V 스크린샷 붙여넣기</div>
              </div>
              <input type="file" id="drop-file-input" multiple class="hidden" />
              <div id="drop-send-section" class="hidden" style="display:flex;flex-direction:column;gap:6px;">
                <div class="pane-head"><strong>보낸 파일</strong></div>
                <div id="drop-send-list" style="display:flex;flex-direction:column;gap:6px;"></div>
              </div>
              <div class="pane-head">
                <strong>받은 파일</strong>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="badge hidden" id="drop-recv-ram"></span>
                  <button type="button" class="btn btn-sm btn-primary hidden" id="btn-drop-download-all">${Icons.svg("download", "svg-ic-sm")} 모두 저장</button>
                  <button type="button" class="btn btn-sm btn-ghost hidden" id="btn-drop-clear-recv">비우기</button>
                </div>
              </div>
              <div id="drop-recv-list" style="display:flex;flex-direction:column;gap:6px;"></div>
            </div>

            <div class="pane-box">
              <div class="pane-head"><strong>채팅</strong></div>
              <div id="drop-chat-feed" class="chat-feed"></div>
              <div style="display:flex;gap:6px;">
                <input id="drop-chat-input" class="field" placeholder="메시지 입력 (Enter)" />
                <button type="button" class="btn btn-primary" id="btn-drop-chat-send">전송</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Mode B: Serverless WebRTC P2P Direct Mode (Guided Role Wizard) -->
        <div id="drop-pane-p2p" class="${defaultMode === "p2p" ? "" : "hidden"}" style="display:flex;flex-direction:column;gap:14px;flex:1;">
          <div class="stat-strip">
            <span class="badge badge-info">서버 · 파이썬 · EXE 불필요</span>
            <span class="badge" id="p2p-status-badge">대기 중</span>
          </div>

          <!-- Connected Compact Banner (auto-replaces wizard when connected) -->
          <div id="p2p-connected-bar" class="p2p-connected-bar hidden">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="badge badge-ok">연결 완료</span>
              <strong>상대방과 P2P 직통 연결되었습니다! 아래에서 바로 파일 전송과 채팅을 시작하세요.</strong>
            </div>
            <button type="button" class="btn btn-sm btn-danger" id="btn-p2p-close-bar">연결 끊기</button>
          </div>

          <!-- Role-Split Guided Connection Wizard -->
          <div id="p2p-wizard" class="pane-box">
            <div class="pane-head">
              <strong>1단계: 먼저 내 역할을 선택하세요</strong>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-p2p-reset">처음부터 다시</button>
            </div>
            <div class="p2p-role-grid">
              <button type="button" class="p2p-role-card is-active" data-p2p-role="host">
                <strong>${Icons.svg("rocket", "svg-ic-sm")} 방장 (초대 만들기)</strong>
                <small>내가 먼저 초대 코드를 만들고, 상대방이 보내준 응답 코드를 입력해 연결합니다.</small>
              </button>
              <button type="button" class="p2p-role-card" data-p2p-role="guest">
                <strong>${Icons.svg("users", "svg-ic-sm")} 참여자 (초대 코드 받음)</strong>
                <small>방장에게 받은 초대 코드를 붙여넣고, 생성된 응답 코드를 방장에게 보내 연결합니다.</small>
              </button>
            </div>

            <!-- Host Flow (Only visible when Host is selected) -->
            <div id="p2p-flow-host" class="p2p-steps">
              <div class="p2p-step-card is-current" id="p2p-host-step1">
                <div class="p2p-step-head">
                  <span class="p2p-step-num">1</span>
                  <strong>초대 코드 만들어 상대방에게 보내기</strong>
                </div>
                <p class="p2p-step-desc">아래 버튼을 눌러 초대 코드를 생성한 뒤, 복사해서 카톡·메신저로 참여자에게 보내주세요.</p>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary" id="btn-p2p-offer">초대 코드 만들기</button>
                  <button type="button" class="btn" id="btn-p2p-copy-offer" disabled>${Icons.svg("copy", "svg-ic-sm")} 초대 코드 복사</button>
                </div>
                <textarea id="p2p-host-offer-code" class="field is-mono" style="min-height:66px;font-size:0.74rem;" readonly placeholder="'초대 코드 만들기'를 누르면 여기에 코드가 생성됩니다."></textarea>
              </div>

              <div class="p2p-step-card is-muted" id="p2p-host-step2">
                <div class="p2p-step-head">
                  <span class="p2p-step-num">2</span>
                  <strong>참여자의 '응답 코드' 붙여넣고 연결 완료</strong>
                </div>
                <p class="p2p-step-desc">참여자가 보내준 응답 코드를 아래 칸에 붙여넣고 버튼을 누르면 즉시 연결됩니다.</p>
                <textarea id="p2p-host-answer-in" class="field is-mono" style="min-height:66px;font-size:0.74rem;" placeholder="참여자에게 받은 응답 코드를 여기에 붙여넣으세요."></textarea>
                <div>
                  <button type="button" class="btn btn-primary" id="btn-p2p-complete">연결 완료하기</button>
                </div>
              </div>
            </div>

            <!-- Guest Flow (Only visible when Guest is selected) -->
            <div id="p2p-flow-guest" class="p2p-steps hidden">
              <div class="p2p-step-card is-current" id="p2p-guest-step1">
                <div class="p2p-step-head">
                  <span class="p2p-step-num">1</span>
                  <strong>방장의 '초대 코드' 붙여넣기</strong>
                </div>
                <p class="p2p-step-desc">방장이 보내준 초대 코드를 아래 칸에 붙여넣고 '응답 코드 만들기'를 누르세요.</p>
                <textarea id="p2p-guest-offer-in" class="field is-mono" style="min-height:66px;font-size:0.74rem;" placeholder="방장에게 받은 초대 코드를 여기에 붙여넣으세요."></textarea>
                <div>
                  <button type="button" class="btn btn-primary" id="btn-p2p-answer">응답 코드 만들기</button>
                </div>
              </div>

              <div class="p2p-step-card is-muted" id="p2p-guest-step2">
                <div class="p2p-step-head">
                  <span class="p2p-step-num">2</span>
                  <strong>생성된 '응답 코드'를 방장에게 보내기</strong>
                </div>
                <p class="p2p-step-desc">아래 응답 코드를 복사해 방장에게 보내세요. 방장이 적용하면 자동으로 연결됩니다!</p>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary" id="btn-p2p-copy-answer" disabled>${Icons.svg("copy", "svg-ic-sm")} 응답 코드 복사</button>
                </div>
                <textarea id="p2p-guest-answer-code" class="field is-mono" style="min-height:66px;font-size:0.74rem;" readonly placeholder="1단계 완료 후 여기에 응답 코드가 생성됩니다."></textarea>
              </div>
            </div>
          </div>

          <div class="split-pane">
            <div class="pane-box">
              <div class="pane-head"><strong>P2P 직통 파일 드롭존 (최대 1GB · 서버 트래픽 0MB)</strong></div>
              <div id="p2p-drop-zone" class="drop-zone-box is-disabled">
                <div style="margin-bottom:6px;">${Icons.svg("upload", "svg-ic-lg")}</div>
                <strong>P2P 연결 완료 후 파일을 끌어다 놓거나 클릭하세요</strong>
                <div style="font-size:0.78rem;color:var(--text-3);margin-top:4px;">중계 서버를 거치지 않고 브라우저끼리 암호화 직접 전송</div>
              </div>
              <input type="file" id="p2p-file-input" multiple class="hidden" />
              <div class="pane-head"><strong>보낸 파일</strong></div>
              <div id="p2p-send-list" style="display:flex;flex-direction:column;gap:6px;"></div>
              <div class="pane-head">
                <strong>받은 파일</strong>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="badge" id="p2p-recv-ram">임시 메모리 0 B</span>
                  <button type="button" class="btn btn-sm btn-ghost" id="btn-p2p-clear-recv">목록 비우기</button>
                </div>
              </div>
              <div id="p2p-recv-list" style="display:flex;flex-direction:column;gap:6px;"></div>
            </div>

            <div class="pane-box">
              <div class="pane-head"><strong>P2P 직통 채팅</strong></div>
              <div id="p2p-chat-feed" class="chat-feed"></div>
              <div style="display:flex;gap:6px;">
                <input id="p2p-chat-input" class="field" placeholder="메시지 입력 후 Enter" />
                <button type="button" class="btn btn-primary" id="btn-p2p-chat-send">전송</button>
              </div>
            </div>
          </div>
        </div>
      `;
      wireToolHeader(root);

      const paneHub = root.querySelector("#drop-pane-hub");
      const paneP2p = root.querySelector("#drop-pane-p2p");
      switchDropModeFn = (mode) => {
        const isP2p = mode === "p2p";
        paneHub.classList.toggle("hidden", isP2p);
        paneP2p.classList.toggle("hidden", !isP2p);
        root.querySelectorAll("[data-drop-mode]").forEach((b) => {
          b.classList.toggle(
            "is-active",
            b.dataset.dropMode === (isP2p ? "p2p" : "hub"),
          );
        });
      };
      root.querySelectorAll("[data-drop-mode]").forEach((btn) => {
        btn.onclick = () => switchDropModeFn(btn.dataset.dropMode);
      });

      /* ---- Wire Hub Share&Drop ---- */
      const hubBadge = root.querySelector("#drop-hub-badge");
      const nickLabelEl = root.querySelector("#drop-nick-label");
      const activeRoomCard = root.querySelector("#drop-active-room");
      const activeRoomNameEl = root.querySelector("#drop-active-room-name");
      const activeRoomCodeEl = root.querySelector("#drop-active-room-code");
      const activeRoomLockEl = root.querySelector("#drop-active-room-lock");
      const participantsRow = root.querySelector("#drop-participants-row");
      const lobbyPanel = root.querySelector("#drop-lobby-panel");
      const dropZone = root.querySelector("#drop-zone");
      const dropZoneTitle = root.querySelector("#drop-zone-title");
      const fileInput = root.querySelector("#drop-file-input");
      const sendSection = root.querySelector("#drop-send-section");
      const sendList = root.querySelector("#drop-send-list");
      const recvList = root.querySelector("#drop-recv-list");
      const downloadAllBtn = root.querySelector("#btn-drop-download-all");
      const clearRecvBtn = root.querySelector("#btn-drop-clear-recv");
      const chatFeed = root.querySelector("#drop-chat-feed");
      const chatInput = root.querySelector("#drop-chat-input");

      const renderTransferRows = (
        listEl,
        items,
        isRecv,
        onRemove,
        onCancel,
      ) => {
        listEl.innerHTML = items.length
          ? items
              .map((t) => {
                const count = isRecv ? t.received : t.sent;
                const pct = t.done
                  ? 100
                  : Math.min(
                      99,
                      Math.round((count / Math.max(1, t.totalChunks)) * 100),
                    );
                const curBytes = isRecv
                  ? Number(t.receivedBytes || 0)
                  : Number(t.sentBytes || 0);
                const sizeText =
                  !t.done && !t.failed && !t.cancelled && t.size > 0
                    ? `${App.formatBytes(curBytes)} / ${App.formatBytes(t.size)}`
                    : App.formatBytes(t.size);
                const isImageThumb =
                  isRecv &&
                  t.done &&
                  t.blobUrl &&
                  /^image\//i.test(String(t.mime || ""));
                let statusAction = "";
                if (t.failed) {
                  statusAction = `<span class="badge badge-danger" title="${App.escapeHtml(t.error || "전송 실패")}">${App.escapeHtml(t.error || "전송 실패")}</span>`;
                } else if (t.cancelled) {
                  statusAction = `<span class="badge badge-warn">취소됨</span>`;
                } else if (isRecv && t.done && t.blobUrl) {
                  statusAction = `<a class="btn btn-sm btn-primary" href="${t.blobUrl}" download="${App.escapeHtml(t.name)}">다운로드</a>`;
                } else if (
                  !isRecv &&
                  !t.done &&
                  typeof onCancel === "function"
                ) {
                  statusAction = `<span class="badge badge-info">${pct}%</span><button type="button" class="btn btn-sm btn-ghost" data-cancel-tr="${App.escapeHtml(t.id)}">취소</button>`;
                } else {
                  statusAction = `<span class="badge ${t.done ? "badge-ok" : "badge-info"}">${t.done ? "완료" : `${pct}%`}</span>`;
                }
                return `
              <div class="transfer-row ${t.failed ? "is-failed" : ""}">
                ${isImageThumb ? `<img src="${t.blobUrl}" alt="" class="transfer-thumb" />` : ""}
                <div style="flex:1;min-width:0;">
                  <strong>${App.escapeHtml(t.name)}</strong> <small>(${sizeText}${isRecv && t.from ? ` · ${App.escapeHtml(t.from)}` : ""})</small>
                  <div class="progress-mini"><span style="width:${pct}%"></span></div>
                </div>
                <div style="display:flex;align-items:center;gap:5px;flex:0 0 auto;">
                  ${statusAction}
                  ${
                    isRecv
                      ? `<button type="button" class="btn btn-sm btn-icon btn-ghost" data-rm-tr="${App.escapeHtml(t.id)}" title="목록에서 제거" aria-label="목록에서 제거">${Icons.svg("x", "svg-ic-sm")}</button>`
                      : ""
                  }
                </div>
              </div>
            `;
              })
              .join("")
          : `<div class="todo-empty" style="padding:12px;">${isRecv ? "받은 파일이 없습니다." : "보낸 파일이 없습니다."}</div>`;

        if (isRecv && typeof onRemove === "function") {
          listEl.querySelectorAll("[data-rm-tr]").forEach((btn) => {
            btn.onclick = () => onRemove(btn.dataset.rmTr);
          });
        }
        if (!isRecv && typeof onCancel === "function") {
          listEl.querySelectorAll("[data-cancel-tr]").forEach((btn) => {
            btn.onclick = () => onCancel(btn.dataset.cancelTr);
          });
        }
      };

      const renderChatFeed = (feedEl, log) => {
        feedEl.innerHTML = log.length
          ? log
              .map((m) =>
                m.system
                  ? `<div class="chat-msg is-system"><div class="chat-bubble">${App.escapeHtml(m.text)}</div></div>`
                  : `<div class="chat-msg ${m.mine ? "is-user" : ""}"><small style="color:var(--text-3);margin:0 4px 2px;">${App.escapeHtml(m.from)}</small><div class="chat-bubble">${App.escapeHtml(m.text)}</div></div>`,
              )
              .join("")
          : `<div class="todo-empty">방에 입장하면 대화를 시작할 수 있습니다.</div>`;
        feedEl.scrollTop = feedEl.scrollHeight;
      };

      const renderHubDrop = () => {
        const limit = getHubFileLimit();
        const limitLabel = root.querySelector("#drop-zone-limit-label");
        if (limitLabel) {
          limitLabel.textContent =
            limit.bytes <= CLOUD_MAX_FILE_BYTES ? "최대 200MB" : "최대 1GB";
        }
        if (nickLabelEl) {
          nickLabelEl.textContent = getCurrentNickname();
        }
        hubBadge.className = `badge ${hub.connected ? "badge-ok" : hub.connecting ? "badge-warn" : ""}`;
        hubBadge.textContent = hub.connected
          ? hub.endpoint?.isSecure
            ? "클라우드 연결"
            : "LAN 연결"
          : hub.connecting
            ? "연결 중..."
            : "미연결";

        const inRoom = Boolean(hub.connected && hub.currentRoom);
        if (activeRoomCard) activeRoomCard.classList.toggle("hidden", !inRoom);
        if (lobbyPanel) lobbyPanel.classList.toggle("hidden", inRoom);

        if (inRoom) {
          if (activeRoomNameEl) {
            activeRoomNameEl.textContent =
              hub.currentRoom.name || hub.currentRoom.id;
          }
          if (activeRoomCodeEl) {
            activeRoomCodeEl.textContent = `#${hub.currentRoom.id}`;
          }
          if (activeRoomLockEl) {
            activeRoomLockEl.classList.toggle(
              "hidden",
              !hub.currentRoom.locked,
            );
          }
          if (participantsRow) {
            const list = hub.participants.length
              ? hub.participants
              : [
                  {
                    id: hub.clientId || "me",
                    name: getCurrentNickname(),
                    isHost: true,
                  },
                ];
            const chipsHtml = list
              .map((p) => {
                const isMe = p.id === hub.clientId;
                const displayName = p.name || "참여자";
                const initial = Array.from(displayName)[0] || "?";
                if (isMe) {
                  return `<button type="button" class="drop-peer-chip is-me" data-rename-me data-tip="클릭하여 내 닉네임 변경"><span class="drop-peer-avatar">${App.escapeHtml(initial)}</span><span>나 · ${App.escapeHtml(displayName)}</span>${p.isHost ? '<span class="drop-peer-role">방장</span>' : ""}<span class="drop-nick-edit">✎</span></button>`;
                }
                return `<span class="drop-peer-chip"><span class="drop-peer-avatar">${App.escapeHtml(initial)}</span><span>${App.escapeHtml(displayName)}</span>${p.isHost ? '<span class="drop-peer-role">방장</span>' : ""}</span>`;
              })
              .join("");
            const aloneHint =
              list.length <= 1
                ? `<span class="drop-alone-hint">· 상대방 대기 중 (초대 링크를 공유하세요)</span>`
                : "";
            participantsRow.innerHTML = `<span class="drop-participants-label">참여자 ${list.length}명</span>${chipsHtml}${aloneHint}`;
            participantsRow
              .querySelector("[data-rename-me]")
              ?.addEventListener("click", promptNicknameChange);
          }
        } else {
          const quickRoomsEl = root.querySelector("#drop-quick-rooms");
          if (quickRoomsEl) {
            const dropRooms = hub.rooms.filter((r) => r.feature === "drop");
            if (hub.connected && dropRooms.length) {
              quickRoomsEl.classList.remove("hidden");
              quickRoomsEl.innerHTML =
                '<span class="drop-quick-rooms-label">열린 방:</span>' +
                dropRooms
                  .map((r) => {
                    const cnt = r.participants?.length ?? r.count ?? 0;
                    return `<button type="button" class="btn btn-sm" data-quick-drop-join="${App.escapeHtml(r.id)}" data-quick-drop-locked="${r.locked ? "1" : "0"}">${App.escapeHtml(r.name || r.id)} (${cnt}명)${r.locked ? " 🔒" : ""}</button>`;
                  })
                  .join("");
              quickRoomsEl
                .querySelectorAll("[data-quick-drop-join]")
                .forEach((btn) => {
                  btn.onclick = async () => {
                    const rid = btn.dataset.quickDropJoin;
                    let pin = "";
                    if (btn.dataset.quickDropLocked === "1") {
                      const ans = await UI.showPrompt(
                        "PIN 입력",
                        "이 공유방의 PIN을 입력하세요.",
                        "",
                        { pin: true, placeholder: "공유방 PIN 코드" },
                      );
                      if (ans === null) return;
                      pin = ans.trim();
                    }
                    hub.lastJoinedDropPin = pin;
                    hubSend({ type: "join_room", roomId: rid, pin });
                  };
                });
            } else {
              quickRoomsEl.classList.add("hidden");
              quickRoomsEl.innerHTML = "";
            }
          }
        }

        dropZone.classList.toggle("is-disabled", !inRoom);
        if (dropZoneTitle) {
          dropZoneTitle.textContent = inRoom
            ? "여기에 파일을 놓거나 클릭해 전송"
            : "공유방에 입장하면 파일을 보낼 수 있습니다";
        }
        if (chatInput) {
          chatInput.disabled = !inRoom;
          chatInput.placeholder = inRoom
            ? "메시지 입력 (Enter)"
            : "방에 입장하면 채팅할 수 있습니다";
        }

        const sendItems = Array.from(hub.sendTransfers.values()).reverse();
        if (sendSection) {
          sendSection.classList.toggle("hidden", sendItems.length === 0);
        }
        renderTransferRows(
          sendList,
          sendItems,
          false,
          null,
          cancelSendTransfer,
        );

        const recvItems = Array.from(hub.recvTransfers.values()).reverse();
        const readyRecv = recvItems.filter((t) => t.done && t.blobUrl);
        const hubRecvRam = root.querySelector("#drop-recv-ram");
        if (hubRecvRam) {
          const st = getRecvCacheStats(hub.recvTransfers);
          hubRecvRam.classList.toggle("hidden", st.count === 0);
          if (st.count > 0) {
            hubRecvRam.textContent = `${st.count}건 · ${App.formatBytes(st.bytes)}`;
          }
        }
        if (downloadAllBtn) {
          downloadAllBtn.classList.toggle("hidden", readyRecv.length < 2);
        }
        if (clearRecvBtn) {
          clearRecvBtn.classList.toggle("hidden", recvItems.length === 0);
        }

        renderTransferRows(recvList, recvItems, true, (id) => {
          const tr = hub.recvTransfers.get(id);
          if (!tr) return;
          revokeTransferBlob(tr);
          hub.recvTransfers.delete(id);
          emitHub();
          UI.showToast(`'${tr.name}'을(를) 목록에서 제거했습니다.`, "info");
        });
        renderChatFeed(chatFeed, hub.chatLog);
      };

      root
        .querySelector("#btn-drop-nick")
        ?.addEventListener("click", promptNicknameChange);
      root
        .querySelector("#btn-drop-leave")
        ?.addEventListener("click", () => leaveHubRoom());
      root
        .querySelector("#btn-drop-copy-code")
        ?.addEventListener("click", async () => {
          if (!hub.currentRoom?.id) return;
          await App.copyText(hub.currentRoom.id);
          UI.showToast(`방 코드 #${hub.currentRoom.id} 복사 완료`, "success");
        });
      downloadAllBtn?.addEventListener("click", () => {
        const ready = Array.from(hub.recvTransfers.values()).filter(
          (t) => t.done && t.blobUrl,
        );
        ready.forEach((t, idx) => {
          setTimeout(() => {
            const a = document.createElement("a");
            a.href = t.blobUrl;
            a.download = t.name;
            document.body.appendChild(a);
            a.click();
            a.remove();
          }, idx * 140);
        });
        if (ready.length) {
          UI.showToast(`파일 ${ready.length}건 저장을 시작합니다.`, "success");
        }
      });

      root.addEventListener("paste", (e) => {
        if (!hub.connected || !hub.currentRoom) return;
        const paneHub = root.querySelector("#drop-pane-hub");
        if (paneHub?.classList.contains("hidden")) return;
        const files = [];
        if (e.clipboardData?.files?.length) {
          files.push(...Array.from(e.clipboardData.files));
        } else if (e.clipboardData?.items?.length) {
          for (const it of Array.from(e.clipboardData.items)) {
            if (it.kind === "file") {
              const f = it.getAsFile();
              if (f) files.push(f);
            }
          }
        }
        if (files.length) {
          e.preventDefault();
          sendDropFiles(files);
        }
      });

      clearRecvBtn.onclick = () => {
        const n = clearRecvMap(hub.recvTransfers);
        emitHub();
        if (n) UI.showToast(`받은 파일 ${n}건을 비웠습니다.`, "info");
      };

      root.querySelector("#btn-drop-goto-center").onclick = () =>
        UI.openTool("lanCenter");

      const waitForHubReady = async () => {
        if (hub.connected) return true;
        await ensureAutoConnect({ force: true });
        for (let i = 0; i < 30; i += 1) {
          if (hub.connected) return true;
          if (!hub.connecting) break;
          await new Promise((r) => setTimeout(r, 150));
        }
        return hub.connected;
      };

      root
        .querySelector("#btn-drop-quick-start")
        ?.addEventListener("click", async () => {
          const ok = await waitForHubReady();
          if (!ok) {
            UI.showToast(
              "허브에 자동 연결하지 못했습니다. 통합 입장 센터에서 서버를 확인해 주세요.",
              "warn",
            );
            UI.openTool("lanCenter");
            return;
          }
          const openDrop = hub.rooms.find(
            (r) => r.feature === "drop" && !r.locked,
          );
          if (openDrop && hub.currentRoom?.id !== openDrop.id) {
            hubSend({ type: "join_room", roomId: openDrop.id, pin: "" });
            UI.showToast(
              `열려 있는 '${openDrop.name}' 방에 바로 입장했습니다!`,
              "success",
            );
            return;
          }
          const roomName =
            root.querySelector("#drop-room-name").value.trim() || "빠른 공유방";
          hubSend({
            type: "create_room",
            name: roomName,
            pin: "",
            feature: "drop",
          });
        });

      root.querySelector("#btn-drop-create").onclick = async () => {
        const ok = await waitForHubReady();
        if (!ok) {
          UI.showToast(
            "허브에 연결되지 않았습니다. 통합 입장 센터에서 연결을 확인하세요.",
            "warn",
          );
          UI.openTool("lanCenter");
          return;
        }
        hubSend({
          type: "create_room",
          name: root.querySelector("#drop-room-name").value.trim() || "공유방",
          pin: root.querySelector("#drop-room-pin").value.trim(),
          feature: "drop",
        });
      };
      root.querySelector("#btn-drop-join").onclick = async () => {
        const ok = await waitForHubReady();
        if (!ok) {
          UI.showToast(
            "허브에 연결되지 않았습니다. 통합 입장 센터에서 연결을 확인하세요.",
            "warn",
          );
          UI.openTool("lanCenter");
          return;
        }
        const rid = root.querySelector("#drop-join-id").value.trim();
        if (!rid) {
          UI.showToast("입장할 방 ID를 입력하세요.", "warn");
          return;
        }
        const pin = root.querySelector("#drop-room-pin").value.trim();
        hub.lastJoinedDropPin = pin;
        hubSend({
          type: "join_room",
          roomId: rid,
          pin,
        });
      };
      root.querySelector("#btn-drop-copy-link").onclick = async () => {
        const url = buildInviteUrl(
          "lanDrop",
          hub.currentRoom?.id ||
            root.querySelector("#drop-join-id").value.trim(),
          root.querySelector("#drop-room-pin").value.trim(),
        );
        await App.copyText(url);
        UI.showToast("Share&Drop 초대 링크를 복사했습니다.", "success");
      };

      dropZone.onclick = () => {
        if (hub.connected && hub.currentRoom) fileInput.click();
      };
      fileInput.onchange = (e) => {
        sendDropFiles(e.target.files);
        fileInput.value = "";
      };
      dropZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.classList.add("is-dragging");
      });
      dropZone.addEventListener("dragleave", () =>
        dropZone.classList.remove("is-dragging"),
      );
      dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("is-dragging");
        sendDropFiles(e.dataTransfer?.files);
      });

      const sendChat = () => {
        const text = chatInput.value.trim();
        if (!text) return;
        if (!hub.connected || !hub.currentRoom) {
          UI.showToast("먼저 Share&Drop 방에 입장하세요.", "warn");
          return;
        }
        hubSend({
          type: "chat_message",
          message: text,
          chatId: `chat_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
          sentAt: Date.now(),
        });
        chatInput.value = "";
      };
      root.querySelector("#btn-drop-chat-send").onclick = sendChat;
      chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          sendChat();
        }
      });

      /* ---- Wire Serverless WebRTC P2P (Role-Split Guided Wizard) ---- */
      const p2pBadge = root.querySelector("#p2p-status-badge");
      const p2pWizard = root.querySelector("#p2p-wizard");
      const p2pConnectedBar = root.querySelector("#p2p-connected-bar");
      const flowHost = root.querySelector("#p2p-flow-host");
      const flowGuest = root.querySelector("#p2p-flow-guest");
      const hostStep1 = root.querySelector("#p2p-host-step1");
      const hostStep2 = root.querySelector("#p2p-host-step2");
      const guestStep1 = root.querySelector("#p2p-guest-step1");
      const guestStep2 = root.querySelector("#p2p-guest-step2");
      const hostOfferCode = root.querySelector("#p2p-host-offer-code");
      const hostAnswerIn = root.querySelector("#p2p-host-answer-in");
      const guestOfferIn = root.querySelector("#p2p-guest-offer-in");
      const guestAnswerCode = root.querySelector("#p2p-guest-answer-code");
      const copyOfferBtn = root.querySelector("#btn-p2p-copy-offer");
      const copyAnswerBtn = root.querySelector("#btn-p2p-copy-answer");
      const p2pDropZone = root.querySelector("#p2p-drop-zone");
      const p2pFileInput = root.querySelector("#p2p-file-input");
      const p2pSendList = root.querySelector("#p2p-send-list");
      const p2pRecvList = root.querySelector("#p2p-recv-list");
      const p2pChatFeed = root.querySelector("#p2p-chat-feed");
      const p2pChatInput = root.querySelector("#p2p-chat-input");
      let selectedUiRole = "host";

      const setUiRole = (role) => {
        selectedUiRole = role === "guest" ? "guest" : "host";
        root.querySelectorAll("[data-p2p-role]").forEach((btn) => {
          btn.classList.toggle(
            "is-active",
            btn.dataset.p2pRole === selectedUiRole,
          );
        });
        flowHost.classList.toggle("hidden", selectedUiRole !== "host");
        flowGuest.classList.toggle("hidden", selectedUiRole !== "guest");
      };

      root.querySelectorAll("[data-p2p-role]").forEach((btn) => {
        btn.onclick = () => setUiRole(btn.dataset.p2pRole);
      });

      const renderP2p = () => {
        const isOpen = p2p.state === "open";
        p2pBadge.className = `badge ${isOpen ? "badge-ok" : p2p.state === "idle" ? "" : "badge-warn"}`;
        p2pBadge.textContent = p2p.statusText;
        p2pWizard.classList.toggle("hidden", isOpen);
        p2pConnectedBar.classList.toggle("hidden", !isOpen);

        const hasHostOffer = p2p.role === "host" && Boolean(p2p.localCode);
        hostOfferCode.value = hasHostOffer ? p2p.localCode : "";
        copyOfferBtn.disabled = !hasHostOffer;
        hostStep1.classList.toggle("is-done", hasHostOffer);
        hostStep1.classList.toggle("is-current", !hasHostOffer);
        hostStep2.classList.toggle("is-current", hasHostOffer);
        hostStep2.classList.toggle("is-muted", !hasHostOffer);

        const hasGuestAnswer = p2p.role === "guest" && Boolean(p2p.localCode);
        guestAnswerCode.value = hasGuestAnswer ? p2p.localCode : "";
        copyAnswerBtn.disabled = !hasGuestAnswer;
        guestStep1.classList.toggle("is-done", hasGuestAnswer);
        guestStep1.classList.toggle("is-current", !hasGuestAnswer);
        guestStep2.classList.toggle("is-current", hasGuestAnswer);
        guestStep2.classList.toggle("is-muted", !hasGuestAnswer);

        const p2pRecvRam = root.querySelector("#p2p-recv-ram");
        if (p2pRecvRam) {
          const st = getRecvCacheStats(p2p.recvTransfers);
          p2pRecvRam.textContent = st.count
            ? `임시 보관 ${st.count}건 · ${App.formatBytes(st.bytes)}`
            : "임시 메모리 0 B";
        }
        p2pDropZone.classList.toggle("is-disabled", !isOpen);
        renderTransferRows(
          p2pSendList,
          Array.from(p2p.sendTransfers.values()).reverse(),
          false,
        );
        renderTransferRows(
          p2pRecvList,
          Array.from(p2p.recvTransfers.values()).reverse(),
          true,
          (id) => {
            const tr = p2p.recvTransfers.get(id);
            if (!tr) return;
            revokeTransferBlob(tr);
            p2p.recvTransfers.delete(id);
            emitP2p();
            UI.showToast(`'${tr.name}' 임시 메모리를 해제했습니다.`, "info");
          },
        );
        renderChatFeed(p2pChatFeed, p2p.chatLog);
      };

      root.querySelector("#btn-p2p-clear-recv").onclick = () => {
        const n = clearRecvMap(p2p.recvTransfers);
        emitP2p();
        UI.showToast(
          n
            ? `받은 임시 파일 ${n}건의 메모리를 비웠습니다.`
            : "비울 임시 파일이 없습니다.",
          "info",
        );
      };

      root.querySelector("#btn-p2p-offer").onclick = () => {
        setUiRole("host");
        p2pCreateOffer();
      };
      copyOfferBtn.onclick = async () => {
        if (!hostOfferCode.value) return;
        await App.copyText(hostOfferCode.value);
        UI.showToast(
          "초대 코드를 복사했습니다! 카톡/메신저로 참여자에게 보내세요.",
          "success",
          3200,
        );
        hostAnswerIn.focus();
      };
      root.querySelector("#btn-p2p-complete").onclick = () => {
        if (!hostAnswerIn.value.trim()) {
          UI.showToast(
            "참여자에게 받은 응답 코드를 먼저 붙여넣으세요.",
            "warn",
          );
          hostAnswerIn.focus();
          return;
        }
        p2pCompleteWithAnswer(hostAnswerIn.value);
      };

      root.querySelector("#btn-p2p-answer").onclick = () => {
        setUiRole("guest");
        if (!guestOfferIn.value.trim()) {
          UI.showToast("방장에게 받은 초대 코드를 먼저 붙여넣으세요.", "warn");
          guestOfferIn.focus();
          return;
        }
        p2pAcceptOffer(guestOfferIn.value);
      };
      copyAnswerBtn.onclick = async () => {
        if (!guestAnswerCode.value) return;
        await App.copyText(guestAnswerCode.value);
        UI.showToast(
          "응답 코드를 복사했습니다! 방장에게 보내면 자동으로 연결됩니다.",
          "success",
          3200,
        );
      };

      const resetWizard = () => {
        hostAnswerIn.value = "";
        guestOfferIn.value = "";
        closeP2p(false);
      };
      root.querySelector("#btn-p2p-reset").onclick = resetWizard;
      root.querySelector("#btn-p2p-close-bar").onclick = resetWizard;

      p2pDropZone.onclick = () => {
        if (p2p.state === "open") p2pFileInput.click();
      };
      p2pFileInput.onchange = (e) => {
        p2pSendFiles(e.target.files);
        p2pFileInput.value = "";
      };
      p2pDropZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        p2pDropZone.classList.add("is-dragging");
      });
      p2pDropZone.addEventListener("dragleave", () =>
        p2pDropZone.classList.remove("is-dragging"),
      );
      p2pDropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        p2pDropZone.classList.remove("is-dragging");
        p2pSendFiles(e.dataTransfer?.files);
      });

      const sendP2pMsg = () => {
        const text = p2pChatInput.value.trim();
        if (!text) return;
        if (p2pSendChat(text)) p2pChatInput.value = "";
      };
      root.querySelector("#btn-p2p-chat-send").onclick = sendP2pMsg;
      p2pChatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          sendP2pMsg();
        }
      });

      hub.listeners.add(renderHubDrop);
      p2p.listeners.add(renderP2p);
      renderHubDrop();
      renderP2p();
      ensureAutoConnect({ force: false });
    },
  });

  window.GoodEtcLanHub = {
    hub,
    mesh,
    p2p,
    connectHub,
    connectToNode,
    disconnectHub,
    leaveHubRoom,
    updateHubNickname,
    closeP2p,
    ensureAutoConnect,
    refreshLanPeers,
    scanEthernetSubnet,
  };
})();
