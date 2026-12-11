"""Webpage context menu, Studio Power Hub (⚡), screenshots/PDF, AI/Memo clip, X-Ray, and Monitor Wall UI."""
from __future__ import annotations

import base64
import json
import re
import time
from pathlib import Path
from typing import Any, Callable, Optional
from urllib.parse import quote_plus

try:
    from pylauncher.browser.media_engine import _append_launcher_log, extract_media_kind
    from pylauncher.browser.navigation_adblock import (
        BrowserTab,
        _apply_windows_dark_titlebar,
        _extract_host,
        normalize_navigation_input,
    )
except ImportError:
    from browser.media_engine import _append_launcher_log, extract_media_kind  # type: ignore
    from browser.navigation_adblock import (  # type: ignore
        BrowserTab,
        _apply_windows_dark_titlebar,
        _extract_host,
        normalize_navigation_input,
    )


def build_studio_feature_methods(deps: dict[str, Any]) -> dict[str, Any]:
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

    class _StudioFeatureMethods:
        # ---- Native Webpage Right-Click Context Menu ----
        def _on_web_context_menu(self, tab: BrowserTab, ev: Any) -> None:
            if not self._env or not tab.core:
                return
            try:
                target = ev.ContextMenuTarget
                sel_text = ""
                try:
                    if getattr(target, "HasSelection", False):
                        sel_text = str(getattr(target, "SelectionText", "") or "").strip()
                except Exception:
                    sel_text = ""

                items = ev.MenuItems

                def _mk_cmd(label: str, cb: Callable[[], None]) -> Any:
                    mi = self._env.CreateContextMenuItem(
                        label, None, CoreWebView2ContextMenuItemKind.Command
                    )
                    mi.CustomItemSelected += lambda _s, _e: cb()
                    return mi

                def _mk_sep() -> Any:
                    return self._env.CreateContextMenuItem(
                        "", None, CoreWebView2ContextMenuItemKind.Separator
                    )

                insert_at = 0
                # Generic right-click video download (guarded so it can never disrupt existing menu items)
                try:
                    target_kind_str = str(getattr(target, "Kind", "") or "")
                    target_src = ""
                    if getattr(target, "HasSourceUri", False):
                        target_src = str(getattr(target, "SourceUri", "") or "").strip()
                    target_link = ""
                    if getattr(target, "HasLinkUri", False):
                        target_link = str(getattr(target, "LinkUri", "") or "").strip()
                    is_video_ctx = (
                        "video" in target_kind_str.lower()
                        or bool(extract_media_kind(target_src))
                        or bool(tab.media_items)
                        or any(
                            h in (_extract_host(tab.url) or "")
                            for h in ("instagram.com", "youtube.com", "youtu.be", "tiktok.com", "x.com", "twitter.com", "facebook.com", "vimeo.com")
                        )
                    )
                    if not tab.pinned and is_video_ctx:
                        items.Insert(
                            insert_at,
                            _mk_cmd(
                                "🎬 이 영상 다운로드 (미디어 스튜디오)",
                                lambda _t=tab, _src=target_src, _lnk=target_link: self._download_context_video(_t, _src, _lnk),
                            ),
                        )
                        insert_at += 1
                        items.Insert(insert_at, _mk_sep())
                        insert_at += 1
                except Exception as ctx_exc:
                    _append_launcher_log(f"video context menu check skipped: {ctx_exc}", error=True)

                if sel_text:
                    items.Insert(
                        insert_at,
                        _mk_cmd(
                            "✂ 선택한 내용 → Good ETC 메모 저장",
                            lambda _txt=sel_text: self._clip_to_memo(tab, selected_text=_txt),
                        ),
                    )
                    insert_at += 1
                    items.Insert(
                        insert_at,
                        _mk_cmd(
                            "✨ 선택한 내용 → Good ETC AI 요약",
                            lambda _txt=sel_text: self._summarize_with_ai(tab, selected_text=_txt),
                        ),
                    )
                    insert_at += 1
                    items.Insert(insert_at, _mk_sep())
                    insert_at += 1

                sub = self._env.CreateContextMenuItem(
                    "✦ Good ETC 스튜디오 도구",
                    None,
                    CoreWebView2ContextMenuItemKind.Submenu,
                )
                sub_items = sub.Children
                sub_items.Add(
                    _mk_cmd(
                        "📸 현재 화면 캡처 (클립보드 복사)",
                        lambda: self._capture_viewport_clipboard(tab),
                    )
                )
                sub_items.Add(
                    _mk_cmd(
                        "📸 스크롤 전체 페이지 캡처 (PNG)",
                        lambda: self._capture_full_page_png(tab),
                    )
                )
                sub_items.Add(
                    _mk_cmd("📄 이 페이지 PDF로 저장", lambda: self._save_tab_pdf(tab))
                )
                sub_items.Add(_mk_sep())
                sub_items.Add(
                    _mk_cmd(
                        "✂ 이 페이지 → Good ETC 메모 클립",
                        lambda: self._clip_to_memo(tab),
                    )
                )
                sub_items.Add(
                    _mk_cmd(
                        "✨ 이 페이지 → Good ETC AI 3줄 요약",
                        lambda: self._summarize_with_ai(tab),
                    )
                )
                sub_items.Add(_mk_sep())
                dark_lbl = (
                    "🌙 강제 다크모드 끄기" if tab.force_dark else "🌙 강제 다크모드 켜기"
                )
                sub_items.Add(_mk_cmd(dark_lbl, lambda: self._toggle_force_dark(tab)))
                copy_lbl = (
                    "🔓 복사·우클릭 방지 해제 (적용됨)"
                    if tab.copy_unlocked
                    else "🔓 복사·우클릭 방지 해제"
                )
                sub_items.Add(_mk_cmd(copy_lbl, lambda: self._toggle_copy_unlock(tab)))
                sub_items.Add(
                    _mk_cmd(
                        "👁 숨김 UI 요소 한 번에 표시 (1회 실행)",
                        lambda: self._reveal_hidden_ui_once(tab),
                    )
                )
                sub_items.Add(
                    _mk_cmd(
                        "🎬 영상 PIP · 4배속 · 다운로드...",
                        lambda: self._open_media_downloader(),
                    )
                )
                sub_items.Add(
                    _mk_cmd(
                        "🛠 개발자 네트워크 인스펙터 (Ctrl+Shift+D)",
                        lambda: self._open_dev_inspector(),
                    )
                )
                items.Insert(insert_at, sub)
                items.Insert(insert_at + 1, _mk_sep())
            except Exception:
                pass

        # ---- Studio Power Hub (⚡) & Exclusive Browser Features ----
        def _open_studio_hub(self) -> None:
            tab = self._active_tab()
            is_web = bool(tab and not tab.pinned and tab.core)
            menu = ContextMenuStrip()

            mi_top = ToolStripMenuItem(
                f"{'✓ ' if self._always_on_top else ''}📌 항상 위 고정 (Ctrl+Shift+P)"
            )
            mi_top.Click += lambda _s, _e: self._toggle_always_on_top()
            menu.Items.Add(mi_top)

            mi_op = ToolStripMenuItem(f"🪟 창 투명도 (현재 {self._opacity_pct}%)")
            for pct in (100, 90, 80, 70):
                sub = ToolStripMenuItem(
                    f"{'✓ ' if self._opacity_pct == pct else ''}{pct}%"
                    + (" (불투명)" if pct == 100 else "")
                )
                sub.Click += lambda _s, _e, _p=pct: self._set_opacity(_p)
                mi_op.DropDownItems.Add(sub)
            menu.Items.Add(mi_op)

            cur_zoom_pct = int(round(self._global_zoom * 100))
            mi_zoom = ToolStripMenuItem(
                f"🔍 전체 화면 배율: {cur_zoom_pct}% (클릭 시 100% 초기화)"
            )
            mi_zoom.Click += lambda _s, _e: self._set_global_zoom(1.0)
            menu.Items.Add(mi_zoom)

            mi_bbar = ToolStripMenuItem(
                f"{'✓ ' if self._bookmarks_bar.Visible else ''}☆ 즐겨찾기 바 표시 (Ctrl+Shift+B)"
            )
            mi_bbar.Click += lambda _s, _e: self._toggle_bookmarks_bar()
            menu.Items.Add(mi_bbar)

            mi_popup = ToolStripMenuItem(
                f"{'✓ ' if self._allow_popups else ''}🪟 팝업 창 허용 (SSO·결제·그룹웨어 팝업)"
            )
            mi_popup.Click += lambda _s, _e: self._toggle_allow_popups()
            menu.Items.Add(mi_popup)

            menu.Items.Add(ToolStripSeparator())

            mi_cap_view = ToolStripMenuItem("📸 현재 화면 캡처 (클립보드 복사)")
            mi_cap_view.Enabled = bool(tab and tab.core)
            mi_cap_view.Click += lambda _s, _e: self._capture_viewport_clipboard(tab)
            menu.Items.Add(mi_cap_view)

            mi_cap_full = ToolStripMenuItem("📸 스크롤 전체 페이지 캡처 (PNG 저장)")
            mi_cap_full.Enabled = bool(tab and tab.core)
            mi_cap_full.Click += lambda _s, _e: self._capture_full_page_png(tab)
            menu.Items.Add(mi_cap_full)

            mi_pdf = ToolStripMenuItem("📄 현재 페이지 PDF로 저장")
            mi_pdf.Enabled = bool(tab and tab.core)
            mi_pdf.Click += lambda _s, _e: self._save_tab_pdf(tab)
            menu.Items.Add(mi_pdf)

            menu.Items.Add(ToolStripSeparator())

            mi_memo = ToolStripMenuItem("✂ 현재 페이지 → Good ETC 메모 클립")
            mi_memo.Enabled = is_web
            mi_memo.Click += lambda _s, _e: self._clip_to_memo(tab)
            menu.Items.Add(mi_memo)

            mi_ai = ToolStripMenuItem("✨ 현재 페이지 → Good ETC AI 3줄 요약")
            mi_ai.Enabled = is_web
            mi_ai.Click += lambda _s, _e: self._summarize_with_ai(tab)
            menu.Items.Add(mi_ai)

            menu.Items.Add(ToolStripSeparator())

            mi_dark = ToolStripMenuItem(
                f"{'✓ ' if (tab and tab.force_dark) else ''}🌙 이 탭 강제 다크모드"
            )
            mi_dark.Enabled = is_web
            mi_dark.Click += lambda _s, _e: self._toggle_force_dark(tab)
            menu.Items.Add(mi_dark)

            mi_copy = ToolStripMenuItem(
                f"{'✓ ' if (tab and tab.copy_unlocked) else ''}🔓 복사·우클릭 방지 해제"
            )
            mi_copy.Enabled = is_web
            mi_copy.Click += lambda _s, _e: self._toggle_copy_unlock(tab)
            menu.Items.Add(mi_copy)

            mi_xray = ToolStripMenuItem("👁 숨김 UI 요소 한 번에 표시 (1회 실행)")
            mi_xray.Enabled = is_web
            mi_xray.Click += lambda _s, _e: self._reveal_hidden_ui_once(tab)
            menu.Items.Add(mi_xray)

            menu.Items.Add(ToolStripSeparator())

            mi_incog = ToolStripMenuItem("🕵 시크릿 탭 열기 (Ctrl+Shift+N)")
            mi_incog.Click += lambda _s, _e: self._open_incognito_tab()
            menu.Items.Add(mi_incog)

            mi_pw = ToolStripMenuItem("🔑 저장된 비밀번호 관리 (DPAPI)")
            mi_pw.Click += lambda _s, _e: self._open_password_manager()
            menu.Items.Add(mi_pw)

            menu.Items.Add(ToolStripSeparator())

            mi_dev = ToolStripMenuItem("🛠 개발자 시나리오 · API 인스펙터 (Ctrl+Shift+D)")
            mi_dev.Click += lambda _s, _e: self._open_dev_inspector()
            menu.Items.Add(mi_dev)

            mi_wall = ToolStripMenuItem("🖥 멀티 관제 보드 (독립 WebView2 그리드)")
            mi_w2 = ToolStripMenuItem("2분할 관제 보드 (좌 / 우)")
            mi_w2.Click += lambda _s, _e: self._open_monitor_wall(2, 1)
            mi_w4 = ToolStripMenuItem("4분할 관제 보드 (2 × 2)")
            mi_w4.Click += lambda _s, _e: self._open_monitor_wall(2, 2)
            mi_wall.DropDownItems.Add(mi_w2)
            mi_wall.DropDownItems.Add(mi_w4)
            menu.Items.Add(mi_wall)

            mi_f12 = ToolStripMenuItem("⚙ Chromium 기본 DevTools 열기 (F12)")
            mi_f12.Enabled = bool(tab and tab.core)
            mi_f12.Click += lambda _s, _e: self._open_builtin_devtools()
            menu.Items.Add(mi_f12)

            menu.Show(self._btn_studio, Point(0, self._btn_studio.Height))

        def _toggle_bookmarks_bar(self) -> None:
            self._bookmarks_bar.Visible = not self._bookmarks_bar.Visible
            self._show_toast(
                "☆ 즐겨찾기 바 표시됨"
                if self._bookmarks_bar.Visible
                else "☆ 즐겨찾기 바 숨김 (☆ 우클릭 또는 Ctrl+Shift+B로 다시 표시)"
            )

        def _on_fav_btn_mouse_down(self, _s: Any, e: Any) -> None:
            if e.Button != MouseButtons.Right:
                return
            menu = ContextMenuStrip()
            mi_bar = ToolStripMenuItem(
                "✓ 즐겨찾기 바 숨기기 (Ctrl+Shift+B)"
                if self._bookmarks_bar.Visible
                else "☆ 즐겨찾기 바 다시 보이기 (Ctrl+Shift+B)"
            )
            mi_bar.Click += lambda _ms, _me: self._toggle_bookmarks_bar()
            mi_add = ToolStripMenuItem("새 즐겨찾기 직접 추가...")
            mi_add.Click += lambda _ms, _me: self._open_bookmark_editor(None)
            menu.Items.Add(mi_bar)
            menu.Items.Add(ToolStripSeparator())
            menu.Items.Add(mi_add)
            menu.Show(self._btn_fav, Point(0, self._btn_fav.Height))

        def _toggle_always_on_top(self) -> None:
            self._always_on_top = not self._always_on_top
            self.TopMost = self._always_on_top
            self._sync_nav_buttons()
            self._show_toast(
                "📌 항상 위 고정 ON (Ctrl+Shift+P로 해제)"
                if self._always_on_top
                else "📌 항상 위 고정 해제"
            )

        def _set_opacity(self, pct: int) -> None:
            clamped = max(50, min(100, int(pct)))
            self._opacity_pct = clamped
            self.Opacity = clamped / 100.0
            self._sync_nav_buttons()
            self._show_toast(f"🪟 창 투명도 {clamped}% 적용")

        def _capture_viewport_clipboard(self, tab: Optional[BrowserTab]) -> None:
            if not tab or not tab.core:
                return
            try:
                ms = MemoryStream()
                task = tab.core.CapturePreviewAsync(
                    CoreWebView2CapturePreviewImageFormat.Png, ms
                )
                awaiter = task.GetAwaiter()

                def _on_done() -> None:
                    try:
                        awaiter.GetResult()
                        ms.Position = 0
                        img = Image.FromStream(ms)
                        Clipboard.SetImage(img)
                        img.Dispose()
                        ms.Dispose()
                        self._show_toast("📸 현재 화면을 클립보드에 복사했습니다 (Ctrl+V 붙여넣기)", 2.8)
                    except Exception as exc:
                        self._show_toast(f"캡처 실패: {exc}")

                awaiter.OnCompleted(System.Action(_on_done))
            except Exception as exc:
                self._show_toast(f"캡처 오류: {exc}")

        def _capture_full_page_png(self, tab: Optional[BrowserTab]) -> None:
            if not tab or not tab.core:
                return
            self._show_toast("📸 스크롤 전체 페이지 캡처 중...", 2.0)
            try:
                params = json.dumps(
                    {
                        "format": "png",
                        "captureBeyondViewport": True,
                        "fromSurface": True,
                    }
                )
                task = tab.core.CallDevToolsProtocolMethodAsync(
                    "Page.captureScreenshot", params
                )
                awaiter = task.GetAwaiter()

                def _on_done() -> None:
                    try:
                        raw_json = str(awaiter.GetResult() or "")
                        parsed = json.loads(raw_json)
                        b64_data = str(parsed.get("data") or "")
                        if not b64_data:
                            self._show_toast("전체 캡처 데이터를 받지 못했습니다.")
                            return
                        png_bytes = base64.b64decode(b64_data)
                        safe_title = re.sub(
                            r'[\\/:*?"<>|\r\n\t]+', "_", (tab.title or "page")
                        ).strip(" ._")[:45] or "page"
                        fname = f"{safe_title}_full_{time.strftime('%Y%m%d_%H%M%S')}.png"
                        out_path = self._get_download_dir() / fname
                        out_path.write_bytes(png_bytes)
                        self._show_toast(f"📸 전체 페이지 저장 완료: {fname}", 3.5)
                    except Exception as exc:
                        self._show_toast(f"전체 캡처 실패: {exc}")

                awaiter.OnCompleted(System.Action(_on_done))
            except Exception as exc:
                self._show_toast(f"전체 캡처 오류: {exc}")

        def _save_tab_pdf(self, tab: Optional[BrowserTab]) -> None:
            if not tab or not tab.core:
                return
            try:
                safe_title = re.sub(
                    r'[\\/:*?"<>|\r\n\t]+', "_", (tab.title or "page")
                ).strip(" ._")[:45] or "page"
                fname = f"{safe_title}_{time.strftime('%Y%m%d_%H%M%S')}.pdf"
                out_path = self._get_download_dir() / fname
                task = tab.core.PrintToPdfAsync(str(out_path), None)
                awaiter = task.GetAwaiter()

                def _on_done() -> None:
                    try:
                        ok = bool(awaiter.GetResult())
                        if ok:
                            self._show_toast(f"📄 PDF 저장 완료: {fname}", 3.5)
                        else:
                            self._show_toast("PDF 저장에 실패했습니다.")
                    except Exception as exc:
                        self._show_toast(f"PDF 저장 오류: {exc}")

                awaiter.OnCompleted(System.Action(_on_done))
            except Exception as exc:
                self._show_toast(f"PDF 저장 오류: {exc}")

        def _extract_page_text_and_dispatch(
            self,
            tab: Optional[BrowserTab],
            event_name: str,
            *,
            selected_text: str = "",
            toast_msg: str = "",
            focus_home: bool = True,
        ) -> None:
            if not tab or not tab.core:
                return
            title = tab.title or _extract_host(tab.url) or "웹 페이지"
            url = tab.url or ""
            if selected_text.strip():
                self._dispatch_home_event(
                    event_name,
                    {"title": title, "url": url, "text": selected_text.strip()[:6000]},
                )
                if focus_home:
                    self._focus_home_tab()
                if toast_msg:
                    self._show_toast(toast_msg, 3.0)
                return

            js = (
                "(() => {"
                "  const sel = (window.getSelection && window.getSelection().toString() || '').trim();"
                "  if (sel) return sel.slice(0, 6000);"
                "  const root = document.querySelector('article, main') || document.body;"
                "  return (root && root.innerText ? root.innerText : '').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 6000);"
                "})()"
            )
            try:
                task = tab.core.ExecuteScriptAsync(js)
                awaiter = task.GetAwaiter()

                def _on_done() -> None:
                    try:
                        raw = str(awaiter.GetResult() or "")
                        extracted = json.loads(raw) if raw else ""
                        text_str = str(extracted or "").strip()
                        self._dispatch_home_event(
                            event_name,
                            {"title": title, "url": url, "text": text_str[:6000]},
                        )
                        if focus_home:
                            self._focus_home_tab()
                        if toast_msg:
                            self._show_toast(toast_msg, 3.0)
                    except Exception as exc:
                        self._show_toast(f"텍스트 추출 오류: {exc}")

                awaiter.OnCompleted(System.Action(_on_done))
            except Exception:
                pass

        def _clip_to_memo(
            self, tab: Optional[BrowserTab], *, selected_text: str = ""
        ) -> None:
            self._extract_page_text_and_dispatch(
                tab,
                "goodetc:browser-clip-memo",
                selected_text=selected_text,
                toast_msg="✂ Good ETC 메모에 저장했습니다!",
                focus_home=False,
            )

        def _summarize_with_ai(
            self, tab: Optional[BrowserTab], *, selected_text: str = ""
        ) -> None:
            self._extract_page_text_and_dispatch(
                tab,
                "goodetc:browser-ai-summarize",
                selected_text=selected_text,
                toast_msg="✨ Good ETC AI 어시스턴트로 요약 요청 중...",
                focus_home=True,
            )

        def _toggle_force_dark(self, tab: Optional[BrowserTab]) -> None:
            if not tab or tab.pinned or not tab.core:
                return
            tab.force_dark = not tab.force_dark
            try:
                params = json.dumps({"enabled": tab.force_dark})
                tab.core.CallDevToolsProtocolMethodAsync(
                    "Emulation.setAutoDarkModeOverride", params
                )
            except Exception:
                pass
            self._sync_nav_buttons()
            self._show_toast(
                "🌙 이 탭 강제 다크모드 ON" if tab.force_dark else "🌙 강제 다크모드 OFF"
            )

        def _toggle_copy_unlock(self, tab: Optional[BrowserTab]) -> None:
            if not tab or tab.pinned or not tab.core:
                return
            tab.copy_unlocked = True
            unlock_js = r"""
(() => {
  let st = document.getElementById('__goodetc_unlock_css');
  if (!st) {
    st = document.createElement('style');
    st.id = '__goodetc_unlock_css';
    st.textContent = '* { user-select: text !important; -webkit-user-select: text !important; }';
    document.head && document.head.appendChild(st);
  }
  ['contextmenu', 'copy', 'cut', 'selectstart', 'dragstart'].forEach((evName) => {
    window.addEventListener(evName, (e) => { e.stopPropagation(); }, true);
    document['on' + evName] = null;
    if (document.body) document.body['on' + evName] = null;
  });
})();
"""
            try:
                tab.core.ExecuteScriptAsync(unlock_js)
            except Exception:
                pass
            self._sync_nav_buttons()
            self._show_toast("🔓 이 페이지 드래그·복사·우클릭 제한을 해제했습니다")

        def _reveal_hidden_ui_once(self, tab: Optional[BrowserTab]) -> None:
            if not tab or tab.pinned or not tab.core:
                return
            js = r"""
(() => {
  const skipTags = new Set(['SCRIPT','STYLE','META','LINK','TITLE','HEAD','NOSCRIPT','TEMPLATE','BASE','BR','HR','SOURCE','TRACK','PARAM','SLOT','IFRAME']);
  const interactiveSel = 'button, a, input:not([type="hidden"]), select, textarea, [role="button"], [role="menuitem"], [role="tab"], [onclick], [ng-click]';
  const overlayRe = /(backdrop|overlay|dimmed|dimmer|mask|loading|spinner|loader|curtain|blocker|splash|modal-bg)/i;

  function isBlockingOverlay(el, cs) {
    if (!el || el.nodeType !== 1) return false;
    const idCls = ((el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '')).trim();
    if (overlayRe.test(idCls)) return true;
    const pos = cs.position || '';
    if (pos === 'fixed' || pos === 'absolute') {
      const z = parseInt(cs.zIndex || '0', 10);
      if (z >= 100 && el.tagName === 'DIV') {
        const w = parseFloat(cs.width || '0');
        const h = parseFloat(cs.height || '0');
        if (w >= window.innerWidth * 0.65 && h >= window.innerHeight * 0.65) return true;
      }
    }
    return false;
  }

  function ensureStyle(doc) {
    if (!doc || !doc.createElement) return;
    if (doc.getElementById('__goodetc_xray_css')) return;
    const st = doc.createElement('style');
    st.id = '__goodetc_xray_css';
    st.textContent = [
      '[data-goodetc-xray="1"] { outline: 2px dashed #f59e0b; outline-offset: 1px; }',
      '[data-goodetc-xray-disabled="1"] { outline: 2px dotted #38bdf8; outline-offset: 1px; }'
    ].join('\n');
    (doc.head || doc.documentElement).appendChild(st);
  }

  function revealEl(el, win, asAncestor) {
    if (!el || el.nodeType !== 1 || skipTags.has(el.tagName)) return false;
    if (el === el.ownerDocument.body || el === el.ownerDocument.documentElement) return false;
    if (el.closest && el.closest('head, script, style, template')) return false;
    const cs = win.getComputedStyle(el);
    if (asAncestor && isBlockingOverlay(el, cs)) return false;
    const hiddenByStyle = (
      el.hidden ||
      cs.display === 'none' ||
      cs.visibility === 'hidden' ||
      parseFloat(cs.opacity || '1') === 0 ||
      (el.classList && (el.classList.contains('ng-hide') || el.classList.contains('hidden') || el.classList.contains('d-none')))
    );
    if (!hiddenByStyle) return false;
    if (!asAncestor) el.dataset.goodetcXray = '1';
    if (el.hidden) el.hidden = false;
    if (el.getAttribute('aria-hidden') === 'true') el.setAttribute('aria-hidden', 'false');
    if (el.classList) {
      el.classList.remove('ng-hide', 'hidden', 'd-none', 'invisible', 'sr-only');
    }
    if (win.getComputedStyle(el).display === 'none') {
      const inlineTags = new Set(['BUTTON','A','INPUT','SELECT','SPAN','LABEL']);
      el.style.display = inlineTags.has(el.tagName) ? 'inline-flex' : 'block';
    }
    if (win.getComputedStyle(el).visibility === 'hidden') el.style.visibility = 'visible';
    if (parseFloat(win.getComputedStyle(el).opacity || '1') === 0) el.style.opacity = '1';
    return true;
  }

  function scanDoc(root, win) {
    let count = 0;
    if (!root || !root.querySelectorAll) return 0;
    if (root.nodeType === 9) ensureStyle(root);
    const controls = root.querySelectorAll(interactiveSel);
    controls.forEach((el) => {
      const cs = win.getComputedStyle(el);
      if (isBlockingOverlay(el, cs)) return;
      let revealed = revealEl(el, win, false);
      // Safely reveal non-overlay ancestor chain if control is hidden inside a container
      let p = el.parentElement;
      let chain = [];
      let blockedByOverlay = false;
      while (p && p !== root.body && p !== root.documentElement) {
        const pcs = win.getComputedStyle(p);
        if (isBlockingOverlay(p, pcs)) {
          blockedByOverlay = true;
          break;
        }
        chain.push(p);
        p = p.parentElement;
      }
      if (!blockedByOverlay) {
        let ancRevealed = false;
        chain.forEach((anc) => {
          if (revealEl(anc, win, true)) ancRevealed = true;
        });
        if (ancRevealed && !revealed) {
          el.dataset.goodetcXray = '1';
          revealed = true;
        }
      }
      if (revealed) count += 1;
      if ('disabled' in el && el.disabled) {
        el.dataset.goodetcXrayDisabled = '1';
      }
    });

    // Traverse open Shadow DOMs
    root.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) count += scanDoc(el.shadowRoot, win);
    });
    // Traverse same-origin iframes (common in groupware / ERP)
    root.querySelectorAll('iframe, frame').forEach((fr) => {
      try {
        if (fr.contentDocument && fr.contentWindow) {
          count += scanDoc(fr.contentDocument, fr.contentWindow);
        }
      } catch (_e) {}
    });
    return count;
  }

  return scanDoc(document, window);
})()
"""
            try:
                task = tab.core.ExecuteScriptAsync(js)
                awaiter = task.GetAwaiter()

                def _on_done() -> None:
                    try:
                        raw = str(awaiter.GetResult() or "0")
                        cnt = int(json.loads(raw)) if raw else 0
                    except Exception:
                        cnt = 0
                    self._show_toast(
                        f"👁 숨김 UI 요소 {cnt}개 표시 완료 (이후 닫기·클릭 정상 작동)",
                        3.0,
                    )

                awaiter.OnCompleted(System.Action(_on_done))
            except Exception:
                pass

        def _set_tab_auto_refresh(self, tab_id: int, seconds: int) -> None:
            tab = self._find_tab(tab_id)
            if not tab or tab.pinned:
                return
            tab.auto_refresh_sec = max(0, int(seconds))
            tab.next_refresh_at = (
                time.monotonic() + tab.auto_refresh_sec if tab.auto_refresh_sec > 0 else 0.0
            )
            self._tab_strip.Invalidate()
            self._sync_nav_buttons()
            if tab.auto_refresh_sec > 0:
                self._show_toast(f"🔄 자동 새로고침 설정: {tab.auto_refresh_sec}초마다")
            else:
                self._show_toast("🔄 자동 새로고침 해제됨")

        def _open_monitor_wall(self, cols: int = 2, rows: int = 1) -> None:
            """Open a native multi-WebView2 Monitoring Wall (no iframes, no security-header bypass)."""
            if not self._env:
                self._show_toast("브라우저 엔진 초기화 후 다시 시도해 주세요.")
                return
            total = cols * rows
            saved_urls: list[str] = []
            try:
                p = self._prefs_path()
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8")) or {}
                    saved_urls = list(data.get(f"monitor_urls_{total}") or [])
            except Exception:
                saved_urls = []
            defaults = [
                self._custom_home_url or "https://www.google.com",
                home_url,
                "https://github.com",
                "https://www.naver.com",
            ]
            while len(saved_urls) < total:
                saved_urls.append(defaults[len(saved_urls) % len(defaults)])

            wall = Form()
            wall.Text = f"Good ETC 멀티 관제 보드 ({cols}×{rows} 독립 WebView2)"
            wall.Width = 1400
            wall.Height = 860
            wall.StartPosition = FormStartPosition.CenterScreen
            wall.BackColor = rgb("strip_bg", self._theme)
            try:
                if self.Icon is not None:
                    wall.Icon = self.Icon
            except Exception:
                pass
            _apply_windows_dark_titlebar(_hwnd_int(wall), self._theme == "dark")

            panes: list[dict[str, Any]] = []

            def _save_wall_urls() -> None:
                try:
                    p = self._prefs_path()
                    data = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {}
                    data[f"monitor_urls_{total}"] = [str(item["input"].Text or "") for item in panes]
                    p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
                except Exception:
                    pass

            for idx in range(total):
                cell = Panel()
                cell.BackColor = rgb("nav_bg", self._theme)
                bar = Panel()
                bar.Dock = DockStyle.Top
                bar.Height = 32
                bar.BackColor = rgb("strip_bg", self._theme)

                txt_u = TextBox()
                txt_u.Location = Point(8, 5)
                txt_u.Height = 22
                txt_u.Font = self._font_small
                txt_u.BackColor = rgb("omni_bg", self._theme)
                txt_u.ForeColor = rgb("text", self._theme)
                txt_u.Text = saved_urls[idx]

                btn_go = Button()
                btn_go.Text = "이동"
                btn_go.Size = Size(48, 22)
                btn_go.Font = self._font_small
                btn_go.BackColor = rgb("accent", self._theme)
                btn_go.ForeColor = Color.FromArgb(11, 18, 34)
                btn_go.FlatStyle = getattr(System.Windows.Forms.FlatStyle, "Flat")

                btn_rel = Button()
                btn_rel.Text = "↻"
                btn_rel.Size = Size(28, 22)
                btn_rel.Font = self._font_small
                btn_rel.BackColor = rgb("tab_active", self._theme)
                btn_rel.ForeColor = rgb("text", self._theme)
                btn_rel.FlatStyle = getattr(System.Windows.Forms.FlatStyle, "Flat")

                bar.Controls.Add(txt_u)
                bar.Controls.Add(btn_go)
                bar.Controls.Add(btn_rel)

                wv_cell = WebView2()
                wv_cell.Dock = DockStyle.Fill
                cell.Controls.Add(wv_cell)
                cell.Controls.Add(bar)
                wall.Controls.Add(cell)

                item = {"cell": cell, "bar": bar, "input": txt_u, "go": btn_go, "rel": btn_rel, "wv": wv_cell}
                panes.append(item)

                def _nav(_it: dict[str, Any] = item) -> None:
                    u = normalize_navigation_input(str(_it["input"].Text or ""))
                    if u and _it["wv"].CoreWebView2:
                        _it["wv"].CoreWebView2.Navigate(u)
                        _save_wall_urls()

                btn_go.Click += lambda _s, _e, _fn=_nav: _fn()
                btn_rel.Click += lambda _s, _e, _w=wv_cell: (_w.CoreWebView2.Reload() if _w.CoreWebView2 else None)

                def _on_u_key(_s: Any, ev: Any, _fn=_nav) -> None:
                    if ev.KeyCode == Keys.Enter:
                        ev.SuppressKeyPress = True
                        _fn()

                txt_u.KeyDown += _on_u_key

                t_init = wv_cell.EnsureCoreWebView2Async(self._env)
                aw = t_init.GetAwaiter()

                def _on_ready(_aw: Any = aw, _w: Any = wv_cell, _u: str = saved_urls[idx]) -> None:
                    try:
                        _aw.GetResult()
                        if _w.CoreWebView2:
                            _w.CoreWebView2.Navigate(normalize_navigation_input(_u))
                    except Exception:
                        pass

                aw.OnCompleted(System.Action(_on_ready))

            def _layout_wall(_s: Any = None, _e: Any = None) -> None:
                cw = max(400, wall.ClientSize.Width)
                ch = max(300, wall.ClientSize.Height)
                gap = 4
                cell_w = (cw - gap * (cols + 1)) // cols
                cell_h = (ch - gap * (rows + 1)) // rows
                for idx, it in enumerate(panes):
                    r = idx // cols
                    c = idx % cols
                    it["cell"].Location = Point(gap + c * (cell_w + gap), gap + r * (cell_h + gap))
                    it["cell"].Size = Size(cell_w, cell_h)
                    bw = max(120, cell_w - 94)
                    it["input"].Size = Size(bw, 22)
                    it["go"].Location = Point(bw + 14, 5)
                    it["rel"].Location = Point(bw + 66, 5)

            wall.Resize += _layout_wall
            wall.FormClosing += lambda _s, _e: (_save_wall_urls(), [it["wv"].Dispose() for it in panes])
            _layout_wall()
            self._register_aux_window(wall)
            wall.Show()

    return {
        name: fn
        for name, fn in _StudioFeatureMethods.__dict__.items()
        if not name.startswith("__")
    }
