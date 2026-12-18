// npm run check:geoserver
// Anonymous WFS GetCapabilities against GEOSERVER_URL. Exits 0 on HTTP 200.
const base = process.env.GEOSERVER_URL?.replace(/\/+$/, "");

if (!base) {
  console.error(
    "GEOSERVER_URL is not set. Copy .env.example to .env and fill it in.",
  );
  process.exit(1);
}

const url = `${base}/ows?${new URLSearchParams({ service: "WFS", request: "GetCapabilities" })}`;

try {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  console.log(`GET ${url} -> ${res.status}`);
  if (res.status !== 200) {
    console.error("GeoServer answered, but not with 200.");
    process.exit(1);
  }
  console.log("GeoServer is reachable.");
} catch (err) {
  console.error(
    `GET ${url} failed: ${err instanceof Error ? err.message : err}`,
  );
  process.exit(1);
}
