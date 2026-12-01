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
      <div className="crt-panel p-5 text-xs text-[#FF4D4D]">
        ERR // BACKEND DISCONNECTED: {error}
      </div>
    );
  }

  if (!data) {
    return <div className="crt-panel p-6 text-xs text-[#8BAF8C]">LOADING SYSTEM TELEMETRY...</div>;
  }

  const iface = data.interfaces[0];
  const stats = [
    { label: "TOTAL APs", val: data.total_aps, to: "/monitor" },
    { label: "TRUSTED APs", val: data.trusted_aps, to: "/rogue" },
    { label: "UNKNOWN APs", val: data.unknown_aps, to: "/monitor" },
    { label: "SUSPICIOUS", val: data.suspicious_aps, to: "/rogue" },
    { label: "ROGUE / EVIL TWIN", val: data.rogue_aps, to: "/rogue" },
    { label: "SECURITY EVENTS", val: data.total_events, to: "/events" },
    { label: "CRITICAL ALERTS", val: data.critical_events, to: "/events" },
  ];

  return (
    <div className="space-y-5">
      {/* Adapter & Monitor Control Banner */}
      <div className="crt-panel flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="space-y-1 text-xs">
          <div className="font-dos text-[11px] text-[#70FF80] crt-glow">
            SYSTEM DASHBOARD // {data.monitoring ? "MONITORING ACTIVE" : "STANDBY"}
          </div>
          <p className="text-[#8BAF8C]">
            ADAPTER: <span className="text-[#70FF80]">{iface?.name || "NONE"}</span> ({iface?.os_name || "?"}) ·
            STATE: <span className="text-[#70FF80]">{iface?.state || "UNKNOWN"}</span> ·
            MONITOR MODE: <span className="text-[#70FF80]">{iface?.monitor_capable ? "SUPPORTED" : "OS DISCOVERY / PCAP"}</span>
          </p>
          {iface?.current_ssid && (
            <p className="text-[#8BAF8C]">
              CURRENT SSID: <span className="text-[#70FF80]">{iface.current_ssid}</span> ({iface.current_bssid}) CH {iface.current_channel}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => void api.scanOnce().then(load)}
            className="dos-btn-primary px-3 py-1.5"
          >
            [SCAN NOW]
          </button>
          {data.monitoring ? (
            <button type="button" onClick={() => void api.stopMonitor().then(load)} className="dos-btn px-3 py-1.5">
              [STOP MONITOR]
            </button>
          ) : (
            <button type="button" onClick={() => void api.startMonitor().then(load)} className="dos-btn px-3 py-1.5">
              [START MONITOR]
            </button>
          )}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {stats.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => navigate(s.to)}
            className="crt-panel p-3 text-left cursor-pointer"
          >
            <div className="text-[10px] text-[#8BAF8C]">{s.label}</div>
            <div className="mt-2 font-dos text-lg text-[#70FF80] crt-glow">{s.val}</div>
          </button>
        ))}
      </div>

      {/* Hardware Capability Note */}
      {iface?.capability_note && (
        <div className="crt-panel border-[#244A29] p-3 text-xs text-[#8BAF8C]">
          <span className="font-bold text-[#70FF80]">HARDWARE_INFO&gt; </span>
          {iface.capability_note}
        </div>
      )}

      {/* Recent Threat Events */}
      <div className="crt-panel p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-dos text-[10px] text-[#70FF80]">RECENT SECURITY EVENTS</h2>
          <button type="button" onClick={() => navigate("/events")} className="dos-btn px-2.5 py-1 text-[10px]">
            OPEN EVENT CENTER
          </button>
        </div>

        {data.recent_events.length === 0 ? (
          <p className="mt-3 text-xs text-[#8BAF8C]">
            No security events recorded. Run [SCAN NOW] for live OS discovery or test detection with [DEMO PCAP] in Live Monitor.
          </p>
        ) : (
          <div className="mt-3 space-y-2 text-xs">
            {data.recent_events.map((ev) => (
              <div key={ev.event_id} className="flex flex-wrap items-center justify-between gap-2 border border-[#244A29] bg-[#050805] p-2.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <SeverityBadge level={ev.severity} />
                    {Boolean(ev.is_demo) && (
                      <span className="border border-[#FFB000] px-1.5 py-0.5 text-[9px] text-[#FFB000]">DEMO</span>
                    )}
                    <span className="font-bold text-[#70FF80]">{ev.event_type}</span>
                  </div>
                  <p className="text-[#8BAF8C]">{ev.summary}</p>
                </div>
                <span className="text-[10px] text-[#8BAF8C]">{new Date(ev.created_at).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
