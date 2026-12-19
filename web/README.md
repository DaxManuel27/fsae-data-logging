# Telemetry site

The UNB Formula Racing page for logged runs: one chart per CAN signal, grouped by message,
light and dark themes, and an "Open in Grafana" link on every chart. It reads the same
InfluxDB bucket Grafana uses, with its own read-only token, so a new run shows up as soon as
`bin_to_influx.py` has loaded it (refresh the page).

Next.js (App Router) + uPlot. Runs on http://localhost:3001 (Grafana has 3000).

## Run it

From the repo root, either of these starts it with everything else:

```sh
scripts/start.sh      # InfluxDB, the site in the background, Grafana in the foreground
scripts/run_all.sh    # the above plus a simulated run, then opens it in the site and Grafana
```

Or just the site: `scripts/run_web.sh` (add `--dev` for hot reload while working on it).
It needs Node.js 20.9 or newer (`brew install node`). The first start installs packages and
builds, which takes about a minute; later starts only rebuild when something in `web/` changed.

`scripts/setup_web.sh` creates the read-only InfluxDB token and writes `web/.env.local`
(git-ignored). The start scripts run it, and it does nothing when the token already works.
`scripts/setup_web.sh --new` makes a fresh token.

## How it gets the data

| Piece | What it does |
| --- | --- |
| `data/signals.json` | The signals to draw, with units, ranges and Grafana panel ids. Written by `visualization/make_dashboard.py` (so it follows the DBC); read at request time. |
| `app/api/sessions` | `SHOW TAG VALUES WITH KEY = "session"`: every run in the bucket, newest first. |
| `app/api/run?session=` | The run's start and end, then per message: means over ~1000 time buckets, plus min, max and latest per signal. |
| `lib/influx.ts` | Sends InfluxQL to InfluxDB's `/query` endpoint (the DBRP mapping from `setup_influx.sh`), server side only. |
| `components/` | The page: header, summary tiles, one panel per signal. Drag across a chart to zoom every chart, double-click to reset. |

Session names are checked against the list InfluxDB returns before they go into a query, and
signal names only come from `signals.json`. The token never reaches the browser.

## Deploying to Vercel later

1. Import the GitHub repo in Vercel and set **Root Directory** to `web`. The framework is detected as Next.js.
2. Add `INFLUX_URL`, `INFLUX_BUCKET`, `INFLUX_TOKEN` (read-only) and `GRAFANA_URL` as environment variables.
3. InfluxDB has to be reachable from the internet for this (for example InfluxDB Cloud, or a
   tunnel to the laptop); `localhost` only works when running locally. Put the site behind
   Vercel's deployment protection or a login before sharing it.
