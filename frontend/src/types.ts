export type TrustStatus = "TRUSTED" | "UNKNOWN" | "SUSPICIOUS" | "ROGUE";
export type Severity = "INFO" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface WirelessInterface {
  name: string;
  os_name: string;
  mac_address: string;
  state: string;
  mode: string;
  monitor_capable: number | boolean;
  supported_bands: string;
  current_ssid: string;
  current_bssid: string;
  current_channel: number;
  capability_note: string;
}

export interface AccessPoint {
  bssid: string;
  ssid: string;
  channel: number;
  frequency_band: string;
  signal_strength: number;
  security: string;
  vendor: string;
  trust_status: TrustStatus;
  suspicion_score: number;
  is_demo: number;
  first_seen: string;
  last_seen: string;
}

export interface TrustedNetwork {
  id: number;
  ssid: string;
  bssid: string;
  security: string;
  channel: number;
  vendor: string;
  notes: string;
  created_at: string;
}

export interface SecurityEvent {
  event_id: string;
  session_id: string;
  event_type: string;
  severity: Severity;
  ssid: string;
  bssid: string;
  source_mac: string;
  dest_mac: string;
  channel: number;
  frequency: number;
  summary: string;
  evidence: Record<string, unknown>;
  recommendations: string[];
  is_demo: number;
  acknowledged: number;
  created_at: string;
}

export interface DeviceFingerprint {
  mac: string;
  vendor: string;
  device_type: string;
  associated_bssid: string;
  is_randomized: number;
  trust_status: string;
  first_seen: string;
  last_seen: string;
}

export interface DashboardSummary {
  monitoring: boolean;
  mode: string;
  session_id: string;
  last_error: string | null;
  interfaces: WirelessInterface[];
  total_aps: number;
  trusted_aps: number;
  unknown_aps: number;
  suspicious_aps: number;
  rogue_aps: number;
  total_events: number;
  critical_events: number;
  recent_events: SecurityEvent[];
}

export interface TopologyData {
  nodes: {
    id: string;
    label: string;
    kind: "AP" | "CLIENT";
    status: string;
    channel?: number;
    signal?: number;
    security?: string;
    vendor?: string;
    is_demo?: boolean;
  }[];
  edges: { source: string; target: string }[];
}
