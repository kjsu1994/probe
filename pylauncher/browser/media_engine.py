"""Web page media sniffer, HLS parser, and direct/HLS/yt-dlp download helpers."""
from __future__ import annotations

import contextlib
import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any, Callable, Optional
from urllib.parse import parse_qsl, urljoin, urlparse

try:
    from pylauncher.browser.navigation_adblock import (
        YOUTUBE_HOSTS,
        _default_profile_dir,
        _extract_host,
    )
except ImportError:
    from browser.navigation_adblock import (  # type: ignore
        YOUTUBE_HOSTS,
        _default_profile_dir,
        _extract_host,
    )

# =========================================================================
# Web Page Media Sniffer & Video Downloader (Direct / HLS / yt-dlp)
# =========================================================================

MEDIA_VIDEO_EXTS = (".mp4", ".webm", ".m4v", ".mov", ".mkv", ".ogv")
MEDIA_AUDIO_EXTS = (".mp3", ".m4a", ".ogg", ".wav", ".aac", ".flac")
MEDIA_STREAM_EXTS = (".m3u8", ".mpd")
YTDLP_RELEASE_URL = (
    "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
)
BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
)

CONTEXT_VIDEO_TRACKER_JS = r"""
(function () {
  if (window.__GOOD_ETC_CTX_TRACKER__) return;
  window.__GOOD_ETC_CTX_TRACKER__ = true;
  window.__GOOD_ETC_LAST_CTX__ = { x: -1, y: -1, ts: 0 };
  window.addEventListener("contextmenu", function (e) {
    window.__GOOD_ETC_LAST_CTX__ = { x: e.clientX, y: e.clientY, ts: Date.now() };
  }, true);
})();
"""

FIND_TARGET_VIDEO_JS = r"""
(() => {
  const ctx = window.__GOOD_ETC_LAST_CTX__ || { x: -1, y: -1, ts: 0 };
  const videos = Array.from(document.querySelectorAll('video'));
  const fmtDur = (sec) => {
    if (!Number.isFinite(sec) || sec <= 0) return '';
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  };
  const extractMetaFromVideo = (v) => {
    const src = (v.currentSrc || v.src || '').trim();
    const directUrl = src && !src.startsWith('blob:') && !src.startsWith('data:') ? src : '';
    let postUrl = '';
    let poster = (v.poster || '').trim();
    let title = (v.getAttribute('aria-label') || v.title || '').trim();
    let node = v;
    for (let depth = 0; depth < 12 && node && node !== document.body; depth++) {
      if (!postUrl && node.querySelectorAll) {
        const links = Array.from(node.querySelectorAll('a[href]'));
        for (const a of links) {
          const href = a.href || '';
          if (!href || href.startsWith('javascript:')) continue;
          if (/\/(reel|reels|p|watch|shorts|status|video|videos|tv)\b/i.test(href) || a.querySelector('time')) {
            postUrl = href;
            break;
          }
        }
      }
      if (!poster && node.querySelector) {
        const img = node.querySelector('img[src^="http"]');
        if (img && img.src && img.naturalWidth >= 80) poster = img.src;
      }
      if (!title && node.querySelector) {
        const cap = node.querySelector('h1, h2, [dir="auto"], span[dir="auto"]');
        const t = (cap && cap.textContent || '').replace(/\s+/g, ' ').trim();
        if (t && t.length >= 3) title = t.slice(0, 80);
      }
      if (postUrl && poster && title) break;
      node = node.parentElement;
    }
    return {
      directUrl,
      postUrl,
      poster,
      title,
      duration: fmtDur(v.duration),
      playing: !v.paused && !v.ended && v.readyState >= 2,
    };
  };

  let picked = null;
  if (ctx.x >= 0 && ctx.y >= 0 && (Date.now() - ctx.ts) < 15000) {
    for (const v of videos) {
      const r = v.getBoundingClientRect();
      if (r.width >= 40 && r.height >= 40 && ctx.x >= r.left - 24 && ctx.x <= r.right + 24 && ctx.y >= r.top - 24 && ctx.y <= r.bottom + 24) {
        picked = v;
        break;
      }
    }
  }
  if (!picked) {
    picked = videos.find((v) => !v.paused && !v.ended && v.readyState >= 2) || videos[0] || null;
  }
  if (!picked) return null;
  return extractMetaFromVideo(picked);
})();
"""

DOM_MEDIA_SCAN_JS = r"""
(() => {
  const direct = [];
  const feedVideos = [];
  const seenDirect = new Set();
  const seenPosts = new Set();
  const fmtDur = (sec) => {
    if (!Number.isFinite(sec) || sec <= 0) return '';
    const s = Math.floor(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const addDirect = (u, kind, title, poster, duration, playing) => {
    if (!u || typeof u !== 'string') return;
    const clean = u.trim();
    if (!clean || clean.startsWith('blob:') || clean.startsWith('data:') || seenDirect.has(clean)) return;
    seenDirect.add(clean);
    direct.push({ url: clean, kind, title: title || '', poster: poster || '', duration: duration || '', playing: !!playing });
  };
  document.querySelectorAll('video').forEach((v, idx) => {
    const playing = !v.paused && !v.ended && v.readyState >= 2;
    const dur = fmtDur(v.duration);
    let poster = (v.poster || '').trim();
    let title = (v.getAttribute('aria-label') || v.title || '').trim();
    let postUrl = '';
    let node = v;
    for (let d = 0; d < 12 && node && node !== document.body; d++) {
      if (!postUrl && node.querySelectorAll) {
        for (const a of node.querySelectorAll('a[href]')) {
          const href = a.href || '';
          if (/\/(reel|reels|p|watch|shorts|status|video|videos|tv)\b/i.test(href) || a.querySelector('time')) {
            postUrl = href;
            break;
          }
        }
      }
      if (!poster && node.querySelector) {
        const img = node.querySelector('img[src^="http"]');
        if (img && img.src && img.naturalWidth >= 80) poster = img.src;
      }
      if (!title && node.querySelector) {
        const cap = node.querySelector('h1, h2, [dir="auto"]');
        const t = (cap && cap.textContent || '').replace(/\s+/g, ' ').trim();
        if (t && t.length >= 3) title = t.slice(0, 72);
      }
      if (postUrl && poster && title) break;
      node = node.parentElement;
    }
    addDirect(v.currentSrc || v.src, 'VIDEO', title, poster, dur, playing);
    v.querySelectorAll('source').forEach((s) => addDirect(s.src, 'VIDEO', title, poster, dur, playing));
    if (postUrl && !seenPosts.has(postUrl)) {
      seenPosts.add(postUrl);
      feedVideos.push({
        url: postUrl,
        title: title || `화면 영상 #${idx + 1}`,
        poster,
        duration: dur,
        playing,
      });
    }
  });
  document.querySelectorAll('audio').forEach((a) => {
    addDirect(a.currentSrc || a.src, 'AUDIO', '', '', '', false);
    a.querySelectorAll('source').forEach((s) => addDirect(s.src, 'AUDIO', '', '', '', false));
  });
  feedVideos.sort((a, b) => (b.playing ? 1 : 0) - (a.playing ? 1 : 0));
  return { direct, feedVideos: feedVideos.slice(0, 12) };
})();
"""


def normalize_media_url(url: str) -> str:
    """Strip byte-range query params (e.g. bytestart/byteend on Instagram/Facebook CDN) so the full stream is saved."""
    raw = (url or "").strip()
    if not raw or "?" not in raw:
        return raw
    try:
        from urllib.parse import parse_qsl, urlencode, urlunparse

        parsed = urlparse(raw)
        pairs = parse_qsl(parsed.query, keep_blank_values=True)
        filtered = [
            (k, v)
            for k, v in pairs
            if k.lower() not in ("bytestart", "byteend", "range")
        ]
        if len(filtered) == len(pairs):
            return raw
        return urlunparse(
            (
                parsed.scheme,
                parsed.netloc,
                parsed.path,
                parsed.params,
                urlencode(filtered, doseq=True),
                parsed.fragment,
            )
        )
    except Exception:
        return raw


def extract_media_kind(url: str) -> str:
    """Classify a URL as VIDEO, HLS, DASH, AUDIO, or '' if not a downloadable media stream."""
    raw = (url or "").strip()
    if not raw or raw.startswith(("blob:", "data:", "javascript:")):
        return ""
    try:
        parsed = urlparse(raw)
        if parsed.scheme not in ("http", "https"):
            return ""
        path_lower = (parsed.path or "").lower()
    except Exception:
        return ""

    # Skip individual MPEG-TS chunks so the user sees the master/media .m3u8 cleanly
    if path_lower.endswith(".ts") or path_lower.endswith(".m4s"):
        return ""
    if any(path_lower.endswith(ext) for ext in MEDIA_STREAM_EXTS):
        return "HLS" if path_lower.endswith(".m3u8") else "DASH"
    if any(path_lower.endswith(ext) for ext in MEDIA_VIDEO_EXTS):
        return "VIDEO"
    if any(path_lower.endswith(ext) for ext in MEDIA_AUDIO_EXTS):
        return "AUDIO"
    return ""


def classify_media_content_type(content_type: str, url: str = "") -> str:
    """Classify an HTTP response Content-Type as HLS, DASH, VIDEO, AUDIO, or ''."""
    ct = (content_type or "").split(";", 1)[0].strip().lower()
    if not ct:
        return ""
    raw_url = (url or "").strip()
    if raw_url and raw_url.startswith(("blob:", "data:", "javascript:")):
        return ""
    path_lower = ""
    if raw_url:
        try:
            path_lower = (urlparse(raw_url).path or "").lower()
        except Exception:
            path_lower = ""
    # Skip individual transport segments (.ts / .m4s) so only playlists or full videos appear
    if path_lower.endswith(".ts") or path_lower.endswith(".m4s") or ct == "video/mp2t":
        return ""
    if ct in (
        "application/vnd.apple.mpegurl",
        "application/x-mpegurl",
        "audio/mpegurl",
        "audio/x-mpegurl",
    ):
        return "HLS"
    if ct == "application/dash+xml":
        return "DASH"
    if ct in (
        "video/mp4",
        "video/webm",
        "video/ogg",
        "video/quicktime",
        "video/x-matroska",
        "video/x-m4v",
    ):
        return "VIDEO"
    if ct in (
        "audio/mpeg",
        "audio/mp4",
        "audio/aac",
        "audio/ogg",
        "audio/webm",
        "audio/wav",
        "audio/flac",
    ):
        return "AUDIO"
    return ""


def suggest_media_filename(url: str, page_title: str = "", kind: str = "VIDEO") -> str:
    """Create a clean Windows-safe filename for a detected media item."""
    parsed = urlparse(url or "")
    raw_name = Path(parsed.path or "").name
    ext = Path(raw_name).suffix.lower() if raw_name else ""
    if kind == "HLS":
        ext = ".ts"
    elif not ext or len(ext) > 6:
        ext = ".mp3" if kind == "AUDIO" else ".mp4"

    stem_src = (page_title or Path(raw_name).stem or "video").strip()
    safe_stem = re.sub(r'[\\/:*?"<>|\r\n\t]+', "_", stem_src).strip(" ._")
    if not safe_stem:
        safe_stem = "video"
    safe_stem = safe_stem[:60]
    stamp = time.strftime("%Y%m%d_%H%M%S")
    return f"{safe_stem}_{stamp}{ext}"


def parse_hls_master_best_variant(playlist_text: str, base_url: str) -> Optional[str]:
    """If playlist_text is an HLS master playlist, return the highest-bandwidth variant URL."""
    lines = [ln.strip() for ln in (playlist_text or "").splitlines() if ln.strip()]
    best_bw = -1
    best_url: Optional[str] = None
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("#EXT-X-STREAM-INF:"):
            m = re.search(r"BANDWIDTH=(\d+)", line)
            bw = int(m.group(1)) if m else 0
            if i + 1 < len(lines) and not lines[i + 1].startswith("#"):
                cand = urljoin(base_url, lines[i + 1])
                if bw >= best_bw:
                    best_bw = bw
                    best_url = cand
                i += 2
                continue
        i += 1
    return best_url


def parse_hls_segments(playlist_text: str, base_url: str) -> list[str]:
    """Extract ordered segment URLs from an HLS media playlist."""
    segments: list[str] = []
    for raw in (playlist_text or "").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        segments.append(urljoin(base_url, line))
    return segments


def _build_ssl_context() -> Any:
    import ssl

    try:
        import certifi  # type: ignore

        cafile = certifi.where()
        if cafile and os.path.isfile(cafile):
            return ssl.create_default_context(cafile=cafile)
    except Exception:
        pass
    return ssl.create_default_context()


def _http_open_media(url: str, referer: str = "", timeout: int = 30) -> Any:
    from urllib.request import Request, urlopen

    headers = {"User-Agent": BROWSER_UA}
    if referer:
        headers["Referer"] = referer
    ctx = _build_ssl_context()
    return urlopen(Request(url, headers=headers), timeout=timeout, context=ctx)


def download_direct_media(
    url: str,
    dest_path: Path,
    *,
    referer: str = "",
    timeout: int = 45,
    on_status: Optional[Callable[[str], None]] = None,
) -> Path:
    """Download a direct video/audio URL with Referer/User-Agent headers."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest_path.with_suffix(dest_path.suffix + ".part")
    try:
        with _http_open_media(url, referer=referer, timeout=timeout) as resp, tmp.open("wb") as out:
            total = int(resp.headers.get("Content-Length") or 0)
            done = 0
            last_report = 0.0
            while True:
                chunk = resp.read(131072)
                if not chunk:
                    break
                out.write(chunk)
                done += len(chunk)
                now = time.monotonic()
                if on_status and (now - last_report) >= 0.25:
                    last_report = now
                    if total > 0:
                        pct = min(100, int(done * 100 / total))
                        on_status(f"다운로드 중... {pct}% ({done / (1024 * 1024):.1f} MB)")
                    else:
                        on_status(f"다운로드 중... {done / (1024 * 1024):.1f} MB")
        os.replace(tmp, dest_path)
    except Exception:
        with contextlib.suppress(Exception):
            tmp.unlink(missing_ok=True)
        raise
    return dest_path


def download_hls_media(
    m3u8_url: str,
    dest_path: Path,
    *,
    referer: str = "",
    on_status: Optional[Callable[[str], None]] = None,
) -> Path:
    """Download and merge an HLS (.m3u8) stream into a local video file (remuxing to .mp4 if ffmpeg exists)."""
    import shutil
    import subprocess

    if on_status:
        on_status("HLS 플레이리스트 분석 중...")
    with _http_open_media(m3u8_url, referer=referer) as resp:
        text = resp.read().decode("utf-8", errors="replace")

    active_url = m3u8_url
    variant = parse_hls_master_best_variant(text, m3u8_url)
    if variant:
        active_url = variant
        with _http_open_media(active_url, referer=referer) as resp:
            text = resp.read().decode("utf-8", errors="replace")

    segments = parse_hls_segments(text, active_url)
    if not segments:
        raise ValueError("HLS 세그먼트를 찾을 수 없습니다.")

    dest_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_ts = dest_path.with_suffix(".ts.part")
    total = len(segments)
    with tmp_ts.open("wb") as out:
        for idx, seg_url in enumerate(segments, 1):
            if on_status and (idx == 1 or idx == total or idx % 3 == 0):
                pct = int(idx * 100 / total)
                on_status(f"HLS 세그먼트 병합 중... {pct}% ({idx}/{total})")
            with _http_open_media(seg_url, referer=referer) as sresp:
                out.write(sresp.read())

    ffmpeg = find_ffmpeg_binary()
    if ffmpeg:
        mp4_path = dest_path.with_suffix(".mp4")
        if on_status:
            on_status("ffmpeg로 MP4 무손실 변환 중...")
        proc = subprocess.run(
            [ffmpeg, "-y", "-i", str(tmp_ts), "-c", "copy", str(mp4_path)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=0x08000000 if os.name == "nt" else 0,
        )
        if proc.returncode == 0 and mp4_path.is_file():
            try:
                tmp_ts.unlink(missing_ok=True)
            except Exception:
                pass
            return mp4_path

    os.replace(tmp_ts, dest_path)
    return dest_path


def _append_launcher_log(message: str, *, error: bool = False) -> None:
    try:
        log_path = _default_profile_dir().parent / "launcher.log"
        level = "ERROR" if error else "INFO"
        with log_path.open("a", encoding="utf-8") as fh:
            fh.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] [{level}] {message}\n")
    except Exception:
        pass


def _remove_zone_identifier(path: Path) -> None:
    if os.name != "nt":
        return
    ads = f"{path}:Zone.Identifier"
    with contextlib.suppress(Exception):
        if os.path.exists(ads):
            os.remove(ads)


def ensure_ytdlp_binary(on_status: Optional[Callable[[str], None]] = None) -> Path:
    """Locate system yt-dlp or download official yt-dlp.exe into %APPDATA%\\GoodETC\\bin."""
    import shutil
    import subprocess

    sys_bin = shutil.which("yt-dlp")
    if sys_bin:
        return Path(sys_bin)
    local_bin = _default_profile_dir().parent / "bin" / "yt-dlp.exe"
    if local_bin.is_file() and local_bin.stat().st_size > 1_000_000:
        _remove_zone_identifier(local_bin)
        return local_bin

    local_bin.parent.mkdir(parents=True, exist_ok=True)
    tmp_bin = local_bin.with_suffix(".exe.part")
    errors: list[str] = []

    if on_status:
        on_status("최초 1회 yt-dlp 공식 엔진 준비 중...")

    # 1. Python urllib with certifi CA bundle
    try:
        download_direct_media(
            YTDLP_RELEASE_URL,
            local_bin,
            timeout=90,
            on_status=on_status,
        )
    except Exception as exc:
        errors.append(f"urllib: {exc}")
        _append_launcher_log(f"yt-dlp urllib download failed: {exc}", error=True)

    # 2. Fallback: Windows built-in curl.exe (uses Windows Schannel/system proxy)
    if not (local_bin.is_file() and local_bin.stat().st_size > 1_000_000):
        curl_exe = shutil.which("curl.exe") or shutil.which("curl")
        if curl_exe:
            if on_status:
                on_status("yt-dlp 엔진 다운로드 재시도 중... (curl)")
            try:
                with contextlib.suppress(Exception):
                    tmp_bin.unlink(missing_ok=True)
                res = subprocess.run(
                    [
                        curl_exe,
                        "-fL",
                        "--retry",
                        "2",
                        "--connect-timeout",
                        "20",
                        "-A",
                        BROWSER_UA,
                        "-o",
                        str(tmp_bin),
                        YTDLP_RELEASE_URL,
                    ],
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=120,
                    creationflags=0x08000000 if os.name == "nt" else 0,
                )
                if res.returncode == 0 and tmp_bin.is_file() and tmp_bin.stat().st_size > 1_000_000:
                    os.replace(tmp_bin, local_bin)
                else:
                    errors.append(f"curl(rc={res.returncode}): {(res.stderr or '').strip()[:120]}")
            except Exception as exc:
                errors.append(f"curl: {exc}")

    # 3. Fallback: PowerShell Invoke-WebRequest
    if not (local_bin.is_file() and local_bin.stat().st_size > 1_000_000) and os.name == "nt":
        if on_status:
            on_status("yt-dlp 엔진 다운로드 재시도 중... (PowerShell)")
        try:
            with contextlib.suppress(Exception):
                tmp_bin.unlink(missing_ok=True)
            ps_cmd = (
                "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; "
                f"Invoke-WebRequest -Uri '{YTDLP_RELEASE_URL}' -OutFile '{tmp_bin}' -UseBasicParsing"
            )
            res = subprocess.run(
                ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_cmd],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=120,
                creationflags=0x08000000,
            )
            if res.returncode == 0 and tmp_bin.is_file() and tmp_bin.stat().st_size > 1_000_000:
                os.replace(tmp_bin, local_bin)
            else:
                errors.append(f"powershell(rc={res.returncode}): {(res.stderr or '').strip()[:120]}")
        except Exception as exc:
            errors.append(f"powershell: {exc}")

    with contextlib.suppress(Exception):
        tmp_bin.unlink(missing_ok=True)

    if local_bin.is_file() and local_bin.stat().st_size > 1_000_000:
        _remove_zone_identifier(local_bin)
        return local_bin

    detail = " | ".join(errors) or "다운로드된 파일이 유효하지 않습니다."
    _append_launcher_log(f"ensure_ytdlp_binary failed: {detail}", error=True)
    raise RuntimeError(f"yt-dlp 엔진 자동 다운로드 실패 ({detail[:160]})")


def format_netscape_cookies(cookies: list[dict[str, Any]]) -> str:
    """Convert a list of cookie dicts into Netscape cookies.txt format for yt-dlp."""
    lines = ["# Netscape HTTP Cookie File", "# Generated by Good ETC Browser"]
    for c in cookies:
        domain = str(c.get("domain") or "").strip()
        name = str(c.get("name") or "").strip()
        value = str(c.get("value") or "")
        if not domain or not name:
            continue
        include_sub = "TRUE" if domain.startswith(".") else "FALSE"
        path = str(c.get("path") or "/") or "/"
        secure = "TRUE" if c.get("secure") else "FALSE"
        try:
            expires = max(0, int(float(c.get("expires") or 0)))
        except Exception:
            expires = 0
        lines.append(f"{domain}\t{include_sub}\t{path}\t{secure}\t{expires}\t{name}\t{value}")
    return "\n".join(lines) + "\n"


def find_ffmpeg_binary() -> Optional[str]:
    """Locate bundled ffmpeg.exe first, then local/system PATH/AppData ffmpeg."""
    import shutil

    candidates: list[Path] = []
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(meipass) / "bin" / "ffmpeg.exe")
        candidates.append(Path(meipass) / "ffmpeg.exe")
    try:
        exe_dir = Path(sys.executable).resolve().parent
        candidates.append(exe_dir / "bin" / "ffmpeg.exe")
        candidates.append(exe_dir / "_internal" / "bin" / "ffmpeg.exe")
    except Exception:
        pass
    candidates.append(Path(__file__).resolve().parents[1] / "bin" / "ffmpeg.exe")
    candidates.append(Path(__file__).resolve().parent / "bin" / "ffmpeg.exe")
    candidates.append(_default_profile_dir().parent / "bin" / "ffmpeg.exe")

    for path in candidates:
        if path.is_file() and path.stat().st_size > 1_000_000:
            _remove_zone_identifier(path)
            return str(path)

    sys_ffmpeg = shutil.which("ffmpeg")
    if sys_ffmpeg:
        return sys_ffmpeg
    return None


def detect_js_runtime() -> Optional[str]:
    """Return available JS runtime name ('deno' or 'node') for yt-dlp YouTube EJS solving."""
    import shutil

    if shutil.which("deno"):
        return "deno"
    if shutil.which("node"):
        return "node"
    return None


def build_ytdlp_command(
    ytdlp_bin: Path | str,
    page_url: str,
    out_tpl: str,
    *,
    ffmpeg_path: Optional[str] = None,
    js_runtime: Optional[str] = None,
    cookies_file: Optional[Path | str] = None,
    referer: str = "",
    fallback_mode: bool = False,
    format_spec: Optional[str] = None,
    audio_only: bool = False,
) -> list[str]:
    """Build a resilient yt-dlp CLI command adapted to available tools and site type."""
    host = _extract_host(page_url)
    is_youtube = host in YOUTUBE_HOSTS or host.endswith(".youtube.com") or host == "youtu.be"

    cmd: list[str] = [
        str(ytdlp_bin),
        "--no-playlist",
        "--newline",
        "--user-agent",
        BROWSER_UA,
    ]
    if referer:
        cmd.extend(["--referer", referer])
    if cookies_file:
        cmd.extend(["--cookies", str(cookies_file)])
    if js_runtime:
        cmd.extend(["--js-runtimes", js_runtime])

    use_ffmpeg = bool(ffmpeg_path) and not fallback_mode
    if fallback_mode:
        cmd.append("--no-check-certificates")
        if is_youtube:
            cmd.extend(["--extractor-args", "youtube:player_client=android,web"])
        fmt = "ba[ext=m4a]/ba/b/best" if audio_only else "b[ext=mp4]/b/best"
    elif format_spec:
        fmt = format_spec
    elif audio_only:
        fmt = "ba[ext=m4a]/ba/bestaudio/best"
    elif use_ffmpeg:
        fmt = "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b"
    else:
        fmt = "b[ext=mp4]/b/best"

    cmd.extend(["-f", fmt])
    if use_ffmpeg and not audio_only:
        cmd.extend(["--ffmpeg-location", str(ffmpeg_path), "--merge-output-format", "mp4"])
    elif use_ffmpeg and audio_only:
        cmd.extend(["--ffmpeg-location", str(ffmpeg_path)])
    cmd.extend(["-o", out_tpl, page_url])
    return cmd


def parse_ytdlp_metadata(
    info: dict[str, Any],
    *,
    ffmpeg_available: bool = False,
) -> dict[str, Any]:
    """Normalize yt-dlp --dump-single-json output into clean UI card metadata and quality options."""
    if not isinstance(info, dict):
        return {}
    title = str(info.get("title") or "").strip()
    if not title:
        return {}
    duration = int(info.get("duration") or 0)
    if duration >= 3600:
        dur_text = f"{duration // 3600}:{(duration % 3600) // 60:02d}:{duration % 60:02d}"
    elif duration > 0:
        dur_text = f"{duration // 60}:{duration % 60:02d}"
    else:
        dur_text = ""

    raw_formats = info.get("formats") or []
    heights: set[int] = set()
    for f in raw_formats:
        if not isinstance(f, dict):
            continue
        vcodec = str(f.get("vcodec") or "none")
        acodec = str(f.get("acodec") or "none")
        h = int(f.get("height") or 0)
        if vcodec == "none" or h < 240:
            continue
        if ffmpeg_available or acodec != "none":
            heights.add(h)

    qualities: list[dict[str, Any]] = [
        {
            "id": "best",
            "label": "최고 화질 (자동)",
            "format_spec": "",
            "audio_only": False,
        }
    ]
    for h in sorted(heights, reverse=True):
        if h not in (2160, 1440, 1080, 720, 480, 360) and len(qualities) >= 4:
            continue
        if ffmpeg_available:
            fspec = f"bv*[height<={h}][ext=mp4]+ba[ext=m4a]/b[height<={h}][ext=mp4]/bv*[height<={h}]+ba/b[height<={h}]/best"
        else:
            fspec = f"b[height<={h}][ext=mp4]/b[height<={h}]/b[ext=mp4]/b/best"
        qualities.append(
            {
                "id": f"{h}p",
                "label": f"{h}p MP4",
                "format_spec": fspec,
                "audio_only": False,
            }
        )
        if len(qualities) >= 5:
            break

    qualities.append(
        {
            "id": "audio",
            "label": "음원만 (M4A)",
            "format_spec": "ba[ext=m4a]/ba/bestaudio/best",
            "audio_only": True,
        }
    )

    return {
        "source": "ytdlp",
        "kind": str(info.get("extractor_key") or info.get("extractor") or "VIDEO").upper(),
        "title": title,
        "uploader": str(info.get("uploader") or info.get("channel") or "").strip(),
        "duration": dur_text,
        "thumbnail": str(info.get("thumbnail") or "").strip(),
        "url": str(info.get("webpage_url") or info.get("original_url") or "").strip(),
        "qualities": qualities,
    }


def parse_ytdlp_progress(line: str) -> Optional[dict[str, Any]]:
    """Parse percentage/speed/eta from a yt-dlp [download] progress line."""
    if not line or "[download]" not in line:
        return None
    m = re.search(r"(\d+(?:\.\d+)?)%", line)
    if not m:
        return None
    pct = max(0.0, min(100.0, float(m.group(1))))
    return {"percent": pct, "text": line.strip()[:100]}


def summarize_ytdlp_error(output_lines: list[str], rc: int) -> str:
    """Extract the most informative yt-dlp error line and attach an actionable Korean hint."""
    err_lines = [ln.strip() for ln in output_lines if "ERROR:" in ln]
    raw = err_lines[-1] if err_lines else (output_lines[-1].strip() if output_lines else f"exit {rc}")
    low = raw.lower()
    if "sign in to confirm" in low or "not a bot" in low:
        return "유튜브 봇 확인 차단 — 브라우저에서 유튜브 로그인 후 다시 시도해 주세요."
    if "login required" in low or "cookies" in low or "private" in low or "age" in low:
        return f"로그인/권한 필요 영상입니다 (브라우저 로그인 후 재시도): {raw[:80]}"
    if "unsupported url" in low:
        return "지원하지 않는 영상 페이지 주소입니다 (영상 재생 후 [새로 스캔] 사용)."
    if "requested format is not available" in low:
        return "요청한 화질 포맷을 찾지 못했습니다 (자동 재시도 실패)."
    if "ssl" in low or "certificate" in low or "timed out" in low or "urlopen" in low:
        return f"네트워크/SSL 차단 오류: {raw[:85]}"
    return raw[:110]
