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
    if (status === "ROGUE") return "#FF4D4D";
    if (status === "SUSPICIOUS") return "#FFB000";
    if (status === "TRUSTED") return "#70FF80";
    return kind === "CLIENT" ? "#8BAF8C" : "#44CC55";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            className={tab === "topology" ? "dos-btn-primary" : "dos-btn"}
            onClick={() => setTab("topology")}
          >
            [ NETWORK TOPOLOGY ({topology.nodes.length}) ]
          </button>
          <button
            className={tab === "devices" ? "dos-btn-primary" : "dos-btn"}
            onClick={() => setTab("devices")}
          >
            [ DEVICE INVENTORY ({devices.length}) ]
          </button>
        </div>
        <button className="dos-btn" onClick={load}>
          [ REFRESH ]
        </button>
      </div>

      {tab === "topology" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="crt-panel p-3 lg:col-span-2">
            <div className="mb-2 flex items-center justify-between border-b border-[#244A29] pb-1 text-xs">
              <span className="font-bold">RF TOPOLOGY MAP // CLICK NODE FOR INTEL</span>
              <span className="text-[#8BAF8C]">
                GREEN=TRUSTED | AMBER=SUSPICIOUS | RED=ROGUE
              </span>
            </div>
            {topology.nodes.length === 0 ? (
              <div className="py-16 text-center text-xs text-[#8BAF8C]">
                NO TOPOLOGY NODES YET. RUN A LIVE SCAN OR DEMO PCAP REPLAY.
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                className="w-full rounded border border-[#244A29] bg-[#040704]"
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
                      stroke="#244A29"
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
                          stroke="#70FF80"
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                        />
                      )}
                      {node.kind === "AP" ? (
                        <polygon
                          points={`${pos.x},${pos.y - 16} ${pos.x + 15},${pos.y + 11} ${pos.x - 15},${pos.y + 11}`}
                          fill="#09110A"
                          stroke={fill}
                          strokeWidth="2"
                        />
                      ) : (
                        <rect
                          x={pos.x - 11}
                          y={pos.y - 11}
                          width="22"
                          height="22"
                          fill="#09110A"
                          stroke={fill}
                          strokeWidth="2"
                        />
                      )}
                      <text
                        x={pos.x}
                        y={pos.y + 26}
                        textAnchor="middle"
                        fill={fill}
                        fontSize="10"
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
            <div className="mb-2 border-b border-[#244A29] pb-1 text-xs font-bold">
              NODE INSPECTOR
            </div>
            {selectedNode ? (
              <div className="space-y-2 text-xs">
                <div>
                  <span className="text-[#8BAF8C]">ID/MAC:</span>{" "}
                  <span className="font-bold">{selectedNode.id}</span>
                </div>
                <div>
                  <span className="text-[#8BAF8C]">LABEL:</span> {selectedNode.label}
                </div>
                <div>
                  <span className="text-[#8BAF8C]">TYPE:</span> {selectedNode.kind}
                </div>
                <div>
                  <span className="text-[#8BAF8C]">STATUS:</span> {selectedNode.status}
                </div>
                {selectedNode.vendor && (
                  <div>
                    <span className="text-[#8BAF8C]">VENDOR:</span> {selectedNode.vendor}
                  </div>
                )}
                {selectedNode.security && (
                  <div>
                    <span className="text-[#8BAF8C]">SECURITY:</span> {selectedNode.security}
                  </div>
                )}
                {selectedNode.channel !== undefined && selectedNode.channel !== null && (
                  <div>
                    <span className="text-[#8BAF8C]">CHANNEL:</span> {selectedNode.channel}
                  </div>
                )}
                {selectedNode.signal !== undefined && selectedNode.signal !== null && (
                  <div>
                    <span className="text-[#8BAF8C]">SIGNAL:</span> {selectedNode.signal} dBm
                  </div>
                )}
                {selectedNode.is_demo && (
                  <div className="border border-amber-500/40 bg-amber-950/20 px-2 py-1 text-amber-300">
                    SOURCE: DEMO_PCAP REPLAY
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-[#8BAF8C]">
                SELECT ANY ACCESS POINT OR CLIENT NODE ON THE MAP TO INSPECT ATTRIBUTES.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="crt-panel p-3">
          <div className="mb-2 border-b border-[#244A29] pb-1 text-xs font-bold">
            DEVICE FINGERPRINT INVENTORY (PRIVACY-AWARE: NO PAYLOADS, NO PERSISTENT RANDOM MAC TRACKING)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#244A29] text-[#8BAF8C]">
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
                    <td colSpan={7} className="py-4 text-center text-[#8BAF8C]">
                      NO DEVICES FINGERPRINTED YET.
                    </td>
                  </tr>
                ) : (
                  devices.map((d) => (
                    <tr key={d.mac} className="border-b border-[#244A29]/40">
                      <td className="py-1.5 pr-3 font-bold">{d.mac}</td>
                      <td className="py-1.5 pr-3 text-[#8BAF8C]">{d.vendor}</td>
                      <td className="py-1.5 pr-3">{d.device_type}</td>
                      <td className="py-1.5 pr-3 text-[#8BAF8C]">
                        {d.associated_bssid || "—"}
                      </td>
                      <td className="py-1.5 pr-3">{d.trust_status}</td>
                      <td className="py-1.5 pr-3">
                        {d.is_randomized ? (
                          <span className="text-amber-300">YES (EPHEMERAL)</span>
                        ) : (
                          "NO"
                        )}
                      </td>
                      <td className="py-1.5 pr-3 text-[#8BAF8C]">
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
