# Verify: Layer data model & config · spec 0002 · updated 2026-12-18
_Steps derived from spec 0002 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Commands
- [x] Parse `config/layers/health_facilities.json` and the JSON block under *Layer config file* in `index.md` → deep equal → AC-1
- [x] `git diff --quiet HEAD -- config/map.json lib/map.ts` → exit 0 → AC-1
- [x] `npm run check:layers` → prints `health_facilities`, `getLayer("health_facilities")` defined, `constructor`/`toString`/`__proto__` undefined, ends `All layer checks passed.` → AC-2
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build` → all pass → AC-2
- [x] `npm run check:layers` → 17 invalid fixtures each print `ok` with an error naming their key path; valid fixture parses unchanged; `duplicate layer name` thrown → AC-3
- [x] Break `config/layers/health_facilities.json` (for example set `"marker": "pin"`), run `npm run build` → fails with `layer config health_facilities: marker: ...`; restore → AC-2, AC-3
- [x] `grep -rnE "\bfs\b|readFile|require\(" app components lib` → no matches → AC-4
- [x] `grep -rniE "health_facilities|vl_type|VL_Facility_Type|New_Latitude|New_Longitude|Diagnosis Only|Diagnosis and Treatment|984EA3|4DAF4A|\"Hospital\"|'Hospital'" app components lib scripts/*.py | grep -v lib/layers/validate.fixtures.ts` → only `lib/layers/index.ts` import line (exit 2 is fine while no `scripts/*.py` exists) → AC-5
- [x] Add `config/layers/test_layer.json` (`typeField` `kind` from column `Kind`, values `A`/`B`, other colours) plus one import and one array entry in `lib/layers/index.ts`; run `npm run check:layers` and `npm run build` → both pass, `test_layer` listed, `getLayer("test_layer")` returns it; rehearsal adds exactly those 2 paths; revert → AC-6

## Value sourcing
- [x] Change a `values[].color` or `label` in the JSON → `npm run check:layers` and build still pass with no code change (colours and labels come only from `values[]`) → AC-5, AC-11 seed
- [x] Rename `typeField` in the rehearsal layer → registry still loads; no code names a field → AC-5, AC-6

## Upload script (feature 4) · verified 2026-12-18
- [x] `scripts/.venv/bin/python scripts/upload_layer.py health_facilities --dry-run` → `accepted 59, rejected 0`, exit 0; DBF fields (after `DeletionFlag`) `["name","C",44,0]`, `["vl_type","C",23,0]`; `.cpg` `UTF-8`; `.prj` the ESRI WGS84 WKT; zip holds the 5 files → AC-8
- [x] `--dry-run --source <fixture.csv>` (one bad row of each kind, `requests` import blocked) → rejects exactly rows 3, 5, 7, 9, 11 as `row <n> (line <n+1>): <reason>`, accepts 54, no REST call, exit 0 → AC-9
- [x] 15 broken configs or setups (marker, field name over 10 chars, `typeField` ref, duplicate value, colour, bounds order, missing `geometry.lat`, layer name, missing source, column and geometry column not in header, stem not equal to `name`, invalid JSON, several configs unnamed, missing env) → each exits 1 naming the key; valid config passes → AC-7
- [x] Grep `scripts/upload_layer.py` for layer names, columns, values, colours, bounds → no matches; `npm run lint:py`, `npm run format:py:check` clean → AC-7
- [x] Fresh server: observed in the `/develop` session, 2026-12-18 (engineer's record). Before the first upload, anonymous `GEOSERVER_URL/va_prototype/ows` returned 404 and global GetCapabilities listed 119 layers, none in `va_prototype`. First real run: `GET .../rest/workspaces/va_prototype -> 404`, `POST .../rest/workspaces -> 201`, `PUT .../datastores/health_facilities/file.shp?configure=all&update=overwrite&charset=UTF-8 -> 201`, `CRS ok: EPSG:4326`, `WFS ok: 59 features, first point inside bounds`. Second run: workspace GET 200, no POST, PUT 201, 59 features → AC-9
- [x] Real run in `/check verify`: `accepted 59, rejected 0`, PUT 201, `CRS ok: EPSG:4326`, anonymous WFS 59 features, exit 0 → AC-9
- [x] Rerun → exit 0; REST lists exactly one datastore, one feature type, one layer (`health_facilities`), so nothing duplicated → AC-9
- [x] Anonymous WFS GetFeature → 59 features, properties exactly `name` and `vl_type`, no null or padded values, both `vl_type` values from `values[]`, all points `Point` inside `bounds`, `Tefera Hailu Mémorial Hospital` as UTF-8 `C3 A9` (NFC)
- [x] `GEOSERVER_PASSWORD=wrong` → first GET 401, `check GEOSERVER_USER / GEOSERVER_PASSWORD in scripts/.env`, exit 1

## Facilities map (feature 5) · verified 2026-12-18
- [x] `npm run lint`, `npx tsc --noEmit`, `npm run check:geoserver` → all pass (GetCapabilities 200) → spec 0001
- [x] `npm run dev`, `GET /api/wfs?layer=health_facilities` → 200, `content-type: application/json; charset=utf-8`, `cache-control: no-store`; 59 features, properties exactly `name` and `vl_type` (from config `fields[].name`), no null or padded values, every `vl_type` in `values[].value` (33 `Diagnosis and Treatment`, 26 `Diagnosis Only`), every geometry a `Point` with `[lon, lat]` inside `bounds`; `Tefera Hailu Mémorial Hospital` equals the CSV byte for byte (`4d c3 a9 6d`, NFC) → AC-10
- [x] `GET /api/wfs?layer=nope`, `layer=toString`, `layer=__proto__`, no `layer` → each 400 `{"error":"unknown_layer"}` → spec 0001 WFS read contract
- [x] Route error mapping, one dev server per case with env overrides (no `.env` change) and a local stub GeoServer: connection refused → 502 `geoserver_unreachable`; stub sleeping 15 s → 502 `geoserver_unreachable` after 10 s (`TimeoutError`); stub 403 → 502 `geoserver_forbidden`; stub 200 `application/xml` → 502 `layer_unavailable`; stub 500 → 502 `layer_unavailable`; real server, wrong workspace (404 html) → 502 `layer_unavailable`; real server, `GEOSERVER_URL` with trailing `/` → 200 FeatureCollection. Each failure logs one `[wfs] layer=… host/path …` line server side → spec 0001 WFS read contract
- [x] Grep (AC-5 pattern) over `app components lib scripts/*.py` → only the `lib/layers/index.ts` import; no `fs`/`readFile`/`require(` in `app components lib`; no default PNG marker, `addLayer`, `removeLayer`, `<GeoJSON`, or `style=` in `components lib`; `/api/wfs` only in `lib/wfs.ts`; `GEOSERVER_*` only in `app/api/wfs/route.ts`; no React or Next import in `lib/`; `ssr: false` in `components/MapClient.tsx`; `MapView` iterates the `layers` prop from `layerList` → AC-11, spec 0001 boundaries
- [x] `test_layer` rehearsal (`typeField` `kind`, values `A`/`B`, `marker` `circleMarker`, one import plus one array entry in `lib/layers/index.ts`) → `npm run check:layers` and `npm run build` pass, no component change; dev server serves it (`/api/wfs?layer=test_layer` → 502 `layer_unavailable`, not uploaded) while `health_facilities` still returns 59; reverted, tree clean → AC-11
- [x] Browser (Firefox, engineer observed): `http://localhost:3100` opens centered on Ethiopia at country zoom, OSM attribution bottom right, purple and green cross markers drawn, no broken marker images, no app errors in the console (one Firefox "microtasks reordered" warning, browser side) → Done when: page centered on Ethiopia
- [x] All 59 facilities appear: the live route response fed through `groupFeatures` (via `tsx`) gives `Diagnosis Only #984EA3: 26`, `Diagnosis and Treatment #4DAF4A: 33`, 0 skipped type, 0 skipped geometry, 59 unique marker keys; `LayerFeatures` renders one `FeatureMarker` per item; both colours seen on screen. Accepted by the engineer on that basis (an on screen DOM count was not run: the Firefox console would not take input) → Done when: all 59 facilities appear
- [x] Browser with `GEOSERVER_URL=http://127.0.0.1:9` → map renders with no markers and the alert "Ethiopia health facilities could not be loaded. The map server (GeoServer) could not be reached…" (engineer observed) → Done when: clear message if GeoServer is unreachable

## Acceptance-criteria coverage
- AC-1 steps 1, 2 · AC-2 steps 3, 4, 6 · AC-3 steps 5, 6 · AC-4 step 7 · AC-5 step 8 and value sourcing · AC-6 step 9
- AC-7 to AC-9: *Upload script (feature 4)* above. AC-10 and AC-11 (feature 5 part): *Facilities map (feature 5)* above; features 6 and 7 recheck AC-11 for the panel, legend, and info box.
