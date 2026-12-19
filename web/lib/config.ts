import "server-only";

/** Server-side settings, from web/.env.local locally or the Vercel project's env vars. */
export function influxConfig() {
  const url = process.env.INFLUX_URL;
  const token = process.env.INFLUX_TOKEN;
  const bucket = process.env.INFLUX_BUCKET;
  const missing = [
    !url && "INFLUX_URL",
    !token && "INFLUX_TOKEN",
    !bucket && "INFLUX_BUCKET",
  ].filter(Boolean);
  if (missing.length) {
    throw new ConfigError(
      `Missing ${missing.join(", ")}. Run scripts/setup_web.sh, or copy web/.env.local.example to web/.env.local.`,
    );
  }
  return { url: url!.replace(/\/+$/, ""), token: token!, bucket: bucket! };
}

export function grafanaUrl() {
  return (process.env.GRAFANA_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export class ConfigError extends Error {}
