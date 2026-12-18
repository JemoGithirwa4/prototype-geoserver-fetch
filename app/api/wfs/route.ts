// WFS read proxy (spec 0001, "WFS read contract"). The only code that calls
// GeoServer, and only WFS GetFeature. Anonymous: no credentials are sent.
import { getLayer } from "@/lib/layers";
import { wfsUpstreamUrl, type WfsErrorCode } from "@/lib/wfs";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 10_000;

const fail = (status: 400 | 502, error: WfsErrorCode) =>
  Response.json(
    { error },
    { status, headers: { "cache-control": "no-store" } },
  );

const isJson = (contentType: string | null): boolean => {
  const mime = contentType?.split(";")[0].trim().toLowerCase() ?? "";
  return mime === "application/json" || mime.endsWith("+json");
};

export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("layer") ?? "";
  const layer = getLayer(name);
  if (!layer) return fail(400, "unknown_layer");

  const base = process.env.GEOSERVER_URL;
  const workspace = process.env.GEOSERVER_WORKSPACE;
  if (!base || !workspace) {
    console.error(
      "[wfs] GEOSERVER_URL or GEOSERVER_WORKSPACE is not set in .env",
    );
    return fail(502, "geoserver_unreachable");
  }

  const url = wfsUpstreamUrl(base, workspace, layer.name);
  // Log host and path only, not the long GetFeature query.
  const where = `${new URL(url).host}${new URL(url).pathname}`;

  let upstream: Response;
  let body: string;
  try {
    upstream = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await upstream.text();
  } catch (err) {
    const reason = err instanceof Error ? `${err.name}: ${err.message}` : err;
    console.error(`[wfs] layer=${layer.name} ${where} unreachable (${reason})`);
    return fail(502, "geoserver_unreachable");
  }

  if (upstream.status === 401 || upstream.status === 403) {
    console.error(
      `[wfs] layer=${layer.name} ${where} forbidden (HTTP ${upstream.status})`,
    );
    return fail(502, "geoserver_forbidden");
  }

  const contentType = upstream.headers.get("content-type");
  if (!upstream.ok || !isJson(contentType)) {
    console.error(
      `[wfs] layer=${layer.name} ${where} unavailable (HTTP ${upstream.status}, ${contentType ?? "no content type"})`,
    );
    return fail(502, "layer_unavailable");
  }

  return new Response(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
