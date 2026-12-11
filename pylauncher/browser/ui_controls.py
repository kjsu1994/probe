"""WinForms & WebView2 .NET assembly loader, GDI+ path helpers, and custom controls."""
from __future__ import annotations

import contextlib
import ctypes
import os
from pathlib import Path
from typing import Any, Callable, Optional

try:
    from pylauncher.browser.navigation_adblock import THEMES, _enable_high_dpi
except ImportError:
    from browser.navigation_adblock import THEMES, _enable_high_dpi  # type: ignore


def init_winforms_environment(
    *,
    home_url: str,
    app_title: str,
    width: int,
    height: int,
    sleep_after_seconds: int,
    icon_path: Optional[str],
) -> dict[str, Any]:
    """Initialize High-DPI, load pythonnet/WebView2 assemblies, and build reusable UI primitives."""
    _enable_high_dpi()

    import clr  # type: ignore
    import webview as _pywebview  # type: ignore

    webview_pkg_dir = Path(_pywebview.__file__).resolve().parent
    lib_dir = webview_pkg_dir / "lib"

    # Ensure native WebView2Loader.dll is discoverable on any Windows PC (portable/frozen)
    arch_folder = "win-x64" if ctypes.sizeof(ctypes.c_void_p) == 8 else "win-x86"
    native_dir = lib_dir / "runtimes" / arch_folder / "native"
    for dll_dir in (native_dir, lib_dir):
        if dll_dir.is_dir():
            dll_dir_str = str(dll_dir)
            try:
                os.add_dll_directory(dll_dir_str)
            except Exception:
                pass
            if dll_dir_str not in os.environ.get("PATH", ""):
                os.environ["PATH"] = dll_dir_str + os.pathsep + os.environ.get("PATH", "")
    loader_dll = native_dir / "WebView2Loader.dll"
    if loader_dll.is_file():
        with contextlib.suppress(Exception):
            ctypes.WinDLL(str(loader_dll))

    clr.AddReference("System")
    clr.AddReference("System.Drawing")
    clr.AddReference("System.Windows.Forms")
    clr.AddReference(str(lib_dir / "Microsoft.Web.WebView2.Core.dll"))
    clr.AddReference(str(lib_dir / "Microsoft.Web.WebView2.WinForms.dll"))

    import System  # type: ignore
    from System import Uri  # type: ignore
    from System.Drawing import (  # type: ignore
        Bitmap,
        Brush,
        Color,
        Font,
        FontStyle,
        Graphics,
        Icon,
        Image,
        Pen,
        Point,
        PointF,
        Rectangle,
        RectangleF,
        Size,
        SolidBrush,
        StringAlignment,
        StringFormat,
        StringTrimming,
    )
    from System.Drawing.Drawing2D import GraphicsPath, SmoothingMode  # type: ignore
    from System.IO import MemoryStream  # type: ignore
    from System.Windows.Forms import (  # type: ignore
        Application,
        BorderStyle,
        Button,
        Clipboard,
        ComboBox,
        ComboBoxStyle,
        ContextMenuStrip,
        Cursors,
        DialogResult,
        DockStyle,
        FolderBrowserDialog,
        Form,
        FormBorderStyle,
        FormStartPosition,
        FormWindowState,
        Keys,
        Label,
        ListBox,
        MouseButtons,
        Padding,
        Panel,
        ScrollBars,
        TextBox,
        Timer as WinTimer,
        ToolStripMenuItem,
        ToolStripSeparator,
        ToolTip,
    )
    from Microsoft.Web.WebView2.Core import (  # type: ignore
        CoreWebView2CapturePreviewImageFormat,
        CoreWebView2ContextMenuItemKind,
        CoreWebView2Environment,
        CoreWebView2EnvironmentOptions,
        CoreWebView2WebResourceContext,
    )
    from Microsoft.Web.WebView2.WinForms import WebView2  # type: ignore

    Application.EnableVisualStyles()
    try:
        Application.SetCompatibleTextRenderingDefault(False)
    except Exception:
        pass

    def rgb(key: str, theme_name: str) -> Any:
        r, g, b = THEMES[theme_name][key]
        return Color.FromArgb(r, g, b)

    def _hwnd_int(ctrl: Any) -> int:
        try:
            h = ctrl.Handle
            return h.ToInt64() if hasattr(h, "ToInt64") else int(h)
        except Exception:
            return 0

    @contextlib.contextmanager
    def rounded_path(rect: Any, radius: int) -> Any:
        path = GraphicsPath()
        try:
            d = max(2, radius * 2)
            x, y, w, h = rect.X, rect.Y, rect.Width, rect.Height
            path.AddArc(x, y, d, d, 180, 90)
            path.AddArc(x + w - d, y, d, d, 270, 90)
            path.AddArc(x + w - d, y + h - d, d, d, 0, 90)
            path.AddArc(x, y + h - d, d, d, 90, 90)
            path.CloseFigure()
            yield path
        finally:
            try:
                path.Dispose()
            except Exception:
                pass

    @contextlib.contextmanager
    def top_rounded_path(rect: Any, radius: int) -> Any:
        path = GraphicsPath()
        try:
            d = max(2, radius * 2)
            x, y, w, h = rect.X, rect.Y, rect.Width, rect.Height
            path.AddArc(x, y, d, d, 180, 90)
            path.AddArc(x + w - d, y, d, d, 270, 90)
            path.AddLine(x + w, y + h, x, y + h)
            path.CloseFigure()
            yield path
        finally:
            try:
                path.Dispose()
            except Exception:
                pass

    class DoubleBufferedPanel(Panel):
        def __init__(self) -> None:
            super().__init__()
            self.DoubleBuffered = True
            self.ResizeRedraw = True

    class PillIconButton(DoubleBufferedPanel):
        def __init__(
            self,
            label: str,
            on_click: Callable[[], None],
            *,
            width_px: int = 32,
            height_px: int = 28,
            pill: bool = False,
            font_size: float = 9.5,
        ) -> None:
            super().__init__()
            self._label = label
            self._on_click = on_click
            self._hover = False
            self._enabled = True
            self._active = False
            self._pill = pill
            self._theme = "dark"
            self._accent_override: str | None = None
            self.Size = Size(width_px, height_px)
            self.Cursor = Cursors.Hand
            self._font = Font("Segoe UI Emoji", font_size, FontStyle.Bold)
            self.Paint += self._on_paint
            self.MouseEnter += self._on_enter
            self.MouseLeave += self._on_leave
            self.MouseClick += self._on_mouse_click

        def set_state(
            self,
            *,
            label: str | None = None,
            enabled: bool | None = None,
            active: bool | None = None,
            theme: str | None = None,
            accent_key: str | None = None,
        ) -> None:
            if label is not None:
                self._label = label
            if enabled is not None:
                self._enabled = enabled
                self.Cursor = Cursors.Hand if enabled else Cursors.Default
            if active is not None:
                self._active = active
            if theme is not None:
                self._theme = theme
            if accent_key is not None:
                self._accent_override = accent_key
            self.Invalidate()

        def _on_enter(self, _s: Any, _e: Any) -> None:
            self._hover = True
            self.Invalidate()

        def _on_leave(self, _s: Any, _e: Any) -> None:
            self._hover = False
            self.Invalidate()

        def _on_mouse_click(self, _s: Any, e: Any) -> None:
            if self._enabled and e.Button == MouseButtons.Left:
                self._on_click()

        def _on_paint(self, _s: Any, e: Any) -> None:
            g = e.Graphics
            g.SmoothingMode = SmoothingMode.AntiAlias
            rect = Rectangle(1, 1, self.Width - 2, self.Height - 2)
            radius = (self.Height - 2) // 2 if self._pill else 7

            if self._active:
                bg_color = rgb("accent_soft", self._theme)
                border_key = self._accent_override or "accent"
                with rounded_path(rect, radius) as path:
                    g.FillPath(SolidBrush(bg_color), path)
                    g.DrawPath(Pen(rgb(border_key, self._theme), 1.0), path)
            elif self._hover and self._enabled:
                with rounded_path(rect, radius) as path:
                    g.FillPath(SolidBrush(rgb("btn_hover", self._theme)), path)

            if not self._enabled:
                fg = rgb("text_sleep", self._theme)
            elif self._active:
                fg = rgb(self._accent_override or "accent", self._theme)
            else:
                fg = rgb("text", self._theme)

            sf = StringFormat()
            sf.Alignment = StringAlignment.Center
            sf.LineAlignment = StringAlignment.Center
            g.DrawString(
                self._label,
                self._font,
                SolidBrush(fg),
                RectangleF(0, 0, float(self.Width), float(self.Height)),
                sf,
            )

    return {
        "System": System,
        "Uri": Uri,
        "Bitmap": Bitmap,
        "Brush": Brush,
        "Color": Color,
        "Font": Font,
        "FontStyle": FontStyle,
        "Graphics": Graphics,
        "Icon": Icon,
        "Image": Image,
        "Pen": Pen,
        "Point": Point,
        "PointF": PointF,
        "Rectangle": Rectangle,
        "RectangleF": RectangleF,
        "Size": Size,
        "SolidBrush": SolidBrush,
        "StringAlignment": StringAlignment,
        "StringFormat": StringFormat,
        "StringTrimming": StringTrimming,
        "GraphicsPath": GraphicsPath,
        "SmoothingMode": SmoothingMode,
        "MemoryStream": MemoryStream,
        "Application": Application,
        "BorderStyle": BorderStyle,
        "Button": Button,
        "Clipboard": Clipboard,
        "ComboBox": ComboBox,
        "ComboBoxStyle": ComboBoxStyle,
        "ContextMenuStrip": ContextMenuStrip,
        "Cursors": Cursors,
        "DialogResult": DialogResult,
        "DockStyle": DockStyle,
        "FolderBrowserDialog": FolderBrowserDialog,
        "Form": Form,
        "FormBorderStyle": FormBorderStyle,
        "FormStartPosition": FormStartPosition,
        "FormWindowState": FormWindowState,
        "Keys": Keys,
        "Label": Label,
        "ListBox": ListBox,
        "MouseButtons": MouseButtons,
        "Padding": Padding,
        "Panel": Panel,
        "ScrollBars": ScrollBars,
        "TextBox": TextBox,
        "WinTimer": WinTimer,
        "ToolStripMenuItem": ToolStripMenuItem,
        "ToolStripSeparator": ToolStripSeparator,
        "ToolTip": ToolTip,
        "CoreWebView2CapturePreviewImageFormat": CoreWebView2CapturePreviewImageFormat,
        "CoreWebView2ContextMenuItemKind": CoreWebView2ContextMenuItemKind,
        "CoreWebView2Environment": CoreWebView2Environment,
        "CoreWebView2EnvironmentOptions": CoreWebView2EnvironmentOptions,
        "CoreWebView2WebResourceContext": CoreWebView2WebResourceContext,
        "WebView2": WebView2,
        "rgb": rgb,
        "_hwnd_int": _hwnd_int,
        "rounded_path": rounded_path,
        "top_rounded_path": top_rounded_path,
        "DoubleBufferedPanel": DoubleBufferedPanel,
        "PillIconButton": PillIconButton,
        "home_url": home_url,
        "app_title": app_title,
        "width": width,
        "height": height,
        "sleep_after_seconds": sleep_after_seconds,
        "icon_path": icon_path,
    }
