import { useEffect, useState } from "react";
import { api, getWsUrl } from "../api";
import RotatingEarth from "../components/RotatingEarth";
import { SeverityBadge } from "../components/SeverityBadge";
import type { AccessPoint, DashboardSummary } from "../types";

function getVerdictReason(ap: AccessPoint): string {
  if (ap.trust_status === "ROGUE") {
    return `Malicious / Rogue AP detected (score ${ap.suspicion_score}/100) — possible Evil Twin or impersonation.`;
  }
  if (ap.trust_status === "SUSPICIOUS") {
    return `Suspicious characteristics (score ${ap.suspicion_score}/100) — check security/BSSID.`;
  }
  const sec = (ap.security || "").toUpperCase();
  if (sec.includes("OPEN") || sec.includes("NONE") || sec.includes("WEP")) {
    return `Weak/unencrypted security (${ap.security}) — unsafe to connect.`;
  }
  if (ap.trust_status === "TRUSTED") {
    return "Verified against trusted baseline.";
  }
  return "Not in trusted baseline yet; verify SSID/BSSID before connecting.";
}

export function WifiDetectorPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [aps, setAps] = useState<AccessPoint[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const load = async () => {
    try {
      const [dash, list] = await Promise.all([
        api.dashboard(),
        api.accessPoints(filter, search),
      ]);
      setSummary(dash);
      setAps(list);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Failed to connect to backend.");
    }
  };

  useEffect(() => {
    void load();
    const ws = new WebSocket(getWsUrl());
    ws.onmessage = () => void load();
    return () => ws.close();
  }, [filter, search]);

  const handleScan = async () => {
    setScanning(true);
    setStatusMsg("Scanning nearby Wi-Fi networks...");
    try {
      const r = await api.scanOnce();
      setStatusMsg(
        r.error
          ? `ERROR: ${r.error}`
          : `Scan complete: ${r.aps_observed} Wi-Fi network(s) detected, ${r.events_generated} alert(s) flagged.`
      );
      await load();
    } finally {
      setScanning(false);
    }
  };

  const handleMarkTrusted = async (ap: AccessPoint) => {
    await api.addTrusted({
      ssid: ap.ssid,
      bssid: ap.bssid,
      security: ap.security,
      channel: ap.channel,
      notes: "Marked safe from Wi-Fi Detector",
    });
    setStatusMsg(`Marked "${ap.ssid}" (${ap.bssid}) as TRUSTED.`);
    await load();
  };

  const iface = summary?.interfaces?.[0];
  const maliciousCount = (summary?.rogue_aps ?? 0) + (summary?.suspicious_aps ?? 0);
  const weakSecurityCount = aps.filter((a) => {
    const s = (a.security || "").toUpperCase();
    return s.includes("OPEN") || s.includes("NONE") || s.includes("WEP");
  }).length;
  const lastSeen = aps[0]?.last_seen
    ? new Date(aps[0].last_seen).toLocaleTimeString()
    : "—";

  return (
    <div className="space-y-5">
      {/* Header & Main Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[#111111] pb-4">
        <div>
          <h1 className="font-dos text-4xl font-extrabold uppercase tracking-tight text-[#FF551A] leading-none">
            WIFI DETECTOR
          </h1>
          <p className="mt-1.5 font-mono text-xs font-bold uppercase text-[#575752]">
            DETECT ALL NEARBY WI-FI // IDENTIFY MALICIOUS SSIDs // GENERATE REPORT
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            disabled={scanning}
            onClick={() => void handleScan()}
            className="dos-btn-primary px-4 py-2"
          >
            {scanning ? "SCANNING..." : "SCAN ALL WI-FI"}
          </button>
          <a
            href={api.exportPdfUrl()}
            target="_blank"
            rel="noreferrer"
            className="dos-btn px-3 py-2 bg-[#111111] text-white"
          >
            PDF REPORT
          </a>
          <a
            href={api.exportJsonUrl()}
            target="_blank"
            rel="noreferrer"
            className="dos-btn px-3 py-2"
          >
            JSON REPORT
          </a>
        </div>
      </div>

      {statusMsg && (
        <div className="border-2 border-[#111111] bg-[#111111] p-3 font-mono text-xs font-bold text-[#FF551A]">
          &gt; {statusMsg}
        </div>
      )}

      {/* Summary Stat Cards + Interactive Globe */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 items-stretch">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:grid-rows-2 lg:col-span-2 h-full">
          <div className="border-2 border-[#111111] bg-[#111111] p-3 text-white shadow-[3px_3px_0px_#FF551A] flex flex-col justify-between">
            <div className="text-[10px] font-bold uppercase text-white/70">TOTAL WI-FI</div>
            <div className="mt-1 font-dos text-3xl font-extrabold">
              {String(summary?.total_aps ?? 0).padStart(2, "0")}
            </div>
          </div>
          <div className="crt-panel p-3 flex flex-col justify-between">
            <div className="text-[10px] font-bold uppercase text-[#575752]">MALICIOUS / ROGUE</div>
            <div className="mt-1 font-dos text-3xl font-extrabold text-[#D91E18]">
              {String(summary?.rogue_aps ?? 0).padStart(2, "0")}
            </div>
          </div>
          <div className="crt-panel p-3 flex flex-col justify-between">
            <div className="text-[10px] font-bold uppercase text-[#575752]">SUSPICIOUS</div>
            <div className="mt-1 font-dos text-3xl font-extrabold text-[#FF551A]">
              {String(summary?.suspicious_aps ?? 0).padStart(2, "0")}
            </div>
          </div>
          <div className="crt-panel p-3 flex flex-col justify-between">
            <div className="text-[10px] font-bold uppercase text-[#575752]">SAFE / TRUSTED</div>
            <div className="mt-1 font-dos text-3xl font-extrabold">
              {String(summary?.trusted_aps ?? 0).padStart(2, "0")}
            </div>
          </div>
          <div className="border-2 border-[#111111] bg-[#FF551A] p-3 text-[#111111] shadow-[3px_3px_0px_#111111] sm:col-span-2 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-[#111111]/30 pb-1">
              <span className="text-[10px] font-bold uppercase">THREAT STATUS</span>
              <span className="bg-[#111111] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                {iface?.state ? iface.state.toUpperCase() : "READY"}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <div className="font-dos text-2xl font-extrabold uppercase leading-none">
                  {maliciousCount > 0 ? `${maliciousCount} FLAGGED` : "CLEAR"}
                </div>
                <div className="mt-1.5 font-mono text-[10px] font-bold space-y-0.5">
                  <div>ADAPTER: {iface?.name || "N/A"}</div>
                  <div>
                    LINK: {iface?.current_ssid || "DISCONNECTED"}
                    {iface?.current_channel ? ` (CH ${iface.current_channel})` : ""}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                <div className="border border-[#111111] bg-white/85 px-2 py-1">
                  <div className="text-[#575752] font-bold">UNKNOWN</div>
                  <div className="font-extrabold text-xs">{summary?.unknown_aps ?? 0}</div>
                </div>
                <div className="border border-[#111111] bg-white/85 px-2 py-1">
                  <div className="text-[#575752] font-bold">OPEN/WEAK</div>
                  <div className="font-extrabold text-xs">{weakSecurityCount}</div>
                </div>
                <div className="border border-[#111111] bg-white/85 px-2 py-1">
                  <div className="text-[#575752] font-bold">ALERTS</div>
                  <div className="font-extrabold text-xs">
                    {summary?.total_events ?? 0} ({summary?.critical_events ?? 0} CRIT)
                  </div>
                </div>
                <div className="border border-[#111111] bg-white/85 px-2 py-1">
                  <div className="text-[#575752] font-bold">LAST SCAN</div>
                  <div className="font-extrabold text-xs truncate">{lastSeen}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <RotatingEarth width={380} height={210} />
      </div>

      {/* Search & Filter */}
      <div className="crt-panel flex flex-wrap gap-3 p-3 text-xs">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search SSID, BSSID, or Vendor..."
          className="dos-input flex-1 min-w-[220px] font-mono"
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="dos-input font-mono font-bold"
        >
          <option value="ALL">ALL WI-FI</option>
          <option value="ROGUE">MALICIOUS / ROGUE</option>
          <option value="SUSPICIOUS">SUSPICIOUS</option>
          <option value="UNKNOWN">UNKNOWN</option>
          <option value="TRUSTED">SAFE / TRUSTED</option>
        </select>
      </div>

      {/* Detected Wi-Fi Table */}
      <div className="crt-panel overflow-x-auto p-3 text-xs">
        {aps.length === 0 ? (
          <div className="py-8 text-center font-mono text-[#575752]">
            No Wi-Fi networks detected yet. Click <strong>SCAN ALL WI-FI</strong> above to scan nearby networks.
          </div>
        ) : (
          <table className="w-full text-left font-mono">
            <thead className="border-b-2 border-[#111111] text-[#575752]">
              <tr>
                <th className="py-2 pr-3">SSID (WI-FI NAME)</th>
                <th className="py-2 pr-3">BSSID (MAC)</th>
                <th className="py-2 pr-3">SIG / CH</th>
                <th className="py-2 pr-3">SECURITY</th>
                <th className="py-2 pr-3">VENDOR</th>
                <th className="py-2 pr-3">VERDICT</th>
                <th className="py-2 pr-3">DETECTION REASON</th>
                <th className="py-2">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111111]/20">
              {aps.map((ap) => (
                <tr key={ap.bssid} className="hover:bg-[#F5F5F0]">
                  <td className="py-2 pr-3 font-bold text-[#111111]">
                    {ap.ssid || "<HIDDEN SSID>"}
                  </td>
                  <td className="py-2 pr-3">{ap.bssid}</td>
                  <td className="py-2 pr-3">
                    {ap.signal_strength}% / CH {ap.channel}
                  </td>
                  <td className="py-2 pr-3 font-bold">{ap.security}</td>
                  <td className="py-2 pr-3 text-[#575752]">{ap.vendor}</td>
                  <td className="py-2 pr-3">
                    <SeverityBadge level={ap.trust_status} />
                  </td>
                  <td className="py-2 pr-3 text-[#575752] max-w-xs">
                    {getVerdictReason(ap)}
                  </td>
                  <td className="py-2">
                    {ap.trust_status !== "TRUSTED" && (
                      <button
                        type="button"
                        onClick={() => void handleMarkTrusted(ap)}
                        className="dos-btn px-2 py-1 text-[10px]"
                      >
                        MARK SAFE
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
