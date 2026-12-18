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

## Acceptance-criteria coverage
- AC-1 steps 1, 2 · AC-2 steps 3, 4, 6 · AC-3 steps 5, 6 · AC-4 step 7 · AC-5 step 8 and value sourcing · AC-6 step 9
- AC-7 to AC-9: *Upload script (feature 4)* above. AC-10 and AC-11 are built and checked by features 5 to 7.
