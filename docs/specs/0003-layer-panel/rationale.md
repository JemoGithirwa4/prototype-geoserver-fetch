# 0003. Rationale: layer panel with toggles and legend

## Context

Feature 5 put the 59 facilities on the map with one `LayerGroup` per type, mounted from a `Visibility` object in `MapView`. Nothing can change that object yet. Feature 6 adds the controls a viewer uses: a toggle per type, "show only", "show all", "hide all", and a legend whose icons match the markers. The scope's done when: each control does what it says on the map, and the legend icons match.

Forces:
- **Leaflet boundary.** Anything importing `leaflet` needs `window`, so it must stay inside `MapView`, which `MapClient` loads with `next/dynamic(..., { ssr: false })` (spec 0001). The panel and legend must work without Leaflet, but they need the same visibility state and, for counts, the same loaded data as the map.
- **One icon, two places.** The cross is drawn today as an inline SVG string inside `FeatureMarker`, which imports Leaflet. The legend must show the same icon without importing Leaflet, and without a second copy of the geometry that could drift.
- **Config driven.** Spec 0002 AC-11 requires title, description, labels, colours and marker kind from the `LayerConfig` only. A second layer must get a working card with no component change.
- **Several layers.** `layerList` holds one layer today, but the registry and the deferred layer catalog assume more. Each control's reach must be defined now, or a second layer gets surprising behaviour.
- **Map sizing.** Leaflet measures its container at mount. If something other than a window resize changes the map's size, tiles leave grey gaps until `invalidateSize` runs.
- **Internal demo.** 59 points, a few viewers, desktop first. Keep it modest, but accessible by default.

## Options considered

### State home

**Option A: `MapClient` owns states and visibility (chosen).** `MapClient` is already a client component with no Leaflet. It calls `useLayerData`, holds `useState<Visibility>`, and passes both to `LayerPanel` and to the dynamic `MapView`.
- Pros: one prop hop, no new file. The panel renders and the fetch starts before the Leaflet chunk loads. `MapView` becomes pure render.
- Cons: `MapClient` grows from a thin dynamic import wrapper into the map's state owner.

**Option B: new `MapShell` component.** The same as A, in its own file under `MapClient`.
- Pros: `MapClient` stays a one purpose wrapper.
- Cons: one more file and prop hop for no behaviour difference.

**Option C: keep state in `MapView`, render the panel there.**
- Pros: fewest moves.
- Cons: the panel waits for the Leaflet chunk and lives inside the `ssr: false` boundary, which blurs the rule "leaflet stays in `MapView`".

**Option D: React context provider.**
- Pros: no prop drilling as the tree grows.
- Cons: indirection for a tree that is one level deep.

### Control scope

**Option A: per layer card (chosen).** Every control changes only its own layer's keys.
- Pros: predictable. "Only" means only within this dataset, and the functions stay small and testable.
- Cons: with several layers, resetting everything takes one click per card.

**Option B: per card plus a global pair.**
- Pros: one click resets every layer.
- Cons: extra controls that do nothing different while there is one layer.

**Option C: global "show only".**
- Pros: one click isolates one type across all datasets.
- Cons: mixes scopes, and hiding a whole unrelated dataset from a type button surprises people.

### Layout

**Option A: docked 20rem left column, stacked under 48rem (chosen).**
- Pros: never covers data. The map size changes only on window resize, which Leaflet already handles.
- Cons: the map loses 20rem of width, and a fixed 40dvh panel on phones can be mostly empty.

**Option B: floating card over the map.**
- Pros: closest to the dudumapper card, and the map never resizes.
- Cons: covers western Ethiopia, where facilities sit.

**Option C: docked and collapsible.**
- Pros: full width map on demand.
- Cons: needs a `ResizeObserver` or an `invalidateSize` call after every collapse, inside `MapView`.

### Shared icon source

**Option A: one SVG string builder in `lib/markers.ts` (chosen).** The divIcon `html` and the legend's `dangerouslySetInnerHTML` use the same string.
- Pros: identical by construction, and checkable as a string. Framework free.
- Cons: introduces `dangerouslySetInnerHTML`, safe only because the colour is validated.

**Option B: shared constants, two renderers (a string for Leaflet, JSX for the legend).**
- Pros: no `innerHTML`.
- Cons: two code paths that must be kept in step by hand, which is the drift this decision exists to stop.

**Option C: CSS swatch in the legend.**
- Pros: trivial.
- Cons: not the same source, so it fails the scope's "legend icons match".

### Cross look

**Option A: 16px plus, white halo 6, colour 3.5 (chosen).**
- Pros: the halo separates purple and green from OSM roads, parks and water.
- Cons: slightly larger, so clusters overlap sooner.

**Option B: keep 14px, stroke 4, no halo.**
- Pros: no change.
- Cons: green fades against OSM park fill.

**Option C: 18px with a dark outline.**
- Pros: strongest contrast.
- Cons: heavy and busy where points cluster.

### Controls and no op state

**Chosen: native checkbox plus an "Only" button per row, and "Show all" and "Hide all" buttons that are always enabled.** Native checkboxes give checked state, keyboard use and the screen reader role with no ARIA work, so no `aria-pressed` is needed. Runners up: `role="switch"` buttons (more custom code for the same semantics) and `aria-pressed` toggle buttons (read less naturally as a filter list). Disabling "Show all" when everything is already shown was rejected: it changes tab order and adds state for a harmless no op.

### Loading and error states

**Chosen: per card in the panel, with counts, and `MapStatus` deleted.** Runners up: keep the map overlay as well (the same message on screen twice), or no counts (less informative, and the data is already in `MapClient`).

### Pure function checks

**Chosen: `scripts/check-panel.ts` via tsx, the same pattern as `check-layers.ts`.** Runners up: fold the checks into `check:layers` (mixes spec 0002 and feature 6 concerns), or `node:test` (a second test convention next to the pytest only preference, which is better decided when `/test` picks a TS runner).

## Rationale

The Leaflet boundary decides the state home. The panel cannot live under `MapView` without waiting for Leaflet, and `MapClient` is the nearest component above it that is already client side and Leaflet free. Lifting `useLayerData` there costs nothing, because the hook has no Leaflet import, and it starts the fetch earlier. Context would solve a depth problem the tree does not have.

The icon decision follows the drift force. The only way to guarantee the legend matches the map is for both to render the same bytes. Leaflet needs an HTML string for a divIcon, so the shared form is a string, and React can render it only through `innerHTML`. That is acceptable because the only variable input is a colour already validated by `parseLayerConfig`, and `markerSvg` checks it again at the point of use. The circle kind cannot share bytes, because Leaflet draws it as a vector, so it shares numbers instead. That is the honest limit of "one source".

Per card scope and the fixed size layout both choose predictability over convenience. With several datasets, a control that reaches outside its card is a surprise. A panel whose size depends on its content would resize the map behind Leaflet's back, the exact grey tile bug that `invalidateSize` patches. Fixing the panel's size in the grid removes the need for that patch rather than adding it. For an internal demo, a few wasted pixels on a phone are a fair price.
