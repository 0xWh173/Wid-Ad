import { useEffect, useState } from "react";
import { api } from "../api";
import { SeverityBadge } from "../components/SeverityBadge";
import type { AccessPoint, SecurityEvent, TrustedNetwork } from "../types";

export function AdminPanelPage() {
  const [aps, setAps] = useState<AccessPoint[]>([]);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [trusted, setTrusted] = useState<TrustedNetwork[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Custom mock Wi-Fi form
  const [ssid, setSsid] = useState("FreeAirport_EvilTwin");
  const [bssid, setBssid] = useState("DE:AD:BE:EF:99:01");
  const [security, setSecurity] = useState("OPEN");
  const [channel, setChannel] = useState(6);
  const [verdict, setVerdict] = useState<"ROGUE" | "SUSPICIOUS" | "UNKNOWN">("ROGUE");

  const load = async () => {
    try {
      const [a, e, t] = await Promise.all([
        api.accessPoints("ALL", ""),
        api.events("ALL", ""),
        api.trustedNetworks(),
      ]);
      setAps(a);
      setEvents(e);
      setTrusted(t);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to load admin data.");
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handlePresetMock = async () => {
    await api.adminGenerateMock();
    setStatusMsg("Generated preset malicious Evil Twin & Deauth mock Wi-Fi data.");
    await load();
  };

  const handleCustomMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ssid.trim()) return;
    await api.adminGenerateMock({
      ssid: ssid.trim(),
      bssid: bssid.trim() || "DE:AD:BE:EF:13:37",
      security,
      channel,
      trust_status: verdict,
      reason: `Admin mock ${verdict} Wi-Fi (${security}) on CH ${channel}`,
    });
    setStatusMsg(`Injected mock ${verdict} Wi-Fi "${ssid.trim()}".`);
    await load();
  };

  const handleClearDemo = async () => {
    await api.clearDemo();
    setStatusMsg("Cleared all mock/demo data. Real scan records preserved.");
    await load();
  };

  const handleClearHistory = async () => {
    await api.adminClearAll(false);
    setStatusMsg("Deleted all Wi-Fi scan history and security events (trusted baseline kept).");
    await load();
  };

  const handleFactoryReset = async () => {
    await api.adminClearAll(true);
    setStatusMsg("Deleted ALL data including trusted Wi-Fi baseline.");
    await load();
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="border-b-2 border-[#111111] pb-4">
        <h1 className="font-dos text-4xl font-extrabold uppercase text-[#FF551A] leading-none">
          ADMIN PANEL
        </h1>
        <p className="mt-1.5 font-mono font-bold uppercase text-[#575752]">
          MANAGE ALL DATA // GENERATE MOCK MALICIOUS WI-FI // CLEAR OR DELETE RECORDS
        </p>
      </div>

      {statusMsg && (
        <div className="border-2 border-[#111111] bg-[#111111] p-3 font-mono font-bold text-[#FF551A]">
          &gt; {statusMsg}
        </div>
      )}

      {/* Mock Data Generation */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="crt-panel p-4 space-y-3">
          <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
            1. GENERATE MOCK MALICIOUS WI-FI
          </h2>
          <p className="font-mono text-[#575752]">
            Quickly inject a simulated Evil Twin / Rogue Wi-Fi network for testing detection and report generation.
          </p>
          <button
            type="button"
            onClick={() => void handlePresetMock()}
            className="dos-btn-primary px-4 py-2"
          >
            + GENERATE PRESET MALICIOUS WI-FI
          </button>

          <form onSubmit={handleCustomMock} className="mt-3 space-y-2 border-t-2 border-[#111111] pt-3 font-mono">
            <div className="font-bold uppercase text-[#111111]">INJECT CUSTOM MOCK WI-FI</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={ssid}
                onChange={(e) => setSsid(e.target.value)}
                placeholder="Mock SSID"
                className="dos-input"
              />
              <input
                value={bssid}
                onChange={(e) => setBssid(e.target.value)}
                placeholder="DE:AD:BE:EF:99:01"
                className="dos-input"
              />
              <select
                value={security}
                onChange={(e) => setSecurity(e.target.value)}
                className="dos-input font-bold"
              >
                <option value="OPEN">OPEN (UNENCRYPTED)</option>
                <option value="WEP">WEP (WEAK)</option>
                <option value="WPA2">WPA2</option>
                <option value="WPA3">WPA3</option>
              </select>
              <select
                value={verdict}
                onChange={(e) => setVerdict(e.target.value as "ROGUE" | "SUSPICIOUS" | "UNKNOWN")}
                className="dos-input font-bold"
              >
                <option value="ROGUE">ROGUE (MALICIOUS)</option>
                <option value="SUSPICIOUS">SUSPICIOUS</option>
                <option value="UNKNOWN">UNKNOWN</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={177}
                value={channel}
                onChange={(e) => setChannel(Number(e.target.value))}
                className="dos-input w-24"
              />
              <button type="submit" className="dos-btn px-4 py-1.5">
                + INJECT CUSTOM WI-FI
              </button>
            </div>
          </form>
        </div>

        {/* Bulk Delete Controls */}
        <div className="crt-panel p-4 space-y-3">
          <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
            2. DELETE &amp; RESET DATA
          </h2>
          <p className="font-mono text-[#575752]">
            Remove mock data, clear scan history, or reset the entire database.
          </p>
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void handleClearDemo()}
              className="dos-btn px-4 py-2 text-left"
            >
              CLEAR MOCK / DEMO DATA ONLY (KEEP REAL SCANS)
            </button>
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              className="dos-btn px-4 py-2 text-left border-[#111111] bg-[#FF551A] text-[#111111]"
            >
              DELETE ALL SCAN HISTORY &amp; EVENTS (KEEP TRUSTED)
            </button>
            <button
              type="button"
              onClick={() => void handleFactoryReset()}
              className="border-2 border-[#111111] bg-[#D91E18] px-4 py-2 text-left font-extrabold uppercase text-white hover:bg-[#111111] cursor-pointer"
            >
              DELETE EVERYTHING (FACTORY RESET)
            </button>
          </div>
        </div>
      </div>

      {/* Stored Access Points */}
      <div className="crt-panel p-4">
        <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
          STORED WI-FI RECORDS ({aps.length})
        </h2>
        {aps.length === 0 ? (
          <p className="mt-3 font-mono text-[#575752]">No Wi-Fi records in database.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left font-mono">
              <thead className="border-b-2 border-[#111111] text-[#575752]">
                <tr>
                  <th className="py-1.5 pr-3">SSID</th>
                  <th className="py-1.5 pr-3">BSSID</th>
                  <th className="py-1.5 pr-3">SECURITY</th>
                  <th className="py-1.5 pr-3">VERDICT</th>
                  <th className="py-1.5 pr-3">SOURCE</th>
                  <th className="py-1.5">DELETE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111111]/20">
                {aps.map((ap) => (
                  <tr key={ap.bssid}>
                    <td className="py-1.5 pr-3 font-bold">{ap.ssid || "<HIDDEN>"}</td>
                    <td className="py-1.5 pr-3">{ap.bssid}</td>
                    <td className="py-1.5 pr-3">{ap.security}</td>
                    <td className="py-1.5 pr-3">
                      <SeverityBadge level={ap.trust_status} />
                    </td>
                    <td className="py-1.5 pr-3">{ap.is_demo ? "MOCK" : "REAL SCAN"}</td>
                    <td className="py-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminDeleteAp(ap.bssid).then(async () => {
                            setStatusMsg(`Deleted AP ${ap.bssid}.`);
                            await load();
                          })
                        }
                        className="dos-btn px-2 py-0.5 text-[10px]"
                      >
                        DEL
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stored Security Events & Trusted Networks */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="crt-panel p-4">
          <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
            STORED ALERTS ({events.length})
          </h2>
          <div className="mt-3 max-h-60 overflow-y-auto space-y-1.5 font-mono">
            {events.length === 0 ? (
              <div className="text-[#575752]">No alerts stored.</div>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.event_id}
                  className="flex items-center justify-between gap-2 border-2 border-[#111111] bg-[#F5F5F0] px-2.5 py-1.5"
                >
                  <div className="truncate">
                    <SeverityBadge level={ev.severity} />{" "}
                    <span className="font-bold">{ev.ssid || ev.bssid}</span> — {ev.summary}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void api.adminDeleteEvent(ev.event_id).then(async () => {
                        setStatusMsg(`Deleted alert ${ev.event_id}.`);
                        await load();
                      })
                    }
                    className="dos-btn px-2 py-0.5 text-[10px] shrink-0"
                  >
                    DEL
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="crt-panel p-4">
          <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
            TRUSTED BASELINE ({trusted.length})
          </h2>
          <div className="mt-3 max-h-60 overflow-y-auto space-y-1.5 font-mono">
            {trusted.length === 0 ? (
              <div className="text-[#575752]">No trusted networks saved.</div>
            ) : (
              trusted.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 border-2 border-[#111111] bg-[#F5F5F0] px-2.5 py-1.5"
                >
                  <span>
                    <strong>{t.ssid}</strong> ({t.bssid})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void api.deleteTrusted(t.id).then(async () => {
                        setStatusMsg(`Removed trusted network ${t.ssid}.`);
                        await load();
                      })
                    }
                    className="dos-btn px-2 py-0.5 text-[10px]"
                  >
                    DEL
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
