import { useEffect, useState } from "react";
import { api } from "../api";
import { SeverityBadge } from "../components/SeverityBadge";
import type { AccessPoint, DashboardSummary } from "../types";

export function ReportsPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [aps, setAps] = useState<AccessPoint[]>([]);

  useEffect(() => {
    Promise.all([api.dashboard(), api.accessPoints("ALL", "")])
      .then(([d, a]) => {
        setSummary(d);
        setAps(a);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[#111111] pb-4">
        <div>
          <h1 className="font-dos text-4xl font-extrabold uppercase text-[#FF551A] leading-none">
            DETECTION REPORTS
          </h1>
          <p className="mt-1.5 font-mono font-bold uppercase text-[#575752]">
            EXPORT DETECTED WI-FI NETWORKS &amp; MALICIOUS SSID FINDINGS
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={api.exportPdfUrl()}
            target="_blank"
            rel="noreferrer"
            className="dos-btn-primary px-4 py-2"
          >
            DOWNLOAD PDF REPORT
          </a>
          <a
            href={api.exportJsonUrl()}
            target="_blank"
            rel="noreferrer"
            className="dos-btn px-4 py-2"
          >
            DOWNLOAD JSON REPORT
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="border-2 border-[#111111] bg-[#111111] p-3 text-white">
          <div className="text-[10px] font-bold uppercase text-white/70">DETECTED WI-FI</div>
          <div className="mt-1 font-dos text-2xl font-extrabold">
            {summary?.total_aps ?? aps.length}
          </div>
        </div>
        <div className="crt-panel p-3">
          <div className="text-[10px] font-bold uppercase text-[#575752]">MALICIOUS / ROGUE</div>
          <div className="mt-1 font-dos text-2xl font-extrabold text-[#D91E18]">
            {summary?.rogue_aps ?? 0}
          </div>
        </div>
        <div className="crt-panel p-3">
          <div className="text-[10px] font-bold uppercase text-[#575752]">SUSPICIOUS</div>
          <div className="mt-1 font-dos text-2xl font-extrabold text-[#FF551A]">
            {summary?.suspicious_aps ?? 0}
          </div>
        </div>
        <div className="crt-panel p-3">
          <div className="text-[10px] font-bold uppercase text-[#575752]">TRUSTED</div>
          <div className="mt-1 font-dos text-2xl font-extrabold">
            {summary?.trusted_aps ?? 0}
          </div>
        </div>
      </div>

      <div className="crt-panel p-4">
        <h2 className="font-dos text-sm uppercase border-b-2 border-[#111111] pb-2">
          REPORT PREVIEW ({aps.length} NETWORKS)
        </h2>
        {aps.length === 0 ? (
          <p className="mt-3 font-mono text-[#575752]">
            No Wi-Fi networks scanned yet. Go to 01.WIFI_DETECT and run a scan first.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left font-mono">
              <thead className="border-b-2 border-[#111111] text-[#575752]">
                <tr>
                  <th className="py-1.5 pr-3">SSID</th>
                  <th className="py-1.5 pr-3">BSSID</th>
                  <th className="py-1.5 pr-3">CH</th>
                  <th className="py-1.5 pr-3">SECURITY</th>
                  <th className="py-1.5 pr-3">VENDOR</th>
                  <th className="py-1.5 pr-3">VERDICT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#111111]/20">
                {aps.map((ap) => (
                  <tr key={ap.bssid}>
                    <td className="py-1.5 pr-3 font-bold">{ap.ssid || "<HIDDEN>"}</td>
                    <td className="py-1.5 pr-3">{ap.bssid}</td>
                    <td className="py-1.5 pr-3">{ap.channel}</td>
                    <td className="py-1.5 pr-3">{ap.security}</td>
                    <td className="py-1.5 pr-3 text-[#575752]">{ap.vendor}</td>
                    <td className="py-1.5 pr-3">
                      <SeverityBadge level={ap.trust_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
