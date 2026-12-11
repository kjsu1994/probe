"""Media sniffer tracking, Media Studio downloader window, and Downloads menu UI."""
from __future__ import annotations

import contextlib
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urlparse

try:
    from pylauncher.browser.media_engine import (
        BROWSER_UA,
        DOM_MEDIA_SCAN_JS,
        FIND_TARGET_VIDEO_JS,
        _append_launcher_log,
        build_ytdlp_command,
        classify_media_content_type,
        detect_js_runtime,
        download_direct_media,
        download_hls_media,
        ensure_ytdlp_binary,
        extract_media_kind,
        find_ffmpeg_binary,
        format_netscape_cookies,
        normalize_media_url,
        parse_ytdlp_metadata,
        parse_ytdlp_progress,
        suggest_media_filename,
        summarize_ytdlp_error,
    )
    from pylauncher.browser.navigation_adblock import (
        YOUTUBE_HOSTS,
        BrowserTab,
        _apply_windows_dark_titlebar,
        _default_downloads_dir,
        _extract_host,
    )
except ImportError:
    from browser.media_engine import (  # type: ignore
        BROWSER_UA,
        DOM_MEDIA_SCAN_JS,
        FIND_TARGET_VIDEO_JS,
        _append_launcher_log,
        build_ytdlp_command,
        classify_media_content_type,
        detect_js_runtime,
        download_direct_media,
        download_hls_media,
        ensure_ytdlp_binary,
        extract_media_kind,
        find_ffmpeg_binary,
        format_netscape_cookies,
        normalize_media_url,
        parse_ytdlp_metadata,
        parse_ytdlp_progress,
        suggest_media_filename,
        summarize_ytdlp_error,
    )
    from browser.navigation_adblock import (  # type: ignore
        YOUTUBE_HOSTS,
        BrowserTab,
        _apply_windows_dark_titlebar,
        _default_downloads_dir,
        _extract_host,
    )


def build_media_studio_methods(deps: dict[str, Any]) -> dict[str, Any]:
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

    class _MediaStudioMethods:
        def _record_media_item(
            self,
            tab: BrowserTab,
            url: str,
            kind: str,
            *,
            title: str = "",
            poster: str = "",
            duration: str = "",
            playing: bool = False,
        ) -> None:
            if not url or not kind:
                return
            norm_url = normalize_media_url(url)
            for existing in tab.media_items:
                if existing.get("url") == norm_url:
                    if title and not existing.get("title"):
                        existing["title"] = title
                    if poster and not existing.get("poster"):
                        existing["poster"] = poster
                    if duration and not existing.get("duration"):
                        existing["duration"] = duration
                    if playing:
                        existing["playing"] = True
                    return
            if len(tab.media_items) >= 40:
                return
            tab.media_items.append(
                {
                    "url": norm_url,
                    "kind": kind,
                    "referer": tab.url or "",
                    "name": title or Path(urlparse(norm_url).path or "").name or kind.lower(),
                    "title": title,
                    "poster": poster,
                    "duration": duration,
                    "playing": playing,
                }
            )
            if tab.tab_id == self._active_tab_id:
                self._sync_nav_buttons()

        def _on_web_resource_response(self, tab: BrowserTab, ev: Any) -> None:
            """Detect extension-less or iframe-embedded HLS/DASH/MP4 streams via HTTP Content-Type."""
            try:
                if tab.pinned:
                    return
                resp = getattr(ev, "Response", None)
                req = getattr(ev, "Request", None)
                if resp is None or req is None:
                    return
                status = int(getattr(resp, "StatusCode", 0) or 0)
                if status < 200 or status >= 400:
                    return
                req_url = str(getattr(req, "Uri", "") or "").strip()
                if not req_url.startswith(("http://", "https://")):
                    return
                headers = getattr(resp, "Headers", None)
                if headers is None:
                    return
                ctype = ""
                try:
                    ctype = str(headers.GetHeader("Content-Type") or "")
                except Exception:
                    ctype = ""
                kind = classify_media_content_type(ctype, req_url)
                if not kind:
                    return
                if kind == "VIDEO":
                    try:
                        clen = int(str(headers.GetHeader("Content-Length") or "0") or 0)
                        if 0 < clen < 4096:
                            return
                    except Exception:
                        pass
                self._record_media_item(tab, req_url, kind)
            except Exception:
                pass

        def _resolve_media_studio_html(self) -> str:
            candidates = []
            meipass = getattr(sys, "_MEIPASS", None)
            if meipass:
                candidates.append(Path(meipass) / "pylauncher" / "assets" / "media_studio.html")
            candidates.append(Path(__file__).resolve().parents[1] / "assets" / "media_studio.html")
            candidates.append(Path(__file__).resolve().parent / "assets" / "media_studio.html")
            for path in candidates:
                if path.is_file():
                    return path.read_text(encoding="utf-8")
            return "<html><body style='background:#0b1222;color:#f1f5f9;font-family:sans-serif;padding:24px'>media_studio.html not found</body></html>"

        def _download_context_video(
            self, tab: BrowserTab, target_src: str = "", target_link: str = ""
        ) -> None:
            """Generic right-click video handler: detects the exact <video> under cursor and opens Media Studio for it."""
            if not tab or tab.pinned or not tab.core:
                self._open_media_downloader()
                return

            def _launch_with_meta(meta: Optional[dict[str, Any]]) -> None:
                direct_u = str((meta or {}).get("directUrl") or target_src or "").strip()
                post_u = str((meta or {}).get("postUrl") or "").strip()
                title = str((meta or {}).get("title") or "").strip()
                poster = str((meta or {}).get("poster") or "").strip()
                dur = str((meta or {}).get("duration") or "").strip()
                if direct_u and extract_media_kind(direct_u):
                    self._record_media_item(
                        tab,
                        direct_u,
                        extract_media_kind(direct_u),
                        title=title,
                        poster=poster,
                        duration=dur,
                        playing=True,
                    )
                chosen_url = post_u
                if not chosen_url and target_link and re.search(
                    r"/(reel|reels|p|watch|shorts|status|video|videos|tv)\b",
                    target_link,
                    re.IGNORECASE,
                ):
                    chosen_url = target_link
                self._open_media_downloader(
                    override_url=chosen_url,
                    override_title=title,
                )

            try:
                task = tab.core.ExecuteScriptAsync(FIND_TARGET_VIDEO_JS)
                awaiter = task.GetAwaiter()

                def _on_done() -> None:
                    meta_obj = None
                    try:
                        raw = str(awaiter.GetResult() or "")
                        parsed = json.loads(raw) if raw else None
                        if isinstance(parsed, dict):
                            meta_obj = parsed
                    except Exception:
                        meta_obj = None
                    try:
                        self.BeginInvoke(System.Action(lambda: _launch_with_meta(meta_obj)))
                    except Exception:
                        pass

                awaiter.OnCompleted(System.Action(_on_done))
            except Exception:
                _launch_with_meta(None)

        def _open_media_downloader(
            self, override_url: str = "", override_title: str = ""
        ) -> None:
            tab = self._active_tab()
            if not tab or tab.pinned:
                self._show_toast("웹 페이지 탭에서 영상 스튜디오를 실행해 주세요.")
                return
            if not self._env:
                self._show_toast("브라우저 엔진 초기화 후 다시 시도해 주세요.")
                return

            dlg = Form()
            dlg.Text = "Good ETC 미디어 스튜디오 (PIP · 배속 · 자동 영상 추출)"
            dlg.Width = 700
            dlg.Height = 560
            dlg.StartPosition = FormStartPosition.CenterParent
            dlg.BackColor = rgb("nav_bg", self._theme)
            dlg.ForeColor = rgb("text", self._theme)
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
                "ready": False,
                "busy": False,
                "scanning": False,
                "last_url": "",
                "last_direct_count": -1,
                "ytdlp_item": None,
                "direct_items": list(tab.media_items),
                "feed_items": [],
                "override_url": str(override_url or "").strip(),
                "override_title": str(override_title or "").strip(),
            }

            def _push_ui(payload: dict[str, Any]) -> None:
                def _apply() -> None:
                    try:
                        if not state["ready"] or dlg.IsDisposed or not wv.CoreWebView2:
                            return
                        js = f"window.__mediaStudioUpdate && window.__mediaStudioUpdate({json.dumps(payload, ensure_ascii=False)});"
                        wv.CoreWebView2.ExecuteScriptAsync(js)
                    except Exception:
                        pass

                try:
                    if not dlg.IsDisposed and dlg.IsHandleCreated:
                        dlg.BeginInvoke(System.Action(_apply))
                except Exception:
                    pass

            def _set_status(msg: str, *, kind: str = "", progress: Any = None) -> None:
                payload: dict[str, Any] = {"status": msg, "statusKind": kind}
                if progress is not None:
                    payload["progress"] = progress
                _push_ui(payload)

            def _export_tab_cookies_async(target_url: str) -> Optional[Path]:
                """Export current WebView2 tab cookies to a temporary Netscape file (skipped in Incognito)."""
                if tab.incognito or not tab.core:
                    return None
                done_ev = threading.Event()
                collected: list[dict[str, Any]] = []

                def _fetch_on_ui() -> None:
                    try:
                        cm = getattr(tab.core, "CookieManager", None)
                        if cm is None:
                            done_ev.set()
                            return
                        task = cm.GetCookiesAsync(target_url)
                        awaiter = task.GetAwaiter()

                        def _on_cookies_ready() -> None:
                            try:
                                raw_list = awaiter.GetResult()
                                if raw_list is not None:
                                    for ck in raw_list:
                                        try:
                                            exp_val = 0
                                            exp_obj = getattr(ck, "Expires", None)
                                            if exp_obj is not None:
                                                try:
                                                    from System import DateTimeOffset  # type: ignore

                                                    exp_val = int(DateTimeOffset(exp_obj).ToUnixTimeSeconds())
                                                except Exception:
                                                    exp_val = 0
                                            collected.append(
                                                {
                                                    "domain": str(getattr(ck, "Domain", "") or ""),
                                                    "path": str(getattr(ck, "Path", "/") or "/"),
                                                    "secure": bool(getattr(ck, "IsSecure", False)),
                                                    "expires": max(0, exp_val),
                                                    "name": str(getattr(ck, "Name", "") or ""),
                                                    "value": str(getattr(ck, "Value", "") or ""),
                                                }
                                            )
                                        except Exception:
                                            pass
                            except Exception:
                                pass
                            finally:
                                done_ev.set()

                        awaiter.OnCompleted(System.Action(_on_cookies_ready))
                    except Exception:
                        done_ev.set()

                try:
                    if not dlg.IsDisposed and dlg.IsHandleCreated:
                        dlg.BeginInvoke(System.Action(_fetch_on_ui))
                        done_ev.wait(timeout=3.0)
                except Exception:
                    return None

                if not collected:
                    return None
                try:
                    import tempfile

                    fd, tmp_name = tempfile.mkstemp(prefix="goodetc_cookies_", suffix=".txt")
                    os.close(fd)
                    cookie_path = Path(tmp_name)
                    cookie_path.write_text(format_netscape_cookies(collected), encoding="utf-8")
                    return cookie_path
                except Exception:
                    return None

            def _scan_all() -> None:
                if state["scanning"]:
                    return
                page_url = state["override_url"] or (tab.url or "")
                page_title = state["override_title"] or tab.title or "현재 웹 페이지"
                state["scanning"] = True
                state["last_url"] = tab.url or ""
                state["direct_items"] = list(tab.media_items)
                state["last_direct_count"] = len(state["direct_items"])
                _push_ui(
                    {
                        "theme": self._theme,
                        "pageTitle": page_title,
                        "pageUrl": page_url,
                        "dlDir": str(self._get_download_dir()),
                        "scanning": True,
                        "directItems": state["direct_items"],
                        "feedItems": state["feed_items"],
                        "status": "현재 페이지의 영상을 자동으로 분석하고 있습니다...",
                        "statusKind": "",
                        "progress": -1,
                    }
                )

                # 1. DOM media scan (direct mp4/m3u8/audio + visible feed video cards with thumbnails)
                dom_done_ev = threading.Event()
                if tab.core:
                    try:
                        task = tab.core.ExecuteScriptAsync(DOM_MEDIA_SCAN_JS)
                        awaiter = task.GetAwaiter()

                        def _on_dom_done() -> None:
                            try:
                                raw_res = str(awaiter.GetResult() or "")
                                parsed = json.loads(raw_res) if raw_res else {}
                                direct_list = (
                                    parsed.get("direct", [])
                                    if isinstance(parsed, dict)
                                    else (parsed if isinstance(parsed, list) else [])
                                )
                                feed_list = (
                                    parsed.get("feedVideos", [])
                                    if isinstance(parsed, dict)
                                    else []
                                )
                                for entry in direct_list:
                                    if isinstance(entry, dict) and entry.get("url"):
                                        u = str(entry["url"])
                                        k = extract_media_kind(u) or str(entry.get("kind") or "VIDEO")
                                        self._record_media_item(
                                            tab,
                                            u,
                                            k,
                                            title=str(entry.get("title") or ""),
                                            poster=str(entry.get("poster") or ""),
                                            duration=str(entry.get("duration") or ""),
                                            playing=bool(entry.get("playing", False)),
                                        )
                                if isinstance(feed_list, list):
                                    state["feed_items"] = [
                                        it for it in feed_list if isinstance(it, dict) and it.get("url")
                                    ]
                            except Exception:
                                pass
                            finally:
                                state["direct_items"] = list(tab.media_items)
                                _push_ui(
                                    {
                                        "directItems": state["direct_items"],
                                        "feedItems": state["feed_items"],
                                    }
                                )
                                dom_done_ev.set()

                        awaiter.OnCompleted(System.Action(_on_dom_done))
                    except Exception:
                        dom_done_ev.set()
                else:
                    dom_done_ev.set()

                # 2. Background yt-dlp metadata auto-probe (YouTube / SNS / embedded players)
                def _probe_worker() -> None:
                    import subprocess

                    dom_done_ev.wait(timeout=2.0)
                    cookie_file: Optional[Path] = None
                    found_item: Optional[dict[str, Any]] = None
                    last_probe_err = ""
                    probe_url = page_url
                    # If on an SNS feed root (e.g. instagram.com/ or /reels/), auto-pick the currently playing/top visible post URL
                    if state["feed_items"] and not state["override_url"]:
                        p_path = (urlparse(probe_url).path or "/").rstrip("/")
                        if p_path in ("", "/reels", "/explore", "/home"):
                            probe_url = str(state["feed_items"][0].get("url") or probe_url)
                            state["override_url"] = probe_url
                    try:
                        if probe_url.startswith(("http://", "https://")):
                            ytdlp_bin = ensure_ytdlp_binary(
                                on_status=lambda m: _set_status(m)
                            )
                            cookie_file = _export_tab_cookies_async(probe_url)
                            js_rt = detect_js_runtime()
                            ffmpeg_ok = bool(find_ffmpeg_binary())

                            def _probe_once(fallback: bool) -> Optional[dict[str, Any]]:
                                nonlocal last_probe_err
                                cmd = [
                                    str(ytdlp_bin),
                                    "--dump-single-json",
                                    "--no-playlist",
                                    "--no-warnings",
                                    "--skip-download",
                                    "--user-agent",
                                    BROWSER_UA,
                                    "--referer",
                                    probe_url,
                                ]
                                if cookie_file:
                                    cmd.extend(["--cookies", str(cookie_file)])
                                if js_rt:
                                    cmd.extend(["--js-runtimes", js_rt])
                                if fallback:
                                    cmd.append("--no-check-certificates")
                                    host = _extract_host(probe_url)
                                    if host in YOUTUBE_HOSTS or host.endswith(".youtube.com") or host == "youtu.be":
                                        cmd.extend(["--extractor-args", "youtube:player_client=android,web"])
                                cmd.append(probe_url)
                                res = subprocess.run(
                                    cmd,
                                    capture_output=True,
                                    text=True,
                                    encoding="utf-8",
                                    errors="replace",
                                    timeout=25,
                                    creationflags=0x08000000 if os.name == "nt" else 0,
                                )
                                if res.returncode == 0 and res.stdout.strip():
                                    for ln in reversed(res.stdout.splitlines()):
                                        ln = ln.strip()
                                        if ln.startswith("{") and ln.endswith("}"):
                                            data = json.loads(ln)
                                            meta = parse_ytdlp_metadata(data, ffmpeg_available=ffmpeg_ok)
                                            if meta:
                                                return meta
                                elif res.stderr.strip():
                                    err_lines = [l.strip() for l in res.stderr.splitlines() if l.strip()]
                                    last_probe_err = summarize_ytdlp_error(err_lines, res.returncode)
                                    _append_launcher_log(
                                        f"yt-dlp probe failed ({probe_url}): {' | '.join(err_lines[-3:])}",
                                        error=True,
                                    )
                                return None

                            found_item = _probe_once(False)
                            if not found_item:
                                found_item = _probe_once(True)
                    except Exception as exc:
                        last_probe_err = str(exc)
                        _append_launcher_log(f"yt-dlp auto-probe error: {exc}", error=True)
                    finally:
                        if cookie_file:
                            with contextlib.suppress(Exception):
                                cookie_file.unlink(missing_ok=True)
                        state["ytdlp_item"] = found_item
                        state["direct_items"] = list(tab.media_items)
                        state["scanning"] = False
                        total = (1 if found_item else 0) + len(state["feed_items"]) + len(state["direct_items"])
                        if total > 0:
                            status_msg = f"총 {total}개의 영상을 감지했습니다. 원하는 영상을 선택해 다운로드하세요."
                            status_kind = "ok"
                        elif last_probe_err:
                            status_msg = f"자동 추출 실패: {last_probe_err} (영상 위에서 우클릭 → '🎬 이 영상 다운로드'를 사용해 보세요)"
                            status_kind = "error"
                        else:
                            status_msg = "감지된 영상이 없습니다. 영상을 재생하거나 영상 위에서 우클릭 → '🎬 이 영상 다운로드'를 눌러보세요."
                            status_kind = ""
                        _push_ui(
                            {
                                "scanning": False,
                                "pageUrl": probe_url,
                                "ytdlpItem": found_item,
                                "feedItems": state["feed_items"],
                                "directItems": state["direct_items"],
                                "status": status_msg,
                                "statusKind": status_kind,
                            }
                        )

                threading.Thread(target=_probe_worker, daemon=True).start()

            def _download_direct(index: int) -> None:
                if state["busy"] or index < 0 or index >= len(state["direct_items"]):
                    return
                item = state["direct_items"][index]
                state["busy"] = True
                _push_ui({"busy": True, "progress": 5, "status": "직접 미디어 다운로드 시작...", "statusKind": ""})
                dl_dir = self._get_download_dir()
                fname = suggest_media_filename(item["url"], tab.title, item["kind"])
                dest = dl_dir / fname

                def _worker() -> None:
                    try:
                        def _on_st(msg: str) -> None:
                            m = re.search(r"(\d+)%", msg)
                            pct = int(m.group(1)) if m else None
                            _set_status(msg, progress=pct)

                        if item["kind"] in ("HLS", "DASH"):
                            # Prefer yt-dlp + embedded ffmpeg so HLS/DASH converts cleanly into a playable MP4
                            saved = None
                            cookie_file: Optional[Path] = None
                            try:
                                import subprocess

                                ytdlp_bin = ensure_ytdlp_binary(on_status=_on_st)
                                ffmpeg_path = find_ffmpeg_binary()
                                ref_url = item.get("referer") or tab.url or ""
                                cookie_file = _export_tab_cookies_async(ref_url or item["url"])
                                out_tpl = str(dl_dir / f"{dest.stem}.%(ext)s")
                                cmd = [
                                    str(ytdlp_bin),
                                    "--newline",
                                    "--no-playlist",
                                    "--no-check-certificates",
                                    "--user-agent",
                                    BROWSER_UA,
                                    "-o",
                                    out_tpl,
                                ]
                                if ref_url:
                                    cmd.extend(["--referer", ref_url])
                                if cookie_file:
                                    cmd.extend(["--cookies", str(cookie_file)])
                                if ffmpeg_path:
                                    cmd.extend(
                                        [
                                            "--ffmpeg-location",
                                            str(ffmpeg_path.parent),
                                            "--merge-output-format",
                                            "mp4",
                                            "--remux-video",
                                            "mp4",
                                        ]
                                    )
                                cmd.append(item["url"])
                                _set_status("HLS/DASH 스트림을 MP4로 변환 다운로드 중...", progress=10)
                                proc = subprocess.Popen(
                                    cmd,
                                    stdout=subprocess.PIPE,
                                    stderr=subprocess.STDOUT,
                                    text=True,
                                    encoding="utf-8",
                                    errors="replace",
                                    creationflags=0x08000000 if os.name == "nt" else 0,
                                )
                                if proc.stdout:
                                    for ln in proc.stdout:
                                        clean = ln.strip()
                                        prog = parse_ytdlp_progress(clean)
                                        if prog:
                                            _set_status(prog["text"], progress=prog["percent"])
                                if proc.wait() == 0:
                                    mp4_cand = dl_dir / f"{dest.stem}.mp4"
                                    saved = mp4_cand if mp4_cand.is_file() else dest
                            except Exception:
                                saved = None
                            finally:
                                if cookie_file:
                                    with contextlib.suppress(Exception):
                                        cookie_file.unlink(missing_ok=True)
                            if saved is None:
                                if item["kind"] == "HLS":
                                    saved = download_hls_media(
                                        item["url"],
                                        dest,
                                        referer=item.get("referer") or tab.url or "",
                                        on_status=_on_st,
                                    )
                                else:
                                    saved = download_direct_media(
                                        item["url"],
                                        dest,
                                        referer=item.get("referer") or tab.url or "",
                                        on_status=_on_st,
                                    )
                        else:
                            saved = download_direct_media(
                                item["url"],
                                dest,
                                referer=item.get("referer") or tab.url or "",
                                on_status=_on_st,
                            )
                        _set_status(f"완료! 저장 위치: {saved.name}", kind="ok", progress=100)
                        self.BeginInvoke(
                            System.Action(
                                lambda: self._show_toast(f"🎬 영상 저장 완료: {saved.name}", 3.5)
                            )
                        )
                    except Exception as exc:
                        _set_status(f"다운로드 실패: {exc}", kind="error", progress=-1)
                    finally:
                        state["busy"] = False
                        _push_ui({"busy": False})

                threading.Thread(target=_worker, daemon=True).start()

            def _download_ytdlp(
                format_spec: str = "",
                audio_only: bool = False,
                label: str = "",
                target_url: str = "",
            ) -> None:
                if state["busy"]:
                    return
                page_url = str(target_url or state["override_url"] or tab.url or "").strip()
                if not page_url.startswith(("http://", "https://")):
                    _set_status("유효한 웹 페이지 주소가 아닙니다.", kind="error")
                    return
                state["busy"] = True
                dl_dir = self._get_download_dir()
                _push_ui(
                    {
                        "busy": True,
                        "progress": 5,
                        "status": f"다운로드 준비 중... ({label or '최고 화질'})",
                        "statusKind": "",
                    }
                )

                def _run_ytdlp_once(cmd: list[str]) -> tuple[int, list[str]]:
                    import subprocess

                    proc = subprocess.Popen(
                        cmd,
                        stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        creationflags=0x08000000 if os.name == "nt" else 0,
                    )
                    lines: list[str] = []
                    if proc.stdout:
                        for line in proc.stdout:
                            clean = line.strip()
                            if clean:
                                lines.append(clean)
                                prog = parse_ytdlp_progress(clean)
                                if prog:
                                    _set_status(prog["text"], progress=prog["percent"])
                                elif "[info]" in clean or "[Merger]" in clean:
                                    _set_status(clean[:95])
                    return proc.wait(), lines

                def _worker() -> None:
                    import shutil

                    cookie_file: Optional[Path] = None
                    try:
                        ytdlp_bin = ensure_ytdlp_binary(on_status=lambda m: _set_status(m))
                        cookie_file = _export_tab_cookies_async(page_url)
                        ffmpeg_path = find_ffmpeg_binary()
                        js_rt = detect_js_runtime()
                        out_tpl = str(dl_dir / "%(title).60s_%(id)s.%(ext)s")

                        _set_status(f"영상 추출 및 다운로드 중... ({label or '최고 화질'})")
                        cmd1 = build_ytdlp_command(
                            ytdlp_bin,
                            page_url,
                            out_tpl,
                            ffmpeg_path=ffmpeg_path,
                            js_runtime=js_rt,
                            cookies_file=cookie_file,
                            referer=page_url,
                            fallback_mode=False,
                            format_spec=format_spec or None,
                            audio_only=audio_only,
                        )
                        rc, lines = _run_ytdlp_once(cmd1)
                        if rc != 0:
                            _append_launcher_log(
                                f"yt-dlp 1st attempt failed (rc={rc}): {' | '.join(lines[-4:])}",
                                error=True,
                            )
                            _set_status("호환 모드로 자동 재시도 중... (yt-dlp)")
                            cmd2 = build_ytdlp_command(
                                ytdlp_bin,
                                page_url,
                                out_tpl,
                                ffmpeg_path=ffmpeg_path,
                                js_runtime=js_rt,
                                cookies_file=cookie_file,
                                referer=page_url,
                                fallback_mode=True,
                                audio_only=audio_only,
                            )
                            rc, lines = _run_ytdlp_once(cmd2)

                        if rc == 0:
                            _set_status(f"다운로드 완료! 저장 폴더: {dl_dir}", kind="ok", progress=100)
                            self.BeginInvoke(
                                System.Action(
                                    lambda: self._show_toast("🎬 페이지 영상 다운로드 완료!", 3.5)
                                )
                            )
                        else:
                            _append_launcher_log(
                                f"yt-dlp failed for {page_url} (rc={rc}):\n" + "\n".join(lines[-12:]),
                                error=True,
                            )
                            summary = summarize_ytdlp_error(lines, rc)
                            _set_status(f"추출 실패: {summary}", kind="error", progress=-1)
                    except Exception as exc:
                        _append_launcher_log(
                            f"yt-dlp exception for {page_url}: {exc}\n{traceback.format_exc()}",
                            error=True,
                        )
                        _set_status(f"yt-dlp 오류: {exc}", kind="error", progress=-1)
                    finally:
                        if cookie_file:
                            with contextlib.suppress(Exception):
                                cookie_file.unlink(missing_ok=True)
                        state["busy"] = False
                        _push_ui({"busy": False})

                threading.Thread(target=_worker, daemon=True).start()

            def _on_media_ui_msg(_s: Any, ev: Any) -> None:
                try:
                    msg = json.loads(str(ev.TryGetWebMessageAsString() or "{}"))
                    mtype = str(msg.get("type") or "")
                    if mtype == "ready":
                        state["ready"] = True
                        _scan_all()
                    elif mtype == "rescan":
                        _scan_all()
                    elif mtype == "pip" and tab.core:
                        tab.core.ExecuteScriptAsync(
                            "(() => { const v = document.querySelector('video'); "
                            "if (!v) return; if (document.pictureInPictureElement) document.exitPictureInPicture(); "
                            "else if (v.requestPictureInPicture) v.requestPictureInPicture(); })()"
                        )
                        self._show_toast("📺 영상 PIP 모드 전환")
                    elif mtype == "speed" and tab.core:
                        try:
                            rate = max(0.25, min(4.0, float(msg.get("rate") or 1.0)))
                        except Exception:
                            rate = 1.0
                        tab.core.ExecuteScriptAsync(
                            f"document.querySelectorAll('video,audio').forEach(m => {{ m.playbackRate = {rate}; }});"
                        )
                        self._show_toast(f"🎬 영상 재생 배속 {rate}x 적용")
                    elif mtype == "download-ytdlp":
                        _download_ytdlp(
                            format_spec=str(msg.get("format_spec") or ""),
                            audio_only=bool(msg.get("audio_only", False)),
                            label=str(msg.get("label") or ""),
                        )
                    elif mtype == "download-feed-ytdlp":
                        _download_ytdlp(
                            format_spec="",
                            audio_only=False,
                            label=str(msg.get("title") or "선택 영상"),
                            target_url=str(msg.get("url") or ""),
                        )
                    elif mtype == "download-direct":
                        _download_direct(int(msg.get("index", -1)))
                    elif mtype == "copy-url":
                        idx = int(msg.get("index", -1))
                        if 0 <= idx < len(state["direct_items"]):
                            target_u = str(state["direct_items"][idx].get("url") or "")
                        else:
                            target_u = tab.url or ""
                        if target_u:
                            Clipboard.SetText(target_u)
                            _set_status("URL을 클립보드에 복사했습니다.", kind="ok")
                    elif mtype == "open-folder":
                        os.startfile(str(self._get_download_dir()))
                except Exception:
                    pass

            init_task = wv.EnsureCoreWebView2Async(self._env)
            init_aw = init_task.GetAwaiter()

            def _on_wv_ready() -> None:
                try:
                    init_aw.GetResult()
                    if not wv.CoreWebView2:
                        return
                    wv.CoreWebView2.Settings.AreDefaultContextMenusEnabled = False
                    wv.CoreWebView2.WebMessageReceived += _on_media_ui_msg
                    wv.CoreWebView2.NavigateToString(self._resolve_media_studio_html())
                except Exception:
                    pass

            def _auto_sync_tick(_s: Any = None, _e: Any = None) -> None:
                try:
                    if not state["ready"] or dlg.IsDisposed:
                        return
                    cur_url = tab.url or ""
                    cur_direct = list(tab.media_items)
                    # If user navigated to another video/page, auto-rescan
                    if cur_url and cur_url != state["last_url"] and not state["scanning"] and not state["busy"]:
                        state["ytdlp_item"] = None
                        _scan_all()
                        return
                    # If new direct media stream appeared while playing, update immediately
                    if len(cur_direct) != state["last_direct_count"]:
                        state["direct_items"] = cur_direct
                        state["last_direct_count"] = len(cur_direct)
                        _push_ui({"directItems": cur_direct})
                except Exception:
                    pass

            sync_timer = WinTimer()
            sync_timer.Interval = 2500
            sync_timer.Tick += _auto_sync_tick
            sync_timer.Start()

            init_aw.OnCompleted(System.Action(_on_wv_ready))
            dlg.FormClosing += lambda _s, _e: (sync_timer.Stop(), wv.Dispose())
            self._register_aux_window(dlg)
            dlg.Show()

        def _open_downloads(self) -> None:
            dl_dir = self._get_download_dir()
            menu = ContextMenuStrip()

            def _show_list(_s: Any, _e: Any) -> None:
                t = self._active_tab()
                if t and t.core and hasattr(t.core, "OpenDefaultDownloadDialog"):
                    try:
                        t.core.OpenDefaultDownloadDialog()
                        return
                    except Exception:
                        pass
                try:
                    os.startfile(str(dl_dir))
                except Exception:
                    pass

            def _open_folder(_s: Any, _e: Any) -> None:
                try:
                    os.startfile(str(self._get_download_dir()))
                except Exception:
                    pass

            def _change_dir(_s: Any, _e: Any) -> None:
                fbd = FolderBrowserDialog()
                fbd.Description = "다운로드 파일을 저장할 폴더를 선택하세요."
                fbd.SelectedPath = str(self._get_download_dir())
                if fbd.ShowDialog(self) == DialogResult.OK and fbd.SelectedPath:
                    chosen = Path(str(fbd.SelectedPath))
                    self._set_download_dir(chosen)
                    self._show_toast(f"다운로드 경로 변경: {chosen}")

            def _reset_dir(_s: Any, _e: Any) -> None:
                default_dl = _default_downloads_dir()
                self._set_download_dir(default_dl)
                self._show_toast(f"기본 다운로드 경로 복원: {default_dl}")

            mi_list = ToolStripMenuItem("다운로드 목록 보기")
            mi_list.Click += _show_list
            mi_open = ToolStripMenuItem(f"저장 폴더 열기 ({dl_dir.name})")
            mi_open.Click += _open_folder
            mi_change = ToolStripMenuItem("다운로드 저장 경로 변경...")
            mi_change.Click += _change_dir
            mi_reset = ToolStripMenuItem("기본 경로(Downloads)로 초기화")
            mi_reset.Click += _reset_dir

            menu.Items.Add(mi_list)
            menu.Items.Add(mi_open)
            menu.Items.Add(ToolStripSeparator())
            menu.Items.Add(mi_change)
            menu.Items.Add(mi_reset)
            menu.Show(self._btn_dl, Point(0, self._btn_dl.Height))

    return {
        name: fn
        for name, fn in _MediaStudioMethods.__dict__.items()
        if not name.startswith("__")
    }
