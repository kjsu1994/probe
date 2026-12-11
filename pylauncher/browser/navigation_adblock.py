"""Navigation normalization, ad/tracker & redirect guards, Windows RAM/DWM helpers, themes, and BrowserTab model."""
from __future__ import annotations

import ctypes
import os
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import quote_plus, urlparse

if os.name == "nt":
    import ctypes.wintypes as wintypes

# =========================================================================
# Pure, GUI-Independent Helpers (100% Unit-Testable)
# =========================================================================

AD_TRACKER_DOMAINS: frozenset[str] = frozenset(
    {
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "adservice.google.com",
        "pagead2.googlesyndication.com",
        "tpc.googlesyndication.com",
        "google-analytics.com",
        "googletagmanager.com",
        "taboola.com",
        "outbrain.com",
        "criteo.com",
        "criteo.net",
        "adnxs.com",
        "pubmatic.com",
        "rubiconproject.com",
        "openx.net",
        "casalemedia.com",
        "scorecardresearch.com",
        "quantserve.com",
        "hotjar.com",
        "clarity.ms",
        "ads-twitter.com",
        "ad.doubleclick.net",
        "ads.naver.com",
        "adcr.naver.com",
        "veta.naver.com",
        "siape.veta.naver.com",
        "gfp.veta.naver.com",
        "ad.daum.net",
        "display.ad.daum.net",
        "adex.ednplus.com",
        "realclick.co.kr",
        "mobon.net",
        "mediacategory.com",
        "popads.net",
        "popcash.net",
        "propellerads.com",
        "exoclick.com",
        "mgid.com",
        "revcontent.com",
        "zedo.com",
        "adroll.com",
        "moatads.com",
        "adsrvr.org",
        "amazon-adsystem.com",
        "bing.com/bat.js",
        "bat.bing.com",
        "analytics.tiktok.com",
        "pixel.facebook.com",
        "static.doubleclick.net",
        "googleads.g.doubleclick.net",
        "s0.2mdn.net",
    }
)

YOUTUBE_HOSTS: frozenset[str] = frozenset(
    {
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
    }
)

YOUTUBE_AD_PATH_PREFIXES: tuple[str, ...] = (
    "/api/stats/ads",
    "/pagead/",
    "/ptracking",
    "/get_midroll_info",
    "/pcs/activeview",
    "/youtubei/v1/log_event",
    "/api/stats/qoe?adformat=",
)

YOUTUBE_ADBLOCK_JS = r"""
(function () {
  if (window.__GOOD_ETC_YT_ADBLOCK_INSTALLED__) return;
  window.__GOOD_ETC_YT_ADBLOCK_INSTALLED__ = true;
  if (typeof window.__GOOD_ETC_ADBLOCK__ === "undefined") {
    window.__GOOD_ETC_ADBLOCK__ = true;
  }

  const host = (window.location && window.location.hostname || "").toLowerCase();
  const isYouTube =
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtube-nocookie.com" ||
    host.endsWith(".youtube-nocookie.com");
  if (!isYouTube) return;

  const STYLE_ID = "goodetc-yt-adblock-style";
  const COSMETIC_CSS = `
    ytd-ad-slot-renderer,
    ytd-in-feed-ad-layout-renderer,
    ytd-promoted-sparkles-web-renderer,
    ytd-promoted-sparkles-text-search-renderer,
    ytd-promoted-video-renderer,
    ytd-display-ad-renderer,
    ytd-banner-promo-renderer,
    ytd-banner-promo-renderer-background,
    ytd-companion-slot-renderer,
    ytd-player-legacy-desktop-watch-ads-renderer,
    ytd-action-companion-ad-renderer,
    ytd-merch-shelf-renderer,
    ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
    ytd-reel-video-renderer:has(ytd-ad-slot-renderer),
    #masthead-ad,
    #player-ads,
    #offer-module,
    .ytp-ad-module,
    .ytp-ad-overlay-container,
    .ytp-ad-message-container,
    .ytp-ad-image-overlay,
    .ytp-ad-text-overlay,
    .ytd-mealbar-promo-renderer,
    yt-mealbar-promo-renderer,
    tp-yt-paper-dialog:has(ytd-enforcement-message-view-model),
    ytd-enforcement-message-view-model {
      display: none !important;
      visibility: hidden !important;
    }
  `;

  function syncStyle() {
    const enabled = window.__GOOD_ETC_ADBLOCK__ !== false;
    let styleEl = document.getElementById(STYLE_ID);
    if (enabled) {
      if (!styleEl && (document.head || document.documentElement)) {
        styleEl = document.createElement("style");
        styleEl.id = STYLE_ID;
        styleEl.textContent = COSMETIC_CSS;
        (document.head || document.documentElement).appendChild(styleEl);
      }
    } else if (styleEl) {
      styleEl.remove();
    }
  }

  function stripYouTubeAdFields(obj) {
    if (!obj || typeof obj !== "object") return obj;
    try {
      delete obj.adPlacements;
      delete obj.playerAds;
      delete obj.adSlots;
      delete obj.adBreakHeartbeatParams;
      if (obj.auxiliaryUi && obj.auxiliaryUi.messageRenderers && obj.auxiliaryUi.messageRenderers.bkaEnforcementMessageViewModel) {
        delete obj.auxiliaryUi.messageRenderers.bkaEnforcementMessageViewModel;
      }
    } catch (_e) {}
    return obj;
  }

  // Layer 2: Strip ad payloads from YouTube API responses (fetch)
  const origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = function (input, init) {
      const p = origFetch.apply(this, arguments);
      if (window.__GOOD_ETC_ADBLOCK__ === false) return p;
      const url = typeof input === "string" ? input : (input && input.url) || "";
      if (!/\/youtubei\/v1\/(player|next|browse|search)/i.test(url)) return p;
      return p.then(function (resp) {
        try {
          const ct = (resp.headers && resp.headers.get("content-type")) || "";
          if (!ct.includes("application/json")) return resp;
          return resp.clone().json().then(function (data) {
            stripYouTubeAdFields(data);
            const headers = new Headers(resp.headers);
            headers.delete("content-length");
            return new Response(JSON.stringify(data), {
              status: resp.status,
              statusText: resp.statusText,
              headers: headers,
            });
          }).catch(function () { return resp; });
        } catch (_e) {
          return resp;
        }
      });
    };
  }

  // Strip initial player response if already defined
  try {
    if (window.ytInitialPlayerResponse) {
      stripYouTubeAdFields(window.ytInitialPlayerResponse);
    }
  } catch (_e) {}

  // Layer 3: Auto-skip / fast-forward in-player video ads & restore audio/speed
  let adWasActive = false;
  let savedMuted = false;
  let savedRate = 1.0;

  function sweepAds() {
    syncStyle();
    if (window.__GOOD_ETC_ADBLOCK__ === false) {
      if (adWasActive) {
        const v = document.querySelector("video.html5-main-video");
        if (v) {
          v.muted = savedMuted;
          v.playbackRate = savedRate || 1.0;
        }
        adWasActive = false;
      }
      return;
    }

    // Dismiss YouTube anti-adblock enforcement popup if present
    const enforce = document.querySelector("ytd-enforcement-message-view-model");
    if (enforce) {
      const dlg = enforce.closest("tp-yt-paper-dialog") || enforce;
      try { dlg.remove(); } catch (_e) {}
      const backdrop = document.querySelector("tp-yt-iron-overlay-backdrop");
      if (backdrop) {
        try { backdrop.remove(); } catch (_e) {}
      }
      const vPlay = document.querySelector("video.html5-main-video");
      if (vPlay && vPlay.paused) {
        try { vPlay.play().catch(function () {}); } catch (_e) {}
      }
    }

    const player = document.querySelector("#movie_player");
    const video = document.querySelector("video.html5-main-video");
    const isAdShowing = !!(
      player &&
      (player.classList.contains("ad-showing") ||
        player.classList.contains("ad-interrupting") ||
        document.querySelector(".ytp-ad-player-overlay, .ytp-ad-player-overlay-layout"))
    );

    if (isAdShowing) {
      if (!adWasActive && video) {
        adWasActive = true;
        savedMuted = !!video.muted;
        savedRate = video.playbackRate && video.playbackRate <= 4 ? video.playbackRate : 1.0;
      }
      const skipSelectors = [
        ".ytp-skip-ad-button",
        ".ytp-ad-skip-button",
        ".ytp-ad-skip-button-modern",
        ".ytp-ad-skip-button-slot button",
        "button.ytp-ad-overlay-close-button",
      ];
      for (let i = 0; i < skipSelectors.length; i++) {
        const btn = document.querySelector(skipSelectors[i]);
        if (btn && btn.offsetParent !== null) {
          try { btn.click(); } catch (_e) {}
        }
      }
      if (video) {
        try { video.muted = true; } catch (_e) {}
        if (Number.isFinite(video.duration) && video.duration > 0.2 && video.currentTime < video.duration - 0.1) {
          try { video.currentTime = Math.max(0, video.duration - 0.05); } catch (_e) {}
        }
        try { video.playbackRate = 16; } catch (_e) {}
      }
    } else if (adWasActive) {
      adWasActive = false;
      if (video) {
        try {
          video.muted = savedMuted;
          video.playbackRate = savedRate || 1.0;
        } catch (_e) {}
      }
    }
  }

  window.__goodEtcSyncAdblock = sweepAds;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", sweepAds, { once: true });
  } else {
    sweepAds();
  }
  setInterval(sweepAds, 250);
})();
"""

DISALLOWED_REDIRECT_SCHEMES: frozenset[str] = frozenset(
    {"vbscript", "ms-msdt", "search-ms", "ms-officecmd", "javascript"}
)

_IP_HOST_RE = re.compile(
    r"^(localhost|\d{1,3}(?:\.\d{1,3}){3})(:\d+)?(/.*)?$", re.IGNORECASE
)
_DOMAIN_LIKE_RE = re.compile(
    r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]{2,})+(?::\d+)?(?:/.*)?$",
    re.IGNORECASE,
)


def normalize_navigation_input(raw: str, search_engine: str = "google") -> str:
    """Turn an omnibox entry into a valid URL or search query URL."""
    text = str(raw or "").strip()
    if not text:
        return "about:blank"

    low = text.lower()
    if low.startswith(("http://", "https://", "about:", "file://")):
        return text

    if " " not in text:
        if _IP_HOST_RE.match(text):
            return f"http://{text}"
        if _DOMAIN_LIKE_RE.match(text):
            return f"https://{text}"

    q = quote_plus(text)
    if search_engine == "naver":
        return f"https://search.naver.com/search.naver?query={q}"
    return f"https://www.google.com/search?q={q}"


def _extract_host(url: str) -> str:
    try:
        return (urlparse(str(url or "")).hostname or "").lower()
    except Exception:
        return ""


def _normalize_history_url(url: str) -> str:
    raw = str(url or "").strip()
    if not raw:
        return ""
    try:
        parsed = urlparse(raw)
        scheme = (parsed.scheme or "").lower()
        netloc = (parsed.netloc or "").lower()
        path = parsed.path or ""
        if path == "/":
            path = ""
        query = f"?{parsed.query}" if parsed.query else ""
        if scheme and netloc:
            return f"{scheme}://{netloc}{path}{query}"
    except Exception:
        pass
    return raw.rstrip("/")


def record_history_entry(
    history: list[dict[str, str]],
    url: str,
    title: str = "",
    *,
    home_url: str = "",
    max_items: int = 120,
) -> list[dict[str, str]]:
    """Prepend or refresh a browsing history entry while skipping internal/blank URLs."""
    existing = [dict(item) for item in (history or []) if isinstance(item, dict)]
    raw_url = str(url or "").strip()
    if not raw_url:
        return existing[: max(1, int(max_items))]

    low = raw_url.lower()
    if not low.startswith(("http://", "https://", "file://")):
        return existing[: max(1, int(max_items))]

    norm_target = _normalize_history_url(raw_url)
    if not norm_target:
        return existing[: max(1, int(max_items))]

    if home_url and _normalize_history_url(home_url) == norm_target:
        return existing[: max(1, int(max_items))]

    clean_title = str(title or "").strip()
    generic_titles = {"", "새 탭", "시크릿 탭", "about:blank"}
    fallback_title = _extract_host(raw_url) or raw_url

    kept: list[dict[str, str]] = []
    prev_title = ""
    for item in existing:
        item_url = str(item.get("url") or "").strip()
        if not item_url:
            continue
        if _normalize_history_url(item_url) == norm_target:
            if not prev_title:
                prev_title = str(item.get("title") or "").strip()
            continue
        kept.append(item)

    if clean_title in generic_titles:
        final_title = prev_title if prev_title not in generic_titles else fallback_title
    else:
        final_title = clean_title

    entry = {
        "title": final_title,
        "url": raw_url,
        "ts": str(int(time.time())),
    }
    cap = max(1, int(max_items))
    return [entry, *kept][:cap]


def rank_omnibox_suggestions(
    query: str,
    *,
    open_tabs: list[dict[str, Any]] | None = None,
    bookmarks: list[dict[str, str]] | None = None,
    history: list[dict[str, str]] | None = None,
    active_tab_id: int = -1,
    limit: int = 8,
) -> list[dict[str, Any]]:
    """Rank open tabs, bookmarks, and recent history for the omnibox autocomplete dropdown."""
    cap = max(1, int(limit))
    q = str(query or "").strip().lower()
    tokens = [tok for tok in q.split() if tok]

    def _strip_scheme(u: str) -> str:
        low_u = u.lower()
        for prefix in ("https://", "http://", "file:///"):
            if low_u.startswith(prefix):
                return low_u[len(prefix) :]
        return low_u

    def _score_candidate(
        title: str,
        url: str,
        base_bonus: int,
    ) -> int:
        if not tokens:
            return base_bonus
        title_low = title.lower()
        url_low = url.lower()
        haystack = f"{title_low} {url_low}"
        if not all(tok in haystack for tok in tokens):
            return -1

        host = _extract_host(url)
        host_bare = host[4:] if host.startswith("www.") else host
        no_scheme = _strip_scheme(url)
        no_scheme_bare = no_scheme[4:] if no_scheme.startswith("www.") else no_scheme

        score = base_bonus
        if host == q or host_bare == q:
            score += 280
        elif host.startswith(q) or host_bare.startswith(q):
            score += 240
        elif q in host:
            score += 120

        if no_scheme.startswith(q) or no_scheme_bare.startswith(q):
            score += 200
        if title_low == q:
            score += 230
        elif title_low.startswith(q):
            score += 190
        elif q in title_low:
            score += 95
        return score

    seen_urls: set[str] = set()
    candidates: list[dict[str, Any]] = []

    for idx, tab in enumerate(open_tabs or []):
        if not isinstance(tab, dict):
            continue
        if bool(tab.get("pinned")):
            continue
        tid = int(tab.get("tab_id", -1))
        if tid == active_tab_id:
            continue
        t_url = str(tab.get("url") or "").strip()
        if not t_url or t_url == "about:blank":
            continue
        t_title = str(tab.get("title") or "").strip() or _extract_host(t_url) or t_url
        sc = _score_candidate(t_title, t_url, 340 - min(30, idx))
        if sc < 0:
            continue
        norm = _normalize_history_url(t_url)
        if norm:
            seen_urls.add(norm)
        candidates.append(
            {
                "kind": "tab",
                "badge": "탭 전환",
                "title": t_title,
                "url": t_url,
                "tab_id": tid,
                "incognito": bool(tab.get("incognito", False)),
                "suspended": bool(tab.get("suspended", False)),
                "score": sc,
            }
        )

    for idx, bm in enumerate(bookmarks or []):
        if not isinstance(bm, dict):
            continue
        b_url = str(bm.get("url") or "").strip()
        if not b_url or b_url == "about:blank":
            continue
        norm = _normalize_history_url(b_url)
        if norm and norm in seen_urls:
            continue
        b_title = str(bm.get("title") or "").strip() or _extract_host(b_url) or b_url
        sc = _score_candidate(b_title, b_url, 250 - min(40, idx))
        if sc < 0:
            continue
        if norm:
            seen_urls.add(norm)
        candidates.append(
            {
                "kind": "bookmark",
                "badge": "★ 즐겨찾기",
                "title": b_title,
                "url": b_url,
                "tab_id": -1,
                "score": sc,
            }
        )

    for idx, hist in enumerate(history or []):
        if not isinstance(hist, dict):
            continue
        h_url = str(hist.get("url") or "").strip()
        if not h_url or h_url == "about:blank":
            continue
        norm = _normalize_history_url(h_url)
        if norm and norm in seen_urls:
            continue
        h_title = str(hist.get("title") or "").strip() or _extract_host(h_url) or h_url
        sc = _score_candidate(h_title, h_url, 160 - min(70, idx))
        if sc < 0:
            continue
        if norm:
            seen_urls.add(norm)
        candidates.append(
            {
                "kind": "history",
                "badge": "🕘 기록",
                "title": h_title,
                "url": h_url,
                "tab_id": -1,
                "score": sc,
            }
        )

    candidates.sort(key=lambda item: int(item.get("score", 0)), reverse=True)
    return candidates[:cap]


def _host_matches_domain_set(host: str, domain_set: frozenset[str]) -> bool:
    if not host:
        return False
    if host in domain_set:
        return True
    parts = host.split(".")
    for i in range(1, len(parts) - 1):
        suffix = ".".join(parts[i:])
        if suffix in domain_set:
            return True
    return False


def is_local_or_private_host(host: str) -> bool:
    if not host:
        return False
    h = host.lower()
    if h in {"localhost", "127.0.0.1", "::1"}:
        return True
    if h.startswith(("192.168.", "10.")):
        return True
    if h.startswith("172."):
        parts = h.split(".")
        if len(parts) >= 2 and parts[1].isdigit() and 16 <= int(parts[1]) <= 31:
            return True
    return False


def is_youtube_ad_request(url: str) -> bool:
    """Return True for YouTube first-party ad/tracking endpoints while preserving playback."""
    try:
        parsed = urlparse(str(url or ""))
    except Exception:
        return False
    host = (parsed.hostname or "").lower()
    if host not in YOUTUBE_HOSTS and not host.endswith(".youtube.com"):
        return False
    path_and_query = (parsed.path or "").lower()
    if parsed.query:
        path_and_query = f"{path_and_query}?{parsed.query.lower()}"
    return any(path_and_query.startswith(prefix) for prefix in YOUTUBE_AD_PATH_PREFIXES)


def is_blocked_resource(url: str, page_host: str = "") -> bool:
    """Return True if a sub-resource URL matches the lightweight ad/tracker list."""
    host = _extract_host(url)
    if not host or is_local_or_private_host(host):
        return False
    if is_youtube_ad_request(url):
        return True
    if page_host and host == page_host.lower():
        return False
    return _host_matches_domain_set(host, AD_TRACKER_DOMAINS)


def is_suspicious_redirect(
    target_url: str,
    current_url: str = "",
    *,
    is_user_initiated: bool = True,
) -> bool:
    """Detect malicious/ad-hijack automatic redirects while allowing normal browsing."""
    raw = str(target_url or "").strip()
    if not raw:
        return False
    try:
        parsed = urlparse(raw)
    except Exception:
        return False

    scheme = (parsed.scheme or "").lower()
    if scheme in DISALLOWED_REDIRECT_SCHEMES:
        return True

    if is_user_initiated:
        return False

    target_host = (parsed.hostname or "").lower()
    current_host = _extract_host(current_url)
    if not target_host or target_host == current_host:
        return False
    if is_local_or_private_host(target_host):
        return False

    # Block automatic non-user-initiated redirects to ad/hijack domains
    return _host_matches_domain_set(target_host, AD_TRACKER_DOMAINS)


def format_ram_mb(byte_count: int) -> str:
    mb = max(0, int(byte_count)) / (1024 * 1024)
    if mb >= 1024:
        return f"{mb / 1024:.1f}GB"
    return f"{int(round(mb))}MB"


def get_process_tree_ram_bytes() -> int:
    """Measure Working Set RAM of this process + child WebView2 processes on Windows."""
    if os.name != "nt":
        return 0
    try:
        kernel32 = ctypes.windll.kernel32
        psapi = ctypes.windll.psapi

        TH32CS_SNAPPROCESS = 0x00000002
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        PROCESS_VM_READ = 0x0010

        class PROCESSENTRY32W(ctypes.Structure):
            _fields_ = [
                ("dwSize", wintypes.DWORD),
                ("cntUsage", wintypes.DWORD),
                ("th32ProcessID", wintypes.DWORD),
                ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
                ("th32ModuleID", wintypes.DWORD),
                ("cntThreads", wintypes.DWORD),
                ("th32ParentProcessID", wintypes.DWORD),
                ("pcPriClassBase", wintypes.LONG),
                ("dwFlags", wintypes.DWORD),
                ("szExeFile", wintypes.WCHAR * 260),
            ]

        class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
            _fields_ = [
                ("cb", wintypes.DWORD),
                ("PageFaultCount", wintypes.DWORD),
                ("PeakWorkingSetSize", ctypes.c_size_t),
                ("WorkingSetSize", ctypes.c_size_t),
                ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                ("PagefileUsage", ctypes.c_size_t),
                ("PeakPagefileUsage", ctypes.c_size_t),
            ]

        snap = kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
        if snap == wintypes.HANDLE(-1).value:
            return 0

        children_map: dict[int, list[int]] = {}
        try:
            entry = PROCESSENTRY32W()
            entry.dwSize = ctypes.sizeof(PROCESSENTRY32W)
            ok = kernel32.Process32FirstW(snap, ctypes.byref(entry))
            while ok:
                children_map.setdefault(entry.th32ParentProcessID, []).append(
                    entry.th32ProcessID
                )
                ok = kernel32.Process32NextW(snap, ctypes.byref(entry))
        finally:
            kernel32.CloseHandle(snap)

        my_pid = os.getpid()
        tree_pids: set[int] = set()
        stack = [my_pid]
        while stack:
            pid = stack.pop()
            if pid in tree_pids:
                continue
            tree_pids.add(pid)
            stack.extend(children_map.get(pid, ()))

        total = 0
        pmc = PROCESS_MEMORY_COUNTERS()
        pmc.cb = ctypes.sizeof(PROCESS_MEMORY_COUNTERS)
        for pid in tree_pids:
            handle = kernel32.OpenProcess(
                PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, False, pid
            )
            if not handle:
                continue
            try:
                if psapi.GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb):
                    total += int(pmc.WorkingSetSize)
            finally:
                kernel32.CloseHandle(handle)
        return total
    except Exception:
        return 0


def _rgb_to_colorref(r: int, g: int, b: int) -> int:
    return ((int(b) & 0xFF) << 16) | ((int(g) & 0xFF) << 8) | (int(r) & 0xFF)


def _apply_windows_dark_titlebar(hwnd: int, dark: bool) -> None:
    if os.name != "nt" or not hwnd:
        return
    try:
        dwmapi = ctypes.windll.dwmapi
        hwnd_w = wintypes.HWND(hwnd)
        val = ctypes.c_int(1 if dark else 0)
        # DWMWA_USE_IMMERSIVE_DARK_MODE = 20 (Win10 2004+ / Win11)
        res = dwmapi.DwmSetWindowAttribute(
            hwnd_w, 20, ctypes.byref(val), ctypes.sizeof(val)
        )
        if res != 0:
            dwmapi.DwmSetWindowAttribute(
                hwnd_w, 19, ctypes.byref(val), ctypes.sizeof(val)
            )

        # Win11+ (Build 22000+): Set distinct slate-navy caption bar & crisp outer resize border
        # so the titlebar (- □ ✕ line) never disappears into black wallpapers or lower panels.
        if dark:
            border_ref = ctypes.c_uint32(_rgb_to_colorref(76, 110, 168))   # #4C6EA8 luminous steel-blue border
            caption_ref = ctypes.c_uint32(_rgb_to_colorref(26, 40, 70))    # #1A2846 distinct slate-indigo titlebar
            text_ref = ctypes.c_uint32(_rgb_to_colorref(241, 245, 249))    # #F1F5F9 crisp title text
        else:
            border_ref = ctypes.c_uint32(_rgb_to_colorref(148, 163, 184))  # #94A3B8 clean slate border
            caption_ref = ctypes.c_uint32(_rgb_to_colorref(220, 229, 242)) # #DCE5F2 soft distinct titlebar
            text_ref = ctypes.c_uint32(_rgb_to_colorref(15, 23, 42))       # #0F172A dark text

        # DWMWA_BORDER_COLOR = 34, DWMWA_CAPTION_COLOR = 35, DWMWA_TEXT_COLOR = 36
        dwmapi.DwmSetWindowAttribute(
            hwnd_w, 34, ctypes.byref(border_ref), ctypes.sizeof(border_ref)
        )
        dwmapi.DwmSetWindowAttribute(
            hwnd_w, 35, ctypes.byref(caption_ref), ctypes.sizeof(caption_ref)
        )
        dwmapi.DwmSetWindowAttribute(
            hwnd_w, 36, ctypes.byref(text_ref), ctypes.sizeof(text_ref)
        )
    except Exception:
        pass


def _enable_high_dpi() -> None:
    if os.name != "nt":
        return
    try:
        # DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
        ctypes.windll.user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    except Exception:
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(2)
        except Exception:
            pass


def _default_profile_dir() -> Path:
    base = os.environ.get("APPDATA") or str(Path.home())
    path = Path(base) / "GoodETC" / "BrowserProfile"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _default_downloads_dir() -> Path:
    dl = Path.home() / "Downloads"
    dl.mkdir(parents=True, exist_ok=True)
    return dl

# =========================================================================
# Native WinForms + WebView2 Multi-Tab Browser Host
# =========================================================================

THEMES: dict[str, dict[str, tuple[int, int, int]]] = {
    "dark": {
        "strip_bg": (12, 19, 36),
        "nav_bg": (19, 29, 52),
        "tab_active": (28, 44, 76),
        "tab_hover": (22, 35, 60),
        "tab_idle": (12, 19, 36),
        "border": (52, 72, 112),
        "top_edge": (76, 110, 168),
        "omni_bg": (11, 18, 34),
        "omni_border": (54, 74, 114),
        "text": (241, 245, 249),
        "text_muted": (148, 163, 184),
        "text_sleep": (100, 116, 139),
        "accent": (52, 211, 153),
        "accent_soft": (18, 58, 52),
        "incognito": (167, 139, 250),
        "danger": (239, 68, 68),
        "btn_hover": (32, 48, 80),
        "toast_bg": (15, 23, 42),
    },
    "light": {
        "strip_bg": (232, 238, 248),
        "nav_bg": (248, 250, 253),
        "tab_active": (255, 255, 255),
        "tab_hover": (240, 245, 252),
        "tab_idle": (232, 238, 248),
        "border": (198, 210, 228),
        "top_edge": (158, 176, 204),
        "omni_bg": (255, 255, 255),
        "omni_border": (203, 213, 225),
        "text": (15, 23, 42),
        "text_muted": (71, 85, 105),
        "text_sleep": (148, 163, 184),
        "accent": (16, 185, 129),
        "accent_soft": (219, 246, 236),
        "incognito": (124, 58, 237),
        "danger": (239, 68, 68),
        "btn_hover": (226, 234, 246),
        "toast_bg": (15, 23, 42),
    },
}


@dataclass
class BrowserTab:
    tab_id: int
    title: str
    url: str
    pinned: bool = False
    incognito: bool = False
    webview: Any = None
    core: Any = None
    ready: bool = False
    loading: bool = False
    suspended: bool = False
    muted: bool = False
    can_go_back: bool = False
    can_go_forward: bool = False
    last_active: float = field(default_factory=time.monotonic)
    rect_x: int = 0
    rect_w: int = 0
    close_x: int = 0
    media_items: list[dict[str, str]] = field(default_factory=list)
    force_dark: bool = False
    copy_unlocked: bool = False
    reveal_hidden_ui: bool = False
    auto_refresh_sec: int = 0
    next_refresh_at: float = 0.0
    dev_cdp_enabled: bool = False
    dev_rev: int = 0
    dev_requests: list[dict[str, Any]] = field(default_factory=list)
    dev_req_by_id: dict[str, dict[str, Any]] = field(default_factory=dict)
    dev_actions: list[dict[str, str]] = field(default_factory=list)
    dev_dom_findings: list[dict[str, Any]] = field(default_factory=list)
    dev_action_seq: int = 0
    dev_cur_action_id: str = "init"
    dev_cur_action_label: str = "초기 페이지 로드"
    dev_cur_action_ts: str = ""
    dev_ws_seq: int = 0
    dev_ws_connections: dict[str, dict[str, Any]] = field(default_factory=dict)
    dev_ws_frames: list[dict[str, Any]] = field(default_factory=list)
    user_blank_omnibox: bool = False
    omni_draft: str | None = None
    focus_webview_on_ready: bool = False
