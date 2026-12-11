"""Windows DPAPI encrypted local password vault and credential autofill bridge."""
from __future__ import annotations

import ctypes
import json
import os
import time
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urlparse

if os.name == "nt":
    import ctypes.wintypes as wintypes

try:
    from pylauncher.browser.navigation_adblock import _default_profile_dir, _extract_host
except ImportError:
    from browser.navigation_adblock import _default_profile_dir, _extract_host  # type: ignore

# =========================================================================
# Windows DPAPI Encrypted Local Password Vault (0 MB idle overhead)
# =========================================================================

if os.name == "nt":
    class _DATA_BLOB(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_byte))]
else:
    _DATA_BLOB = None  # type: ignore


def dpapi_encrypt(plaintext: bytes) -> bytes:
    """Encrypt bytes bound to the current Windows user account via DPAPI."""
    if os.name != "nt" or not plaintext:
        return plaintext
    buf = ctypes.create_string_buffer(plaintext, len(plaintext))
    in_blob = _DATA_BLOB(len(plaintext), ctypes.cast(buf, ctypes.POINTER(ctypes.c_byte)))
    out_blob = _DATA_BLOB()
    ok = ctypes.windll.crypt32.CryptProtectData(
        ctypes.byref(in_blob),
        "GoodETC_Vault",
        None,
        None,
        None,
        0x01,  # CRYPTPROTECT_UI_FORBIDDEN
        ctypes.byref(out_blob),
    )
    if not ok:
        raise OSError("CryptProtectData failed")
    try:
        return ctypes.string_at(out_blob.pbData, out_blob.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out_blob.pbData)


def dpapi_decrypt(blob: bytes) -> bytes:
    """Decrypt bytes previously protected by dpapi_encrypt."""
    if os.name != "nt" or not blob:
        return blob
    buf = ctypes.create_string_buffer(blob, len(blob))
    in_blob = _DATA_BLOB(len(blob), ctypes.cast(buf, ctypes.POINTER(ctypes.c_byte)))
    out_blob = _DATA_BLOB()
    ok = ctypes.windll.crypt32.CryptUnprotectData(
        ctypes.byref(in_blob),
        None,
        None,
        None,
        None,
        0x01,  # CRYPTPROTECT_UI_FORBIDDEN
        ctypes.byref(out_blob),
    )
    if not ok:
        raise OSError("CryptUnprotectData failed")
    try:
        return ctypes.string_at(out_blob.pbData, out_blob.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out_blob.pbData)


def normalize_credential_origin(url: str) -> str:
    try:
        p = urlparse((url or "").strip())
        if p.scheme in ("http", "https") and p.netloc:
            return f"{p.scheme.lower()}://{p.netloc.lower()}"
    except Exception:
        pass
    return ""


def classify_credential_change(
    entries: list[dict[str, Any]],
    origin: str,
    username: str,
    password: str,
) -> str:
    """Classify a submitted login as 'new', 'updated' (password changed), or 'unchanged'."""
    norm_origin = normalize_credential_origin(origin)
    norm_user = (username or "").strip()
    if not norm_origin or not norm_user or not password:
        return "unchanged"
    for item in entries:
        if (
            str(item.get("origin") or "").lower() == norm_origin
            and str(item.get("username") or "").strip() == norm_user
        ):
            if str(item.get("password") or "") == password:
                return "unchanged"
            return "updated"
    return "new"


def upsert_credential(
    entries: list[dict[str, Any]],
    origin: str,
    username: str,
    password: str,
) -> list[dict[str, Any]]:
    """Insert or update a saved credential entry for (origin, username)."""
    norm_origin = normalize_credential_origin(origin)
    norm_user = (username or "").strip()
    if not norm_origin or not norm_user or not password:
        return list(entries)
    now_ts = int(time.time())
    updated_list: list[dict[str, Any]] = []
    replaced = False
    for item in entries:
        if (
            str(item.get("origin") or "").lower() == norm_origin
            and str(item.get("username") or "").strip() == norm_user
        ):
            updated_list.append(
                {
                    "origin": norm_origin,
                    "host": _extract_host(norm_origin),
                    "username": norm_user,
                    "password": password,
                    "updated_at": now_ts,
                }
            )
            replaced = True
        else:
            updated_list.append(dict(item))
    if not replaced:
        updated_list.append(
            {
                "origin": norm_origin,
                "host": _extract_host(norm_origin),
                "username": norm_user,
                "password": password,
                "updated_at": now_ts,
            }
        )
    return updated_list


class PasswordVault:
    """DPAPI-encrypted local credential store."""

    def __init__(self, path: Optional[Path] = None) -> None:
        self._path = path or (_default_profile_dir().parent / "vault.dpapi")
        self._entries: list[dict[str, Any]] = self._load()

    def _load(self) -> list[dict[str, Any]]:
        try:
            if not self._path.is_file():
                return []
            raw = self._path.read_bytes()
            if not raw:
                return []
            plain = dpapi_decrypt(raw)
            data = json.loads(plain.decode("utf-8"))
            return data if isinstance(data, list) else []
        except Exception:
            return []

    def _save(self) -> None:
        try:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            payload = json.dumps(self._entries, ensure_ascii=False).encode("utf-8")
            self._path.write_bytes(dpapi_encrypt(payload))
        except Exception:
            pass

    def all_entries(self) -> list[dict[str, Any]]:
        return [dict(e) for e in self._entries]

    def find_for_origin(self, url: str) -> list[dict[str, Any]]:
        norm = normalize_credential_origin(url)
        if not norm:
            return []
        matches = [
            dict(e)
            for e in self._entries
            if str(e.get("origin") or "").lower() == norm
        ]
        matches.sort(key=lambda x: int(x.get("updated_at") or 0), reverse=True)
        return matches

    def classify(self, origin: str, username: str, password: str) -> str:
        return classify_credential_change(self._entries, origin, username, password)

    def save_credential(self, origin: str, username: str, password: str) -> None:
        self._entries = upsert_credential(self._entries, origin, username, password)
        self._save()

    def delete_credential(self, origin: str, username: str) -> None:
        norm = normalize_credential_origin(origin)
        norm_user = (username or "").strip()
        self._entries = [
            e
            for e in self._entries
            if not (
                str(e.get("origin") or "").lower() == norm
                and str(e.get("username") or "").strip() == norm_user
            )
        ]
        self._save()

    def clear_all(self) -> None:
        self._entries = []
        self._save()


PASSWORD_BRIDGE_JS = r"""
(() => {
  if (window.__GOOD_ETC_PW_BRIDGE__) return;
  window.__GOOD_ETC_PW_BRIDGE__ = true;

  function isVisible(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const style = window.getComputedStyle(el);
    if (!style || style.display === 'none' || style.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4;
  }

  function findUsernameInput(pwInput) {
    const scope = pwInput.form || pwInput.closest('form') || document;
    const candidates = Array.from(scope.querySelectorAll(
      'input[type="text"], input[type="email"], input[type="tel"], input:not([type])'
    )).filter(isVisible);
    let best = null;
    for (const el of candidates) {
      if (el === pwInput) break;
      const hint = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.autocomplete || '') + ' ' + (el.placeholder || '')).toLowerCase();
      if (/(user|id|login|email|mail|account|member|아이디|이메일|사번)/.test(hint)) {
        best = el;
      } else if (!best) {
        best = el;
      }
    }
    return best;
  }

  function reportCredentials(scopeEl) {
    try {
      const root = scopeEl || document;
      const pwInputs = Array.from(root.querySelectorAll('input[type="password"]')).filter(
        (el) => el && el.value && el.value.length >= 1
      );
      if (!pwInputs.length) return;
      const pwInput = pwInputs[pwInputs.length - 1];
      const userInput = findUsernameInput(pwInput);
      const username = userInput ? String(userInput.value || '').trim() : '';
      const password = String(pwInput.value || '');
      if (!username || !password) return;
      if (window.chrome && window.chrome.webview && window.chrome.webview.postMessage) {
        window.chrome.webview.postMessage(JSON.stringify({
          type: 'goodetc:cred-submit',
          origin: window.location.origin,
          username,
          password,
        }));
      }
    } catch (_e) {}
  }

  document.addEventListener('submit', (ev) => {
    reportCredentials(ev.target);
  }, true);

  document.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest && ev.target.closest('button, input[type="submit"], a[role="button"]');
    if (!btn) return;
    const form = btn.form || btn.closest('form') || document;
    if (form && form.querySelector('input[type="password"]')) {
      setTimeout(() => reportCredentials(form), 20);
    }
  }, true);

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target && ev.target.type === 'password') {
      reportCredentials(ev.target.form || document);
    }
  }, true);

  function setNativeValue(el, value) {
    const proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
    if (proto && proto.set) {
      proto.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  window.__goodEtcFillCred = function(username, password) {
    const pwInputs = Array.from(document.querySelectorAll('input[type="password"]')).filter(isVisible);
    if (!pwInputs.length) return false;
    const pwInput = pwInputs[0];
    const userInput = findUsernameInput(pwInput);
    if (userInput && (!userInput.value || userInput.value === username)) {
      setNativeValue(userInput, username);
    }
    if (pwInput && !pwInput.value) {
      setNativeValue(pwInput, password);
    }
    return true;
  };
})();
"""
