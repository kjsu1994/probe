"""Developer network inspector pure helpers, exporters, passive DOM audit script, and scanner bridges."""
from __future__ import annotations

import base64
import json
import time
from datetime import datetime, timezone
from typing import Any, Callable, Optional
from urllib.parse import parse_qsl, urlparse

try:
    from pylauncher.security_audit import (
        audit_http_entry,
        format_security_report_markdown,
        parse_set_cookie_flags,
        summarize_session_audit,
    )
except ImportError:
    from security_audit import (  # type: ignore
        audit_http_entry,
        format_security_report_markdown,
        parse_set_cookie_flags,
        summarize_session_audit,
    )

DOM_SECURITY_AUDIT_JS = r"""
(function () {
  try {
    const findings = [];
    const loc = window.location;
    const isHttps = loc.protocol === "https:";
    const isHttp = loc.protocol === "http:";
    const pageUrl = loc.href;

    function scanDoc(doc, docUrl) {
      if (!doc) return;
      // 1. Password inputs on cleartext HTTP
      if (isHttp) {
        const pwInputs = doc.querySelectorAll('input[type="password"]');
        if (pwInputs.length > 0) {
          findings.push({
            id: "dom_http_password_form",
            category: "전송 보안",
            severity: "high",
            title: "평문 HTTP 페이지에 비밀번호 입력 폼 존재 (" + pwInputs.length + "개)",
            evidence: "HTTP 환경(" + docUrl + ")에서 비밀번호 입력 필드가 평문 전송될 위험이 있습니다.",
            remediation: "로그인·회원가입·비밀번호 변경 페이지는 반드시 HTTPS로 제공하세요.",
            owasp: "A02:2021 Cryptographic Failures",
            url: docUrl
          });
        }
      }
      // 2. Mixed Content on HTTPS pages
      if (isHttps) {
        const mixed = [];
        doc.querySelectorAll("script[src], img[src], iframe[src], link[href], form[action]").forEach(function (el) {
          const attr = el.getAttribute("src") || el.getAttribute("href") || el.getAttribute("action") || "";
          if (/^http:\/\//i.test(attr.trim())) {
            mixed.push(el.tagName.toLowerCase() + ": " + attr.trim().slice(0, 90));
          }
        });
        if (mixed.length > 0) {
          findings.push({
            id: "dom_mixed_content",
            category: "전송 보안",
            severity: "high",
            title: "HTTPS 페이지 내 HTTP 리소스 혼용 (Mixed Content " + mixed.length + "건)",
            evidence: mixed.slice(0, 3).join(", "),
            remediation: "모든 외부 스크립트·이미지·iframe·form 주소를 HTTPS로 통일하고 CSP upgrade-insecure-requests를 적용하세요.",
            owasp: "A02:2021 Cryptographic Failures",
            url: docUrl
          });
        }
      }
      // 3. target="_blank" without rel="noopener"
      let unsafeBlank = 0;
      doc.querySelectorAll('a[target="_blank"]').forEach(function (a) {
        const rel = (a.getAttribute("rel") || "").toLowerCase();
        if (!rel.includes("noopener") && !rel.includes("noreferrer")) {
          unsafeBlank += 1;
        }
      });
      if (unsafeBlank > 0) {
        findings.push({
          id: "dom_target_blank_noopener",
          category: "DOM 위생",
          severity: "low",
          title: 'target="_blank" 링크에 rel="noopener noreferrer" 누락 (' + unsafeBlank + "개)",
          evidence: "구형 브라우저 환경에서 역탭내빙(Reverse Tabnabbing) 위험이 있을 수 있습니다.",
          remediation: '새 탭으로 열리는 외부 링크에 rel="noopener noreferrer" 속성을 추가하세요.',
          owasp: "A05:2021 Security Misconfiguration",
          url: docUrl
        });
      }
      // 4. External scripts without SRI integrity
      let noSri = 0;
      doc.querySelectorAll("script[src]").forEach(function (s) {
        const src = (s.getAttribute("src") || "").trim();
        if (/^https?:\/\//i.test(src) && !src.startsWith(loc.origin) && !s.getAttribute("integrity")) {
          noSri += 1;
        }
      });
      if (noSri > 0) {
        findings.push({
          id: "dom_external_script_no_sri",
          category: "DOM 위생",
          severity: "info",
          title: "외부 CDN 스크립트에 SRI(integrity) 속성 미적용 (" + noSri + "개)",
          evidence: "외부 도메인 스크립트가 변조될 경우를 대비한 무결성 검증(Subresource Integrity)이 없습니다.",
          remediation: "고정 버전 CDN 스크립트에는 integrity 및 crossorigin 속성을 추가하는 것을 권장합니다.",
          owasp: "A08:2021 Software and Data Integrity Failures",
          url: docUrl
        });
      }
    }

    scanDoc(document, pageUrl);
    document.querySelectorAll("iframe").forEach(function (fr) {
      try {
        if (fr.contentDocument) scanDoc(fr.contentDocument, fr.src || pageUrl);
      } catch (_e) {}
    });

    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage(JSON.stringify({
        type: "goodetc:dom-security-result",
        url: pageUrl,
        findings: findings
      }));
    }
  } catch (_e) {}
})();
"""

# =========================================================================
# Developer Network Inspector Helpers (100% Local HTTP/HTTPS, Zero Deps)
# =========================================================================

SENSITIVE_HEADER_KEYS = {
    "cookie",
    "set-cookie",
    "authorization",
    "proxy-authorization",
    "x-api-key",
    "x-auth-token",
    "x-access-token",
}
STATIC_ASSET_EXTS = (
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
    ".ico",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
    ".css",
    ".map",
    ".mp4",
    ".webm",
    ".mp3",
)


def sanitize_headers_for_export(
    headers: dict[str, Any] | None, *, mask_sensitive: bool = True
) -> dict[str, str]:
    """Normalize headers and optionally mask sensitive auth/session headers."""
    if not isinstance(headers, dict):
        return {}
    clean: dict[str, str] = {}
    for k, v in headers.items():
        key = str(k or "").strip()
        if not key or key.startswith(":"):
            continue
        low = key.lower()
        if mask_sensitive and low in ("cookie", "set-cookie"):
            clean[key] = "{{cookie}}"
        elif mask_sensitive and (
            low in SENSITIVE_HEADER_KEYS or "token" in low or "secret" in low
        ):
            clean[key] = "{{auth_token}}"
        else:
            clean[key] = str(v if v is not None else "")
    return clean


def is_relevant_dev_request(
    url: str, resource_type: str = "", mime_type: str = ""
) -> bool:
    """Filter out noisy static image/font/CSS requests for API/XHR view."""
    raw = (url or "").strip()
    if not raw.startswith(("http://", "https://")):
        return False
    rt = (resource_type or "").lower()
    if rt in ("xhr", "fetch", "document"):
        return True
    mt = (mime_type or "").lower()
    if any(t in mt for t in ("json", "xml", "form-urlencoded", "graphql")):
        return True
    try:
        path_lower = (urlparse(raw).path or "").lower()
        if any(path_lower.endswith(ext) for ext in STATIC_ASSET_EXTS):
            return False
    except Exception:
        pass
    return rt in ("", "other")


def pretty_format_body(text: str) -> str:
    """Pretty-print JSON bodies; return raw text otherwise."""
    raw = (text or "").strip()
    if not raw:
        return ""
    if raw.startswith(("{", "[")):
        try:
            return json.dumps(json.loads(raw), ensure_ascii=False, indent=2)
        except Exception:
            pass
    return raw


_TEXTUAL_MIME_MARKERS = (
    "json",
    "text/",
    "xml",
    "javascript",
    "ecmascript",
    "html",
    "x-www-form-urlencoded",
    "graphql",
    "csv",
    "yaml",
)


def is_textual_mime(mime_type: str) -> bool:
    mt = str(mime_type or "").lower()
    if not mt:
        return False
    return any(marker in mt for marker in _TEXTUAL_MIME_MARKERS)


def decode_cdp_response_body(
    body_str: str,
    base64_encoded: bool,
    mime_type: str = "",
    max_chars: int = 80000,
) -> str:
    """Decode CDP Network.getResponseBody result safely for textual & binary payloads."""
    raw = str(body_str or "")
    if not raw:
        return ""
    if base64_encoded:
        if is_textual_mime(mime_type) or not mime_type:
            try:
                decoded_bytes = base64.b64decode(raw)
                decoded_text = decoded_bytes.decode("utf-8")
                if "\x00" not in decoded_text:
                    if len(decoded_text) > max_chars:
                        return decoded_text[:max_chars] + "\n... (80KB 초과 생략)"
                    return decoded_text
            except Exception:
                pass
        return "(바이너리 Base64 응답)"
    if len(raw) > max_chars:
        return raw[:max_chars] + "\n... (80KB 초과 생략)"
    return raw


def format_byte_size(byte_count: int) -> str:
    n = max(0, int(byte_count or 0))
    if n <= 0:
        return "-"
    if n < 1024:
        return f"{n}B"
    if n < 1024 * 1024:
        return f"{n / 1024:.1f}KB"
    return f"{n / (1024 * 1024):.2f}MB"


def format_latency_ms(elapsed_ms: int) -> str:
    ms = max(0, int(elapsed_ms or 0))
    if ms <= 0:
        return "-"
    if ms < 1000:
        return f"{ms}ms"
    return f"{ms / 1000:.2f}s"


def serialize_inspector_entry(
    entry: dict[str, Any], *, mask_sensitive: bool = True
) -> dict[str, Any]:
    """Serialize a captured request entry with per-revision caching to avoid UI-thread stalls."""
    rev = entry.get("_rev")
    cache = entry.get("_ser_cache")
    if (
        rev is not None
        and isinstance(cache, tuple)
        and len(cache) == 3
        and cache[0] == rev
        and cache[1] == bool(mask_sensitive)
        and isinstance(cache[2], dict)
    ):
        return cache[2]

    audit_cache = entry.get("_audit_cache")
    if (
        rev is not None
        and isinstance(audit_cache, tuple)
        and len(audit_cache) == 2
        and audit_cache[0] == rev
        and isinstance(audit_cache[1], dict)
    ):
        sec_res = audit_cache[1]
    else:
        sec_res = audit_http_entry(entry)
        if rev is not None:
            entry["_audit_cache"] = (rev, sec_res)

    url_str = str(entry.get("url") or "")
    parsed = urlparse(url_str)
    elapsed_ms = max(0, int(entry.get("elapsed_ms") or 0))
    resp_bytes = max(0, int(entry.get("response_bytes") or 0))
    if not resp_bytes and entry.get("response_body"):
        resp_bytes = len(str(entry.get("response_body") or "").encode("utf-8", errors="ignore"))
    serialized = {
        "request_id": str(entry.get("request_id") or ""),
        "method": str(entry.get("method") or "GET"),
        "url": url_str,
        "page_url": str(entry.get("page_url") or ""),
        "status": int(entry.get("status") or 0),
        "failed": bool(entry.get("failed")),
        "error_text": str(entry.get("error_text") or ""),
        "loading_finished": bool(entry.get("loading_finished")),
        "elapsed_ms": elapsed_ms,
        "response_bytes": resp_bytes,
        "latency_label": format_latency_ms(elapsed_ms),
        "size_label": format_byte_size(resp_bytes),
        "mime_type": str(entry.get("mime_type") or ""),
        "ts": str(entry.get("ts") or ""),
        "action_id": str(entry.get("action_id") or "init"),
        "action_label": str(entry.get("action_label") or "초기 페이지 로드"),
        "action_ts": str(entry.get("action_ts") or ""),
        "is_api": is_relevant_dev_request(
            url_str,
            str(entry.get("resource_type") or ""),
            str(entry.get("mime_type") or ""),
        ),
        "query_pairs": list(parse_qsl(parsed.query, keep_blank_values=True)),
        "request_headers": sanitize_headers_for_export(
            entry.get("request_headers"), mask_sensitive=mask_sensitive
        ),
        "response_headers": sanitize_headers_for_export(
            entry.get("response_headers"), mask_sensitive=mask_sensitive
        ),
        "request_body": pretty_format_body(str(entry.get("request_body") or "")),
        "response_body": pretty_format_body(str(entry.get("response_body") or "")),
        "curl": build_curl_command(entry, mask_sensitive=mask_sensitive),
        "full_text": format_request_detail_text(entry, mask_sensitive=mask_sensitive),
        "security": sec_res,
    }
    if rev is not None:
        entry["_ser_cache"] = (rev, bool(mask_sensitive), serialized)
    return serialized


def format_request_detail_text(
    entry: dict[str, Any], *, mask_sensitive: bool = True
) -> str:
    """Build a complete, selectable, copy-ready text summary of a captured request."""
    method = str(entry.get("method") or "GET").upper()
    status = entry.get("status")
    if status:
        status_str = str(status)
    elif entry.get("failed"):
        err_txt = str(entry.get("error_text") or "네트워크 오류")
        status_str = f"실패 ({err_txt})"
    else:
        status_str = "대기 중"
    url = str(entry.get("url") or "")
    page_url = str(entry.get("page_url") or "")
    ts = str(entry.get("ts") or "")
    mime = str(entry.get("mime_type") or "")
    parsed = urlparse(url)
    query_pairs = parse_qsl(parsed.query, keep_blank_values=True)
    req_headers = sanitize_headers_for_export(
        entry.get("request_headers"), mask_sensitive=mask_sensitive
    )
    resp_headers = sanitize_headers_for_export(
        entry.get("response_headers"), mask_sensitive=mask_sensitive
    )
    req_body = pretty_format_body(str(entry.get("request_body") or ""))
    resp_body = pretty_format_body(str(entry.get("response_body") or ""))

    lines = [
        f"=== 요청 요약 ===",
        f"Method   : {method}",
        f"Status   : {status_str}",
        f"URL      : {url}",
    ]
    if page_url:
        lines.append(f"Page URL : {page_url}")
    if ts:
        lines.append(f"Time     : {ts}")
    elapsed_ms = int(entry.get("elapsed_ms") or 0)
    resp_bytes = int(entry.get("response_bytes") or 0)
    if elapsed_ms > 0:
        lines.append(f"Latency  : {format_latency_ms(elapsed_ms)} ({elapsed_ms}ms)")
    if resp_bytes > 0:
        lines.append(f"Size     : {format_byte_size(resp_bytes)} ({resp_bytes} bytes)")
    if mime:
        lines.append(f"MIME     : {mime}")
    if query_pairs:
        lines.append("")
        lines.append("=== Query Parameters ===")
        for k, v in query_pairs:
            lines.append(f"{k} = {v}")
    lines.append("")
    hdr_tag = "민감 헤더 보호됨" if mask_sensitive else "원본 표시 중"
    lines.append(f"=== Request Headers ({hdr_tag}) ===")
    if req_headers:
        for k, v in req_headers.items():
            lines.append(f"{k}: {v}")
    else:
        lines.append("(없음)")

    if req_body:
        lines.append("")
        lines.append("=== Request Body ===")
        lines.append(req_body)

    lines.append("")
    lines.append("=== Response Headers ===")
    if resp_headers:
        for k, v in resp_headers.items():
            lines.append(f"{k}: {v}")
    else:
        lines.append("(없음)")

    lines.append("")
    lines.append("=== Response Body ===")
    lines.append(resp_body if resp_body else "(응답 본문 없음 또는 바이너리)")
    return "\r\n".join(lines)


def build_curl_command(
    entry: dict[str, Any], *, mask_sensitive: bool = True
) -> str:
    """Generate a standard cURL command compatible with terminal, Postman, Insomnia, etc."""
    method = str(entry.get("method") or "GET").upper()
    url = str(entry.get("url") or "")
    headers = sanitize_headers_for_export(
        entry.get("request_headers"), mask_sensitive=mask_sensitive
    )
    body = str(entry.get("request_body") or "")

    def _q(s: str) -> str:
        return "'" + s.replace("'", "'\\''") + "'"

    parts = ["curl", "-X", method, _q(url)]
    skip_curl = {"content-length", "host", "connection", "accept-encoding"}
    for k, v in headers.items():
        if k.lower() in skip_curl:
            continue
        parts.extend(["-H", _q(f"{k}: {v}")])
    if body:
        parts.extend(["--data-raw", _q(body)])
    return " ".join(parts)


def build_postman_collection_v21(
    entries: list[dict[str, Any]],
    name: str = "Good ETC Network Capture",
    *,
    mask_sensitive: bool = True,
) -> dict[str, Any]:
    """Export captured requests as a standard Postman Collection v2.1 JSON dict.
    Groups requests into folders by action_label when scenario steps are present.
    """
    def _build_item(idx: int, entry: dict[str, Any]) -> Optional[dict[str, Any]]:
        method = str(entry.get("method") or "GET").upper()
        url = str(entry.get("url") or "")
        if not url.startswith(("http://", "https://")):
            return None
        parsed = urlparse(url)
        host_parts = [p for p in (parsed.hostname or "").split(".") if p]
        path_parts = [p for p in (parsed.path or "").split("/") if p]
        query_list = [
            {"key": k, "value": v}
            for k, v in parse_qsl(parsed.query, keep_blank_values=True)
        ]
        url_obj: dict[str, Any] = {
            "raw": url,
            "protocol": parsed.scheme,
            "host": host_parts,
            "path": path_parts,
        }
        if parsed.port:
            url_obj["port"] = str(parsed.port)
        if query_list:
            url_obj["query"] = query_list

        headers = sanitize_headers_for_export(
            entry.get("request_headers"), mask_sensitive=mask_sensitive
        )
        header_list = [
            {"key": k, "value": v, "type": "text"}
            for k, v in headers.items()
            if k.lower() not in ("content-length", "host")
        ]
        req_obj: dict[str, Any] = {
            "method": method,
            "header": header_list,
            "url": url_obj,
        }
        body = str(entry.get("request_body") or "")
        if body:
            ct = next(
                (v.lower() for k, v in headers.items() if k.lower() == "content-type"),
                "",
            )
            if "application/x-www-form-urlencoded" in ct:
                req_obj["body"] = {
                    "mode": "urlencoded",
                    "urlencoded": [
                        {"key": k, "value": v, "type": "text"}
                        for k, v in parse_qsl(body, keep_blank_values=True)
                    ],
                }
            else:
                req_obj["body"] = {
                    "mode": "raw",
                    "raw": body,
                    "options": {
                        "raw": {
                            "language": "json"
                            if "json" in ct or body.strip().startswith(("{", "["))
                            else "text"
                        }
                    },
                }

        short_path = parsed.path or "/"
        return {"name": f"{idx}. [{method}] {short_path}", "request": req_obj}

    has_actions = any(str(e.get("action_label") or "").strip() for e in entries)
    if not has_actions:
        flat_items = [
            it for idx, e in enumerate(entries, 1) if (it := _build_item(idx, e)) is not None
        ]
        return {
            "info": {
                "name": name,
                "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
            },
            "item": flat_items,
        }

    folders: list[dict[str, Any]] = []
    by_key: dict[str, dict[str, Any]] = {}
    for e in entries:
        key = str(e.get("action_id") or "init")
        label = str(e.get("action_label") or "초기 페이지 로드").strip()
        if key not in by_key:
            folder = {"name": f"{len(folders) + 1}. {label}", "item": []}
            by_key[key] = folder
            folders.append(folder)
        it = _build_item(len(by_key[key]["item"]) + 1, e)
        if it is not None:
            by_key[key]["item"].append(it)

    return {
        "info": {
            "name": name,
            "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        },
        "item": [f for f in folders if f["item"]],
    }


def build_multi_curl_script(
    entries: list[dict[str, Any]], *, mask_sensitive: bool = True
) -> str:
    """Build a multi-step commented cURL script grouped by scenario action steps."""
    lines = ["# Good ETC Scenario cURL Script", ""]
    last_key: Optional[str] = None
    step_no = 0
    for entry in entries:
        key = str(entry.get("action_id") or "init")
        if key != last_key:
            step_no += 1
            label = str(entry.get("action_label") or "초기 페이지 로드")
            lines.append(f"# === Step {step_no}: {label} ===")
            last_key = key
        lines.append(build_curl_command(entry, mask_sensitive=mask_sensitive))
        lines.append("")
    return "\n".join(lines).strip()


def build_har_v12(
    entries: list[dict[str, Any]],
    *,
    page_url: str = "",
    mask_sensitive: bool = True,
) -> dict[str, Any]:
    """Export captured HTTP entries as standard HAR 1.2 JSON (compatible with Chrome DevTools/Charles/Postman)."""
    now_iso = datetime.now(timezone.utc).isoformat()
    har_entries: list[dict[str, Any]] = []

    for ent in entries:
        url = str(ent.get("url") or "").strip()
        if not url.startswith(("http://", "https://")):
            continue
        method = str(ent.get("method") or "GET").upper()
        status = int(ent.get("status") or 0)
        elapsed_ms = max(0, int(ent.get("elapsed_ms") or 0))
        started_iso = str(ent.get("ts_iso") or "").strip() or now_iso
        parsed = urlparse(url)
        query_string = [
            {"name": k, "value": v}
            for k, v in parse_qsl(parsed.query, keep_blank_values=True)
        ]
        req_hdrs = sanitize_headers_for_export(
            ent.get("request_headers"), mask_sensitive=mask_sensitive
        )
        resp_hdrs = sanitize_headers_for_export(
            ent.get("response_headers"), mask_sensitive=mask_sensitive
        )
        req_body = str(ent.get("request_body") or "")
        resp_body = str(ent.get("response_body") or "")
        resp_bytes = max(
            int(ent.get("response_bytes") or 0),
            len(resp_body.encode("utf-8", errors="ignore")) if resp_body else 0,
        )
        req_ct = next(
            (v for k, v in req_hdrs.items() if k.lower() == "content-type"),
            "application/octet-stream",
        )
        mime = str(ent.get("mime_type") or "").strip() or next(
            (v for k, v in resp_hdrs.items() if k.lower() == "content-type"),
            "text/plain",
        )

        req_obj: dict[str, Any] = {
            "method": method,
            "url": url,
            "httpVersion": "HTTP/1.1",
            "cookies": [],
            "headers": [{"name": k, "value": v} for k, v in req_hdrs.items()],
            "queryString": query_string,
            "headersSize": -1,
            "bodySize": len(req_body.encode("utf-8", errors="ignore")) if req_body else 0,
        }
        if req_body:
            req_obj["postData"] = {
                "mimeType": req_ct,
                "text": req_body,
            }

        resp_obj: dict[str, Any] = {
            "status": status,
            "statusText": str(ent.get("error_text") or ("OK" if 200 <= status < 400 else "")),
            "httpVersion": "HTTP/1.1",
            "cookies": [],
            "headers": [{"name": k, "value": v} for k, v in resp_hdrs.items()],
            "content": {
                "size": resp_bytes,
                "mimeType": mime,
                "text": resp_body,
            },
            "redirectURL": "",
            "headersSize": -1,
            "bodySize": resp_bytes,
        }

        har_entries.append(
            {
                "pageref": "page_1",
                "startedDateTime": started_iso,
                "time": elapsed_ms,
                "request": req_obj,
                "response": resp_obj,
                "cache": {},
                "timings": {
                    "send": 0,
                    "wait": elapsed_ms,
                    "receive": 0,
                },
                "comment": str(ent.get("action_label") or ""),
            }
        )

    return {
        "log": {
            "version": "1.2",
            "creator": {"name": "Good ETC Scenario & API Inspector", "version": "2.0"},
            "pages": [
                {
                    "startedDateTime": har_entries[0]["startedDateTime"] if har_entries else now_iso,
                    "id": "page_1",
                    "title": page_url or "Good ETC Capture",
                    "pageTimings": {"onContentLoad": -1, "onLoad": -1},
                }
            ],
            "entries": har_entries,
        }
    }


def build_scenario_snapshot(
    entries: list[dict[str, Any]],
    actions: list[dict[str, Any]],
    ws_frames: list[dict[str, Any]] | None = None,
    *,
    page_url: str = "",
    mask_sensitive: bool = True,
) -> dict[str, Any]:
    """Serialize a portable, reloadable Good ETC scenario snapshot JSON."""
    clean_entries: list[dict[str, Any]] = []
    for ent in entries:
        clean_entries.append(
            {
                "request_id": str(ent.get("request_id") or ""),
                "method": str(ent.get("method") or "GET").upper(),
                "url": str(ent.get("url") or ""),
                "page_url": str(ent.get("page_url") or page_url),
                "resource_type": str(ent.get("resource_type") or ""),
                "status": int(ent.get("status") or 0),
                "failed": bool(ent.get("failed")),
                "error_text": str(ent.get("error_text") or ""),
                "loading_finished": True,
                "elapsed_ms": int(ent.get("elapsed_ms") or 0),
                "response_bytes": int(ent.get("response_bytes") or 0),
                "mime_type": str(ent.get("mime_type") or ""),
                "request_headers": sanitize_headers_for_export(
                    ent.get("request_headers"), mask_sensitive=mask_sensitive
                ),
                "response_headers": sanitize_headers_for_export(
                    ent.get("response_headers"), mask_sensitive=mask_sensitive
                ),
                "request_body": str(ent.get("request_body") or ""),
                "response_body": str(ent.get("response_body") or ""),
                "body_loaded": True,
                "ts": str(ent.get("ts") or ""),
                "ts_iso": str(ent.get("ts_iso") or ""),
                "action_id": str(ent.get("action_id") or "init"),
                "action_label": str(ent.get("action_label") or "초기 페이지 로드"),
                "action_ts": str(ent.get("action_ts") or ""),
            }
        )
    return {
        "schema": "goodetc.inspector.snapshot.v1",
        "exported_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "page_url": page_url,
        "masked": mask_sensitive,
        "actions": list(actions or []),
        "requests": clean_entries,
        "ws_frames": list(ws_frames or []),
    }


def build_api_spec_markdown(
    entries: list[dict[str, Any]], *, mask_sensitive: bool = True
) -> str:
    """Build a concise Markdown API specification grouped by user action steps."""
    lines = ["# Good ETC API 시나리오 명세", ""]
    last_key: Optional[str] = None
    step_no = 0
    for entry in entries:
        key = str(entry.get("action_id") or "init")
        if key != last_key:
            step_no += 1
            label = str(entry.get("action_label") or "초기 페이지 로드")
            lines.append(f"## Step {step_no}. {label}")
            lines.append("")
            last_key = key
        method = str(entry.get("method") or "GET").upper()
        url = str(entry.get("url") or "")
        status = entry.get("status") or "-"
        lines.append(f"### `{method}` `{url}` (HTTP {status})")
        req_body = pretty_format_body(str(entry.get("request_body") or ""))
        if req_body:
            lines.append("- **Request Body**:")
            lines.append("```json")
            lines.append(req_body[:2000])
            lines.append("```")
        resp_body = pretty_format_body(str(entry.get("response_body") or ""))
        if resp_body:
            lines.append("- **Response Preview**:")
            lines.append("```json")
            lines.append(resp_body[:2000])
            lines.append("```")
        lines.append("")
    return "\n".join(lines).strip()


def build_har_v12(
    entries: list[dict[str, Any]],
    *,
    page_url: str = "",
    mask_sensitive: bool = True,
) -> dict[str, Any]:
    """Export captured HTTP entries as standard HAR 1.2 JSON (compatible with Chrome DevTools/Charles/Postman)."""
    now_iso = datetime.now(timezone.utc).isoformat()
    har_entries: list[dict[str, Any]] = []

    for ent in entries:
        url = str(ent.get("url") or "").strip()
        if not url.startswith(("http://", "https://")):
            continue
        method = str(ent.get("method") or "GET").upper()
        status = int(ent.get("status") or 0)
        elapsed_ms = max(0, int(ent.get("elapsed_ms") or 0))
        started_iso = str(ent.get("ts_iso") or "").strip() or now_iso
        parsed = urlparse(url)
        query_string = [
            {"name": k, "value": v}
            for k, v in parse_qsl(parsed.query, keep_blank_values=True)
        ]
        req_hdrs = sanitize_headers_for_export(
            ent.get("request_headers"), mask_sensitive=mask_sensitive
        )
        resp_hdrs = sanitize_headers_for_export(
            ent.get("response_headers"), mask_sensitive=mask_sensitive
        )
        req_body = str(ent.get("request_body") or "")
        resp_body = str(ent.get("response_body") or "")
        resp_bytes = max(
            int(ent.get("response_bytes") or 0),
            len(resp_body.encode("utf-8", errors="ignore")) if resp_body else 0,
        )
        req_ct = next(
            (v for k, v in req_hdrs.items() if k.lower() == "content-type"),
            "application/octet-stream",
        )
        mime = str(ent.get("mime_type") or "").strip() or next(
            (v for k, v in resp_hdrs.items() if k.lower() == "content-type"),
            "text/plain",
        )

        req_obj: dict[str, Any] = {
            "method": method,
            "url": url,
            "httpVersion": "HTTP/1.1",
            "cookies": [],
            "headers": [{"name": k, "value": v} for k, v in req_hdrs.items()],
            "queryString": query_string,
            "headersSize": -1,
            "bodySize": len(req_body.encode("utf-8", errors="ignore")) if req_body else 0,
        }
        if req_body:
            req_obj["postData"] = {
                "mimeType": req_ct,
                "text": req_body,
            }

        resp_obj: dict[str, Any] = {
            "status": status,
            "statusText": str(ent.get("error_text") or ("OK" if 200 <= status < 400 else "")),
            "httpVersion": "HTTP/1.1",
            "cookies": [],
            "headers": [{"name": k, "value": v} for k, v in resp_hdrs.items()],
            "content": {
                "size": resp_bytes,
                "mimeType": mime,
                "text": resp_body,
            },
            "redirectURL": "",
            "headersSize": -1,
            "bodySize": resp_bytes,
        }

        har_entries.append(
            {
                "pageref": "page_1",
                "startedDateTime": started_iso,
                "time": elapsed_ms,
                "request": req_obj,
                "response": resp_obj,
                "cache": {},
                "timings": {
                    "send": 0,
                    "wait": elapsed_ms,
                    "receive": 0,
                },
                "comment": str(ent.get("action_label") or ""),
            }
        )

    return {
        "log": {
            "version": "1.2",
            "creator": {"name": "Good ETC Scenario & API Inspector", "version": "2.0"},
            "pages": [
                {
                    "startedDateTime": har_entries[0]["startedDateTime"] if har_entries else now_iso,
                    "id": "page_1",
                    "title": page_url or "Good ETC Capture",
                    "pageTimings": {"onContentLoad": -1, "onLoad": -1},
                }
            ],
            "entries": har_entries,
        }
    }


def build_scenario_snapshot(
    entries: list[dict[str, Any]],
    actions: list[dict[str, Any]],
    ws_frames: list[dict[str, Any]] | None = None,
    *,
    page_url: str = "",
    mask_sensitive: bool = True,
) -> dict[str, Any]:
    """Serialize a portable, reloadable Good ETC scenario snapshot JSON."""
    clean_entries: list[dict[str, Any]] = []
    for ent in entries:
        clean_entries.append(
            {
                "request_id": str(ent.get("request_id") or ""),
                "method": str(ent.get("method") or "GET").upper(),
                "url": str(ent.get("url") or ""),
                "page_url": str(ent.get("page_url") or page_url),
                "resource_type": str(ent.get("resource_type") or ""),
                "status": int(ent.get("status") or 0),
                "failed": bool(ent.get("failed")),
                "error_text": str(ent.get("error_text") or ""),
                "loading_finished": True,
                "elapsed_ms": int(ent.get("elapsed_ms") or 0),
                "response_bytes": int(ent.get("response_bytes") or 0),
                "mime_type": str(ent.get("mime_type") or ""),
                "request_headers": sanitize_headers_for_export(
                    ent.get("request_headers"), mask_sensitive=mask_sensitive
                ),
                "response_headers": sanitize_headers_for_export(
                    ent.get("response_headers"), mask_sensitive=mask_sensitive
                ),
                "request_body": str(ent.get("request_body") or ""),
                "response_body": str(ent.get("response_body") or ""),
                "body_loaded": True,
                "ts": str(ent.get("ts") or ""),
                "ts_iso": str(ent.get("ts_iso") or ""),
                "action_id": str(ent.get("action_id") or "init"),
                "action_label": str(ent.get("action_label") or "초기 페이지 로드"),
                "action_ts": str(ent.get("action_ts") or ""),
            }
        )
    return {
        "schema": "goodetc.inspector.snapshot.v1",
        "exported_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "page_url": page_url,
        "masked": mask_sensitive,
        "actions": list(actions or []),
        "requests": clean_entries,
        "ws_frames": list(ws_frames or []),
    }


ACTION_TRACKER_JS = r"""
(() => {
  function describeEl(el) {
    if (!el) return '';
    const txt = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || el.id || '').trim();
    return txt.replace(/\s+/g, ' ').slice(0, 36);
  }

  function postAction(kind, el) {
    try {
      const label = describeEl(el) || (el && el.tagName ? el.tagName.toLowerCase() : 'element');
      if (window.chrome && window.chrome.webview && window.chrome.webview.postMessage) {
        window.chrome.webview.postMessage(JSON.stringify({
          type: 'goodetc:dev-action',
          label: `${kind} "${label}"`,
          page_url: window.location.href,
          ts: new Date().toTimeString().slice(0, 8),
        }));
      }
    } catch (_e) {}
  }

  function attachDoc(doc, win) {
    if (!doc || doc.__GOOD_ETC_ACTION_BOUND__) return;
    doc.__GOOD_ETC_ACTION_BOUND__ = true;

    doc.addEventListener('click', (ev) => {
      const raw = ev.target && ev.target.nodeType === 1 ? ev.target : (ev.target && ev.target.parentElement);
      if (!raw) return;
      let target = raw.closest
        ? raw.closest('button, a, input[type="submit"], input[type="button"], [role="button"], [role="tab"], [role="menuitem"], [ng-click], [onclick], label')
        : null;
      if (!target) {
        // Also capture modern SPA clickable div/span/li elements (cursor: pointer)
        let cur = raw;
        for (let d = 0; d < 4 && cur && cur !== doc.body; d += 1) {
          try {
            const cs = win.getComputedStyle(cur);
            if (cs && cs.cursor === 'pointer') {
              target = cur;
              break;
            }
          } catch (_e) {}
          cur = cur.parentElement;
        }
      }
      if (target) postAction('🖱 클릭:', target);
    }, true);

    doc.addEventListener('submit', (ev) => {
      postAction('⌨ 폼 제출:', ev.target);
    }, true);

    // Attach to same-origin iframes (e.g. groupware / ERP)
    try {
      doc.querySelectorAll('iframe, frame').forEach((fr) => {
        try {
          if (fr.contentDocument && fr.contentWindow) {
            attachDoc(fr.contentDocument, fr.contentWindow);
          }
        } catch (_e) {}
      });
    } catch (_e) {}
  }

  attachDoc(document, window);
})();
"""

try:
    from pylauncher.activeauto.target_crawler import CrawlConfig, TargetCrawler
    from pylauncher.activeauto.auto_scanner import (
        ActiveProbeConfig,
        SurfaceAuditConfig,
        SurfaceAuditOrchestrator,
    )
except ImportError:
    from activeauto.target_crawler import CrawlConfig, TargetCrawler  # type: ignore
    from activeauto.auto_scanner import (  # type: ignore
        ActiveProbeConfig,
        SurfaceAuditConfig,
        SurfaceAuditOrchestrator,
    )


def handle_crawl_request(
        payload: dict,
        *,
        cancel_flag: Optional[Callable[[], bool]] = None,
        on_progress: Optional[Callable[[str, int, str], None]] = None,
) -> dict:
    config = CrawlConfig(
        start_url=payload["target_url"],
        max_pages=int(payload.get("max_pages", 30)),
        max_depth=int(payload.get("max_depth", 2)),
        delay_ms=int(payload.get("delay_ms", 100)),
        headers=payload.get("headers") or {},
        probe_openapi=bool(payload.get("probe_openapi", True)),
        verify_ssl=bool(payload.get("verify_ssl", True)),
    )
    crawler = TargetCrawler(config, cancel_flag=cancel_flag)
    return crawler.run(on_progress=on_progress)


def handle_auto_audit_request(
        payload: dict,
        *,
        cancel_flag: Optional[Callable[[], bool]] = None,
        on_progress: Optional[Callable[[str, int, str], None]] = None,
) -> dict:
    """auto_scanner.SurfaceAuditOrchestrator 실행 브리지 (Discovery + Passive + Active)."""
    surface_cfg = SurfaceAuditConfig(
        target_url=payload["target_url"],
        max_pages=max(1, min(100, int(payload.get("max_pages", 25)))),
        max_depth=max(1, min(5, int(payload.get("max_depth", 2)))),
        delay_ms=max(0, min(2000, int(payload.get("delay_ms", 100)))),
        probe_openapi=bool(payload.get("probe_openapi", True)),
        verify_ssl=bool(payload.get("verify_ssl", True)),
        headers=payload.get("headers") or {},
    )
    active_cfg = ActiveProbeConfig(
        enabled=bool(payload.get("active_probe", True)),
        timeout=float(payload.get("probe_timeout", 5.0)),
    )
    orchestrator = SurfaceAuditOrchestrator(
        config=surface_cfg,
        active_config=active_cfg,
        cancel_flag=cancel_flag,
    )
    return orchestrator.run(on_progress=on_progress)


def _normalize_active_findings_for_inspector(
        active_findings: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """ActiveVulnProbeEngine 결과를 인스펙터 보안 탭(summarize_session_audit) 포맷으로 변환."""
    normalized: list[dict[str, Any]] = []
    for idx, f in enumerate(active_findings):
        vuln_type = str(f.get("type") or "Active Vulnerability")
        param = str(f.get("parameter") or "")
        payload_val = str(f.get("payload") or "")
        url = str(f.get("url") or "")
        sev = str(f.get("severity") or "high").lower()
        normalized.append(
            {
                "id": f"active_probe_{idx}_{param}",
                "category": "액티브 취약점 점검",
                "severity": sev if sev in ("critical", "high", "medium", "low", "info") else "high",
                "title": f"[{vuln_type}] 파라미터 '{param}' 취약점 의심",
                "evidence": f"Payload: {payload_val} | URL: {url}",
                "remediation": "파라미터 바인딩(Prepared Statement) 및 서버 측 입력값 검증/이스케이프를 적용하세요.",
                "owasp": "A03:2021 Injection",
                "url": url,
            }
        )
    return normalized
