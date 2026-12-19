# Scope: GeoServer + Leaflet prototype

A local prototype that loads the Ethiopia health facilities dataset into GeoServer and shows it on an OpenStreetMap based web map, with a layer panel inspired by the dudumapper.icipe.org dataset card. It is an internal demo for the team, to prove the GeoServer to Leaflet pattern end to end.

**Build approach:** Skateboard (ship the smallest usable whole first, then grow it: facilities on a map, then the panel and info box).
**Build order:** 1 → 3 → 4, then 5, 6, 7.
**Workflow:** Alpha (after `/develop`, `/check verify` on the real map). The project default level of rigor. `/architect` is the recommended first stop for a feature with a real decision, but skippable when you already know the build. Any feature can carry its own tag (e.g. `· Beta`) to do more or less.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use `/develop` and skip `/architect`. You decide when a feature is `done`._

## At a glance

| # | Feature | Phase | Status |
|---|---------|-------|--------|
| 1 | Stack & architecture | Foundation | done |
| 2 | Coding standards & tooling | Foundation | done |
| 3 | Layer data model & config | Foundation | done |
| 4 | Upload script | Slice 1 | done |
| 5 | Facilities map | Slice 2 | done |
| 6 | Layer panel | Slice 3 | done |
| 7 | Facility info box | Slice 3 | in-progress |

## Foundations

### 1. Stack & architecture · done
Use the existing remote GeoServer (`test-dmmg`, no local Docker), a Python upload script, and a Next.js + react-leaflet map page that reaches GeoServer's WFS through its own `/api/wfs` route (same origin, no CORS). Then scaffold a runnable project.
**Done when:** the decisions are recorded in a spec, GeoServer is reachable (`npm run check:geoserver` passes), and an empty map page loads in the browser.
spec [0001](../specs/0001-stack-architecture/index.md) · code in `app/`, `components/`, `lib/`, `config/`, `scripts/`
- [x] Decide the stack (spec): `/architect stack & architecture`
- [x] Scaffold from the decision: `/develop stack & architecture`
- [x] Verify it: `/check verify stack & architecture`

### 2. Coding standards & tooling · done
Capture conventions from the real scaffolded project, then install light lint and format tooling.
**Done when:** root `AGENTS.md` reflects the real stack, and lint and format run clean.
- [x] Capture conventions + tooling choices: `/audit`
- [x] Install format tooling: `/develop coding standards & tooling`

### 3. Layer data model & config · done
How the facilities live in GeoServer (store kind, workspace and layer names, attribute names and types, CRS), plus the small config that keeps the layer generic: layer name, the type field (`VL_Facility_Type`), its values, and their colors.
**Done when:** the layer schema and the config shape are recorded, and a second dataset could be added by writing a new config, not new code.
spec [0002](../specs/0002-layer-data-model-config/index.md) · code in `config/layers/`, `lib/layers/`, `scripts/check-layers.ts`
- [x] Design it (spec): `/architect layer data model & config`
- [x] Build it: `/develop layer data model & config`
  - [x] Layer config JSON and TS types (AC-1, AC-2)
  - [x] Validator, registry, and build time load from `app/page.tsx` (AC-2, AC-3, AC-4)
  - [x] `check:layers` script with fixtures, grep checks, second layer rehearsal (AC-3, AC-5, AC-6)
- [x] Verify it: `/check verify layer data model & config`

## Slice 1: Data in GeoServer

### 4. Upload script · Beta · done
A script that loads `Ethiopia_healthfacilities.csv` into GeoServer through its REST API and publishes the layer. Data rules are already decided: `New_Latitude` / `New_Longitude` are the canonical coordinates (ignore `Latitude` / `Longitude`); strip the UTF-8 BOM; trim names; keep UTF-8 (one name has an accent); reject any row with missing coordinates or coordinates outside Ethiopia's bounding box (3 to 15 N, 33 to 48 E) and print a report of rejected rows rather than fixing them.
**Done when:** running the script against a fresh GeoServer publishes the layer with 59 features, reports 0 rejected, and running it again does not duplicate anything. Tefera Hailu Mémorial Hospital renders correctly via WFS.
spec [0001](../specs/0001-stack-architecture/index.md) (upload contract), [0002](../specs/0002-layer-data-model-config/index.md) (AC-7 to AC-9) · code in `scripts/upload_layer.py`, `scripts/requirements*.txt`
- [x] Build it: `/develop upload script`
- [x] Verify it: `/check verify upload script`
- [x] Test it: `/test upload script`

## Slice 2: Facilities on a map

### 5. Facilities map · done
An OpenStreetMap basemap that loads the published layer from GeoServer as WFS GeoJSON and draws every facility. With this slice the prototype is a usable whole.
**Done when:** the page opens centered on Ethiopia, all 59 facilities appear, and a clear message shows if GeoServer is unreachable.
spec [0001](../specs/0001-stack-architecture/index.md) (WFS read contract), [0002](../specs/0002-layer-data-model-config/index.md) (Value sourcing, AC-10, AC-11) · code in `app/api/wfs/route.ts`, `lib/wfs.ts`, `lib/features.ts`, `components/`
- [x] Build it: `/develop facilities map`
- [x] Verify it: `/check verify facilities map`

## Slice 3: Panel and info box

### 6. Layer panel · done
A side panel like the dudumapper dataset card: dataset title and short description at the top, a toggle per facility type (Diagnosis Only, Diagnosis and Treatment), "show only", "show all", "hide all", and a legend with purple and green cross icons that match the markers. Driven by the layer config.
**Done when:** each toggle shows or hides its type on the map, "show only" leaves just that type, "show all" and "hide all" work, and the legend icons match the map markers.
spec [0003](../specs/0003-layer-panel/index.md) · code in `components/`, `lib/features.ts`, `lib/markers.ts`, `scripts/check-panel.ts`, `app/globals.css`
- [x] Design it (spec): `/architect layer panel`
- [x] Build it: `/develop layer panel`
  - [x] Visibility functions and `npm run check:panel` (AC-7)
  - [x] State lifted into `MapClient`, docked panel with title, description and checkboxes, then Only, Show all, Hide all (AC-1 to AC-4, AC-10)
  - [x] Shared marker source in `lib/markers.ts`, final cross look, legend icons (AC-6, AC-7)
  - [x] Per card loading, error and counts, `MapStatus` removed; small screen and accessibility pass, boundary greps and the `test_layer` rehearsal (AC-5, AC-8 to AC-12)
- [x] Verify it: `/check verify layer panel`

### 7. Facility info box · in-progress
Replaces popups with a small fixed box (for example bottom left of the map) that shows the clicked facility's name, VL facility type, and coordinates.
**Done when:** clicking a facility fills the box, clicking another updates it, and clicking empty map or the close button clears it.
spec [0002](../specs/0002-layer-data-model-config/index.md) (Value sourcing, AC-5, AC-11), [0003](../specs/0003-layer-panel/index.md) (state in `MapClient`) · code in `lib/info.ts`, `components/InfoBox.tsx`, `components/MapClient.tsx`, `components/MapView.tsx`, `components/LayerFeatures.tsx`, `components/FeatureMarker.tsx`, `scripts/check-info.ts`, `app/globals.css`
- [x] Build it: `/develop facility info box`
  - [x] Pure content and lookup functions in `lib/info.ts`, plus `npm run check:info`
  - [x] Selection state in `MapClient`, marker click to select, empty map click to clear
  - [x] Info box region, close button, placement and styling; boundary greps and checks
- [ ] Verify it: `/check verify facility info box`

## Deferred
Out of scope for the current build pass, kept so the plan stays honest.
- **Full dataset card**: source, record count, date, and a download link for the dataset · needs a decision
- **Second layer / layer catalog**: list and switch between several datasets, once the generic config has a second user · needs a decision
- **Shared hosted demo**: deploy so colleagues can open it by link. Needs CORS on GeoServer or a proxy: the Next.js `/api/wfs` route from spec 0001 is that proxy, so a host that runs the Next.js server covers it · needs a decision

## Legend

**The decision box.** Every feature carries exactly one, the sub-task whose label ends with `(spec)`. Its wording varies (`Design it (spec)` normally, `Decide the stack (spec)` on Stack & architecture), so skills locate it by that `(spec)` suffix, never by an exact label. Every other box is an execution box and `/architect` never ticks one.

**Feature lifecycle**: the scope updates as a feature moves; each row is what it shows and who sets it:

| State | Set by | The feature shows |
|---|---|---|
| `planned` · needs a decision | `/scope` | one box: `Design it (spec): /architect <feature>` |
| `in-progress` (designed) | **`/architect` at spec capture** | `Design it` ticked; spec linked; `Build it: /develop <feature>` + **2 to 5 milestones**; the tier's closing boxes (`Verify it` Alpha+, `Test it` Beta+, `Review it` + `Document it` GA); any surfaced follow-up enrolled |
| `in-progress` (building) | `/develop` | milestone sub-boxes tick one by one; code pointer filled |
| `in-progress` (verified) | `/check verify` | `Build it` + milestones ticked; `Verify it` ticked |
| `done` | **you, when you decide it is** (any skill sets it when you say so); `/sync` reconciles | boxes you ran ticked, skipped ones marked skipped; the tier's last stage (`Prototype` → after `/develop`; `Alpha` → after `/check verify`; `Beta`/`GA` → after `/test`) is the suggested point to call it done; `/sync` captures conventions |

- **Next step** = the first unticked box (always a command or a tracked milestone).
- **needs a decision** = run `/architect` first; otherwise straight to `/develop` (or `/audit` for standards & tooling). The tag drops once the spec is captured.
- **Atomic build tasks live in the spec's `## Build plan`, not here**: the scope carries only the milestone rollup.
- **Status** `planned` → `in-progress` → `done`, plus `existing` (pre-workflow) and `dropped` (de-scoped, kept for history).
- **Approach tag** beside a heading (e.g. `· Facade`) overrides the project default for that feature; no tag = inherits it.
- **Workflow tier tag** beside a heading (e.g. `· GA`, `· Prototype`) sets that one feature's rigor above or below the project default; no tag inherits the default. It decides the feature's check boxes and each skill's next suggestion.
- **Workflow** (header line) is the project default, what runs after `/develop`: **Prototype** = nothing (trust develop's own build time self check); **Alpha** = `/check verify`; **Beta** = `/check verify` then `/test`; **GA** = adds a fresh model `/check review` then `/document`. A feature built on an unratified decision (an `Assumed` spec) stays flagged, but that never blocks `done`.
- **Pointer line** (`spec <n> · code in <path>`): the spec link added by `/architect`, the code path by `/develop`.
