/* =========================================================================
   Good ETC Studio OS — Serverless WebRTC P2P DataChannel & Env Guide Module
   (Zero-Build Module 2/3: 1GB Browser-to-Browser Transfer & Setup Guides)
   ========================================================================= */
(function () {
  "use strict";

  const App = window.GoodEtcApp;
  const Icons = window.GoodEtcIcons;
  const UI = window.GoodEtcUI;
  const {
    HUB_CHUNK_SIZE,
    LOCAL_MAX_FILE_BYTES,
    p2p,
    clearRecvMap,
    getCurrentNickname,
    markInterruptedTransfers,
    finalizeReceivedTransfer,
    emitP2p,
    arrayBufferToBase64,
    base64ToUint8Array,
  } = window.GoodEtcLanCore;

  /* ---- Serverless WebRTC P2P Engine ---- */
  const P2P_ICE_CONFIG = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  };

  function encodeSignalPayload(desc) {
    return App.encodeBase64Text(JSON.stringify({ t: desc.type, s: desc.sdp }));
  }

  function decodeSignalPayload(code) {
    const clean = String(code || "").replace(/\s+/g, "");
    const obj = JSON.parse(App.decodeBase64Text(clean));
    if (!obj || !obj.t || !obj.s) throw new Error("잘못된 연결 코드입니다.");
    return { type: obj.t, sdp: obj.s };
  }

  function waitForIceComplete(pc, timeoutMs = 4500) {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", onChange);
        resolve();
      };
      const onChange = () => {
        if (pc.iceGatheringState === "complete") done();
      };
      const timer = setTimeout(done, timeoutMs);
      pc.addEventListener("icegatheringstatechange", onChange);
    });
  }

  function closeP2p(silent = false) {
    try {
      p2p.dc?.close();
    } catch (_e) {}
    try {
      p2p.pc?.close();
    } catch (_e) {}
    p2p.dc = null;
    p2p.pc = null;
    p2p.role = "";
    p2p.state = "idle";
    p2p.localCode = "";
    p2p.statusText = "대기 중 (서버 없이 브라우저끼리 직접 연결)";
    if (!silent) UI.showToast("P2P 직접 연결을 종료했습니다.", "info");
    emitP2p();
  }

  function bindP2pChannel(dc) {
    p2p.dc = dc;
    dc.onopen = () => {
      p2p.state = "open";
      p2p.statusText = "P2P 직통 연결됨 (서버 없이 암호화 전송)";
      p2p.chatLog.push({
        system: true,
        text: "상대방과 P2P 직접 연결이 성립되었습니다! 이제 채팅과 파일 전송을 바로 할 수 있습니다.",
      });
      UI.showToast("P2P 직통 연결 성공!", "success");
      emitP2p();
    };
    dc.onclose = () => {
      if (p2p.state !== "idle") {
        p2p.state = "closed";
        p2p.statusText = "P2P 연결 종료됨";
        p2p.chatLog.push({
          system: true,
          text: "상대방과의 연결이 종료되었습니다.",
        });
        emitP2p();
      }
    };
    dc.onerror = () => {
      UI.showToast("P2P 채널 전송 오류가 발생했습니다.", "error");
    };
    dc.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (_e) {
        return;
      }
      if (msg.type === "chat") {
        p2p.chatLog.push({
          from: msg.from || "상대방",
          text: msg.text || "",
          mine: false,
        });
      } else if (msg.type === "file_offer") {
        p2p.recvTransfers.set(msg.transferId, {
          id: msg.transferId,
          name: msg.name || "p2p-file",
          size: Number(msg.size) || 0,
          mime: msg.mime || "application/octet-stream",
          totalChunks: Math.max(1, Number(msg.totalChunks) || 1),
          from: msg.from || "상대방",
          chunks: [],
          received: 0,
          receivedBytes: 0,
          done: false,
          failed: false,
          cancelled: false,
          error: "",
          blobUrl: "",
        });
      } else if (msg.type === "file_chunk") {
        const tr = p2p.recvTransfers.get(msg.transferId);
        if (tr && !tr.done && !tr.failed && typeof msg.data === "string") {
          const idx = Number(msg.index ?? tr.received);
          if (Number.isInteger(idx) && idx >= 0 && !tr.chunks[idx]) {
            const bytes = base64ToUint8Array(msg.data);
            tr.chunks[idx] = bytes;
            tr.received += 1;
            tr.receivedBytes = (tr.receivedBytes || 0) + bytes.byteLength;
          }
        }
      } else if (msg.type === "file_done") {
        const tr = p2p.recvTransfers.get(msg.transferId);
        if (tr) {
          finalizeReceivedTransfer(tr, p2p.recvTransfers, true);
        }
      }
      emitP2p();
    };
  }

  async function p2pCreateOffer() {
    if (typeof RTCPeerConnection === "undefined") {
      UI.showToast("현재 브라우저는 WebRTC P2P를 지원하지 않습니다.", "error");
      return;
    }
    closeP2p(true);
    p2p.role = "host";
    p2p.state = "gathering";
    p2p.statusText = "초대 코드 생성 중 (ICE 후보 수집)...";
    emitP2p();

    try {
      const pc = new RTCPeerConnection(P2P_ICE_CONFIG);
      p2p.pc = pc;
      const dc = pc.createDataChannel("goodetc-p2p", { ordered: true });
      bindP2pChannel(dc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceComplete(pc);
      p2p.localCode = encodeSignalPayload(pc.localDescription);
      p2p.state = "waiting-answer";
      p2p.statusText =
        "초대 코드 생성 완료 — 상대방에게 전달 후 응답 코드를 입력하세요.";
      emitP2p();
      UI.showToast(
        "초대 코드가 생성되었습니다. 복사해 상대방에게 보내주세요.",
        "success",
      );
    } catch (err) {
      closeP2p(true);
      UI.showToast(`초대 코드 생성 실패: ${err.message}`, "error");
    }
  }

  async function p2pAcceptOffer(remoteOfferCode) {
    if (typeof RTCPeerConnection === "undefined") {
      UI.showToast("현재 브라우저는 WebRTC P2P를 지원하지 않습니다.", "error");
      return;
    }
    closeP2p(true);
    p2p.role = "guest";
    p2p.state = "gathering";
    p2p.statusText = "초대 코드 해석 및 응답 코드 생성 중...";
    emitP2p();

    try {
      const offer = decodeSignalPayload(remoteOfferCode);
      const pc = new RTCPeerConnection(P2P_ICE_CONFIG);
      p2p.pc = pc;
      pc.ondatachannel = (ev) => bindP2pChannel(ev.channel);
      await pc.setRemoteDescription(offer);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceComplete(pc);
      p2p.localCode = encodeSignalPayload(pc.localDescription);
      p2p.state = "connecting";
      p2p.statusText =
        "응답 코드 생성 완료 — 방장에게 복사해 전달하면 즉시 연결됩니다.";
      emitP2p();
      UI.showToast(
        "응답 코드를 생성했습니다! 복사해 방장에게 보내주세요.",
        "success",
      );
    } catch (err) {
      closeP2p(true);
      UI.showToast(`초대 코드 오류: ${err.message}`, "error");
    }
  }

  async function p2pCompleteWithAnswer(remoteAnswerCode) {
    if (!p2p.pc || p2p.role !== "host") {
      UI.showToast("먼저 1단계 '초대 코드 생성'을 진행하세요.", "warn");
      return;
    }
    try {
      const answer = decodeSignalPayload(remoteAnswerCode);
      p2p.state = "connecting";
      p2p.statusText = "P2P 직접 연결 시도 중...";
      emitP2p();
      await p2p.pc.setRemoteDescription(answer);
    } catch (err) {
      UI.showToast(`응답 코드 오류: ${err.message}`, "error");
    }
  }

  function p2pSendChat(text) {
    if (!p2p.dc || p2p.dc.readyState !== "open") {
      UI.showToast("먼저 P2P 연결을 완료하세요.", "warn");
      return false;
    }
    const nick = App.storage.get(App.STORAGE_KEYS.lanName, "") || "나";
    p2p.dc.send(JSON.stringify({ type: "chat", from: nick, text }));
    p2p.chatLog.push({ from: nick, text, mine: true });
    emitP2p();
    return true;
  }

  async function p2pSendFiles(fileList) {
    if (!p2p.dc || p2p.dc.readyState !== "open") {
      UI.showToast("먼저 P2P 직접 연결을 완료하세요.", "warn");
      return;
    }
    const nick = App.storage.get(App.STORAGE_KEYS.lanName, "") || "상대방";
    for (const file of Array.from(fileList || [])) {
      if (file.size > P2P_MAX_FILE_BYTES) {
        UI.showToast(
          `'${file.name}'은(는) P2P 최대 1GB 제한을 초과합니다.`,
          "warn",
        );
        continue;
      }
      const transferId = `p2p_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
      const totalChunks = Math.max(1, Math.ceil(file.size / P2P_CHUNK_SIZE));
      const record = {
        id: transferId,
        name: file.name,
        size: file.size,
        sent: 0,
        totalChunks,
        done: false,
      };
      p2p.sendTransfers.set(transferId, record);
      emitP2p();

      p2p.dc.send(
        JSON.stringify({
          type: "file_offer",
          transferId,
          name: file.name,
          size: file.size,
          mime: file.type || "application/octet-stream",
          totalChunks,
          from: nick,
        }),
      );

      // Stream 1 chunk at a time via file.slice() for smooth up-to-1GB P2P transfers
      for (let i = 0; i < totalChunks; i += 1) {
        if (!p2p.dc || p2p.dc.readyState !== "open") break;
        while (p2p.dc.bufferedAmount > 512 * 1024) {
          await new Promise((r) => setTimeout(r, 15));
          if (!p2p.dc || p2p.dc.readyState !== "open") break;
        }
        const start = i * P2P_CHUNK_SIZE;
        const slice = await file
          .slice(start, Math.min(file.size, start + P2P_CHUNK_SIZE))
          .arrayBuffer();
        p2p.dc.send(
          JSON.stringify({
            type: "file_chunk",
            transferId,
            index: i,
            data: arrayBufferToBase64(slice),
          }),
        );
        record.sent = i + 1;
        if (i % 8 === 0 || i === totalChunks - 1) emitP2p();
      }
      if (p2p.dc && p2p.dc.readyState === "open") {
        p2p.dc.send(JSON.stringify({ type: "file_done", transferId }));
        record.done = true;
        emitP2p();
        UI.showToast(`P2P 파일 전송 완료: ${file.name}`, "success");
      }
    }
  }

  /* ---- Environment Guide HTML (Local PC IP vs GitHub Pages Cloud/P2P) ---- */
  function renderEnvironmentGuideHtml(env) {
    const isLocalMode =
      env.mode === "lan-http" ||
      env.mode === "launcher-exe" ||
      env.mode === "file";
    const isPagesMode = env.mode === "github-pages" || env.mode === "https-web";

    return `
      <div class="env-guide-grid">
        <div class="env-guide-card ${isLocalMode ? "is-current" : ""}">
          <h4>
            <span>1) 로컬 · 사내망 (PC IP 직접 접속)</span>
            ${isLocalMode ? '<span class="badge badge-ok">현재 환경</span>' : '<span class="badge">같은 Wi-Fi / LAN</span>'}
          </h4>
          <ol>
            <li>호스트 PC에서 <code>GoodETC_Launcher.exe</code> 또는 <code>python game/server.py --host 0.0.0.0 --port 7000</code>을 실행합니다.</li>
            <li>Windows 방화벽에서 <strong>TCP 7000</strong> 포트를 허용합니다(게임 런처 탭에서 <code>.bat</code> 원클릭 생성 가능).</li>
            <li>참여자는 브라우저 주소창에 <code>http://&lt;호스트PC IP&gt;:7000/</code>을 입력하거나, 아래 호스트 IP·포트(<code>7000</code>)를 입력하고 <strong>허브 연결</strong>을 누르면 터널 없이 바로 연결됩니다.</li>
          </ol>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
            <button type="button" class="btn btn-sm" data-copy-cmd="python game/server.py --host 0.0.0.0 --port 7000">${Icons.svg("copy", "svg-ic-sm")} 서버 실행 명령 복사</button>
            <button type="button" class="btn btn-sm" data-goto-game-fw>${Icons.svg("shield", "svg-ic-sm")} 방화벽 설정 열기</button>
          </div>
        </div>

        <div class="env-guide-card ${isPagesMode ? "is-current" : ""}">
          <h4>
            <span>2) GitHub Pages (파이썬·EXE 없이 온라인)</span>
            ${isPagesMode ? '<span class="badge badge-info">현재 환경</span>' : '<span class="badge">인터넷 · 원격 공유</span>'}
          </h4>
          <ol>
            <li><strong>기본 클라우드 서버 자동 연결</strong>: <code>good-etc-hub.onrender.com</code>이 기본값으로 설정되어 있어, 내 PC에서 파이썬·EXE를 켜지 않고 바로 <strong>허브 연결</strong>을 누르면 멀티 게임 7종과 Share&Drop을 이용할 수 있습니다. (무료 서버 절전 시 첫 연결 20~40초 소요, 다른 서버 사용 시 위 주소칸 수정 후 <strong>기본값 저장</strong>)</li>
            <li><strong>서버 없는 P2P 직접 연결 (최대 1GB)</strong>: 서버를 거치지 않고 브라우저끼리 직접 파일공유·채팅하려면 아래 <strong>P2P 파일공유 열기</strong>를 누르세요.</li>
            <li><strong>내 PC 서버 외부 공개 대안</strong>: <code>ssh -R 80:localhost:7000 nokey@localhost.run</code> 또는 개인 Render Blueprint(<code>render.yaml</code>)로 별도 서버를 띄워 주소만 바꿔 쓸 수 있습니다.</li>
          </ol>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
            <button type="button" class="btn btn-sm btn-primary" data-open-p2p>${Icons.svg("share2", "svg-ic-sm")} 서버 없는 P2P 파일공유 열기</button>
            <button type="button" class="btn btn-sm" data-copy-cmd="ssh -R 80:localhost:7000 nokey@localhost.run">${Icons.svg("copy", "svg-ic-sm")} SSH 터널 명령 복사</button>
            <button type="button" class="btn btn-sm" data-copy-cmd="cloudflared tunnel --url http://localhost:7000">${Icons.svg("copy", "svg-ic-sm")} Cloudflare 명령 복사</button>
          </div>
        </div>
      </div>
    `;
  }

  function wireEnvGuideButtons(container) {
    container.querySelectorAll("[data-copy-cmd]").forEach((btn) => {
      btn.onclick = async () => {
        await App.copyText(btn.dataset.copyCmd);
        UI.showToast(`명령어 복사 완료: ${btn.dataset.copyCmd}`, "success");
      };
    });
    container.querySelectorAll("[data-goto-game-fw]").forEach((btn) => {
      btn.onclick = () => UI.openTool("game");
    });
    container.querySelectorAll("[data-open-p2p]").forEach((btn) => {
      btn.onclick = () => UI.openTool("lanDrop", { dropMode: "p2p" });
    });
  }

  const exported = {
    P2P_ICE_CONFIG,
    encodeSignalPayload,
    decodeSignalPayload,
    waitForIceComplete,
    closeP2p,
    bindP2pChannel,
    p2pCreateOffer,
    p2pAcceptOffer,
    p2pCompleteWithAnswer,
    p2pSendChat,
    p2pSendFiles,
    renderEnvironmentGuideHtml,
    wireEnvGuideButtons,
  };

  window.GoodEtcLanP2P = exported;
})();
