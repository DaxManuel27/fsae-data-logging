import { connection } from "next/server";
import { errorResponse } from "@/lib/http";
import { listSessions } from "@/lib/queries";

/** GET /api/sessions -> { sessions: ["can_20261024_163100", ...] }, newest first. */
export async function GET() {
  await connection(); // always read InfluxDB at request time
  try {
    return Response.json({ sessions: await listSessions() });
  } catch (err) {
    return errorResponse(err);
  }
}
