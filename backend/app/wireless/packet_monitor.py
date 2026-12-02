from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from scapy.all import Dot11, Dot11AssoReq, Dot11Auth, Dot11Beacon, Dot11Deauth, Dot11Disas, Dot11Elt, Dot11ProbeReq, RadioTap, rdpcap  # type: ignore

from .ap_discovery import ObservedAP, channel_to_band
from .oui_lookup import lookup_oui, normalize_mac


@dataclass
class ParsedPacketEvent:
    kind: str  # BEACON | DEAUTH | DISASSOC | AUTH | PROBE_REQ | ASSOC_REQ
    src_mac: str
    dst_mac: str
    bssid: str
    ssid: str = ""
    channel: int = 1
    signal_strength: int = 0
    security: str = "Open"
    status_code: int = 0
    timestamp: str = ""


def _extract_security_from_beacon(pkt: Any) -> str:
    cap = pkt.sprintf("{Dot11Beacon:%Dot11Beacon.cap%}")
    has_privacy = "privacy" in cap.lower()
    elt = pkt.getlayer(Dot11Elt)
    has_rsn = False
    has_wpa = False
    while elt is not None:
        if elt.ID == 48:  # RSN (WPA2/WPA3)
            has_rsn = True
        elif elt.ID == 221 and elt.info.startswith(b"\x00P\xf2\x01"):
            has_wpa = True
        elt = elt.payload.getlayer(Dot11Elt)
    if has_rsn:
        return "WPA2/WPA3"
    if has_wpa:
        return "WPA"
    if has_privacy:
        return "WEP"
    return "Open"


def _extract_channel(pkt: Any) -> int:
    elt = pkt.getlayer(Dot11Elt)
    while elt is not None:
        if elt.ID == 3 and len(elt.info) >= 1:
            return int(elt.info[0])
        elt = elt.payload.getlayer(Dot11Elt)
    return 1


def _extract_ssid(pkt: Any) -> str:
    elt = pkt.getlayer(Dot11Elt)
    while elt is not None:
        if elt.ID == 0:
            try:
                return elt.info.decode("utf-8", errors="ignore") or "<HIDDEN>"
            except Exception:
                return "<HIDDEN>"
        elt = elt.payload.getlayer(Dot11Elt)
    return ""


def _dbm_to_percent(dbm: int | None) -> int:
    if dbm is None:
        return 60
    if dbm <= -100:
        return 0
    if dbm >= -50:
        return 100
    return 2 * (dbm + 100)


def parse_dot11_packet(pkt: Any) -> ParsedPacketEvent | None:
    if not pkt.haslayer(Dot11):
        return None
    d11 = pkt.getlayer(Dot11)
    src = normalize_mac(d11.addr2 or "00:00:00:00:00:00")
    dst = normalize_mac(d11.addr1 or "FF:FF:FF:FF:FF:FF")
    bssid = normalize_mac(d11.addr3 or src)
    ts = datetime.now(timezone.utc).isoformat()

    dbm = None
    if pkt.haslayer(RadioTap):
        dbm = getattr(pkt.getlayer(RadioTap), "dBm_AntSignal", None)
    sig = _dbm_to_percent(dbm)

    if pkt.haslayer(Dot11Beacon):
        return ParsedPacketEvent(
            kind="BEACON",
            src_mac=src,
            dst_mac=dst,
            bssid=bssid,
            ssid=_extract_ssid(pkt),
            channel=_extract_channel(pkt),
            signal_strength=sig,
            security=_extract_security_from_beacon(pkt),
            timestamp=ts,
        )
    if pkt.haslayer(Dot11Deauth):
        return ParsedPacketEvent(kind="DEAUTH", src_mac=src, dst_mac=dst, bssid=bssid, timestamp=ts)
    if pkt.haslayer(Dot11Disas):
        return ParsedPacketEvent(kind="DISASSOC", src_mac=src, dst_mac=dst, bssid=bssid, timestamp=ts)
    if pkt.haslayer(Dot11Auth):
        status = int(getattr(pkt.getlayer(Dot11Auth), "status", 0))
        return ParsedPacketEvent(kind="AUTH", src_mac=src, dst_mac=dst, bssid=bssid, status_code=status, timestamp=ts)
    if pkt.haslayer(Dot11ProbeReq):
        return ParsedPacketEvent(
            kind="PROBE_REQ",
            src_mac=src,
            dst_mac=dst,
            bssid=bssid,
            ssid=_extract_ssid(pkt),
            timestamp=ts,
        )
    if pkt.haslayer(Dot11AssoReq):
        return ParsedPacketEvent(
            kind="ASSOC_REQ",
            src_mac=src,
            dst_mac=dst,
            bssid=bssid,
            ssid=_extract_ssid(pkt),
            timestamp=ts,
        )
    return None


def beacon_to_ap(ev: ParsedPacketEvent) -> ObservedAP:
    return ObservedAP(
        ssid=ev.ssid or "<HIDDEN>",
        bssid=ev.bssid,
        channel=ev.channel or 1,
        frequency_band=channel_to_band(ev.channel or 1),
        signal_strength=ev.signal_strength,
        security=ev.security,
        vendor=lookup_oui(ev.bssid),
    )


def replay_pcap_file(pcap_path: Path, on_event: Callable[[ParsedPacketEvent], None]) -> int:
    packets = rdpcap(str(pcap_path))
    count = 0
    for pkt in packets:
        ev = parse_dot11_packet(pkt)
        if ev is not None:
            on_event(ev)
            count += 1
    return count


def build_demo_capture_packets() -> list[Any]:
    """Builds controlled in-memory 802.11 Scapy frames for explicitly labelled DEMO_MODE replay."""
    frames: list[Any] = []
    # 1. Legitimate trusted AP beacon (CorpNet_5G)
    legit_bssid = "A4:56:02:11:22:33"
    frames.append(
        RadioTap(dBm_AntSignal=-58)
        / Dot11(type=0, subtype=8, addr1="ff:ff:ff:ff:ff:ff", addr2=legit_bssid, addr3=legit_bssid)
        / Dot11Beacon(cap="ESS+privacy")
        / Dot11Elt(ID="SSID", info=b"CorpNet_5G")
        / Dot11Elt(ID="DSset", info=bytes([36]))
        / Dot11Elt(ID=48, info=b"\x01\x00\x00\x0f\xac\x04\x01\x00\x00\x0f\xac\x04\x01\x00\x00\x0f\xac\x02\x00\x00")
    )
    # 2. Evil Twin AP beacon (same SSID, different BSSID, Open security downgrade, strong signal)
    evil_bssid = "00:0C:42:DE:AD:01"
    frames.append(
        RadioTap(dBm_AntSignal=-35)
        / Dot11(type=0, subtype=8, addr1="ff:ff:ff:ff:ff:ff", addr2=evil_bssid, addr3=evil_bssid)
        / Dot11Beacon(cap="ESS")
        / Dot11Elt(ID="SSID", info=b"CorpNet_5G")
        / Dot11Elt(ID="DSset", info=bytes([6]))
    )
    # 3. Client association to CorpNet_5G
    client_mac = "00:1B:63:44:55:66"
    frames.append(
        RadioTap(dBm_AntSignal=-62)
        / Dot11(type=0, subtype=0, addr1=legit_bssid, addr2=client_mac, addr3=legit_bssid)
        / Dot11AssoReq()
        / Dot11Elt(ID="SSID", info=b"CorpNet_5G")
    )
    # 4. Deauthentication flood against client (10 frames)
    for _ in range(10):
        frames.append(
            RadioTap(dBm_AntSignal=-40)
            / Dot11(type=0, subtype=12, addr1=client_mac, addr2=legit_bssid, addr3=legit_bssid)
            / Dot11Deauth(reason=7)
        )
    return frames
