/** Compact number for stats and tiles: fewer decimals as the magnitude grows. */
export function fmt(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  return value.toLocaleString("en-CA", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** DBC units as people write them. */
export function unitLabel(unit: string): string {
  return unit === "degC" ? "°C" : unit === "deg" ? "°" : unit === "deg/s" ? "°/s" : unit;
}

export function fmtDuration(ms: number): string {
  const s = ms / 1000;
  if (s < 120) return `${s < 10 ? s.toFixed(1) : Math.round(s)} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${Math.round(s - m * 60)} s`;
}
