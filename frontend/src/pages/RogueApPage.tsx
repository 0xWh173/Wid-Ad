import { useEffect, useState } from "react";
import { api } from "../api";
import { SeverityBadge } from "../components/SeverityBadge";
import type { AccessPoint, TrustedNetwork } from "../types";

export function RogueApPage() {
  const [trusted, setTrusted] = useState<TrustedNetwork[]>([]);
  const [flagged, setFlagged] = useState<AccessPoint[]>([]);
  const [ssid, setSsid] = useState("");
  const [bssid, setBssid] = useState("");
  const [security, setSecurity] = useState("WPA2");
  const [channel, setChannel] = useState(6);

  const load = async () => {
    const [t, aps] = await Promise.all([api.trustedNetworks(), api.accessPoints("ALL", "")]);
    setTrusted(t);
    setFlagged(aps.filter((a) => a.trust_status === "ROGUE" || a.trust_status === "SUSPICIOUS"));
  };

  useEffect(() => {
    void load();
  }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ssid.trim() || !bssid.trim()) return;
    await api.addTrusted({ ssid, bssid, security, channel, notes: "Registered manually" });
    setSsid("");
    setBssid("");
    await load();
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="crt-panel p-4">
        <h1 className="font-dos text-xs text-[#70FF80]">ROGUE AP &amp; EVIL TWIN ENGINE</h1>
        <p className="mt-1 text-[#8BAF8C]">
          Multi-indicator correlation: BSSID mismatch, security downgrade, OUI vendor mismatch, channel drift, and signal anomalies.
        </p>
      </div>

      {/* Flagged APs */}
      <div className="crt-panel p-4">
        <h2 className="font-dos text-[10px] text-[#70FF80]">DETECTED ROGUE / SUSPICIOUS APs ({flagged.length})</h2>
        {flagged.length === 0 ? (
          <p className="mt-3 text-[#8BAF8C]">No rogue or suspicious APs detected.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {flagged.map((ap) => (
              <div key={ap.bssid} className="flex flex-wrap items-center justify-between gap-2 border border-[#244A29] bg-[#050805] p-3">
                <div>
                  <div className="flex items-center gap-2">
                    <SeverityBadge level={ap.trust_status} />
                    <span className="font-bold text-[#70FF80]">{ap.ssid}</span>
                    <span className="text-[#8BAF8C]">({ap.bssid})</span>
                  </div>
                  <p className="mt-1 text-[#8BAF8C]">
                    CH {ap.channel} · {ap.security} · Vendor: {ap.vendor} · Suspicion Score: {ap.suspicion_score}/100
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Register Trusted Fingerprint */}
      <div className="crt-panel p-4">
        <h2 className="font-dos text-[10px] text-[#70FF80]">REGISTER TRUSTED NETWORK FINGERPRINT</h2>
        <form onSubmit={add} className="mt-3 grid gap-2 sm:grid-cols-5">
          <input value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="SSID" className="border border-[#244A29] bg-[#050805] px-2.5 py-1.5 text-[#70FF80]" />
          <input value={bssid} onChange={(e) => setBssid(e.target.value)} placeholder="AA:BB:CC:DD:EE:FF" className="border border-[#244A29] bg-[#050805] px-2.5 py-1.5 text-[#70FF80]" />
          <input value={security} onChange={(e) => setSecurity(e.target.value)} placeholder="WPA2/WPA3" className="border border-[#244A29] bg-[#050805] px-2.5 py-1.5 text-[#70FF80]" />
          <input type="number" min={1} max={177} value={channel} onChange={(e) => setChannel(Number(e.target.value))} className="border border-[#244A29] bg-[#050805] px-2.5 py-1.5 text-[#70FF80]" />
          <button type="submit" className="dos-btn-primary px-3 py-1.5">[+ REGISTER]</button>
        </form>

        <div className="mt-4 space-y-1.5">
          {trusted.map((t) => (
            <div key={t.id} className="flex items-center justify-between border border-[#244A29] bg-[#050805] px-3 py-2">
              <span>{t.ssid} · {t.bssid} · {t.security} · CH {t.channel} · {t.vendor}</span>
              <button type="button" onClick={() => void api.deleteTrusted(t.id).then(load)} className="dos-btn px-2 py-0.5 text-[10px]">
                [DEL]
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
