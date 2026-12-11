"""HTTP connection router, static/Range file serving, and local JSON APIs."""

from __future__ import annotations

import asyncio
import ipaddress
import json
import mimetypes
import re
import shutil
import time
import uuid
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse
from urllib import error as urllib_error
from urllib import request as urllib_request

try:
    from game.backend.constants import (
        HTTP_PROXY_REQUEST_LIMIT,
        HTTP_PROXY_RESPONSE_LIMIT,
        HTTP_PROXY_TIMEOUT,
        LAN_DISCOVERY_PORT,
        LOCAL_STORAGE_LIMIT,
        RPG_SAVE_LIMIT,
        STATIC_MIME_TYPES,
    )
except ImportError:
    from backend.constants import (  # type: ignore
        HTTP_PROXY_REQUEST_LIMIT,
        HTTP_PROXY_RESPONSE_LIMIT,
        HTTP_PROXY_TIMEOUT,
        LAN_DISCOVERY_PORT,
        LOCAL_STORAGE_LIMIT,
        RPG_SAVE_LIMIT,
        STATIC_MIME_TYPES,
    )

try:
    from game.backend.lan_discovery import discover_local_ipv4_interfaces, get_primary_lan_ip
except ImportError:
    from backend.lan_discovery import discover_local_ipv4_interfaces, get_primary_lan_ip  # type: ignore


class HttpStorageApiMixin:
    async def handle_connection(
        self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter
    ) -> None:
        try:
            request = await reader.readuntil(b"\r\n\r\n")
        except asyncio.IncompleteReadError:
            writer.close()
            await writer.wait_closed()
            return

        request_line, headers = self.parse_headers(request)
        if not request_line:
            writer.close()
            await writer.wait_closed()
            return

        method, path, _ = request_line
        if headers.get("upgrade", "").lower() == "websocket":
            parsed = urlparse(path)
            if parsed.path == "/fortress":
                await self.handle_fortress_websocket(reader, writer, headers, parsed.query)
            elif parsed.path == "/defense":
                await self.handle_defense_websocket(reader, writer, headers, parsed.query)
            elif parsed.path == "/party":
                await self.handle_party_websocket(reader, writer, headers, parsed.query)
            elif parsed.path == "/hub":
                await self.handle_hub_websocket(reader, writer, headers)
            else:
                await self.handle_websocket(reader, writer, headers, parsed.query)
            return

        parsed = urlparse(path)
        if parsed.path == "/api/storage":
            if not self._is_authorized_local_api_request(
                writer, headers, allow_docker_local_proxy=True
            ):
                await self.write_json_response(
                    writer,
                    403,
                    {
                        "ok": False,
                        "message": "로컬 스토리지 API는 호스트 PC의 로컬 브라우저에서만 접근할 수 있습니다.",
                    },
                )
                return
            body = b""
            if method.upper() in {"POST", "PUT"}:
                ctype = headers.get("content-type", "").lower()
                if ctype and "application/json" not in ctype:
                    await self.write_json_response(
                        writer,
                        415,
                        {"ok": False, "message": "Content-Type must be application/json."},
                    )
                    return
                try:
                    length = int(headers.get("content-length", "0") or "0")
                except ValueError:
                    length = 0
                if length > LOCAL_STORAGE_LIMIT:
                    await self.write_json_response(
                        writer,
                        413,
                        {"ok": False, "message": "Storage payload is too large."},
                    )
                    return
                if length:
                    body = await reader.readexactly(length)
            await self.handle_local_storage_api(writer, method, body, parsed.query)
            return

        if parsed.path == "/api/http-request":
            if not self._is_authorized_local_api_request(
                writer, headers, allow_docker_local_proxy=False
            ):
                await self.write_json_response(
                    writer,
                    403,
                    {
                        "ok": False,
                        "proxy": True,
                        "message": "API 프록시는 이 PC의 로컬 브라우저에서만 사용할 수 있습니다.",
                    },
                )
                return
            if method.upper() != "POST":
                await self.write_json_response(
                    writer,
                    405,
                    {
                        "ok": False,
                        "proxy": True,
                        "message": "API 프록시는 POST 요청만 받습니다.",
                    },
                )
                return
            if "application/json" not in headers.get("content-type", "").lower():
                await self.write_json_response(
                    writer,
                    415,
                    {
                        "ok": False,
                        "proxy": True,
                        "message": "API 프록시는 application/json 요청만 허용합니다.",
                    },
                )
                return
            try:
                length = int(headers.get("content-length", "0") or "0")
            except ValueError:
                length = 0
            if length < 1 or length > HTTP_PROXY_REQUEST_LIMIT:
                await self.write_json_response(
                    writer,
                    413,
                    {
                        "ok": False,
                        "proxy": True,
                        "message": "프록시 요청 데이터가 없거나 너무 큽니다.",
                    },
                )
                return
            body = await reader.readexactly(length)
            await self.handle_http_request_api(writer, body)
            return
        if parsed.path in {"/api/lan/peers", "/api/lan/probe", "/api/lan/interface"}:
            if method.upper() == "OPTIONS":
                await self.write_response(
                    writer,
                    204,
                    b"",
                    "text/plain",
                    extra_headers=[
                        "Access-Control-Allow-Origin: *",
                        "Access-Control-Allow-Methods: GET, POST, OPTIONS",
                        "Access-Control-Allow-Headers: Content-Type",
                    ],
                )
                return
            body = b""
            if method.upper() in {"POST", "PUT"}:
                try:
                    length = int(headers.get("content-length", "0") or "0")
                except ValueError:
                    length = 0
                if length > 65536:
                    await self.write_json_response(
                        writer, 413, {"ok": False, "message": "Payload too large."}
                    )
                    return
                if length:
                    body = await reader.readexactly(length)
            await self.handle_lan_discovery_api(writer, method, parsed.path, body)
            return

        if parsed.path == "/api/rpg/save":
            if not self._is_authorized_local_api_request(
                writer, headers, allow_docker_local_proxy=True
            ):
                await self.write_json_response(
                    writer,
                    403,
                    {"ok": False, "message": "RPG 서버 저장 API는 호스트 로컬 브라우저에서만 사용할 수 있습니다."},
                )
                return
            body = b""
            if method.upper() in {"POST", "PUT"}:
                try:
                    length = int(headers.get("content-length", "0") or "0")
                except ValueError:
                    length = 0
                if length > RPG_SAVE_LIMIT:
                    await self.write_json_response(
                        writer,
                        413,
                        {"ok": False, "message": "저장 데이터가 너무 큽니다."},
                    )
                    return
                if length:
                    body = await reader.readexactly(length)
            await self.handle_rpg_save_api(writer, method, body)
            return

        await self.serve_static(writer, method, path, headers)

    @staticmethod
    def _is_loopback_hostname(raw_host: str) -> bool:
        h = (raw_host or "").strip().lower()
        if not h:
            return False
        if h.startswith("[") and "]" in h:
            h = h[1 : h.index("]")]
        elif h.count(":") == 1:
            h = h.split(":", 1)[0]
        return h in {"127.0.0.1", "localhost", "::1", "::ffff:127.0.0.1"}

    @classmethod
    def _is_authorized_local_api_request(
        cls,
        writer: asyncio.StreamWriter,
        headers: dict[str, str],
        *,
        allow_docker_local_proxy: bool = False,
    ) -> bool:
        peer_info = writer.get_extra_info("peername")
        peer_host = str(peer_info[0]).lower() if peer_info else ""
        is_direct_loopback = peer_host in {"127.0.0.1", "::1", "::ffff:127.0.0.1"}

        is_docker_local = False
        if not is_direct_loopback and allow_docker_local_proxy:
            host_hdr = headers.get("host", "")
            real_ip = (
                headers.get("x-real-ip")
                or headers.get("x-forwarded-for", "").split(",")[0]
            ).strip()
            try:
                peer_ip = ipaddress.ip_address(peer_host.replace("::ffff:", ""))
                client_ip = ipaddress.ip_address(real_ip.replace("::ffff:", "")) if real_ip else None
                if (
                    cls._is_loopback_hostname(host_hdr)
                    and (peer_ip.is_loopback or peer_ip in ipaddress.ip_network("172.16.0.0/12"))
                    and client_ip is not None
                    and (client_ip.is_loopback or client_ip in ipaddress.ip_network("172.16.0.0/12"))
                ):
                    is_docker_local = True
            except ValueError:
                is_docker_local = False

        if not (is_direct_loopback or is_docker_local):
            return False

        # Validate Origin header against cross-site browser CSRF/SSRF
        origin = (headers.get("origin") or "").strip()
        if origin and origin.lower() != "null":
            try:
                parsed_origin = urlparse(origin)
                if not cls._is_loopback_hostname(parsed_origin.hostname or ""):
                    return False
            except Exception:
                return False

        # Validate Host header if present so DNS-rebinding to 127.0.0.1 is rejected
        host_header = (headers.get("host") or "").strip()
        if host_header and not cls._is_loopback_hostname(host_header):
            return False

        return True

    def parse_headers(self, request: bytes) -> tuple[tuple[str, str, str] | None, dict[str, str]]:
        text = request.decode("iso-8859-1", "replace")
        lines = text.split("\r\n")
        parts = lines[0].split()
        if len(parts) != 3:
            return None, {}
        headers: dict[str, str] = {}
        for line in lines[1:]:
            if ":" in line:
                key, value = line.split(":", 1)
                headers[key.strip().lower()] = value.strip()
        return (parts[0], parts[1], parts[2]), headers

    async def handle_http_request_api(
        self, writer: asyncio.StreamWriter, body: bytes
    ) -> None:
        try:
            payload = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            await self.write_json_response(
                writer,
                400,
                {"ok": False, "proxy": True, "message": "프록시 요청 JSON이 올바르지 않습니다."},
            )
            return
        if not isinstance(payload, dict):
            await self.write_json_response(
                writer,
                400,
                {"ok": False, "proxy": True, "message": "프록시 요청은 객체여야 합니다."},
            )
            return
        try:
            result = await asyncio.to_thread(self.perform_http_request, payload)
        except ValueError as exc:
            await self.write_json_response(
                writer, 400, {"ok": False, "proxy": True, "message": str(exc)}
            )
            return
        except (urllib_error.URLError, TimeoutError, OSError) as exc:
            reason = getattr(exc, "reason", exc)
            await self.write_json_response(
                writer,
                502,
                {
                    "ok": False,
                    "proxy": True,
                    "message": f"대상 API 연결 실패: {reason}",
                },
            )
            return
        await self.write_json_response(writer, 200, result)

    @staticmethod
    def perform_http_request(payload: dict[str, Any]) -> dict[str, Any]:
        target_url = str(payload.get("url") or "").strip()
        parsed = urlparse(target_url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("대상 URL은 http:// 또는 https:// 형식이어야 합니다.")
        if (
            parsed.hostname.lower() in {"127.0.0.1", "localhost", "::1"}
            and parsed.path == "/api/http-request"
        ):
            raise ValueError("API 프록시 Endpoint 자체를 다시 호출할 수 없습니다.")

        method = str(payload.get("method") or "GET").upper()
        if method not in {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}:
            raise ValueError("지원하지 않는 HTTP 메서드입니다.")
        request_headers = payload.get("headers") or {}
        if not isinstance(request_headers, dict) or len(request_headers) > 50:
            raise ValueError("요청 Header 형식이 올바르지 않습니다.")
        blocked_headers = {
            "host",
            "content-length",
            "connection",
            "transfer-encoding",
            "accept-encoding",
        }
        clean_headers: dict[str, str] = {}
        for raw_name, raw_value in request_headers.items():
            name = str(raw_name).strip()
            value = str(raw_value).strip()
            if (
                not name
                or name.lower() in blocked_headers
                or "\r" in name
                or "\n" in name
                or "\r" in value
                or "\n" in value
            ):
                continue
            clean_headers[name] = value
        if not any(name.lower() == "user-agent" for name in clean_headers):
            clean_headers["User-Agent"] = "GoodETC-API-Tester/1.0"
        clean_headers["Accept-Encoding"] = "gzip, deflate"

        request_body = str(payload.get("body") or "")
        request_data = (
            None
            if method in {"GET", "HEAD", "OPTIONS"}
            else request_body.encode("utf-8")
        )
        if request_data and len(request_data) > HTTP_PROXY_REQUEST_LIMIT:
            raise ValueError("대상 API로 보낼 Body는 1MB 이하여야 합니다.")
        try:
            timeout = min(
                HTTP_PROXY_TIMEOUT,
                max(1, int(payload.get("timeout") or HTTP_PROXY_TIMEOUT)),
            )
        except (TypeError, ValueError):
            timeout = HTTP_PROXY_TIMEOUT

        outgoing = urllib_request.Request(
            target_url,
            data=request_data,
            headers=clean_headers,
            method=method,
        )
        started = time.perf_counter()
        try:
            response = urllib_request.urlopen(outgoing, timeout=timeout)
        except urllib_error.HTTPError as exc:
            response = exc
        with response:
            response_body = response.read(HTTP_PROXY_RESPONSE_LIMIT + 1)
            elapsed_ms = round((time.perf_counter() - started) * 1000)
            content_encoding = str(response.headers.get("Content-Encoding") or "").lower()
            if response_body and "gzip" in content_encoding:
                try:
                    import gzip

                    response_body = gzip.decompress(response_body)
                except Exception:
                    pass
            elif response_body and "deflate" in content_encoding:
                try:
                    import zlib

                    try:
                        response_body = zlib.decompress(response_body)
                    except zlib.error:
                        response_body = zlib.decompress(response_body, -zlib.MAX_WBITS)
                except Exception:
                    pass
            response_size = len(response_body)
            truncated = len(response_body) > HTTP_PROXY_RESPONSE_LIMIT
            if truncated:
                response_body = response_body[:HTTP_PROXY_RESPONSE_LIMIT]
            response_headers: dict[str, str] = {}
            for name, value in response.headers.items():
                response_headers[name] = (
                    f"{response_headers[name]}, {value}"
                    if name in response_headers
                    else value
                )
            content_type = response.headers.get("Content-Type", "")
            textual = any(
                marker in content_type.lower()
                for marker in (
                    "json",
                    "text",
                    "xml",
                    "html",
                    "javascript",
                    "x-www-form-urlencoded",
                )
            )
            if textual:
                charset = response.headers.get_content_charset() or "utf-8"
                try:
                    response_text = response_body.decode(charset, "replace")
                except LookupError:
                    response_text = response_body.decode("utf-8", "replace")
            else:
                response_text = ""
            status = int(getattr(response, "status", response.getcode()) or 0)
            reason = str(getattr(response, "reason", "") or "")
            return {
                "ok": True,
                "proxy": True,
                "status": status,
                "reason": reason,
                "elapsedMs": elapsed_ms,
                "size": response_size,
                "url": response.geturl(),
                "headers": response_headers,
                "body": response_text,
                "binary": not textual,
                "truncated": truncated,
            }

    async def serve_static(
        self,
        writer: asyncio.StreamWriter,
        method: str,
        request_path: str,
        headers: dict[str, str] | None = None,
    ) -> None:
        parsed = urlparse(request_path)
        path = unquote(parsed.path)
        if path == "/health":
            cors_headers = [
                "Access-Control-Allow-Origin: *",
                "Access-Control-Allow-Methods: GET, HEAD, OPTIONS",
                "Access-Control-Allow-Headers: Content-Type, Accept",
            ]
            if method.upper() == "OPTIONS":
                await self.write_response(
                    writer,
                    204,
                    b"",
                    "text/plain",
                    extra_headers=cors_headers,
                )
                return
            lan_ip = (
                self.lan_discovery.primary_ip()
                if self.lan_discovery
                else get_primary_lan_ip(self.preferred_lan_ip)
            )
            drop_rooms = sum(
                1 for room in self.hub_rooms.values() if room.feature == "drop"
            )
            payload = json.dumps(
                {
                    "ok": True,
                    "service": "probe",
                    "nodeId": self.node_id,
                    "hostName": self.host_name,
                    "lanIp": lan_ip,
                    "port": self.listen_port,
                    "startedAt": round(self.started_at, 3),
                    "rooms": len(self.hub_rooms),
                    "dropRooms": drop_rooms,
                    "gameRooms": max(0, len(self.hub_rooms) - drop_rooms),
                    "clients": len(self.hub_clients),
                },
                ensure_ascii=False,
            ).encode("utf-8")
            await self.write_response(
                writer,
                200,
                b"" if method.upper() == "HEAD" else payload,
                "application/json; charset=utf-8",
                extra_headers=cors_headers,
            )
            return
        if path == "/home.html":
            location = "/index.html" + (f"?{parsed.query}" if parsed.query else "")
            await self.write_response(
                writer,
                302,
                b"",
                "text/plain",
                extra_headers=[f"Location: {location}"],
            )
            return
        file_path = self.resolve_static_path(path)
        if not file_path:
            await self.write_response(writer, 403, b"Forbidden", "text/plain")
            return
        if not file_path.is_file():
            await self.write_response(writer, 404, b"Not found", "text/plain")
            return

        file_size = file_path.stat().st_size
        content_type = (
            STATIC_MIME_TYPES.get(file_path.suffix.lower())
            or mimetypes.guess_type(file_path.name)[0]
            or "application/octet-stream"
        )
        is_ss_asset = (
            path.startswith("/screensaver/papertrails/")
            or path.startswith("/screensaver/boiler-room/")
            or path.startswith("/screensaver/bgm/")
        ) and file_path.suffix.lower() in {
            ".glb",
            ".rad",
            ".bin",
            ".png",
            ".jpg",
            ".jpeg",
            ".webp",
            ".mp3",
            ".ogg",
            ".wav",
            ".js",
            ".css",
            ".svg",
            ".json",
        }
        cache_control = (
            "public, max-age=86400"
            if is_ss_asset
            else "public, max-age=3600"
            if "v=" in parsed.query and file_path.suffix.lower() in {".js", ".css"}
            else "no-store"
        )
        req_headers = headers or {}
        range_header = str(req_headers.get("range") or "").strip()
        is_head = method.upper() == "HEAD"

        if range_header.lower().startswith("bytes=") and file_size > 0:
            spec = range_header[6:].split(",", 1)[0].strip()
            m_range = re.match(r"^(\d*)-(\d*)$", spec)
            if m_range and (m_range.group(1) or m_range.group(2)):
                start_s, end_s = m_range.group(1), m_range.group(2)
                if start_s and end_s:
                    start, end = int(start_s), min(int(end_s), file_size - 1)
                elif start_s:
                    start, end = int(start_s), file_size - 1
                else:
                    suffix_len = int(end_s)
                    start = max(0, file_size - suffix_len)
                    end = file_size - 1
                if start >= file_size or start > end:
                    await self.write_response(
                        writer,
                        416,
                        b"",
                        "text/plain",
                        extra_headers=[f"Content-Range: bytes */{file_size}"],
                    )
                    return
                chunk_len = end - start + 1
                if is_head:
                    chunk_body = b""
                else:
                    with file_path.open("rb") as fh:
                        fh.seek(start)
                        chunk_body = fh.read(chunk_len)
                await self.write_response(
                    writer,
                    206,
                    chunk_body,
                    content_type,
                    cache_control=cache_control,
                    content_length=chunk_len,
                    extra_headers=[
                        "Accept-Ranges: bytes",
                        f"Content-Range: bytes {start}-{end}/{file_size}",
                    ],
                )
                return

        body = b"" if is_head else file_path.read_bytes()
        await self.write_response(
            writer,
            200,
            body,
            content_type,
            cache_control=cache_control,
            content_length=file_size,
            extra_headers=["Accept-Ranges: bytes"],
        )

    async def handle_lan_discovery_api(
        self,
        writer: asyncio.StreamWriter,
        method: str,
        path: str,
        body: bytes,
    ) -> None:
        verb = method.upper()
        if not self.lan_discovery:
            interfaces = discover_local_ipv4_interfaces()
            primary = get_primary_lan_ip(self.preferred_lan_ip)
            drop_rooms = sum(
                1 for room in self.hub_rooms.values() if room.feature == "drop"
            )
            self_info = {
                "nodeId": self.node_id,
                "hostName": self.host_name,
                "ip": primary,
                "ips": [item["ip"] for item in interfaces],
                "port": self.listen_port,
                "startedAt": round(self.started_at, 3),
                "rooms": len(self.hub_rooms),
                "dropRooms": drop_rooms,
                "gameRooms": max(0, len(self.hub_rooms) - drop_rooms),
                "clients": len(self.hub_clients),
                "isSelf": True,
            }
            payload = {
                "ok": True,
                "discoveryActive": False,
                "discoveryError": "inactive",
                "udpPort": LAN_DISCOVERY_PORT,
                "self": self_info,
                "interfaces": interfaces,
                "peers": [],
                "recommendedHub": {
                    "nodeId": self_info["nodeId"],
                    "hostName": self_info["hostName"],
                    "ip": self_info["ip"],
                    "port": self_info["port"],
                    "rooms": self_info["rooms"],
                    "clients": self_info["clients"],
                    "isSelf": True,
                },
            }
            await self.write_response(
                writer,
                200,
                json.dumps(payload, ensure_ascii=False).encode("utf-8"),
                "application/json; charset=utf-8",
                extra_headers=["Access-Control-Allow-Origin: *"],
            )
            return

        if path == "/api/lan/probe" and verb == "POST":
            self.lan_discovery.get_interfaces(force=True)
            self.lan_discovery.send_broadcast("probe")
            self.lan_discovery.send_broadcast("beacon")
            await asyncio.sleep(0.32)
            snapshot = self.lan_discovery.get_snapshot(force_ifaces=False)
        elif path == "/api/lan/interface" and verb == "POST":
            try:
                req = json.loads(body.decode("utf-8")) if body else {}
            except (UnicodeDecodeError, json.JSONDecodeError):
                req = {}
            chosen_ip = str(req.get("ip") or "").strip() if isinstance(req, dict) else ""
            if chosen_ip:
                self.preferred_lan_ip = chosen_ip
            else:
                self.preferred_lan_ip = ""
            self.lan_discovery.get_interfaces(force=True)
            self.lan_discovery.send_broadcast("beacon")
            snapshot = self.lan_discovery.get_snapshot(force_ifaces=False)
        else:
            snapshot = self.lan_discovery.get_snapshot(force_ifaces=False)

        await self.write_response(
            writer,
            200,
            b"" if verb == "HEAD" else json.dumps(snapshot, ensure_ascii=False).encode("utf-8"),
            "application/json; charset=utf-8",
            extra_headers=["Access-Control-Allow-Origin: *"],
        )

    @staticmethod
    def _backup_file_path(path: Path) -> Path:
        return path.with_name(f"{path.name}.bak")

    @classmethod
    def _read_json_dict_with_backup(cls, path: Path) -> tuple[dict[str, Any] | None, bool]:
        if path.is_file():
            try:
                payload = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(payload, dict):
                    return payload, False
            except (OSError, UnicodeDecodeError, json.JSONDecodeError):
                pass

        bak_path = cls._backup_file_path(path)
        if bak_path.is_file():
            try:
                recovered = json.loads(bak_path.read_text(encoding="utf-8"))
                if isinstance(recovered, dict):
                    try:
                        cls._atomic_write_json_dict(path, recovered, update_backup=False)
                    except OSError:
                        pass
                    return recovered, True
            except (OSError, UnicodeDecodeError, json.JSONDecodeError):
                pass
        return None, False

    @classmethod
    def _atomic_write_json_dict(
        cls,
        path: Path,
        payload: dict[str, Any],
        *,
        update_backup: bool = True,
    ) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        tmp_path = path.with_name(f".{path.name}.{uuid.uuid4().hex[:10]}.tmp")
        try:
            tmp_path.write_text(serialized, encoding="utf-8")
            if update_backup and path.is_file():
                try:
                    existing = json.loads(path.read_text(encoding="utf-8"))
                    if isinstance(existing, dict):
                        shutil.copy2(path, cls._backup_file_path(path))
                except (OSError, UnicodeDecodeError, json.JSONDecodeError):
                    pass
            tmp_path.replace(path)
        except BaseException:
            try:
                if tmp_path.exists():
                    tmp_path.unlink()
            except OSError:
                pass
            raise

    async def handle_rpg_save_api(
        self, writer: asyncio.StreamWriter, method: str, body: bytes
    ) -> None:
        verb = method.upper()
        if verb not in {"GET", "HEAD", "DELETE", "POST", "PUT"}:
            await self.write_json_response(
                writer,
                405,
                {"ok": False, "message": "지원하지 않는 저장 요청입니다."},
            )
            return

        if verb in {"POST", "PUT"}:
            try:
                payload = json.loads(body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                await self.write_json_response(
                    writer,
                    400,
                    {"ok": False, "message": "저장 데이터 형식이 올바르지 않습니다."},
                )
                return
            if not isinstance(payload, dict):
                await self.write_json_response(
                    writer,
                    400,
                    {"ok": False, "message": "저장 데이터는 객체여야 합니다."},
                )
                return
        else:
            payload = None

        async with self.rpg_save_lock:
            if verb in {"GET", "HEAD"}:
                saved_payload, recovered = self._read_json_dict_with_backup(
                    self.rpg_save_path
                )
                resp: dict[str, Any] = {
                    "ok": True,
                    "save": saved_payload,
                    "path": self.rpg_save_path.name,
                }
                if recovered:
                    resp["recoveredFromBackup"] = True
                await self.write_json_response(writer, 200, resp)
                return

            if verb == "DELETE":
                try:
                    for target in (
                        self.rpg_save_path,
                        self._backup_file_path(self.rpg_save_path),
                    ):
                        if target.exists():
                            target.unlink()
                except OSError as exc:
                    await self.write_json_response(
                        writer, 500, {"ok": False, "message": str(exc)}
                    )
                    return
                await self.write_json_response(
                    writer, 200, {"ok": True, "deleted": True}
                )
                return

            try:
                assert isinstance(payload, dict)
                self._atomic_write_json_dict(self.rpg_save_path, payload)
            except OSError as exc:
                await self.write_json_response(
                    writer, 500, {"ok": False, "message": str(exc)}
                )
                return

        await self.write_json_response(
            writer,
            200,
            {"ok": True, "path": self.rpg_save_path.name},
        )

    def read_local_storage_items(self) -> dict[str, str]:
        payload, _ = self._read_json_dict_with_backup(self.local_storage_path)
        if not isinstance(payload, dict):
            return {}
        return {
            str(key): str(value)
            for key, value in payload.items()
            if value is not None
        }

    def write_local_storage_items(self, items: dict[str, str]) -> None:
        clean = {
            str(key): str(value)
            for key, value in items.items()
            if value is not None
        }
        self._atomic_write_json_dict(self.local_storage_path, clean)

    async def handle_local_storage_api(
        self,
        writer: asyncio.StreamWriter,
        method: str,
        body: bytes,
        query: str = "",
    ) -> None:
        verb = method.upper()
        if verb in {"GET", "HEAD"}:
            async with self.local_storage_lock:
                items = self.read_local_storage_items()
            await self.write_json_response(
                writer,
                200,
                {
                    "ok": True,
                    "items": items,
                    "path": self.local_storage_path.name,
                },
            )
            return

        if verb not in {"DELETE", "POST", "PUT"}:
            await self.write_json_response(
                writer,
                405,
                {"ok": False, "message": "Unsupported storage request."},
            )
            return

        parsed_payload: dict[str, Any] | None = None
        if verb in {"POST", "PUT"}:
            try:
                raw_obj = json.loads(body.decode("utf-8") if body else "{}")
            except (UnicodeDecodeError, json.JSONDecodeError):
                await self.write_json_response(
                    writer,
                    400,
                    {"ok": False, "message": "Invalid storage payload."},
                )
                return
            if not isinstance(raw_obj, dict):
                await self.write_json_response(
                    writer,
                    400,
                    {"ok": False, "message": "Storage payload must be an object."},
                )
                return
            parsed_payload = raw_obj

        try:
            async with self.local_storage_lock:
                items = self.read_local_storage_items()
                if verb == "DELETE":
                    key = parse_qs(query).get("key", [""])[0]
                    if not key:
                        await self.write_json_response(
                            writer,
                            400,
                            {"ok": False, "message": "Missing storage key."},
                        )
                        return
                    items.pop(key, None)
                    self.write_local_storage_items(items)
                    await self.write_json_response(
                        writer, 200, {"ok": True, "path": self.local_storage_path.name}
                    )
                    return

                assert isinstance(parsed_payload, dict)
                if isinstance(parsed_payload.get("items"), dict):
                    items = {
                        str(key): str(value)
                        for key, value in parsed_payload["items"].items()
                        if value is not None
                    }
                elif "key" in parsed_payload:
                    key = str(parsed_payload.get("key") or "")
                    if not key:
                        await self.write_json_response(
                            writer,
                            400,
                            {"ok": False, "message": "Missing storage key."},
                        )
                        return
                    if parsed_payload.get("value") is None:
                        items.pop(key, None)
                    else:
                        items[key] = str(parsed_payload.get("value"))
                else:
                    await self.write_json_response(
                        writer,
                        400,
                        {"ok": False, "message": "Missing storage items."},
                    )
                    return

                self.write_local_storage_items(items)
        except OSError as exc:
            await self.write_json_response(
                writer, 500, {"ok": False, "message": str(exc)}
            )
            return

        await self.write_json_response(
            writer,
            200,
            {"ok": True, "path": self.local_storage_path.name},
        )

    def resolve_static_path(self, path: str) -> Path | None:
        if path in ("", "/", "/index.html"):
            home_path = self.home_path or self.game_root.parent / "index.html"
            if home_path.is_file():
                return home_path.resolve()

        blocked = {".py", ".pyc", ".pyo"}
        if path.startswith("/screensaver"):
            ss_root = (self.game_root.parent / "screensaver").resolve()
            if path in ("/screensaver", "/screensaver/"):
                relative_ss = "papertrails/index.html"
            else:
                relative_ss = path.removeprefix("/screensaver/").lstrip("/")
                if not relative_ss or relative_ss.endswith("/"):
                    relative_ss = f"{relative_ss}index.html"
            ss_file = (ss_root / relative_ss).resolve()
            if ss_file.is_dir():
                ss_file = (ss_file / "index.html").resolve()
            if (
                ss_root not in ss_file.parents
                or ss_file.suffix.lower() in blocked
                or "__pycache__" in ss_file.parts
            ):
                return None
            return ss_file

        if path.startswith("/app/"):
            app_root = (self.game_root.parent / "app").resolve()
            relative_app = path.removeprefix("/app/")
            app_file = (app_root / relative_app).resolve()
            if (
                app_root not in app_file.parents
                or app_file.suffix.lower() in blocked
                or "__pycache__" in app_file.parts
            ):
                return None
            return app_file

        if path in ("", "/", "/game", "/game/"):
            relative = "index.html"
        elif path.startswith("/game/"):
            relative = path.removeprefix("/game/") or "index.html"
        else:
            relative = path.lstrip("/")

        file_path = (self.game_root / relative).resolve()
        if (
            self.game_root not in file_path.parents
            and file_path != self.game_root
            or file_path.suffix.lower() in blocked
            or "__pycache__" in file_path.parts
        ):
            return None
        return file_path

    async def write_response(
        self,
        writer: asyncio.StreamWriter,
        status: int,
        body: bytes,
        content_type: str,
        *,
        cache_control: str = "no-store",
        content_length: int | None = None,
        extra_headers: list[str] | None = None,
    ) -> None:
        reason = {
            200: "OK",
            206: "Partial Content",
            302: "Found",
            400: "Bad Request",
            403: "Forbidden",
            404: "Not Found",
            405: "Method Not Allowed",
            413: "Payload Too Large",
            416: "Range Not Satisfiable",
            500: "Internal Server Error",
        }.get(status, "OK")
        ct_header = (
            content_type
            if "charset=" in content_type.lower()
            or not (
                content_type.startswith("text/")
                or "javascript" in content_type
                or "json" in content_type
            )
            else f"{content_type}; charset=utf-8"
        )
        cl = len(body) if content_length is None else content_length
        headers = [
            f"HTTP/1.1 {status} {reason}",
            f"Content-Type: {ct_header}",
            f"Content-Length: {cl}",
            f"Cache-Control: {cache_control}",
            *(extra_headers or []),
            "Connection: close",
            "",
            "",
        ]
        writer.write("\r\n".join(headers).encode("utf-8") + body)
        await writer.drain()
        writer.close()
        await writer.wait_closed()

    async def write_json_response(
        self, writer: asyncio.StreamWriter, status: int, payload: dict[str, Any]
    ) -> None:
        await self.write_response(
            writer,
            status,
            json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            "application/json",
        )
