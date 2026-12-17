# 0001. Rationale: stack and architecture

Decision record for [index.md](index.md). `/develop` does not need this file.

## Context

> ⚠️ Premise note: the scope assumed a local GeoServer started with one command. It now uses the shared remote `test-dmmg` instance, so "runs locally" becomes "is reachable". The demo then depends on a server you don't control (resets, credentials, uptime). For an internal prototype that's an acceptable trade, but it's why the upload script must be fully repeatable.

The prototype has to prove the GeoServer to Leaflet pattern end to end: load a 59 row CSV of Ethiopian health facilities into GeoServer, then show it on an OpenStreetMap map with a type filter panel and an info box. It is an internal team demo. Scale is trivial (one layer, 59 points, a handful of users).

These forces were fixed by you, not up for debate:
- A remote GeoServer (`test-dmmg`) already exists, REST uploads to it work, and there is no local Docker.
- Only Shapefile and GeoTIFF store kinds are allowed. That caps field names at 10 characters (dBase) and needs `.prj`/`.cpg` sidecar files for CRS and encoding. One facility name has an accent ("Tefera Hailu Mémorial Hospital").
- Your sample `upload_layer.py` is the starting point. It has known defects: hardcoded credentials, a redundant `featuretypes` POST after `configure=all`, no timeouts, and status codes printed instead of checked.
- The code will be ported into an existing Next.js project. Portability of the map code matters more than minimal footprint.

Probed on 2026-12-17: anonymous WFS `GetCapabilities` on `test-dmmg` returns 200, and GeoServer sends `Access-Control-Allow-Origin: *`. The per workspace anonymous setting can only be checked once `va_prototype` exists.

## Options considered

### Option 1: Next.js (App Router) + react-leaflet, route handler proxy (chosen)

Matches the target project. Leaflet loads client only via `next/dynamic` with `ssr: false`. A route handler forwards only WFS GetFeature calls.

**Pros**:
- The port is a copy of `lib/`, `components/`, `config/` and one route.
- The proxy also works for a hosted demo, so GeoServer CORS never needs changing.
- The route handler can restrict access to known layers and return a clean 502.

**Cons**:
- The heaviest toolchain of the options for a single map page.
- Server rendering has to be bypassed for Leaflet (`window`), which adds a dynamic import layer.

### Option 2: Vite + vanilla Leaflet + Vite dev proxy

The original plan. A static page, Leaflet driven imperatively, and the Vite `server.proxy` for CORS in development.

**Pros**:
- Smallest footprint, fastest to scaffold, no server rendering pitfalls.
- Leaflet's own layer API is used directly, with no wrapper.

**Cons**:
- Nothing ports to the target Next.js app except the pure TS modules. The UI would be rewritten.
- The dev proxy disappears in a production build, so a hosted demo needs either GeoServer CORS or a separate proxy.

### Option 3: Vite + React + react-leaflet

React components that ports more easily, but still no Next.js.

**Pros**:
- Components port with little change, and the toolchain is lighter than Next.

**Cons**:
- Routing, env handling and the proxy all differ from Next.js, so the port still has a seam to rework.
- Same hosted demo proxy gap as Option 2.

### Sub choices (decided in the walk)

- **Shapefile writer**: pyshp (chosen; pure Python, you write the `.prj`/`.cpg` yourself) over geopandas + pyogrio (writes sidecars for you, but a heavy GDAL install) and fiona (same GDAL weight).
- **Python env**: venv + `requirements.txt` (chosen) over uv + `pyproject.toml` (a lockfile, but every colleague needs uv).
- **Proxy shape**: WFS only route handler (chosen) over a `next.config` rewrite (no code, but passes any OWS request and returns generic 500s) and a catch all `/api/geoserver/*` (flexible, but you have to block `/rest` yourself).
- **Layout**: Next at the root with `scripts/` and `config/` (chosen) over `web/` sibling folders (needs Turbopack outside root configuration to import `../config`).
- **Config format**: JSON + a handwritten TS type (chosen) over JSON + JSON Schema (stricter, more to maintain) and YAML (needs extra parsers on both sides).
- **Env files**: root `.env` (URL, workspace; read by Next.js and the script) plus `scripts/.env` (credentials; script only), chosen by you over one shared `.env`. Credentials never sit where Next.js loads env files. The cost is two example files to keep in step.
- **Stale overwrite**: keep `update=overwrite` (your constraint), backed by a post upload SRS check and a full anonymous GetFeature count and bounding box check. Delete then PUT (`?recurse=true`) is the documented fallback, over making it the default (simpler repeatability, but it briefly removes the layer and goes beyond your stated REST call).
- **Config loading**: a static import registry over a runtime `fs` read of `config/` (a runtime read breaks under standalone output and after a port, when the working directory differs).
- **WFS version**: 1.0.0 (my recommendation) over 2.0.0. GeoServer returns lat/lon axis order for EPSG:4326 in WFS 1.1/2.0 depending on the `srsName` form, which is a classic cause of "points in the Indian Ocean". 1.0.0 is always lon/lat, and nothing here needs 2.0 paging.

## Rationale

Port fidelity was the force that decided it. You said this prototype will move into an existing Next.js project, so any framework other than Next.js makes the UI a throwaway. Keeping the config, WFS and filter logic in framework free `lib/` modules is what makes that port cheap, and it would also survive a later framework change.

The route handler proxy beats both the Vite dev proxy and relying on GeoServer's current `Access-Control-Allow-Origin: *`. It behaves the same in development and in a hosted demo. It keeps the browser away from a server that also exposes `/rest`. It gives feature 5 a clean signal (a 502) for the "GeoServer unreachable" message.

On the script side, every fix you required makes the same point: on a shared remote server, the upload must be repeatable and must fail loudly. `update=overwrite` with a GET first workspace check makes reruns safe. `raise_for_status` plus timeouts stop a silent half publish. The anonymous WFS probe at the end catches the one misconfiguration the map cannot report clearly (a 401 would otherwise look like "unreachable").

## References

**Project sources**:
- `upload_layer.py` (your sample, vector part)
- `docs/scope/scope.md`, features 1, 3, 4 and 5
- Probe of `test-dmmg` WFS GetCapabilities and CORS headers, 2026-12-17

**Practices & standards**:
- Idempotent, fail loud data loading scripts (`raise_for_status`, timeouts, overwrite instead of append, verify after write)
- DBF character field widths count bytes, not characters (UTF-8 accents take 2 bytes)
- ESRI style `.prj` WKT for reliable EPSG code matching in GeoServer
- react-leaflet `GeoJSON` does not react to changes of its `data` prop after mount
- dBase field names limited to 10 characters, and the `.cpg` codepage sidecar for UTF-8 Shapefiles
- WFS axis order (EPSG:4326 lon/lat in WFS 1.0.0 vs lat/lon in WFS 1.1/2.0)
- Next.js `next/dynamic` with `ssr: false` is allowed only inside Client Components
- Next.js Route Handlers (`app/**/route.ts`), dynamic by default
- GeoServer REST: `POST /rest/workspaces` returns 409 if the workspace exists, so check with GET first
- GeoServer WFS `outputFormat=application/json` is GeoJSON (not the community "SpatialJSON" format)

**Links** (web verified: fetched during the landscape check):
- next on npm (16.5.3, React 19 peer): https://registry.npmjs.org/next/latest
- react on npm (19.3.1): https://registry.npmjs.org/react/latest
- react-leaflet on npm (5.0.0, needs React 19, Leaflet 1.9): https://registry.npmjs.org/react-leaflet/latest
- leaflet on npm (1.9.4): https://registry.npmjs.org/leaflet/latest
- @types/leaflet on npm (1.9.23): https://registry.npmjs.org/@types%2fleaflet/latest
- pyshp on PyPI (3.2.0): https://pypi.org/pypi/pyshp/json
- python-dotenv on PyPI (1.2.4): https://pypi.org/pypi/python-dotenv/json
- requests on PyPI (2.34.2): https://pypi.org/pypi/requests/json

The GeoServer REST, GeoServer WFS output format, and Next.js docs pages appeared only in search results and were not fetched, so they are cited by name above with no URL.
