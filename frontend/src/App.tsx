import { useEffect, useState } from "react";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import { api, getWsUrl } from "./api";
import { BootSequence } from "./components/BootSequence";
import { DosTerminalBar } from "./components/DosTerminalBar";
import { AttacksAndEventsPage } from "./pages/AttacksAndEventsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DevicesAndTopologyPage } from "./pages/DevicesAndTopologyPage";
import { MonitorPage } from "./pages/MonitorPage";
import { ResponseAndReportsPage } from "./pages/ResponseAndReportsPage";
import { RogueApPage } from "./pages/RogueApPage";
import { SettingsPage } from "./pages/SettingsPage";

const NAV_ITEMS = [
  { to: "/", label: "01.DASHBOARD" },
  { to: "/monitor", label: "02.LIVE_WIFI" },
  { to: "/rogue", label: "03.ROGUE_AP" },
  { to: "/events", label: "04.EVENTS_&_ATTACKS" },
  { to: "/topology", label: "05.TOPOLOGY_&_DEVICES" },
  { to: "/response", label: "06.RESPONSE_&_REPORTS" },
  { to: "/settings", label: "07.SETTINGS" },
];

export function AppShell() {
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [settings, setSettings] = useState<Record<string, string>>({
    crt_effects: "true",
    crt_flicker: "false",
    boot_sequence: "true",
  });
  const [bootDone, setBootDone] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [criticalBanner, setCriticalBanner] = useState<string | null>(null);
  const [monitorRunning, setMonitorRunning] = useState(false);
  const [demoActive, setDemoActive] = useState(false);

  const bumpRefresh = () => setRefreshSignal((n) => n + 1);

  useEffect(() => {
    api
      .settings()
      .then((res) => {
        setSettings(res.settings);
        if (res.settings.boot_sequence === "false") {
          setBootDone(true);
        }
      })
      .catch(() => setBootDone(true));

    api
      .dashboard()
      .then((d) => {
        setMonitorRunning(d.monitoring);
        setDemoActive(d.mode === "DEMO_PCAP");
      })
      .catch(() => {});
  }, [refreshSignal]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(getWsUrl());
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === "security_event" && msg.payload) {
            if (msg.payload.severity === "CRITICAL") {
              setCriticalBanner(
                `CRITICAL ALERT: ${msg.payload.event_type} — ${msg.payload.description}`
              );
            }
            bumpRefresh();
          } else if (
            msg.type === "scan_completed" ||
            msg.type === "demo_replayed" ||
            msg.type === "demo_cleared" ||
            msg.type === "monitor_status"
          ) {
            bumpRefresh();
          }
        } catch {
          // ignore malformed ws frame
        }
      };
    } catch {
      setWsConnected(false);
    }
    return () => {
      if (ws) ws.close();
    };
  }, []);

  const crtEnabled = settings.crt_effects !== "false";
  const flickerEnabled = settings.crt_flicker === "true";

  return (
    <div
      className={[
        "min-h-screen bg-[#050805] text-[#70FF80] font-mono relative",
        crtEnabled ? "crt-scanlines crt-glow" : "",
        crtEnabled && flickerEnabled ? "crt-flicker" : "",
        criticalBanner ? "crt-critical-distort" : "",
      ].join(" ")}
    >
      {!bootDone && <BootSequence onDone={() => setBootDone(true)} />}

      <header className="border-b border-[#244A29] bg-[#070D08] px-4 py-2.5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-wider">
                WIFI GUARD // REAL-TIME DEFENDER
              </span>
              <span className="border border-[#244A29] bg-[#09110A] px-1.5 py-0.5 text-[10px] text-[#8BAF8C]">
                DOS-CRT v2.0
              </span>
            </div>
            <div className="text-[11px] text-[#8BAF8C]">
              WIRELESS IMPERSONATION &amp; PASSIVE ATTACK DETECTION WORKSTATION
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={`border px-2 py-0.5 ${
                monitorRunning
                  ? "border-[#70FF80] text-[#70FF80]"
                  : "border-[#244A29] text-[#8BAF8C]"
              }`}
            >
              MON: {monitorRunning ? "ACTIVE" : "IDLE"}
            </span>
            <span
              className={`border px-2 py-0.5 ${
                wsConnected
                  ? "border-[#70FF80] text-[#70FF80]"
                  : "border-amber-500/60 text-amber-300"
              }`}
            >
              WS: {wsConnected ? "ONLINE" : "OFFLINE"}
            </span>
            {demoActive && (
              <span className="border border-amber-500/70 bg-amber-950/30 px-2 py-0.5 text-amber-300">
                DEMO_PCAP ACTIVE
              </span>
            )}
          </div>
        </div>

        <nav className="mx-auto mt-2.5 flex max-w-7xl flex-wrap gap-1.5">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                isActive
                  ? "border border-[#70FF80] bg-[#132B17] px-2.5 py-1 text-xs font-bold text-[#70FF80]"
                  : "border border-[#244A29] bg-[#050805] px-2.5 py-1 text-xs text-[#8BAF8C] hover:border-[#70FF80] hover:text-[#70FF80]"
              }
            >
              [{item.label}]
            </NavLink>
          ))}
        </nav>
      </header>

      {criticalBanner && (
        <div className="border-b border-red-500 bg-red-950/50 px-4 py-2 text-xs text-red-200">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <span className="font-bold">{criticalBanner}</span>
            <button
              className="border border-red-400 px-2 py-0.5 text-[11px] hover:bg-red-900/60"
              onClick={() => setCriticalBanner(null)}
            >
              [ DISMISS ]
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-4 p-4">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/monitor" element={<MonitorPage />} />
          <Route path="/rogue" element={<RogueApPage />} />
          <Route path="/events" element={<AttacksAndEventsPage />} />
          <Route
            path="/topology"
            element={<DevicesAndTopologyPage refreshSignal={refreshSignal} />}
          />
          <Route
            path="/response"
            element={
              <ResponseAndReportsPage
                refreshSignal={refreshSignal}
                onChanged={bumpRefresh}
              />
            }
          />
          <Route
            path="/settings"
            element={<SettingsPage onSettingsChanged={setSettings} />}
          />
        </Routes>

        <DosTerminalBar onCommandExecuted={bumpRefresh} />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
