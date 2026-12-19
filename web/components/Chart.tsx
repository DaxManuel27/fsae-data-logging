"use client";

import { useEffect, useRef } from "react";
import uPlot from "uplot";
import { fmt } from "@/lib/format";
import { useTheme } from "./ThemeToggle";

export type XRange = [number, number];

type Props = {
  /** Seconds since the run started. */
  x: number[];
  y: number[];
  unit: string;
  /** Visible x range in seconds; shared by every chart so they zoom together. */
  range: XRange;
  onZoom: (range: XRange | null) => void;
  height?: number;
  label: string;
};

/** Axis tick: as few digits as the tick needs (0, 2.5, 4,000). */
const tick = (t: number) => (+t.toFixed(3)).toLocaleString("en-CA");

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** One signal as a line. Drag to zoom every chart, double-click to reset. */
export default function Chart({ x, y, unit, range, onZoom, height = 150, label }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const rangeRef = useRef(range);
  const zoomRef = useRef(onZoom);
  const theme = useTheme();

  useEffect(() => {
    zoomRef.current = onZoom;
  }, [onZoom]);

  // Build (or rebuild on theme / data change).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const text = cssVar("--text-muted");
    const grid = cssVar("--grid");
    const accent = cssVar("--accent");
    const mono = `11px ${cssVar("--font-mono")}`;
    const axis = { stroke: text, font: mono, grid: { stroke: grid, width: 1 }, ticks: { show: false } };

    const opts: uPlot.Options = {
      width: el.clientWidth,
      height,
      padding: [8, 8, 0, 0],
      legend: { show: false },
      cursor: {
        sync: { key: "run" },
        drag: { x: true, y: false, setScale: false },
        points: { size: 6, fill: accent },
      },
      select: { show: true, left: 0, top: 0, width: 0, height: 0 },
      scales: { x: { time: false, range: () => rangeRef.current } },
      axes: [
        { ...axis, values: (_u, ticks) => ticks.map((t) => `${tick(t)} s`), size: 28 },
        { ...axis, values: (_u, ticks) => ticks.map(tick), size: 52 },
      ],
      series: [{}, { label, stroke: accent, width: 1.5, points: { show: false }, value: (_u, v) => `${fmt(v)} ${unit}` }],
      hooks: {
        setSelect: [
          (u) => {
            const { left, width } = u.select;
            if (width > 4) {
              zoomRef.current([u.posToVal(left, "x"), u.posToVal(left + width, "x")]);
            }
            u.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false);
          },
        ],
      },
    };
    const u = new uPlot(opts, [x, y], el);
    plot.current = u;
    const reset = () => zoomRef.current(null);
    u.over.addEventListener("dblclick", reset);

    const resize = new ResizeObserver(() => u.setSize({ width: el.clientWidth, height }));
    resize.observe(el);
    return () => {
      resize.disconnect();
      u.over.removeEventListener("dblclick", reset);
      u.destroy();
      plot.current = null;
    };
  }, [x, y, unit, height, label, theme]);

  // Follow the shared zoom.
  useEffect(() => {
    rangeRef.current = range;
    plot.current?.setScale("x", { min: range[0], max: range[1] });
  }, [range]);

  return <div ref={box} className="chart" style={{ height }} aria-label={`${label} chart`} role="img" />;
}
