"""Omnibox Smart Autocomplete Dropdown, Browsing History, and Quick Tab Search Palette (Ctrl+Shift+A)."""
from __future__ import annotations

import ctypes
import json
import os
from typing import Any

try:
    from pylauncher.browser.navigation_adblock import (
        BrowserTab,
        _apply_windows_dark_titlebar,
        _extract_host,
        normalize_navigation_input,
        rank_omnibox_suggestions,
        record_history_entry,
    )
except ImportError:
    from browser.navigation_adblock import (  # type: ignore
        BrowserTab,
        _apply_windows_dark_titlebar,
        _extract_host,
        normalize_navigation_input,
        rank_omnibox_suggestions,
        record_history_entry,
    )


def build_omnibox_tab_search_methods(deps: dict[str, Any]) -> dict[str, Any]:
    System = deps["System"]
    Color = deps["Color"]
    Font = deps["Font"]
    FontStyle = deps["FontStyle"]
    Pen = deps["Pen"]
    Point = deps["Point"]
    Rectangle = deps["Rectangle"]
    RectangleF = deps["RectangleF"]
    Size = deps["Size"]
    SolidBrush = deps["SolidBrush"]
    StringAlignment = deps["StringAlignment"]
    StringFormat = deps["StringFormat"]
    StringTrimming = deps["StringTrimming"]
    SmoothingMode = deps["SmoothingMode"]
    BorderStyle = deps["BorderStyle"]
    Cursors = deps["Cursors"]
    DockStyle = deps["DockStyle"]
    Form = deps["Form"]
    FormBorderStyle = deps["FormBorderStyle"]
    FormStartPosition = deps["FormStartPosition"]
    FormWindowState = deps["FormWindowState"]
    Keys = deps["Keys"]
    Label = deps["Label"]
    MouseButtons = deps["MouseButtons"]
    TextBox = deps["TextBox"]
    rgb = deps["rgb"]
    _hwnd_int = deps["_hwnd_int"]
    rounded_path = deps["rounded_path"]
    DoubleBufferedPanel = deps["DoubleBufferedPanel"]
    PillIconButton = deps["PillIconButton"]
    home_url = deps["home_url"]

    OMNI_ROW_H = 42
    OMNI_FOOTER_H = 24
    OMNI_PAD = 6

    class _OmniboxTabSearchMethods:
        # ---- Browsing History Persistence (browser_prefs.json) ----
        def _load_browsing_history(self) -> list[dict[str, str]]:
            try:
                p = self._prefs_path()
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8")) or {}
                    raw_list = data.get("history")
                    if isinstance(raw_list, list):
                        cleaned: list[dict[str, str]] = []
                        for item in raw_list[:120]:
                            if not isinstance(item, dict):
                                continue
                            u = str(item.get("url") or "").strip()
                            t = str(item.get("title") or "").strip()
                            if u and u.startswith(("http://", "https://", "file://")):
                                cleaned.append(
                                    {
                                        "title": t or _extract_host(u) or u,
                                        "url": u,
                                        "ts": str(item.get("ts") or ""),
                                    }
                                )
                        return cleaned
            except Exception:
                pass
            return []

        def _save_browsing_history(self) -> None:
            try:
                p = self._prefs_path()
                data: dict[str, Any] = {}
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8")) or {}
                data["history"] = list(self._history_entries[:120])
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass

        def _record_tab_history(self, tab: BrowserTab | None) -> None:
            if not tab or tab.pinned or tab.incognito:
                return
            url = str(tab.url or "").strip()
            if not url or url == "about:blank":
                return
            updated = record_history_entry(
                self._history_entries,
                url,
                tab.title,
                home_url=home_url,
                max_items=120,
            )
            if updated != self._history_entries:
                self._history_entries = updated
                self._save_browsing_history()

        def _clear_browsing_history(self) -> None:
            self._history_entries = []
            self._save_browsing_history()
            self._hide_omni_popup()
            self._show_toast("🕘 최근 방문 기록을 모두 삭제했습니다", 2.2)

        # ---- Shared Navigation Helper ----
        def _navigate_omnibox_target(self, raw_or_url: str) -> None:
            raw = str(raw_or_url or "").strip()
            if not raw:
                return
            self._hide_omni_popup()
            if raw in {"good-etc://home", "home"}:
                self._focus_home_tab()
                return
            url = normalize_navigation_input(raw)
            tab = self._active_tab()
            if not tab or tab.pinned:
                self._create_tab(url, title=_extract_host(url) or "새 탭", activate=True)
                return
            tab.user_blank_omnibox = False
            tab.omni_draft = None
            tab.url = url
            tab.title = _extract_host(url) or "새 탭"
            self._sync_omnibox(force=True)
            self._tab_strip.Invalidate()
            if tab.core:
                try:
                    if tab.loading:
                        tab.core.Stop()
                except Exception:
                    pass
                tab.core.Navigate(url)
                if tab.webview:
                    tab.webview.Focus()
            else:
                tab.focus_webview_on_ready = True

        def _serialize_open_tabs_for_search(self) -> list[dict[str, Any]]:
            return [
                {
                    "tab_id": t.tab_id,
                    "title": t.title or "새 탭",
                    "url": t.url or "",
                    "pinned": bool(t.pinned),
                    "incognito": bool(t.incognito),
                    "suspended": bool(t.suspended),
                    "muted": bool(t.muted),
                }
                for t in self._tabs
            ]

        # ---- Omnibox Non-Activating Autocomplete Dropdown ----
        def _is_omni_popup_visible(self) -> bool:
            return bool(
                self._omni_popup is not None
                and not self._omni_popup.IsDisposed
                and self._omni_popup.Visible
            )

        def _is_cursor_inside_omni_popup(self) -> bool:
            if not self._is_omni_popup_visible():
                return False
            try:
                pos = System.Windows.Forms.Control.MousePosition
                return bool(self._omni_popup.Bounds.Contains(pos))
            except Exception:
                return False

        def _hide_omni_popup(self) -> None:
            self._omni_sel_idx = -1
            self._omni_hover_idx = -1
            if self._omni_popup is not None and not self._omni_popup.IsDisposed:
                try:
                    self._omni_popup.Hide()
                except Exception:
                    pass

        def _ensure_omni_popup(self) -> Any:
            if self._omni_popup is not None and not self._omni_popup.IsDisposed:
                return self._omni_popup

            popup = Form()
            popup.FormBorderStyle = getattr(FormBorderStyle, "None")
            popup.ShowInTaskbar = False
            popup.StartPosition = FormStartPosition.Manual
            popup.TopMost = False
            popup.BackColor = rgb("nav_bg", self._theme)

            canvas = DoubleBufferedPanel()
            canvas.Dock = DockStyle.Fill
            canvas.Cursor = Cursors.Hand
            canvas.Paint += self._paint_omni_popup
            canvas.MouseMove += self._on_omni_popup_mouse_move
            canvas.MouseLeave += self._on_omni_popup_mouse_leave
            canvas.MouseDown += self._on_omni_popup_mouse_down
            popup.Controls.Add(canvas)

            self._omni_popup = popup
            self._omni_popup_canvas = canvas
            return popup

        def _show_popup_no_activate(self, popup: Any, x: int, y: int, w: int, h: int) -> None:
            try:
                _ = popup.Handle
                if popup.Owner is None:
                    popup.Owner = self
                popup.Bounds = Rectangle(x, y, w, h)
                if os.name == "nt":
                    hwnd = _hwnd_int(popup)
                    # SW_SHOWNOACTIVATE = 4, SWP_NOACTIVATE = 0x0010, SWP_NOZORDER = 0x0004, SWP_SHOWWINDOW = 0x0040
                    ctypes.windll.user32.SetWindowPos(hwnd, 0, x, y, w, h, 0x0010 | 0x0004 | 0x0040)
                    ctypes.windll.user32.ShowWindow(hwnd, 4)
                    popup.Visible = True
                else:
                    popup.Show(self)
            except Exception:
                pass

        def _reposition_omni_popup(self) -> None:
            if not self._is_omni_popup_visible():
                return
            if self.WindowState == FormWindowState.Minimized or not self.Visible:
                self._hide_omni_popup()
                return
            count = len(self._omni_suggestions)
            if count == 0:
                self._hide_omni_popup()
                return
            try:
                pt = self._omni_box.PointToScreen(Point(0, self._omni_box.Height + 4))
                w = max(280, self._omni_box.Width)
                h = OMNI_PAD * 2 + count * OMNI_ROW_H + OMNI_FOOTER_H
                self._omni_popup.Bounds = Rectangle(pt.X, pt.Y, w, h)
                self._omni_popup_canvas.Invalidate()
            except Exception:
                pass

        def _update_omni_popup(self, *, allow_empty: bool = False) -> None:
            if not self._omni_focused or self.WindowState == FormWindowState.Minimized:
                self._hide_omni_popup()
                return
            raw = str(self._omni_input.Text or "").strip()
            if raw == "good-etc://home":
                self._hide_omni_popup()
                return
            if not raw and not allow_empty:
                self._hide_omni_popup()
                return

            suggestions = rank_omnibox_suggestions(
                raw,
                open_tabs=self._serialize_open_tabs_for_search(),
                bookmarks=self._bookmarks,
                history=self._history_entries,
                active_tab_id=self._active_tab_id,
                limit=7,
            )
            self._omni_suggestions = suggestions
            if not suggestions:
                self._hide_omni_popup()
                return

            if allow_empty and not raw:
                self._omni_sel_idx = 0
            elif self._omni_sel_idx >= len(suggestions):
                self._omni_sel_idx = -1
            self._omni_hover_idx = -1

            popup = self._ensure_omni_popup()
            popup.BackColor = rgb("nav_bg", self._theme)
            try:
                pt = self._omni_box.PointToScreen(Point(0, self._omni_box.Height + 4))
                w = max(280, self._omni_box.Width)
                h = OMNI_PAD * 2 + len(suggestions) * OMNI_ROW_H + OMNI_FOOTER_H
                self._show_popup_no_activate(popup, pt.X, pt.Y, w, h)
                self._omni_popup_canvas.Invalidate()
            except Exception:
                pass

        def _move_omni_selection(self, delta: int) -> bool:
            if not self._is_omni_popup_visible():
                if delta > 0:
                    self._update_omni_popup(allow_empty=True)
                    if self._is_omni_popup_visible() and self._omni_suggestions:
                        self._omni_sel_idx = 0
                        self._omni_popup_canvas.Invalidate()
                        return True
                return False
            count = len(self._omni_suggestions)
            if count <= 0:
                return False
            if self._omni_sel_idx < 0:
                self._omni_sel_idx = 0 if delta > 0 else count - 1
            else:
                self._omni_sel_idx = (self._omni_sel_idx + delta) % count
            self._omni_popup_canvas.Invalidate()
            return True

        def _accept_omni_suggestion(self, idx: int) -> bool:
            if idx < 0 or idx >= len(self._omni_suggestions):
                return False
            item = self._omni_suggestions[idx]
            self._hide_omni_popup()

            if item.get("kind") == "tab":
                tid = int(item.get("tab_id", -1))
                target_tab = self._find_tab(tid)
                if target_tab is not None:
                    cur = self._active_tab()
                    if cur and cur.user_blank_omnibox:
                        cur.user_blank_omnibox = False
                        cur.omni_draft = None
                    self._activate_tab(tid)
                    if target_tab.webview:
                        target_tab.webview.Focus()
                    self._show_toast(f"⇄ 열린 탭 전환: {(target_tab.title or '')[:26]}", 1.5)
                    return True

            url = str(item.get("url") or "").strip()
            if url:
                self._navigate_omnibox_target(url)
                return True
            return False

        def _hit_test_omni_popup_row(self, y: int) -> int:
            rel_y = y - OMNI_PAD
            if rel_y < 0:
                return -1
            idx = rel_y // OMNI_ROW_H
            if 0 <= idx < len(self._omni_suggestions):
                return int(idx)
            return -1

        def _on_omni_popup_mouse_move(self, _s: Any, e: Any) -> None:
            idx = self._hit_test_omni_popup_row(e.Y)
            if idx != self._omni_hover_idx:
                self._omni_hover_idx = idx
                self._omni_popup_canvas.Cursor = Cursors.Hand if idx >= 0 else Cursors.Default
                self._omni_popup_canvas.Invalidate()

        def _on_omni_popup_mouse_leave(self, _s: Any, _e: Any) -> None:
            if self._omni_hover_idx != -1:
                self._omni_hover_idx = -1
                self._omni_popup_canvas.Invalidate()

        def _on_omni_popup_mouse_down(self, _s: Any, e: Any) -> None:
            if e.Button != MouseButtons.Left:
                return
            idx = self._hit_test_omni_popup_row(e.Y)
            if idx >= 0:
                self._accept_omni_suggestion(idx)

        def _paint_omni_popup(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.SmoothingMode = SmoothingMode.AntiAlias
            w = self._omni_popup_canvas.Width
            h = self._omni_popup_canvas.Height
            g.Clear(rgb("omni_bg", self._theme))

            outer = Rectangle(0, 0, max(10, w - 1), max(10, h - 1))
            g.DrawRectangle(Pen(rgb("top_edge", self._theme), 1.2), outer)

            sf_left = StringFormat()
            sf_left.Trimming = StringTrimming.EllipsisCharacter
            sf_left.LineAlignment = StringAlignment.Center
            sf_left.FormatFlags = System.Drawing.StringFormatFlags.NoWrap

            sf_center = StringFormat()
            sf_center.Alignment = StringAlignment.Center
            sf_center.LineAlignment = StringAlignment.Center

            for idx, item in enumerate(self._omni_suggestions):
                ry = OMNI_PAD + idx * OMNI_ROW_H
                row_rect = Rectangle(6, ry, max(20, w - 12), OMNI_ROW_H - 2)
                is_sel = idx == self._omni_sel_idx
                is_hov = idx == self._omni_hover_idx

                if is_sel or is_hov:
                    fill_key = "tab_active" if is_sel else "tab_hover"
                    with rounded_path(row_rect, 8) as rp:
                        g.FillPath(SolidBrush(rgb(fill_key, self._theme)), rp)
                        if is_sel:
                            g.DrawPath(Pen(rgb("accent", self._theme), 1.0), rp)

                kind = str(item.get("kind") or "history")
                url = str(item.get("url") or "")
                title = str(item.get("title") or url)
                badge = str(item.get("badge") or "")
                host = _extract_host(url)

                # Left favicon or kind glyph
                fav_bmp = self._favicon_bitmaps.get(host) if host else None
                if fav_bmp is not None:
                    try:
                        g.DrawImage(fav_bmp, Rectangle(16, ry + 12, 16, 16))
                    except Exception:
                        fav_bmp = None
                if fav_bmp is None:
                    if host and kind in {"bookmark", "history"}:
                        self._get_or_fetch_favicon(url)
                    glyph = "⇄" if kind == "tab" else ("★" if kind == "bookmark" else "🕘")
                    glyph_col = (
                        rgb("accent", self._theme)
                        if kind in {"tab", "bookmark"}
                        else rgb("text_muted", self._theme)
                    )
                    g.DrawString(
                        glyph,
                        self._font_tab_bold,
                        SolidBrush(glyph_col),
                        RectangleF(12.0, float(ry), 24.0, float(OMNI_ROW_H - 2)),
                        sf_center,
                    )

                # Right source pill badge
                badge_w = 72 if kind == "bookmark" else (64 if kind == "tab" else 58)
                bx = max(120, w - badge_w - 16)
                b_rect = Rectangle(bx, ry + 10, badge_w, 20)
                if kind == "tab":
                    b_bg = rgb("accent_soft", self._theme)
                    b_fg = rgb("accent", self._theme)
                elif kind == "bookmark":
                    b_bg = rgb("btn_hover", self._theme)
                    b_fg = rgb("accent", self._theme)
                else:
                    b_bg = rgb("strip_bg", self._theme)
                    b_fg = rgb("text_muted", self._theme)
                with rounded_path(b_rect, 9) as bp:
                    g.FillPath(SolidBrush(b_bg), bp)
                g.DrawString(
                    badge,
                    self._font_small,
                    SolidBrush(b_fg),
                    RectangleF(float(bx), float(ry + 10), float(badge_w), 20.0),
                    sf_center,
                )

                # Title & dimmed URL subtitle
                text_w = float(max(60, bx - 46))
                g.DrawString(
                    title,
                    self._font_tab_bold if (is_sel or kind == "tab") else self._font_tab,
                    SolidBrush(rgb("text", self._theme)),
                    RectangleF(40.0, float(ry + 3), text_w, 19.0),
                    sf_left,
                )
                g.DrawString(
                    url,
                    self._font_small,
                    SolidBrush(rgb("text_muted", self._theme)),
                    RectangleF(40.0, float(ry + 21), text_w, 16.0),
                    sf_left,
                )

            # Footer keyboard hint bar
            fy = h - OMNI_FOOTER_H
            g.DrawLine(Pen(rgb("border", self._theme), 1.0), 8, fy, max(10, w - 8), fy)
            g.DrawString(
                "↑↓ 항목 선택   ·   Enter 이동 또는 열린 탭 전환   ·   Esc 닫기",
                self._font_small,
                SolidBrush(rgb("text_muted", self._theme)),
                RectangleF(14.0, float(fy + 1), float(max(80, w - 28)), float(OMNI_FOOTER_H - 2)),
                sf_left,
            )

        # ---- Quick Tab Search & Switcher Palette (Ctrl+Shift+A / '⌄' button) ----
        def _open_tab_search_palette(self) -> None:
            self._hide_omni_popup()
            existing = getattr(self, "_tab_search_dlg", None)
            if existing is not None and not existing.IsDisposed:
                try:
                    existing.Activate()
                    return
                except Exception:
                    pass

            dlg = Form()
            dlg.Text = "열린 탭 · 즐겨찾기 빠른 검색 (Ctrl+Shift+A)"
            dlg.Width = 540
            dlg.Height = 470
            dlg.StartPosition = FormStartPosition.CenterParent
            dlg.FormBorderStyle = FormBorderStyle.FixedDialog
            dlg.MaximizeBox = False
            dlg.MinimizeBox = False
            dlg.ShowInTaskbar = False
            dlg.KeyPreview = True
            dlg.BackColor = rgb("nav_bg", self._theme)
            dlg.ForeColor = rgb("text", self._theme)
            self._tab_search_dlg = dlg

            dlg.Load += lambda _s, _e: _apply_windows_dark_titlebar(
                _hwnd_int(dlg), self._theme == "dark"
            )

            # Top search header container
            header = DoubleBufferedPanel()
            header.Dock = DockStyle.Top
            header.Height = 64
            header.BackColor = rgb("nav_bg", self._theme)

            search_box = DoubleBufferedPanel()
            search_box.Location = Point(14, 12)
            search_box.Size = Size(382, 34)

            txt = TextBox()
            txt.BorderStyle = getattr(BorderStyle, "None")
            txt.Font = self._font_omni
            txt.BackColor = rgb("omni_bg", self._theme)
            txt.ForeColor = rgb("text", self._theme)
            txt.Location = Point(32, 7)
            txt.Size = Size(340, 20)
            search_box.Controls.Add(txt)

            def _paint_search_box(_s: Any, e: Any) -> None:
                g = e.Graphics
                g.SmoothingMode = SmoothingMode.AntiAlias
                r = Rectangle(1, 1, search_box.Width - 2, search_box.Height - 2)
                with rounded_path(r, 12) as sp:
                    g.FillPath(SolidBrush(rgb("omni_bg", self._theme)), sp)
                    g.DrawPath(Pen(rgb("accent", self._theme), 1.3), sp)
                isf = StringFormat()
                isf.Alignment = StringAlignment.Center
                isf.LineAlignment = StringAlignment.Center
                g.DrawString(
                    "🔍",
                    self._font_small,
                    SolidBrush(rgb("accent", self._theme)),
                    RectangleF(6.0, 0.0, 22.0, float(search_box.Height)),
                    isf,
                )

            search_box.Paint += _paint_search_box
            header.Controls.Add(search_box)

            btn_clear_hist = PillIconButton(
                "🕘 기록 삭제",
                lambda: (_clear_hist_in_dlg()),
                width_px=104,
                height_px=30,
                pill=True,
                font_size=8.2,
            )
            btn_clear_hist.set_state(
                theme=self._theme,
                enabled=bool(self._history_entries),
            )
            btn_clear_hist.Location = Point(406, 14)
            header.Controls.Add(btn_clear_hist)

            lbl_summary = Label()
            lbl_summary.Location = Point(18, 47)
            lbl_summary.Size = Size(495, 16)
            lbl_summary.Font = Font("Malgun Gothic", 8.0, FontStyle.Regular)
            lbl_summary.ForeColor = rgb("text_muted", self._theme)
            header.Controls.Add(lbl_summary)

            # Footer shortcut bar
            footer = DoubleBufferedPanel()
            footer.Dock = DockStyle.Bottom
            footer.Height = 28
            footer.BackColor = rgb("strip_bg", self._theme)

            def _paint_footer(_s: Any, e: Any) -> None:
                g = e.Graphics
                g.Clear(rgb("strip_bg", self._theme))
                g.DrawLine(Pen(rgb("border", self._theme), 1.0), 0, 0, footer.Width, 0)
                fsf = StringFormat()
                fsf.LineAlignment = StringAlignment.Center
                g.DrawString(
                    "↑↓ 이동  ·  Enter 탭 전환/열기  ·  Ctrl+W 또는 × 탭 닫기  ·  Esc 닫기",
                    self._font_small,
                    SolidBrush(rgb("text_muted", self._theme)),
                    RectangleF(14.0, 0.0, float(footer.Width - 28), float(footer.Height)),
                    fsf,
                )

            footer.Paint += _paint_footer

            # Scrollable custom-painted list canvas
            list_canvas = DoubleBufferedPanel()
            list_canvas.Dock = DockStyle.Fill
            list_canvas.BackColor = rgb("omni_bg", self._theme)
            list_canvas.Cursor = Cursors.Hand

            state: dict[str, Any] = {
                "items": [],
                "sel": 0,
                "hover": -1,
                "hover_close": -1,
                "scroll_y": 0,
            }
            ROW_H = 46

            def _rebuild_items() -> None:
                q = str(txt.Text or "").strip().lower()
                tokens = [tok for tok in q.split() if tok]
                rows: list[dict[str, Any]] = []

                open_cnt = len(self._tabs)
                sleep_cnt = sum(1 for t in self._tabs if t.suspended)

                for idx, t in enumerate(self._tabs):
                    title = "Good ETC 홈 (워크벤치)" if t.pinned else (t.title or "새 탭")
                    url_disp = "good-etc://home" if t.pinned else (t.url or "about:blank")
                    hay = f"{title.lower()} {url_disp.lower()}"
                    if tokens and not all(tok in hay for tok in tokens):
                        continue

                    tags: list[str] = []
                    if t.tab_id == self._active_tab_id:
                        tags.append("● 현재")
                    if t.pinned:
                        tags.append("✦ 고정")
                    if t.incognito:
                        tags.append("◈ 시크릿")
                    if t.suspended:
                        tags.append("☾ 절전")
                    if t.muted:
                        tags.append("🔇 음소거")

                    rows.append(
                        {
                            "kind": "open_tab",
                            "tab_id": t.tab_id,
                            "pinned": t.pinned,
                            "active": t.tab_id == self._active_tab_id,
                            "incognito": t.incognito,
                            "suspended": t.suspended,
                            "title": f"[{idx + 1}] {title}",
                            "url": url_disp,
                            "badge": " · ".join(tags) if tags else "열린 탭",
                        }
                    )

                extra = rank_omnibox_suggestions(
                    q,
                    open_tabs=[],
                    bookmarks=self._bookmarks,
                    history=self._history_entries,
                    active_tab_id=-1,
                    limit=12,
                )
                open_urls = {str(t.url or "").rstrip("/") for t in self._tabs if not t.pinned}
                for item in extra:
                    u = str(item.get("url") or "").strip()
                    if u.rstrip("/") in open_urls:
                        continue
                    rows.append(
                        {
                            "kind": str(item.get("kind") or "history"),
                            "tab_id": -1,
                            "pinned": False,
                            "active": False,
                            "incognito": False,
                            "suspended": False,
                            "title": str(item.get("title") or u),
                            "url": u,
                            "badge": str(item.get("badge") or ""),
                        }
                    )

                state["items"] = rows
                if not rows:
                    state["sel"] = -1
                else:
                    state["sel"] = max(0, min(int(state["sel"]), len(rows) - 1))
                state["hover"] = -1
                state["hover_close"] = -1
                _ensure_visible()
                lbl_summary.Text = (
                    f"열린 탭 {open_cnt}개 (절전 {sleep_cnt}개)  ·  검색 결과 {len(rows)}건"
                )
                btn_clear_hist.set_state(enabled=bool(self._history_entries))
                list_canvas.Invalidate()

            def _ensure_visible() -> None:
                sel = int(state["sel"])
                if sel < 0:
                    state["scroll_y"] = 0
                    return
                vh = max(ROW_H, list_canvas.Height - 12)
                top_y = sel * ROW_H
                bot_y = top_y + ROW_H
                sy = int(state["scroll_y"])
                if top_y < sy:
                    sy = top_y
                elif bot_y > sy + vh:
                    sy = bot_y - vh
                max_scroll = max(0, len(state["items"]) * ROW_H - vh)
                state["scroll_y"] = max(0, min(sy, max_scroll))

            def _clear_hist_in_dlg() -> None:
                self._clear_browsing_history()
                _rebuild_items()
                txt.Focus()

            def _activate_row(idx: int) -> None:
                items = state["items"]
                if idx < 0 or idx >= len(items):
                    return
                row = items[idx]
                dlg.Close()
                if row["kind"] == "open_tab":
                    tid = int(row["tab_id"])
                    self._activate_tab(tid)
                    t = self._find_tab(tid)
                    if t and t.webview:
                        t.webview.Focus()
                else:
                    u = str(row.get("url") or "").strip()
                    if u:
                        self._create_tab(u, title=_extract_host(u) or "새 탭", activate=True)

            def _close_row_tab(idx: int) -> None:
                items = state["items"]
                if idx < 0 or idx >= len(items):
                    return
                row = items[idx]
                if row["kind"] != "open_tab" or row.get("pinned"):
                    return
                self._close_tab(int(row["tab_id"]))
                _rebuild_items()
                txt.Focus()

            def _hit_row(x: int, y: int) -> tuple[int, bool]:
                rel = y - 6 + int(state["scroll_y"])
                if rel < 0:
                    return -1, False
                idx = rel // ROW_H
                items = state["items"]
                if idx < 0 or idx >= len(items):
                    return -1, False
                row = items[idx]
                can_close = row["kind"] == "open_tab" and not row.get("pinned")
                cx = list_canvas.Width - 36
                in_close = bool(can_close and cx <= x <= cx + 22)
                return int(idx), in_close

            def _paint_list(_s: Any, e: Any) -> None:
                g = e.Graphics
                g.SmoothingMode = SmoothingMode.AntiAlias
                g.Clear(rgb("omni_bg", self._theme))
                items = state["items"]
                w = list_canvas.Width
                h = list_canvas.Height

                sf_l = StringFormat()
                sf_l.Trimming = StringTrimming.EllipsisCharacter
                sf_l.LineAlignment = StringAlignment.Center
                sf_l.FormatFlags = System.Drawing.StringFormatFlags.NoWrap

                sf_c = StringFormat()
                sf_c.Alignment = StringAlignment.Center
                sf_c.LineAlignment = StringAlignment.Center

                if not items:
                    g.DrawString(
                        "일치하는 열린 탭이나 즐겨찾기가 없습니다.",
                        self._font_tab,
                        SolidBrush(rgb("text_muted", self._theme)),
                        RectangleF(0.0, 0.0, float(w), float(h)),
                        sf_c,
                    )
                    return

                sy = int(state["scroll_y"])
                for idx, row in enumerate(items):
                    ry = 6 + idx * ROW_H - sy
                    if ry + ROW_H < 0 or ry > h:
                        continue
                    r_rect = Rectangle(10, ry, max(40, w - 20), ROW_H - 4)
                    is_sel = idx == state["sel"]
                    is_hov = idx == state["hover"]

                    if is_sel or is_hov:
                        with rounded_path(r_rect, 8) as rp:
                            g.FillPath(
                                SolidBrush(
                                    rgb("tab_active" if is_sel else "tab_hover", self._theme)
                                ),
                                rp,
                            )
                            if is_sel:
                                g.DrawPath(Pen(rgb("accent", self._theme), 1.1), rp)

                    kind = row["kind"]
                    can_close = kind == "open_tab" and not row.get("pinned")
                    right_pad = 44 if can_close else 16

                    # Badge pill
                    badge = str(row.get("badge") or "")
                    bw = min(148, max(62, len(badge) * 9 + 20))
                    bx = max(160, w - right_pad - bw)
                    b_rect = Rectangle(bx, ry + 11, bw, 20)
                    if row.get("active"):
                        b_bg = rgb("accent_soft", self._theme)
                        b_fg = rgb("accent", self._theme)
                    elif row.get("incognito"):
                        b_bg = rgb("btn_hover", self._theme)
                        b_fg = rgb("incognito", self._theme)
                    elif kind == "open_tab":
                        b_bg = rgb("btn_hover", self._theme)
                        b_fg = rgb("text", self._theme)
                    else:
                        b_bg = rgb("strip_bg", self._theme)
                        b_fg = rgb("text_muted", self._theme)
                    with rounded_path(b_rect, 9) as bp:
                        g.FillPath(SolidBrush(b_bg), bp)
                    g.DrawString(
                        badge,
                        self._font_small,
                        SolidBrush(b_fg),
                        RectangleF(float(bx), float(ry + 11), float(bw), 20.0),
                        sf_c,
                    )

                    # Left icon
                    url = str(row.get("url") or "")
                    host = _extract_host(url)
                    fav_bmp = self._favicon_bitmaps.get(host) if host else None
                    if fav_bmp is not None:
                        try:
                            g.DrawImage(fav_bmp, Rectangle(20, ry + 13, 16, 16))
                        except Exception:
                            fav_bmp = None
                    if fav_bmp is None:
                        glyph = (
                            "✦"
                            if row.get("pinned")
                            else ("●" if row.get("active") else ("★" if kind == "bookmark" else ("🕘" if kind == "history" else "▢")))
                        )
                        g_col = (
                            rgb("accent", self._theme)
                            if (row.get("pinned") or row.get("active") or kind == "bookmark")
                            else rgb("text_muted", self._theme)
                        )
                        g.DrawString(
                            glyph,
                            self._font_tab_bold,
                            SolidBrush(g_col),
                            RectangleF(16.0, float(ry), 24.0, float(ROW_H - 4)),
                            sf_c,
                        )

                    # Title + URL
                    tw = float(max(60, bx - 52))
                    title_fg = (
                        rgb("text_sleep", self._theme)
                        if row.get("suspended") and not is_sel
                        else rgb("text", self._theme)
                    )
                    g.DrawString(
                        str(row.get("title") or ""),
                        self._font_tab_bold if (is_sel or row.get("active")) else self._font_tab,
                        SolidBrush(title_fg),
                        RectangleF(44.0, float(ry + 4), tw, 19.0),
                        sf_l,
                    )
                    g.DrawString(
                        url,
                        self._font_small,
                        SolidBrush(rgb("text_muted", self._theme)),
                        RectangleF(44.0, float(ry + 23), tw, 16.0),
                        sf_l,
                    )

                    # Close '×' button for non-pinned open tabs
                    if can_close:
                        cx = w - 36
                        c_rect = Rectangle(cx, ry + 12, 18, 18)
                        if state["hover_close"] == idx:
                            with rounded_path(c_rect, 9) as cp:
                                g.FillPath(SolidBrush(rgb("danger", self._theme)), cp)
                            c_fg = Color.White
                        else:
                            c_fg = rgb("text_muted", self._theme)
                        g.DrawString(
                            "×",
                            self._font_small,
                            SolidBrush(c_fg),
                            RectangleF(float(cx), float(ry + 11), 18.0, 19.0),
                            sf_c,
                        )

            list_canvas.Paint += _paint_list

            def _on_list_move(_s: Any, e: Any) -> None:
                idx, in_close = _hit_row(e.X, e.Y)
                hc = idx if in_close else -1
                if idx != state["hover"] or hc != state["hover_close"]:
                    state["hover"] = idx
                    state["hover_close"] = hc
                    list_canvas.Cursor = Cursors.Hand if idx >= 0 else Cursors.Default
                    list_canvas.Invalidate()

            def _on_list_leave(_s: Any, _e: Any) -> None:
                state["hover"] = -1
                state["hover_close"] = -1
                list_canvas.Invalidate()

            def _on_list_down(_s: Any, e: Any) -> None:
                if e.Button == MouseButtons.Left:
                    idx, in_close = _hit_row(e.X, e.Y)
                    if idx >= 0:
                        if in_close:
                            _close_row_tab(idx)
                        else:
                            _activate_row(idx)
                elif e.Button == MouseButtons.Middle:
                    idx, _ = _hit_row(e.X, e.Y)
                    if idx >= 0:
                        _close_row_tab(idx)

            def _on_wheel(_s: Any, e: Any) -> None:
                vh = max(ROW_H, list_canvas.Height - 12)
                max_scroll = max(0, len(state["items"]) * ROW_H - vh)
                delta = -int(getattr(e, "Delta", 0)) // 3
                state["scroll_y"] = max(0, min(int(state["scroll_y"]) + delta, max_scroll))
                list_canvas.Invalidate()

            list_canvas.MouseMove += _on_list_move
            list_canvas.MouseLeave += _on_list_leave
            list_canvas.MouseDown += _on_list_down
            list_canvas.MouseWheel += _on_wheel
            txt.MouseWheel += _on_wheel

            txt.TextChanged += lambda _s, _e: _rebuild_items()

            def _on_dlg_keydown(_s: Any, e: Any) -> None:
                items = state["items"]
                if e.KeyCode == Keys.Escape:
                    e.SuppressKeyPress = True
                    dlg.Close()
                elif e.KeyCode == Keys.Down and items:
                    e.SuppressKeyPress = True
                    state["sel"] = (int(state["sel"]) + 1) % len(items)
                    _ensure_visible()
                    list_canvas.Invalidate()
                elif e.KeyCode == Keys.Up and items:
                    e.SuppressKeyPress = True
                    state["sel"] = (int(state["sel"]) - 1) % len(items)
                    _ensure_visible()
                    list_canvas.Invalidate()
                elif e.KeyCode == Keys.Enter and items:
                    e.SuppressKeyPress = True
                    _activate_row(int(state["sel"]))
                elif e.Control and e.KeyCode == Keys.W and items:
                    e.SuppressKeyPress = True
                    _close_row_tab(int(state["sel"]))

            dlg.KeyDown += _on_dlg_keydown

            dlg.Controls.Add(list_canvas)
            dlg.Controls.Add(footer)
            dlg.Controls.Add(header)

            _rebuild_items()
            dlg.Shown += lambda _s, _e: txt.Focus()
            dlg.ShowDialog(self)

    return {
        name: fn
        for name, fn in _OmniboxTabSearchMethods.__dict__.items()
        if not name.startswith("__")
    }
