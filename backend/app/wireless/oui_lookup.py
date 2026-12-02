OUI_MAP: dict[str, str] = {
    "00:0C:42": "MikroTik",
    "00:14:22": "Dell",
    "00:1A:2B": "Ayecom / Generic",
    "00:1B:63": "Apple",
    "00:25:9C": "Cisco-Linksys",
    "00:50:56": "VMware",
    "04:18:D6": "Ubiquiti",
    "18:E8:29": "Ubiquiti",
    "24:5E:BE": "QNAP",
    "28:6C:07": "Xiaomi",
    "30:AE:A4": "Espressif (ESP32)",
    "3C:5A:B4": "Google",
    "44:D9:E7": "Ubiquiti",
    "50:C7:BF": "TP-Link",
    "60:32:B1": "TP-Link",
    "70:85:C2": "ASRock",
    "74:DA:38": "Edimax",
    "80:2A:A8": "Ubiquiti",
    "84:16:F9": "TP-Link",
    "8C:85:90": "Apple",
    "9C:5C:8E": "Netgear",
    "A0:F3:C1": "TP-Link",
    "A4:56:02": "Cisco",
    "AC:84:C6": "TP-Link",
    "B8:27:EB": "Raspberry Pi",
    "C0:25:E9": "TP-Link",
    "CC:2D:E0": "MikroTik",
    "D8:47:32": "TP-Link",
    "DC:A6:32": "Raspberry Pi",
    "E0:63:DA": "Ubiquiti",
    "E4:5F:01": "Raspberry Pi",
    "F0:9F:C2": "Ubiquiti",
    "F4:F2:6D": "TP-Link",
    "00:C0:CA": "Alfa Network",
}


def normalize_mac(mac: str) -> str:
    cleaned = mac.strip().upper().replace("-", ":")
    parts = [p.zfill(2) for p in cleaned.split(":") if p]
    return ":".join(parts[:6]) if len(parts) >= 6 else cleaned


def is_randomized_mac(mac: str) -> bool:
    norm = normalize_mac(mac)
    parts = norm.split(":")
    if len(parts) < 1:
        return False
    try:
        first_octet = int(parts[0], 16)
        # Locally administered bit (U/L bit = 0x02)
        return (first_octet & 0x02) != 0
    except ValueError:
        return False


def lookup_oui(mac: str) -> str:
    norm = normalize_mac(mac)
    if len(norm) < 8:
        return "Unknown"
    if is_randomized_mac(norm):
        return "Randomized / Locally Administered"
    prefix = norm[:8]
    return OUI_MAP.get(prefix, "Unknown")
