/* =========================================================================
   Good ETC Studio OS — API Studio Request Parsers & HAR/Collection Importer
   (Zero-Build Module 1/3: cURL, Drafts, External Normalization, HAR 1.2 & Snapshots)
   ========================================================================= */
(function () {
  "use strict";

  const App = window.GoodEtcApp;
  const COLLECTION_KEY = "api_saved_collections_v1";

  function parseKeyValueLines(raw) {
    const out = {};
    String(raw || "")
      .split(/\r?\n/)
      .forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) return;
        const sep = trimmed.includes(":")
          ? ":"
          : trimmed.includes("=")
            ? "="
            : "";
        if (!sep) return;
        const idx = trimmed.indexOf(sep);
        const k = trimmed.slice(0, idx).trim();
        const v = trimmed.slice(idx + 1).trim();
        if (k) out[k] = v;
      });
    return out;
  }

  function apiHistorySafeHeaders(headers) {
    const masked = {};
    Object.entries(headers || {}).forEach(([k, v]) => {
      if (/^(authorization|x-api-key|cookie|proxy-authorization)$/i.test(k)) {
        masked[k] = "***MASKED***";
      } else {
        masked[k] = v;
      }
    });
    return masked;
  }

  function tokenizeShell(input) {
    const normalized = String(input || "")
      .replace(/\\\r?\n/g, " ")
      .replace(/\^\r?\n/g, " ")
      .trim();
    const tokens = [];
    let cur = "";
    let quote = "";
    for (let i = 0; i < normalized.length; i += 1) {
      const ch = normalized[i];
      if (quote) {
        if (ch === "\\" && quote === '"' && i + 1 < normalized.length) {
          cur += normalized[i + 1];
          i += 1;
        } else if (ch === quote) {
          quote = "";
        } else {
          cur += ch;
        }
      } else if (ch === "'" || ch === '"') {
        quote = ch;
      } else if (/\s/.test(ch)) {
        if (cur) {
          tokens.push(cur);
          cur = "";
        }
      } else {
        cur += ch;
      }
    }
    if (cur) tokens.push(cur);
    return tokens;
  }

  function parseKeyValuePairs(text) {
    const pairs = [];
    String(text || "")
      .split(/\r?\n/)
      .forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) return;
        const eq = trimmed.indexOf("=");
        const colon = trimmed.indexOf(":");
        let idx = -1;
        if (eq > 0 && (colon < 0 || eq < colon)) idx = eq;
        else if (colon > 0) idx = colon;
        if (idx <= 0) return;
        const k = trimmed.slice(0, idx).trim();
        const v = trimmed.slice(idx + 1).trim();
        if (k) pairs.push([k, v]);
      });
    return pairs;
  }

  function parseCurlCommand(raw) {
    const tokens = tokenizeShell(raw);
    if (!tokens.length) throw new Error("cURL 명령어가 비어 있습니다.");
    let method = "";
    let url = "";
    const headers = {};
    const dataParts = [];
    let authType = "none";
    let bearer = "";
    let basicUser = "";
    let basicPass = "";

    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (i === 0 && tok.toLowerCase() === "curl") continue;
      if ((tok === "-X" || tok === "--request") && tokens[i + 1]) {
        method = tokens[++i].toUpperCase();
      } else if ((tok === "-H" || tok === "--header") && tokens[i + 1]) {
        const hdr = tokens[++i];
        const colon = hdr.indexOf(":");
        if (colon > 0) {
          const k = hdr.slice(0, colon).trim();
          const v = hdr.slice(colon + 1).trim();
          if (k.toLowerCase() === "authorization" && /^bearer\s+/i.test(v)) {
            authType = "bearer";
            bearer = v.replace(/^bearer\s+/i, "").trim();
          } else {
            headers[k] = v;
          }
        }
      } else if (tok === "--data-urlencode" && tokens[i + 1]) {
        const rawPart = tokens[++i];
        const eq = rawPart.indexOf("=");
        if (eq > 0) {
          const k = rawPart.slice(0, eq);
          const v = rawPart.slice(eq + 1);
          dataParts.push({
            raw: `${encodeURIComponent(k)}=${encodeURIComponent(v)}`,
            isUrlEncoded: true,
          });
        } else {
          dataParts.push({
            raw: encodeURIComponent(rawPart),
            isUrlEncoded: true,
          });
        }
      } else if (
        ["-d", "--data", "--data-raw", "--data-binary"].includes(tok) &&
        tokens[i + 1]
      ) {
        dataParts.push({ raw: tokens[++i], isUrlEncoded: false });
      } else if ((tok === "-u" || tok === "--user") && tokens[i + 1]) {
        const pair = tokens[++i];
        const idx = pair.indexOf(":");
        authType = "basic";
        basicUser = idx >= 0 ? pair.slice(0, idx) : pair;
        basicPass = idx >= 0 ? pair.slice(idx + 1) : "";
      } else if (tok === "--url" && tokens[i + 1]) {
        url = tokens[++i];
      } else if (
        !tok.startsWith("-") &&
        !url &&
        /^(https?:\/\/|[a-z0-9.-]+\.[a-z]{2,})/i.test(tok)
      ) {
        url = tok;
      }
    }

    if (!url) throw new Error("cURL 명령어에서 요청 URL을 찾지 못했습니다.");
    const hasJsonPart = dataParts.some((p) => {
      const t = p.raw.trim();
      return t.startsWith("{") || t.startsWith("[");
    });
    const body =
      dataParts.length === 1
        ? dataParts[0].raw
        : hasJsonPart
          ? dataParts.map((p) => p.raw).join("\n")
          : dataParts.map((p) => p.raw).join("&");
    if (!method) method = body ? "POST" : "GET";

    let cleanUrl = url;
    const queryLines = [];
    try {
      const parsed = new URL(App.normalizeUrl(url));
      parsed.searchParams.forEach((v, k) => queryLines.push(`${k}=${v}`));
      if (queryLines.length) {
        parsed.search = "";
        cleanUrl = parsed.toString();
      }
    } catch (_err) {
      // keep raw URL
    }

    return {
      method,
      url: cleanUrl,
      query: queryLines.join("\n"),
      headers,
      body,
      authType,
      bearer,
      basicUser,
      basicPass,
    };
  }

  function buildCurlCommand(req) {
    const esc = (s) => String(s || "").replace(/'/g, "'\\''");
    let finalUrl = String(req.url || "");
    if (req.query && String(req.query).trim()) {
      try {
        const u = new URL(App.normalizeUrl(finalUrl));
        parseKeyValuePairs(req.query).forEach(([k, v]) =>
          u.searchParams.append(k, v),
        );
        finalUrl = u.toString();
      } catch (_err) {
        // keep original URL
      }
    }
    const parts = [`curl -X ${req.method || "GET"} '${esc(finalUrl)}'`];
    Object.entries(req.headers || {}).forEach(([k, v]) => {
      parts.push(`  -H '${esc(`${k}: ${v}`)}'`);
    });
    if (req.body) {
      parts.push(`  --data-raw '${esc(req.body)}'`);
    }
    return parts.join(" \\\n");
  }

  const FORBIDDEN_FETCH_HEADERS =
    /^(cookie|origin|referer|user-agent|sec-fetch-|sec-ch-ua)/i;

  function shouldPreferProxy(req, canProxy) {
    if (!canProxy || !req || !req.headers) return false;
    return Object.keys(req.headers).some((k) =>
      FORBIDDEN_FETCH_HEADERS.test(String(k || "").trim()),
    );
  }

  function hasMaskedHeaderPlaceholder(req) {
    if (!req || !req.headers) return false;
    return Object.values(req.headers).some((v) =>
      /\{\{(cookie|token|secret|auth)[^}]*\}\}|\*\*\*MASKED\*\*\*/i.test(
        String(v || ""),
      ),
    );
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  const ALLOWED_REPLAY_METHODS = [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "HEAD",
    "OPTIONS",
  ];

  function cloneRequestDraft(draft = {}) {
    const method = String(draft.method || "GET").toUpperCase();
    return {
      method: ALLOWED_REPLAY_METHODS.includes(method) ? method : "GET",
      url: String(draft.url || ""),
      query: String(draft.query || ""),
      headers: String(draft.headers || ""),
      contentType: String(draft.contentType || ""),
      bodyType: String(draft.bodyType || "json"),
      body: String(draft.body || ""),
      authType: String(draft.authType || "none"),
      bearerToken: String(draft.bearerToken || ""),
      basicUser: String(draft.basicUser || ""),
      basicPass: String(draft.basicPass || ""),
      includeAuth: draft.includeAuth !== false,
    };
  }

  function extractUrlPathSegments(urlStr) {
    try {
      const norm = /^https?:\/\//i.test(String(urlStr || "").trim())
        ? String(urlStr).trim()
        : `https://${String(urlStr || "").trim()}`;
      const u = new URL(norm);
      return u.pathname
        .split("/")
        .filter((seg) => seg.length > 0)
        .map((seg) => {
          try {
            return decodeURIComponent(seg);
          } catch (_e) {
            return seg;
          }
        });
    } catch (_e) {
      return [];
    }
  }

  function replaceUrlPathSegment(urlStr, index, newVal) {
    const raw = String(urlStr || "").trim();
    if (!raw || index < 0) return raw;
    try {
      const hasScheme = /^https?:\/\//i.test(raw);
      const u = new URL(hasScheme ? raw : `https://${raw}`);
      const segs = u.pathname.split("/").filter((s) => s.length > 0);
      if (index >= segs.length) return raw;
      segs[index] = encodeURIComponent(String(newVal ?? "").trim());
      u.pathname = "/" + segs.join("/");
      return u.toString();
    } catch (_e) {
      return raw;
    }
  }

  function setJsonBodyField(rawBody, key, rawVal) {
    const k = String(key || "").trim();
    if (!k) throw new Error("수정할 JSON 필드 키를 선택해 주세요.");
    const parsed = JSON.parse(String(rawBody || "{}"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("JSON 객체 형태의 바디만 필드 편집을 지원합니다.");
    }
    const vText = String(rawVal ?? "").trim();
    let typedVal = vText;
    if (vText === "true") typedVal = true;
    else if (vText === "false") typedVal = false;
    else if (vText === "null") typedVal = null;
    else if (vText !== "" && /^-?\d+(\.\d+)?$/.test(vText)) {
      typedVal = Number(vText);
    }
    parsed[k] = typedVal;
    return JSON.stringify(parsed, null, 2);
  }

  function composeSingleRequest(draft = {}, normalizeUrlFn) {
    const rawUrl = String(draft.url || "").trim();
    if (!rawUrl) throw new Error("요청 URL을 입력해주세요.");
    const norm =
      typeof normalizeUrlFn === "function"
        ? normalizeUrlFn(rawUrl)
        : /^https?:\/\//i.test(rawUrl)
          ? rawUrl
          : `https://${rawUrl}`;
    const url = new URL(norm);
    parseKeyValuePairs(draft.query || "").forEach(([k, v]) => {
      url.searchParams.append(k, v);
    });

    const headers = parseKeyValueLines(draft.headers || "");
    const ctOverride = String(draft.contentType || "").trim();
    if (ctOverride) {
      Object.keys(headers).forEach((k) => {
        if (k.toLowerCase() === "content-type") delete headers[k];
      });
      headers["Content-Type"] = ctOverride;
    }

    const includeAuth = draft.includeAuth !== false;
    if (includeAuth) {
      if (
        draft.authType === "bearer" &&
        String(draft.bearerToken || "").trim()
      ) {
        headers.Authorization = `Bearer ${String(draft.bearerToken).trim()}`;
      } else if (draft.authType === "basic") {
        const creds = `${draft.basicUser || ""}:${draft.basicPass || ""}`;
        const encoded =
          App && typeof App.encodeBase64Text === "function"
            ? App.encodeBase64Text(creds)
            : btoa(unescape(encodeURIComponent(creds)));
        headers.Authorization = `Basic ${encoded}`;
      }
    } else {
      Object.keys(headers).forEach((k) => {
        if (/^(authorization|proxy-authorization|x-api-key|cookie)$/i.test(k)) {
          delete headers[k];
        }
      });
    }

    const rawMethod = String(draft.method || "GET").toUpperCase();
    const method = ALLOWED_REPLAY_METHODS.includes(rawMethod)
      ? rawMethod
      : "GET";
    let body = undefined;
    if (
      !["GET", "HEAD", "OPTIONS"].includes(method) &&
      String(draft.body || "").trim()
    ) {
      body = String(draft.body);
      const hasCt = Object.keys(headers).some(
        (k) => k.toLowerCase() === "content-type",
      );
      if (!hasCt) {
        if (draft.bodyType === "form") {
          headers["Content-Type"] = "application/x-www-form-urlencoded";
        } else if (draft.bodyType === "text") {
          headers["Content-Type"] = "text/plain";
        } else {
          headers["Content-Type"] = "application/json";
        }
      }
    }
    return { method, url: url.toString(), headers, body };
  }

  function normalizeExternalRequest(d = {}, normalizeUrlFn) {
    const rawMethod = String(d.method || "GET")
      .trim()
      .toUpperCase();
    const method = ALLOWED_REPLAY_METHODS.includes(rawMethod)
      ? rawMethod
      : "GET";
    const rawUrl = String(d.url || "").trim();
    let cleanUrl = rawUrl;
    const queryLines = [];
    if (rawUrl) {
      try {
        const normalized =
          typeof normalizeUrlFn === "function"
            ? normalizeUrlFn(rawUrl)
            : /^https?:\/\//i.test(rawUrl)
              ? rawUrl
              : `https://${rawUrl}`;
        const parsed = new URL(normalized);
        parsed.searchParams.forEach((v, k) => queryLines.push(`${k}=${v}`));
        if (queryLines.length) {
          parsed.search = "";
          cleanUrl = parsed.toString();
        }
      } catch (_err) {
        // keep raw URL
      }
    }

    let rawHdrLines = [];
    if (
      d.headers &&
      typeof d.headers === "object" &&
      !Array.isArray(d.headers)
    ) {
      rawHdrLines = Object.entries(d.headers).map(([k, v]) => `${k}: ${v}`);
    } else {
      rawHdrLines = String(d.headers || "").split(/\r?\n/);
    }

    const keptHeaders = [];
    let authType = "none";
    let bearer = "";
    let basicUser = "";
    let basicPass = "";
    let contentType = "";
    let hasMaskedHeader = Boolean(d.headers_masked);

    for (const line of rawHdrLines) {
      const trimmed = String(line || "").trim();
      if (!trimmed) continue;
      const colon = trimmed.indexOf(":");
      if (colon > 0) {
        const k = trimmed.slice(0, colon).trim();
        const v = trimmed.slice(colon + 1).trim();
        const lowK = k.toLowerCase();
        if (lowK === "content-length" || lowK === "host") continue;
        if (/\{\{[^}]+\}\}|\*\*\*MASKED\*\*\*/i.test(v)) {
          hasMaskedHeader = true;
        }
        if (lowK === "content-type") contentType = v.toLowerCase();
        if (lowK === "authorization" && /^bearer\s+/i.test(v)) {
          authType = "bearer";
          bearer = v.replace(/^bearer\s+/i, "").trim();
          continue;
        }
        if (lowK === "authorization" && /^basic\s+/i.test(v)) {
          const b64 = v.replace(/^basic\s+/i, "").trim();
          try {
            const decoded =
              App && typeof App.decodeBase64Text === "function"
                ? App.decodeBase64Text(b64)
                : decodeURIComponent(escape(atob(b64)));
            const idx = decoded.indexOf(":");
            authType = "basic";
            basicUser = idx >= 0 ? decoded.slice(0, idx) : decoded;
            basicPass = idx >= 0 ? decoded.slice(idx + 1) : "";
            continue;
          } catch (_e) {
            // keep raw Authorization header if not valid base64
          }
        }
      }
      keptHeaders.push(trimmed);
    }

    let bodyStr = "";
    if (d.body !== null && d.body !== undefined) {
      if (typeof d.body === "object") {
        try {
          bodyStr = JSON.stringify(d.body, null, 2);
        } catch (_e) {
          bodyStr = String(d.body);
        }
      } else {
        bodyStr = String(d.body);
      }
    }
    const trimmedBody = bodyStr.trim();
    let bodyType = "json";
    if (contentType.includes("x-www-form-urlencoded")) {
      bodyType = "form";
    } else if (
      contentType.includes("json") ||
      trimmedBody.startsWith("{") ||
      trimmedBody.startsWith("[")
    ) {
      bodyType = "json";
    } else if (trimmedBody) {
      bodyType = "text";
    }

    return {
      method,
      url: cleanUrl,
      query: queryLines.join("\n"),
      headers: keptHeaders.join("\n"),
      bodyType,
      body: bodyStr,
      authType,
      bearer,
      basicUser,
      basicPass,
      hasMaskedHeader,
    };
  }

  const STATIC_ASSET_EXT_RE =
    /\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf|eot|css|map|mp4|webm|mp3|wav)(?:[?#]|$)/i;

  function isLikelyStaticHarEntry(urlStr, mimeType = "") {
    const url = String(urlStr || "");
    const mime = String(mimeType || "").toLowerCase();
    if (STATIC_ASSET_EXT_RE.test(url)) return true;
    if (
      mime.startsWith("image/") ||
      mime.startsWith("font/") ||
      mime.startsWith("audio/") ||
      mime.startsWith("video/") ||
      mime.includes("text/css")
    ) {
      return true;
    }
    return false;
  }

  function buildCollectionNameFromUrl(method, rawUrl, fallbackIdx = 1) {
    try {
      const u = new URL(
        /^https?:\/\//i.test(rawUrl) ? rawUrl : "https://" + rawUrl,
      );
      const p = u.pathname && u.pathname !== "/" ? u.pathname : u.hostname;
      return (
        (p.length > 44 ? "..." + p.slice(-41) : p) || "요청 #" + fallbackIdx
      );
    } catch (_e) {
      return String(rawUrl || "요청 #" + fallbackIdx).slice(0, 44);
    }
  }

  function parseHarOrCollectionPayload(rawInput, normalizeUrlFn, options = {}) {
    const excludeStatic = options.excludeStatic !== false;
    const maxItems = Math.max(
      1,
      Math.min(200, Number(options.maxItems) || 120),
    );
    const parsed =
      typeof rawInput === "string" ? JSON.parse(rawInput) : rawInput;
    if (!parsed || typeof parsed !== "object") {
      throw new Error("유효한 JSON 또는 HAR 객체가 아닙니다.");
    }

    const items = [];
    let format = "unknown";
    let skippedStatic = 0;

    function pushNormalizedEntry(rawEntry, meta = {}) {
      if (items.length >= maxItems) return;
      const norm = normalizeExternalRequest(rawEntry, normalizeUrlFn);
      if (!norm.url) return;
      const safeHdrObj = apiHistorySafeHeaders(
        parseKeyValueLines(norm.headers),
      );
      const item = {
        id:
          "col_" +
          Date.now() +
          "_" +
          items.length +
          "_" +
          Math.random().toString(36).slice(2, 6),
        name: String(
          meta.name ||
            buildCollectionNameFromUrl(norm.method, norm.url, items.length + 1),
        ).trim(),
        group: String(meta.group || "").trim(),
        method: norm.method,
        url: norm.url,
        query: norm.query,
        headers: safeHdrObj,
        bodyType: norm.bodyType,
        body: norm.body,
        authType: norm.authType,
        basicUser: norm.authType === "basic" ? norm.basicUser : "",
      };
      if (meta.baselineResponse && Number(meta.baselineResponse.status) > 0) {
        item.baselineResponse = {
          status: Number(meta.baselineResponse.status) || 0,
          statusText: String(meta.baselineResponse.statusText || ""),
          headers: apiHistorySafeHeaders(meta.baselineResponse.headers || {}),
          body: String(meta.baselineResponse.body || "").slice(0, 120000),
          elapsed: Math.max(
            0,
            Math.round(Number(meta.baselineResponse.elapsed) || 0),
          ),
          via: String(meta.baselineResponse.via || "HAR"),
        };
      }
      items.push(item);
    }

    // Case 1: Good ETC Inspector Scenario Snapshot v1
    if (
      parsed.schema === "goodetc.inspector.snapshot.v1" ||
      parsed.format === "good-etc-inspector-snapshot-v1" ||
      ((Array.isArray(parsed.requests) || Array.isArray(parsed.entries)) &&
        !parsed.log)
    ) {
      format = "inspector-snapshot";
      const snapEntries = Array.isArray(parsed.requests)
        ? parsed.requests
        : parsed.entries || [];
      for (const ent of snapEntries) {
        if (!ent || typeof ent !== "object") continue;
        const mime = String(ent.mime_type || "");
        if (excludeStatic && isLikelyStaticHarEntry(ent.url, mime)) {
          skippedStatic += 1;
          continue;
        }
        const status = Number(ent.status) || 0;
        pushNormalizedEntry(
          {
            method: ent.method || "GET",
            url: ent.url || "",
            headers: ent.request_headers || {},
            body: ent.request_body || "",
          },
          {
            name: buildCollectionNameFromUrl(
              ent.method || "GET",
              ent.url || "",
              items.length + 1,
            ),
            group: String(ent.action_label || "").trim(),
            baselineResponse:
              status > 0
                ? {
                    status,
                    statusText:
                      status >= 200 && status < 400 ? "OK" : "HTTP " + status,
                    headers: ent.response_headers || {},
                    body: ent.response_body || "",
                    elapsed: Number(ent.elapsed_ms) || 0,
                    via: "Inspector 스냅샷",
                  }
                : null,
          },
        );
      }
      return { format, items, skippedStatic };
    }

    // Case 2: Standard HAR 1.2 (log.entries)
    if (parsed.log && Array.isArray(parsed.log.entries)) {
      format = "har-1.2";
      for (const entry of parsed.log.entries) {
        const req = entry && entry.request;
        if (!req || !req.url || /^ws/i.test(String(req.url))) continue;
        const res = (entry && entry.response) || {};
        const content = res.content || {};
        const mime = String(content.mimeType || "");
        if (excludeStatic && isLikelyStaticHarEntry(req.url, mime)) {
          skippedStatic += 1;
          continue;
        }
        const reqHeaders = {};
        if (Array.isArray(req.headers)) {
          req.headers.forEach((h) => {
            if (h && h.name && !String(h.name).startsWith(":")) {
              reqHeaders[String(h.name)] = String(h.value ?? "");
            }
          });
        }
        const resHeaders = {};
        if (Array.isArray(res.headers)) {
          res.headers.forEach((h) => {
            if (h && h.name && !String(h.name).startsWith(":")) {
              resHeaders[String(h.name)] = String(h.value ?? "");
            }
          });
        }
        let respBody = String(content.text || "");
        if (respBody && content.encoding === "base64") {
          try {
            respBody =
              App && typeof App.decodeBase64Text === "function"
                ? App.decodeBase64Text(respBody)
                : atob(respBody);
          } catch (_e) {
            respBody = "";
          }
        }
        const postText =
          req.postData && typeof req.postData.text === "string"
            ? req.postData.text
            : "";
        const status = Number(res.status) || 0;
        pushNormalizedEntry(
          {
            method: req.method || "GET",
            url: req.url,
            headers: reqHeaders,
            body: postText,
          },
          {
            name: buildCollectionNameFromUrl(
              req.method || "GET",
              req.url,
              items.length + 1,
            ),
            group: String(
              entry._action_label || entry.comment || entry.pageref || "",
            ).trim(),
            baselineResponse:
              status > 0
                ? {
                    status,
                    statusText: String(
                      res.statusText || (status < 400 ? "OK" : ""),
                    ),
                    headers: resHeaders,
                    body: respBody,
                    elapsed: Number(entry.time) || 0,
                    via: "HAR 1.2",
                  }
                : null,
          },
        );
      }
      return { format, items, skippedStatic };
    }

    // Case 3: Postman Collection v2.1 (info + item[])
    if (Array.isArray(parsed.item)) {
      format = "postman-v2.1";
      function walkPostman(nodes, folderName = "") {
        for (const node of nodes || []) {
          if (!node || typeof node !== "object") continue;
          if (Array.isArray(node.item)) {
            const nextFolder = [folderName, String(node.name || "").trim()]
              .filter(Boolean)
              .join(" / ");
            walkPostman(node.item, nextFolder);
            continue;
          }
          const req = node.request;
          if (!req) continue;
          let rawUrl = "";
          if (typeof req.url === "string") {
            rawUrl = req.url;
          } else if (req.url && typeof req.url === "object") {
            if (typeof req.url.raw === "string" && req.url.raw) {
              rawUrl = req.url.raw;
            } else {
              const proto = req.url.protocol
                ? req.url.protocol + "://"
                : "https://";
              const host = Array.isArray(req.url.host)
                ? req.url.host.join(".")
                : String(req.url.host || "");
              const pth = Array.isArray(req.url.path)
                ? "/" + req.url.path.join("/")
                : String(req.url.path || "");
              rawUrl = host ? proto + host + pth : "";
            }
          }
          if (!rawUrl) continue;
          const hdrs = {};
          if (Array.isArray(req.header)) {
            req.header.forEach((h) => {
              if (h && !h.disabled && h.key)
                hdrs[String(h.key)] = String(h.value ?? "");
            });
          }
          let bodyText = "";
          if (req.body && typeof req.body === "object") {
            if (req.body.mode === "raw") {
              bodyText = String(req.body.raw || "");
            } else if (
              req.body.mode === "urlencoded" &&
              Array.isArray(req.body.urlencoded)
            ) {
              bodyText = req.body.urlencoded
                .filter((p) => p && !p.disabled && p.key)
                .map(
                  (p) =>
                    encodeURIComponent(p.key) +
                    "=" +
                    encodeURIComponent(p.value ?? ""),
                )
                .join("&");
            }
          }
          pushNormalizedEntry(
            {
              method: req.method || "GET",
              url: rawUrl,
              headers: hdrs,
              body: bodyText,
            },
            {
              name: String(
                node.name ||
                  buildCollectionNameFromUrl(
                    req.method || "GET",
                    rawUrl,
                    items.length + 1,
                  ),
              ),
              group: folderName,
            },
          );
        }
      }
      walkPostman(parsed.item, "");
      return { format, items, skippedStatic };
    }

    // Case 4: Saved Good ETC Collection JSON array
    if (Array.isArray(parsed)) {
      format = "good-etc-collection";
      for (const col of parsed) {
        if (!col || typeof col !== "object" || !col.url) continue;
        pushNormalizedEntry(
          {
            method: col.method || "GET",
            url: col.url,
            headers: col.headers || {},
            body: col.body || "",
          },
          {
            name:
              col.name ||
              buildCollectionNameFromUrl(
                col.method || "GET",
                col.url,
                items.length + 1,
              ),
            group: col.group || "",
            baselineResponse: col.baselineResponse || null,
          },
        );
        // Preserve explicit separated query if saved preset stored query separately
        if (col.query && items.length > 0 && !items[items.length - 1].query) {
          items[items.length - 1].query = String(col.query);
        }
      }
      return { format, items, skippedStatic };
    }

    throw new Error(
      "지원되지 않는 파일 형식입니다. (.har, 인스펙터 스냅샷 .json, Postman v2.1 .json 지원)",
    );
  }

  const exported = {
    COLLECTION_KEY,
    ALLOWED_REPLAY_METHODS,
    parseKeyValueLines,
    apiHistorySafeHeaders,
    tokenizeShell,
    parseKeyValuePairs,
    parseCurlCommand,
    buildCurlCommand,
    shouldPreferProxy,
    hasMaskedHeaderPlaceholder,
    formatBytes,
    cloneRequestDraft,
    extractUrlPathSegments,
    replaceUrlPathSegment,
    setJsonBodyField,
    composeSingleRequest,
    normalizeExternalRequest,
    isLikelyStaticHarEntry,
    parseHarOrCollectionPayload,
  };

  window.GoodEtcApiCore = exported;
  window.GoodEtcApi = Object.assign(window.GoodEtcApi || {}, exported);
})();
