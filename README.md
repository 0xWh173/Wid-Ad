# WIFI GUARD — Real-Time Wi-Fi Impersonation & Attack Defender (Retro CRT / DOS Edition)

WIFI GUARD is a real-time wireless threat detection, rogue access point analysis, and passive 802.11 security monitoring workstation built with a **FastAPI + Scapy + SQLite + WebSockets** backend and a **React + TypeScript + Tailwind CSS Retro CRT / DOS** frontend.

## Key Features

- **Real Wireless Discovery & Hardware Capability Detection**:
  - Windows (`netsh wlan`) and Linux (`nmcli`, `iw`, `iwlist`, `scapy` monitor mode when supported) adapter discovery and AP scanning.
  - Explicit capability reporting (monitor mode, packet injection, OS platform) without fabricating or mixing mock data into live scans.
- **Rogue AP & Evil Twin Detection Engine**:
  - Multi-indicator scoring (duplicate SSID with unexpected BSSID, security protocol downgrade, encryption mismatch, channel drift, signal anomalies, OUI vendor mismatch) with evidence-based explanations.
  - Trusted network fingerprint baseline management.
- **Passive Wireless Attack Detection**:
  - Threshold-based & correlated detection for deauthentication floods, disassociation floods, beacon anomalies, probe-request anomalies, and management-frame spikes.
  - Explicitly labelled `DEMO_PCAP` replay mode (`POST /api/demo/pcap-replay`) using real Scapy 802.11 frames for offline testing and demonstration.
- **Privacy-Aware Device Fingerprinting & Topology**:
  - OUI manufacturer lookup, AP/Client classification, interactive SVG RF topology map, and ephemeral handling of randomized client MACs without payload inspection.
- **Defensive Response Center & Forensic Reports**:
  - Incident acknowledgement/resolution workflow, mitigation playbooks, response audit trail, and JSON / PDF forensic report exports.
  - Strictly passive defense: never sends deauth frames or injects packets.
- **Retro CRT / DOS Workstation UI**:
  - Phosphor green (`#70FF80`) on `#050805` CRT styling, toggleable scanlines, screen flicker, vintage DOS boot sequence, interactive DOS command bar (`STATUS`, `SCAN`, `APS`, `EVENTS`, `DEMO`, `CLEAR_DEMO`, `HELP`), and WebSocket critical alert notifications.

## Architecture

- `backend/` — FastAPI, WebSockets, SQLite (`wifi_guard.db`), Scapy 802.11 frame parser, OUI lookup, detection engines, and ReportLab PDF exporter.
- `frontend/` — Vite, React 18, TypeScript, Tailwind CSS, React Router, and Vitest + Testing Library.

## Quick Start (Local Development)

### 1. Backend
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Running Tests

### Backend (`pytest`)
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

### Frontend (`vitest` & production build)
```powershell
cd frontend
npm test
npm run build
```

## Docker Compose

```powershell
docker compose up --build
```
