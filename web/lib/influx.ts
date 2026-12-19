import "server-only";
import { influxConfig } from "./config";

type InfluxSeries = { name: string; columns: string[]; values?: unknown[][]; tags?: Record<string, string> };
type InfluxResult = { statement_id: number; series?: InfluxSeries[]; error?: string };

export class InfluxError extends Error {}

/**
 * Runs InfluxQL statements through InfluxDB 2.x's v1-compatible /query endpoint (the same one
 * Grafana's datasource uses, via the DBRP mapping that scripts/setup_influx.sh creates).
 * Returns one result per statement, in order. Timestamps come back as epoch ms.
 */
export async function influxql(statements: string[]): Promise<InfluxResult[]> {
  if (statements.length === 0) return [];
  const { url, token, bucket } = influxConfig();
  const params = new URLSearchParams({ db: bucket, epoch: "ms", q: statements.join(";\n") });
  let res: Response;
  try {
    res = await fetch(`${url}/query?${params}`, {
      headers: { Authorization: `Token ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
  } catch (err) {
    throw new InfluxError(`Can't reach InfluxDB at ${url} (${(err as Error).message}). Is it running?`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new InfluxError("InfluxDB refused the token. Run scripts/setup_web.sh to create a new read-only token.");
  }
  if (!res.ok) {
    throw new InfluxError(`InfluxDB answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const body = (await res.json()) as { results?: InfluxResult[]; error?: string };
  if (body.error) throw new InfluxError(`InfluxDB: ${body.error}`);
  const results = body.results ?? [];
  const failed = results.find((r) => r.error);
  if (failed) throw new InfluxError(`InfluxDB: ${failed.error}`);
  return results;
}

/** "name" -> "\"name\"" for identifiers; callers only pass names from signals.json. */
export const ident = (name: string) => `"${name.replace(/(["\\])/g, "\\$1")}"`;
/** String literal for a tag value. Session names are checked against SESSION_RE first. */
export const literal = (value: string) => `'${value.replace(/(['\\])/g, "\\$1")}'`;

/** Session tags are logger file stems such as can_20261024_163100. */
export const SESSION_RE = /^[A-Za-z0-9_.-]{1,128}$/;

export type { InfluxSeries, InfluxResult };
