import * as React from "react";
import * as d3 from "d3";

/**
 * Wireframe dotted globe.
 * Drag to rotate, scroll / pinch to zoom, slow auto-rotation when idle.
 */

const LAND_URL =
  "https://raw.githubusercontent.com/martynafford/natural-earth-geojson/master/110m/physical/ne_110m_land.json";

const DOT_SPACING_DEG = 1.5;
const AUTO_ROTATE_DEG_PER_SEC = 8;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 4;

export type RotatingEarthProps = {
  width?: number;
  height?: number;
  className?: string;
};

export default function RotatingEarth({
  width = 800,
  height = 600,
  className = "",
}: RotatingEarthProps) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");

  React.useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let disposed = false;
    let raf = 0;

    // ---- sizing -------------------------------------------------------
    const cssW = Math.min(width, wrap.clientWidth || width);
    const cssH = Math.min(height, Math.round((cssW * height) / width));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const baseRadius = Math.min(cssW, cssH) / 2.5;
    let zoom = 1;
    const rotation: [number, number, number] = [0, -20, 0];

    const projection = d3
      .geoOrthographic()
      .scale(baseRadius)
      .translate([cssW / 2, cssH / 2])
      .clipAngle(90)
      .rotate(rotation);
    const path = d3.geoPath(projection, ctx);
    const graticule = d3.geoGraticule()();
    const sphere = { type: "Sphere" } as d3.GeoPermissibleObjects;

    let land: any = null;
    let dots: [number, number][] = [];

    // ---- dots over land ----------------------------------------------
    const buildDots = (landJson: any) => {
      const features: any[] = landJson.features ?? [landJson];
      const items = features.map((f) => ({ f, b: d3.geoBounds(f) }));
      const inBounds = (b: [[number, number], [number, number]], lon: number, lat: number) => {
        if (lat < b[0][1] || lat > b[1][1]) return false;
        return b[0][0] <= b[1][0]
          ? lon >= b[0][0] && lon <= b[1][0]
          : lon >= b[0][0] || lon <= b[1][0];
      };
      const out: [number, number][] = [];
      for (let lat = -90 + DOT_SPACING_DEG / 2; lat < 90; lat += DOT_SPACING_DEG) {
        for (let lon = -180; lon < 180; lon += DOT_SPACING_DEG) {
          for (const { f, b } of items) {
            if (inBounds(b, lon, lat) && d3.geoContains(f, [lon, lat])) {
              out.push([lon, lat]);
              break;
            }
          }
        }
      }
      return out;
    };

    // ---- drawing ------------------------------------------------------
    const draw = () => {
      ctx.clearRect(0, 0, cssW, cssH);
      projection.scale(baseRadius * zoom).rotate(rotation);

      // black ocean
      ctx.beginPath();
      path(sphere);
      ctx.fillStyle = "#000";
      ctx.fill();

      // graticule (wireframe)
      ctx.beginPath();
      path(graticule);
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 0.6;
      ctx.stroke();

      if (land) {
        // land dots: uniform grey, front hemisphere only
        const center: [number, number] = [-rotation[0], -rotation[1]];
        const dotR = 0.95 * Math.sqrt(zoom);
        ctx.fillStyle = "#9a9a9a";
        ctx.beginPath();
        for (const dot of dots) {
          if (d3.geoDistance(dot, center) >= Math.PI / 2) continue;
          const p = projection(dot);
          if (!p) continue;
          ctx.moveTo(p[0] + dotR, p[1]);
          ctx.arc(p[0], p[1], dotR, 0, Math.PI * 2);
        }
        ctx.fill();

        // crisp white coastlines
        ctx.beginPath();
        path(land);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      // bright limb
      ctx.beginPath();
      path(sphere);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
    };

    // ---- animation ----------------------------------------------------
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let dragging = false;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!dragging && !reduced) rotation[0] += AUTO_ROTATE_DEG_PER_SEC * dt;
      draw();
      raf = requestAnimationFrame(frame);
    };

    // ---- interaction --------------------------------------------------
    let px = 0;
    let py = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      px = e.clientX;
      py = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const sens = 0.3 / zoom;
      rotation[0] += (e.clientX - px) * sens;
      rotation[1] = Math.max(-90, Math.min(90, rotation[1] - (e.clientY - py) * sens));
      px = e.clientX;
      py = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      dragging = false;
      canvas.releasePointerCapture?.(e.pointerId);
      canvas.style.cursor = "grab";
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom * Math.exp(-e.deltaY * 0.0015)));
    };

    canvas.style.cursor = "grab";
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    // ---- load land, then start ---------------------------------------
    raf = requestAnimationFrame(frame);
    d3.json(LAND_URL)
      .then((json: any) => {
        if (disposed) return;
        land = json;
        dots = buildDots(json);
        setStatus("ready");
      })
      .catch(() => !disposed && setStatus("error"));

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [width, height]);

  return (
    <div
      ref={wrapRef}
      className={`relative flex h-full w-full items-center justify-center border-2 border-[#111111] bg-black shadow-[3px_3px_0px_#FF551A] ${className}`}
    >
      <canvas ref={canvasRef} aria-label="Interactive wireframe dotted globe" role="img" />
      {status !== "ready" && (
        <span className="absolute text-xs text-white/50">
          {status === "loading" ? "Loading globe…" : "Couldn't load map data"}
        </span>
      )}
    </div>
  );
}
