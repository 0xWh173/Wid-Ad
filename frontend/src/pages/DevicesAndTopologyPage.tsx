import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { DeviceFingerprint, TopologyData } from "../types";

export function DevicesAndTopologyPage({ refreshSignal }: { refreshSignal: number }) {
  const [devices, setDevices] = useState<DeviceFingerprint[]>([]);
  const [topology, setTopology] = useState<TopologyData>({ nodes: [], edges: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"topology" | "devices">("topology");

  const load = async () => {
    try {
      const [devs, topo] = await Promise.all([api.devices(), api.topology()]);
      setDevices(devs);
      setTopology(topo);
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    void load();
  }, [refreshSignal]);

  const layout = useMemo(() => {
    const aps = topology.nodes.filter((n) => n.kind === "AP");
    const clients = topology.nodes.filter((n) => n.kind === "CLIENT");
    const width = 820;
    const height = 420;
    const positions = new Map<string, { x: number; y: number }>();

    aps.forEach((ap, i) => {
      const angle = (i / Math.max(aps.length, 1)) * Math.PI * 2;
      const rx = aps.length === 1 ? 0 : 180;
      const ry = aps.length === 1 ? 0 : 105;
      positions.set(ap.id, {
        x: width / 2 + Math.cos(angle) * rx,
        y: height / 2 + Math.sin(angle) * ry,
      });
    });

    clients.forEach((cl, i) => {
      const angle = (i / Math.max(clients.length, 1)) * Math.PI * 2 + 0.4;
      positions.set(cl.id, {
        x: width / 2 + Math.cos(angle) * 320,
        y: height / 2 + Math.sin(angle) * 165,
      });
    });

    return { width, height, positions };
  }, [topology.nodes]);

  const selectedNode = topology.nodes.find((n) => n.id === selectedId) || null;

  const nodeColor = (status: string, kind: string) => {
    if (status === "ROGUE") return "#D91E18";
    if (status === "SUSPICIOUS") return "#FF551A";
    if (status === "TRUSTED") return "#111111";
    return kind === "CLIENT" ? "#575752" : "#111111";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            className={tab === "topology" ? "dos-btn-primary px-3 py-1.5 text-xs" : "dos-btn px-3 py-1.5 text-xs"}
            onClick={() => setTab("topology")}
          >
            NETWORK TOPOLOGY ({topology.nodes.length})
          </button>
          <button
            className={tab === "devices" ? "dos-btn-primary px-3 py-1.5 text-xs" : "dos-btn px-3 py-1.5 text-xs"}
            onClick={() => setTab("devices")}
          >
            DEVICE INVENTORY ({devices.length})
          </button>
        </div>
        <button className="dos-btn px-3 py-1.5 text-xs" onClick={load}>
          REFRESH
        </button>
      </div>

      {tab === "topology" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="crt-panel p-3 lg:col-span-2">
            <div className="mb-2 flex items-center justify-between border-b-2 border-[#111111] pb-1.5 text-xs">
              <span className="font-dos font-extrabold uppercase">
                RF TOPOLOGY MAP // CLICK NODE FOR INTEL
              </span>
              <span className="font-mono text-[10px] font-bold text-[#575752]">
                BLACK=TRUSTED | ORANGE=SUSPICIOUS | RED=ROGUE
              </span>
            </div>
            {topology.nodes.length === 0 ? (
              <div className="py-16 text-center font-mono text-xs text-[#575752]">
                NO TOPOLOGY NODES YET. RUN A LIVE SCAN OR DEMO PCAP REPLAY.
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                className="w-full border-2 border-[#111111] bg-[#F5F5F0]"
              >
                {topology.edges.map((e, idx) => {
                  const s = layout.positions.get(e.source);
                  const t = layout.positions.get(e.target);
                  if (!s || !t) return null;
                  return (
                    <line
                      key={`${e.source}-${e.target}-${idx}`}
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke="#111111"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                  );
                })}
                {topology.nodes.map((node) => {
                  const pos = layout.positions.get(node.id);
                  if (!pos) return null;
                  const fill = nodeColor(node.status, node.kind);
                  const isSelected = selectedId === node.id;
                  return (
                    <g
                      key={node.id}
                      onClick={() => setSelectedId(node.id)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={node.kind === "AP" ? 24 : 18}
                          fill="none"
                          stroke="#FF551A"
                          strokeWidth="2.5"
                          strokeDasharray="4 2"
                        />
                      )}
                      {node.kind === "AP" ? (
                        <polygon
                          points={`${pos.x},${pos.y - 16} ${pos.x + 15},${pos.y + 11} ${pos.x - 15},${pos.y + 11}`}
                          fill="#FFFFFF"
                          stroke={fill}
                          strokeWidth="2.5"
                        />
                      ) : (
                        <rect
                          x={pos.x - 11}
                          y={pos.y - 11}
                          width="22"
                          height="22"
                          fill="#FFFFFF"
                          stroke={fill}
                          strokeWidth="2.5"
                        />
                      )}
                      <text
                        x={pos.x}
                        y={pos.y + 26}
                        textAnchor="middle"
                        fill="#111111"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="monospace"
                      >
                        {node.label.slice(0, 18)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          <div className="crt-panel p-3">
            <div className="mb-2 border-b-2 border-[#111111] pb-1.5 font-dos text-xs font-extrabold uppercase">
              NODE INSPECTOR
            </div>
            {selectedNode ? (
              <div className="space-y-2 font-mono text-xs">
                <div>
                  <span className="text-[#575752]">ID/MAC:</span>{" "}
                  <span className="font-bold">{selectedNode.id}</span>
                </div>
                <div>
                  <span className="text-[#575752]">LABEL:</span> {selectedNode.label}
                </div>
                <div>
                  <span className="text-[#575752]">TYPE:</span> {selectedNode.kind}
                </div>
                <div>
                  <span className="text-[#575752]">STATUS:</span>{" "}
                  <span className="font-bold text-[#FF551A]">{selectedNode.status}</span>
                </div>
                {selectedNode.vendor && (
                  <div>
                    <span className="text-[#575752]">VENDOR:</span> {selectedNode.vendor}
                  </div>
                )}
                {selectedNode.security && (
                  <div>
                    <span className="text-[#575752]">SECURITY:</span> {selectedNode.security}
                  </div>
                )}
                {selectedNode.channel !== undefined && selectedNode.channel !== null && (
                  <div>
                    <span className="text-[#575752]">CHANNEL:</span> {selectedNode.channel}
                  </div>
                )}
                {selectedNode.signal !== undefined && selectedNode.signal !== null && (
                  <div>
                    <span className="text-[#575752]">SIGNAL:</span> {selectedNode.signal} dBm
                  </div>
                )}
                {selectedNode.is_demo && (
                  <div className="border-2 border-[#111111] bg-[#FF551A] px-2 py-1 font-bold text-[#111111]">
                    SOURCE: DEMO_PCAP REPLAY
                  </div>
                )}
              </div>
            ) : (
              <div className="font-mono text-xs text-[#575752]">
                SELECT ANY ACCESS POINT OR CLIENT NODE ON THE MAP TO INSPECT ATTRIBUTES.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="crt-panel p-3">
          <div className="mb-2 border-b-2 border-[#111111] pb-1.5 font-dos text-xs font-extrabold uppercase">
            DEVICE FINGERPRINT INVENTORY (PRIVACY-AWARE: NO PAYLOADS, NO PERSISTENT RANDOM MAC TRACKING)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b-2 border-[#111111] text-[#575752]">
                  <th className="py-1.5 pr-3">MAC ADDRESS</th>
                  <th className="py-1.5 pr-3">VENDOR / OUI</th>
                  <th className="py-1.5 pr-3">CLASSIFICATION</th>
                  <th className="py-1.5 pr-3">ASSOC BSSID</th>
                  <th className="py-1.5 pr-3">TRUST</th>
                  <th className="py-1.5 pr-3">RANDOMIZED</th>
                  <th className="py-1.5 pr-3">LAST SEEN</th>
                </tr>
              </thead>
              <tbody>
                {devices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-[#575752]">
                      NO DEVICES FINGERPRINTED YET.
                    </td>
                  </tr>
                ) : (
                  devices.map((d) => (
                    <tr key={d.mac} className="border-b border-[#111111]/20 hover:bg-[#F5F5F0]">
                      <td className="py-1.5 pr-3 font-bold">{d.mac}</td>
                      <td className="py-1.5 pr-3 text-[#575752]">{d.vendor}</td>
                      <td className="py-1.5 pr-3">{d.device_type}</td>
                      <td className="py-1.5 pr-3 text-[#575752]">
                        {d.associated_bssid || "—"}
                      </td>
                      <td className="py-1.5 pr-3 font-bold">{d.trust_status}</td>
                      <td className="py-1.5 pr-3">
                        {d.is_randomized ? (
                          <span className="bg-[#FF551A] px-1 font-bold text-[#111111]">
                            YES (EPHEMERAL)
                          </span>
                        ) : (
                          "NO"
                        )}
                      </td>
                      <td className="py-1.5 pr-3 text-[#575752]">
                        {d.last_seen.slice(11, 19)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
