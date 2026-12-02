import os
import platform
import re
import subprocess
from dataclasses import dataclass


@dataclass
class InterfaceInfo:
    name: str
    os_name: str
    mac_address: str
    state: str
    mode: str
    monitor_capable: bool
    supported_bands: str
    current_ssid: str
    current_bssid: str
    current_channel: int
    capability_note: str


def _detect_windows_interfaces() -> list[InterfaceInfo]:
    try:
        res = subprocess.run(
            ["netsh", "wlan", "show", "interfaces"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=10,
        )
    except Exception as exc:
        return [
            InterfaceInfo(
                name="wlan0",
                os_name="Windows",
                mac_address="",
                state="UNAVAILABLE",
                mode="managed",
                monitor_capable=False,
                supported_bands="2.4GHz / 5GHz",
                current_ssid="",
                current_bssid="",
                current_channel=0,
                capability_note=f"netsh unavailable: {exc}",
            )
        ]

    interfaces: list[InterfaceInfo] = []
    cur: dict[str, str] = {}
    for raw in (res.stdout or "").splitlines():
        line = raw.strip()
        if not line:
            if cur.get("Name"):
                interfaces.append(_build_win_iface(cur))
                cur = {}
            continue
        if ":" in line:
            k, v = line.split(":", 1)
            cur[k.strip()] = v.strip()
    if cur.get("Name"):
        interfaces.append(_build_win_iface(cur))

    if not interfaces:
        return [
            InterfaceInfo(
                name="none",
                os_name="Windows",
                mac_address="",
                state="NO_ADAPTER",
                mode="none",
                monitor_capable=False,
                supported_bands="",
                current_ssid="",
                current_bssid="",
                current_channel=0,
                capability_note="No active Windows WLAN adapter detected (or WLAN AutoConfig service stopped).",
            )
        ]
    return interfaces


def _build_win_iface(d: dict[str, str]) -> InterfaceInfo:
    chan = 0
    try:
        chan = int(d.get("Channel", "0"))
    except ValueError:
        pass
    radio = d.get("Radio type", "")
    bands = "5GHz / 2.4GHz" if any(x in radio for x in ("802.11ax", "802.11ac", "802.11n", "802.11a")) else "2.4GHz"
    return InterfaceInfo(
        name=d.get("Name", "Wi-Fi"),
        os_name="Windows",
        mac_address=d.get("Physical address", "").upper(),
        state=d.get("State", "disconnected").upper(),
        mode="managed",
        monitor_capable=False,
        supported_bands=bands,
        current_ssid=d.get("SSID", ""),
        current_bssid=d.get("AP BSSID", d.get("BSSID", "")).upper(),
        current_channel=chan,
        capability_note=(
            "Windows netsh supports active AP discovery (SSID/BSSID/Channel/Signal/Auth). "
            "Raw 802.11 monitor-mode frame capture requires Linux + nl80211/Scapy or PCAP replay."
        ),
    )


def _detect_linux_interfaces() -> list[InterfaceInfo]:
    interfaces: list[InterfaceInfo] = []
    is_root = os.geteuid() == 0 if hasattr(os, "geteuid") else False
    try:
        iw_res = subprocess.run(["iw", "dev"], capture_output=True, text=True, timeout=10)
        blocks = re.split(r"\bInterface\s+", iw_res.stdout)
        for blk in blocks[1:]:
            lines = blk.splitlines()
            name = lines[0].strip()
            mac = ""
            mode = "managed"
            chan = 0
            ssid = ""
            for ln in lines[1:]:
                s = ln.strip()
                if s.startswith("addr "):
                    mac = s.split()[1].upper()
                elif s.startswith("type "):
                    mode = s.split()[1]
                elif s.startswith("channel "):
                    try:
                        chan = int(s.split()[1])
                    except ValueError:
                        pass
                elif s.startswith("ssid "):
                    ssid = s[5:].strip()
            mon_cap = False
            try:
                list_res = subprocess.run(["iw", "list"], capture_output=True, text=True, timeout=10)
                mon_cap = "* monitor" in list_res.stdout
            except Exception:
                pass
            perm_note = "Ready for passive monitor capture." if (mon_cap and is_root) else (
                "Monitor mode supported; run with root/CAP_NET_RAW for raw packet capture."
                if mon_cap
                else "Adapter does not report monitor mode; using nmcli/iw AP discovery."
            )
            interfaces.append(
                InterfaceInfo(
                    name=name,
                    os_name="Linux",
                    mac_address=mac,
                    state="UP",
                    mode=mode,
                    monitor_capable=mon_cap,
                    supported_bands="2.4GHz / 5GHz",
                    current_ssid=ssid,
                    current_bssid="",
                    current_channel=chan,
                    capability_note=perm_note,
                )
            )
    except Exception:
        pass

    if not interfaces:
        return [
            InterfaceInfo(
                name="wlan0",
                os_name="Linux",
                mac_address="",
                state="NO_ADAPTER",
                mode="none",
                monitor_capable=False,
                supported_bands="",
                current_ssid="",
                current_bssid="",
                current_channel=0,
                capability_note="No Linux wireless interface found via 'iw dev'. Use PCAP replay or attach a monitor-capable USB adapter.",
            )
        ]
    return interfaces


def detect_wireless_interfaces() -> list[InterfaceInfo]:
    sys_name = platform.system()
    if sys_name == "Windows":
        return _detect_windows_interfaces()
    if sys_name == "Linux":
        return _detect_linux_interfaces()
    return [
        InterfaceInfo(
            name="en0",
            os_name=sys_name,
            mac_address="",
            state="LIMITED",
            mode="managed",
            monitor_capable=False,
            supported_bands="2.4GHz / 5GHz",
            current_ssid="",
            current_bssid="",
            current_channel=0,
            capability_note=f"{sys_name} detected. Passive 802.11 capture requires Linux monitor mode or PCAP replay.",
        )
    ]
