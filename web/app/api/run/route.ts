import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { errorResponse } from "@/lib/http";
import { listSessions, loadRun, NotFoundError } from "@/lib/queries";

/** GET /api/run?session=<name> -> RunData (downsampled series and stats for every signal). */
export async function GET(request: NextRequest) {
  await connection();
  try {
    const session = request.nextUrl.searchParams.get("session") ?? "";
    // Only sessions InfluxDB actually has, so nothing else reaches a query.
    if (!(await listSessions()).includes(session)) {
      throw new NotFoundError(`Unknown session: ${session || "(none)"}`);
    }
    return Response.json(await loadRun(session));
  } catch (err) {
    return errorResponse(err);
  }
}
