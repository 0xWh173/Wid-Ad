import platform
import re
import subprocess
from dataclasses import dataclass

from .oui_lookup import lookup_oui, normalize_mac


@dataclass
class ObservedAP:
    ssid: str
    bssid: str
    channel: int
    frequency_band: str
    signal_strength: int
    security: str
    vendor: str


def channel_to_band(channel: int) -> str:
    if channel <= 0:
        return "Unknown"
    if channel <= 14:
        return "2.4GHz"
    if channel <= 177:
        return "5GHz"
    return "6GHz"


def parse_netsh_output(stdout: str) -> list[ObservedAP]:
    aps: list[ObservedAP] = []
    ssid = ""
    auth = "Unknown"
    enc = ""
    bssid = ""
    signal = 0
    channel = 0

    def flush_bssid() -> None:
        nonlocal bssid, signal, channel
        if bssid:
            sec = f"{auth}/{enc}".strip("/") if enc and enc != "None" else auth
            norm_bssid = normalize_mac(bssid)
            aps.append(
                ObservedAP(
                    ssid=ssid or "<HIDDEN>",
                    bssid=norm_bssid,
                    channel=channel or 1,
                    frequency_band=channel_to_band(channel or 1),
                    signal_strength=signal,
                    security=sec or "Unknown",
                    vendor=lookup_oui(norm_bssid),
                )
            )
            bssid = ""
            signal = 0
            channel = 0

    for raw in (stdout or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        if re.match(r"^SSID\s+\d+\s*:", line):
            flush_bssid()
            ssid = line.split(":", 1)[1].strip()
            auth = "Unknown"
            enc = ""
        elif line.startswith("Authentication"):
            auth = line.split(":", 1)[1].strip()
        elif line.startswith("Encryption"):
            enc = line.split(":", 1)[1].strip()
        elif re.match(r"^BSSID\s+\d+\s*:", line):
            flush_bssid()
            bssid = line.split(":", 1)[1].strip()
        elif line.startswith("Signal"):
            val = line.split(":", 1)[1].strip().replace("%", "")
            try:
                signal = int(val)
            except ValueError:
                signal = 0
        elif line.startswith("Channel"):
            val = line.split(":", 1)[1].strip()
            try:
                channel = int(val)
            except ValueError:
                channel = 1

    flush_bssid()
    return aps


def parse_nmcli_output(stdout: str) -> list[ObservedAP]:
    aps: list[ObservedAP] = []
    for raw in (stdout or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        # nmcli -t escapes colons in BSSID as \:
        parts = re.split(r"(?<!\\):", line)
        if len(parts) < 5:
            continue
        ssid = parts[0].replace("\\:", ":") or "<HIDDEN>"
        bssid = normalize_mac(parts[1].replace("\\:", ":"))
        try:
            sig = int(parts[2])
        except ValueError:
            sig = 0
        try:
            chan = int(parts[3])
        except ValueError:
            chan = 1
        sec = parts[4].strip() or "Open"
        aps.append(
            ObservedAP(
                ssid=ssid,
                bssid=bssid,
                channel=chan,
                frequency_band=channel_to_band(chan),
                signal_strength=sig,
                security=sec,
                vendor=lookup_oui(bssid),
            )
        )
    return aps


def scan_os_networks() -> tuple[list[ObservedAP], str | None]:
    sys_name = platform.system()
    if sys_name == "Windows":
        try:
            res = subprocess.run(
                ["netsh", "wlan", "show", "networks", "mode=bssid"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=15,
            )
            stdout = res.stdout or ""
            stderr = res.stderr or ""
            if res.returncode != 0 and not stdout.strip():
                return [], stderr.strip() or "netsh failed to scan Wi-Fi networks."
            return parse_netsh_output(stdout), None
        except Exception as exc:
            return [], str(exc)

    if sys_name == "Linux":
        try:
            res = subprocess.run(
                ["nmcli", "-t", "-f", "SSID,BSSID,SIGNAL,CHAN,SECURITY", "dev", "wifi", "list", "--rescan", "yes"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=20,
            )
            stdout = res.stdout or ""
            stderr = res.stderr or ""
            if res.returncode != 0:
                return [], stderr.strip() or "nmcli failed to scan Wi-Fi."
            return parse_nmcli_output(stdout), None
        except Exception as exc:
            return [], str(exc)

    return [], f"OS {sys_name} does not support automated OS Wi-Fi discovery."
