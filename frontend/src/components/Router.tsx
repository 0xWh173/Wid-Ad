import * as React from "react";

/**
 * Hairline Router
 * An isometric hairline drawing of a wifi router. Its four antennas lean
 * toward the pointer on springs: the nearest one reaches furthest, the others
 * less the further away they are. Strokes use currentColor.
 */

const S = 14;
const C = Math.cos(Math.PI / 6);
const P = (x: number, y: number, z: number): [number, number] => [
  (x - y) * C * S,
  (x + y) * 0.5 * S - z * S,
];
const topPlane = (x: number, y: number, z: number) => {
  const [px, py] = P(x, y, z);
  return `matrix(${C * S} ${0.5 * S} ${-C * S} ${0.5 * S} ${px} ${py})`;
};
const frontPlane = (x: number, y: number, zTop: number) => {
  const [px, py] = P(x, y, zTop);
  return `matrix(${C * S} ${0.5 * S} 0 ${S} ${px} ${py})`;
};

const BODY = { w: 10, d: 5.4, h: 0.9, r: 0.7, inset: 0.55 };
const ANTENNA_X = [1.7, 3.9, 6.1, 8.3];
const ANTENNA_Y = 1.0;
const ANTENNA_LEN = 96;
const MAX_LEAN = 34;
const REST_SPLAY = [-6, -2, 2, 6];
const STIFFNESS = 130;
const DAMPING = 13;

const bases: [number, number][] = ANTENNA_X.map((x) => P(x, ANTENNA_Y, BODY.h));

const tipFrom = (i: number, vx: number, vy: number): [number, number] => {
  const dy = -ANTENNA_LEN + vy;
  const len = Math.hypot(vx, dy) || 1;
  return [bases[i][0] + (vx / len) * ANTENNA_LEN, bases[i][1] + (dy / len) * ANTENNA_LEN];
};

function TopRect({
  x,
  y,
  z,
  w,
  d,
  r = 0,
  fill,
  stroke = "currentColor",
  opacity = 1,
}: {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  r?: number;
  fill: string;
  stroke?: string;
  opacity?: number;
}) {
  return (
    <g transform={topPlane(x, y, z)} opacity={opacity}>
      <rect
        width={w}
        height={d}
        rx={r}
        fill={fill}
        stroke={stroke}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

function Body({ fill }: { fill: string }) {
  const { w, d, h, r, inset } = BODY;
  const n = Math.round(h / 0.04);
  const layer = (t: number) => {
    const i = inset * t;
    return { x: i, y: i, w: w - 2 * i, d: d - 2 * i, z: h * t };
  };

  const k = r * Math.SQRT1_2;
  const left = (t: number) => {
    const i = inset * t;
    return P(i + r - k, d - i - r + k, h * t);
  };
  const right = (t: number) => {
    const i = inset * t;
    return P(w - i - r + k, i + r - k, h * t);
  };
  const [l0x, l0y] = left(0);
  const [l1x, l1y] = left(1);
  const [r0x, r0y] = right(0);
  const [r1x, r1y] = right(1);

  const top = layer(1);

  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const l = layer(i / n);
        return (
          <TopRect
            key={i}
            x={l.x}
            y={l.y}
            z={l.z}
            w={l.w}
            d={l.d}
            r={r}
            fill={fill}
            stroke={i === 0 ? "currentColor" : fill}
          />
        );
      })}
      <TopRect x={top.x} y={top.y} z={top.z} w={top.w} d={top.d} r={r} fill={fill} />
      <line x1={l0x} y1={l0y} x2={l1x} y2={l1y} stroke="currentColor" />
      <line x1={r0x} y1={r0y} x2={r1x} y2={r1y} stroke="currentColor" />

      <TopRect
        x={top.x + 0.35}
        y={top.y + 0.35}
        z={h}
        w={top.w - 0.7}
        d={top.d - 0.7}
        r={0.4}
        fill="none"
        opacity={0.35}
      />

      <g transform={topPlane(1.9, 2.0, h)} fill="currentColor" stroke="none" opacity={0.55}>
        {Array.from({ length: 4 }, (_, row) =>
          Array.from({ length: 13 }, (_, col) => (
            <circle key={`${row}-${col}`} cx={col * 0.45} cy={row * 0.42} r={0.06} />
          )),
        )}
      </g>

      <g transform={frontPlane(0, d, h)}>
        <circle cx={1.35} cy={0.42} r={0.08} fill="#FF551A" stroke="none">
          <animate attributeName="opacity" values="1;0.25;1" dur="2.4s" repeatCount="indefinite" />
        </circle>
      </g>
    </g>
  );
}

function Antenna({
  base,
  tip,
  fill,
}: {
  base: [number, number];
  tip: [number, number];
  fill: string;
}) {
  const [bx, by] = base;
  const [tx, ty] = tip;
  const dx = tx - bx;
  const dy = ty - by;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const hw0 = 3.1;
  const hw1 = 1.4;
  const sx = bx + (dx / len) * 4;
  const sy = by + (dy / len) * 4;

  return (
    <g>
      <ellipse cx={bx} cy={by} rx={6.2} ry={3.1} fill={fill} />
      <ellipse cx={bx} cy={by - 2.4} rx={4.6} ry={2.3} fill={fill} />
      <polygon
        points={[
          [sx + nx * hw0, sy + ny * hw0],
          [tx + nx * hw1, ty + ny * hw1],
          [tx - nx * hw1, ty - ny * hw1],
          [sx - nx * hw0, sy - ny * hw0],
        ]
          .map((p) => p.join(","))
          .join(" ")}
        fill={fill}
      />
      <ellipse
        cx={tx}
        cy={ty}
        rx={hw1}
        ry={hw1 * 0.55}
        fill={fill}
        transform={`rotate(${(Math.atan2(dy, dx) * 180) / Math.PI + 90} ${tx} ${ty})`}
      />
    </g>
  );
}

export type RouterProps = React.SVGProps<SVGSVGElement> & {
  fill?: string;
};

export default function Router({
  fill = "#FFFFFF",
  style,
  ...rest
}: RouterProps) {
  const svgRef = React.useRef<SVGSVGElement>(null);
  const [tips, setTips] = React.useState<[number, number][]>(() =>
    bases.map((_, i) => tipFrom(i, REST_SPLAY[i], 0)),
  );

  React.useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const pos = bases.map((_, i) => [REST_SPLAY[i], 0]);
    const vel = bases.map(() => [0, 0]);
    const target = bases.map((_, i) => [REST_SPLAY[i], 0]);
    let raf = 0;
    let running = false;
    let last = 0;

    const toSvg = (cx: number, cy: number): [number, number] | null => {
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const pt = new DOMPoint(cx, cy).matrixTransform(ctm.inverse());
      return [pt.x, pt.y];
    };

    const frame = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      let settled = true;
      for (let i = 0; i < bases.length; i++) {
        for (let a = 0; a < 2; a++) {
          const acc = STIFFNESS * (target[i][a] - pos[i][a]) - DAMPING * vel[i][a];
          vel[i][a] += acc * dt;
          pos[i][a] += vel[i][a] * dt;
          if (Math.abs(vel[i][a]) > 0.05 || Math.abs(target[i][a] - pos[i][a]) > 0.05) {
            settled = false;
          }
        }
      }
      setTips(bases.map((_, i) => tipFrom(i, pos[i][0], pos[i][1])));
      if (settled) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    const kick = () => {
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      if (reduced) return;
      const p = toSvg(e.clientX, e.clientY);
      if (!p) return;
      const dists = bases.map(([bx, by]) => Math.hypot(p[0] - bx, p[1] - (by - ANTENNA_LEN / 2)));
      const dMin = Math.min(...dists);
      const dMax = Math.max(...dists);
      bases.forEach(([bx, by], i) => {
        const dx = p[0] - bx;
        const dy = p[1] - (by - ANTENNA_LEN);
        const len = Math.hypot(dx, dy) || 1;
        const rank = dMax === dMin ? 0 : (dists[i] - dMin) / (dMax - dMin);
        const strength = 1 - 0.7 * rank;
        const reach = Math.min(1, len / 160);
        target[i][0] = REST_SPLAY[i] + (dx / len) * MAX_LEAN * strength * reach;
        target[i][1] = (dy / len) * MAX_LEAN * strength * reach;
      });
      kick();
    };

    const onLeave = () => {
      target.forEach((t, i) => {
        t[0] = REST_SPLAY[i];
        t[1] = 0;
      });
      kick();
    };

    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      viewBox="-90 -150 230 260"
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeLinejoin="round"
      strokeLinecap="round"
      role="img"
      aria-label="Wifi router"
      style={{ display: "block", overflow: "visible", ...style }}
      {...rest}
    >
      <Body fill={fill} />
      {bases.map((b, i) => (
        <Antenna key={i} base={b} tip={tips[i]} fill={fill} />
      ))}
    </svg>
  );
}
