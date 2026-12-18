// WFS read contract (spec 0001). Framework free: the route handler uses the
// upstream URL builder and error codes, the browser uses the proxy URL and
// fetch. This is the only code that knows the proxy path.

const PROXY_PATH = "/api/wfs";

/** Error codes the route returns (spec 0001). */
export type WfsErrorCode =
  | "unknown_layer"
  | "geoserver_unreachable"
  | "geoserver_forbidden"
  | "layer_unavailable";

/** Codes the browser can see: the route's codes plus anything unexpected. */
export type WfsClientErrorCode = WfsErrorCode | "unexpected";

export interface WfsFeature {
  type: "Feature";
  id?: string | number;
  geometry: { type: string; coordinates?: unknown } | null;
  properties: Record<string, unknown> | null;
}

export interface WfsFeatureCollection {
  type: "FeatureCollection";
  features: WfsFeature[];
}

export type WfsResult =
  | { ok: true; data: WfsFeatureCollection }
  | { ok: false; error: WfsClientErrorCode };

const MESSAGES: Record<WfsClientErrorCode, string> = {
  geoserver_unreachable:
    "The map server (GeoServer) could not be reached. Check your connection or try again in a moment.",
  geoserver_forbidden:
    "The map server refused to share this layer. Anonymous read access may be switched off for it.",
  layer_unavailable:
    "The map server is up, but this layer is not available on it. It may not be uploaded yet.",
  unknown_layer: "This layer is not in the app's layer list.",
  unexpected: "Something went wrong while loading this layer.",
};

export const wfsErrorMessage = (code: WfsClientErrorCode): string =>
  MESSAGES[code];

/** Browser URL for one layer, through the same origin proxy. */
export const wfsProxyUrl = (layerName: string): string =>
  `${PROXY_PATH}?${new URLSearchParams({ layer: layerName })}`;

/** Upstream GetFeature URL. Used only by app/api/wfs/route.ts. */
export function wfsUpstreamUrl(
  geoserverUrl: string,
  workspace: string,
  layerName: string,
): string {
  const base = geoserverUrl.replace(/\/+$/, "");
  const query = new URLSearchParams({
    service: "WFS",
    version: "1.0.0",
    request: "GetFeature",
    typeName: `${workspace}:${layerName}`,
    outputFormat: "application/json",
  });
  return `${base}/${encodeURIComponent(workspace)}/ows?${query}`;
}

const ROUTE_CODES = new Set<string>([
  "unknown_layer",
  "geoserver_unreachable",
  "geoserver_forbidden",
  "layer_unavailable",
]);

function isFeatureCollection(body: unknown): body is WfsFeatureCollection {
  if (typeof body !== "object" || body === null) return false;
  const b = body as { type?: unknown; features?: unknown };
  return b.type === "FeatureCollection" && Array.isArray(b.features);
}

/** Fetch one layer through the proxy. Never throws, except on abort. */
export async function fetchLayer(
  layerName: string,
  signal?: AbortSignal,
): Promise<WfsResult> {
  let res: Response;
  try {
    res = await fetch(wfsProxyUrl(layerName), { signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    return { ok: false, error: "unexpected" };
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch (err) {
    if (signal?.aborted) throw err;
    return { ok: false, error: "unexpected" };
  }

  if (!res.ok) {
    const code = (body as { error?: unknown } | null)?.error;
    return {
      ok: false,
      error:
        typeof code === "string" && ROUTE_CODES.has(code)
          ? (code as WfsErrorCode)
          : "unexpected",
    };
  }
  return isFeatureCollection(body)
    ? { ok: true, data: body }
    : { ok: false, error: "unexpected" };
}
