import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import App from "./App";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/api/settings")) {
        return {
          ok: true,
          json: async () => ({
            settings: {
              crt_effects: "true",
              crt_flicker: "false",
              boot_sequence: "false",
            },
          }),
        };
      }
      if (url.includes("/api/dashboard")) {
        return {
          ok: true,
          json: async () => ({
            monitoring: false,
            mode: "PASSIVE_SCAN",
            session_id: "sess-1",
            last_error: null,
            interfaces: [
              {
                name: "Wi-Fi",
                os_name: "Wi-Fi",
                mac_address: "AA:BB:CC:DD:EE:FF",
                state: "connected",
                mode: "managed",
                monitor_capable: false,
                supported_bands: "2.4/5 GHz",
                current_ssid: "CorpNet",
                current_bssid: "00:11:22:33:44:55",
                current_channel: 6,
                capability_note: "Windows managed scan mode",
              },
            ],
            total_aps: 1,
            trusted_aps: 1,
            unknown_aps: 0,
            suspicious_aps: 0,
            rogue_aps: 0,
            total_events: 0,
            critical_events: 0,
            recent_events: [],
          }),
        };
      }
      return {
        ok: true,
        json: async () => [],
      };
    })
  );
});

describe("WIFI GUARD App", () => {
  it("renders focused Wi-Fi Detector navigation links", async () => {
    render(<App />);
    expect(await screen.findByText(/WIFI GUARD/i)).toBeInTheDocument();
    expect(screen.getByText("01.WIFI_DETECT")).toBeInTheDocument();
    expect(screen.getByText("02.MALICIOUS_CHECK")).toBeInTheDocument();
    expect(screen.getByText("03.REPORTS")).toBeInTheDocument();
  });
});
