import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, getWsUrl } from "../api";
import { SeverityBadge } from "../components/SeverityBadge";
import type { DashboardSummary } from "../types";

export function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const load = async () => {
    try {
      setData(await api.dashboard());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
    }
  };

  useEffect(() => {
    void load();
    const ws = new WebSocket(getWsUrl());
    ws.onmessage = () => void load();
    return () => ws.close();
  }, []);

  if (error) {
    return (
      <div className="border-2 border-[#111111] bg-[#D91E18] p-5 text-xs font-bold text-white shadow-[3px_3px_0px_#111111]">
        ERR // BACKEND DISCONNECTED: {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="crt-panel p-6 text-xs font-bold uppercase text-[#575752]">
        LOADING SYSTEM TELEMETRY...
      </div>
    );
  }

  const iface = data.interfaces[0];
  const stats = [
    { label: "TOTAL APs", val: data.total_aps, to: "/monitor", inverted: true },
    { label: "TRUSTED APs", val: data.trusted_aps, to: "/rogue", inverted: false },
    { label: "UNKNOWN APs", val: data.unknown_aps, to: "/monitor", inverted: false },
    { label: "SUSPICIOUS", val: data.suspicious_aps, to: "/rogue", inverted: false },
    { label: "ROGUE / EVIL TWIN", val: data.rogue_aps, to: "/rogue", inverted: false },
    { label: "SECURITY EVENTS", val: data.total_events, to: "/events", inverted: false },
    { label: "CRITICAL ALERTS", val: data.critical_events, to: "/events", inverted: false },
  ];

  const barMax = Math.max(
    1,
    data.total_aps,
    data.trusted_aps,
    data.unknown_aps,
    data.suspicious_aps,
    data.rogue_aps,
    data.total_events,
    data.critical_events
  );
  const bars = [
    { label: "TOT", val: data.total_aps, style: "bg-[#111111]" },
    { label: "TRS", val: data.trusted_aps, style: "bg-[#111111]" },
    { label: "UNK", val: data.unknown_aps, style: "bg-[#FF551A]" },
    { label: "SUS", val: data.suspicious_aps, style: "brutal-hatch border-2 border-[#111111]" },
    { label: "ROG", val: data.rogue_aps, style: "bg-[#D91E18]" },
    { label: "EVT", val: data.total_events, style: "bg-[#111111]" },
    { label: "CRT", val: data.critical_events, style: "bg-[#FF551A]" },
  ];

  return (
    <div className="space-y-5">
      {/* Brutalist Oversized Header + Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[#111111] pb-4">
        <div>
          <h1 className="font-dos text-4xl font-extrabold uppercase tracking-tight text-[#FF551A] leading-none">
            DASHBOARD
          </h1>
          <p className="mt-1.5 font-mono text-xs font-bold uppercase text-[#575752]">
            {data.monitoring ? "MONITORING ACTIVE" : "STANDBY"} // ADAPTER:{" "}
            <span className="text-[#111111]">{iface?.name || "NONE"}</span> ({iface?.os_name || "?"})
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => void api.scanOnce().then(load)}
            className="dos-btn-primary px-4 py-2"
          >
            SCAN NOW
          </button>
          {data.monitoring ? (
            <button
              type="button"
              onClick={() => void api.stopMonitor().then(load)}
              className="dos-btn px-4 py-2"
            >
              STOP MONITOR
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void api.startMonitor().then(load)}
              className="dos-btn px-4 py-2"
            >
              START MONITOR
            </button>
          )}
        </div>
      </div>

      {/* Brutalist Asymmetric Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {stats.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => navigate(s.to)}
            className={
              s.inverted
                ? "border-2 border-[#111111] bg-[#111111] p-3 text-left text-white shadow-[3px_3px_0px_#FF551A] cursor-pointer hover:translate-x-[-1px] hover:translate-y-[-1px]"
                : "crt-panel p-3 text-left cursor-pointer hover:bg-[#F5F5F0]"
            }
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[10px] font-bold uppercase ${
                  s.inverted ? "text-white/70" : "text-[#575752]"
                }`}
              >
                {s.label}
              </span>
              <span className="inline-block h-2.5 w-2.5 bg-[#FF551A]" />
            </div>
            <div className="mt-2 font-dos text-3xl font-extrabold leading-none">
              {String(s.val).padStart(2, "0")}
            </div>
          </button>
        ))}
      </div>

      {/* Brutalist Middle Grid: Analytics Bar Chart + Orange Telemetry Block */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="crt-panel p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between border-b-2 border-[#111111] pb-2">
            <h2 className="font-dos text-sm uppercase">SIGNAL &amp; THREAT ANALYTICS</h2>
            <span className="font-mono text-[10px] font-bold uppercase text-[#575752]">
              LIVE TELEMETRY DISTRIBUTION
            </span>
          </div>
          <div className="flex h-40 items-end gap-3 pt-4">
            {bars.map((b) => {
              const pct = Math.max(8, Math.round((b.val / barMax) * 100));
              return (
                <div key={b.label} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-[10px] font-bold">{b.val}</span>
                  <div
                    className={`w-full ${b.style}`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="font-mono text-[10px] font-bold text-[#575752]">
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-2 border-[#111111] bg-[#FF551A] p-4 text-[#111111] shadow-[3px_3px_0px_#111111] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b-2 border-[#111111] pb-2">
              <span className="font-dos text-sm uppercase">ACTIVE INTERFACE</span>
              <span className="bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                {iface?.state || "UNKNOWN"}
              </span>
            </div>
            <div className="mt-3 font-dos text-2xl font-extrabold uppercase break-all">
              {iface?.current_ssid || iface?.name || "NO ADAPTER"}
            </div>
            <div className="mt-1 font-mono text-xs font-bold">
              BSSID: {iface?.current_bssid || "—"} | CH: {iface?.current_channel || "—"}
            </div>
          </div>

          <div className="mt-4 border-t-2 border-[#111111] pt-2 font-mono text-[11px] font-bold">
            MODE: {iface?.monitor_capable ? "MONITOR CAPABLE" : "OS DISCOVERY / PCAP"}
          </div>
        </div>
      </div>

      {/* Hardware Capability Note */}
      {iface?.capability_note && (
        <div className="crt-panel p-3 text-xs">
          <span className="bg-[#111111] px-1.5 py-0.5 font-mono font-bold text-white mr-2">
            HARDWARE_INFO
          </span>
          <span className="font-mono text-[#575752]">{iface.capability_note}</span>
        </div>
      )}

      {/* Recent Threat Events */}
      <div className="crt-panel p-4">
        <div className="flex items-center justify-between border-b-2 border-[#111111] pb-2">
          <h2 className="font-dos text-sm uppercase">RECENT SECURITY EVENTS</h2>
          <button
            type="button"
            onClick={() => navigate("/events")}
            className="dos-btn px-3 py-1 text-[10px]"
          >
            OPEN EVENT CENTER
          </button>
        </div>

        {data.recent_events.length === 0 ? (
          <p className="mt-3 font-mono text-xs text-[#575752]">
            No security events recorded. Run SCAN NOW for live OS discovery or test detection with DEMO PCAP REPLAY in Live Wi-Fi.
          </p>
        ) : (
          <div className="mt-3 space-y-2 text-xs">
            {data.recent_events.map((ev) => (
              <div
                key={ev.event_id}
                className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#111111] bg-[#F5F5F0] p-2.5"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <SeverityBadge level={ev.severity} />
                    {Boolean(ev.is_demo) && (
                      <span className="border-2 border-[#111111] bg-[#FF551A] px-1.5 py-0.5 text-[9px] font-extrabold text-[#111111]">
                        DEMO
                      </span>
                    )}
                    <span className="font-bold uppercase">{ev.event_type}</span>
                  </div>
                  <p className="font-mono text-[#575752]">{ev.summary}</p>
                </div>
                <span className="font-mono text-[10px] font-bold text-[#575752]">
                  {new Date(ev.created_at).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
