"""Main WinForms + WebView2 multi-tab browser window and STA runner."""
from __future__ import annotations

import json
import os
import sys
import threading
import time
import traceback
from pathlib import Path
from typing import Any, Callable, Optional

try:
    from pylauncher.browser.bookmarks_vault_ui import build_bookmarks_vault_methods
    from pylauncher.browser.inspector_helpers import ACTION_TRACKER_JS
    from pylauncher.browser.inspector_ui import build_inspector_methods
    from pylauncher.browser.media_engine import CONTEXT_VIDEO_TRACKER_JS, extract_media_kind
    from pylauncher.browser.media_studio_ui import build_media_studio_methods
    from pylauncher.browser.omnibox_tab_search_ui import build_omnibox_tab_search_methods
    from pylauncher.browser.navigation_adblock import (
        YOUTUBE_ADBLOCK_JS,
        BrowserTab,
        _apply_windows_dark_titlebar,
        _default_downloads_dir,
        _default_profile_dir,
        _extract_host,
        format_ram_mb,
        get_process_tree_ram_bytes,
        is_blocked_resource,
        is_suspicious_redirect,
        normalize_navigation_input,
    )
    from pylauncher.browser.password_vault import (
        PASSWORD_BRIDGE_JS,
        PasswordVault,
        normalize_credential_origin,
    )
    from pylauncher.browser.studio_features_ui import build_studio_feature_methods
    from pylauncher.browser.ui_controls import init_winforms_environment
except ImportError:
    from browser.bookmarks_vault_ui import build_bookmarks_vault_methods  # type: ignore
    from browser.inspector_helpers import ACTION_TRACKER_JS  # type: ignore
    from browser.inspector_ui import build_inspector_methods  # type: ignore
    from browser.media_engine import CONTEXT_VIDEO_TRACKER_JS, extract_media_kind  # type: ignore
    from browser.media_studio_ui import build_media_studio_methods  # type: ignore
    from browser.omnibox_tab_search_ui import build_omnibox_tab_search_methods  # type: ignore
    from browser.navigation_adblock import (  # type: ignore
        YOUTUBE_ADBLOCK_JS,
        BrowserTab,
        _apply_windows_dark_titlebar,
        _default_downloads_dir,
        _default_profile_dir,
        _extract_host,
        format_ram_mb,
        get_process_tree_ram_bytes,
        is_blocked_resource,
        is_suspicious_redirect,
        normalize_navigation_input,
    )
    from browser.password_vault import (  # type: ignore
        PASSWORD_BRIDGE_JS,
        PasswordVault,
        normalize_credential_origin,
    )
    from browser.studio_features_ui import build_studio_feature_methods  # type: ignore
    from browser.ui_controls import init_winforms_environment  # type: ignore


def run_browser_host(
    home_url: str,
    *,
    app_title: str = "Good ETC Studio Browser",
    width: int = 1360,
    height: int = 900,
    sleep_after_seconds: int = 180,
    icon_path: Optional[str] = None,
) -> None:
    """Launch the native WinForms multi-tab WebView2 lightweight browser."""
    deps = init_winforms_environment(
        home_url=home_url,
        app_title=app_title,
        width=width,
        height=height,
        sleep_after_seconds=sleep_after_seconds,
        icon_path=icon_path,
    )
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

    class GoodEtcBrowserForm(Form):
        def __init__(self) -> None:
            super().__init__()
            self.Text = app_title
            self.Width = width
            self.Height = height
            self.MinimumSize = Size(720, 520)
            self.StartPosition = FormStartPosition.CenterScreen
            self.KeyPreview = True
            try:
                if icon_path and Path(icon_path).is_file():
                    self.Icon = Icon(str(icon_path))
                elif getattr(sys, "frozen", False):
                    extracted = Icon.ExtractAssociatedIcon(sys.executable)
                    if extracted is not None:
                        self.Icon = extracted
            except Exception:
                pass

            self._theme = "dark"
            self._adblock_on = True
            self._blocked_count = 0
            self._redirect_blocked_count = 0
            self._tabs: list[BrowserTab] = []
            self._closed_urls: list[str] = []
            self._active_tab_id: int = -1
            self._next_tab_id = 1
            self._hover_tab_id: int = -1
            self._hover_close_id: int = -1
            self._hover_add_btn = False
            self._add_btn_rect = Rectangle(0, 0, 28, 28)
            self._hover_tab_search_btn = False
            self._tab_search_btn_rect = Rectangle(0, 0, 26, 26)
            self._last_tab_strip_tip = ""
            self._drag_tab_id: int = -1
            self._drag_tab_start_x: int = 0
            self._dragging_tab: bool = False
            self._omni_focused = False
            self._syncing_omni = False
            self._omni_popup: Any = None
            self._omni_popup_canvas: Any = None
            self._omni_suggestions: list[dict[str, Any]] = []
            self._omni_sel_idx: int = -1
            self._omni_hover_idx: int = -1
            self._tab_search_dlg: Any = None
            self._history_entries: list[dict[str, str]] = self._load_browsing_history()
            self._env: Any = None
            self._env_ready = False
            self._pending_inits: list[BrowserTab] = []
            self._loading_progress = 0.0
            self._toast_text = ""
            self._toast_until = 0.0
            self._ram_label = "RAM ..."
            self._bookmarks: list[dict[str, str]] = self._load_cached_bookmarks()
            self._bookmark_rects: list[tuple[Any, dict[str, str]]] = []
            self._bookmark_overflow: list[dict[str, str]] = []
            self._bookmark_overflow_rect = Rectangle(0, 0, 0, 0)
            self._hover_bookmark_idx: int = -1
            self._hover_bookmark_overflow = False
            self._last_bookmark_tip = ""
            self._drag_bookmark_idx: int = -1
            self._drag_start_x: int = 0
            self._dragging_bookmark: bool = False
            self._drag_drop_idx: int = -1
            self._favicon_bitmaps: dict[str, Any] = {}
            self._favicon_fetching: set[str] = set()
            self._download_dir: Path = self._load_download_dir()
            self._custom_home_url: str = self._load_custom_home_url()
            self._allow_popups: bool = self._load_allow_popups()
            self._global_zoom: float = self._load_zoom_factor()
            self._syncing_zoom: bool = False
            self._always_on_top: bool = False
            self._opacity_pct: int = 100
            self._dev_inspector_dlg: Any = None
            self._dev_inspector_open: bool = False
            self._inspected_tab_id: str = ""
            self._dev_inspector_notify: Optional[Callable[..., None]] = None
            self._dev_inspector_select_tab: Optional[Callable[[str], None]] = None
            self._vault = PasswordVault()
            self._pending_cred: Optional[dict[str, str]] = None

            self._tooltip = ToolTip()
            self._tooltip.AutoPopDelay = 4000
            self._tooltip.InitialDelay = 350

            self._font_tab = Font("Malgun Gothic", 9.0, FontStyle.Regular)
            self._font_tab_bold = Font("Malgun Gothic", 9.0, FontStyle.Bold)
            self._font_small = Font("Malgun Gothic", 8.2, FontStyle.Bold)
            self._font_omni = Font("Malgun Gothic", 9.8, FontStyle.Regular)

            self._build_ui()
            self._build_tab_context_menu()
            self._apply_theme("dark")

            self.Load += self._on_form_load
            self.KeyDown += self._on_key_down
            self.FormClosing += self._on_form_closing
            self.Padding = Padding(1)
            self.Paint += self._paint_form_frame
            self.Resize += lambda _s, _e: (self.Invalidate(), self._reposition_omni_popup())
            self.LocationChanged += lambda _s, _e: self._reposition_omni_popup()
            self.Deactivate += lambda _s, _e: (
                None if self._is_cursor_inside_omni_popup() else self._hide_omni_popup()
            )

            # Periodic timers (all on UI thread via WinForms Timer)
            self._sleep_timer = WinTimer()
            self._sleep_timer.Interval = 5000
            self._sleep_timer.Tick += self._on_sleep_tick
            self._sleep_timer.Start()

            self._ram_timer = WinTimer()
            self._ram_timer.Interval = 4000
            self._ram_timer.Tick += self._on_ram_tick
            self._ram_timer.Start()

            self._anim_timer = WinTimer()
            self._anim_timer.Interval = 35
            self._anim_timer.Tick += self._on_anim_tick
            self._anim_timer.Start()

        # ---- UI Construction ----
        def _build_ui(self) -> None:
            # 1. Main Content Host (Dock.Fill — added first so Top controls stack above cleanly)
            self._content_host = DoubleBufferedPanel()
            self._content_host.Dock = DockStyle.Fill

            # Floating toast banner inside content host bottom-right
            self._toast_panel = DoubleBufferedPanel()
            self._toast_panel.Visible = False
            self._toast_panel.Size = Size(320, 34)
            self._toast_panel.Paint += self._paint_toast

            # 2. 2px Emerald Loading Bar
            self._progress_bar = DoubleBufferedPanel()
            self._progress_bar.Dock = DockStyle.Top
            self._progress_bar.Height = 2
            self._progress_bar.Paint += self._paint_progress

            # 3. Navigation & Omnibox Bar (42px)
            self._nav_bar = DoubleBufferedPanel()
            self._nav_bar.Dock = DockStyle.Top
            self._nav_bar.Height = 42
            self._nav_bar.Paint += self._paint_nav_bar
            self._nav_bar.Resize += self._layout_nav_bar

            self._btn_back = PillIconButton("←", self._go_back, width_px=30)
            self._btn_fwd = PillIconButton("→", self._go_forward, width_px=30)
            self._btn_reload = PillIconButton("↻", self._reload_or_stop, width_px=30)
            self._btn_home = PillIconButton("🏠", self._go_custom_home, width_px=30)
            self._btn_home.MouseDown += self._on_home_btn_mouse_down

            self._omni_box = DoubleBufferedPanel()
            self._omni_box.Height = 30
            self._omni_box.Paint += self._paint_omni_box
            self._omni_box.MouseDown += self._on_omni_box_mouse_down

            self._omni_input = TextBox()
            self._omni_input.BorderStyle = getattr(BorderStyle, "None")
            self._omni_input.Font = self._font_omni
            self._omni_input.GotFocus += self._on_omni_focus
            self._omni_input.LostFocus += self._on_omni_blur
            self._omni_input.KeyDown += self._on_omni_keydown
            self._omni_input.MouseUp += self._on_omni_mouseup
            self._omni_input.TextChanged += self._on_omni_text_changed
            self._omni_just_focused = False
            self._omni_box.Controls.Add(self._omni_input)

            self._btn_fav = PillIconButton("☆", self._add_current_to_favorites, width_px=30)
            self._btn_fav.MouseDown += self._on_fav_btn_mouse_down
            self._btn_adblock = PillIconButton(
                "🛡", self._toggle_adblock, width_px=32, pill=True
            )
            self._btn_ram = PillIconButton(
                "🧹 ...", self._sweep_memory, width_px=84, pill=True, font_size=8.2
            )
            self._btn_media = PillIconButton(
                "🎬", self._open_media_downloader, width_px=42, pill=True, font_size=8.4
            )
            self._btn_studio = PillIconButton(
                "⚡", self._open_studio_hub, width_px=32, pill=True, font_size=9.2
            )
            self._btn_dl = PillIconButton("↓", self._open_downloads, width_px=30)

            self._tooltip.SetToolTip(self._btn_back, "뒤로 (Alt+←)")
            self._tooltip.SetToolTip(self._btn_fwd, "앞으로 (Alt+→)")
            self._tooltip.SetToolTip(self._btn_reload, "새로고침 / 중지 (Ctrl+R)")
            self._tooltip.SetToolTip(
                self._btn_home,
                f"홈 페이지 이동: {self._custom_home_url} (우클릭: 홈 주소 변경)",
            )
            self._tooltip.SetToolTip(self._btn_fav, "Good ETC 즐겨찾기에 추가")
            self._tooltip.SetToolTip(
                self._btn_adblock, "광고·트래커 및 강제 리다이렉트 차단 ON/OFF"
            )
            self._tooltip.SetToolTip(
                self._btn_ram, "원클릭 메모리 정리 (비활성 탭 즉시 절전)"
            )
            self._tooltip.SetToolTip(
                self._btn_media, "페이지 영상 감지 · PIP · 4배속 · 다운로드"
            )
            self._tooltip.SetToolTip(
                self._btn_studio,
                "Good ETC 스튜디오 도구 (항상 위 · 투명도 · 전체 캡처/PDF · 메모/AI · 다크 · 비밀번호 · 시크릿)",
            )
            self._tooltip.SetToolTip(self._btn_dl, "다운로드 목록 / 저장 경로 변경")

            for ctrl in (
                self._btn_back,
                self._btn_fwd,
                self._btn_reload,
                self._btn_home,
                self._omni_box,
                self._btn_fav,
                self._btn_adblock,
                self._btn_ram,
                self._btn_media,
                self._btn_studio,
                self._btn_dl,
            ):
                self._nav_bar.Controls.Add(ctrl)

            # 3b. Single-Row Bookmarks Bar (30px, right below address bar)
            self._bookmarks_bar = DoubleBufferedPanel()
            self._bookmarks_bar.Dock = DockStyle.Top
            self._bookmarks_bar.Height = 30
            self._bookmarks_bar.Cursor = Cursors.Hand
            self._bookmarks_bar.Paint += self._paint_bookmarks_bar
            self._bookmarks_bar.MouseMove += self._on_bookmarks_mouse_move
            self._bookmarks_bar.MouseLeave += self._on_bookmarks_mouse_leave
            self._bookmarks_bar.MouseDown += self._on_bookmarks_mouse_down
            self._bookmarks_bar.MouseUp += self._on_bookmarks_mouse_up
            self._bookmarks_overflow_menu = ContextMenuStrip()

            # 3c. Password Save / Update Prompt Bar (Docked Top so it is NEVER behind WebView2)
            self._cred_banner = DoubleBufferedPanel()
            self._cred_banner.Dock = DockStyle.Top
            self._cred_banner.Height = 40
            self._cred_banner.Visible = False
            self._cred_banner.Paint += self._paint_cred_banner
            self._cred_banner.Resize += self._layout_cred_banner

            self._cred_label = Label()
            self._cred_label.AutoSize = False
            self._cred_label.Font = self._font_tab_bold
            self._cred_label.TextAlign = getattr(
                System.Drawing.ContentAlignment, "MiddleLeft"
            )
            self._cred_btn_accept = PillIconButton(
                "저장", self._accept_pending_cred, width_px=76, height_px=26, pill=True, font_size=8.6
            )
            self._cred_btn_accept.set_state(active=True)
            self._cred_btn_dismiss = PillIconButton(
                "안 함", self._dismiss_pending_cred, width_px=64, height_px=26, pill=True, font_size=8.6
            )
            self._cred_btn_close = PillIconButton(
                "×", self._dismiss_pending_cred, width_px=26, height_px=26, font_size=9.5
            )
            for ctrl in (
                self._cred_label,
                self._cred_btn_accept,
                self._cred_btn_dismiss,
                self._cred_btn_close,
            ):
                self._cred_banner.Controls.Add(ctrl)

            # 4. Top Tab Strip (38px)
            self._tab_strip = DoubleBufferedPanel()
            self._tab_strip.Dock = DockStyle.Top
            self._tab_strip.Height = 38
            self._tab_strip.Paint += self._paint_tab_strip
            self._tab_strip.MouseMove += self._on_tab_mouse_move
            self._tab_strip.MouseLeave += self._on_tab_mouse_leave
            self._tab_strip.MouseDown += self._on_tab_mouse_down
            self._tab_strip.MouseUp += self._on_tab_mouse_up

            self.Controls.Add(self._content_host)
            self.Controls.Add(self._progress_bar)
            self.Controls.Add(self._cred_banner)
            self.Controls.Add(self._bookmarks_bar)
            self.Controls.Add(self._nav_bar)
            self.Controls.Add(self._tab_strip)
            self._content_host.Controls.Add(self._toast_panel)
            self._layout_nav_bar(None, None)
            self._layout_cred_banner(None, None)

        def _build_tab_context_menu(self) -> None:
            self._ctx_tab_id = -1
            menu = ContextMenuStrip()
            self._mi_sleep = ToolStripMenuItem("이 탭 절전 (메모리 절약)")
            self._mi_sleep.Click += lambda _s, _e: self._suspend_tab_by_id(self._ctx_tab_id)
            self._mi_mute = ToolStripMenuItem("탭 소리 끄기 / 켜기")
            self._mi_mute.Click += lambda _s, _e: self._toggle_mute_tab(self._ctx_tab_id)

            self._mi_auto_refresh = ToolStripMenuItem("자동 새로고침 감시")
            for label_ar, sec_ar in (
                ("끄기", 0),
                ("30초마다", 30),
                ("1분마다", 60),
                ("5분마다", 300),
            ):
                sub_mi = ToolStripMenuItem(label_ar)
                sub_mi.Click += lambda _s, _e, _sec=sec_ar: self._set_tab_auto_refresh(
                    self._ctx_tab_id, _sec
                )
                self._mi_auto_refresh.DropDownItems.Add(sub_mi)

            self._mi_force_dark = ToolStripMenuItem("강제 다크모드 ON/OFF")
            self._mi_force_dark.Click += lambda _s, _e: self._toggle_force_dark(
                self._find_tab(self._ctx_tab_id)
            )
            self._mi_pdf = ToolStripMenuItem("이 탭 PDF로 저장")
            self._mi_pdf.Click += lambda _s, _e: self._save_tab_pdf(
                self._find_tab(self._ctx_tab_id)
            )

            self._mi_reload = ToolStripMenuItem("새로고침")
            self._mi_reload.Click += lambda _s, _e: self._reload_tab_by_id(self._ctx_tab_id)
            self._mi_dup = ToolStripMenuItem("탭 복제")
            self._mi_dup.Click += lambda _s, _e: self._duplicate_tab_by_id(self._ctx_tab_id)
            self._mi_close_others = ToolStripMenuItem("다른 일반 탭 모두 닫기")
            self._mi_close_others.Click += lambda _s, _e: self._close_other_tabs(
                self._ctx_tab_id
            )
            self._mi_close = ToolStripMenuItem("탭 닫기")
            self._mi_close.Click += lambda _s, _e: self._close_tab(self._ctx_tab_id)

            for item in (
                self._mi_sleep,
                self._mi_mute,
                self._mi_auto_refresh,
                self._mi_force_dark,
                self._mi_pdf,
                ToolStripSeparator(),
                self._mi_reload,
                self._mi_dup,
                self._mi_close_others,
                self._mi_close,
            ):
                menu.Items.Add(item)
            self._tab_ctx_menu = menu

        def _layout_nav_bar(self, _s: Any, _e: Any) -> None:
            w = max(400, self._nav_bar.Width)
            y = 7
            x = 10
            for btn in (self._btn_back, self._btn_fwd, self._btn_reload, self._btn_home):
                btn.Location = Point(x, y)
                x += btn.Width + 4
            left_end = x + 6

            right_btns = (
                self._btn_dl,
                self._btn_studio,
                self._btn_media,
                self._btn_ram,
                self._btn_adblock,
                self._btn_fav,
            )
            rx = w - 10
            for btn in right_btns:
                rx -= btn.Width
                btn.Location = Point(rx, y)
                rx -= 5
            right_start = rx - 4

            omni_w = max(160, right_start - left_end)
            self._omni_box.Location = Point(left_end, 6)
            self._omni_box.Size = Size(omni_w, 30)
            zoom_reserve = 48 if abs(self._global_zoom - 1.0) >= 0.01 else 12
            self._omni_input.Location = Point(30, 6)
            self._omni_input.Size = Size(max(100, omni_w - 30 - zoom_reserve), 20)
            if getattr(self, "_omni_popup", None) is not None:
                self._reposition_omni_popup()

        def _apply_theme(self, theme_name: str) -> None:
            self._theme = "light" if theme_name == "light" else "dark"
            _apply_windows_dark_titlebar(_hwnd_int(self), self._theme == "dark")
            self.BackColor = rgb("strip_bg", self._theme)
            self._tab_strip.BackColor = rgb("strip_bg", self._theme)
            self._nav_bar.BackColor = rgb("nav_bg", self._theme)
            self._bookmarks_bar.BackColor = rgb("nav_bg", self._theme)
            self._cred_banner.BackColor = rgb("accent_soft", self._theme)
            self._cred_label.BackColor = rgb("accent_soft", self._theme)
            self._cred_label.ForeColor = rgb("text", self._theme)
            self._content_host.BackColor = rgb("strip_bg", self._theme)
            self._omni_input.BackColor = rgb("omni_bg", self._theme)
            self._omni_input.ForeColor = rgb("text", self._theme)
            for btn in (
                self._btn_back,
                self._btn_fwd,
                self._btn_reload,
                self._btn_home,
                self._btn_fav,
                self._btn_adblock,
                self._btn_ram,
                self._btn_media,
                self._btn_studio,
                self._btn_dl,
                self._cred_btn_accept,
                self._cred_btn_dismiss,
                self._cred_btn_close,
            ):
                btn.set_state(theme=self._theme)
            self._sync_nav_buttons()
            self._tab_strip.Invalidate()
            self._nav_bar.Invalidate()
            self._bookmarks_bar.Invalidate()
            self._cred_banner.Invalidate()
            self._omni_box.Invalidate()
            self.Invalidate()

        # ---- Custom Painting ----
        def _paint_form_frame(self, _s: Any, e: Any) -> None:
            if self.WindowState == FormWindowState.Maximized:
                return
            w = self.ClientSize.Width
            h = self.ClientSize.Height
            if w > 2 and h > 2:
                e.Graphics.DrawRectangle(
                    Pen(rgb("top_edge", self._theme), 1.0),
                    0,
                    0,
                    w - 1,
                    h - 1,
                )

        def _paint_tab_strip(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.SmoothingMode = SmoothingMode.AntiAlias
            g.Clear(rgb("strip_bg", self._theme))

            # Crisp top highlight line separating native caption (- □ ✕) from tab strip
            g.DrawLine(
                Pen(rgb("top_edge", self._theme), 1.0),
                0,
                0,
                self._tab_strip.Width,
                0,
            )

            # Bottom divider
            g.DrawLine(
                Pen(rgb("border", self._theme), 1.0),
                0,
                self._tab_strip.Height - 1,
                self._tab_strip.Width,
                self._tab_strip.Height - 1,
            )

            count = len(self._tabs)
            if count == 0:
                return

            avail = max(200, self._tab_strip.Width - 82)
            pinned_w = 46
            other_count = max(0, count - 1)
            other_w = (
                min(206, max(92, (avail - pinned_w - 8) // max(1, other_count)))
                if other_count > 0
                else 0
            )

            x = 8
            for tab in self._tabs:
                tw = pinned_w if tab.pinned else other_w
                tab.rect_x = x
                tab.rect_w = tw
                is_active = tab.tab_id == self._active_tab_id
                is_hover = tab.tab_id == self._hover_tab_id
                rect = Rectangle(x, 5, tw - 4, self._tab_strip.Height - 5)

                if is_active:
                    with top_rounded_path(rect, 8) as path:
                        g.FillPath(SolidBrush(rgb("tab_active", self._theme)), path)
                        if self._dragging_tab and tab.tab_id == self._drag_tab_id and not tab.pinned:
                            drag_col = "incognito" if tab.incognito else "accent"
                            g.DrawPath(Pen(rgb(drag_col, self._theme), 1.5), path)
                    accent_key = "incognito" if tab.incognito else "accent"
                    bar_inset = 8 if tab.pinned else 10
                    bar_w = max(14, (tw - 4) - bar_inset * 2)
                    g.FillRectangle(
                        SolidBrush(rgb(accent_key, self._theme)),
                        Rectangle(x + bar_inset, self._tab_strip.Height - 3, bar_w, 2),
                    )
                elif is_hover:
                    with top_rounded_path(rect, 8) as path:
                        g.FillPath(SolidBrush(rgb("tab_hover", self._theme)), path)

                if tab.pinned:
                    psf = StringFormat()
                    psf.Alignment = StringAlignment.Center
                    psf.LineAlignment = StringAlignment.Center
                    g.DrawString(
                        "✦",
                        self._font_tab_bold,
                        SolidBrush(
                            rgb("accent", self._theme)
                            if is_active
                            else rgb("text_muted", self._theme)
                        ),
                        RectangleF(
                            float(x),
                            5.0,
                            float(tw - 4),
                            float(self._tab_strip.Height - 6),
                        ),
                        psf,
                    )
                    tab.close_x = -1
                    x += tw
                    continue

                prefix = ""
                if tab.incognito:
                    prefix = "◈ "
                elif tab.auto_refresh_sec > 0:
                    prefix = "↻ "
                elif tab.suspended:
                    prefix = "☾ "
                elif tab.muted:
                    prefix = "✕ "

                label = f"{prefix}{tab.title or '새 탭'}"
                fg = (
                    rgb("text", self._theme)
                    if is_active
                    else rgb("text_sleep", self._theme)
                    if tab.suspended
                    else rgb("text_muted", self._theme)
                )
                sf = StringFormat()
                sf.Trimming = StringTrimming.EllipsisCharacter
                sf.LineAlignment = StringAlignment.Center
                sf.FormatFlags = System.Drawing.StringFormatFlags.NoWrap

                text_right_pad = 10 if tab.pinned else 26
                text_rect = RectangleF(
                    float(x + 10),
                    6.0,
                    float(max(24, tw - 4 - 10 - text_right_pad)),
                    float(self._tab_strip.Height - 8),
                )
                g.DrawString(
                    label,
                    self._font_tab_bold if is_active else self._font_tab,
                    SolidBrush(fg),
                    text_rect,
                    sf,
                )

                if not tab.pinned:
                    cx = x + tw - 24
                    tab.close_x = cx
                    c_rect = Rectangle(cx, 11, 16, 16)
                    if self._hover_close_id == tab.tab_id:
                        with rounded_path(c_rect, 8) as cp:
                            g.FillPath(SolidBrush(rgb("danger", self._theme)), cp)
                        cf = Color.White
                    else:
                        cf = rgb("text_muted", self._theme)
                    csf = StringFormat()
                    csf.Alignment = StringAlignment.Center
                    csf.LineAlignment = StringAlignment.Center
                    g.DrawString(
                        "×",
                        self._font_small,
                        SolidBrush(cf),
                        RectangleF(float(cx), 10.0, 16.0, 17.0),
                        csf,
                    )
                else:
                    tab.close_x = -1

                x += tw

            # '+' New Tab Button
            add_rect = Rectangle(x + 4, 7, 26, 26)
            self._add_btn_rect = add_rect
            if self._hover_add_btn:
                with rounded_path(add_rect, 13) as ap:
                    g.FillPath(SolidBrush(rgb("btn_hover", self._theme)), ap)
            asf = StringFormat()
            asf.Alignment = StringAlignment.Center
            asf.LineAlignment = StringAlignment.Center
            g.DrawString(
                "+",
                self._font_tab_bold,
                SolidBrush(rgb("text", self._theme)),
                RectangleF(
                    float(add_rect.X),
                    float(add_rect.Y - 1),
                    float(add_rect.Width),
                    float(add_rect.Height),
                ),
                asf,
            )

            # '⌄' Quick Tab Search & Switcher Button (Ctrl+Shift+A)
            search_rect = Rectangle(x + 33, 7, 26, 26)
            self._tab_search_btn_rect = search_rect
            if self._hover_tab_search_btn:
                with rounded_path(search_rect, 13) as sp:
                    g.FillPath(SolidBrush(rgb("btn_hover", self._theme)), sp)
            g.DrawString(
                "⌄",
                self._font_tab_bold,
                SolidBrush(
                    rgb("accent", self._theme)
                    if self._hover_tab_search_btn
                    else rgb("text_muted", self._theme)
                ),
                RectangleF(
                    float(search_rect.X),
                    float(search_rect.Y - 2),
                    float(search_rect.Width),
                    float(search_rect.Height),
                ),
                asf,
            )

        def _paint_nav_bar(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.Clear(rgb("nav_bg", self._theme))
            g.DrawLine(
                Pen(rgb("border", self._theme), 1.0),
                0,
                self._nav_bar.Height - 1,
                self._nav_bar.Width,
                self._nav_bar.Height - 1,
            )

        def _paint_omni_box(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.SmoothingMode = SmoothingMode.AntiAlias
            rect = Rectangle(1, 1, self._omni_box.Width - 2, self._omni_box.Height - 2)
            radius = rect.Height // 2
            with rounded_path(rect, radius) as path:
                g.FillPath(SolidBrush(rgb("omni_bg", self._theme)), path)
                border_key = "accent" if self._omni_focused else "omni_border"
                pen_w = 1.6 if self._omni_focused else 1.0
                g.DrawPath(Pen(rgb(border_key, self._theme), pen_w), path)

            tab = self._active_tab()
            url = (tab.url if tab else "") or ""
            glyph_color_key = "text_muted"
            if tab and tab.pinned:
                glyph = "✦"
                glyph_color_key = "accent"
            elif tab and tab.incognito:
                glyph = "◈"
                glyph_color_key = "incognito"
            elif url.startswith("https://"):
                glyph = "●"
                glyph_color_key = "accent"
            else:
                glyph = "○"
            sf = StringFormat()
            sf.Alignment = StringAlignment.Center
            sf.LineAlignment = StringAlignment.Center
            g.DrawString(
                glyph,
                self._font_small,
                SolidBrush(rgb(glyph_color_key, self._theme)),
                RectangleF(7.0, 0.0, 20.0, float(self._omni_box.Height)),
                sf,
            )

            # Live global zoom % pill on right side of omnibox when zoom != 100%
            if abs(self._global_zoom - 1.0) >= 0.01:
                pct = int(round(self._global_zoom * 100))
                z_rect = Rectangle(self._omni_box.Width - 46, 4, 40, 22)
                with rounded_path(z_rect, 10) as zp:
                    g.FillPath(SolidBrush(rgb("accent_soft", self._theme)), zp)
                zsf = StringFormat()
                zsf.Alignment = StringAlignment.Center
                zsf.LineAlignment = StringAlignment.Center
                g.DrawString(
                    f"{pct}%",
                    self._font_small,
                    SolidBrush(rgb("accent", self._theme)),
                    RectangleF(float(z_rect.X), float(z_rect.Y), float(z_rect.Width), float(z_rect.Height)),
                    zsf,
                )

        def _on_omni_box_mouse_down(self, _s: Any, e: Any) -> None:
            if abs(self._global_zoom - 1.0) >= 0.01 and e.X >= self._omni_box.Width - 48:
                self._set_global_zoom(1.0)
                return
            self._omni_input.Focus()

        def _paint_progress(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.Clear(rgb("nav_bg", self._theme))
            if self._loading_progress > 0.01:
                pw = int(self._progress_bar.Width * min(1.0, self._loading_progress))
                g.FillRectangle(
                    SolidBrush(rgb("accent", self._theme)),
                    Rectangle(0, 0, pw, self._progress_bar.Height),
                )

        def _paint_toast(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.SmoothingMode = SmoothingMode.AntiAlias
            rect = Rectangle(1, 1, self._toast_panel.Width - 2, self._toast_panel.Height - 2)
            with rounded_path(rect, 10) as path:
                g.FillPath(SolidBrush(rgb("toast_bg", self._theme)), path)
                g.DrawPath(Pen(rgb("accent", self._theme), 1.2), path)
            sf = StringFormat()
            sf.Alignment = StringAlignment.Center
            sf.LineAlignment = StringAlignment.Center
            g.DrawString(
                self._toast_text,
                self._font_small,
                SolidBrush(Color.White),
                RectangleF(
                    8.0, 0.0, float(self._toast_panel.Width - 16), float(self._toast_panel.Height)
                ),
                sf,
            )

        def _show_toast(self, msg: str, seconds: float = 2.4) -> None:
            self._toast_text = str(msg or "")
            self._toast_until = time.monotonic() + seconds
            tw = min(420, max(200, len(self._toast_text) * 9 + 44))
            self._toast_panel.Size = Size(tw, 34)
            self._toast_panel.Location = Point(
                max(12, self._content_host.Width - tw - 18),
                max(12, self._content_host.Height - 50),
            )
            self._toast_panel.Visible = True
            self._toast_panel.BringToFront()
            self._toast_panel.Invalidate()

        # ---- WebView2 Environment & Tab Lifecycle ----
        def _on_form_load(self, _s: Any, _e: Any) -> None:
            _apply_windows_dark_titlebar(_hwnd_int(self), self._theme == "dark")
            # Create pinned Good ETC Home tab first
            self._create_tab(home_url, title="Good ETC", pinned=True, activate=True)
            self._init_shared_environment()

        def _init_shared_environment(self) -> None:
            options = CoreWebView2EnvironmentOptions()
            # Keep WebView2 ultra-light: disable background sync/networking & cap renderer count
            options.AdditionalBrowserArguments = (
                "--disable-background-networking "
                "--disable-sync "
                "--disable-default-apps "
                "--disable-extensions "
                "--renderer-process-limit=4 "
                "--disable-features=msEdgeSidebarV2,msEdgeShoppingAssistant"
            )
            profile_dir = str(_default_profile_dir())
            task = CoreWebView2Environment.CreateAsync(None, profile_dir, options)
            awaiter = task.GetAwaiter()

            def _on_env_ready() -> None:
                try:
                    self._env = awaiter.GetResult()
                    self._env_ready = True
                    pending = list(self._pending_inits)
                    self._pending_inits.clear()
                    for tab in pending:
                        self._attach_webview(tab)
                except Exception as exc:
                    self._show_toast(f"WebView2 초기화 오류: {exc}", 5.0)

            awaiter.OnCompleted(System.Action(_on_env_ready))

        def _create_tab(
            self,
            url: str,
            *,
            title: str = "새 탭",
            pinned: bool = False,
            incognito: bool = False,
            activate: bool = True,
        ) -> BrowserTab:
            tab = BrowserTab(
                tab_id=self._next_tab_id,
                title=title,
                url=url,
                pinned=pinned,
                incognito=incognito,
            )
            self._next_tab_id += 1
            self._tabs.append(tab)

            wv = WebView2()
            wv.Dock = DockStyle.Fill
            wv.Visible = False
            try:
                wv.AllowExternalDrop = True
            except Exception:
                pass
            tab.webview = wv
            self._content_host.Controls.Add(wv)

            if self._env_ready:
                self._attach_webview(tab)
            else:
                self._pending_inits.append(tab)

            if activate:
                self._activate_tab(tab.tab_id)
            else:
                self._tab_strip.Invalidate()
            return tab

        def _attach_webview(self, tab: BrowserTab) -> None:
            if not self._env or not tab.webview:
                return
            try:
                if tab.incognito and hasattr(
                    self._env, "CreateCoreWebView2ControllerOptions"
                ):
                    ctrl_opts = self._env.CreateCoreWebView2ControllerOptions()
                    ctrl_opts.IsInPrivateModeEnabled = True
                    task = tab.webview.EnsureCoreWebView2Async(self._env, ctrl_opts)
                else:
                    task = tab.webview.EnsureCoreWebView2Async(self._env)
            except Exception:
                task = tab.webview.EnsureCoreWebView2Async(self._env)

            awaiter = task.GetAwaiter()

            def _on_core_ready() -> None:
                try:
                    awaiter.GetResult()
                except Exception:
                    return
                core = tab.webview.CoreWebView2
                if core is None:
                    return
                tab.core = core
                tab.ready = True

                settings = core.Settings
                settings.AreDefaultContextMenusEnabled = True
                settings.AreBrowserAcceleratorKeysEnabled = True
                settings.IsStatusBarEnabled = False
                settings.IsZoomControlEnabled = True
                # Apply global zoom factor to every new tab & sync Ctrl+Scroll across all tabs
                try:
                    if abs(self._global_zoom - 1.0) >= 0.01:
                        tab.webview.ZoomFactor = float(self._global_zoom)
                    tab.webview.ZoomFactorChanged += (
                        lambda s, ev, _t=tab: self._on_tab_zoom_changed(_t)
                    )
                except Exception:
                    pass
                # Native webpage right-click context menu integration
                if not tab.pinned:
                    try:
                        core.ContextMenuRequested += (
                            lambda s, ev, _t=tab: self._on_web_context_menu(_t, ev)
                        )
                    except Exception:
                        pass
                # Native lightweight password autosave & autofill (ON for normal tabs, OFF for Incognito)
                try:
                    allow_save = not tab.incognito
                    settings.IsPasswordAutosaveEnabled = allow_save
                    settings.IsGeneralAutofillEnabled = allow_save
                except Exception:
                    pass

                # Engine-level Ad & Tracker Resource Filter (skip pinned local Good ETC tab)
                if not tab.pinned:
                    try:
                        core.AddWebResourceRequestedFilter(
                            "*", CoreWebView2WebResourceContext.All
                        )
                        core.WebResourceRequested += (
                            lambda s, ev, _t=tab: self._on_web_resource_requested(_t, ev)
                        )
                        core.WebResourceResponseReceived += (
                            lambda s, ev, _t=tab: self._on_web_resource_response(_t, ev)
                        )
                    except Exception:
                        pass

                core.NavigationStarting += (
                    lambda s, ev, _t=tab: self._on_navigation_starting(_t, ev)
                )
                core.NavigationCompleted += (
                    lambda s, ev, _t=tab: self._on_navigation_completed(_t, ev)
                )
                core.DocumentTitleChanged += (
                    lambda s, ev, _t=tab: self._on_title_changed(_t)
                )
                core.SourceChanged += (
                    lambda s, ev, _t=tab: self._on_source_changed(_t)
                )
                core.HistoryChanged += (
                    lambda s, ev, _t=tab: self._on_history_changed(_t)
                )
                core.NewWindowRequested += (
                    lambda s, ev, _t=tab: self._on_new_window_requested(_t, ev)
                )
                core.DownloadStarting += (
                    lambda s, ev, _t=tab: self._on_download_starting(_t, ev)
                )
                if tab.pinned:
                    try:
                        core.AddScriptToExecuteOnDocumentCreatedAsync(
                            "window.__GOOD_ETC_NATIVE_BROWSER__ = true;"
                        )
                    except Exception:
                        pass
                    core.WebMessageReceived += (
                        lambda s, ev, _t=tab: self._on_home_web_message(ev)
                    )
                else:
                    try:
                        ad_flag = "true" if self._adblock_on else "false"
                        core.AddScriptToExecuteOnDocumentCreatedAsync(
                            f"window.__GOOD_ETC_ADBLOCK__ = {ad_flag};\n{YOUTUBE_ADBLOCK_JS}\n{CONTEXT_VIDEO_TRACKER_JS}"
                        )
                    except Exception:
                        pass
                    if not tab.incognito:
                        try:
                            core.AddScriptToExecuteOnDocumentCreatedAsync(PASSWORD_BRIDGE_JS)
                        except Exception:
                            pass
                    core.WebMessageReceived += (
                        lambda s, ev, _t=tab: self._on_web_tab_message(_t, ev)
                    )
                    if self._dev_inspector_open:
                        self._enable_dev_network_capture(tab)

                if tab.url and tab.url != "about:blank":
                    try:
                        core.Navigate(tab.url)
                        if tab.focus_webview_on_ready and tab.webview:
                            tab.focus_webview_on_ready = False
                            tab.webview.Focus()
                    except Exception:
                        pass

            awaiter.OnCompleted(System.Action(_on_core_ready))

        # ---- WebView2 Event Handlers ----

        def _on_web_resource_requested(self, tab: BrowserTab, ev: Any) -> None:
            try:
                req_url = str(ev.Request.Uri or "")
                kind = extract_media_kind(req_url)
                if kind:
                    self._record_media_item(tab, req_url, kind)
                if not self._adblock_on or not self._env:
                    return
                page_host = _extract_host(tab.url)
                if is_blocked_resource(req_url, page_host):
                    ev.Response = self._env.CreateWebResourceResponse(
                        MemoryStream(), 204, "No Content", ""
                    )
                    self._blocked_count += 1
                    self._tooltip.SetToolTip(
                        self._btn_adblock,
                        f"광고·트래커 차단 켜짐 (총 {self._blocked_count}건 차단)",
                    )
            except Exception:
                pass

        def _on_navigation_starting(self, tab: BrowserTab, ev: Any) -> None:
            try:
                uri = str(ev.Uri or "")
                is_user = bool(getattr(ev, "IsUserInitiated", True))
                if not tab.pinned and self._adblock_on and is_suspicious_redirect(
                    uri, tab.url, is_user_initiated=is_user
                ):
                    ev.Cancel = True
                    self._redirect_blocked_count += 1
                    self._show_toast("강제 리다이렉트 차단됨")
                    return
                tab.loading = True
                if normalize_credential_origin(uri) != normalize_credential_origin(tab.url):
                    tab.media_items = []
                if tab.tab_id == self._active_tab_id:
                    self._loading_progress = 0.18
                    self._sync_nav_buttons()
            except Exception:
                pass

        def _on_navigation_completed(self, tab: BrowserTab, _ev: Any) -> None:
            tab.loading = False
            if tab.tab_id == self._active_tab_id:
                self._loading_progress = 1.0
                self._sync_nav_buttons()
                if not self._omni_focused and tab.omni_draft is None and not tab.user_blank_omnibox:
                    self._sync_omnibox()
            if not tab.pinned and not tab.incognito and tab.core:
                self._try_autofill_tab(tab)
                self._record_tab_history(tab)
            if tab.dev_cdp_enabled and tab.core:
                try:
                    tab.core.ExecuteScriptAsync(ACTION_TRACKER_JS)
                except Exception:
                    pass

        def _on_title_changed(self, tab: BrowserTab) -> None:
            if not tab.core:
                return
            if not tab.pinned:
                if tab.user_blank_omnibox and (self._omni_focused or bool(tab.omni_draft)):
                    return
                title = str(tab.core.DocumentTitle or "").strip()
                tab.title = title or _extract_host(tab.url) or "새 탭"
                self._tab_strip.Invalidate()
                if not tab.incognito:
                    self._record_tab_history(tab)

        def _on_source_changed(self, tab: BrowserTab) -> None:
            if not tab.core:
                return
            tab.url = str(tab.core.Source or tab.url)
            if tab.tab_id == self._active_tab_id:
                if not self._omni_focused and tab.omni_draft is None and not tab.user_blank_omnibox:
                    self._sync_omnibox()
                self._sync_nav_buttons()

        def _on_history_changed(self, tab: BrowserTab) -> None:
            if not tab.core:
                return
            tab.can_go_back = bool(tab.core.CanGoBack)
            tab.can_go_forward = bool(tab.core.CanGoForward)
            if tab.tab_id == self._active_tab_id:
                self._sync_nav_buttons()

        def _on_new_window_requested(self, tab: BrowserTab, ev: Any) -> None:
            try:
                uri = str(ev.Uri or "")
                is_user = bool(getattr(ev, "IsUserInitiated", True))
                if self._allow_popups:
                    # Allow native WebView2 popup window (preserves window.opener & session cookies)
                    ev.Handled = False
                    return
                ev.Handled = True
                if not uri:
                    return
                # Block non-user-initiated ad popup spam
                if not is_user and self._adblock_on and (
                    is_blocked_resource(uri, _extract_host(tab.url))
                    or is_suspicious_redirect(uri, tab.url, is_user_initiated=False)
                ):
                    self._blocked_count += 1
                    self._show_toast("자동 팝업 차단됨 (⚡ 메뉴에서 팝업 허용 가능)")
                    return
                self._create_tab(
                    uri,
                    title=_extract_host(uri) or "새 탭",
                    incognito=tab.incognito,
                    activate=True,
                )
            except Exception:
                pass

        def _on_download_starting(self, _tab: BrowserTab, ev: Any) -> None:
            try:
                orig = str(ev.ResultFilePath or "")
                fname = Path(orig).name if orig else f"download_{int(time.time())}"
                dl_dir = self._get_download_dir()
                target = dl_dir / fname
                ev.ResultFilePath = str(target)
                self._show_toast(f"다운로드 시작: {fname} ({dl_dir.name})")
            except Exception:
                pass

        def _on_home_web_message(self, ev: Any) -> None:
            try:
                raw = str(ev.TryGetWebMessageAsString() or "")
                msg = json.loads(raw)
                if not isinstance(msg, dict):
                    return
                mtype = msg.get("type")
                if mtype == "goodetc:open-tab":
                    url = normalize_navigation_input(str(msg.get("url") or ""))
                    title = str(msg.get("title") or _extract_host(url) or "새 탭")
                    if url and url != "about:blank":
                        self._create_tab(url, title=title, activate=True)
                elif mtype == "goodetc:theme":
                    self._apply_theme(str(msg.get("theme") or "dark"))
                elif mtype == "goodetc:favorites-sync":
                    raw_items = msg.get("items")
                    if isinstance(raw_items, list):
                        cleaned: list[dict[str, str]] = []
                        for item in raw_items:
                            if not isinstance(item, dict):
                                continue
                            t = str(item.get("title") or "").strip()
                            u = normalize_navigation_input(str(item.get("url") or ""))
                            if t and u and u != "about:blank":
                                cleaned.append({"title": t, "url": u})
                        self._bookmarks = cleaned
                        self._save_cached_bookmarks(cleaned)
                        self._bookmarks_bar.Invalidate()
                        self._sync_nav_buttons()
            except Exception:
                pass

        # ---- Tab Management & Memory Suspension ----
        def _active_tab(self) -> BrowserTab | None:
            for t in self._tabs:
                if t.tab_id == self._active_tab_id:
                    return t
            return None

        def _find_tab(self, tab_id: int) -> BrowserTab | None:
            for t in self._tabs:
                if t.tab_id == tab_id:
                    return t
            return None

        def _activate_tab(self, tab_id: int) -> None:
            target = self._find_tab(tab_id)
            if not target:
                return
            self._hide_omni_popup()
            self._active_tab_id = tab_id
            target.last_active = time.monotonic()

            for t in self._tabs:
                if t.webview:
                    t.webview.Visible = t.tab_id == tab_id
            if target.webview:
                target.webview.BringToFront()
            if self._toast_panel.Visible:
                self._toast_panel.BringToFront()

            if target.suspended and target.core:
                try:
                    target.core.Resume()
                except Exception:
                    pass
                target.suspended = False

            self._sync_nav_buttons()
            self._sync_omnibox()
            self._tab_strip.Invalidate()

        def _close_tab(self, tab_id: int) -> None:
            self._hide_omni_popup()
            idx = next((i for i, t in enumerate(self._tabs) if t.tab_id == tab_id), -1)
            if idx < 0:
                return
            tab = self._tabs[idx]
            if tab.pinned:
                return
            if tab.url and not tab.incognito and tab.url != "about:blank":
                self._closed_urls.append(tab.url)
                if len(self._closed_urls) > 20:
                    self._closed_urls.pop(0)
            self._tabs.pop(idx)
            if tab.webview:
                try:
                    self._content_host.Controls.Remove(tab.webview)
                    tab.webview.Dispose()
                except Exception:
                    pass
            if self._active_tab_id == tab_id and self._tabs:
                next_tab = self._tabs[min(idx, len(self._tabs) - 1)]
                self._activate_tab(next_tab.tab_id)
            else:
                self._tab_strip.Invalidate()

        def _close_other_tabs(self, keep_id: int) -> None:
            to_close = [
                t.tab_id for t in self._tabs if not t.pinned and t.tab_id != keep_id
            ]
            for tid in to_close:
                self._close_tab(tid)

        def _suspend_tab(self, tab: BrowserTab) -> bool:
            if tab.pinned or tab.tab_id == self._active_tab_id or tab.suspended:
                return False
            if self._dev_inspector_open and str(tab.tab_id) == str(self._inspected_tab_id):
                return False
            if not tab.core or not tab.ready:
                return False
            try:
                if tab.webview:
                    tab.webview.Visible = False
                task = tab.core.TrySuspendAsync()
                awaiter = task.GetAwaiter()

                def _done() -> None:
                    try:
                        if awaiter.GetResult():
                            tab.suspended = True
                            self._tab_strip.Invalidate()
                    except Exception:
                        pass

                awaiter.OnCompleted(System.Action(_done))
                return True
            except Exception:
                return False

        def _suspend_tab_by_id(self, tab_id: int) -> None:
            t = self._find_tab(tab_id)
            if t and self._suspend_tab(t):
                self._show_toast(f"'{t.title}' 탭 절전 완료")

        def _toggle_mute_tab(self, tab_id: int) -> None:
            t = self._find_tab(tab_id)
            if not t or not t.core:
                return
            try:
                t.muted = not t.muted
                t.core.IsMuted = t.muted
                self._tab_strip.Invalidate()
            except Exception:
                pass

        def _reload_tab_by_id(self, tab_id: int) -> None:
            t = self._find_tab(tab_id)
            if t and t.core:
                try:
                    t.core.Reload()
                except Exception:
                    pass

        def _duplicate_tab_by_id(self, tab_id: int) -> None:
            t = self._find_tab(tab_id)
            if t and t.url:
                self._create_tab(
                    t.url, title=t.title, incognito=t.incognito, activate=True
                )

        def _sweep_memory(self) -> None:
            count = 0
            for t in self._tabs:
                if self._suspend_tab(t):
                    count += 1
            if count > 0:
                self._show_toast(f"비활성 탭 {count}개 절전 완료 (메모리 절약)")
            else:
                self._show_toast("이미 모든 비활성 탭이 절전 상태입니다")

        # ---- Navigation & Toolbar Actions ----
        def _norm_fav_url(self, url: str) -> str:
            return normalize_navigation_input(url or "").rstrip("/").lower()

        def _is_url_bookmarked(self, url: str) -> bool:
            target = self._norm_fav_url(url)
            if not target or target == "about:blank":
                return False
            return any(self._norm_fav_url(b.get("url", "")) == target for b in self._bookmarks)

        def _prefs_path(self) -> Path:
            return _default_profile_dir().parent / "browser_prefs.json"

        def _load_download_dir(self) -> Path:
            try:
                p = self._prefs_path()
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8"))
                    custom = str(data.get("download_dir") or "").strip()
                    if custom:
                        cp = Path(custom)
                        if cp.exists() and cp.is_dir():
                            return cp
            except Exception:
                pass
            return _default_downloads_dir()

        def _get_download_dir(self) -> Path:
            try:
                if self._download_dir and self._download_dir.exists():
                    return self._download_dir
            except Exception:
                pass
            return _default_downloads_dir()

        def _set_download_dir(self, new_dir: Path) -> None:
            new_dir.mkdir(parents=True, exist_ok=True)
            self._download_dir = new_dir
            try:
                p = self._prefs_path()
                data = {}
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8")) or {}
                data["download_dir"] = str(new_dir)
                p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass
            self._tooltip.SetToolTip(
                self._btn_dl, f"다운로드 관리 / 경로 변경 (현재: {new_dir})"
            )

        def _load_allow_popups(self) -> bool:
            try:
                p = self._prefs_path()
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8"))
                    return bool(data.get("allow_popups", False))
            except Exception:
                pass
            return False

        def _toggle_allow_popups(self) -> None:
            self._allow_popups = not self._allow_popups
            try:
                p = self._prefs_path()
                data = {}
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8"))
                data["allow_popups"] = bool(self._allow_popups)
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass
            self._show_toast(
                "🪟 팝업 창 허용 ON (window.open 팝업 허용)"
                if self._allow_popups
                else "🪟 팝업 창 허용 OFF (광고 팝업 차단 · 새 탭 열기)",
                2.6,
            )

        def _load_custom_home_url(self) -> str:
            try:
                p = self._prefs_path()
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8")) or {}
                    saved = normalize_navigation_input(str(data.get("home_url") or "").strip())
                    if saved and saved != "about:blank":
                        return saved
            except Exception:
                pass
            return "https://www.google.com"

        def _set_custom_home_url(self, raw_url: str) -> None:
            url = normalize_navigation_input((raw_url or "").strip())
            if not url or url == "about:blank":
                return
            self._custom_home_url = url
            try:
                p = self._prefs_path()
                data = {}
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8")) or {}
                data["home_url"] = url
                p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass
            self._tooltip.SetToolTip(
                self._btn_home,
                f"홈 페이지 이동: {self._custom_home_url} (우클릭: 홈 주소 변경)",
            )
            self._show_toast(f"🏠 홈 페이지 설정됨: {url}", 2.6)

        def _go_custom_home(self) -> None:
            url = self._custom_home_url or "https://www.google.com"
            tab = self._active_tab()
            if not tab or tab.pinned:
                self._create_tab(url, title=_extract_host(url) or "홈", activate=True)
            else:
                self._navigate_active(url)

        def _on_home_btn_mouse_down(self, _s: Any, e: Any) -> None:
            if e.Button != MouseButtons.Right:
                return
            tab = self._active_tab()
            can_cur = bool(tab and not tab.pinned and tab.url and tab.url.startswith(("http://", "https://")))
            menu = ContextMenuStrip()

            mi_cur = ToolStripMenuItem("현재 페이지를 홈으로 설정")
            mi_cur.Enabled = can_cur
            mi_cur.Click += lambda _ms, _me: self._set_custom_home_url(tab.url if tab else "")
            menu.Items.Add(mi_cur)

            mi_edit = ToolStripMenuItem("홈 페이지 주소 직접 설정...")
            mi_edit.Click += lambda _ms, _me: self._open_custom_home_dialog()
            menu.Items.Add(mi_edit)

            menu.Items.Add(ToolStripSeparator())

            mi_g = ToolStripMenuItem("Google로 설정 (google.com)")
            mi_g.Click += lambda _ms, _me: self._set_custom_home_url("https://www.google.com")
            menu.Items.Add(mi_g)

            mi_n = ToolStripMenuItem("Naver로 설정 (naver.com)")
            mi_n.Click += lambda _ms, _me: self._set_custom_home_url("https://www.naver.com")
            menu.Items.Add(mi_n)

            menu.Items.Add(ToolStripSeparator())
            mi_ge = ToolStripMenuItem("✦ Good ETC 홈 탭으로 이동 (Ctrl+1)")
            mi_ge.Click += lambda _ms, _me: self._focus_home_tab()
            menu.Items.Add(mi_ge)

            menu.Show(self._btn_home, Point(0, self._btn_home.Height))

        def _open_custom_home_dialog(self) -> None:
            dlg = Form()
            dlg.Text = "홈 버튼(🏠) 시작 페이지 설정"
            dlg.Width = 450
            dlg.Height = 185
            dlg.StartPosition = FormStartPosition.CenterParent
            dlg.FormBorderStyle = FormBorderStyle.FixedDialog
            dlg.MaximizeBox = False
            dlg.MinimizeBox = False
            dlg.BackColor = rgb("nav_bg", self._theme)
            dlg.ForeColor = rgb("text", self._theme)
            _apply_windows_dark_titlebar(_hwnd_int(dlg), self._theme == "dark")

            lbl = Label()
            lbl.Text = "🏠 홈 버튼을 눌렀을 때 이동할 주소를 입력하세요:"
            lbl.Location = Point(16, 18)
            lbl.Size = Size(405, 22)
            lbl.Font = self._font_small
            lbl.ForeColor = rgb("text_muted", self._theme)
            dlg.Controls.Add(lbl)

            txt = TextBox()
            txt.Location = Point(16, 46)
            txt.Size = Size(402, 24)
            txt.Font = self._font_tab
            txt.BackColor = rgb("omni_bg", self._theme)
            txt.ForeColor = rgb("text", self._theme)
            txt.Text = self._custom_home_url
            dlg.Controls.Add(txt)

            def _save(_s: Any, _e: Any) -> None:
                val = str(txt.Text or "").strip()
                if val:
                    self._set_custom_home_url(val)
                dlg.Close()

            btn_ok = Button()
            btn_ok.Text = "저장"
            btn_ok.Location = Point(252, 92)
            btn_ok.Size = Size(80, 30)
            btn_ok.Font = self._font_small
            btn_ok.BackColor = rgb("accent", self._theme)
            btn_ok.ForeColor = Color.FromArgb(11, 18, 34)
            btn_ok.FlatStyle = getattr(System.Windows.Forms.FlatStyle, "Flat")
            btn_ok.Click += _save
            dlg.Controls.Add(btn_ok)

            btn_cancel = Button()
            btn_cancel.Text = "취소"
            btn_cancel.Location = Point(338, 92)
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

        def _load_zoom_factor(self) -> float:
            try:
                p = self._prefs_path()
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8")) or {}
                    val = float(data.get("zoom_factor", 1.0))
                    return max(0.5, min(2.5, round(val, 2)))
            except Exception:
                pass
            return 1.0

        def _save_zoom_factor(self, factor: float) -> None:
            try:
                p = self._prefs_path()
                data = {}
                if p.is_file():
                    data = json.loads(p.read_text(encoding="utf-8")) or {}
                data["zoom_factor"] = round(float(factor), 2)
                p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass

        def _set_global_zoom(self, factor: float, *, show_toast: bool = True) -> None:
            clamped = max(0.5, min(2.5, round(float(factor), 2)))
            self._global_zoom = clamped
            self._save_zoom_factor(clamped)
            self._syncing_zoom = True
            try:
                for t in self._tabs:
                    if t.webview is not None:
                        try:
                            if abs(float(t.webview.ZoomFactor) - clamped) >= 0.005:
                                t.webview.ZoomFactor = float(clamped)
                        except Exception:
                            pass
            finally:
                self._syncing_zoom = False
            self._layout_nav_bar(None, None)
            self._omni_box.Invalidate()
            if show_toast:
                pct = int(round(clamped * 100))
                hint = " (Ctrl+0 초기화)" if pct != 100 else ""
                self._show_toast(f"🔍 전체 화면 배율: {pct}%{hint}", 1.8)

        def _on_tab_zoom_changed(self, tab: BrowserTab) -> None:
            if self._syncing_zoom or not tab.webview:
                return
            try:
                new_z = round(float(tab.webview.ZoomFactor), 2)
            except Exception:
                return
            if abs(new_z - self._global_zoom) < 0.005:
                return
            self._set_global_zoom(new_z, show_toast=True)

        def _sync_nav_buttons(self) -> None:
            tab = self._active_tab()
            self._btn_back.set_state(enabled=bool(tab and tab.can_go_back))
            self._btn_fwd.set_state(enabled=bool(tab and tab.can_go_forward))
            self._btn_reload.set_state(label="✕" if (tab and tab.loading) else "↻")
            can_fav = bool(tab and not tab.pinned and tab.url and tab.url != "about:blank")
            is_saved = can_fav and self._is_url_bookmarked(tab.url if tab else "")
            self._btn_fav.set_state(
                label="★" if is_saved else "☆",
                active=is_saved,
                enabled=can_fav,
            )
            self._tooltip.SetToolTip(
                self._btn_fav,
                "즐겨찾기에 저장됨 (클릭: 해제 · 우클릭: 즐겨찾기 바 표시/숨기기)"
                if is_saved
                else "Good ETC 즐겨찾기에 추가 (우클릭: 즐겨찾기 바 표시/숨기기)",
            )
            self._btn_adblock.set_state(active=self._adblock_on)
            media_cnt = len(tab.media_items) if (tab and not tab.pinned) else 0
            self._btn_media.set_state(
                label=f"🎬{media_cnt}" if media_cnt > 0 else "🎬",
                active=media_cnt > 0,
                enabled=bool(tab and not tab.pinned),
            )
            studio_active = bool(
                self._always_on_top
                or self._opacity_pct < 100
                or (
                    tab
                    and (
                        tab.force_dark
                        or tab.copy_unlocked
                        or tab.reveal_hidden_ui
                        or tab.auto_refresh_sec > 0
                    )
                )
            )
            self._btn_studio.set_state(
                label="📌" if self._always_on_top else "⚡",
                active=studio_active,
            )
            self._btn_ram.set_state(label=f"🧹 {self._ram_label}")

        def _sync_omnibox(self, *, force: bool = False) -> None:
            tab = self._active_tab()
            self._syncing_omni = True
            try:
                if not tab:
                    self._omni_input.Text = ""
                elif tab.pinned:
                    self._omni_input.Text = "good-etc://home"
                elif not force and tab.omni_draft is not None:
                    self._omni_input.Text = tab.omni_draft
                elif not force and tab.user_blank_omnibox:
                    self._omni_input.Text = ""
                else:
                    self._omni_input.Text = tab.url if tab.url != "about:blank" else ""
            finally:
                self._syncing_omni = False
            self._omni_box.Invalidate()

        def _go_back(self) -> None:
            t = self._active_tab()
            if t and t.core and t.core.CanGoBack:
                t.core.GoBack()

        def _go_forward(self) -> None:
            t = self._active_tab()
            if t and t.core and t.core.CanGoForward:
                t.core.GoForward()

        def _reload_or_stop(self) -> None:
            t = self._active_tab()
            if not t or not t.core:
                return
            if t.loading:
                t.core.Stop()
            else:
                t.core.Reload()

        def _focus_home_tab(self) -> None:
            if self._tabs:
                self._activate_tab(self._tabs[0].tab_id)

        def _toggle_adblock(self) -> None:
            self._adblock_on = not self._adblock_on
            self._sync_nav_buttons()
            ad_flag = "true" if self._adblock_on else "false"
            sync_js = (
                f"window.__GOOD_ETC_ADBLOCK__ = {ad_flag};"
                "if (typeof window.__goodEtcSyncAdblock === 'function') window.__goodEtcSyncAdblock();"
            )
            for t in self._tabs:
                if not t.pinned and t.core:
                    try:
                        t.core.ExecuteScriptAsync(sync_js)
                    except Exception:
                        pass
            self._show_toast(
                "유튜브·광고·트래커·강제 리다이렉트 차단 ON"
                if self._adblock_on
                else "유튜브·광고·트래커 차단 OFF"
            )

        def _open_blank_new_tab(self, *, incognito: bool = False) -> BrowserTab:
            initial_url = self._custom_home_url or "https://www.google.com"
            tab = BrowserTab(
                tab_id=self._next_tab_id,
                title="시크릿 탭" if incognito else "새 탭",
                url=initial_url,
                pinned=False,
                incognito=incognito,
                user_blank_omnibox=True,
                omni_draft="",
            )
            self._next_tab_id += 1
            self._tabs.append(tab)

            wv = WebView2()
            wv.Dock = DockStyle.Fill
            wv.Visible = False
            try:
                wv.AllowExternalDrop = True
            except Exception:
                pass
            tab.webview = wv
            self._content_host.Controls.Add(wv)

            if self._env_ready:
                self._attach_webview(tab)
            else:
                self._pending_inits.append(tab)

            self._activate_tab(tab.tab_id)
            self._focus_omnibox()
            return tab

        def _open_incognito_tab(self) -> None:
            self._open_blank_new_tab(incognito=True)

        def _open_builtin_devtools(self) -> None:
            tab = self._active_tab()
            if tab and tab.core:
                try:
                    tab.core.OpenDevToolsWindow()
                except Exception:
                    pass

        def _focus_omnibox(self) -> None:
            self._omni_input.Focus()
            self._omni_input.SelectAll()

        # ---- Omnibox & Tab Strip Mouse/Keyboard Events ----
        def _on_omni_focus(self, _s: Any, _e: Any) -> None:
            self._omni_focused = True
            self._omni_just_focused = True
            self._omni_input.SelectAll()
            self._omni_box.Invalidate()

        def _on_omni_mouseup(self, _s: Any, _e: Any) -> None:
            if self._omni_just_focused:
                self._omni_just_focused = False
                self._omni_input.SelectAll()

        def _on_omni_text_changed(self, _s: Any, _e: Any) -> None:
            if self._syncing_omni:
                return
            tab = self._active_tab()
            if tab and not tab.pinned:
                tab.omni_draft = str(self._omni_input.Text or "")
            self._update_omni_popup(allow_empty=False)

        def _on_omni_blur(self, _s: Any, _e: Any) -> None:
            self._omni_focused = False
            self._omni_just_focused = False
            if not self._is_cursor_inside_omni_popup():
                self._hide_omni_popup()
            tab = self._active_tab()
            if tab and tab.user_blank_omnibox and not str(self._omni_input.Text or "").strip():
                tab.user_blank_omnibox = False
                tab.omni_draft = None
                self._sync_omnibox(force=True)
            self._omni_box.Invalidate()

        def _on_omni_keydown(self, _s: Any, e: Any) -> None:
            if e.KeyCode == Keys.Down:
                if self._move_omni_selection(1):
                    e.SuppressKeyPress = True
                    return
            elif e.KeyCode == Keys.Up:
                if self._move_omni_selection(-1):
                    e.SuppressKeyPress = True
                    return
            elif e.KeyCode == Keys.Enter:
                e.SuppressKeyPress = True
                if self._is_omni_popup_visible() and 0 <= self._omni_sel_idx < len(
                    self._omni_suggestions
                ):
                    self._accept_omni_suggestion(self._omni_sel_idx)
                    return
                self._navigate_omnibox_target(str(self._omni_input.Text or ""))
            elif e.KeyCode == Keys.Escape:
                e.SuppressKeyPress = True
                if self._is_omni_popup_visible():
                    self._hide_omni_popup()
                    return
                tab = self._active_tab()
                if tab:
                    tab.user_blank_omnibox = False
                    tab.omni_draft = None
                self._sync_omnibox(force=True)
                if tab and tab.webview:
                    tab.webview.Focus()

        def _hit_test_tab(self, x: int, y: int) -> tuple[int, bool]:
            for t in self._tabs:
                if t.rect_x <= x <= t.rect_x + t.rect_w - 4:
                    in_close = (
                        not t.pinned
                        and t.close_x >= 0
                        and t.close_x <= x <= t.close_x + 16
                        and 10 <= y <= 28
                    )
                    return t.tab_id, in_close
            return -1, False

        def _on_tab_mouse_move(self, _s: Any, e: Any) -> None:
            if self._drag_tab_id != -1:
                if e.Button != MouseButtons.Left:
                    self._drag_tab_id = -1
                    self._dragging_tab = False
                    self._tab_strip.Cursor = Cursors.Default
                else:
                    if not self._dragging_tab and abs(e.X - self._drag_tab_start_x) >= 10:
                        self._dragging_tab = True
                        self._tab_strip.Cursor = Cursors.SizeWE
                    if self._dragging_tab:
                        cur_idx = next(
                            (i for i, t in enumerate(self._tabs) if t.tab_id == self._drag_tab_id),
                            -1,
                        )
                        if cur_idx >= 1:
                            swapped = False
                            if cur_idx > 1 and not self._tabs[cur_idx - 1].pinned:
                                prev_t = self._tabs[cur_idx - 1]
                                if e.X < prev_t.rect_x + (prev_t.rect_w // 2):
                                    self._tabs[cur_idx - 1], self._tabs[cur_idx] = (
                                        self._tabs[cur_idx],
                                        self._tabs[cur_idx - 1],
                                    )
                                    swapped = True
                            if (
                                not swapped
                                and cur_idx < len(self._tabs) - 1
                                and not self._tabs[cur_idx + 1].pinned
                            ):
                                next_t = self._tabs[cur_idx + 1]
                                if e.X > next_t.rect_x + (next_t.rect_w // 2):
                                    self._tabs[cur_idx], self._tabs[cur_idx + 1] = (
                                        self._tabs[cur_idx + 1],
                                        self._tabs[cur_idx],
                                    )
                                    swapped = True
                            if swapped:
                                self._tab_strip.Invalidate()
                        return

            tid, in_close = self._hit_test_tab(e.X, e.Y)
            in_add = self._add_btn_rect.Contains(e.X, e.Y)
            in_search = self._tab_search_btn_rect.Contains(e.X, e.Y)
            changed = (
                tid != self._hover_tab_id
                or (tid if in_close else -1) != self._hover_close_id
                or in_add != self._hover_add_btn
                or in_search != self._hover_tab_search_btn
            )
            if changed:
                self._hover_tab_id = tid
                self._hover_close_id = tid if in_close else -1
                self._hover_add_btn = in_add
                self._hover_tab_search_btn = in_search
                self._tab_strip.Cursor = (
                    Cursors.Hand if (tid != -1 or in_add or in_search) else Cursors.Default
                )
                tip = ""
                if in_add:
                    tip = "새 탭 열기 (Ctrl+T)"
                elif in_search:
                    tip = "열린 탭 · 즐겨찾기 빠른 검색 (Ctrl+Shift+A)"
                elif tid != -1:
                    htab = self._find_tab(tid)
                    if htab:
                        tip = (
                            "Good ETC 홈 (Ctrl+1)"
                            if htab.pinned
                            else f"{htab.title or '새 탭'} (드래그하여 탭 순서 변경)"
                        )
                if tip != self._last_tab_strip_tip:
                    self._last_tab_strip_tip = tip
                    self._tooltip.SetToolTip(self._tab_strip, tip)
                self._tab_strip.Invalidate()

        def _on_tab_mouse_leave(self, _s: Any, _e: Any) -> None:
            self._hover_tab_id = -1
            self._hover_close_id = -1
            self._hover_add_btn = False
            self._hover_tab_search_btn = False
            self._tab_strip.Invalidate()

        def _on_tab_mouse_down(self, _s: Any, e: Any) -> None:
            if e.Button == MouseButtons.Left:
                if self._add_btn_rect.Contains(e.X, e.Y):
                    self._open_blank_new_tab(incognito=False)
                    return
                if self._tab_search_btn_rect.Contains(e.X, e.Y):
                    self._open_tab_search_palette()
                    return

            tid, in_close = self._hit_test_tab(e.X, e.Y)
            if tid == -1:
                return
            if e.Button == MouseButtons.Left:
                if in_close:
                    self._close_tab(tid)
                else:
                    self._activate_tab(tid)
                    tab = self._find_tab(tid)
                    if tab and not tab.pinned:
                        self._drag_tab_id = tid
                        self._drag_tab_start_x = e.X
                        self._dragging_tab = False
            elif e.Button == MouseButtons.Middle:
                self._close_tab(tid)
            elif e.Button == MouseButtons.Right:
                tab = self._find_tab(tid)
                if not tab:
                    return
                self._ctx_tab_id = tid
                self._mi_sleep.Enabled = (not tab.pinned) and (tid != self._active_tab_id)
                self._mi_close.Enabled = not tab.pinned
                self._mi_dup.Enabled = not tab.pinned
                self._tab_ctx_menu.Show(self._tab_strip, Point(e.X, e.Y))

        def _on_tab_mouse_up(self, _s: Any, _e: Any) -> None:
            was_dragging = self._dragging_tab
            self._drag_tab_id = -1
            self._dragging_tab = False
            if was_dragging:
                self._tab_strip.Cursor = Cursors.Default
                self._tab_strip.Invalidate()

        def _on_key_down(self, _s: Any, e: Any) -> None:
            if e.Control and e.Shift and e.KeyCode == Keys.N:
                e.SuppressKeyPress = True
                self._open_incognito_tab()
            elif e.Control and e.Shift and e.KeyCode == Keys.A:
                e.SuppressKeyPress = True
                self._open_tab_search_palette()
            elif e.KeyCode == Keys.F12 or (e.Control and e.Shift and e.KeyCode == Keys.I):
                e.SuppressKeyPress = True
                self._open_builtin_devtools()
            elif e.Control and e.Shift and e.KeyCode == Keys.D:
                e.SuppressKeyPress = True
                self._open_dev_inspector()
            elif e.Control and e.Shift and e.KeyCode == Keys.P:
                e.SuppressKeyPress = True
                self._toggle_always_on_top()
            elif e.Control and e.KeyCode == Keys.D0:
                e.SuppressKeyPress = True
                self._set_global_zoom(1.0)
            elif e.Control and e.Shift and e.KeyCode == Keys.B:
                e.SuppressKeyPress = True
                self._bookmarks_bar.Visible = not self._bookmarks_bar.Visible
                self._show_toast(
                    "즐겨찾기 바 표시" if self._bookmarks_bar.Visible else "즐겨찾기 바 숨김 (Ctrl+Shift+B)"
                )
            elif e.Control and e.Shift and e.KeyCode == Keys.T:
                e.SuppressKeyPress = True
                if self._closed_urls:
                    url = self._closed_urls.pop()
                    self._create_tab(url, title=_extract_host(url) or "새 탭", activate=True)
            elif e.Control and e.KeyCode == Keys.T:
                e.SuppressKeyPress = True
                self._open_blank_new_tab(incognito=False)
            elif e.Control and e.KeyCode == Keys.W:
                e.SuppressKeyPress = True
                if self._active_tab_id != -1:
                    self._close_tab(self._active_tab_id)
            elif e.Control and e.KeyCode == Keys.L:
                e.SuppressKeyPress = True
                self._focus_omnibox()
            elif (e.Control and e.KeyCode == Keys.R) or e.KeyCode == Keys.F5:
                e.SuppressKeyPress = True
                self._reload_or_stop()
            elif e.Control and e.KeyCode == Keys.Tab and len(self._tabs) > 1:
                e.SuppressKeyPress = True
                idx = next(
                    (i for i, t in enumerate(self._tabs) if t.tab_id == self._active_tab_id),
                    0,
                )
                delta = -1 if e.Shift else 1
                nxt = self._tabs[(idx + delta) % len(self._tabs)]
                self._activate_tab(nxt.tab_id)
            elif e.Alt and e.KeyCode == Keys.Left:
                e.SuppressKeyPress = True
                self._go_back()
            elif e.Alt and e.KeyCode == Keys.Right:
                e.SuppressKeyPress = True
                self._go_forward()
            elif e.Alt and e.KeyCode == Keys.D:
                e.SuppressKeyPress = True
                self._focus_omnibox()
            elif e.Control and Keys.D1 <= e.KeyCode <= Keys.D9:
                idx = int(e.KeyCode) - int(Keys.D1)
                if 0 <= idx < len(self._tabs):
                    e.SuppressKeyPress = True
                    self._activate_tab(self._tabs[idx].tab_id)

        # ---- Periodic Timers ----
        def _on_sleep_tick(self, _s: Any, _e: Any) -> None:
            now = time.monotonic()
            for t in self._tabs:
                if (
                    t.auto_refresh_sec > 0
                    and not t.pinned
                    and t.core
                    and now >= t.next_refresh_at
                ):
                    t.next_refresh_at = now + t.auto_refresh_sec
                    try:
                        if t.suspended:
                            t.core.Resume()
                            t.suspended = False
                        t.core.Reload()
                    except Exception:
                        pass
                    continue
                if (
                    not t.pinned
                    and t.tab_id != self._active_tab_id
                    and not t.suspended
                    and t.auto_refresh_sec == 0
                    and (now - t.last_active) >= sleep_after_seconds
                ):
                    self._suspend_tab(t)

        def _on_ram_tick(self, _s: Any, _e: Any) -> None:
            def _measure() -> None:
                val = format_ram_mb(get_process_tree_ram_bytes())
                self._ram_label = val
                try:
                    if not self.IsDisposed and self.IsHandleCreated:
                        self.BeginInvoke(
                            System.Action(
                                lambda: self._btn_ram.set_state(label=f"🧹 {self._ram_label}")
                            )
                        )
                except Exception:
                    pass

            threading.Thread(target=_measure, daemon=True).start()

        def _on_anim_tick(self, _s: Any, _e: Any) -> None:
            tab = self._active_tab()
            if tab and tab.loading:
                if self._loading_progress < 0.88:
                    self._loading_progress += (0.88 - self._loading_progress) * 0.12
                self._progress_bar.Invalidate()
            elif self._loading_progress > 0.0:
                self._loading_progress = 0.0
                self._progress_bar.Invalidate()

            if self._toast_panel.Visible and time.monotonic() >= self._toast_until:
                self._toast_panel.Visible = False

        def _register_aux_window(self, win: Any) -> None:
            """Show auxiliary tool windows independently (not pinned above main browser)."""
            if not hasattr(self, "_aux_windows"):
                self._aux_windows = []
            try:
                win.TopMost = False
                win.ShowInTaskbar = True
            except Exception:
                pass
            self._aux_windows.append(win)

            def _cleanup(_s: Any, _e: Any) -> None:
                try:
                    if win in self._aux_windows:
                        self._aux_windows.remove(win)
                except Exception:
                    pass

            try:
                win.FormClosed += _cleanup
            except Exception:
                pass

        def _on_form_closing(self, _s: Any, _e: Any) -> None:
            self._sleep_timer.Stop()
            self._ram_timer.Stop()
            self._anim_timer.Stop()
            if self._omni_popup is not None and not self._omni_popup.IsDisposed:
                try:
                    self._omni_popup.Close()
                except Exception:
                    pass
            for aux in list(getattr(self, "_aux_windows", [])):
                try:
                    if aux and not aux.IsDisposed:
                        aux.Close()
                except Exception:
                    pass
            for t in self._tabs:
                if t.webview:
                    try:
                        t.webview.Dispose()
                    except Exception:
                        pass

        for _builder in (
            build_bookmarks_vault_methods,
            build_omnibox_tab_search_methods,
            build_studio_feature_methods,
            build_inspector_methods,
            build_media_studio_methods,
        ):
            for _m_name, _m_fn in _builder(deps).items():
                locals()[_m_name] = _m_fn
        del _builder, _m_name, _m_fn

    from System.Threading import ApartmentState, Thread as DotNetThread, ThreadStart  # type: ignore

    sta_error: list[BaseException] = []

    def _log_ui_exception(exc: Any) -> None:
        try:
            log_path = _default_profile_dir().parent / "browser_error.log"
            with log_path.open("a", encoding="utf-8") as f:
                f.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {exc}\n")
                if isinstance(exc, BaseException):
                    f.write(traceback.format_exc() + "\n")
        except Exception:
            pass

    def _run_on_sta() -> None:
        try:
            Application.ThreadException += lambda _s, ev: _log_ui_exception(
                getattr(ev, "Exception", ev)
            )
            form = GoodEtcBrowserForm()
            Application.Run(form)
        except BaseException as exc:
            _log_ui_exception(exc)
            sta_error.append(exc)

    if DotNetThread.CurrentThread.GetApartmentState() == ApartmentState.STA:
        _run_on_sta()
    else:
        t = DotNetThread(ThreadStart(_run_on_sta))
        t.SetApartmentState(ApartmentState.STA)
        t.Start()
        t.Join()

    if sta_error:
        raise sta_error[0]
