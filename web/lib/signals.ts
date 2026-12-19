import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SignalCatalog } from "./types";

/**
 * The signal list written by visualization/make_dashboard.py. Read at request time, so a
 * regenerated file (new DBC) shows up without code changes.
 */
export async function loadSignals(): Promise<SignalCatalog> {
  const file = path.join(process.cwd(), "data", "signals.json");
  return JSON.parse(await readFile(file, "utf8")) as SignalCatalog;
}
