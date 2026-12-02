import { useEffect, useState } from "react";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import PullCord from "./components/PullCord";
import Router from "./components/Router";
import { MaliciousCheckPage } from "./pages/MaliciousCheckPage";
import { ReportsPage } from "./pages/ReportsPage";
import { WifiDetectorPage } from "./pages/WifiDetectorPage";

const NAV_ITEMS = [
  { to: "/", label: "01.WIFI_DETECT" },
  { to: "/malicious", label: "02.MALICIOUS_CHECK" },
  { to: "/reports", label: "03.REPORTS" },
];

export function AppShell() {
  const [lightMode, setLightMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("wifiguard_theme") !== "dark";
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark-theme", !lightMode);
    localStorage.setItem("wifiguard_theme", lightMode ? "light" : "dark");
  }, [lightMode]);

  return (
    <div className="min-h-screen text-[#111111] relative flex flex-col lg:flex-row">
      {/* Left Brutalist Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b-2 lg:border-b-0 lg:border-r-2 border-[#111111] bg-white flex flex-col justify-between">
        <div>
          <div className="bg-[#111111] text-white p-4 border-b-2 border-[#111111]">
            <span className="font-dos text-base font-extrabold tracking-tight uppercase">
              WIFI GUARD
            </span>
            <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-white/60">
              WI-FI DETECTOR &amp; REPORT TOOL
            </div>
          </div>

          <nav className="p-3 flex flex-wrap lg:flex-col gap-1.5">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  isActive
                    ? "border-2 border-[#111111] bg-[#FF551A] px-3 py-2 text-xs font-extrabold uppercase text-[#111111] shadow-[2px_2px_0px_#111111]"
                    : "border-2 border-transparent hover:border-[#111111] bg-white px-3 py-2 text-xs font-bold uppercase text-[#575752] hover:text-[#111111]"
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="hidden lg:flex flex-col items-center justify-center p-4 border-t-2 border-[#111111] bg-[#F5F5F0] text-[#111111]">
          <Router fill={lightMode ? "#F5F5F0" : "#1B1B1B"} style={{ width: 195 }} />
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b-2 border-[#111111] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-xs font-bold uppercase text-[#575752]">
            PASSIVE WI-FI DETECTION &amp; MALICIOUS SSID ANALYZER
          </div>
        </header>

        {/* Hanging Pull-Cord Theme Switch in Top-Right Corner */}
        <div className="fixed top-0 right-3 z-50">
          <PullCord
            checked={lightMode}
            onCheckedChange={setLightMode}
            label="Light / Dark Theme"
            compactWidth={105}
            compactHeight={130}
          />
        </div>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">
          <Routes>
            <Route path="/" element={<WifiDetectorPage />} />
            <Route path="/malicious" element={<MaliciousCheckPage />} />
            <Route path="/reports" element={<ReportsPage />} />
          </Routes>
        </main>
      </div>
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
