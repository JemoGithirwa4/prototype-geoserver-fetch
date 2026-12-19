# 0002. Layer data model and shared layer config

**Date**: 2026-12-18
**Status**: Accepted

## Summary

Each map layer is described by one JSON file in `config/layers/`. The Python upload script and the Next.js app both read that same file, so field names, type values, colours, and labels live in exactly one place. For the first layer (`health_facilities`), this spec gives the exact file contents, the TypeScript types, the Shapefile fields GeoServer will hold, and the GeoJSON property names the map will get back. To add a second dataset, you write one new JSON file and register it in `lib/layers/index.ts`. No other code changes.

## Requirements

**User stories**:
- As the engineer, I want one config file per layer that both the script and the app read, so a field name or colour never drifts between them.
- As the engineer, I want to add a second dataset by writing config, not code.

**Acceptance criteria** (feature 3 builds and `/check verify` checks AC-1 to AC-6):
- **AC-1**: `config/layers/health_facilities.json` exists and its parsed JSON deep equals the block in *Layer config file* below. `git diff --quiet HEAD -- config/map.json` exits 0 (unchanged).
- **AC-2**: `lib/layers/types.ts` exports `LayerConfig`, `LayerField`, `TypeValue`, `MarkerKind`, `HexColor` exactly as in *TypeScript types*. `lib/layers/index.ts` exports `layerList` (array in registry order), `layers` (a `ReadonlyMap<string, LayerConfig>` keyed by `name`), and `getLayer(name: string): LayerConfig | undefined`. `npm run check:layers` prints `health_facilities` and asserts `getLayer("health_facilities")` is defined and `getLayer("constructor")`, `getLayer("toString")`, `getLayer("__proto__")` are `undefined`. `npm run build` and `npm run lint` pass.
- **AC-3**: `npm run check:layers` feeds every fixture in `lib/layers/validate.fixtures.ts` to `parseLayerConfig` and passes only if each throws an `Error` whose message contains the fixture's expected key path (format in *Error messages*). One fixture per invalid case in *Key invariants*: bad `name`, field name over 10 chars, uppercase field name, duplicate field name, `typeField` not in `fields`, `titleField` not in `fields`, empty `values`, duplicate value, untrimmed value, colour not `#RRGGBB`, `south >= north`, `west >= east`, latitude out of range, unknown `marker`, field `type` other than `"C"`, geometry column also mapped, missing required key. The valid config returns unchanged and typed. A list with two configs of the same `name` makes the registry builder throw `duplicate layer name`.
- **AC-4**: No code reads `config/` at runtime: no `fs`, `readFile`, or `require` of `config/` anywhere in `app/`, `components/`, `lib/`.
- **AC-5**: No layer specific literal is hardcoded in code: a case insensitive grep for `health_facilities`, `vl_type`, `VL_Facility_Type`, `New_Latitude`, `New_Longitude`, `Diagnosis Only`, `Diagnosis and Treatment`, `984EA3`, `4DAF4A`, plus `"Hospital"` / `'Hospital'` as a quoted string, over `app/`, `components/`, `lib/` and `scripts/*.py` finds only the one import in `lib/layers/index.ts`. Comments and `lib/layers/validate.fixtures.ts` are exempt.
- **AC-6**: Second dataset rehearsal: add `config/layers/test_layer.json` with `"name": "test_layer"`, a different `typeField` (`kind`, mapped from column `Kind`), different `values` (`A`, `B`) and different colours, and add it to `lib/layers/index.ts` (one import line plus one array entry). Then `npm run check:layers` and `npm run build` pass, `getLayer("test_layer")` returns it, and `git status --porcelain` shows exactly those 2 paths. Revert afterwards.

**Contract acceptance criteria** (decided here, built and checked by the feature named):
- **AC-7** (feature 4): `scripts/upload_layer.py` reads `config/layers/<layer>.json` and uses only the keys listed in *How the Python script reads the config*. It applies the same checks as AC-3, plus: the file stem equals `name`, `source` exists, and the CSV header (read with `encoding="utf-8-sig"`) contains every `fields[].column` and both `geometry` columns. Any failure exits non zero naming the key. No field name, column name, value, or bound is a literal in the script.
- **AC-8** (feature 4): after `python scripts/upload_layer.py health_facilities --dry-run`, `scripts/build/health_facilities/health_facilities.dbf` read with pyshp has exactly these fields after dropping pyshp's internal `DeletionFlag`, in order: `["name", "C", 44, 0]`, `["vl_type", "C", 23, 0]`. `health_facilities.cpg` is `UTF-8`, `health_facilities.prj` is the ESRI WGS84 WKT from spec 0001.
- **AC-9** (feature 4): the real run reports 59 uploaded, 0 rejected. `--dry-run --source <fixture.csv>` on a scratch copy of the CSV with one bad row of each kind (type `Diagnosis only`, blank `New_Latitude`, `New_Latitude` `nan`, latitude `2.5`, blank `Hospital`) reports exactly those 5 rows as rejected, each with its data row number and reason, accepts the rest, and makes no REST call.
- **AC-10** (feature 5): anonymous WFS GetFeature (through `/api/wfs?layer=health_facilities`) returns 59 features. Each `properties` object has exactly the keys `name` and `vl_type` (lowercase, no padding spaces in values, no `null`). Every `vl_type` is one of `values[].value`. Every `geometry` is a `Point` with `coordinates` `[lon, lat]` inside `bounds`. One feature's `name` equals the CSV's `Tefera Hailu Mémorial Hospital` byte for byte (NFC, `é` = UTF-8 `C3 A9`).
- **AC-11** (features 5, 6, 7): the panel, legend, markers, and info box take title, description, labels, colours, marker kind, and property names only from the `LayerConfig` (see *Value sourcing*). Checked by: AC-5's grep stays clean, the map component iterates `layerList`, and with the AC-6 `test_layer` rehearsal in place, `npm run build` passes with no component change.

## Decision

**Chosen option**: Option 1: one self describing JSON per layer, with values as an ordered array of `{ value, label, color }`, read directly by Python and validated in TS by a small framework free parser.

**Implementation skills**: `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`), only for the later consumers (features 5 to 7).

### Recorded from spec 0001 (not reopened)

- One layer `health_facilities` in workspace `va_prototype` on `test-dmmg`, Shapefile store, EPSG:4326, ESRI WGS84 `.prj`, `.cpg` = `UTF-8`. Store name = layer name = zip base name = WFS `typeName` (`va_prototype:health_facilities`).
- `config/map.json` plus one `config/layers/<name>.json` per layer, static registry in `lib/layers/index.ts`, no runtime `fs`. `name` matches `^[a-z][a-z0-9_]{0,29}$`. The workspace lives only in root `.env`.
- Only mapped columns are written: `Hospital` → `name`, `VL_Facility_Type` → `vl_type`. Geometry from `New_Longitude`/`New_Latitude`. `Latitude`/`Longitude` are dropped. The info box reads coordinates from `geometry.coordinates`.
- Character field width = longest trimmed value in UTF-8 bytes, capped at 254.
- Rows whose trimmed type is not in `values`, with missing coordinates, or outside the bounds are rejected and reported, never fixed.

## Feature design

### Source data (checked 2026-12-18)

`data/Ethiopia_healthfacilities.csv`, UTF-8 with BOM (`EF BB BF`), 59 data rows. Header, exact:

```
Hospital,Latitude,Longitude,VL_Facility_Type,New_Latitude,New_Longitude
```

`VL_Facility_Type`: 33 `Diagnosis and Treatment`, 26 `Diagnosis Only`, nothing else. Longest `Hospital` is 44 bytes (`Oromia Health Bureau Moyale General Hospital`). One name has a non ASCII character (`Tefera Hailu Mémorial Hospital`, 31 bytes). At least one value has surrounding whitespace, so trimming matters. New coordinates span 3.555 to 14.399 N, 35.9 to 45.337 E, all inside bounds.

### Layer config file

`config/layers/health_facilities.json`, full contents:

```json
{
  "name": "health_facilities",
  "title": "Ethiopia health facilities",
  "description": "Health facilities offering viral load (VL) testing, by VL facility type.",
  "source": "data/Ethiopia_healthfacilities.csv",
  "geometry": { "lon": "New_Longitude", "lat": "New_Latitude" },
  "bounds": { "south": 3, "north": 15, "west": 33, "east": 48 },
  "fields": [
    { "column": "Hospital", "name": "name", "type": "C", "label": "Facility" },
    { "column": "VL_Facility_Type", "name": "vl_type", "type": "C", "label": "VL facility type" }
  ],
  "titleField": "name",
  "typeField": "vl_type",
  "values": [
    { "value": "Diagnosis Only", "label": "Diagnosis Only", "color": "#984EA3" },
    { "value": "Diagnosis and Treatment", "label": "Diagnosis and Treatment", "color": "#4DAF4A" }
  ],
  "marker": "divIcon"
}
```

Key meanings:

| Key | Meaning | Read by |
|---|---|---|
| `name` | Layer id: zip base, store, feature type, WFS `typeName` suffix, `?layer=` param, registry key. Must equal the file stem (checked by Python only; TS has no file name, so `check:layers` relies on review). | Python, TS |
| `title`, `description` | Panel heading and blurb (feature 6). | TS |
| `source` | CSV path relative to the repo root. | Python |
| `geometry.lon`, `geometry.lat` | CSV columns for the point. Never written as attributes. | Python |
| `bounds` | Accept box in degrees (inclusive). Rows outside are rejected. | Python (TS types it, does not use it yet) |
| `fields[]` | Ordered column mapping. `column` = CSV header, `name` = Shapefile and GeoJSON property name, `type` = dBase type (only `"C"` for now), `label` = info box row label. Array order = DBF field order = info box row order. | Python (`column`, `name`, `type`), TS (`name`, `label`) |
| `titleField` | Which field is the feature's display name (info box heading). | TS |
| `typeField` | Which field drives filtering and colour. | Python, TS |
| `values[]` | Allowed raw values of `typeField`, in legend and toggle order. `value` is the exact (trimmed) data string, `label` is what the UI shows, `color` is `#RRGGBB`. | Python (`value`), TS (all) |
| `marker` | `"divIcon"` or `"circleMarker"`. The cross shape and size are feature 6's look. | TS |

**Labels and colours live only in `values[]`.** The UI maps a feature's raw `properties[typeField]` to its `values[]` entry for label and colour. Labels equal the raw values today; change `label` to reword the UI without touching data.

| Value | Label | Colour |
|---|---|---|
| `Diagnosis Only` | Diagnosis Only | `#984EA3` (purple) |
| `Diagnosis and Treatment` | Diagnosis and Treatment | `#4DAF4A` (green) |

### Map config file

`config/map.json` already exists from feature 1 and stays exactly as is:

```json
{
  "basemap": {
    "tileUrl": "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    "attribution": "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors",
    "maxZoom": 19
  },
  "view": {
    "center": [9.1, 40.5],
    "zoom": 6
  }
}
```

Its type stays in `lib/map.ts` (already built, shown for completeness):

```ts
export type LatLng = [lat: number, lng: number];

export interface MapConfig {
  basemap: { tileUrl: string; attribution: string; maxZoom: number };
  view: { center: LatLng; zoom: number };
}
```

Python never reads `config/map.json`.

### TypeScript types

`lib/layers/types.ts`:

```ts
export type HexColor = `#${string}`;
export type MarkerKind = "divIcon" | "circleMarker";

export interface LayerField {
  column: string; // CSV header (upload only)
  name: string; // Shapefile field = GeoJSON property, ^[a-z][a-z0-9_]{0,9}$
  type: "C";
  label: string;
}

export interface TypeValue {
  value: string; // exact trimmed data value
  label: string;
  color: HexColor; // #RRGGBB
}

export interface LayerConfig {
  name: string; // ^[a-z][a-z0-9_]{0,29}$
  title: string;
  description: string;
  source: string;
  geometry: { lon: string; lat: string };
  bounds: { south: number; north: number; west: number; east: number };
  fields: LayerField[];
  titleField: string;
  typeField: string;
  values: TypeValue[];
  marker: MarkerKind;
}
```

`lib/layers/validate.ts` exports `parseLayerConfig(raw: unknown): LayerConfig` and `buildRegistry(raws: unknown[]): LayerConfig[]` (parses each, throws `duplicate layer name: <name>` on a repeat). JSON imports widen literals (`"C"` becomes `string`), so the registry passes each import through the parser instead of casting. It checks every rule in *Key invariants* that does not need the file system.

`lib/layers/index.ts`, the whole registry (relative import, so `lib/` ports without the `@/` alias):

```ts
import type { LayerConfig } from "./types";
import { buildRegistry } from "./validate";
import healthFacilities from "../../config/layers/health_facilities.json";

export const layerList: readonly LayerConfig[] = buildRegistry([healthFacilities]);
export const layers: ReadonlyMap<string, LayerConfig> = new Map(layerList.map((l) => [l.name, l]));
export const getLayer = (name: string): LayerConfig | undefined => layers.get(name);
export type { LayerConfig, LayerField, TypeValue, MarkerKind, HexColor } from "./types";
```

A `Map` (not a plain object) so `getLayer("toString")` and similar return `undefined`, keeping the WFS route's `unknown_layer` check honest.

**When the checks run**: `app/page.tsx` (a static Server Component, so it is rendered during `npm run build`) imports `layerList` and passes `layerList.length` or the names down, so an invalid config fails `npm run build`. `npm run check:layers` (`tsx scripts/check-layers.ts`, `tsx` added as a dev dependency) runs AC-2 and AC-3 directly.

### Error messages

Both sides use one format: `layer config <file or name>: <key path>: <problem>`. The key path uses dot and index syntax, for example `fields[1].name`, `values[0].color`, `bounds.south`, `typeField`. AC-3 and AC-7 assert the message contains the key path. Row rejects (Python) print `row <n> (line <n+1>): <reason>`, where data row 1 is CSV line 2.

### How the Python script reads the config

- **Path**: `root / "config" / "layers" / f"{layer}.json"`, where `root = Path(__file__).resolve().parents[1]` (spec 0001). Read with `json.loads(path.read_text(encoding="utf-8"))`. Python never imports or parses TS.
- **Keys used**: `name`, `source`, `geometry.lon`, `geometry.lat`, `bounds.south|north|west|east`, `fields[].column`, `fields[].name`, `fields[].type`, `typeField`, `values[].value`.
- **Keys ignored**: `title`, `description`, `fields[].label`, `titleField`, `values[].label`, `values[].color`, `marker`. Unknown extra keys are ignored by both sides.
- **Checks before any network call**: everything in *Key invariants*, plus file stem equals `name`, `root / source` exists, and the CSV header (opened with `encoding="utf-8-sig"`, which strips the BOM) contains every `fields[].column`, `geometry.lon`, and `geometry.lat`.
- **Command line** (extends spec 0001): `python scripts/upload_layer.py [layer] [--source <csv>] [--dry-run]`. `--source` overrides `source` for this run only. `--dry-run` validates, writes the Shapefile and zip into `scripts/build/<layer>/`, prints the report, and makes no REST call. Without `--dry-run` the same build folder is used, then uploaded.
- **Per row**: trim every mapped value and both coordinates (on upload only; GeoServer already strips DBF padding on read). Reject with row number and reason (see *Error messages*) when: any mapped field is empty after trim; the trimmed `typeField` value is not in `values[].value` (exact, case sensitive match); either coordinate is empty, not a number, or not finite (`math.isfinite`, so `nan` and `inf` fail); or the point is outside `bounds` (inclusive, tested as `south <= lat <= north and west <= lon <= east`). Accepted rows write the trimmed values. Rejects are reported, never fixed.

### Shapefile schema and WFS output

| Shapefile field (DBF) | dBase type | Width | Decimals | From CSV |
|---|---|---|---|---|
| `name` | C (character) | 44 | 0 | `Hospital` |
| `vl_type` | C (character) | 23 | 0 | `VL_Facility_Type` |
| (geometry) | POINT | n/a | n/a | `New_Longitude`, `New_Latitude` |

Widths are computed at upload (longest trimmed value in UTF-8 bytes, minimum 1, maximum 254), so 44 and 23 are the expected values for this CSV, not constants in config.

Expected WFS 1.0.0 GeoJSON (feature id and order are GeoServer's; do not rely on them):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "id": "health_facilities.1",
      "geometry": { "type": "Point", "coordinates": [37.32807, 11.5916] },
      "geometry_name": "the_geom",
      "properties": { "name": "Defence Hospital", "vl_type": "Diagnosis and Treatment" }
    }
  ]
}
```

Property names are exactly `fields[].name`, lowercase, in the case written to the DBF. The app reads properties only as `feature.properties[field.name]`, `feature.properties[layer.titleField]`, and `feature.properties[layer.typeField]`. Coordinates are `[lon, lat]`; the info box shows them as lat, lon.

### Data model sketch

- **LayerConfig** (one per JSON file, key `name`, unique across the registry) has 1..N **LayerField** (unique `name`) and 1..N **TypeValue** (unique `value`).
- `titleField` and `typeField` each reference one `LayerField.name`.
- **Facility feature** (GeoServer, read only from the app): `id` (GeoServer), `geometry` Point EPSG:4326, `properties` = one string per `LayerField.name`.

No state machine.

### API surface

No new endpoints. The interfaces this spec defines:

| Interface | Signature | Output | Errors |
|---|---|---|---|
| `parseLayerConfig` | `(raw: unknown) => LayerConfig` | typed config | throws `Error` naming the key |
| `getLayer` | `(name: string) => LayerConfig \| undefined` | config or `undefined` | none (route maps `undefined` to `400 unknown_layer`, spec 0001) |
| `layerList` / `layers` | constants | registry | module load throws on invalid or duplicate config |
| Python loader | `load_layer_config(layer: str) -> dict` | parsed dict | `SystemExit` non zero, message names file and key |

### Value sourcing

| Action | Value | Source |
|---|---|---|
| Upload | CSV path | `source` |
| Upload | Columns to write and their Shapefile names | `fields[].column` → `fields[].name` |
| Upload | Field type and width | `fields[].type`; width computed from data |
| Upload | Point | `geometry.lon`, `geometry.lat` |
| Upload | Accept box | `bounds` |
| Upload | Allowed types | `values[].value` of `typeField` |
| Upload, WFS route | Store, layer, `typeName` | `name` plus `GEOSERVER_WORKSPACE` (root `.env`) |
| Panel (6) | Heading, blurb | `title`, `description` |
| Panel, legend, markers (5, 6) | Toggle list and order, label, colour | `values[]` |
| Markers (5, 6) | Marker kind | `marker` |
| Filter (5) | Which property to group by | `typeField` |
| Info box (7) | Heading | `properties[titleField]` |
| Info box (7) | Rows and their labels | `fields[]` order, `label`, `properties[name]`; type row also shows the `values[]` label |
| Info box (7) | Coordinates | `geometry.coordinates` `[lon, lat]` |
| Map (5) | Which layers to draw | `layerList` |

### Key invariants

Checked by both `parseLayerConfig` and the Python loader:
- `name` matches `^[a-z][a-z0-9_]{0,29}$`.
- Every `fields[].name` matches `^[a-z][a-z0-9_]{0,9}$` (10 chars max, lowercase, so GeoJSON case is predictable). Field names are unique.
- `fields[].type` is `"C"`.
- `titleField` and `typeField` are each a `fields[].name`.
- `values` is non empty, `value`s are unique and already trimmed, every `color` matches `^#[0-9A-Fa-f]{6}$`.
- `bounds`: `south < north`, `west < east`, latitudes in [-90, 90], longitudes in [-180, 180].
- `marker` is `"divIcon"` or `"circleMarker"`.
- `geometry.lon`/`lat` are not also a `fields[].column`.

Two rules here are stricter than spec 0001, on purpose: field names must be lowercase (so GeoJSON property case is predictable), and a computed character width is at least 1 (pyshp needs a positive size).

Expected of the data: the upload rejects every row whose type is not in `values[].value`, so GeoServer should hold none. The app still defends against it: feature 5 skips any feature whose `properties[typeField]` is not in `values[].value` and logs one `console.warn` per layer naming the count.

### Security model

Config is public, committed, non secret. It never holds the workspace, URL, or credentials (root `.env` and `scripts/.env`, spec 0001). The WFS layer is anonymously readable by design (spec 0001).

### Configuration required

No new env vars.

### Adding a second dataset

Files touched:
1. **New** `config/layers/<name>.json` (same shape).
2. **Edit** `lib/layers/index.ts`: one `import` line and one entry in the `[...]` array. (Static imports keep it portable; a glob import is bundler specific.)
3. **New** data file at the JSON's `source` (data, not code).

Then run `python scripts/upload_layer.py <name>`. Nothing else changes. Limits: point layers only, text (`C`) fields only. A numeric field or a polygon layer needs a spec update first.

### Critical test scenarios

- Happy path: `npm run check:layers` loads the registry, `getLayer("health_facilities")` matches the JSON, prototype names return `undefined`, build passes. Verifies AC-1, AC-2.
- Invalid config: each fixture in `validate.fixtures.ts` throws with its key path; duplicate names throw. Verifies AC-3.
- Hardcoding: grep for runtime `fs` on `config/` and for the layer literals. Verifies AC-4, AC-5.
- Extensibility: the `test_layer` rehearsal. Verifies AC-6.
- Upload contract: DBF field defs from `--dry-run`, 59/0 report, the 5 row reject fixture with no REST call. Verifies AC-7 to AC-9.
- WFS contract: property keys, case, values, coordinates, the accented name. Verifies AC-10.

## Build plan

Skateboard: this is a foundation, so it lands whole and small, ready for feature 4 to consume.

1. Write `config/layers/health_facilities.json` exactly as above, satisfies **AC-1**.
2. Write `lib/layers/types.ts`, satisfies **AC-2**.
3. Write `lib/layers/validate.ts` (`parseLayerConfig` with every invariant and key path errors, `buildRegistry` with the duplicate check), satisfies **AC-3**.
4. Write `lib/layers/index.ts` (registry, `layerList`, `layers` as a `Map`, `getLayer`), satisfies **AC-2**, **AC-4**, **AC-5**.
5. Import `layerList` in `app/page.tsx` so the build evaluates the registry, satisfies **AC-2**.
6. Add `tsx` as a dev dependency, `lib/layers/validate.fixtures.ts`, `scripts/check-layers.ts`, and the `check:layers` npm script, satisfies **AC-2**, **AC-3**.
7. Run `npm run check:layers`, `npm run build`, `npm run lint`, the grep checks, and the `test_layer` rehearsal (then revert), satisfies **AC-4**, **AC-5**, **AC-6**.

AC-7 to AC-9 are built by feature 4 (`/develop upload script`); AC-10 and AC-11 by features 5 to 7.

## Consequences

**Positive**:
- One edit point per layer for names, values, labels, colours. Python and TS cannot drift.
- Bad config fails `npm run build` (because `app/page.tsx` imports the registry) or the script before any upload, with the key path named.
- `lib/layers/` ports as is.

**Negative / tradeoffs**:
- The invariants are implemented twice (TS and Python). A new rule must be added to both. AC-3 and AC-7 list the same cases to keep them aligned.
- Widths depend on data, so a longer name on a later upload changes the schema and can trigger the `update=overwrite` staleness from spec 0001 (detected, manual fallback).
- Adding a layer is one JSON plus two lines in one TS file, not zero code. The cost of static imports.
- Text only, point only. Numeric or polygon data needs a spec change.
- `bounds` is typed in TS but unused there for now.

**Neutral**:
- `config/map.json` and `lib/map.ts` are unchanged; `MapConfig` stays in `lib/map.ts`, not `lib/layers/types.ts` as spec 0001's table hinted.

## Follow-up

- [x] Feature 4 builds the Python loader to *How the Python script reads the config*, including `--source`, `--dry-run`, and AC-7 to AC-9. → [verify.md](verify.md)
- [x] Feature 6 decides the cross icon look (shape, size, stroke) within `marker: "divIcon"` and the `values[].color`s. → spec 0003 *Marker look*
- [x] Features 5 to 7 settle their own UI details: initial visibility (suggested: all values on), state and React keys across layers (suggested: `${layer}:${value}`), whether the info box repeats `titleField` as a row (suggested: no), coordinate precision (suggested: 5 decimals), and whether `bounds` drives `fitBounds` (suggested: no, `config/map.json` view stays the start view). → all suggested defaults adopted
- [ ] When `/test` sets up a runner, move the `check:layers` fixtures into unit tests.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).
