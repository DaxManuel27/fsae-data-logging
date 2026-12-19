import "server-only";
import { grafanaUrl } from "./config";
import { ident, influxql, literal, SESSION_RE } from "./influx";
import { loadSignals } from "./signals";
import type { RunData, Series, SignalStats } from "./types";

/** Points per chart. The bucket width is the run length divided by this. */
const TARGET_POINTS = 1000;

/** Every session tag in the bucket, newest first (names embed the start time). */
export async function listSessions(): Promise<string[]> {
  const [result] = await influxql(['SHOW TAG VALUES WITH KEY = "session"']);
  const names = new Set<string>();
  for (const s of result?.series ?? []) {
    for (const row of s.values ?? []) {
      const value = row[1];
      if (typeof value === "string") names.add(value);
    }
  }
  return [...names].sort().reverse();
}

export class NotFoundError extends Error {}

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);

/** Downsampled series and min / max / latest for every signal of one session. */
export async function loadRun(session: string): Promise<RunData> {
  if (!SESSION_RE.test(session)) throw new NotFoundError(`Not a session name: ${session}`);
  const catalog = await loadSignals();
  const messages = catalog.messages.filter((m) => m.signals.length > 0);
  const where = `"session" = ${literal(session)}`;

  // 1. Run bounds: the first and last point of each message.
  const boundQueries = messages.flatMap((m) => {
    const field = ident(m.signals[0].name);
    return [
      `SELECT first(${field}) FROM ${ident(m.name)} WHERE ${where}`,
      `SELECT last(${field}) FROM ${ident(m.name)} WHERE ${where}`,
    ];
  });
  let start: number | null = null;
  let end: number | null = null;
  for (const r of await influxql(boundQueries)) {
    const t = num(r.series?.[0]?.values?.[0]?.[0]);
    if (t === null) continue;
    start = start === null ? t : Math.min(start, t);
    end = end === null ? t : Math.max(end, t);
  }
  const base = { session, catalog, grafanaUrl: grafanaUrl() };
  if (start === null || end === null) {
    throw new NotFoundError(`No data for session ${session}`);
  }

  // 2. One series query and one stats query per message.
  const intervalMs = Math.max(1, Math.ceil((end - start) / TARGET_POINTS));
  const range = `time >= ${start}ms AND time <= ${end}ms`;
  const queries = messages.flatMap((m) => {
    const from = ident(m.name);
    const means = m.signals.map((s) => `mean(${ident(s.name)}) AS ${ident(s.name)}`).join(", ");
    const stats = m.signals
      .flatMap((s) => [
        `min(${ident(s.name)}) AS ${ident(`${s.name}__min`)}`,
        `max(${ident(s.name)}) AS ${ident(`${s.name}__max`)}`,
      ])
      .join(", ");
    const lasts = m.signals.map((s) => `last(${ident(s.name)}) AS ${ident(s.name)}`).join(", ");
    return [
      `SELECT ${means} FROM ${from} WHERE ${where} AND ${range} GROUP BY time(${intervalMs}ms) fill(none)`,
      `SELECT ${stats} FROM ${from} WHERE ${where}`,
      `SELECT ${lasts} FROM ${from} WHERE ${where}`,
    ];
  });
  const results = await influxql(queries);

  const series: Record<string, Series> = {};
  const stats: Record<string, SignalStats> = {};
  messages.forEach((m, i) => {
    const [seriesRes, statsRes, lastRes] = results.slice(i * 3, i * 3 + 3);
    const s0 = seriesRes?.series?.[0];
    const statRow = statsRes?.series?.[0];
    const lastRow = lastRes?.series?.[0];
    for (const sig of m.signals) {
      const t: number[] = [];
      const v: number[] = [];
      const col = s0?.columns.indexOf(sig.name) ?? -1;
      if (s0 && col > 0) {
        for (const row of s0.values ?? []) {
          const tv = num(row[0]);
          const vv = num(row[col]);
          if (tv !== null && vv !== null) {
            t.push(tv);
            v.push(vv);
          }
        }
      }
      series[sig.name] = { t, v };
      const pick = (row: typeof statRow, column: string) => {
        const c = row?.columns.indexOf(column) ?? -1;
        return c > 0 ? num(row?.values?.[0]?.[c]) : null;
      };
      stats[sig.name] = {
        min: pick(statRow, `${sig.name}__min`),
        max: pick(statRow, `${sig.name}__max`),
        last: pick(lastRow, sig.name),
      };
    }
  });

  return { ...base, start, end, intervalMs, series, stats };
}
