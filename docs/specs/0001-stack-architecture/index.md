# 0001. Next.js map app and Python upload script on the remote GeoServer

**Date**: 2026-12-17
**Status**: Accepted

## Summary

The prototype uses the existing remote GeoServer (`test-dmmg`). Nothing runs in Docker on your machine. A small Python script turns the CSV into a zipped Shapefile and uploads it through GeoServer's REST API (its programmatic admin interface) into a dedicated workspace called `va_prototype`. The map is a Next.js app with react-leaflet. It reads the layer as GeoJSON over WFS (GeoServer's feature download service) through its own `/api/wfs` route, so the browser never calls GeoServer directly. Next.js matches the project this prototype will be ported into. The parts that matter (layer config, WFS URL builder, filtering) are plain TypeScript, so they move over unchanged.

## Requirements

Decision spec: no feature acceptance criteria here. Feature 1 is done when this spec is recorded, GeoServer is reachable from your machine (`npm run check:geoserver` passes), and the empty map page loads in the browser. The scaffold steps come from `## Proposed stack` at `/develop` time.

## Decision

**Chosen option**: Option 1: Next.js (App Router) + react-leaflet, with a WFS only route handler, plus a pyshp based Python upload script, all talking to the remote GeoServer.

**Implementation skills**: `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`)

You build one repo: a Next.js app at the root, the upload script in `scripts/`, and shared JSON config in `config/` that both of them read.

## Proposed stack

| Layer | Choice | Reason |
|---|---|---|
| Map server | Existing remote GeoServer at `GEOSERVER_URL` (`test-dmmg`), workspace `va_prototype` | Already running, REST uploads proven. No local Docker. |
| Store kinds | Shapefile (vector) and GeoTIFF (raster) only | Engineer constraint. This prototype uses Shapefile only. |
| Upload format | Zipped Shapefile: `<layer>.shp/.shx/.dbf/.prj/.cpg`, `.prj` = ESRI WGS 84 WKT, `.cpg` = `UTF-8` | Field names max 10 chars (dBase limit). `.cpg` plus a UTF-8 DBF keeps "Mémorial" intact. |
| Upload script language | Python 3.10+ with `requests` 2.34, `pyshp` 3.2, `python-dotenv` 1.2 (all need Python 3.10+) | Based on your sample `upload_layer.py`. pyshp is pure Python (no GDAL install). |
| Python environment | `scripts/.venv` + `scripts/requirements.txt` | Three dependencies; works anywhere Python 3 is installed. The venv is excluded from ESLint and `tsconfig.json`. |
| Map app framework | Next.js 16.5 (App Router), React 19.3, TypeScript, npm | Matches the target project, so the port is a copy, not a rewrite. |
| Map library | Leaflet 1.9.4 + react-leaflet 5.0 (+ `@types/leaflet`) | Declarative layers per type, mounted and unmounted from React state. |
| Basemap | OpenStreetMap standard tiles, URL and attribution from `config/map.json` | Fine for an internal demo. The OSM tile policy rules out heavy or production use. |
| Data transport | WFS 1.0.0 `GetFeature`, `outputFormat=application/json` (GeoJSON) | The full layer is 59 points. Load it once and filter in the browser. |
| Browser to GeoServer path | Next.js route handler `app/api/wfs/route.ts` (WFS GetFeature only) | Same origin, so no CORS. Never exposes `/rest`. Distinct error codes. Also works for a hosted demo. |
| Shared config | `config/map.json` + `config/layers/<layer>.json`, typed in TS by `lib/layers/types.ts`, loaded through a static registry | Python reads them with stdlib `json`, and TS imports them. One source for names, fields, values, colours, and the map view. |
| Settings and secrets | Root `.env` (URL, workspace) and `scripts/.env` (credentials), both git ignored, each with a committed `.env.example` | Credentials never sit where Next.js loads env files. |
| Hosting | Local only: `npm run dev` | The hosted demo is deferred. |
| Observability | Console output: the script prints each REST step and its HTTP status, the route handler logs upstream failures with their error code | Enough for a team demo. |

### Repo layout

```
app/                     Next.js App Router: page.tsx (Server Component), api/wfs/route.ts
components/              React components that only render (MapClient wrapper, MapView, LayerPanel, InfoBox)
lib/                     framework free TS: layers/ (types.ts + index.ts registry), wfs.ts (URL + fetch + parse), filter.ts (by type field)
config/map.json          basemap tile URL + attribution, initial view (center, zoom)
config/layers/           health_facilities.json (shared with Python)
scripts/                 upload_layer.py, requirements.txt, .env.example (.env and .venv/ git ignored)
data/                    Ethiopia_healthfacilities.csv (moved from the root)
.env.example, .gitignore
```

### Feature ownership of the scaffold

- **Feature 1 (scaffold)**: the Next.js app, dependencies, `config/map.json`, an empty map centered from it, both `.env.example` files, `.gitignore`, ESLint and tsconfig excludes for `scripts/.venv`, `npm run check:geoserver`, moving the CSV to `data/`, and deleting the root `upload_layer.py`. `.gitignore` and that deletion land **before the first commit** (the sample holds the internal hostname and placeholder credentials).
- **Feature 3**: `config/layers/health_facilities.json`, `lib/layers/` (types + registry).
- **Feature 4**: `scripts/upload_layer.py`, `scripts/requirements.txt`.
- **Feature 5**: `app/api/wfs/route.ts`, `lib/wfs.ts`, `lib/features.ts`, and the facility layers on the map.

### Boundaries the build must keep

- **Portable core in `lib/`.** Layer config, the WFS URL builder and fetch, and filtering by the type field are plain TS modules with no React or Next imports. Components in `components/` only render.
- **Client only map.** `app/page.tsx` stays a Server Component. It renders a small `"use client"` wrapper (`components/MapClient.tsx`) that holds the `next/dynamic(() => import("./MapView"), { ssr: false })` call. `ssr: false` is only allowed inside a Client Component, and Leaflet needs `window`. `MapView` imports `leaflet/dist/leaflet.css`.
- **No default Leaflet PNG markers.** Their image paths break under Next bundling. Markers are `CircleMarker` or a `divIcon` (feature 6 owns the cross icon look).
- **Filtering pattern.** Visible types live in React state. For each type value in the layer config, render one `LayerGroup` with `key={type}` holding that type's pre filtered features, and mount or unmount it from that state. Never hide features through a `style` prop. Never rely on changing a `<GeoJSON data>` prop, because react-leaflet ignores data changes after mount. No imperative `addLayer`/`removeLayer`.
- **Config through the registry.** `lib/layers/index.ts` statically imports every `config/layers/*.json` (`resolveJsonModule`) into a `Record<string, LayerConfig>`. The route handler, the client, and tests use that registry, never a runtime `fs` read of `config/` (that breaks in standalone builds and after a port).

### Upload script contract (`scripts/upload_layer.py`)

Based on the vector part of your sample. Raster code is dropped.

**Command**: `python scripts/upload_layer.py [layer]`. `layer` is a config name in `config/layers/`. It defaults to the only file there, and errors if there are several and none is named. The repo root is `Path(__file__).resolve().parents[1]`. Every path (both env files, config, the CSV) resolves from it, never from the current directory. The one deliberate exception is a `--source` path you type on the command line: it resolves from the current directory, like any CLI argument.

1. **Settings.** `load_dotenv(root/".env")` then `load_dotenv(root/"scripts"/".env")`, by explicit path. Read `GEOSERVER_URL` (strip a trailing `/`), `GEOSERVER_WORKSPACE`, `GEOSERVER_USER`, `GEOSERVER_PASSWORD`. If any is missing, exit non zero and name the file it belongs in.
2. **Config.** Read `config/layers/<layer>.json`. Validate the layer name against `^[a-z][a-z0-9_]{0,29}$`, and every Shapefile field name as 10 chars or fewer. Fail on any violation.
3. **Shapefile.** Use `shapefile.Writer(..., shapeType=POINT, encoding="utf-8")`. Write only the mapped fields. Size each character field by the longest value **in UTF-8 bytes** (`len(v.encode("utf-8"))`), capped at 254. Geometry comes from `New_Longitude`/`New_Latitude`. Write `<layer>.prj` with the ESRI WKT constant `GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]` and `<layer>.cpg` containing `UTF-8`. Zip the five files with base name = layer name. Data rules (BOM, trim, bounding box rejects) are feature 4's.
4. **Workspace.** `GET /rest/workspaces/{ws}`. 404 → `POST /rest/workspaces` with `<workspace><name>{ws}</name></workspace>`, which must return 201.
5. **Upload.** `PUT /rest/workspaces/{ws}/datastores/{layer}/file.shp?configure=all&update=overwrite&charset=UTF-8`, `Content-type: application/zip`, body = the zip file opened in binary mode. Store name = feature type name = layer name. Do **not** send the follow up `featuretypes` POST. `configure=all` already publishes the layer, and a second POST fails or duplicates it.
6. **CRS check.** `GET /rest/workspaces/{ws}/datastores/{layer}/featuretypes/{layer}.json` with auth. Assert `featureType.srs == "EPSG:4326"`, else fail with "GeoServer did not match the .prj to EPSG:4326".
7. **Anonymous read and count check.** `GET {GEOSERVER_URL}/{ws}/ows?service=WFS&version=1.0.0&request=GetFeature&typeName={ws}:{layer}&outputFormat=application/json`, **without auth**. Assert 200, a JSON body, `len(features)` equal to the accepted row count, and that the first feature's coordinates fall inside the Ethiopia bounding box (catches an axis swap or a wrong CRS). On 401/403 or an XML body, fail with "check the data security rules for `{ws}.*.r` (anonymous read)". A count mismatch on a rerun means stale overwrite state (see the fallback below).
8. **HTTP rules.** Every request has `timeout=(10, 120)` (connect, read). The workspace GET's 404 is the only tolerated non 2xx status. 401/403 anywhere aborts with "check GEOSERVER_USER / GEOSERVER_PASSWORD in scripts/.env". Any other non 2xx aborts via `raise_for_status()`. Print the method, the URL (no credentials) and the status for each step. Exit 0 only when every step succeeds.

**Fallback if overwrite goes stale** (changed fields or bounds not picked up): before the PUT, if the store exists, `DELETE /rest/workspaces/{ws}/datastores/{layer}?recurse=true`, then PUT clean. This is documented, not built in. Steps 6 and 7 detect when you need it.

### WFS read contract (`app/api/wfs/route.ts`)

- `export const dynamic = "force-dynamic"`. `GET /api/wfs?layer=<name>`. `layer` must be a key in the layer registry, otherwise `400 { "error": "unknown_layer" }`.
- Upstream: `{GEOSERVER_URL}/{GEOSERVER_WORKSPACE}/ows` with the query built by `URLSearchParams`: `service=WFS`, `version=1.0.0`, `request=GetFeature`, `typeName={ws}:{layer}`, `outputFormat=application/json`. WFS 1.0.0 always returns lon/lat axis order for EPSG:4326. Fetch with `cache: "no-store"` and `signal: AbortSignal.timeout(10_000)`. No credentials are sent (anonymous read).
- Error mapping (all `502` with a JSON body, logged server side):
  - network error or timeout → `{ "error": "geoserver_unreachable" }`
  - upstream 401/403 → `{ "error": "geoserver_forbidden" }`
  - upstream 200 with a non JSON content type (GeoServer returns a missing layer as an XML ServiceException with status 200), or any other non 2xx → `{ "error": "layer_unavailable" }`
- On success, return the upstream GeoJSON with `content-type: application/json`. Passing the body through unparsed is allowed.
- `lib/wfs.ts` builds the browser URL (`/api/wfs?layer=...`), maps the three error codes to user messages for feature 5, and is the only code that knows the proxy path.
- 10 s is enough for a demo. If a cold `test-dmmg` times out in practice, raise it here only.

### Configuration required

Root `.env` (read by Next.js and the script; nothing secret):
- `GEOSERVER_URL`: base URL ending in `/geoserver` (the `test-dmmg` instance). Trailing `/` stripped by both the script and `lib/wfs.ts`.
- `GEOSERVER_WORKSPACE`: `va_prototype` (the default in `.env.example`). The workspace lives **only** here. Layer configs never repeat it.

`scripts/.env` (read only by the script):
- `GEOSERVER_USER`, `GEOSERVER_PASSWORD`: REST credentials.

Root `.env.example` carries a one line warning: do not create `.env.local` or `.env.development`. Next.js would prefer them, but the script reads only `.env`, so the two would drift apart.

`npm run check:geoserver`: an anonymous `GET {GEOSERVER_URL}/ows?service=WFS&request=GetCapabilities` that exits 0 on 200. This is feature 1's "GeoServer reachable" check.

`.gitignore` covers `.env`, `scripts/.env`, `scripts/.venv/`, `node_modules/`, `.next/`, and the script's generated `*.zip` and build folder.

### Shared config constraints (feature 3 designs the full schema within these)

- `config/map.json`: basemap `tileUrl` and `attribution` (OSM: `© OpenStreetMap contributors`), and the initial `view` `{ center, zoom }` (Ethiopia, about `[9.1, 40.5]`, zoom 6).
- One `config/layers/<layer>.json` per layer, holding at least:
  - `name`: matches `^[a-z][a-z0-9_]{0,29}$`. It is the zip base name, store name, WFS `typeName` and URL param. The first layer is `health_facilities`.
  - `title`, `description`: for the panel (feature 6).
  - `source`: the CSV path relative to the repo root (`data/Ethiopia_healthfacilities.csv`).
  - The column mapping, CSV column to Shapefile field, each field 10 chars or fewer. Only mapped columns are written: `Hospital` → `name`, `VL_Facility_Type` → `vl_type`. `New_Latitude`/`New_Longitude` become the geometry. The old `Latitude`/`Longitude` are dropped. The info box (feature 7) reads coordinates from `geometry.coordinates`.
  - `typeField`: `vl_type`, plus its `values` (`Diagnosis Only`, `Diagnosis and Treatment`) with a colour each.
  - `marker`: the marker kind (`circleMarker` or `divIcon`). No default PNG markers.
- **Unmapped type values** (null, trailing space, unseen value): recommended, the script trims and then rejects and reports any row whose type is not in `values`, so the map never receives one. Feature 3 confirms.
- Both the script and the app take every field name from these files and never hardcode one.

## Build plan

Decision spec: the scaffold steps are derived by `/develop` from `## Proposed stack` when feature 1 is built. Build order across features: 1 → 3 → 4.

## Consequences

**Positive**:
- Porting to the target Next.js project means copying `lib/`, `components/`, `config/` and the route handler.
- No local infrastructure to run. Uploads are repeatable, and the script proves each one (CRS, count, bounding box, anonymous read).
- No CORS change is needed on GeoServer, now or for a hosted demo.
- REST credentials never sit in a file Next.js loads.

**Negative / tradeoffs**:
- The shared `test-dmmg` server is a single point of failure for the demo. If it is down or reset, the map shows the unreachable message until you upload again.
- Next.js is heavier than a single page Vite app for one map. You accept it for port fidelity.
- `update=overwrite` can keep a stale feature type after a schema change. You get a detected failure and a manual fallback, not a self healing upload.
- WFS 1.0.0 is old. If a later layer needs WFS 2.0 features (paging, joins), axis order must be handled explicitly.
- Anonymous WFS read makes the layer public to anyone who can reach `test-dmmg`. That is fine for a health facility list, but not for sensitive layers.
- Client side filtering loads the whole layer. Fine at 59 points, wrong at tens of thousands.
- Two env files means two `.env.example` files to keep in step.

**Neutral**:
- The CSV moves into `data/`.

## Follow-up

- [ ] Connect the official Next.js MCP server (your setup step): `claude mcp add next-devtools -- npx -y next-devtools-mcp@0.4.2` (needs Node 20.19+). It gives the agent live build and route errors from the dev server.
- [x] Record in root `AGENTS.md` (`/audit`): skill `vercel-react-best-practices` under `## Agent skills`; MCP `next-devtools`; declined: the community Leaflet, GeoServer and Next.js pattern skills, and `geoserver-mcp`.
- [x] Create your local `.env` and `scripts/.env` from their `.env.example` files. Both now exist, and `scripts/upload_layer.py` reads them from the repo root (`ROOT`).
- [ ] Check the target project's React major before porting. react-leaflet 5 requires React 19. If the target is on React 18, the port needs react-leaflet 4.x instead (its API is nearly identical).

## Rationale

Reasoning and options: see [rationale.md](rationale.md).
