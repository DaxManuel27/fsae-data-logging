"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fmt, fmtDuration, unitLabel } from "@/lib/format";
import type { RunData, SignalMeta } from "@/lib/types";
import Chart, { type XRange } from "./Chart";
import ThemeToggle from "./ThemeToggle";

type Load<T> = { status: "loading" } | { status: "error"; error: string } | { status: "ok"; data: T };

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, cache: "no-store" });
  const body = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

/** Summary tiles. Each shows the extreme of its signals over the run. */
const KPIS: { label: string; signals: string[]; pick: "max" | "min" }[] = [
  { label: "Top speed", signals: ["WheelFL", "WheelFR", "WheelRL", "WheelRR"], pick: "max" },
  { label: "Min pack voltage", signals: ["PackVoltage"], pick: "min" },
  { label: "Peak pack current", signals: ["PackCurrent"], pick: "max" },
  { label: "Peak motor temp", signals: ["MotorTemp"], pick: "max" },
  { label: "Peak cell temp", signals: ["CellTempMax"], pick: "max" },
];

function grafanaLink(run: RunData, panelId?: number) {
  const q = new URLSearchParams({ "var-session": run.session });
  if (run.start !== null && run.end !== null) {
    q.set("from", String(run.start - 1000));
    q.set("to", String(run.end + 1000));
  }
  if (panelId !== undefined) q.set("viewPanel", `panel-${panelId}`);
  return `${run.grafanaUrl}/d/${encodeURIComponent(run.catalog.dashboardUid)}?${q}`;
}

export default function Dashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [sessions, setSessions] = useState<Load<string[]>>({ status: "loading" });
  // Keyed by session, so switching sessions shows "loading" and drops the zoom without resetting state.
  const [loaded, setLoaded] = useState<{ session: string; run: Load<RunData> } | null>(null);
  const [zoomed, setZoomed] = useState<{ session: string; range: XRange } | null>(null);

  const session =
    params.get("session") ?? (sessions.status === "ok" ? (sessions.data[0] ?? null) : null);

  useEffect(() => {
    const ctrl = new AbortController();
    getJson<{ sessions: string[] }>("/api/sessions", ctrl.signal)
      .then((d) => setSessions({ status: "ok", data: d.sessions }))
      .catch((e: Error) => e.name !== "AbortError" && setSessions({ status: "error", error: e.message }));
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    if (!session) return;
    const ctrl = new AbortController();
    getJson<RunData>(`/api/run?session=${encodeURIComponent(session)}`, ctrl.signal)
      .then((d) => setLoaded({ session, run: { status: "ok", data: d } }))
      .catch(
        (e: Error) =>
          e.name !== "AbortError" && setLoaded({ session, run: { status: "error", error: e.message } }),
      );
    return () => ctrl.abort();
  }, [session]);

  const pickSession = (s: string) => router.push(`${pathname}?session=${encodeURIComponent(s)}`);
  const run: Load<RunData> | null = !session
    ? null
    : loaded?.session === session
      ? loaded.run
      : { status: "loading" };
  const data = run?.status === "ok" ? run.data : null;
  const zoom = zoomed && zoomed.session === session ? zoomed.range : null;
  const duration = data && data.start !== null && data.end !== null ? data.end - data.start : 0;
  const fullRange: XRange = useMemo(() => [0, Math.max(duration / 1000, 0.001)], [duration]);
  const onZoom = useCallback(
    (r: XRange | null) => setZoomed(r && session ? { session, range: r } : null),
    [session],
  );

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <Link href="/" className="logo" aria-label="UNB Formula Racing">
            <Image src="/logo-light.png" alt="UNB Formula Racing" width={150} height={77} className="logo-light" priority />
            <Image src="/logo-dark.png" alt="" width={150} height={77} className="logo-dark" priority />
          </Link>
          <div className="header-controls">
            <label className="pill">
              <span className="pill-key">Session</span>
              <select
                value={session ?? ""}
                onChange={(e) => pickSession(e.target.value)}
                disabled={sessions.status !== "ok" || sessions.data.length === 0}
              >
                {session && !(sessions.status === "ok" && sessions.data.includes(session)) && (
                  <option value={session}>{session}</option>
                )}
                {sessions.status === "ok" && sessions.data.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <div className="pill">
              {zoom ? (
                <>
                  <span>
                    {fmt(zoom[0])}–{fmt(zoom[1])} s
                  </span>
                  <button type="button" className="pill-reset" onClick={() => onZoom(null)}>
                    Reset
                  </button>
                </>
              ) : (
                <span>Whole run{duration ? ` · ${fmtDuration(duration)}` : ""}</span>
              )}
            </div>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <div className="accent-strip" />

      <main className="main">
        <div className="title-row">
          <div>
            <h1>Car telemetry</h1>
            <p className="summary">
              {data && data.start !== null
                ? `${data.session} · ${new Date(data.start).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })} · ${fmtDuration(duration)} · ${countSignals(data)} signals`
                : "Logged CAN signals for each run. Drag across a chart to zoom, double-click to reset."}
            </p>
          </div>
          {data && (
            <a className="btn btn-primary" href={grafanaLink(data)} target="_blank" rel="noreferrer">
              Open full dashboard in Grafana
            </a>
          )}
        </div>

        {sessions.status === "error" && <Notice title="Can't load sessions" text={sessions.error} />}
        {sessions.status === "ok" && sessions.data.length === 0 && (
          <Notice
            title="No runs yet"
            text="InfluxDB has no sessions. Record a run with scripts/run_all.sh, or load a log with simulation/bin_to_influx.py."
          />
        )}
        {run?.status === "error" && <Notice title="Can't load this run" text={run.error} />}
        {(sessions.status === "loading" || run?.status === "loading") && <p className="loading">Loading…</p>}

        {data && (
          <>
            <section className="kpis" aria-label="Run summary">
              {KPIS.filter((k) => k.signals.some((s) => s in data.stats)).map((k) => {
                const sigs = k.signals.filter((s) => s in data.stats);
                const mins = sigs.map((s) => data.stats[s].min).filter((v): v is number => v !== null);
                const maxs = sigs.map((s) => data.stats[s].max).filter((v): v is number => v !== null);
                const min = mins.length ? Math.min(...mins) : null;
                const max = maxs.length ? Math.max(...maxs) : null;
                const unit = unitLabel(findSignal(data, sigs[0])?.unit ?? "");
                return (
                  <div className="kpi" key={k.label}>
                    <div className="kpi-bar" />
                    <div className="kpi-label">{k.label}</div>
                    <div className="kpi-value">
                      {fmt(k.pick === "max" ? max : min)}
                      <span className="kpi-unit">{unit}</span>
                    </div>
                    <div className="kpi-meta">
                      min {fmt(min)} · max {fmt(max)}
                    </div>
                  </div>
                );
              })}
            </section>

            {data.catalog.messages.map((m) => (
              <section className="message" key={m.name} aria-labelledby={`msg-${m.name}`}>
                <div className="message-head">
                  <span className="message-bar" />
                  <h2 id={`msg-${m.name}`}>{m.name}</h2>
                  <span className="message-id">{m.frameId}</span>
                </div>
                <div className="panels">
                  {m.signals.map((sig) => (
                    <SignalPanel
                      key={sig.name}
                      run={data}
                      sig={sig}
                      message={`${m.name} ${m.frameId}`}
                      range={zoom ?? fullRange}
                      onZoom={onZoom}
                    />
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </main>

      <footer className="footer">
        <span>UNB Formula Racing · Graphs drawn from InfluxDB, same data as Grafana</span>
        <span>{data ? `Dashboard: ${data.catalog.dashboardTitle}` : ""}</span>
      </footer>
    </>
  );
}

function SignalPanel({
  run,
  sig,
  message,
  range,
  onZoom,
}: {
  run: RunData;
  sig: SignalMeta;
  message: string;
  range: XRange;
  onZoom: (r: XRange | null) => void;
}) {
  const series = run.series[sig.name];
  const stats = run.stats[sig.name];
  const unit = unitLabel(sig.unit);
  const x = useMemo(() => series.t.map((t) => (t - (run.start ?? 0)) / 1000), [series, run.start]);
  return (
    <article className="panel">
      <div className="panel-head">
        <div>
          <h3>{sig.name}</h3>
          <div className="panel-sub">
            {unit || "no unit"} · {message}
          </div>
        </div>
        <a className="btn btn-outline" href={grafanaLink(run, sig.panelId)} target="_blank" rel="noreferrer">
          Open in Grafana
        </a>
      </div>
      <div className="panel-stats">
        latest {fmt(stats?.last)} &nbsp; min {fmt(stats?.min)} &nbsp; max {fmt(stats?.max)}
      </div>
      {series.t.length ? (
        <Chart x={x} y={series.v} unit={unit} range={range} onZoom={onZoom} label={sig.name} />
      ) : (
        <div className="chart chart-empty">No data for this signal in this run</div>
      )}
    </article>
  );
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="notice" role="alert">
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}

const countSignals = (d: RunData) => d.catalog.messages.reduce((n, m) => n + m.signals.length, 0);
const findSignal = (d: RunData, name: string) =>
  d.catalog.messages.flatMap((m) => m.signals).find((s) => s.name === name);
