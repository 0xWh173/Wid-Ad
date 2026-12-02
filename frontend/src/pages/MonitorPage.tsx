import { useEffect, useState } from "react";
import { api, getWsUrl } from "../api";
import { SeverityBadge } from "../components/SeverityBadge";
import type { AccessPoint, WirelessInterface } from "../types";

export function MonitorPage() {
  const [aps, setAps] = useState<AccessPoint[]>([]);
  const [ifaces, setIfaces] = useState<WirelessInterface[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    const [a, i] = await Promise.all([api.accessPoints(filter, search), api.interfaces()]);
    setAps(a);
    setIfaces(i);
  };

  useEffect(() => {
    void load();
    const ws = new WebSocket(getWsUrl());
    ws.onmessage = () => void load();
    return () => ws.close();
  }, [filter, search]);

  const handleScan = async () => {
    setStatusMsg("Executing OS wireless discovery...");
    const r = await api.scanOnce();
    setStatusMsg(
      r.error
        ? `ERROR: ${r.error}`
        : `Scan complete: ${r.aps_observed} AP(s) observed, ${r.events_generated} event(s).`
    );
    await load();
  };

  const handleDemo = async () => {
    setStatusMsg("Replaying controlled 802.11 Scapy PCAP fixture [DEMO]...");
    const r = await api.demoReplay();
    setStatusMsg(
      `Demo replay complete: ${r.aps_observed} AP(s), ${r.events_generated} alert(s) [LABELED DEMO].`
    );
    await load();
  };

  const handleTrust = async (ap: AccessPoint) => {
    await api.addTrusted({
      ssid: ap.ssid,
      bssid: ap.bssid,
      security: ap.security,
      channel: ap.channel,
      notes: "Trusted from Live Monitor",
    });
    setStatusMsg(`Registered ${ap.ssid} (${ap.bssid}) as TRUSTED.`);
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="crt-panel flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
        <div>
          <h1 className="font-dos text-2xl font-extrabold uppercase text-[#FF551A]">
            LIVE WI-FI MONITORING
          </h1>
          <p className="mt-1 font-mono text-[#575752]">
            Real wireless discovery + explicit Scapy PCAP demonstration mode (never mixed silently).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void handleScan()} className="dos-btn-primary px-3 py-1.5">
            OS SCAN
          </button>
          <button
            type="button"
            onClick={() => void handleDemo()}
            className="dos-btn px-3 py-1.5 border-[#111111] bg-[#111111] text-[#FF551A]"
          >
            DEMO PCAP REPLAY
          </button>
          <button
            type="button"
            onClick={() => void api.clearDemo().then(load)}
            className="dos-btn px-3 py-1.5"
          >
            CLEAR DEMO
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="border-2 border-[#111111] bg-[#111111] p-3 font-mono text-xs font-bold text-[#FF551A]">
          &gt; {statusMsg}
        </div>
      )}

      {/* Hardware Interfaces */}
      <div className="crt-panel p-3 text-xs">
        <div className="font-dos text-xs font-extrabold uppercase">DETECTED WIRELESS INTERFACES</div>
        {ifaces.map((i) => (
          <div key={i.name} className="mt-1 font-mono text-[#575752]">
            <span className="font-bold text-[#111111]">{i.name}</span> [{i.os_name}] · MAC=
            {i.mac_address || "N/A"} · STATE={i.state} · MONITOR=
            {i.monitor_capable ? "YES" : "NO"} — {i.capability_note}
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="crt-panel flex flex-wrap gap-3 p-3 text-xs">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search SSID, BSSID, or OUI vendor..."
          className="dos-input flex-1 min-w-[200px] font-mono"
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="dos-input font-mono font-bold"
        >
          <option value="ALL">ALL STATUS</option>
          <option value="TRUSTED">TRUSTED</option>
          <option value="UNKNOWN">UNKNOWN</option>
          <option value="SUSPICIOUS">SUSPICIOUS</option>
          <option value="ROGUE">ROGUE</option>
        </select>
      </div>

      {/* AP Table */}
      <div className="crt-panel overflow-x-auto p-3 text-xs">
        {aps.length === 0 ? (
          <p className="py-6 text-center font-mono text-[#575752]">No access points observed yet.</p>
        ) : (
          <table className="w-full text-left font-mono">
            <thead className="border-b-2 border-[#111111] text-[#575752]">
              <tr>
                <th className="py-2 pr-3">SSID</th>
                <th className="py-2 pr-3">BSSID</th>
                <th className="py-2 pr-3">CH / BAND</th>
                <th className="py-2 pr-3">SIG</th>
                <th className="py-2 pr-3">SECURITY</th>
                <th className="py-2 pr-3">VENDOR (OUI)</th>
                <th className="py-2 pr-3">TRUST</th>
                <th className="py-2">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111111]/20">
              {aps.map((ap) => (
                <tr key={ap.bssid} className="hover:bg-[#F5F5F0]">
                  <td className="py-2 pr-3 font-bold text-[#111111]">
                    {ap.ssid}{" "}
                    {Boolean(ap.is_demo) && (
                      <span className="border border-[#111111] bg-[#FF551A] px-1 text-[9px] font-extrabold text-[#111111]">
                        DEMO
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3">{ap.bssid}</td>
                  <td className="py-2 pr-3">
                    {ap.channel} ({ap.frequency_band})
                  </td>
                  <td className="py-2 pr-3">{ap.signal_strength}%</td>
                  <td className="py-2 pr-3">{ap.security}</td>
                  <td className="py-2 pr-3 text-[#575752]">{ap.vendor}</td>
                  <td className="py-2 pr-3">
                    <SeverityBadge level={ap.trust_status} />
                  </td>
                  <td className="py-2">
                    {ap.trust_status !== "TRUSTED" && (
                      <button
                        type="button"
                        onClick={() => void handleTrust(ap)}
                        className="dos-btn px-2 py-0.5 text-[10px]"
                      >
                        TRUST
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
