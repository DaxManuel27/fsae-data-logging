import "server-only";
import { ConfigError } from "./config";
import { InfluxError } from "./influx";
import { NotFoundError } from "./queries";

/** JSON error response with a message the page can show as-is. */
export function errorResponse(err: unknown) {
  if (err instanceof NotFoundError) return Response.json({ error: err.message }, { status: 404 });
  if (err instanceof ConfigError || err instanceof InfluxError) {
    return Response.json({ error: err.message }, { status: 503 });
  }
  console.error(err);
  return Response.json({ error: "Unexpected server error. See the terminal running the site." }, { status: 500 });
}
