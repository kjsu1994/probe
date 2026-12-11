"""CDP network capture and Scenario & API Inspector window UI for GoodEtcBrowserForm."""
from __future__ import annotations

import contextlib
import json
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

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

try:
    from pylauncher.browser.inspector_helpers import (
        ACTION_TRACKER_JS,
        DOM_SECURITY_AUDIT_JS,
        _normalize_active_findings_for_inspector,
        build_api_spec_markdown,
        build_har_v12,
        build_multi_curl_script,
        build_postman_collection_v21,
        build_scenario_snapshot,
        decode_cdp_response_body,
        format_byte_size,
        format_request_detail_text,
        handle_auto_audit_request,
        is_relevant_dev_request,
        is_textual_mime,
        pretty_format_body,
        sanitize_headers_for_export,
        serialize_inspector_entry,
    )
    from pylauncher.browser.media_engine import BROWSER_UA
    from pylauncher.browser.navigation_adblock import (
        BrowserTab,
        _apply_windows_dark_titlebar,
        _extract_host,
    )
except ImportError:
    from browser.inspector_helpers import (  # type: ignore
        ACTION_TRACKER_JS,
        DOM_SECURITY_AUDIT_JS,
        _normalize_active_findings_for_inspector,
        build_api_spec_markdown,
        build_har_v12,
        build_multi_curl_script,
        build_postman_collection_v21,
        build_scenario_snapshot,
        decode_cdp_response_body,
        format_byte_size,
        format_request_detail_text,
        handle_auto_audit_request,
        is_relevant_dev_request,
        is_textual_mime,
        pretty_format_body,
        sanitize_headers_for_export,
        serialize_inspector_entry,
    )
    from browser.media_engine import BROWSER_UA  # type: ignore
    from browser.navigation_adblock import (  # type: ignore
        BrowserTab,
        _apply_windows_dark_titlebar,
        _extract_host,
    )


def build_inspector_methods(deps: dict[str, Any]) -> dict[str, Any]:
    System = deps["System"]
    Uri = deps["Uri"]
    Bitmap = deps["Bitmap"]
    Brush = deps["Brush"]
    Color = deps["Color"]
    Font = deps["Font"]
    FontStyle = deps["FontStyle"]
    Graphics = deps["Graphics"]
    Icon = deps["Icon"]
    Image = deps["Image"]
    Pen = deps["Pen"]
    Point = deps["Point"]
    PointF = deps["PointF"]
    Rectangle = deps["Rectangle"]
    RectangleF = deps["RectangleF"]
    Size = deps["Size"]
    SolidBrush = deps["SolidBrush"]
    StringAlignment = deps["StringAlignment"]
    StringFormat = deps["StringFormat"]
    StringTrimming = deps["StringTrimming"]
    GraphicsPath = deps["GraphicsPath"]
    SmoothingMode = deps["SmoothingMode"]
    MemoryStream = deps["MemoryStream"]
    Application = deps["Application"]
    BorderStyle = deps["BorderStyle"]
    Button = deps["Button"]
    Clipboard = deps["Clipboard"]
    ComboBox = deps["ComboBox"]
    ComboBoxStyle = deps["ComboBoxStyle"]
    ContextMenuStrip = deps["ContextMenuStrip"]
    Cursors = deps["Cursors"]
    DialogResult = deps["DialogResult"]
    DockStyle = deps["DockStyle"]
    FolderBrowserDialog = deps["FolderBrowserDialog"]
    Form = deps["Form"]
    FormBorderStyle = deps["FormBorderStyle"]
    FormStartPosition = deps["FormStartPosition"]
    FormWindowState = deps["FormWindowState"]
    Keys = deps["Keys"]
    Label = deps["Label"]
    ListBox = deps["ListBox"]
    MouseButtons = deps["MouseButtons"]
    Padding = deps["Padding"]
    Panel = deps["Panel"]
    ScrollBars = deps["ScrollBars"]
    TextBox = deps["TextBox"]
    WinTimer = deps["WinTimer"]
    ToolStripMenuItem = deps["ToolStripMenuItem"]
    ToolStripSeparator = deps["ToolStripSeparator"]
    ToolTip = deps["ToolTip"]
    CoreWebView2CapturePreviewImageFormat = deps["CoreWebView2CapturePreviewImageFormat"]
    CoreWebView2ContextMenuItemKind = deps["CoreWebView2ContextMenuItemKind"]
    CoreWebView2Environment = deps["CoreWebView2Environment"]
    CoreWebView2EnvironmentOptions = deps["CoreWebView2EnvironmentOptions"]
    CoreWebView2WebResourceContext = deps["CoreWebView2WebResourceContext"]
    WebView2 = deps["WebView2"]
    rgb = deps["rgb"]
    _hwnd_int = deps["_hwnd_int"]
    rounded_path = deps["rounded_path"]
    top_rounded_path = deps["top_rounded_path"]
    DoubleBufferedPanel = deps["DoubleBufferedPanel"]
    PillIconButton = deps["PillIconButton"]
    home_url = deps["home_url"]
    app_title = deps["app_title"]
    width = deps["width"]
    height = deps["height"]
    sleep_after_seconds = deps["sleep_after_seconds"]
    icon_path = deps["icon_path"]

    class _InspectorMethods:
        def _fetch_cdp_resp_body(
            self,
            tab: BrowserTab,
            req_id: str,
            entry: dict[str, Any],
            *,
            force_sync: bool = False,
        ) -> None:
            if (
                not req_id
                or not entry
                or entry.get("body_loaded")
                or entry.get("body_loading")
                or not tab.core
            ):
                return
            entry["body_loading"] = True
            try:
                t_body = tab.core.CallDevToolsProtocolMethodAsync(
                    "Network.getResponseBody",
                    json.dumps({"requestId": req_id}),
                )
                aw = t_body.GetAwaiter()

                def _on_done(_aw: Any = aw, _ent: dict[str, Any] = entry, _t: BrowserTab = tab) -> None:
                    try:
                        res = json.loads(str(_aw.GetResult() or "{}"))
                        body_str = decode_cdp_response_body(
                            str(res.get("body") or ""),
                            bool(res.get("base64Encoded")),
                            str(_ent.get("mime_type") or ""),
                        )
                        _ent["response_body"] = body_str
                        if body_str and not _ent.get("response_bytes"):
                            _ent["response_bytes"] = len(body_str.encode("utf-8", errors="ignore"))
                        _ent["body_loaded"] = True
                        _ent["_rev"] = int(_ent.get("_rev") or 0) + 1
                        _t.dev_rev += 1
                        notify_fn = self._dev_inspector_notify
                        if callable(notify_fn):
                            notify_fn(force=force_sync)
                    except Exception:
                        # Allow subsequent retry (e.g. after Network.loadingFinished)
                        pass
                    finally:
                        _ent["body_loading"] = False

                aw.OnCompleted(System.Action(_on_done))
            except Exception:
                entry["body_loading"] = False

        def _enable_dev_network_capture(self, tab: BrowserTab) -> None:
            if not tab.core or tab.dev_cdp_enabled:
                return
            tab.dev_cdp_enabled = True
            try:
                tab.core.CallDevToolsProtocolMethodAsync("Network.enable", "{}")
                try:
                    tab.core.AddScriptToExecuteOnDocumentCreatedAsync(ACTION_TRACKER_JS)
                    tab.core.ExecuteScriptAsync(ACTION_TRACKER_JS)
                except Exception:
                    pass

                rx_req = tab.core.GetDevToolsProtocolEventReceiver("Network.requestWillBeSent")

                def _on_req(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                    try:
                        payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                        req_id = str(payload.get("requestId") or "")
                        req = payload.get("request") or {}
                        url = str(req.get("url") or "")
                        if not req_id or not url.startswith(("http://", "https://")):
                            return
                        existing = _t.dev_req_by_id.get(req_id)
                        if existing is not None:
                            # Redirect on same requestId: update URL/method/headers cleanly
                            existing["method"] = str(req.get("method") or existing.get("method") or "GET").upper()
                            existing["url"] = url
                            existing["request_headers"] = dict(req.get("headers") or existing.get("request_headers") or {})
                            if req.get("postData"):
                                existing["request_body"] = str(req.get("postData") or "")
                            existing["_rev"] = int(existing.get("_rev") or 0) + 1
                            _t.dev_rev += 1
                            return
                        entry: dict[str, Any] = {
                            "request_id": req_id,
                            "method": str(req.get("method") or "GET").upper(),
                            "url": url,
                            "page_url": str(payload.get("documentURL") or _t.url or ""),
                            "resource_type": str(payload.get("type") or ""),
                            "request_headers": dict(req.get("headers") or {}),
                            "request_body": str(req.get("postData") or ""),
                            "status": 0,
                            "failed": False,
                            "error_text": "",
                            "loading_finished": False,
                            "cdp_start_ts": float(payload.get("timestamp") or 0.0),
                            "mono_start": time.monotonic(),
                            "elapsed_ms": 0,
                            "response_bytes": 0,
                            "mime_type": "",
                            "response_headers": {},
                            "response_body": "",
                            "body_loaded": False,
                            "body_loading": False,
                            "ts": time.strftime("%Y-%m-%d %H:%M:%S"),
                            "ts_iso": datetime.now(timezone.utc).isoformat(),
                            "action_id": _t.dev_cur_action_id or "init",
                            "action_label": _t.dev_cur_action_label or "초기 페이지 로드",
                            "action_ts": _t.dev_cur_action_ts or time.strftime("%H:%M:%S"),
                            "_rev": 1,
                        }
                        _t.dev_req_by_id[req_id] = entry
                        _t.dev_requests.append(entry)
                        if len(_t.dev_requests) > 200:
                            old = _t.dev_requests.pop(0)
                            _t.dev_req_by_id.pop(str(old.get("request_id") or ""), None)
                        _t.dev_rev += 1

                        # If Chromium omitted large/FormData POST payload, fetch full body via CDP Network.getRequestPostData
                        if not entry["request_body"] and bool(req.get("hasPostData")) and _t.core:
                            try:
                                pt_task = _t.core.CallDevToolsProtocolMethodAsync(
                                    "Network.getRequestPostData",
                                    json.dumps({"requestId": req_id}),
                                )
                                pt_awaiter = pt_task.GetAwaiter()

                                def _on_post_data(_aw: Any = pt_awaiter, _ent: dict[str, Any] = entry) -> None:
                                    try:
                                        res = json.loads(str(_aw.GetResult() or "{}"))
                                        pd = str(res.get("postData") or "")
                                        if pd:
                                            _ent["request_body"] = pd[:80000]
                                            _ent["_rev"] = int(_ent.get("_rev") or 0) + 1
                                            _t.dev_rev += 1
                                    except Exception:
                                        pass

                                pt_awaiter.OnCompleted(System.Action(_on_post_data))
                            except Exception:
                                pass
                    except Exception:
                        pass

                rx_req.DevToolsProtocolEventReceived += _on_req

                rx_extra = tab.core.GetDevToolsProtocolEventReceiver(
                    "Network.requestWillBeSentExtraInfo"
                )

                def _on_req_extra(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                    try:
                        payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                        req_id = str(payload.get("requestId") or "")
                        entry = _t.dev_req_by_id.get(req_id)
                        if not entry:
                            return
                        extra_headers = payload.get("headers") or {}
                        if isinstance(extra_headers, dict):
                            merged = dict(entry.get("request_headers") or {})
                            for ek, ev_val in extra_headers.items():
                                if ek and not str(ek).startswith(":"):
                                    merged[str(ek)] = str(ev_val)
                            entry["request_headers"] = merged
                            entry["_rev"] = int(entry.get("_rev") or 0) + 1
                            _t.dev_rev += 1
                    except Exception:
                        pass

                rx_extra.DevToolsProtocolEventReceived += _on_req_extra

                rx_resp = tab.core.GetDevToolsProtocolEventReceiver("Network.responseReceived")

                def _on_resp(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                    try:
                        payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                        req_id = str(payload.get("requestId") or "")
                        resp = payload.get("response") or {}
                        entry = _t.dev_req_by_id.get(req_id)
                        if not entry:
                            return
                        entry["status"] = int(resp.get("status") or 0)
                        entry["mime_type"] = str(resp.get("mimeType") or "")
                        if payload.get("type"):
                            entry["resource_type"] = str(payload.get("type") or entry.get("resource_type") or "")
                        cdp_resp_ts = float(payload.get("timestamp") or 0.0)
                        cdp_start = float(entry.get("cdp_start_ts") or 0.0)
                        if cdp_resp_ts > 0 and cdp_start > 0 and cdp_resp_ts >= cdp_start:
                            entry["elapsed_ms"] = max(1, int(round((cdp_resp_ts - cdp_start) * 1000)))
                        elif entry.get("mono_start"):
                            entry["elapsed_ms"] = max(1, int(round((time.monotonic() - float(entry["mono_start"])) * 1000)))
                        enc_resp = int(float(resp.get("encodedDataLength") or 0))
                        if enc_resp > 0:
                            entry["response_bytes"] = max(int(entry.get("response_bytes") or 0), enc_resp)
                        resp_hdrs = resp.get("headers") or {}
                        if isinstance(resp_hdrs, dict):
                            merged = dict(entry.get("response_headers") or {})
                            merged.update(resp_hdrs)
                            entry["response_headers"] = merged
                            if not entry.get("response_bytes"):
                                for hk, hv in merged.items():
                                    if str(hk).lower() == "content-length":
                                        with contextlib.suppress(ValueError):
                                            entry["response_bytes"] = max(0, int(str(hv).strip()))
                                        break
                        entry["_rev"] = int(entry.get("_rev") or 0) + 1
                        _t.dev_rev += 1
                    except Exception:
                        pass

                rx_resp.DevToolsProtocolEventReceived += _on_resp

                rx_resp_extra = tab.core.GetDevToolsProtocolEventReceiver(
                    "Network.responseReceivedExtraInfo"
                )

                def _on_resp_extra(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                    try:
                        payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                        req_id = str(payload.get("requestId") or "")
                        entry = _t.dev_req_by_id.get(req_id)
                        if not entry:
                            return
                        extra_hdrs = payload.get("headers") or {}
                        if isinstance(extra_hdrs, dict):
                            merged = dict(entry.get("response_headers") or {})
                            raw_cookies: list[str] = []
                            for ek, ev_val in extra_hdrs.items():
                                k_str = str(ek or "").strip()
                                if not k_str or k_str.startswith(":"):
                                    continue
                                if k_str.lower() == "set-cookie":
                                    raw_cookies.append(str(ev_val or ""))
                                else:
                                    merged[k_str] = str(ev_val or "")
                            entry["response_headers"] = merged
                            if raw_cookies:
                                # Store ONLY cookie names & security attribute flags (never values)
                                entry["cookie_flags"] = parse_set_cookie_flags(raw_cookies)
                            entry["_rev"] = int(entry.get("_rev") or 0) + 1
                            _t.dev_rev += 1
                    except Exception:
                        pass

                rx_resp_extra.DevToolsProtocolEventReceived += _on_resp_extra

                rx_fin = tab.core.GetDevToolsProtocolEventReceiver("Network.loadingFinished")

                def _on_finished(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                    try:
                        payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                        req_id = str(payload.get("requestId") or "")
                        entry = _t.dev_req_by_id.get(req_id)
                        if not entry:
                            return
                        entry["loading_finished"] = True
                        cdp_fin_ts = float(payload.get("timestamp") or 0.0)
                        cdp_start = float(entry.get("cdp_start_ts") or 0.0)
                        if cdp_fin_ts > 0 and cdp_start > 0 and cdp_fin_ts >= cdp_start:
                            entry["elapsed_ms"] = max(
                                int(entry.get("elapsed_ms") or 0),
                                max(1, int(round((cdp_fin_ts - cdp_start) * 1000))),
                            )
                        elif entry.get("mono_start"):
                            entry["elapsed_ms"] = max(
                                int(entry.get("elapsed_ms") or 0),
                                max(1, int(round((time.monotonic() - float(entry["mono_start"])) * 1000))),
                            )
                        enc_len = int(float(payload.get("encodedDataLength") or 0))
                        if enc_len > 0:
                            entry["response_bytes"] = max(int(entry.get("response_bytes") or 0), enc_len)
                        entry["_rev"] = int(entry.get("_rev") or 0) + 1
                        _t.dev_rev += 1
                        mime_val = str(entry.get("mime_type") or "")
                        if enc_len <= 524288 and (
                            is_relevant_dev_request(
                                str(entry.get("url") or ""),
                                str(entry.get("resource_type") or ""),
                                mime_val,
                            )
                            or is_textual_mime(mime_val)
                        ):
                            self._fetch_cdp_resp_body(_t, req_id, entry, force_sync=False)
                    except Exception:
                        pass

                rx_fin.DevToolsProtocolEventReceived += _on_finished

                rx_fail = tab.core.GetDevToolsProtocolEventReceiver("Network.loadingFailed")

                def _on_failed(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                    try:
                        payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                        req_id = str(payload.get("requestId") or "")
                        entry = _t.dev_req_by_id.get(req_id)
                        if not entry:
                            return
                        entry["loading_finished"] = True
                        if not entry.get("status"):
                            entry["failed"] = True
                            err_txt = str(payload.get("errorText") or "")
                            if payload.get("blockedReason"):
                                err_txt = f"{err_txt} ({payload.get('blockedReason')})".strip()
                            entry["error_text"] = err_txt or "네트워크 오류"
                        entry["_rev"] = int(entry.get("_rev") or 0) + 1
                        _t.dev_rev += 1
                    except Exception:
                        pass

                rx_fail.DevToolsProtocolEventReceived += _on_failed

                # ---- WebSocket Live Frame Capture (CDP Network.webSocket*) ----
                def _record_ws_frame(
                    _t: BrowserTab,
                    req_id: str,
                    direction: str,
                    opcode: int,
                    payload_data: str,
                ) -> None:
                    conn = _t.dev_ws_connections.get(req_id) or {}
                    ws_url = str(conn.get("url") or "")
                    raw_str = str(payload_data or "")
                    is_binary = opcode == 2
                    byte_len = (
                        int(len(raw_str) * 3 // 4)
                        if is_binary
                        else len(raw_str.encode("utf-8", errors="ignore"))
                    )
                    preview = (
                        f"(Binary Frame · {format_byte_size(byte_len)}) {raw_str[:240]}"
                        if is_binary
                        else raw_str[:32000]
                    )
                    _t.dev_ws_seq += 1
                    _t.dev_ws_frames.append(
                        {
                            "frame_id": f"wsf_{_t.dev_ws_seq}",
                            "request_id": req_id,
                            "url": ws_url,
                            "direction": direction,
                            "opcode": opcode,
                            "size": byte_len,
                            "size_label": format_byte_size(byte_len),
                            "data": preview,
                            "ts": time.strftime("%H:%M:%S"),
                            "action_label": _t.dev_cur_action_label or "초기 페이지 로드",
                        }
                    )
                    if len(_t.dev_ws_frames) > 300:
                        _t.dev_ws_frames.pop(0)
                    if conn:
                        conn["frame_count"] = int(conn.get("frame_count") or 0) + 1
                    _t.dev_rev += 1

                try:
                    rx_ws_create = tab.core.GetDevToolsProtocolEventReceiver("Network.webSocketCreated")

                    def _on_ws_created(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                        try:
                            payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                            req_id = str(payload.get("requestId") or "")
                            ws_url = str(payload.get("url") or "")
                            if not req_id:
                                return
                            _t.dev_ws_connections[req_id] = {
                                "request_id": req_id,
                                "url": ws_url,
                                "ts": time.strftime("%H:%M:%S"),
                                "closed": False,
                                "frame_count": 0,
                            }
                            if len(_t.dev_ws_connections) > 40:
                                first_k = next(iter(_t.dev_ws_connections))
                                _t.dev_ws_connections.pop(first_k, None)
                            _t.dev_rev += 1
                        except Exception:
                            pass

                    rx_ws_create.DevToolsProtocolEventReceived += _on_ws_created

                    rx_ws_close = tab.core.GetDevToolsProtocolEventReceiver("Network.webSocketClosed")

                    def _on_ws_closed(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                        try:
                            payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                            req_id = str(payload.get("requestId") or "")
                            conn = _t.dev_ws_connections.get(req_id)
                            if conn:
                                conn["closed"] = True
                                _t.dev_rev += 1
                        except Exception:
                            pass

                    rx_ws_close.DevToolsProtocolEventReceived += _on_ws_closed

                    rx_ws_sent = tab.core.GetDevToolsProtocolEventReceiver("Network.webSocketFrameSent")

                    def _on_ws_sent(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                        try:
                            payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                            req_id = str(payload.get("requestId") or "")
                            resp = payload.get("response") or {}
                            _record_ws_frame(
                                _t,
                                req_id,
                                "sent",
                                int(resp.get("opcode") or 1),
                                str(resp.get("payloadData") or ""),
                            )
                        except Exception:
                            pass

                    rx_ws_sent.DevToolsProtocolEventReceived += _on_ws_sent

                    rx_ws_recv = tab.core.GetDevToolsProtocolEventReceiver("Network.webSocketFrameReceived")

                    def _on_ws_recv(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                        try:
                            payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                            req_id = str(payload.get("requestId") or "")
                            resp = payload.get("response") or {}
                            _record_ws_frame(
                                _t,
                                req_id,
                                "recv",
                                int(resp.get("opcode") or 1),
                                str(resp.get("payloadData") or ""),
                            )
                        except Exception:
                            pass

                    rx_ws_recv.DevToolsProtocolEventReceived += _on_ws_recv

                    rx_ws_err = tab.core.GetDevToolsProtocolEventReceiver("Network.webSocketFrameError")

                    def _on_ws_err(_s: Any, ev: Any, _t: BrowserTab = tab) -> None:
                        try:
                            payload = json.loads(str(ev.ParameterObjectAsJson or "{}"))
                            req_id = str(payload.get("requestId") or "")
                            err_msg = str(payload.get("errorMessage") or "WebSocket 오류")
                            _record_ws_frame(_t, req_id, "error", 1, err_msg)
                        except Exception:
                            pass

                    rx_ws_err.DevToolsProtocolEventReceived += _on_ws_err
                except Exception:
                    pass
            except Exception:
                tab.dev_cdp_enabled = False

        def _resolve_inspector_html(self) -> str:
            candidates = []
            meipass = getattr(sys, "_MEIPASS", None)
            if meipass:
                candidates.append(Path(meipass) / "pylauncher" / "assets" / "inspector.html")
            candidates.append(Path(__file__).resolve().parents[1] / "assets" / "inspector.html")
            candidates.append(Path(__file__).resolve().parent / "assets" / "inspector.html")
            for cand in candidates:
                if cand.is_file():
                    return cand.read_text(encoding="utf-8")
            return "<html><body style='background:#0b1222;color:#f1f5f9;font-family:sans-serif;padding:24px'>inspector.html not found</body></html>"

        def _open_dev_inspector(self) -> None:
            active_tab = self._active_tab()
            existing_dlg = self._dev_inspector_dlg
            if existing_dlg is not None and not existing_dlg.IsDisposed:
                try:
                    if existing_dlg.WindowState == FormWindowState.Minimized:
                        existing_dlg.WindowState = FormWindowState.Normal
                    if (
                        active_tab
                        and not active_tab.pinned
                        and callable(self._dev_inspector_select_tab)
                    ):
                        self._dev_inspector_select_tab(str(active_tab.tab_id))
                    existing_dlg.BringToFront()
                    existing_dlg.Activate()
                except Exception:
                    pass
                return

            web_tabs_init = [t for t in self._tabs if not t.pinned]
            target_init: Optional[BrowserTab] = None
            if active_tab and not active_tab.pinned:
                target_init = active_tab
            elif web_tabs_init:
                target_init = max(web_tabs_init, key=lambda t: t.last_active)

            if not self._env:
                self._show_toast("브라우저 엔진이 준비된 뒤 개발자 인스펙터를 열어주세요.")
                return

            for wt in web_tabs_init:
                if wt.core and not wt.dev_cdp_enabled:
                    self._enable_dev_network_capture(wt)
            if target_init and target_init.suspended and target_init.core:
                try:
                    target_init.core.Resume()
                    target_init.suspended = False
                except Exception:
                    pass

            title_suffix = (
                (target_init.title or target_init.url)
                if target_init
                else "웹 탭 대기 중"
            )
            dlg = Form()
            dlg.Text = f"Good ETC 시나리오 · API 인스펙터 — {title_suffix}"
            dlg.Width = 1080
            dlg.Height = 680
            dlg.MinimumSize = Size(820, 520)
            dlg.StartPosition = FormStartPosition.CenterParent
            dlg.BackColor = rgb("strip_bg", self._theme)
            try:
                if self.Icon is not None:
                    dlg.Icon = self.Icon
            except Exception:
                pass
            _apply_windows_dark_titlebar(_hwnd_int(dlg), self._theme == "dark")

            wv = WebView2()
            wv.Dock = DockStyle.Fill
            dlg.Controls.Add(wv)

            state: dict[str, Any] = {
                "recording": True,
                "mask_sensitive": True,
                "ready": False,
                "last_sig": None,
                "target_tab_id": str(target_init.tab_id) if target_init else "",
            }
            self._dev_inspector_dlg = dlg
            self._dev_inspector_open = True
            self._inspected_tab_id = state["target_tab_id"]

            def _resolve_target_tab() -> Optional[BrowserTab]:
                tid = str(state.get("target_tab_id") or "")
                for t in self._tabs:
                    if not t.pinned and str(t.tab_id) == tid:
                        self._inspected_tab_id = str(t.tab_id)
                        return t
                web_candidates = [t for t in self._tabs if not t.pinned]
                if web_candidates:
                    chosen_tab = max(web_candidates, key=lambda t: t.last_active)
                    state["target_tab_id"] = str(chosen_tab.tab_id)
                    self._inspected_tab_id = str(chosen_tab.tab_id)
                    return chosen_tab
                state["target_tab_id"] = ""
                self._inspected_tab_id = ""
                return None

            def _serialize_requests(cur_tab: BrowserTab) -> list[dict[str, Any]]:
                mask = bool(state["mask_sensitive"])
                return [
                    serialize_inspector_entry(e, mask_sensitive=mask)
                    for e in list(cur_tab.dev_requests)
                ]

            def _push_ui(payload: dict[str, Any]) -> None:
                if not state["ready"] or dlg.IsDisposed or not wv.CoreWebView2:
                    return
                js = f"window.__inspectorReceive && window.__inspectorReceive({json.dumps(payload, ensure_ascii=False)});"
                try:
                    wv.CoreWebView2.ExecuteScriptAsync(js)
                except Exception:
                    pass

            def _sync_requests(force: bool = False) -> None:
                if not state["ready"] or dlg.IsDisposed:
                    return
                if not state["recording"] and not force:
                    return
                cur_tab = _resolve_target_tab()
                if cur_tab:
                    if cur_tab.suspended and cur_tab.core:
                        try:
                            cur_tab.core.Resume()
                            cur_tab.suspended = False
                        except Exception:
                            pass
                    if cur_tab.core and not cur_tab.dev_cdp_enabled:
                        self._enable_dev_network_capture(cur_tab)
                reqs = list(cur_tab.dev_requests if cur_tab else [])
                acts = list(cur_tab.dev_actions if cur_tab else [])
                dom_f = list(cur_tab.dev_dom_findings if cur_tab else [])

                web_tabs = [t for t in self._tabs if not t.pinned]
                for wt in web_tabs:
                    if wt.core and not wt.dev_cdp_enabled:
                        self._enable_dev_network_capture(wt)
                tabs_payload = [
                    {
                        "tab_id": str(t.tab_id),
                        "title": (t.title or _extract_host(t.url) or "새 탭")[:32],
                        "url": t.url or "",
                        "req_count": len(t.dev_requests),
                        "inspecting": bool(cur_tab and t.tab_id == cur_tab.tab_id),
                        "active_in_browser": bool(t.tab_id == self._active_tab_id),
                        "color_idx": idx % 6,
                    }
                    for idx, t in enumerate(web_tabs)
                ]
                tabs_sig = tuple(
                    (x["tab_id"], x["title"], x["req_count"], x["inspecting"], x["active_in_browser"])
                    for x in tabs_payload
                )
                sig = (
                    cur_tab.tab_id if cur_tab else "",
                    cur_tab.dev_rev if cur_tab else 0,
                    cur_tab.url if cur_tab else "",
                    tabs_sig,
                    len(reqs),
                    len(acts),
                    len(dom_f),
                    state["mask_sensitive"],
                    state["recording"],
                    self._theme,
                )
                if not force and sig == state["last_sig"]:
                    return
                state["last_sig"] = sig
                try:
                    next_title = (
                        f"Good ETC 시나리오 · API 인스펙터 — {(cur_tab.title or cur_tab.url)}"
                        if cur_tab
                        else "Good ETC 시나리오 · API 인스펙터 — 웹 탭 대기 중"
                    )
                    if dlg.Text != next_title:
                        dlg.Text = next_title
                except Exception:
                    pass
                _push_ui(
                    {
                        "theme": self._theme,
                        "recording": state["recording"],
                        "mask": state["mask_sensitive"],
                        "target_tab_id": str(cur_tab.tab_id) if cur_tab else "",
                        "tabs": tabs_payload,
                        "page_url": cur_tab.url if cur_tab else "",
                        "actions": acts,
                        "requests": _serialize_requests(cur_tab) if cur_tab else [],
                        "ws_connections": list(cur_tab.dev_ws_connections.values()) if cur_tab else [],
                        "ws_frames": list(cur_tab.dev_ws_frames) if cur_tab else [],
                        "security_summary": summarize_session_audit(
                            reqs, dom_f, page_url=cur_tab.url if cur_tab else ""
                        ),
                    }
                )

            def _notify_from_any_thread(force: bool = False) -> None:
                if dlg.IsDisposed:
                    return
                try:
                    if dlg.IsHandleCreated:
                        dlg.BeginInvoke(
                            System.Action(lambda _f=force: _sync_requests(force=_f))
                        )
                except Exception:
                    pass

            def _select_tab_external(new_tid: str) -> None:
                if not new_tid or dlg.IsDisposed:
                    return
                state["target_tab_id"] = str(new_tid)
                chosen = _resolve_target_tab()
                if chosen and chosen.core and not chosen.dev_cdp_enabled:
                    self._enable_dev_network_capture(chosen)
                _sync_requests(force=True)

            self._dev_inspector_notify = _notify_from_any_thread
            self._dev_inspector_select_tab = _select_tab_external

            def _find_entry(req_id: str) -> Optional[dict[str, Any]]:
                cur_tab = _resolve_target_tab()
                if not cur_tab:
                    return None
                return cur_tab.dev_req_by_id.get(req_id)

            def _load_resp_body(req_id: str) -> None:
                cur_tab = _resolve_target_tab()
                entry = _find_entry(req_id)
                if not entry or not cur_tab or not cur_tab.core:
                    return
                self._fetch_cdp_resp_body(cur_tab, req_id, entry, force_sync=True)

            def _replay_entry(req_id: str) -> None:
                entry = _find_entry(req_id)
                if not entry:
                    return
                url = str(entry.get("url") or "")
                method = str(entry.get("method") or "GET").upper()
                # Local replay must send real session/auth headers rather than '{{cookie}}' placeholders
                headers = sanitize_headers_for_export(
                    entry.get("request_headers"), mask_sensitive=False
                )
                body_str = str(entry.get("request_body") or "")

                def _worker() -> None:
                    import gzip
                    import zlib
                    from urllib.error import HTTPError
                    from urllib.request import Request, urlopen

                    def _decode_http_bytes(raw_bytes: bytes, hdr_obj: Any) -> str:
                        if not raw_bytes:
                            return ""
                        enc = ""
                        charset = "utf-8"
                        if hdr_obj is not None:
                            try:
                                enc = str(hdr_obj.get("Content-Encoding") or "").lower()
                            except Exception:
                                enc = ""
                            try:
                                charset = hdr_obj.get_content_charset() or "utf-8"
                            except Exception:
                                charset = "utf-8"
                        data = raw_bytes
                        if "gzip" in enc:
                            with contextlib.suppress(Exception):
                                data = gzip.decompress(data)
                        elif "deflate" in enc:
                            try:
                                data = zlib.decompress(data)
                            except Exception:
                                with contextlib.suppress(Exception):
                                    data = zlib.decompress(data, -zlib.MAX_WBITS)
                        try:
                            return data.decode(charset, errors="replace")
                        except LookupError:
                            return data.decode("utf-8", errors="replace")

                    t0 = time.monotonic()
                    status_code = 0
                    resp_text = ""
                    try:
                        send_hdrs = {
                            k: v
                            for k, v in headers.items()
                            if k.lower() not in ("host", "content-length", "accept-encoding", "connection")
                        }
                        send_hdrs["Accept-Encoding"] = "gzip, deflate"
                        data_bytes = (
                            None
                            if method in ("GET", "HEAD") or not body_str
                            else body_str.encode("utf-8")
                        )
                        req = Request(url, data=data_bytes, headers=send_hdrs, method=method)
                        with urlopen(req, timeout=20) as resp:
                            status_code = int(getattr(resp, "status", 200) or 200)
                            resp_text = _decode_http_bytes(resp.read(131072), resp.headers)
                    except HTTPError as he:
                        status_code = int(he.code or 0)
                        try:
                            resp_text = _decode_http_bytes(he.read(131072), he.headers)
                        except Exception:
                            resp_text = str(he)
                    except Exception as exc:
                        resp_text = f"로컬 HTTP 재실행 오류: {exc}"
                    elapsed = int((time.monotonic() - t0) * 1000)
                    if not dlg.IsDisposed:
                        dlg.BeginInvoke(
                            System.Action(
                                lambda: _push_ui(
                                    {
                                        "replayResult": {
                                            "request_id": req_id,
                                            "status": status_code,
                                            "elapsed_ms": elapsed,
                                            "body": resp_text,
                                        },
                                        "toast": f"▶ 재실행 완료: HTTP {status_code} ({elapsed}ms)",
                                    }
                                )
                            )
                        )

                threading.Thread(target=_worker, daemon=True).start()

            crawl_state = {"running": False, "cancelled": False}

            # 👇 여기서부터 추가 (들여쓰기 12칸)
            def _extract_tab_auth_headers(cur_tab: Optional[BrowserTab], target_url: str) -> dict[str, str]:
                """워커 스레드에서 안전하게 현재 탭의 Cookie 및 Authorization 헤더를 추출."""
                headers: dict[str, str] = {"User-Agent": BROWSER_UA}
                if not cur_tab or not cur_tab.core or cur_tab.incognito:
                    return headers

                # 1. 캡처된 트래픽에서 동일 호스트의 Authorization 헤더 추출 (JWT/Bearer 대응)
                target_host = _extract_host(target_url)
                for req in reversed(cur_tab.dev_requests):
                    if _extract_host(str(req.get("url") or "")) != target_host:
                        continue
                    req_hdrs = req.get("request_headers") or {}
                    for k, v in req_hdrs.items():
                        if k.lower() == "authorization" and v:
                            headers["Authorization"] = str(v)
                            break
                    if "Authorization" in headers:
                        break

                # 2. UI(STA) 스레드에 위임해 WebView2 CookieManager에서 비동기 쿠키 추출
                done_ev = threading.Event()
                cookie_pairs: list[str] = []

                def _fetch_on_ui() -> None:
                    try:
                        cm = getattr(cur_tab.core, "CookieManager", None)
                        if cm is None:
                            done_ev.set()
                            return
                        task = cm.GetCookiesAsync(target_url or cur_tab.url)
                        awaiter = task.GetAwaiter()

                        def _on_done() -> None:
                            try:
                                raw_list = awaiter.GetResult()
                                if raw_list is not None:
                                    for ck in raw_list:
                                        name = str(getattr(ck, "Name", "") or "")
                                        val = str(getattr(ck, "Value", "") or "")
                                        if name:
                                            cookie_pairs.append(f"{name}={val}")
                            except Exception:
                                pass
                            finally:
                                done_ev.set()

                        awaiter.OnCompleted(System.Action(_on_done))
                    except Exception:
                        done_ev.set()

                try:
                    if not dlg.IsDisposed and dlg.IsHandleCreated:
                        dlg.BeginInvoke(System.Action(_fetch_on_ui))
                        done_ev.wait(timeout=3.0)
                except Exception:
                    pass

                if cookie_pairs:
                    headers["Cookie"] = "; ".join(cookie_pairs)
                return headers
            # 👆 여기까지 추가

            def _start_crawl_job(payload: dict[str, Any]) -> None:
                if crawl_state["running"]:
                    _push_ui({"toast": "이미 사이트 탐색/자동 점검이 진행 중입니다"})
                    return
                target_url = str(payload.get("target_url") or "").strip()
                if not target_url.startswith(("http://", "https://")):
                    _push_ui({"toast": "http:// 또는 https:// 주소를 입력해 주세요"})
                    return
                crawl_state["running"] = True
                crawl_state["cancelled"] = False
                cur_tab = _resolve_target_tab()

                def _push_async(data: dict[str, Any]) -> None:
                    if not dlg.IsDisposed:
                        try:
                            dlg.BeginInvoke(System.Action(lambda _d=data: _push_ui(_d)))
                        except Exception:
                            pass

                def _worker() -> None:
                    try:
                        # 현재 탭에 캡처된 쿠키/인증 헤더가 있으면 전달 (요청 payload 우선)
                        req_payload = dict(payload)
                        req_payload.setdefault("active_probe", True)
                        # 현재 탭의 로그인 쿠키 + Authorization 헤더 자동 주입 (명시 헤더 우선)
                        auto_headers = _extract_tab_auth_headers(cur_tab, target_url)
                        merged_headers = dict(auto_headers)
                        merged_headers.update(req_payload.get("headers") or {})
                        req_payload["headers"] = merged_headers

                        full_res = handle_auto_audit_request(
                            req_payload,
                            cancel_flag=lambda: bool(crawl_state["cancelled"] or dlg.IsDisposed),
                            on_progress=lambda stg, pct, msg_txt: _push_async(
                                {
                                    "crawlProgress": {
                                        "running": True,
                                        "stage": stg,
                                        "pct": int(pct),
                                        "message": str(msg_txt),
                                    }
                                }
                            ),
                        )

                        crawl_res = dict(full_res.get("crawl") or {})
                        crawl_res["cancelled"] = bool(crawl_state["cancelled"])
                        crawl_res["baseline"] = full_res.get("baseline")
                        crawl_res["passive_audit"] = full_res.get("passive_audit")
                        crawl_res["active_audit"] = full_res.get("active_audit")

                        active_findings = list(
                            (full_res.get("active_audit") or {}).get("findings") or []
                        )
                        ep_cnt = int((crawl_res.get("stats") or {}).get("endpoints_found", 0))

                        # 액티브 프로빙 탐지 결과를 인스펙터 보안 탭에 자동 병합
                        if cur_tab and active_findings:
                            normalized = _normalize_active_findings_for_inspector(active_findings)
                            existing = [
                                f for f in cur_tab.dev_dom_findings
                                if not str(f.get("id") or "").startswith("active_probe_")
                            ]
                            cur_tab.dev_dom_findings = (existing + normalized)[:60]

                        def _finish_on_ui() -> None:
                            _push_ui(
                                {
                                    "crawlProgress": {
                                        "running": False,
                                        "stage": "CANCELLED" if crawl_res["cancelled"] else "DONE",
                                        "pct": 100,
                                        "message": (
                                            f"탐색 {'중지됨' if crawl_res['cancelled'] else '완료'} · "
                                            f"엔드포인트 {ep_cnt}건 · 액티브 탐지 {len(active_findings)}건"
                                        ),
                                    },
                                    "crawlResult": crawl_res,
                                    "autoAuditResult": full_res,
                                    "toast": (
                                        f"🛡 자동 분석 완료 (엔드포인트 {ep_cnt}개, "
                                        f"액티브 이슈 {len(active_findings)}건)"
                                    ),
                                }
                            )
                            _sync_requests(force=True)

                        if not dlg.IsDisposed:
                            dlg.BeginInvoke(System.Action(_finish_on_ui))
                    except Exception as exc:
                        _push_async(
                            {
                                "crawlProgress": {
                                    "running": False,
                                    "stage": "ERROR",
                                    "pct": 0,
                                    "message": f"자동 분석 오류: {exc}",
                                },
                                "toast": f"자동 분석 오류: {exc}",
                            }
                        )
                    finally:
                        crawl_state["running"] = False

                threading.Thread(target=_worker, daemon=True).start()

            def _on_ui_msg(_s: Any, ev: Any) -> None:
                try:
                    msg = json.loads(str(ev.TryGetWebMessageAsString() or "{}"))
                    mtype = msg.get("type")
                    cur_tab = _resolve_target_tab()
                    if mtype == "ready":
                        state["ready"] = True
                        _sync_requests(force=True)
                    elif mtype == "select-tab":
                        new_tid = str(msg.get("tab_id") or "")
                        if new_tid:
                            state["target_tab_id"] = new_tid
                            chosen = _resolve_target_tab()
                            if chosen and chosen.core and not chosen.dev_cdp_enabled:
                                self._enable_dev_network_capture(chosen)
                            _sync_requests(force=True)
                            if chosen:
                                _push_ui(
                                    {
                                        "toast": f"🔍 인스펙터 대상 탭 전환: {(chosen.title or _extract_host(chosen.url) or '탭')[:28]}"
                                    }
                                )
                    elif mtype == "toggle-rec":
                        state["recording"] = not state["recording"]
                        _sync_requests(force=True)
                    elif mtype == "toggle-mask":
                        state["mask_sensitive"] = not state["mask_sensitive"]
                        _sync_requests(force=True)
                    elif mtype == "add-step" and cur_tab:
                        lbl = str(msg.get("label") or "수동 스텝").strip()
                        cur_tab.dev_action_seq += 1
                        aid = f"act_{cur_tab.dev_action_seq}"
                        ats = time.strftime("%H:%M:%S")
                        cur_tab.dev_cur_action_id = aid
                        cur_tab.dev_cur_action_label = f"📌 {lbl[:50]}"
                        cur_tab.dev_cur_action_ts = ats
                        cur_tab.dev_actions.append(
                            {"id": aid, "label": cur_tab.dev_cur_action_label, "ts": ats}
                        )
                        cur_tab.dev_rev += 1
                        _sync_requests(force=True)
                        _push_ui({"toast": f"새 시나리오 스텝 추가: {lbl}"})
                    elif mtype == "clear" and cur_tab:
                        cur_tab.dev_requests.clear()
                        cur_tab.dev_req_by_id.clear()
                        cur_tab.dev_actions.clear()
                        cur_tab.dev_dom_findings.clear()
                        cur_tab.dev_ws_connections.clear()
                        cur_tab.dev_ws_frames.clear()
                        cur_tab.dev_ws_seq = 0
                        cur_tab.dev_cur_action_id = "init"
                        cur_tab.dev_cur_action_label = "초기 페이지 로드"
                        cur_tab.dev_rev += 1
                        _sync_requests(force=True)
                    elif mtype == "clear-ws" and cur_tab:
                        cur_tab.dev_ws_frames.clear()
                        for wconn in cur_tab.dev_ws_connections.values():
                            wconn["frame_count"] = 0
                        cur_tab.dev_rev += 1
                        _sync_requests(force=True)
                        _push_ui({"toast": "🔌 WebSocket 메시지 로그를 비웠습니다"})
                    elif mtype == "select-req":
                        _load_resp_body(str(msg.get("request_id") or ""))
                    elif mtype == "replay-req":
                        _replay_entry(str(msg.get("request_id") or ""))
                    elif mtype == "copy-text":
                        Clipboard.SetText(str(msg.get("text") or ""))
                        _push_ui({"toast": f"📋 {msg.get('msg') or '복사 완료'}"})
                    elif mtype == "copy-all":
                        ent = _find_entry(str(msg.get("request_id") or ""))
                        if ent:
                            Clipboard.SetText(
                                format_request_detail_text(
                                    ent, mask_sensitive=bool(state["mask_sensitive"])
                                )
                            )
                            _push_ui({"toast": "📋 요청/응답 전체 정보를 복사했습니다"})
                    elif mtype == "send-api":
                        ent = _find_entry(str(msg.get("request_id") or ""))
                        if ent:
                            # Local API Studio stays strictly on this PC and masks on history/AI export;
                            # send unmasked headers so session/cookie requests work immediately.
                            hdrs = sanitize_headers_for_export(
                                ent.get("request_headers"),
                                mask_sensitive=False,
                            )
                            header_lines = "\n".join(
                                f"{k}: {v}"
                                for k, v in hdrs.items()
                                if k.lower() not in ("content-length", "host", "accept-encoding")
                            )
                            open_qa = bool(msg.get("open_qa"))
                            captured_status = int(ent.get("status") or 0)
                            baseline_resp = (
                                {
                                    "status": captured_status,
                                    "statusText": str(ent.get("status_text") or ""),
                                    "headers": dict(ent.get("response_headers") or {}),
                                    "body": str(ent.get("response_body") or "")[:60000],
                                    "elapsed": int(ent.get("elapsed_ms") or 0),
                                    "via": "Inspector",
                                }
                                if captured_status > 0
                                else None
                            )
                            self._dispatch_home_event(
                                "goodetc:browser-send-api",
                                {
                                    "method": ent.get("method", "GET"),
                                    "url": ent.get("url", ""),
                                    "headers": header_lines,
                                    "body": pretty_format_body(str(ent.get("request_body") or "")),
                                    "headers_masked": False,
                                    "source": "inspector",
                                    "open_qa": open_qa,
                                    "baseline_response": baseline_resp,
                                },
                            )
                            self._focus_home_tab()
                            try:
                                self.Activate()
                                self.BringToFront()
                            except Exception:
                                pass
                            _push_ui(
                                {
                                    "toast": (
                                        "🧪 API 스튜디오 QA 비교 모드로 이동 완료 (기준 응답 자동 고정)"
                                        if open_qa
                                        else "🚀 Good ETC API 스튜디오로 이동 및 입력 완료"
                                    )
                                }
                            )
                    elif mtype == "ai-explain":
                        ent = _find_entry(str(msg.get("request_id") or ""))
                        if ent:
                            # Always mask sensitive headers before sending to AI
                            safe_text = format_request_detail_text(ent, mask_sensitive=True)
                            self._dispatch_home_event(
                                "goodetc:browser-ai-explain-api",
                                {
                                    "action": ent.get("action_label", ""),
                                    "method": ent.get("method", "GET"),
                                    "url": ent.get("url", ""),
                                    "status": ent.get("status", 0),
                                    "detail": safe_text[:4500],
                                },
                            )
                            self._focus_home_tab()
                            try:
                                self.Activate()
                                self.BringToFront()
                            except Exception:
                                pass
                            _push_ui({"toast": "✨ AI 어시스턴트에서 쉬운 설명을 생성합니다"})
                    elif mtype == "open-f12":
                        self._open_builtin_devtools()
                    elif mtype == "toggle-topmost":
                        dlg.TopMost = not bool(dlg.TopMost)
                        _push_ui(
                            {
                                "topmost": bool(dlg.TopMost),
                                "toast": (
                                    "📌 인스펙터 창을 항상 위에 고정했습니다"
                                    if dlg.TopMost
                                    else "📌 인스펙터 항상 위 고정을 해제했습니다"
                                ),
                            }
                        )
                    elif mtype == "run-security-scan" and cur_tab:
                        if cur_tab.core:
                            try:
                                sc_task = cur_tab.core.ExecuteScriptAsync(DOM_SECURITY_AUDIT_JS)
                                sc_aw = sc_task.GetAwaiter()

                                def _after_dom_scan(_aw: Any = sc_aw) -> None:
                                    with contextlib.suppress(Exception):
                                        _aw.GetResult()
                                    _notify_from_any_thread(force=True)

                                sc_aw.OnCompleted(System.Action(_after_dom_scan))
                            except Exception:
                                pass
                        _sync_requests(force=True)
                        _push_ui({"toast": "🛡 현재 페이지 DOM 및 트래픽 보안 스캔 실행 중..."})
                    elif mtype == "export-security-md" and cur_tab:
                        summary = summarize_session_audit(
                            list(cur_tab.dev_requests),
                            list(cur_tab.dev_dom_findings),
                            page_url=cur_tab.url,
                        )
                        md = format_security_report_markdown(summary, cur_tab.url)
                        Clipboard.SetText(md)
                        _push_ui({"toast": "📋 보안 진단 리포트(Markdown)를 복사했습니다"})
                    elif mtype == "ai-security-fix" and cur_tab:
                        summary = summarize_session_audit(
                            list(cur_tab.dev_requests),
                            list(cur_tab.dev_dom_findings),
                            page_url=cur_tab.url,
                        )
                        md = format_security_report_markdown(summary, cur_tab.url)
                        self._dispatch_home_event(
                            "goodetc:browser-ai-security-fix",
                            {
                                "page_url": cur_tab.url,
                                "grade": summary.get("grade", "A"),
                                "score": summary.get("score", 100),
                                "report": md[:5000],
                            },
                        )
                        self._focus_home_tab()
                        try:
                            self.Activate()
                            self.BringToFront()
                        except Exception:
                            pass
                        _push_ui({"toast": "✨ AI 어시스턴트에서 보안 수정 가이드를 생성합니다"})
                    elif mtype in ("start-crawl", "start-auto-audit"):
                        _start_crawl_job(msg)
                    elif mtype in ("cancel-crawl", "cancel-auto-audit"):
                        crawl_state["cancelled"] = True
                        _push_ui({"toast": "⏹ 자동 분석 중지를 요청했습니다"})
                    elif mtype == "send-discovered-api":
                        t_url = str(msg.get("url") or "").strip()
                        t_method = str(msg.get("method") or "GET").upper()
                        q_params = msg.get("query_params") or {}
                        b_params = msg.get("body_params") or []
                        c_type = str(msg.get("content_type") or "")
                        if t_url:
                            if isinstance(q_params, dict) and q_params:
                                q_parts = []
                                for qk, qvals in q_params.items():
                                    val0 = qvals[0] if isinstance(qvals, list) and qvals else ""
                                    q_parts.append(f"{qk}={val0}")
                                sep = "&" if "?" in t_url else "?"
                                t_url = t_url + sep + "&".join(q_parts)
                            sample_body = ""
                            hdr_lines = ""
                            if b_params and t_method not in ("GET", "HEAD"):
                                if "x-www-form-urlencoded" in c_type.lower():
                                    hdr_lines = "Content-Type: application/x-www-form-urlencoded"
                                    sample_body = "&".join(f"{k}=" for k in b_params)
                                else:
                                    hdr_lines = "Content-Type: application/json"
                                    sample_body = json.dumps(
                                        {str(k): "" for k in b_params},
                                        ensure_ascii=False,
                                        indent=2,
                                    )
                            self._dispatch_home_event(
                                "goodetc:browser-send-api",
                                {
                                    "method": t_method,
                                    "url": t_url,
                                    "headers": hdr_lines,
                                    "body": sample_body,
                                },
                            )
                            self._focus_home_tab()
                            try:
                                self.Activate()
                                self.BringToFront()
                            except Exception:
                                pass
                            _push_ui({"toast": f"🚀 {t_method} 엔드포인트를 API 스튜디오로 전송했습니다"})
                    elif mtype in ("export-postman", "export-har", "export-snapshot", "copy-multi-curl", "copy-api-md") and cur_tab:
                        id_set = set(str(x) for x in (msg.get("ids") or []))
                        selected = [r for r in cur_tab.dev_requests if str(r.get("request_id") or "") in id_set]
                        if not selected and not (mtype == "export-snapshot" and cur_tab.dev_ws_frames):
                            _push_ui({"toast": "선택된 요청이 없습니다"})
                            return
                        mask = bool(state["mask_sensitive"])
                        stamp = time.strftime("%Y%m%d_%H%M%S")
                        if mtype == "export-postman":
                            col = build_postman_collection_v21(
                                selected,
                                name=f"GoodETC_Scenario_{stamp}",
                                mask_sensitive=mask,
                            )
                            fname = f"goodetc_scenario_{stamp}.postman_collection.json"
                            out_path = self._get_download_dir() / fname
                            out_path.write_text(
                                json.dumps(col, ensure_ascii=False, indent=2), encoding="utf-8"
                            )
                            _push_ui({"toast": f"📦 Postman 폴더형 JSON 저장: {fname}"})
                        elif mtype == "export-har":
                            har_obj = build_har_v12(
                                selected,
                                page_url=cur_tab.url,
                                mask_sensitive=mask,
                            )
                            fname = f"goodetc_capture_{stamp}.har"
                            out_path = self._get_download_dir() / fname
                            out_path.write_text(
                                json.dumps(har_obj, ensure_ascii=False, indent=2), encoding="utf-8"
                            )
                            _push_ui({"toast": f"📥 HAR 1.2 파일 저장 완료: {fname}"})
                        elif mtype == "export-snapshot":
                            snap_obj = build_scenario_snapshot(
                                selected or list(cur_tab.dev_requests),
                                list(cur_tab.dev_actions),
                                list(cur_tab.dev_ws_frames),
                                page_url=cur_tab.url,
                                mask_sensitive=mask,
                            )
                            fname = f"goodetc_snapshot_{stamp}.json"
                            out_path = self._get_download_dir() / fname
                            out_path.write_text(
                                json.dumps(snap_obj, ensure_ascii=False, indent=2), encoding="utf-8"
                            )
                            _push_ui({"toast": f"💾 시나리오 스냅샷 저장: {fname}"})
                        elif mtype == "copy-multi-curl":
                            Clipboard.SetText(build_multi_curl_script(selected, mask_sensitive=mask))
                            _push_ui({"toast": f"📋 {len(selected)}개 요청 멀티 cURL 복사 완료"})
                        elif mtype == "copy-api-md":
                            Clipboard.SetText(build_api_spec_markdown(selected, mask_sensitive=mask))
                            _push_ui({"toast": f"📝 {len(selected)}개 요청 API 명세 Markdown 복사 완료"})
                    elif mtype == "import-snapshot" and cur_tab:
                        raw_snap = str(msg.get("json_text") or "").strip()
                        if not raw_snap:
                            return
                        try:
                            snap = json.loads(raw_snap)
                            if not isinstance(snap, dict):
                                raise ValueError("유효한 JSON 객체가 아닙니다.")
                            loaded_reqs: list[dict[str, Any]] = []
                            if snap.get("log") and isinstance(snap["log"].get("entries"), list):
                                # Also support importing standard Chrome DevTools HAR 1.2 files!
                                for idx_h, hent in enumerate(snap["log"]["entries"], 1):
                                    hreq = hent.get("request") or {}
                                    hresp = hent.get("response") or {}
                                    hcont = hresp.get("content") or {}
                                    rid = f"har_{int(time.time())}_{idx_h}"
                                    loaded_reqs.append(
                                        {
                                            "request_id": rid,
                                            "method": str(hreq.get("method") or "GET").upper(),
                                            "url": str(hreq.get("url") or ""),
                                            "page_url": cur_tab.url,
                                            "resource_type": "fetch",
                                            "request_headers": {
                                                str(h.get("name") or ""): str(h.get("value") or "")
                                                for h in (hreq.get("headers") or [])
                                                if isinstance(h, dict) and h.get("name")
                                            },
                                            "request_body": str((hreq.get("postData") or {}).get("text") or ""),
                                            "status": int(hresp.get("status") or 0),
                                            "failed": False,
                                            "error_text": "",
                                            "loading_finished": True,
                                            "elapsed_ms": max(0, int(float(hent.get("time") or 0))),
                                            "response_bytes": max(0, int(hcont.get("size") or 0)),
                                            "mime_type": str(hcont.get("mimeType") or ""),
                                            "response_headers": {
                                                str(h.get("name") or ""): str(h.get("value") or "")
                                                for h in (hresp.get("headers") or [])
                                                if isinstance(h, dict) and h.get("name")
                                            },
                                            "response_body": str(hcont.get("text") or "")[:80000],
                                            "body_loaded": True,
                                            "ts": str(hent.get("startedDateTime") or ""),
                                            "action_id": "har_import",
                                            "action_label": f"📂 HAR 불러오기 ({str(hent.get('comment') or '기록')[:30]})",
                                            "action_ts": time.strftime("%H:%M:%S"),
                                            "_rev": 1,
                                        }
                                    )
                                cur_tab.dev_actions.append(
                                    {
                                        "id": "har_import",
                                        "label": f"📂 HAR 파일 불러오기 ({len(loaded_reqs)}건)",
                                        "ts": time.strftime("%H:%M:%S"),
                                    }
                                )
                            elif isinstance(snap.get("requests"), list):
                                for idx_s, sent in enumerate(snap["requests"], 1):
                                    if not isinstance(sent, dict):
                                        continue
                                    ent_copy = dict(sent)
                                    rid = str(ent_copy.get("request_id") or f"snap_{idx_s}")
                                    ent_copy["request_id"] = rid
                                    ent_copy["_rev"] = 1
                                    loaded_reqs.append(ent_copy)
                                if isinstance(snap.get("actions"), list):
                                    cur_tab.dev_actions = [
                                        a for a in snap["actions"] if isinstance(a, dict)
                                    ][:80]
                                if isinstance(snap.get("ws_frames"), list):
                                    cur_tab.dev_ws_frames = [
                                        f for f in snap["ws_frames"] if isinstance(f, dict)
                                    ][:300]
                            else:
                                raise ValueError("지원되지 않는 스냅샷/HAR 형식입니다.")

                            for lr in loaded_reqs[-200:]:
                                rid = str(lr["request_id"])
                                cur_tab.dev_req_by_id[rid] = lr
                                cur_tab.dev_requests.append(lr)
                            if len(cur_tab.dev_requests) > 200:
                                cur_tab.dev_requests = cur_tab.dev_requests[-200:]
                                cur_tab.dev_req_by_id = {
                                    str(x["request_id"]): x for x in cur_tab.dev_requests
                                }
                            cur_tab.dev_rev += 1
                            state["recording"] = False
                            _sync_requests(force=True)
                            _push_ui(
                                {
                                    "toast": f"📂 스냅샷/HAR {len(loaded_reqs)}건 불러오기 완료 (기록 일시정지됨)"
                                }
                            )
                        except Exception as exc:
                            _push_ui({"toast": f"스냅샷 불러오기 실패: {exc}"})
                except Exception:
                    pass

            if self._env:
                init_task = wv.EnsureCoreWebView2Async(self._env)
                init_aw = init_task.GetAwaiter()

                def _on_wv_ready() -> None:
                    try:
                        init_aw.GetResult()
                        if not wv.CoreWebView2:
                            return
                        wv.CoreWebView2.Settings.AreDefaultContextMenusEnabled = True
                        wv.CoreWebView2.WebMessageReceived += _on_ui_msg
                        wv.CoreWebView2.NavigateToString(self._resolve_inspector_html())
                    except Exception:
                        pass

                init_aw.OnCompleted(System.Action(_on_wv_ready))

            poll_timer = WinTimer()
            poll_timer.Interval = 500
            poll_timer.Tick += lambda _s, _e: _sync_requests(force=False)
            poll_timer.Start()

            def _on_inspector_closing(_s: Any, _e: Any) -> None:
                self._dev_inspector_open = False
                self._inspected_tab_id = ""
                if self._dev_inspector_dlg is dlg:
                    self._dev_inspector_dlg = None
                self._dev_inspector_notify = None
                self._dev_inspector_select_tab = None
                with contextlib.suppress(Exception):
                    poll_timer.Stop()
                    poll_timer.Dispose()
                with contextlib.suppress(Exception):
                    wv.Dispose()

            dlg.FormClosing += _on_inspector_closing
            self._register_aux_window(dlg)
            dlg.Show()

    return {
        name: fn
        for name, fn in _InspectorMethods.__dict__.items()
        if not name.startswith("__")
    }
