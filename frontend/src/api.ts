import type {
  AccessPoint,
  DashboardSummary,
  DeviceFingerprint,
  SecurityEvent,
  TopologyData,
  TrustedNetwork,
  WirelessInterface,
} from "./types";

const API_BASE = import.meta.env.VITE_API_URL || "";

export function getWsUrl(): string {
  if (import.meta.env.VITE_WS_URL) return `${import.meta.env.VITE_WS_URL}/ws/events`;
  if (import.meta.env.DEV) return "ws://127.0.0.1:8000/ws/events";
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws/events`;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      msg = j.detail || j.message || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  dashboard: () => req<DashboardSummary>("/api/dashboard"),
  interfaces: () => req<WirelessInterface[]>("/api/interfaces"),
  scanOnce: () => req<{ session_id: string; aps_observed: number; events_generated: number; error: string | null }>("/api/monitor/scan-once", { method: "POST" }),
  startMonitor: () => req<{ monitoring: boolean; session_id: string }>("/api/monitor/start", { method: "POST" }),
  stopMonitor: () => req<{ monitoring: boolean }>("/api/monitor/stop", { method: "POST" }),
  demoReplay: () => req<{ session_id: string; aps_observed: number; events_generated: number }>("/api/monitor/demo-replay", { method: "POST" }),
  clearDemo: () => req<{ cleared: boolean }>("/api/monitor/demo-data", { method: "DELETE" }),
  accessPoints: (trustStatus = "ALL", search = "") => {
    const q = new URLSearchParams();
    if (trustStatus !== "ALL") q.set("trust_status", trustStatus);
    if (search) q.set("search", search);
    return req<AccessPoint[]>(`/api/access-points?${q.toString()}`);
  },
  trustedNetworks: () => req<TrustedNetwork[]>("/api/trusted-networks"),
  addTrusted: (payload: { ssid: string; bssid: string; security: string; channel: number; notes: string }) =>
    req("/api/trusted-networks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
  deleteTrusted: (id: number) => req(`/api/trusted-networks/${id}`, { method: "DELETE" }),
  events: (severity = "ALL", search = "") => {
    const q = new URLSearchParams();
    if (severity !== "ALL") q.set("severity", severity);
    if (search) q.set("search", search);
    return req<SecurityEvent[]>(`/api/events?${q.toString()}`);
  },
  respondEvent: (eventId: string, actionType: "ACKNOWLEDGE" | "RESOLVE" | "MITIGATION_APPLIED", recommendation = "", notes = "") =>
    req(`/api/events/${encodeURIComponent(eventId)}/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action_type: actionType, recommendation, notes }),
    }),
  responseHistory: () => req<Record<string, unknown>[]>("/api/response-history"),
  devices: () => req<DeviceFingerprint[]>("/api/devices"),
  topology: () => req<TopologyData>("/api/topology"),
  sessions: () => req<Record<string, unknown>[]>("/api/sessions"),
  settings: () => req<{ settings: Record<string, string> }>("/api/settings"),
  updateSettings: (payload: Record<string, unknown>) =>
    req<{ settings: Record<string, string> }>("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  execTerminal: (command: string) =>
    req<{ output: string }>("/api/terminal/exec", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command }),
    }),
  exportJsonUrl: () => `${API_BASE}/api/reports/export.json`,
  exportPdfUrl: () => `${API_BASE}/api/reports/export.pdf`,
  adminGenerateMock: (payload?: {
    ssid?: string;
    bssid?: string;
    security?: string;
    channel?: number;
    signal_strength?: number;
    trust_status?: "ROGUE" | "SUSPICIOUS" | "UNKNOWN" | "TRUSTED";
    reason?: string;
  }) =>
    req<Record<string, unknown>>("/api/admin/generate-mock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload ?? {}),
    }),
  adminClearAll: (includeTrusted = false) =>
    req(`/api/admin/clear-all?include_trusted=${includeTrusted}`, { method: "DELETE" }),
  adminDeleteAp: (bssid: string) =>
    req(`/api/admin/access-points/${encodeURIComponent(bssid)}`, { method: "DELETE" }),
  adminDeleteEvent: (eventId: string) =>
    req(`/api/admin/events/${encodeURIComponent(eventId)}`, { method: "DELETE" }),
};
