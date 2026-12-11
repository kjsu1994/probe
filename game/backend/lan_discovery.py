"""LAN IPv4 interface detection and UDP broadcast peer discovery service."""

from __future__ import annotations

import asyncio
import ipaddress
import json
import os
import re
import socket
import subprocess
import time
from typing import Any

try:
    from game.backend.constants import (
        LAN_BEACON_INTERVAL,
        LAN_DISCOVERY_MAGIC,
        LAN_DISCOVERY_PORT,
        LAN_PEER_TTL,
        VIRTUAL_NIC_KEYWORDS,
    )
except ImportError:
    from backend.constants import (  # type: ignore
        LAN_BEACON_INTERVAL,
        LAN_DISCOVERY_MAGIC,
        LAN_DISCOVERY_PORT,
        LAN_PEER_TTL,
        VIRTUAL_NIC_KEYWORDS,
    )


def _is_virtual_nic_name(name: str) -> bool:
    lowered = str(name or "").lower()
    return any(keyword in lowered for keyword in VIRTUAL_NIC_KEYWORDS)


def _compute_broadcast(ip_str: str, mask_str: str = "255.255.255.0") -> str:
    try:
        net = ipaddress.IPv4Network(f"{ip_str}/{mask_str}", strict=False)
        return str(net.broadcast_address)
    except ValueError:
        parts = ip_str.split(".")
        if len(parts) == 4:
            return f"{parts[0]}.{parts[1]}.{parts[2]}.255"
        return "255.255.255.255"


def _classify_ipv4_priority(ip_str: str, adapter_name: str = "") -> tuple[int, str, bool]:
    try:
        addr = ipaddress.IPv4Address(ip_str)
    except ValueError:
        return (99, "other", True)
    is_virtual = _is_virtual_nic_name(adapter_name)
    if addr.is_loopback or addr.is_unspecified or addr.is_multicast:
        return (99, "loopback", True)
    if addr.is_link_local:
        return (35 if is_virtual else 20, "apipa", is_virtual)
    if addr.is_private:
        return (30 if is_virtual else 10, "private", is_virtual)
    return (45 if is_virtual else 25, "public", is_virtual)


def _parse_windows_ipconfig_interfaces() -> list[dict[str, Any]]:
    if os.name != "nt":
        return []
    try:
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        proc = subprocess.run(
            ["ipconfig"],
            capture_output=True,
            timeout=2.5,
            creationflags=flags,
            check=False,
        )
        raw = proc.stdout or b""
        for enc in ("cp949", "utf-8", "mbcs", "latin-1"):
            try:
                text = raw.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        else:
            text = raw.decode("latin-1", "replace")
    except (OSError, subprocess.SubprocessError):
        return []

    found: list[dict[str, Any]] = []
    adapter_name = "Ethernet"
    current_ip = ""
    current_mask = ""

    def flush() -> None:
        nonlocal current_ip, current_mask
        if current_ip:
            prio, kind, is_virtual = _classify_ipv4_priority(current_ip, adapter_name)
            if prio < 99:
                mask = current_mask or ("255.255.0.0" if kind == "apipa" else "255.255.255.0")
                found.append(
                    {
                        "ip": current_ip,
                        "netmask": mask,
                        "broadcast": _compute_broadcast(current_ip, mask),
                        "name": adapter_name,
                        "kind": kind,
                        "virtual": is_virtual,
                        "priority": prio,
                    }
                )
        current_ip = ""
        current_mask = ""

    ip_re = re.compile(r"(\d{1,3}(?:\.\d{1,3}){3})")
    for raw_line in text.splitlines():
        line = raw_line.rstrip()
        if not line:
            continue
        if not raw_line.startswith((" ", "\t")) and line.endswith(":"):
            flush()
            adapter_name = line.rstrip(":").strip()
            continue
        lowered = line.lower()
        if "ipv4" in lowered or "ip address" in lowered or "ip 주소" in lowered:
            match = ip_re.search(line)
            if match:
                if current_ip:
                    flush()
                current_ip = match.group(1)
        elif ("subnet" in lowered or "서브넷" in lowered) and current_ip:
            match = ip_re.search(line)
            if match:
                current_mask = match.group(1)
    flush()
    return found


def discover_local_ipv4_interfaces() -> list[dict[str, Any]]:
    by_ip: dict[str, dict[str, Any]] = {}

    for item in _parse_windows_ipconfig_interfaces():
        by_ip[item["ip"]] = item

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip_str = str(info[4][0])
            if ip_str in by_ip:
                continue
            prio, kind, is_virtual = _classify_ipv4_priority(ip_str, "LAN")
            if prio >= 99:
                continue
            mask = "255.255.0.0" if kind == "apipa" else "255.255.255.0"
            by_ip[ip_str] = {
                "ip": ip_str,
                "netmask": mask,
                "broadcast": _compute_broadcast(ip_str, mask),
                "name": "LAN",
                "kind": kind,
                "virtual": is_virtual,
                "priority": prio + 2,
            }
    except OSError:
        pass

    # Lightweight route probe (works even when offline via RFC1918 peer target)
    for target in (("192.0.2.1", 80), ("10.255.255.1", 80)):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.connect(target)
            ip_str = sock.getsockname()[0]
            if ip_str and ip_str not in by_ip:
                prio, kind, is_virtual = _classify_ipv4_priority(ip_str, "Default Route")
                if prio < 99:
                    mask = "255.255.0.0" if kind == "apipa" else "255.255.255.0"
                    by_ip[ip_str] = {
                        "ip": ip_str,
                        "netmask": mask,
                        "broadcast": _compute_broadcast(ip_str, mask),
                        "name": "Default Route",
                        "kind": kind,
                        "virtual": is_virtual,
                        "priority": max(1, prio - 1),
                    }
        except OSError:
            pass
        finally:
            sock.close()

    result = list(by_ip.values())
    result.sort(key=lambda item: (item["priority"], item["ip"]))
    return result


def get_primary_lan_ip(preferred_ip: str = "") -> str:
    interfaces = discover_local_ipv4_interfaces()
    if preferred_ip:
        for item in interfaces:
            if item["ip"] == preferred_ip:
                return preferred_ip
    if interfaces:
        return str(interfaces[0]["ip"])
    return "127.0.0.1"


class LanDiscoveryProtocol(asyncio.DatagramProtocol):
    def __init__(self, service: "LanDiscoveryService") -> None:
        self.service = service
        self.transport: asyncio.DatagramTransport | None = None

    def connection_made(self, transport: asyncio.BaseTransport) -> None:
        self.transport = transport  # type: ignore[assignment]

    def datagram_received(self, data: bytes, addr: tuple[str, int]) -> None:
        self.service.handle_datagram(data, addr)

    def error_received(self, exc: Exception) -> None:
        pass


class LanDiscoveryService:
    """Zero-dependency offline Ethernet UDP broadcast discovery & leader election."""

    def __init__(
        self,
        arena: "ArenaServer",
        listen_port: int,
        udp_port: int = LAN_DISCOVERY_PORT,
    ) -> None:
        self.arena = arena
        self.listen_port = int(listen_port)
        self.udp_port = int(udp_port)
        self.active = False
        self.error = ""
        self.peers: dict[str, dict[str, Any]] = {}
        self.transport: asyncio.DatagramTransport | None = None
        self.beacon_task: asyncio.Task[None] | None = None
        self._interfaces_cache: list[dict[str, Any]] = []
        self._interfaces_ts = 0.0

    def get_interfaces(self, force: bool = False) -> list[dict[str, Any]]:
        now = time.time()
        if force or not self._interfaces_cache or now - self._interfaces_ts > 8.0:
            self._interfaces_cache = discover_local_ipv4_interfaces()
            self._interfaces_ts = now
        return list(self._interfaces_cache)

    def primary_ip(self, force: bool = False) -> str:
        interfaces = self.get_interfaces(force=force)
        pref = str(self.arena.preferred_lan_ip or "").strip()
        if pref:
            return pref
        return str(interfaces[0]["ip"]) if interfaces else "127.0.0.1"

    def build_self_info(self, force_ifaces: bool = False) -> dict[str, Any]:
        interfaces = self.get_interfaces(force=force_ifaces)
        primary = self.primary_ip(force=False)
        drop_rooms = sum(
            1 for room in self.arena.hub_rooms.values() if room.feature == "drop"
        )
        total_rooms = len(self.arena.hub_rooms)
        return {
            "nodeId": self.arena.node_id,
            "hostName": self.arena.host_name,
            "ip": primary,
            "ips": [item["ip"] for item in interfaces],
            "port": self.listen_port,
            "startedAt": round(self.arena.started_at, 3),
            "rooms": total_rooms,
            "dropRooms": drop_rooms,
            "gameRooms": max(0, total_rooms - drop_rooms),
            "clients": len(self.arena.hub_clients),
            "isSelf": True,
        }

    def build_beacon_bytes(self, kind: str = "beacon") -> bytes:
        info = self.build_self_info()
        payload = {
            "magic": LAN_DISCOVERY_MAGIC,
            "kind": kind,
            "nodeId": info["nodeId"],
            "hostName": info["hostName"],
            "ip": info["ip"],
            "ips": info["ips"][:6],
            "port": info["port"],
            "startedAt": info["startedAt"],
            "rooms": info["rooms"],
            "dropRooms": info["dropRooms"],
            "gameRooms": info["gameRooms"],
            "clients": info["clients"],
        }
        return json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode(
            "utf-8"
        )

    async def start(self) -> None:
        if os.environ.get("RENDER") or os.environ.get("DISABLE_LAN_DISCOVERY") == "1":
            self.active = False
            self.error = "cloud-disabled"
            return
        loop = asyncio.get_running_loop()
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
        try:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            if hasattr(socket, "SO_REUSEPORT"):
                try:
                    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEPORT, 1)
                except OSError:
                    pass
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.setblocking(False)
            sock.bind(("0.0.0.0", self.udp_port))
            transport, _ = await loop.create_datagram_endpoint(
                lambda: LanDiscoveryProtocol(self), sock=sock
            )
            self.transport = transport
            self.active = True
            self.error = ""
        except OSError as exc:
            try:
                sock.close()
            except OSError:
                pass
            self.active = False
            self.error = str(exc)
            return

        self.send_broadcast("probe")
        self.send_broadcast("beacon")
        self.beacon_task = asyncio.create_task(self._beacon_loop())

    async def stop(self) -> None:
        if self.beacon_task:
            self.beacon_task.cancel()
            try:
                await self.beacon_task
            except asyncio.CancelledError:
                pass
            self.beacon_task = None
        if self.transport:
            try:
                self.transport.close()
            except OSError:
                pass
            self.transport = None
        self.active = False

    async def _beacon_loop(self) -> None:
        while self.arena.running and self.active:
            try:
                self.prune_peers()
                self.send_broadcast("beacon")
            except OSError:
                pass
            await asyncio.sleep(LAN_BEACON_INTERVAL)

    def send_broadcast(self, kind: str = "beacon") -> None:
        if not self.transport or not self.active:
            return
        data = self.build_beacon_bytes(kind=kind)
        ifaces = self.get_interfaces()
        physical_ifaces = [it for it in ifaces if not it.get("virtual")]
        active_ifaces = physical_ifaces if physical_ifaces else ifaces
        if self.arena.preferred_lan_ip:
            chosen = [it for it in ifaces if it.get("ip") == self.arena.preferred_lan_ip]
            if chosen:
                active_ifaces = chosen
        targets: set[str] = {"255.255.255.255", "127.0.0.1"}
        for item in active_ifaces:
            bcast = str(item.get("broadcast") or "").strip()
            if bcast:
                targets.add(bcast)
        for target_ip in targets:
            try:
                self.transport.sendto(data, (target_ip, self.udp_port))
            except OSError:
                pass

    def notify_state_changed(self) -> None:
        if self.active:
            self.send_broadcast("beacon")

    def _matches_physical_subnet(self, ip_str: str) -> bool:
        try:
            addr = ipaddress.IPv4Address(ip_str)
        except ValueError:
            return False
        for item in self.get_interfaces():
            if item.get("virtual"):
                continue
            try:
                net = ipaddress.IPv4Network(
                    f"{item['ip']}/{item.get('netmask') or '255.255.255.0'}",
                    strict=False,
                )
                if addr in net:
                    return True
            except ValueError:
                continue
        return False

    def handle_datagram(self, data: bytes, addr: tuple[str, int]) -> None:
        if len(data) > 4096:
            return
        try:
            msg = json.loads(data.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return
        if not isinstance(msg, dict) or msg.get("magic") != LAN_DISCOVERY_MAGIC:
            return
        node_id = str(msg.get("nodeId") or "").strip()[:32]
        if not node_id or node_id == self.arena.node_id:
            return

        kind = str(msg.get("kind") or "beacon")
        sender_ip = str(addr[0] or "").strip()
        advertised_ip = str(msg.get("ip") or "").strip()
        resolved_ip = advertised_ip
        if not resolved_ip or resolved_ip == "127.0.0.1":
            resolved_ip = sender_ip or "127.0.0.1"
        elif (
            sender_ip
            and sender_ip != "127.0.0.1"
            and sender_ip != advertised_ip
            and not self._matches_physical_subnet(advertised_ip)
            and self._matches_physical_subnet(sender_ip)
        ):
            resolved_ip = sender_ip

        try:
            port = int(msg.get("port") or 7000)
        except (TypeError, ValueError):
            port = 7000
        if port < 1 or port > 65535:
            return

        try:
            started_at = float(msg.get("startedAt") or time.time())
        except (TypeError, ValueError):
            started_at = time.time()

        self.peers[node_id] = {
            "nodeId": node_id,
            "hostName": str(msg.get("hostName") or resolved_ip)[:48],
            "ip": resolved_ip,
            "port": port,
            "startedAt": started_at,
            "rooms": max(0, int(msg.get("rooms") or 0)),
            "dropRooms": max(0, int(msg.get("dropRooms") or 0)),
            "gameRooms": max(0, int(msg.get("gameRooms") or 0)),
            "clients": max(0, int(msg.get("clients") or 0)),
            "lastSeen": time.time(),
            "isSelf": False,
        }

        if kind == "probe" and self.transport:
            try:
                self.transport.sendto(self.build_beacon_bytes("beacon"), addr)
            except OSError:
                pass

    def prune_peers(self) -> None:
        cutoff = time.time() - LAN_PEER_TTL
        stale = [
            node_id
            for node_id, peer in self.peers.items()
            if float(peer.get("lastSeen") or 0) < cutoff
        ]
        for node_id in stale:
            self.peers.pop(node_id, None)

    def compute_recommended_hub(
        self, self_info: dict[str, Any], peer_list: list[dict[str, Any]]
    ) -> dict[str, Any]:
        candidates = [self_info, *peer_list]

        def rank_key(item: dict[str, Any]) -> tuple[int, int, float, str]:
            return (
                -int(item.get("rooms") or 0),
                -int(item.get("clients") or 0),
                float(item.get("startedAt") or 0.0),
                str(item.get("nodeId") or ""),
            )

        candidates.sort(key=rank_key)
        winner = candidates[0]
        return {
            "nodeId": winner["nodeId"],
            "hostName": winner["hostName"],
            "ip": winner["ip"],
            "port": winner["port"],
            "rooms": winner["rooms"],
            "clients": winner["clients"],
            "isSelf": bool(winner.get("isSelf")),
        }

    def get_snapshot(self, force_ifaces: bool = False) -> dict[str, Any]:
        self.prune_peers()
        now = time.time()
        self_info = self.build_self_info(force_ifaces=force_ifaces)
        peer_list = []
        for peer in self.peers.values():
            entry = dict(peer)
            entry["ageSec"] = round(max(0.0, now - float(peer.get("lastSeen") or now)), 1)
            peer_list.append(entry)
        peer_list.sort(
            key=lambda item: (
                -int(item.get("rooms") or 0),
                -int(item.get("clients") or 0),
                float(item.get("startedAt") or 0.0),
                str(item.get("hostName") or ""),
            )
        )
        return {
            "ok": True,
            "discoveryActive": self.active,
            "discoveryError": self.error,
            "udpPort": self.udp_port,
            "self": self_info,
            "interfaces": self.get_interfaces(force=False),
            "peers": peer_list,
            "recommendedHub": self.compute_recommended_hub(self_info, peer_list),
        }
