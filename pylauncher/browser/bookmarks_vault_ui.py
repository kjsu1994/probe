"""Single-row Bookmarks Bar, Favicon cache, and DPAPI Password Vault UI for GoodEtcBrowserForm."""
from __future__ import annotations

import base64
import hashlib
import json
import re
import struct
import threading
import time
from pathlib import Path
from typing import Any, Optional
from urllib.parse import quote_plus, urlparse

try:
    from pylauncher.browser.media_engine import BROWSER_UA, _http_open_media
    from pylauncher.browser.navigation_adblock import (
        BrowserTab,
        _apply_windows_dark_titlebar,
        _default_profile_dir,
        _extract_host,
        is_local_or_private_host,
        normalize_navigation_input,
    )
    from pylauncher.browser.password_vault import normalize_credential_origin
except ImportError:
    from browser.media_engine import BROWSER_UA, _http_open_media  # type: ignore
    from browser.navigation_adblock import (  # type: ignore
        BrowserTab,
        _apply_windows_dark_titlebar,
        _default_profile_dir,
        _extract_host,
        is_local_or_private_host,
        normalize_navigation_input,
    )
    from browser.password_vault import normalize_credential_origin  # type: ignore


def build_bookmarks_vault_methods(deps: dict[str, Any]) -> dict[str, Any]:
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

    class _BookmarksVaultMethods:
        # ---- Single-Row Bookmarks Bar ----
        def _bookmarks_cache_path(self) -> Path:
            return _default_profile_dir().parent / "bookmarks_cache.json"

        def _favicons_cache_dir(self) -> Path:
            d = _default_profile_dir().parent / "favicons"
            d.mkdir(parents=True, exist_ok=True)
            return d

        def _decode_favicon_bytes(self, raw: bytes) -> Any:
            if not raw or len(raw) < 32:
                return None
            # Try standard PNG/JPG/GIF/BMP via Image.FromStream first
            try:
                ms = MemoryStream(raw)
                img = Image.FromStream(ms)
                bmp = Bitmap(img, Size(16, 16))
                img.Dispose()
                ms.Dispose()
                return bmp
            except Exception:
                pass
            # Fallback for Windows .ico files via Icon(stream)
            try:
                ms = MemoryStream(raw)
                ico = Icon(ms)
                bmp = Bitmap(ico.ToBitmap(), Size(16, 16))
                ico.Dispose()
                ms.Dispose()
                return bmp
            except Exception:
                return None

        def _get_or_fetch_favicon(self, url: str) -> Any:
            origin = normalize_credential_origin(url)
            host = _extract_host(url)
            if not host or not origin:
                return None
            if host in self._favicon_bitmaps:
                return self._favicon_bitmaps[host]
            if host in self._favicon_fetching:
                return None
            self._favicon_fetching.add(host)

            safe_name = re.sub(r"[^a-zA-Z0-9._-]+", "_", host)[:80]
            cache_file = self._favicons_cache_dir() / f"{safe_name}.img"

            def _fetch() -> None:
                raw: bytes = b""
                try:
                    if cache_file.is_file() and cache_file.stat().st_size > 32:
                        raw = cache_file.read_bytes()
                except Exception:
                    raw = b""

                if not raw:
                    candidates = [f"{origin}/favicon.ico"]
                    if not is_local_or_private_host(host):
                        candidates.append(
                            f"https://www.google.com/s2/favicons?domain={quote_plus(host)}&sz=32"
                        )
                    for cand in candidates:
                        try:
                            with _http_open_media(cand, timeout=6) as resp:
                                data = resp.read(262144)
                            if data and len(data) >= 32:
                                raw = data
                                try:
                                    cache_file.write_bytes(data)
                                except Exception:
                                    pass
                                break
                        except Exception:
                            continue

                bmp = self._decode_favicon_bytes(raw) if raw else None
                self._favicon_bitmaps[host] = bmp
                if bmp is not None:
                    try:
                        if not self.IsDisposed and self.IsHandleCreated:
                            self.BeginInvoke(
                                System.Action(lambda: self._bookmarks_bar.Invalidate())
                            )
                    except Exception:
                        pass

            threading.Thread(target=_fetch, daemon=True).start()
            return None

        def _load_cached_bookmarks(self) -> list[dict[str, str]]:
            try:
                p = self._bookmarks_cache_path()
                if not p.is_file():
                    return []
                data = json.loads(p.read_text(encoding="utf-8"))
                if not isinstance(data, list):
                    return []
                out: list[dict[str, str]] = []
                for item in data:
                    if isinstance(item, dict) and item.get("title") and item.get("url"):
                        out.append({"title": str(item["title"]), "url": str(item["url"])})
                return out
            except Exception:
                return []

        def _save_cached_bookmarks(self, items: list[dict[str, str]]) -> None:
            try:
                self._bookmarks_cache_path().write_text(
                    json.dumps(items, ensure_ascii=False, indent=2),
                    encoding="utf-8",
                )
            except Exception:
                pass

        def _paint_bookmarks_bar(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.SmoothingMode = SmoothingMode.AntiAlias
            g.Clear(rgb("nav_bg", self._theme))
            g.DrawLine(
                Pen(rgb("border", self._theme), 1.0),
                0,
                self._bookmarks_bar.Height - 1,
                self._bookmarks_bar.Width,
                self._bookmarks_bar.Height - 1,
            )

            self._bookmark_rects = []
            self._bookmark_overflow = []
            self._bookmark_overflow_rect = Rectangle(0, 0, 0, 0)

            if not self._bookmarks:
                sf = StringFormat()
                sf.LineAlignment = StringAlignment.Center
                g.DrawString(
                    "☆ 즐겨찾기 바 — Good ETC 빠른 실행 또는 주소창 ☆ 버튼으로 사이트를 추가하세요 (Ctrl+Shift+B 숨기기)",
                    self._font_small,
                    SolidBrush(rgb("text_sleep", self._theme)),
                    RectangleF(12.0, 0.0, float(max(120, self._bookmarks_bar.Width - 24)), float(self._bookmarks_bar.Height)),
                    sf,
                )
                return

            x = 10
            max_x = self._bookmarks_bar.Width - 40
            sf = StringFormat()
            sf.Trimming = StringTrimming.EllipsisCharacter
            sf.LineAlignment = StringAlignment.Center
            sf.FormatFlags = System.Drawing.StringFormatFlags.NoWrap

            for idx, item in enumerate(self._bookmarks):
                title = item["title"]
                measured = g.MeasureString(title, self._font_small)
                chip_w = min(148, max(54, int(measured.Width) + 28))
                if x + chip_w > max_x:
                    self._bookmark_overflow = self._bookmarks[idx:]
                    break

                rect = Rectangle(x, 3, chip_w, 23)
                self._bookmark_rects.append((rect, item))
                is_drag_src = self._dragging_bookmark and idx == self._drag_bookmark_idx
                if is_drag_src:
                    with rounded_path(rect, 7) as path:
                        g.FillPath(SolidBrush(rgb("accent_soft", self._theme)), path)
                        g.DrawPath(Pen(rgb("accent", self._theme), 1.0), path)
                elif idx == self._hover_bookmark_idx:
                    with rounded_path(rect, 7) as path:
                        g.FillPath(SolidBrush(rgb("btn_hover", self._theme)), path)

                # Site favicon (real browser-like icon) with fallback to emerald star dot
                fav_bmp = self._get_or_fetch_favicon(item["url"])
                if fav_bmp is not None:
                    try:
                        g.DrawImage(fav_bmp, Rectangle(x + 5, 7, 15, 15))
                    except Exception:
                        fav_bmp = None
                if fav_bmp is None:
                    dot_sf = StringFormat()
                    dot_sf.Alignment = StringAlignment.Center
                    dot_sf.LineAlignment = StringAlignment.Center
                    g.DrawString(
                        "✦",
                        self._font_small,
                        SolidBrush(rgb("accent", self._theme)),
                        RectangleF(float(x + 4), 3.0, 14.0, 23.0),
                        dot_sf,
                    )
                g.DrawString(
                    title,
                    self._font_small,
                    SolidBrush(rgb("text", self._theme) if (idx == self._hover_bookmark_idx or is_drag_src) else rgb("text_muted", self._theme)),
                    RectangleF(float(x + 23), 3.0, float(chip_w - 27), 23.0),
                    sf,
                )
                x += chip_w + 4

            # Draw crisp 2px emerald insertion guide while dragging
            if self._dragging_bookmark and 0 <= self._drag_drop_idx <= len(self._bookmark_rects):
                if self._drag_drop_idx == len(self._bookmark_rects):
                    ins_x = (
                        self._bookmark_rects[-1][0].Right + 2
                        if self._bookmark_rects
                        else 10
                    )
                else:
                    ins_x = self._bookmark_rects[self._drag_drop_idx][0].X - 2
                g.FillRectangle(
                    SolidBrush(rgb("accent", self._theme)),
                    Rectangle(max(4, ins_x), 4, 2, 21),
                )

            if self._bookmark_overflow:
                ov_rect = Rectangle(self._bookmarks_bar.Width - 34, 3, 24, 23)
                self._bookmark_overflow_rect = ov_rect
                if self._hover_bookmark_overflow:
                    with rounded_path(ov_rect, 7) as path:
                        g.FillPath(SolidBrush(rgb("btn_hover", self._theme)), path)
                osf = StringFormat()
                osf.Alignment = StringAlignment.Center
                osf.LineAlignment = StringAlignment.Center
                g.DrawString(
                    "»",
                    self._font_tab_bold,
                    SolidBrush(rgb("text", self._theme)),
                    RectangleF(float(ov_rect.X), 2.0, float(ov_rect.Width), 23.0),
                    osf,
                )

        def _on_bookmarks_mouse_move(self, _s: Any, e: Any) -> None:
            if self._drag_bookmark_idx >= 0 and e.Button == MouseButtons.Left:
                if not self._dragging_bookmark and abs(e.X - self._drag_start_x) >= 6:
                    self._dragging_bookmark = True
                if self._dragging_bookmark:
                    drop_idx = len(self._bookmark_rects)
                    for idx, (rect, _item) in enumerate(self._bookmark_rects):
                        mid = rect.X + rect.Width // 2
                        if e.X < mid:
                            drop_idx = idx
                            break
                    if drop_idx != self._drag_drop_idx:
                        self._drag_drop_idx = drop_idx
                        self._bookmarks_bar.Invalidate()
                    return

            new_idx = -1
            tip = ""
            for idx, (rect, item) in enumerate(self._bookmark_rects):
                if rect.Contains(e.X, e.Y):
                    new_idx = idx
                    tip = f"{item['title']}\n{item['url']} (드래그: 순서 변경 · 우클릭: 메뉴)"
                    break
            new_ov = (
                bool(self._bookmark_overflow)
                and self._bookmark_overflow_rect.Contains(e.X, e.Y)
            )
            if new_ov:
                tip = f"나머지 즐겨찾기 {len(self._bookmark_overflow)}개 더보기"
            if new_idx != self._hover_bookmark_idx or new_ov != self._hover_bookmark_overflow:
                self._hover_bookmark_idx = new_idx
                self._hover_bookmark_overflow = new_ov
                self._bookmarks_bar.Invalidate()
            if tip != self._last_bookmark_tip:
                self._last_bookmark_tip = tip
                self._tooltip.SetToolTip(self._bookmarks_bar, tip)

        def _on_bookmarks_mouse_leave(self, _s: Any, _e: Any) -> None:
            if not self._dragging_bookmark and (
                self._hover_bookmark_idx != -1 or self._hover_bookmark_overflow
            ):
                self._hover_bookmark_idx = -1
                self._hover_bookmark_overflow = False
                self._bookmarks_bar.Invalidate()

        def _on_bookmarks_mouse_down(self, _s: Any, e: Any) -> None:
            if self._bookmark_overflow and self._bookmark_overflow_rect.Contains(e.X, e.Y):
                menu = self._bookmarks_overflow_menu
                menu.Items.Clear()
                for item in self._bookmark_overflow:
                    mi = ToolStripMenuItem(item["title"])
                    mi.ToolTipText = item["url"]
                    mi.Click += lambda _ms, _me, _it=item: self._open_bookmark(_it, force_new_tab=False)
                    menu.Items.Add(mi)
                menu.Show(self._bookmarks_bar, Point(self._bookmark_overflow_rect.X, self._bookmarks_bar.Height))
                return

            for idx, (rect, item) in enumerate(self._bookmark_rects):
                if rect.Contains(e.X, e.Y):
                    if e.Button == MouseButtons.Right:
                        self._show_bookmark_context_menu(item, Point(e.X, e.Y))
                        return
                    if e.Button == MouseButtons.Middle:
                        self._open_bookmark(item, force_new_tab=True)
                        return
                    if e.Button == MouseButtons.Left:
                        self._drag_bookmark_idx = idx
                        self._drag_start_x = e.X
                        self._dragging_bookmark = False
                        self._drag_drop_idx = idx
                    return

            if e.Button == MouseButtons.Right:
                self._show_bookmark_context_menu(None, Point(e.X, e.Y))

        def _on_bookmarks_mouse_up(self, _s: Any, e: Any) -> None:
            src_idx = self._drag_bookmark_idx
            was_dragging = self._dragging_bookmark
            drop_idx = self._drag_drop_idx
            self._drag_bookmark_idx = -1
            self._dragging_bookmark = False
            self._drag_drop_idx = -1

            if src_idx < 0 or src_idx >= len(self._bookmarks):
                self._bookmarks_bar.Invalidate()
                return

            if was_dragging:
                target_idx = drop_idx
                if target_idx > src_idx:
                    target_idx -= 1
                target_idx = max(0, min(len(self._bookmarks) - 1, target_idx))
                if target_idx != src_idx:
                    moved = self._bookmarks.pop(src_idx)
                    self._bookmarks.insert(target_idx, moved)
                    self._save_cached_bookmarks(self._bookmarks)
                    self._dispatch_home_event(
                        "goodetc:browser-reorder-favorites",
                        {"urls": [b["url"] for b in self._bookmarks]},
                    )
                    self._show_toast(f"즐겨찾기 순서 변경됨: {moved['title']}")
                self._bookmarks_bar.Invalidate()
                return

            if e.Button == MouseButtons.Left:
                item = self._bookmarks[src_idx]
                self._open_bookmark(item, force_new_tab=False)

        def _dispatch_home_event(self, event_name: str, detail: dict[str, Any]) -> None:
            home_tab = next((t for t in self._tabs if t.pinned and t.core), None)
            if not home_tab or not home_tab.core:
                return
            payload = json.dumps(detail, ensure_ascii=False)
            home_tab.core.ExecuteScriptAsync(
                f"window.dispatchEvent(new CustomEvent({json.dumps(event_name)}, {{detail: {payload}}}));"
            )

        def _show_bookmark_context_menu(
            self, item: Optional[dict[str, str]], location: Any
        ) -> None:
            menu = ContextMenuStrip()
            if item is not None:
                mi_new = ToolStripMenuItem("새 탭에서 열기")
                mi_new.Click += lambda _s, _e, _it=item: self._open_bookmark(
                    _it, force_new_tab=True
                )
                mi_incog = ToolStripMenuItem("시크릿 탭에서 열기")
                mi_incog.Click += lambda _s, _e, _it=item: self._create_tab(
                    _it["url"],
                    title=_it.get("title") or _extract_host(_it["url"]) or "시크릿 탭",
                    incognito=True,
                    activate=True,
                )
                mi_copy = ToolStripMenuItem("주소 복사")

                def _copy_url(_s: Any, _e: Any, _u: str = item["url"]) -> None:
                    try:
                        Clipboard.SetText(_u)
                        self._show_toast("즐겨찾기 주소를 복사했습니다.")
                    except Exception:
                        pass

                mi_copy.Click += _copy_url

                mi_edit = ToolStripMenuItem("이름 / 주소 수정...")
                mi_edit.Click += lambda _s, _e, _it=item: self._open_bookmark_editor(_it)

                mi_del = ToolStripMenuItem("삭제")
                mi_del.Click += lambda _s, _e, _it=item: self._delete_bookmark(_it)

                menu.Items.Add(mi_new)
                menu.Items.Add(mi_incog)
                menu.Items.Add(ToolStripSeparator())
                menu.Items.Add(mi_copy)
                menu.Items.Add(mi_edit)
                menu.Items.Add(mi_del)
                menu.Items.Add(ToolStripSeparator())
            else:
                mi_add_cur = ToolStripMenuItem("현재 페이지 즐겨찾기에 추가")
                mi_add_cur.Click += lambda _s, _e: self._add_current_to_favorites()
                mi_add_manual = ToolStripMenuItem("새 즐겨찾기 직접 추가...")
                mi_add_manual.Click += lambda _s, _e: self._open_bookmark_editor(None)
                menu.Items.Add(mi_add_cur)
                menu.Items.Add(mi_add_manual)
                menu.Items.Add(ToolStripSeparator())

            mi_hide = ToolStripMenuItem("즐겨찾기 바 숨기기 (Ctrl+Shift+B)")

            def _hide_bar(_s: Any, _e: Any) -> None:
                self._bookmarks_bar.Visible = False
                self._show_toast("즐겨찾기 바 숨김 (Ctrl+Shift+B로 다시 표시)")

            mi_hide.Click += _hide_bar
            menu.Items.Add(mi_hide)
            menu.Show(self._bookmarks_bar, location)

        def _delete_bookmark(self, item: dict[str, str]) -> None:
            target_url = str(item.get("url") or "")
            if not target_url:
                return
            self._bookmarks = [b for b in self._bookmarks if b.get("url") != target_url]
            self._save_cached_bookmarks(self._bookmarks)
            self._bookmarks_bar.Invalidate()
            self._sync_nav_buttons()
            self._dispatch_home_event("goodetc:browser-delete-favorite", {"url": target_url})
            self._show_toast(f"'{item.get('title', '')}' 즐겨찾기에서 삭제됨")

        def _open_bookmark_editor(self, existing: Optional[dict[str, str]]) -> None:
            dlg = Form()
            dlg.Text = "즐겨찾기 수정" if existing else "새 즐겨찾기 추가"
            dlg.Width = 440
            dlg.Height = 225
            dlg.StartPosition = FormStartPosition.CenterParent
            dlg.FormBorderStyle = FormBorderStyle.FixedDialog
            dlg.MaximizeBox = False
            dlg.MinimizeBox = False
            dlg.BackColor = rgb("nav_bg", self._theme)
            dlg.ForeColor = rgb("text", self._theme)
            _apply_windows_dark_titlebar(_hwnd_int(dlg), self._theme == "dark")

            lbl_t = Label()
            lbl_t.Text = "이름"
            lbl_t.Location = Point(16, 18)
            lbl_t.Size = Size(60, 22)
            lbl_t.Font = self._font_small
            lbl_t.ForeColor = rgb("text_muted", self._theme)
            dlg.Controls.Add(lbl_t)

            txt_t = TextBox()
            txt_t.Location = Point(16, 40)
            txt_t.Size = Size(392, 24)
            txt_t.Font = self._font_tab
            txt_t.BackColor = rgb("omni_bg", self._theme)
            txt_t.ForeColor = rgb("text", self._theme)
            txt_t.Text = str(existing.get("title") or "") if existing else ""
            dlg.Controls.Add(txt_t)

            lbl_u = Label()
            lbl_u.Text = "주소 (URL)"
            lbl_u.Location = Point(16, 76)
            lbl_u.Size = Size(100, 22)
            lbl_u.Font = self._font_small
            lbl_u.ForeColor = rgb("text_muted", self._theme)
            dlg.Controls.Add(lbl_u)

            txt_u = TextBox()
            txt_u.Location = Point(16, 98)
            txt_u.Size = Size(392, 24)
            txt_u.Font = self._font_tab
            txt_u.BackColor = rgb("omni_bg", self._theme)
            txt_u.ForeColor = rgb("text", self._theme)
            txt_u.Text = str(existing.get("url") or "") if existing else "https://"
            dlg.Controls.Add(txt_u)

            def _save(_s: Any, _e: Any) -> None:
                title = str(txt_t.Text or "").strip()
                url = normalize_navigation_input(str(txt_u.Text or "").strip())
                if not title or not url or url == "about:blank":
                    return
                if existing:
                    old_url = str(existing.get("url") or "")
                    for b in self._bookmarks:
                        if b.get("url") == old_url:
                            b["title"] = title
                            b["url"] = url
                            break
                    self._save_cached_bookmarks(self._bookmarks)
                    self._bookmarks_bar.Invalidate()
                    self._dispatch_home_event(
                        "goodetc:browser-edit-favorite",
                        {"oldUrl": old_url, "title": title, "url": url},
                    )
                    self._show_toast(f"'{title}' 즐겨찾기 수정됨")
                else:
                    self._bookmarks.append({"title": title, "url": url})
                    self._save_cached_bookmarks(self._bookmarks)
                    self._bookmarks_bar.Invalidate()
                    self._dispatch_home_event(
                        "goodetc:browser-add-favorite",
                        {"title": title, "url": url},
                    )
                    self._show_toast(f"'{title}' 즐겨찾기 추가됨")
                dlg.Close()

            btn_ok = Button()
            btn_ok.Text = "저장"
            btn_ok.Location = Point(242, 140)
            btn_ok.Size = Size(80, 30)
            btn_ok.Font = self._font_small
            btn_ok.BackColor = rgb("accent", self._theme)
            btn_ok.ForeColor = Color.FromArgb(11, 18, 34)
            btn_ok.FlatStyle = getattr(System.Windows.Forms.FlatStyle, "Flat")
            btn_ok.Click += _save
            dlg.Controls.Add(btn_ok)

            btn_cancel = Button()
            btn_cancel.Text = "취소"
            btn_cancel.Location = Point(328, 140)
            btn_cancel.Size = Size(80, 30)
            btn_cancel.Font = self._font_small
            btn_cancel.BackColor = rgb("tab_active", self._theme)
            btn_cancel.ForeColor = rgb("text", self._theme)
            btn_cancel.FlatStyle = getattr(System.Windows.Forms.FlatStyle, "Flat")
            btn_cancel.Click += lambda _s, _e: dlg.Close()
            dlg.Controls.Add(btn_cancel)

            dlg.AcceptButton = btn_ok
            dlg.CancelButton = btn_cancel
            dlg.ShowDialog(self)

        def _navigate_active(self, raw_url: str) -> None:
            url = normalize_navigation_input(raw_url)
            if not url or url == "about:blank":
                return
            tab = self._active_tab()
            if not tab or tab.pinned:
                self._create_tab(url, title=_extract_host(url) or "새 탭", activate=True)
                return
            if tab.suspended and tab.core:
                try:
                    tab.core.Resume()
                except Exception:
                    pass
                tab.suspended = False
            tab.url = url
            tab.last_active = time.monotonic()
            if tab.core:
                try:
                    tab.core.Navigate(url)
                except Exception:
                    pass
            self._sync_omnibox()
            self._tab_strip.Invalidate()

        def _open_bookmark(self, item: dict[str, str], *, force_new_tab: bool = False) -> None:
            url = item.get("url", "")
            title = item.get("title", "") or _extract_host(url) or "새 탭"
            if not url:
                return
            tab = self._active_tab()
            if force_new_tab or not tab or tab.pinned:
                self._create_tab(url, title=title, activate=True)
            else:
                self._navigate_active(url)

        # ---- Password Save / Update Banner & DPAPI Vault Manager ----
        def _layout_cred_banner(self, _s: Any, _e: Any) -> None:
            w = max(400, self._cred_banner.Width)
            y = 7
            rx = w - 12
            for btn in (self._cred_btn_close, self._cred_btn_dismiss, self._cred_btn_accept):
                rx -= btn.Width
                btn.Location = Point(rx, y)
                rx -= 6
            self._cred_label.Location = Point(14, 4)
            self._cred_label.Size = Size(max(120, rx - 20), 32)

        def _paint_cred_banner(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.Clear(rgb("accent_soft", self._theme))
            g.DrawLine(
                Pen(rgb("accent", self._theme), 1.5),
                0,
                self._cred_banner.Height - 1,
                self._cred_banner.Width,
                self._cred_banner.Height - 1,
            )

        def _on_web_tab_message(self, tab: BrowserTab, ev: Any) -> None:
            try:
                raw = str(ev.TryGetWebMessageAsString() or "")
                msg = json.loads(raw)
                if not isinstance(msg, dict):
                    return
                mtype = msg.get("type")
                if mtype == "goodetc:dev-action":
                    label = str(msg.get("label") or "").strip()
                    if label:
                        tab.dev_action_seq += 1
                        aid = f"act_{tab.dev_action_seq}"
                        ats = str(msg.get("ts") or time.strftime("%H:%M:%S"))
                        tab.dev_cur_action_id = aid
                        tab.dev_cur_action_label = label[:60]
                        tab.dev_cur_action_ts = ats
                        tab.dev_actions.append(
                            {"id": aid, "label": tab.dev_cur_action_label, "ts": ats}
                        )
                        if len(tab.dev_actions) > 80:
                            tab.dev_actions.pop(0)
                        tab.dev_rev += 1
                    return
                if mtype == "goodetc:dom-security-result":
                    raw_findings = msg.get("findings")
                    if isinstance(raw_findings, list):
                        tab.dev_dom_findings = [
                            f for f in raw_findings if isinstance(f, dict)
                        ][:40]
                        tab.dev_rev += 1
                        notify_fn = self._dev_inspector_notify
                        if callable(notify_fn):
                            try:
                                notify_fn(force=True)
                            except Exception:
                                pass
                    return
                if tab.incognito or mtype != "goodetc:cred-submit":
                    return
                origin = normalize_credential_origin(str(msg.get("origin") or tab.url))
                username = str(msg.get("username") or "").strip()
                password = str(msg.get("password") or "")
                if not origin or not username or not password:
                    return
                kind = self._vault.classify(origin, username, password)
                if kind == "unchanged":
                    return
                self._show_cred_prompt(kind, origin, username, password)
            except Exception:
                pass

        def _try_autofill_tab(self, tab: BrowserTab) -> None:
            try:
                matches = self._vault.find_for_origin(tab.url)
                if not matches or not tab.core:
                    return
                entry = matches[0]
                u_js = json.dumps(str(entry.get("username") or ""))
                p_js = json.dumps(str(entry.get("password") or ""))
                tab.core.ExecuteScriptAsync(
                    f"window.__goodEtcFillCred && window.__goodEtcFillCred({u_js}, {p_js});"
                )
            except Exception:
                pass

        def _show_cred_prompt(self, kind: str, origin: str, username: str, password: str) -> None:
            host = _extract_host(origin) or origin
            self._pending_cred = {
                "kind": kind,
                "origin": origin,
                "host": host,
                "username": username,
                "password": password,
            }
            if kind == "updated":
                self._cred_label.Text = (
                    f"🔑 [{host}] 비밀번호가 변경되었습니다. 새 비밀번호로 업데이트할까요? (ID: {username})"
                )
                self._cred_btn_accept.set_state(label="업데이트", active=True)
                self._cred_btn_dismiss.set_state(label="유지")
            else:
                self._cred_label.Text = (
                    f"🔑 [{host}] 로그인 정보를 암호화해 기억할까요? (ID: {username})"
                )
                self._cred_btn_accept.set_state(label="저장", active=True)
                self._cred_btn_dismiss.set_state(label="안 함")
            self._cred_banner.Visible = True
            self._layout_cred_banner(None, None)
            self._cred_banner.Invalidate()

        def _accept_pending_cred(self) -> None:
            cred = self._pending_cred
            self._pending_cred = None
            self._cred_banner.Visible = False
            if not cred:
                return
            self._vault.save_credential(cred["origin"], cred["username"], cred["password"])
            action = "업데이트" if cred["kind"] == "updated" else "저장"
            self._show_toast(f"🔑 {cred['host']} 비밀번호 {action} 완료 (DPAPI 암호화)")

        def _dismiss_pending_cred(self) -> None:
            self._pending_cred = None
            self._cred_banner.Visible = False

        def _open_password_manager(self) -> None:
            dlg = Form()
            dlg.Text = "Good ETC 저장된 비밀번호 관리 (Windows DPAPI 암호화)"
            dlg.Width = 540
            dlg.Height = 400
            dlg.StartPosition = FormStartPosition.CenterParent
            dlg.FormBorderStyle = FormBorderStyle.FixedDialog
            dlg.MaximizeBox = False
            dlg.MinimizeBox = False
            dlg.BackColor = rgb("nav_bg", self._theme)
            dlg.ForeColor = rgb("text", self._theme)
            _apply_windows_dark_titlebar(_hwnd_int(dlg), self._theme == "dark")

            info = Label()
            info.Text = "현재 Windows 사용자 계정으로 암호화되어 로컬에만 안전하게 보관됩니다."
            info.Location = Point(16, 12)
            info.Size = Size(495, 22)
            info.Font = self._font_small
            info.ForeColor = rgb("text_muted", self._theme)
            dlg.Controls.Add(info)

            lb = ListBox()
            lb.Location = Point(16, 40)
            lb.Size = Size(495, 220)
            lb.Font = self._font_tab
            lb.BackColor = rgb("omni_bg", self._theme)
            lb.ForeColor = rgb("text", self._theme)
            lb.BorderStyle = BorderStyle.FixedSingle
            dlg.Controls.Add(lb)

            pw_preview = Label()
            pw_preview.Text = "항목을 선택하면 자동완성·비밀번호 확인·삭제가 가능합니다."
            pw_preview.Location = Point(16, 268)
            pw_preview.Size = Size(495, 22)
            pw_preview.Font = self._font_small
            pw_preview.ForeColor = rgb("accent", self._theme)
            dlg.Controls.Add(pw_preview)

            state = {"entries": self._vault.all_entries(), "revealed": False}

            def _refresh() -> None:
                lb.Items.Clear()
                state["entries"] = self._vault.all_entries()
                state["revealed"] = False
                if not state["entries"]:
                    lb.Items.Add("(저장된 로그인 정보가 없습니다)")
                    pw_preview.Text = "웹사이트 로그인 시 상단에 저장/변경 배너가 자동으로 표시됩니다."
                else:
                    for e_item in state["entries"]:
                        lb.Items.Add(f"{e_item.get('host', '')}   |   ID: {e_item.get('username', '')}")

            def _selected() -> Optional[dict[str, Any]]:
                idx = lb.SelectedIndex
                if 0 <= idx < len(state["entries"]):
                    return state["entries"][idx]
                return None

            def _on_fill(_s: Any, _e: Any) -> None:
                item = _selected()
                tab = self._active_tab()
                if not item or not tab or not tab.core:
                    return
                u_js = json.dumps(str(item.get("username") or ""))
                p_js = json.dumps(str(item.get("password") or ""))
                tab.core.ExecuteScriptAsync(
                    f"window.__goodEtcFillCred && window.__goodEtcFillCred({u_js}, {p_js});"
                )
                self._show_toast(f"🔑 {item.get('host', '')} 자동완성 적용됨")
                dlg.Close()

            def _on_reveal(_s: Any, _e: Any) -> None:
                item = _selected()
                if not item:
                    return
                state["revealed"] = not state["revealed"]
                if state["revealed"]:
                    pw_preview.Text = f"ID: {item['username']}   /   PW: {item['password']}"
                else:
                    pw_preview.Text = f"ID: {item['username']}   /   PW: {'•' * len(str(item['password']))}"

            def _on_copy(_s: Any, _e: Any) -> None:
                item = _selected()
                if not item:
                    return
                try:
                    Clipboard.SetText(str(item["password"]))
                    pw_preview.Text = "비밀번호를 클립보드에 복사했습니다."
                except Exception:
                    pass

            def _on_delete(_s: Any, _e: Any) -> None:
                item = _selected()
                if not item:
                    return
                self._vault.delete_credential(str(item["origin"]), str(item["username"]))
                _refresh()

            def _on_clear_all(_s: Any, _e: Any) -> None:
                self._vault.clear_all()
                _refresh()

            btn_specs = [
                ("이 탭 채우기", 16, 94, _on_fill),
                ("비번 보기", 116, 86, _on_reveal),
                ("비번 복사", 208, 86, _on_copy),
                ("선택 삭제", 300, 86, _on_delete),
                ("전체 삭제", 392, 119, _on_clear_all),
            ]
            for label_txt, bx, bw, handler in btn_specs:
                b = Button()
                b.Text = label_txt
                b.Location = Point(bx, 304)
                b.Size = Size(bw, 32)
                b.Font = self._font_small
                b.BackColor = rgb("tab_active", self._theme)
                b.ForeColor = rgb("text", self._theme)
                b.FlatStyle = getattr(System.Windows.Forms.FlatStyle, "Flat")
                b.Click += handler
                dlg.Controls.Add(b)

            _refresh()
            dlg.ShowDialog(self)

        def _add_current_to_favorites(self) -> None:
            tab = self._active_tab()
            if not tab or tab.pinned or not tab.url or tab.url == "about:blank":
                return
            if self._is_url_bookmarked(tab.url):
                target = self._norm_fav_url(tab.url)
                matched = next(
                    (b for b in self._bookmarks if self._norm_fav_url(b.get("url", "")) == target),
                    None,
                )
                if matched:
                    self._delete_bookmark(matched)
                    self._sync_nav_buttons()
                return
            title = tab.title or _extract_host(tab.url) or tab.url
            self._bookmarks.append({"title": title, "url": tab.url})
            self._save_cached_bookmarks(self._bookmarks)
            self._bookmarks_bar.Invalidate()
            self._dispatch_home_event(
                "goodetc:browser-add-favorite",
                {"title": title, "url": tab.url},
            )
            self._sync_nav_buttons()
            self._show_toast(f"★ 즐겨찾기 추가: {title[:24]}")

    return {
        name: fn
        for name, fn in _BookmarksVaultMethods.__dict__.items()
        if not name.startswith("__")
    }
