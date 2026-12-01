from app.detection.attack_detector import AttackDetector
from app.detection.device_tracker import record_device_observation
from app.detection.rogue_ap import evaluate_ap_against_fingerprints
from app.wireless.ap_discovery import ObservedAP, parse_netsh_output, parse_nmcli_output
from app.wireless.interface_manager import detect_wireless_interfaces
from app.wireless.oui_lookup import is_randomized_mac, lookup_oui
from app.wireless.packet_monitor import ParsedPacketEvent, beacon_to_ap, build_demo_capture_packets, parse_dot11_packet


def test_interface_discovery_and_oui():
    ifaces = detect_wireless_interfaces()
    assert len(ifaces) >= 1
    assert lookup_oui("A4:56:02:11:22:33") == "Cisco"
    # 02 in first octet = locally administered / randomized
    assert is_randomized_mac("02:11:22:33:44:55") is True
    assert is_randomized_mac("A4:56:02:11:22:33") is False


def test_netsh_and_nmcli_parsing():
    win_sample = """
SSID 1 : CorpWiFi
    Network type            : Infrastructure
    Authentication          : WPA2-Personal
    Encryption              : CCMP
    BSSID 1                 : a4:56:02:11:22:33
         Signal             : 84%
         Channel            : 36
"""
    aps = parse_netsh_output(win_sample)
    assert len(aps) == 1
    assert aps[0].ssid == "CorpWiFi"
    assert aps[0].bssid == "A4:56:02:11:22:33"
    assert aps[0].channel == 36
    assert aps[0].frequency_band == "5GHz"
    assert "WPA2" in aps[0].security

    lin_sample = r"CorpWiFi:A4\:56\:02\:11\:22\:33:84:36:WPA2"
    laps = parse_nmcli_output(lin_sample)
    assert len(laps) == 1
    assert laps[0].bssid == "A4:56:02:11:22:33"


def test_duplicate_ssid_not_automatically_evil_twin():
    ap1 = ObservedAP("MeshNet", "A4:56:02:11:22:01", 1, "2.4GHz", 70, "WPA2", "Cisco")
    ap2 = ObservedAP("MeshNet", "A4:56:02:11:22:02", 6, "2.4GHz", 68, "WPA2", "Cisco")
    res = evaluate_ap_against_fingerprints(ap2, [ap1, ap2], trusted_for_ssid=[])
    assert res.trust_status == "UNKNOWN"


def test_evil_twin_detection_against_trusted_fingerprint():
    trusted = [{"ssid": "CorpNet", "bssid": "A4:56:02:11:22:33", "security": "WPA2/WPA3", "channel": 36, "vendor": "Cisco"}]
    evil = ObservedAP("CorpNet", "00:0C:42:DE:AD:01", 6, "2.4GHz", 95, "Open", "MikroTik")
    res = evaluate_ap_against_fingerprints(evil, [evil], trusted_for_ssid=trusted)
    assert res.trust_status == "ROGUE"
    assert res.suspicion_score >= 70
    assert any("SECURITY_DOWNGRADE" in i for i in res.indicators)


def test_deauth_and_disassoc_flood_thresholds():
    det = AttackDetector(window_seconds=10, deauth_threshold=5, disassoc_threshold=5)
    for i in range(4):
        ev = ParsedPacketEvent(kind="DEAUTH", src_mac="00:11:22:33:44:55", dst_mac="FF:FF:FF:FF:FF:FF", bssid="AA:BB:CC:DD:EE:FF")
        assert det.process_packet(ev, now=100.0 + i) is None
    ev5 = ParsedPacketEvent(kind="DEAUTH", src_mac="00:11:22:33:44:55", dst_mac="FF:FF:FF:FF:FF:FF", bssid="AA:BB:CC:DD:EE:FF")
    alert = det.process_packet(ev5, now=104.5)
    assert alert is not None
    assert alert.event_type == "DEAUTH_FLOOD"
    assert alert.severity == "CRITICAL"

    for i in range(5):
        dev = ParsedPacketEvent(kind="DISASSOC", src_mac="00:11:22:33:44:55", dst_mac="FF:FF:FF:FF:FF:FF", bssid="AA:BB:CC:DD:EE:00")
        res = det.process_packet(dev, now=200.0 + i)
    assert res is not None
    assert res.event_type == "DISASSOC_FLOOD"


def test_scapy_demo_packet_parsing_and_privacy(isolated_env):
    frames = build_demo_capture_packets()
    parsed = [parse_dot11_packet(p) for p in frames]
    beacons = [beacon_to_ap(e) for e in parsed if e and e.kind == "BEACON"]
    assert len(beacons) == 2
    # Randomized client MAC must NOT be persisted in DeviceFingerprints
    priv = record_device_observation("02:AA:BB:CC:DD:EE", "CLIENT", associated_bssid="A4:56:02:11:22:33")
    assert priv["persisted"] is False
