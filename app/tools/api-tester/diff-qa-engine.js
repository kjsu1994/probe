/* =========================================================================
   Good ETC Studio OS — API Studio Diff, Regression QA & Passive Security Engine
   (Zero-Build Module 2/3: QA Matrix, Response Diff, Expectations & AI Prompts)
   ========================================================================= */
(function () {
  "use strict";

  const Core = window.GoodEtcApiCore;
  const {
    ALLOWED_REPLAY_METHODS,
    parseKeyValueLines,
    apiHistorySafeHeaders,
    parseKeyValuePairs,
    formatBytes,
    cloneRequestDraft,
    extractUrlPathSegments,
    replaceUrlPathSegment,
    composeSingleRequest,
  } = Core;

  // 한도설정
  const MAX_QA_CANDIDATES = 1000;
  const MIN_QA_INTERVAL_MS = 0;
  const DEFAULT_QA_INTERVAL_MS = 0;
  const QA_PARALLEL_CONCURRENCY = 10;

  function normalizeQaInterval(rawVal) {
    if (
      rawVal === undefined ||
      rawVal === null ||
      String(rawVal).trim() === ""
    ) {
      return DEFAULT_QA_INTERVAL_MS;
    }
    const n = Number(rawVal);
    if (!Number.isFinite(n)) return DEFAULT_QA_INTERVAL_MS;
    return Math.max(MIN_QA_INTERVAL_MS, Math.floor(n));
  }

  async function runQaTasks(items, options = {}, workerFn) {
    const list = Array.isArray(items) ? items : [];
    const mode =
      options.executionMode === "parallel" ? "parallel" : "sequential";
    const intervalMs = normalizeQaInterval(options.intervalMs);
    const concurrency = Math.max(
      1,
      Math.min(
        QA_PARALLEL_CONCURRENCY,
        Number(options.concurrency) || QA_PARALLEL_CONCURRENCY,
      ),
    );
    const signal = options.signal;
    const waitFn =
      typeof options.waitFn === "function"
        ? options.waitFn
        : (ms) => new Promise((r) => setTimeout(r, ms));
    const results = new Array(list.length);

    if (mode === "parallel") {
      let nextIdx = 0;
      const workerCount = Math.min(concurrency, list.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (nextIdx < list.length) {
          if (signal?.aborted) break;
          const idx = nextIdx++;
          results[idx] = await workerFn(list[idx], idx);
        }
      });
      await Promise.all(workers);
      return results;
    }

    for (let i = 0; i < list.length; i++) {
      if (signal?.aborted) break;
      results[i] = await workerFn(list[i], i);
      if (intervalMs > 0 && i < list.length - 1 && !signal?.aborted) {
        await waitFn(intervalMs, signal);
      }
    }
    return results;
  }

  function parseCandidateValues(rawInput, maxCount = MAX_QA_CANDIDATES) {
    const limit = Math.max(
      1,
      Math.min(MAX_QA_CANDIDATES, Number(maxCount) || MAX_QA_CANDIDATES),
    );
    const rawList = Array.isArray(rawInput)
      ? rawInput
      : String(rawInput ?? "").split(/[\r\n,]+/);
    const unique = [];
    const seen = new Set();
    for (const item of rawList) {
      const v = String(item ?? "").trim();
      if (!v || seen.has(v)) continue;
      seen.add(v);
      unique.push(v);
    }
    const truncatedCount = Math.max(0, unique.length - limit);
    return {
      values: unique.slice(0, limit),
      truncatedCount,
    };
  }

  function buildCandidateComparisonRequests(
    baselineDraft = {},
    options = {},
    normalizeUrlFn,
  ) {
    const base = cloneRequestDraft(baselineDraft);
    const rawUrl = String(base.url || "").trim();
    if (!rawUrl) {
      throw new Error("기준 요청 URL을 먼저 입력해 주세요.");
    }
    const targetType = options.targetType === "path" ? "path" : "query";
    const { values, truncatedCount } = parseCandidateValues(
      options.values,
      MAX_QA_CANDIDATES,
    );
    if (!values.length) {
      throw new Error("비교할 후보 값을 1개 이상 입력해 주세요.");
    }
    const intervalMs = normalizeQaInterval(options.intervalMs);

    const segs = extractUrlPathSegments(rawUrl);
    const pathIndex = Number(options.pathIndex);
    const queryKey = String(options.queryKey || "").trim();

    if (targetType === "path") {
      if (
        !Number.isInteger(pathIndex) ||
        pathIndex < 0 ||
        pathIndex >= segs.length
      ) {
        throw new Error("치환할 경로 세그먼트를 선택해 주세요.");
      }
    } else if (!queryKey) {
      throw new Error("비교할 쿼리 파라미터 키를 입력해 주세요.");
    }

    const items = values.map((val, idx) => {
      const draft = cloneRequestDraft(base);
      let label = "";
      let targetKey = "";

      if (targetType === "path") {
        draft.url = replaceUrlPathSegment(draft.url, pathIndex, val);
        targetKey = `path[${pathIndex}]`;
        label = `경로[${pathIndex}]=${val}`;
      } else {
        targetKey = queryKey;
        label = `${queryKey}=${val}`;
        try {
          const norm =
            typeof normalizeUrlFn === "function"
              ? normalizeUrlFn(draft.url)
              : /^https?:\/\//i.test(draft.url)
                ? draft.url
                : `https://${draft.url}`;
          const u = new URL(norm);
          u.searchParams.delete(queryKey);
          draft.url = u.toString();
        } catch (_e) {
          // keep draft.url as-is; composeSingleRequest will validate
        }
        const filteredPairs = parseKeyValuePairs(draft.query || "").filter(
          ([k]) => k !== queryKey,
        );
        filteredPairs.push([queryKey, val]);
        draft.query = filteredPairs.map(([k, v]) => `${k}=${v}`).join("\n");
      }

      const request = composeSingleRequest(draft, normalizeUrlFn);
      return {
        index: idx,
        label,
        targetType,
        targetKey,
        value: val,
        draft,
        request,
      };
    });

    return {
      items,
      intervalMs,
      truncatedCount,
    };
  }

  const COMPAT_CONTENT_TYPE_SHORT = {
    "": "원본",
    "application/json": "json",
    "application/x-www-form-urlencoded": "form",
    "text/plain": "text",
  };

  function buildCompatibilityMatrixRequests(
    baselineDraft = {},
    options = {},
    normalizeUrlFn,
  ) {
    const base = cloneRequestDraft(baselineDraft);
    const rawUrl = String(base.url || "").trim();
    if (!rawUrl) {
      throw new Error("기준 요청 URL을 먼저 입력해 주세요.");
    }
    const rawMethods = Array.isArray(options.methods) ? options.methods : [];
    const methods = [];
    const seenMethods = new Set();
    for (const m of rawMethods) {
      const upper = String(m || "")
        .trim()
        .toUpperCase();
      if (!ALLOWED_REPLAY_METHODS.includes(upper) || seenMethods.has(upper)) {
        continue;
      }
      seenMethods.add(upper);
      methods.push(upper);
    }
    if (!methods.length) {
      throw new Error("비교할 HTTP 메서드를 1개 이상 선택해 주세요.");
    }

    const rawCts = Array.isArray(options.contentTypes)
      ? options.contentTypes
      : [""];
    const contentTypes = [];
    const seenCts = new Set();
    for (const ct of rawCts) {
      const val = String(ct ?? "").trim();
      if (seenCts.has(val)) continue;
      seenCts.add(val);
      contentTypes.push(val);
    }
    if (!contentTypes.length) contentTypes.push("");

    const rawAuthModes = Array.isArray(options.authModes)
      ? options.authModes
      : [true];
    const authModes = [];
    const seenAuth = new Set();
    for (const a of rawAuthModes) {
      const b = Boolean(a);
      if (seenAuth.has(b)) continue;
      seenAuth.add(b);
      authModes.push(b);
    }
    if (!authModes.length) authModes.push(true);

    const intervalMs = normalizeQaInterval(options.intervalMs);

    const combos = [];
    for (const method of methods) {
      for (const contentType of contentTypes) {
        for (const includeAuth of authModes) {
          combos.push({ method, contentType, includeAuth });
        }
      }
    }

    const totalCombinations = combos.length;
    const truncatedCount = Math.max(0, totalCombinations - MAX_QA_CANDIDATES);
    const selected = combos.slice(0, MAX_QA_CANDIDATES);

    const items = selected.map((combo, idx) => {
      const draft = cloneRequestDraft({
        ...base,
        method: combo.method,
        contentType: combo.contentType,
        includeAuth: combo.includeAuth,
      });
      const request = composeSingleRequest(draft, normalizeUrlFn);
      const ctLabel =
        COMPAT_CONTENT_TYPE_SHORT[combo.contentType] || combo.contentType;
      const authLabel = combo.includeAuth ? "Auth" : "NoAuth";
      return {
        index: idx,
        label: `${combo.method} · ${ctLabel} · ${authLabel}`,
        method: combo.method,
        contentType: combo.contentType,
        includeAuth: combo.includeAuth,
        draft,
        request,
      };
    });

    return {
      items,
      intervalMs,
      truncatedCount,
      totalCombinations,
    };
  }

  function hasJsonKeyPath(obj, pathStr) {
    if (obj === null || typeof obj !== "object")
      return { found: false, type: "" };
    const clean = String(pathStr || "")
      .trim()
      .replace(/^\$\.?/, "");
    if (!clean) return { found: false, type: "" };
    const parts = clean.split(".").filter(Boolean);
    if (!parts.length) return { found: false, type: "" };
    let cur = obj;
    for (const part of parts) {
      if (cur === null || typeof cur !== "object") {
        return { found: false, type: "" };
      }
      if (Array.isArray(cur)) {
        const idx = Number(part);
        if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) {
          return { found: false, type: "" };
        }
        cur = cur[idx];
      } else if (Object.prototype.hasOwnProperty.call(cur, part)) {
        cur = cur[part];
      } else {
        return { found: false, type: "" };
      }
    }
    const valType =
      cur === null ? "null" : Array.isArray(cur) ? "array" : typeof cur;
    return { found: true, type: valType };
  }

  function parseExpectationSpecs(rawInput, maxCount = 20) {
    const limit = Math.max(1, Math.min(20, Number(maxCount) || 20));
    const rawList = Array.isArray(rawInput)
      ? rawInput
      : String(rawInput ?? "").split(/[\r\n,]+/);
    const out = [];
    const seen = new Set();
    for (const item of rawList) {
      const s = String(item ?? "").trim();
      if (!s || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
      if (out.length >= limit) break;
    }
    return out;
  }

  function evaluateResponseExpectations(response = {}, expectationsInput) {
    const specs = parseExpectationSpecs(expectationsInput);
    const bodyText = String(response?.body ?? "");
    const rawHeaders =
      response?.headers && typeof response.headers === "object"
        ? response.headers
        : {};
    const lowerHeaders = {};
    Object.entries(rawHeaders).forEach(([k, v]) => {
      lowerHeaders[
        String(k || "")
          .trim()
          .toLowerCase()
      ] = String(v ?? "");
    });

    let parsedJson = null;
    let isJson = false;
    try {
      const trimmed = bodyText.trim();
      if (trimmed && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
        parsedJson = JSON.parse(trimmed);
        isJson = parsedJson !== null && typeof parsedJson === "object";
      }
    } catch (_e) {
      isJson = false;
    }

    const items = specs.map((spec) => {
      const headerMatch = spec.match(/^(?:header|h)\s*:\s*(.+)$/i);
      if (headerMatch) {
        const expr = headerMatch[1].trim();
        const eqIdx = expr.indexOf("=");
        if (eqIdx > 0) {
          const hk = expr.slice(0, eqIdx).trim().toLowerCase();
          const hv = expr.slice(eqIdx + 1).trim();
          const actual = lowerHeaders[hk];
          const matched =
            typeof actual === "string" &&
            actual.toLowerCase().includes(hv.toLowerCase());
          return {
            raw: spec,
            scope: "header",
            matched,
            statusLabel: matched ? "포함" : "미포함",
            detail: matched
              ? `응답 헤더 '${hk}'에 기대 값 포함`
              : typeof actual === "string"
                ? `응답 헤더 '${hk}'에 '${hv}' 미포함`
                : `응답 헤더 '${hk}' 없음`,
          };
        }
        const hk = expr.toLowerCase();
        const matched = Object.prototype.hasOwnProperty.call(lowerHeaders, hk);
        return {
          raw: spec,
          scope: "header",
          matched,
          statusLabel: matched ? "포함" : "미포함",
          detail: matched ? `응답 헤더 '${hk}' 존재` : `응답 헤더 '${hk}' 없음`,
        };
      }

      const jsonMatch = spec.match(/^(?:json\s*:\s*|\$\.)(.+)$/i);
      if (jsonMatch) {
        const pathExpr = jsonMatch[1].trim();
        if (!isJson) {
          return {
            raw: spec,
            scope: "json",
            matched: false,
            statusLabel: "미포함",
            detail: "응답 본문이 JSON 형식이 아님",
          };
        }
        const res = hasJsonKeyPath(parsedJson, pathExpr);
        return {
          raw: spec,
          scope: "json",
          matched: res.found,
          statusLabel: res.found ? "포함" : "미포함",
          detail: res.found
            ? `JSON 키 '${pathExpr}' 존재 (${res.type})`
            : `JSON 키 '${pathExpr}' 없음`,
        };
      }

      // Smart plain mode: check JSON key path first if JSON, otherwise body substring
      if (isJson && /^[A-Za-z0-9_$.-]+$/.test(spec)) {
        const res = hasJsonKeyPath(parsedJson, spec);
        if (res.found) {
          return {
            raw: spec,
            scope: "json",
            matched: true,
            statusLabel: "포함",
            detail: `JSON 키 '${spec}' 존재 (${res.type})`,
          };
        }
      }

      const bodyMatched = bodyText.includes(spec);
      return {
        raw: spec,
        scope: "body",
        matched: bodyMatched,
        statusLabel: bodyMatched ? "포함" : "미포함",
        detail: bodyMatched
          ? "응답 본문에 문자열 포함"
          : "응답 본문(및 JSON 키)에 미포함",
      };
    });

    const passedCount = items.filter((it) => it.matched).length;
    const failedCount = items.length - passedCount;
    const allPassed = items.length > 0 && failedCount === 0;
    const summaryText = !items.length
      ? "검증 조건 없음"
      : failedCount === 0
        ? `기대 검증 ${passedCount}/${items.length} 포함`
        : `기대 검증 ${passedCount}/${items.length} (미포함 ${failedCount}건)`;

    return {
      total: items.length,
      passedCount,
      failedCount,
      allPassed,
      items,
      summaryText,
    };
  }

  function suggestExpectationSpecsFromResponse(response = {}, maxKeys = 4) {
    const limit = Math.max(1, Math.min(8, Number(maxKeys) || 4));
    const specs = [];
    const bodyText = String(response?.body ?? "").trim();
    const rawHeaders =
      response?.headers && typeof response.headers === "object"
        ? response.headers
        : {};
    const lowerHeaders = {};
    Object.entries(rawHeaders).forEach(([k, v]) => {
      lowerHeaders[
        String(k || "")
          .trim()
          .toLowerCase()
      ] = String(v ?? "");
    });

    if (bodyText && bodyText.startsWith("{")) {
      try {
        const parsed = JSON.parse(bodyText);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const priority = [
            "success",
            "ok",
            "code",
            "status",
            "message",
            "msg",
            "data",
            "result",
            "items",
            "user",
            "id",
          ];
          const allKeys = Object.keys(parsed);
          const ordered = [
            ...priority.filter((k) => allKeys.includes(k)),
            ...allKeys.filter((k) => !priority.includes(k)),
          ];
          ordered.slice(0, limit).forEach((k) => specs.push(k));
        }
      } catch (_e) {
        // non-JSON body
      }
    }

    const ct = lowerHeaders["content-type"] || "";
    if (ct.toLowerCase().includes("json")) {
      specs.push("header:content-type=json");
    } else if (ct.toLowerCase().includes("html")) {
      specs.push("header:content-type=html");
    }
    return specs;
  }

  function suggestQaCandidateValues(currentVal = "") {
    const cur = String(currentVal ?? "").trim();
    const out = [];
    const pushUniq = (v) => {
      const s = String(v ?? "").trim();
      if (s && !out.includes(s)) out.push(s);
    };

    if (!cur) {
      return ["1", "2", "0", "invalid"];
    }
    if (/^-?\d+$/.test(cur)) {
      const n = Number(cur);
      if (Number.isSafeInteger(n)) {
        if (n > 0) pushUniq(n - 1);
        pushUniq(n);
        pushUniq(n + 1);
        pushUniq(0);
        pushUniq(-1);
        pushUniq(999999);
        return out;
      }
    }
    if (
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        cur,
      )
    ) {
      pushUniq(cur);
      pushUniq("00000000-0000-0000-0000-000000000000");
      pushUniq("invalid-uuid");
      return out;
    }
    if (/^(true|false)$/i.test(cur)) {
      return ["true", "false", "invalid"];
    }
    const low = cur.toLowerCase();
    const stateGroups = [
      ["open", "pending", "closed"],
      ["active", "inactive", "pending"],
      ["ko", "en", "ja"],
      ["asc", "desc"],
    ];
    for (const grp of stateGroups) {
      if (grp.includes(low)) {
        grp.forEach(pushUniq);
        pushUniq("invalid_value");
        return out;
      }
    }
    pushUniq(cur);
    pushUniq(`${cur}_test`);
    pushUniq("invalid_value");
    return out;
  }

  function tryPrettyBody(raw) {
    const text = String(raw ?? "");
    try {
      const parsed = JSON.parse(text);
      return { isJson: true, parsed, pretty: JSON.stringify(parsed, null, 2) };
    } catch (_e) {
      return { isJson: false, parsed: null, pretty: text };
    }
  }

  function flattenJsonFields(obj, prefix = "", out = {}, depth = 0) {
    if (depth > 6 || obj === null || typeof obj !== "object") {
      if (prefix) out[prefix] = JSON.stringify(obj);
      return out;
    }
    if (Array.isArray(obj)) {
      out[prefix || "$"] = `[Array(${obj.length})]`;
      obj.slice(0, 20).forEach((item, idx) => {
        flattenJsonFields(item, `${prefix}[${idx}]`, out, depth + 1);
      });
      return out;
    }
    const keys = Object.keys(obj);
    if (!keys.length && prefix) {
      out[prefix] = "{}";
      return out;
    }
    keys.forEach((k) => {
      const nextKey = prefix ? `${prefix}.${k}` : k;
      const val = obj[k];
      if (val !== null && typeof val === "object") {
        flattenJsonFields(val, nextKey, out, depth + 1);
      } else {
        out[nextKey] = JSON.stringify(val);
      }
    });
    return out;
  }

  function formatSignedBytes(delta) {
    if (delta === 0) return "0 B";
    const sign = delta > 0 ? "+" : "-";
    return `${sign}${formatBytes(Math.abs(delta))}`;
  }

  function compareApiResponses(baseline, current) {
    const baseBody = String(baseline?.body ?? "");
    const currBody = String(current?.body ?? "");
    const enc = new TextEncoder();
    const baselineBytes = enc.encode(baseBody).length;
    const currentBytes = enc.encode(currBody).length;
    const sizeDelta = currentBytes - baselineBytes;

    const baseStatus = Number(baseline?.status ?? 0);
    const currStatus = Number(current?.status ?? 0);
    const statusChanged = baseStatus !== currStatus;

    const baseFmt = tryPrettyBody(baseBody);
    const currFmt = tryPrettyBody(currBody);
    const jsonDiff = {
      comparable: baseFmt.isJson && currFmt.isJson,
      added: [],
      removed: [],
      changed: [],
    };
    if (jsonDiff.comparable) {
      const baseMap = flattenJsonFields(baseFmt.parsed);
      const currMap = flattenJsonFields(currFmt.parsed);
      const allKeys = Array.from(
        new Set([...Object.keys(baseMap), ...Object.keys(currMap)]),
      ).sort();
      allKeys.forEach((key) => {
        const inBase = Object.prototype.hasOwnProperty.call(baseMap, key);
        const inCurr = Object.prototype.hasOwnProperty.call(currMap, key);
        if (!inBase && inCurr) {
          jsonDiff.added.push({ key, current: currMap[key] });
        } else if (inBase && !inCurr) {
          jsonDiff.removed.push({ key, baseline: baseMap[key] });
        } else if (baseMap[key] !== currMap[key]) {
          jsonDiff.changed.push({
            key,
            baseline: baseMap[key],
            current: currMap[key],
          });
        }
      });
    }

    const baseLines = baseFmt.pretty.split(/\r?\n/);
    const currLines = currFmt.pretty.split(/\r?\n/);
    const maxLen = Math.max(baseLines.length, currLines.length);
    let diffLineCount = 0;
    const sideBySide = [];
    for (let i = 0; i < Math.min(maxLen, 300); i += 1) {
      const left = i < baseLines.length ? baseLines[i] : "";
      const right = i < currLines.length ? currLines[i] : "";
      const changed = left !== right;
      if (changed) diffLineCount += 1;
      sideBySide.push({ line: i + 1, left, right, changed });
    }

    const fieldChanges =
      jsonDiff.added.length + jsonDiff.removed.length + jsonDiff.changed.length;
    const summaryParts = [
      `상태 ${baseStatus || "-"} → ${currStatus || "-"}`,
      `크기 ${formatBytes(baselineBytes)} → ${formatBytes(currentBytes)} (${formatSignedBytes(sizeDelta)})`,
    ];
    if (jsonDiff.comparable) {
      summaryParts.push(
        fieldChanges > 0 ? `필드 차이 ${fieldChanges}건` : "JSON 필드 동일",
      );
    } else {
      summaryParts.push(
        diffLineCount > 0 ? `변경 줄 ${diffLineCount}줄` : "본문 동일",
      );
    }

    const baseHdrMap = {};
    const currHdrMap = {};
    const normResHdrs = (hdrs, out) => {
      Object.entries(hdrs || {}).forEach(([k, v]) => {
        const lk = String(k || "")
          .trim()
          .toLowerCase();
        if (!lk) return;
        out[lk] = /^(set-cookie|authorization|x-api-key|cookie)$/i.test(lk)
          ? "***MASKED***"
          : String(v ?? "");
      });
    };
    normResHdrs(baseline?.headers, baseHdrMap);
    normResHdrs(current?.headers, currHdrMap);
    const headerDiff = { added: [], removed: [], changed: [] };
    const allHdrKeys = Array.from(
      new Set([...Object.keys(baseHdrMap), ...Object.keys(currHdrMap)]),
    ).sort();
    allHdrKeys.forEach((k) => {
      const inB = Object.prototype.hasOwnProperty.call(baseHdrMap, k);
      const inC = Object.prototype.hasOwnProperty.call(currHdrMap, k);
      if (!inB && inC)
        headerDiff.added.push({ key: k, current: currHdrMap[k] });
      else if (inB && !inC)
        headerDiff.removed.push({ key: k, baseline: baseHdrMap[k] });
      else if (baseHdrMap[k] !== currHdrMap[k]) {
        headerDiff.changed.push({
          key: k,
          baseline: baseHdrMap[k],
          current: currHdrMap[k],
        });
      }
    });

    return {
      baselineStatus: baseStatus,
      currentStatus: currStatus,
      statusChanged,
      baselineBytes,
      currentBytes,
      sizeDelta,
      sizeDeltaLabel: formatSignedBytes(sizeDelta),
      baselinePretty: baseFmt.pretty,
      currentPretty: currFmt.pretty,
      jsonDiff,
      headerDiff,
      sideBySide,
      diffLineCount,
      identical: !statusChanged && baseBody === currBody,
      summaryText: summaryParts.join(" · "),
    };
  }

  function formatCompareHistoryMarkdown(baselineSnap, historyList = []) {
    const baseMethod =
      baselineSnap?.req?.method || baselineSnap?.draft?.method || "GET";
    const baseUrl =
      baselineSnap?.req?.url || baselineSnap?.draft?.url || "(미지정)";
    const baseStatus = baselineSnap?.result?.status ?? "-";
    const lines = [
      "# Good ETC API 단건 비교 리포트",
      "",
      `- **기준 요청(Baseline)**: \`${baseMethod} ${baseUrl}\` (HTTP ${baseStatus})`,
      `- **비교 건수**: ${historyList.length}건`,
      "",
      "| # | 요청 | Auth | 상태 | 크기 변화 | 요약 |",
      "| --- | --- | --- | --- | --- | --- |",
    ];
    historyList.forEach((item, idx) => {
      const method = item.req?.method || "GET";
      const url = item.req?.url || "";
      const auth = item.includeAuth === false ? "제외" : "포함";
      const st = `${item.cmp?.baselineStatus ?? "-"} → ${item.cmp?.currentStatus ?? "-"}`;
      const sz = item.cmp?.sizeDeltaLabel || "0 B";
      const sum = String(item.cmp?.summaryText || "").replace(/\|/g, "\\|");
      lines.push(
        `| ${historyList.length - idx} | \`${method} ${url}\` | ${auth} | ${st} | ${sz} | ${sum} |`,
      );
    });
    return lines.join("\n");
  }

  function buildAiAnalysisPrompt({
    req,
    reqMeta,
    result,
    error,
    formattedBody,
    compareSummary,
    fallbackMethod = "GET",
    fallbackUrl = "",
    fallbackMode = "auto",
    fallbackAuth = "none",
    fallbackBodyType = "json",
  } = {}) {
    const safeReqHeaders = req ? apiHistorySafeHeaders(req.headers || {}) : {};
    const reqHeaderLines = Object.entries(safeReqHeaders)
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");

    const reqBodyFormatted = req?.body ? tryPrettyBody(req.body).pretty : "";
    const resText = error
      ? `요청 실패: ${error}`
      : String(formattedBody || result?.body || "");

    const sections = [
      "다음 API 요청과 응답 전체를 함께 분석해 주세요.",
      "- 오류/실패가 있다면 요청(메서드, URL, 쿼리, 헤더, 인증, 바디)과 응답(상태 코드, 헤더, 본문)을 대조해 정확한 원인과 수정 방법을 알려주세요.",
      "- 정상 응답이라면 요청 의도, 응답 데이터 구조 요약, 잠재적 개선 사항을 정리해 주세요.",
      "",
      "=== [요청 (Request)] ===",
      `Method & URL: ${req ? `${req.method} ${req.url}` : `${fallbackMethod} ${fallbackUrl}`}`,
      `Mode / Auth / BodyType: ${reqMeta?.mode || fallbackMode} / ${reqMeta?.authType || fallbackAuth} / ${reqMeta?.bodyType || fallbackBodyType}`,
    ];
    if (reqMeta?.query) {
      sections.push(`[Query Params]\n${reqMeta.query}`);
    }
    sections.push(
      `[Request Headers (민감 값 마스킹)]\n${reqHeaderLines || "(없음)"}`,
    );
    sections.push(
      `[Request Body]\n${reqBodyFormatted ? reqBodyFormatted.slice(0, 4000) : "(없음)"}`,
    );

    sections.push("", "=== [응답 (Response)] ===");
    if (result) {
      sections.push(
        `Status: HTTP ${result.status} ${result.statusText || ""} (${result.elapsed ?? 0}ms, ${result.via || "Direct"})`,
      );
      const safeResHeaders = apiHistorySafeHeaders(result.headers || {});
      Object.keys(safeResHeaders).forEach((k) => {
        if (/^set-cookie$/i.test(k)) safeResHeaders[k] = "***MASKED***";
      });
      const resHeaderLines = Object.entries(safeResHeaders)
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n");
      sections.push(
        `[Response Headers (민감 값 마스킹)]\n${resHeaderLines ? resHeaderLines.slice(0, 2000) : "(없음)"}`,
      );
      sections.push(
        `[Response Body]\n${resText ? resText.slice(0, 5000) : "(빈 응답 본문)"}`,
      );
    } else if (error) {
      sections.push("Status: 요청 실패 (네트워크/CORS/프록시 오류)");
      sections.push(`[Error]\n${error}`);
    } else if (resText.trim()) {
      sections.push(`[Response Body]\n${resText.slice(0, 5000)}`);
    } else {
      sections.push("(아직 전송하지 않음 — 요청 구성 자체를 검토해 주세요)");
    }

    if (compareSummary) {
      sections.push("", "=== [기준 응답과 비교 요약] ===", compareSummary);
    }
    return sections.join("\n");
  }

  function isLocalHostName(host) {
    const h = String(host || "").toLowerCase();
    return (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "::1" ||
      h.endsWith(".local") ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    );
  }

  function auditApiExchange(req, result) {
    const findings = [];
    const add = (severity, category, title, evidence, remediation, owasp) => {
      findings.push({
        severity,
        category,
        title,
        evidence,
        remediation,
        owasp,
      });
    };
    let parsedUrl = null;
    try {
      parsedUrl = new URL(req.url);
    } catch (_e) {
      // ignore invalid URL
    }
    const isHttps = parsedUrl?.protocol === "https:";
    const isHttp = parsedUrl?.protocol === "http:";
    const isLocal = isLocalHostName(parsedUrl?.hostname || "");

    if (isHttp) {
      if (isLocal) {
        add(
          "info",
          "전송 보안",
          "로컬/사설 HTTP 개발 환경 요청",
          `현재 요청 프로토콜이 HTTP(${parsedUrl.hostname})입니다.`,
          "운영 배포 시 HTTPS(TLS 1.2+) 및 HSTS를 반드시 적용하세요.",
          "A02:2021 Cryptographic Failures",
        );
      } else {
        add(
          "high",
          "전송 보안",
          "외부 호스트에 암호화되지 않은 HTTP 통신 사용",
          `평문 HTTP 요청: ${parsedUrl.hostname}`,
          "HTTPS로 전환하고 HTTP→HTTPS 리다이렉트를 적용하세요.",
          "A02:2021 Cryptographic Failures",
        );
      }
    }

    if (parsedUrl?.search) {
      const risky = [];
      const keyRe =
        /(^|[_\-.])(pass(word|wd)?|pwd|secret|token|access_?token|refresh_?token|api_?key|apikey|auth|session_?id|jsessionid)($|[_\-.])/i;
      parsedUrl.searchParams.forEach((_v, k) => {
        if (keyRe.test(k) && !risky.includes(k)) risky.push(k);
      });
      if (risky.length) {
        add(
          "high",
          "정보 노출",
          `URL 쿼리스트링에 민감 파라미터 포함 (${risky.join(", ")})`,
          "URL 파라미터는 서버 액세스 로그·브라우저 히스토리에 평문 기록될 수 있습니다.",
          "비밀번호·토큰·API 키는 POST Body 또는 Authorization 헤더로 전달하세요.",
          "A02:2021 Cryptographic Failures",
        );
      }
    }

    const respHdrs = {};
    Object.entries(result?.headers || {}).forEach(([k, v]) => {
      respHdrs[String(k || "").toLowerCase()] = String(v ?? "");
    });
    const ct = (respHdrs["content-type"] || "").toLowerCase();
    const isHtml = ct.includes("html");

    if (isHttps && !respHdrs["strict-transport-security"]) {
      add(
        "medium",
        "보안 헤더",
        "Strict-Transport-Security (HSTS) 헤더 누락",
        "HTTPS 응답에 HSTS 헤더가 설정되지 않았습니다.",
        "Strict-Transport-Security: max-age=31536000; includeSubDomains 헤더를 추가하세요.",
        "A05:2021 Security Misconfiguration",
      );
    }
    if (
      (respHdrs["x-content-type-options"] || "").toLowerCase() !== "nosniff"
    ) {
      add(
        "low",
        "보안 헤더",
        "X-Content-Type-Options: nosniff 헤더 누락",
        "브라우저 MIME 스니핑으로 인한 콘텐츠 해석 오류 위험이 있습니다.",
        "X-Content-Type-Options: nosniff 헤더를 모든 응답에 추가하세요.",
        "A05:2021 Security Misconfiguration",
      );
    }
    if (isHtml) {
      const csp = respHdrs["content-security-policy"] || "";
      if (!csp) {
        add(
          "medium",
          "보안 헤더",
          "Content-Security-Policy (CSP) 헤더 누락",
          "HTML 응답에 CSP 정책이 없습니다.",
          "default-src 'self' 기반 CSP 정책 적용을 권장합니다.",
          "A03:2021 Injection / XSS 방어",
        );
      } else if (
        csp.toLowerCase().includes("'unsafe-inline'") ||
        csp.toLowerCase().includes("'unsafe-eval'")
      ) {
        add(
          "medium",
          "보안 헤더",
          "CSP에 'unsafe-inline' 또는 'unsafe-eval' 포함",
          csp.slice(0, 140),
          "nonce 또는 hash 기반 CSP로 강화하세요.",
          "A03:2021 Injection / XSS 방어",
        );
      }
      if (
        !respHdrs["x-frame-options"] &&
        !csp.toLowerCase().includes("frame-ancestors")
      ) {
        add(
          "medium",
          "보안 헤더",
          "클릭재킹 방어 헤더(X-Frame-Options / frame-ancestors) 누락",
          "외부 사이트 iframe 삽입 공격에 노출될 수 있습니다.",
          "X-Frame-Options: SAMEORIGIN 또는 CSP frame-ancestors 'self'를 설정하세요.",
          "A05:2021 Security Misconfiguration",
        );
      }
    }

    const disclosed = [];
    ["server", "x-powered-by", "x-aspnet-version"].forEach((h) => {
      if (respHdrs[h] && (/\d+\.\d+/.test(respHdrs[h]) || h !== "server")) {
        disclosed.push(`${h}: ${respHdrs[h]}`);
      }
    });
    if (disclosed.length) {
      add(
        "low",
        "정보 노출",
        "서버/프레임워크 버전 정보 헤더 노출",
        disclosed.join(", "),
        "웹서버·프레임워크 설정에서 Server 버전 및 X-Powered-By 헤더를 제거하세요.",
        "A05:2021 Security Misconfiguration",
      );
    }

    const acao = respHdrs["access-control-allow-origin"] || "";
    const acac = (
      respHdrs["access-control-allow-credentials"] || ""
    ).toLowerCase();
    if (acao === "*" && acac === "true") {
      add(
        "high",
        "CORS 정책",
        "위험한 CORS 조합 (Allow-Origin: * + Allow-Credentials: true)",
        "모든 출처에서 인증 자격증명 요청이 허용되도록 잘못 설정되었습니다.",
        "Access-Control-Allow-Origin을 신뢰된 특정 도메인으로 제한하세요.",
        "A05:2021 Security Misconfiguration",
      );
    } else if (acao.toLowerCase() === "null") {
      add(
        "medium",
        "CORS 정책",
        "CORS에서 'null' 출처 허용",
        "Access-Control-Allow-Origin: null 설정이 감지되었습니다.",
        "명시적인 신뢰 도메인 화이트리스트만 허용하세요.",
        "A05:2021 Security Misconfiguration",
      );
    }

    // Passive Set-Cookie flag check (never stores raw cookie values)
    const rawCookie = respHdrs["set-cookie"] || "";
    if (rawCookie) {
      rawCookie
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .forEach((line) => {
          const parts = line.split(";").map((p) => p.trim());
          const cname = (parts[0] || "").split("=")[0].trim() || "cookie";
          const attrs = parts.slice(1).map((a) => a.toLowerCase());
          const hasHttpOnly = attrs.includes("httponly");
          const hasSecure = attrs.includes("secure");
          const hasSameSite = attrs.some((a) => a.startsWith("samesite="));
          const isSess = /(sess|auth|token|jwt|sid|csrf|login)/i.test(cname);
          if (!hasHttpOnly) {
            add(
              isSess ? "high" : "medium",
              "쿠키 보안",
              `쿠키 '${cname}'에 HttpOnly 속성 누락`,
              "XSS 발생 시 스크립트에서 쿠키에 접근할 수 있습니다.",
              `'${cname}' 쿠키에 HttpOnly 플래그를 추가하세요.`,
              "A07:2021 Identification and Authentication Failures",
            );
          }
          if (!hasSecure) {
            add(
              isHttps ? "high" : "info",
              "쿠키 보안",
              `쿠키 '${cname}'에 Secure 속성 누락`,
              isHttps
                ? "HTTPS 응답 쿠키에 Secure 플래그가 누락되었습니다."
                : "HTTPS 운영 배포 시 Secure 플래그가 필수입니다.",
              `'${cname}' 쿠키에 Secure 속성을 설정하세요.`,
              "A02:2021 Cryptographic Failures",
            );
          }
          if (!hasSameSite) {
            add(
              isSess ? "medium" : "low",
              "쿠키 보안",
              `쿠키 '${cname}'에 SameSite 속성 누락`,
              "CSRF 방어를 위해 SameSite 지정이 권장됩니다.",
              `'${cname}' 쿠키에 SameSite=Lax 또는 Strict를 지정하세요.`,
              "A01:2021 Broken Access Control",
            );
          }
        });
    }

    // Error / stack trace leakage check
    const bodyStr = String(result?.body || "").slice(0, 16000);
    const leakPatterns = [
      ["Python Traceback 노출", /Traceback \(most recent call last\):/i],
      [
        "Java/Spring 스택트레이스 노출",
        /\b(java\.lang\.\w+Exception|org\.springframework\.|at\s+[\w$.]+\([\w$]+\.java:\d+\))/,
      ],
      [
        "SQL 오류 메시지 노출",
        /(SQLSTATE\[\w+\]|You have an error in your SQL syntax|ORA-\d{4,5}:|PSQLException|MySqlException|sqlite3\.OperationalError)/i,
      ],
      [
        ".NET 예외 스택 노출",
        /(System\.\w+Exception:|Server Error in '\/' Application)/i,
      ],
      [
        "Node/Express 스택트레이스 노출",
        /at\s+\S+\s+\((?:\/|[A-Za-z]:\\)[^\n)]+\.(?:js|ts):\d+:\d+\)/,
      ],
    ];
    for (const [label, re] of leakPatterns) {
      if (re.test(bodyStr)) {
        add(
          "high",
          "정보 노출",
          label,
          `HTTP ${result.status} 응답 본문에 내부 스택트레이스/오류 상세가 노출되었습니다.`,
          "운영 환경에서 디버그 모드를 끄고 일반화된 오류 응답만 반환하세요.",
          "A05:2021 Security Misconfiguration",
        );
        break;
      }
    }

    const order = { high: 0, medium: 1, low: 2, info: 3 };
    const penalty = { high: 18, medium: 10, low: 4, info: 0 };
    findings.sort(
      (a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9),
    );
    const counts = { high: 0, medium: 0, low: 0, info: 0 };
    let score = 100;
    findings.forEach((f) => {
      counts[f.severity] = (counts[f.severity] || 0) + 1;
      score -= penalty[f.severity] || 0;
    });
    score = Math.max(0, Math.min(100, score));
    const grade =
      counts.high >= 2 || score < 50
        ? "F"
        : counts.high === 1 || score < 65
          ? "D"
          : score < 78
            ? "C"
            : score < 90
              ? "B"
              : "A";
    return { score, grade, counts, findings };
  }

  const exported = {
    MAX_QA_CANDIDATES,
    MIN_QA_INTERVAL_MS,
    DEFAULT_QA_INTERVAL_MS,
    QA_PARALLEL_CONCURRENCY,
    normalizeQaInterval,
    runQaTasks,
    parseCandidateValues,
    buildCandidateComparisonRequests,
    buildCompatibilityMatrixRequests,
    hasJsonKeyPath,
    parseExpectationSpecs,
    evaluateResponseExpectations,
    suggestExpectationSpecsFromResponse,
    suggestQaCandidateValues,
    tryPrettyBody,
    flattenJsonFields,
    formatSignedBytes,
    compareApiResponses,
    formatCompareHistoryMarkdown,
    buildAiAnalysisPrompt,
    isLocalHostName,
    auditApiExchange,
  };

  window.GoodEtcApiEngine = exported;
  window.GoodEtcApi = Object.assign(window.GoodEtcApi || {}, exported);
})();
