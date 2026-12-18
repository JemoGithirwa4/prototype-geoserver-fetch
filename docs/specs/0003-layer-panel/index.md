# 0003. Layer panel with toggles and legend

**Date**: 2026-12-18
**Status**: In Progress

## Summary

A fixed column on the left of the map shows one card per layer: its title and description, a checkbox per type with a legend icon and a count, an "Only" button per type, and "Show all" and "Hide all" buttons. Every control acts on its own layer only. Visibility and the loaded data move up into `MapClient`, so the panel works without Leaflet and appears before the map code loads. One framework free module (`lib/markers.ts`) draws the marker icon as an SVG string, so the map marker and the legend icon are the same markup. Loading and error messages move from the map overlay into each card.

## Requirements

**User stories**:
- As a demo viewer, I want to switch each facility type on and off so I can see where each kind of facility is.
- As a demo viewer, I want a legend that matches the markers so I can tell the types apart on the map.
- As the engineer, I want the panel driven by the layer config so a second layer gets a working card with no component change.

**Acceptance criteria** (feature 6 builds them, `/check verify` checks them):
- **AC-1**: The panel shows one card per layer in `layerList` order. Each card shows `title` as an `h2`, `description` as a paragraph, and a `fieldset` whose `legend` is the `label` of the `fields[]` entry named by `typeField` ("VL facility type"). Inside it there is one row per `values[]` entry, in config order, showing `values[].label`.
- **AC-2**: With the map loaded, unchecking a row's checkbox removes exactly that type's markers, and checking it brings them back. Each checkbox's `checked` state always matches whether that type is on the map. *How to count*: for a `divIcon` layer, count the `.leaflet-marker-pane` children. The expected number for a type is the `N` in that row's `(N)` (AC-5), never a literal. Today's data gives 26 Diagnosis Only, 33 Diagnosis and Treatment, 59 in all, so the pane drops by 26 or 33.
- **AC-3**: Clicking a row's "Only" button leaves just that type on the map (the pane count equals that row's `N`). That row's checkbox is checked and the layer's other checkboxes are unchecked. It works the same when the row was unchecked before.
- **AC-4**: "Show all" puts every marker of the layer on the map (the pane count equals the sum of the card's `N`s, 59 today) and checks every checkbox in its card. "Hide all" leaves 0 markers and unchecks every checkbox in its card. Both stay enabled in every state, and clicking one that would change nothing is harmless.
- **AC-5**: Once a layer is ready, each row shows its count in parentheses, taken from the grouped data (`groupCount`), which today gives `(26)` for Diagnosis Only and `(33)` for Diagnosis and Treatment. While loading or after an error, no count is shown (not `(0)`). *How to check*: throttle `/api/wfs` in DevTools (Network, slow 3G or a request delay) and look at the rows during the load. For the error case, use the AC-8 dead server run.
- **AC-6**: Each row has a legend icon whose `<svg>` markup is identical to the map marker's `<svg>` for the same colour: compare `outerHTML` of `.marker-swatch svg` in the row with `.feature-marker svg` of a marker of that type. (Leaflet wraps the divIcon `html` in `div.feature-marker`, so the `svg` child is the part to compare.) The cross is the look in *Marker look*: 16 by 16, white halo stroke 6, colour stroke 3.5, round caps, arms from 3 to 13.
- **AC-7**: `npm run check:panel` passes and covers every case in *Pure function checks*. It exits non zero on any failed check.
- **AC-8**: Each card shows its own state below the description. While loading: `Loading <title>…` inside the card's `role="status"` region. On error: `<title> could not be loaded.` plus `wfsErrorMessage(code)` in a `role="alert"` paragraph. `components/MapStatus.tsx` and its `.map-status` CSS are gone. Grepping `app components lib` for each of the five `MESSAGES` strings in `lib/wfs.ts` finds only `lib/wfs.ts`. (The loading template and "could not be loaded." are moved from `MapStatus`, not `MESSAGES`, so they are not part of this grep.) The checkboxes and buttons keep working in every state. *Hidden while loading*: with `/api/wfs` throttled, uncheck a type before the data lands. Once it arrives, that type has no markers on the map and its checkbox is still unchecked. *Dead server*: stop any running dev server, then start one dev server with the variable set in the shell only, `GEOSERVER_URL=http://127.0.0.1:9/geoserver npm run dev` (never edit `.env`; Next does not override a variable already set in the environment). The health facilities card shows `<title> could not be loaded.` plus `wfsErrorMessage("geoserver_unreachable")` in `role="alert"`, with no counts. Every checkbox, "Only", "Show all" and "Hide all" still changes its checked state. Stop that server afterwards. This keeps feature 5's "clear message if GeoServer is unreachable" covered now that `MapStatus` is gone.
- **AC-9**: Keyboard and screen reader use: every type toggle is a native `<input type="checkbox">` inside a `<label>` that holds the icon, label and count. Every "Only", "Show all" and "Hide all" control is a native `<button type="button">`. Each "Only" button's accessible name is `Show only <values[].label>`. Tab reaches every control in visual order (no positive `tabindex`), Space toggles a checkbox, and Enter or Space presses a button. Focus is visible on every control (when tabbed to, the computed `outline-style` under `:focus-visible` is not `none`). Each "Only" button sits outside the row's `<label>`, next to it (a button inside a label is invalid). The rows are `<li>`s in a `<ul>` inside the `fieldset`. Legend icons are hidden from screen readers by the `aria-hidden="true"` on the `<svg>` that `markerSvg` emits. The panel is an `<aside aria-label="Map layers">`, and each card is a `<section aria-labelledby>` pointing at its `h2`.
- **AC-10**: Layout. At 48rem wide or more, the panel is a fixed 20rem column on the left, and the map fills the rest of the viewport height. Below 48rem (strictly less), the panel sits on top at a fixed 40dvh height (it scrolls inside), and the map fills the rest. The panel's outer size never depends on its content. *How to check*: the computed panel width is 320px at 48rem or more. Below 48rem, its height equals `0.4 × window.innerHeight` (within 1px). After first load, after data arrives, and after resizing across 48rem both ways, the `getBoundingClientRect()` of `.leaflet-container` equals that of `.map-area` (within 1px), and a screenshot shows no grey tile gaps. The panel is visible while the map still shows `Loading map…`.
- **AC-11** (rechecks spec 0002 AC-11 for the panel and legend): spec 0002's AC-5 grep is still clean over `app components lib`, including the new files. With the spec 0002 AC-6 `test_layer` rehearsal in place, plus `"marker": "circleMarker"` in that file, `npm run build` passes with no component change, and the page shows a second card with `test_layer`'s title, description, type field label, the `A` and `B` labels, their colours as circle legend icons, and the `layer_unavailable` error (it is not uploaded), while the health facilities card still works. Revert afterwards.
- **AC-12**: Boundaries hold. Imports from `leaflet` or `react-leaflet` (grep `from "leaflet"` and `react-leaflet`, so the `leaflet/dist/leaflet.css` side effect import in `MapView` is not a hit) appear only in `components/MapView.tsx`, `components/LayerFeatures.tsx` and `components/FeatureMarker.tsx`. `lib/` has no React, Next or Leaflet import. `dangerouslySetInnerHTML` appears only in `components/MarkerSwatch.tsx`. `npm run lint`, `npm run build`, `npm run check:layers` and `npm run format:check` pass.

## Decision

**Chosen option**: `MapClient` owns the shared state, the controls act per layer card, the panel is a docked left column, and one SVG string builder in `lib/markers.ts` draws both the marker and the legend icon.

Seven calls, all made with the engineer:

| # | Question | Decision |
|---|---|---|
| 1 | Where state lives | `MapClient` calls `useLayerData(layers)` and holds `useState<Visibility>(() => initialVisibility(layers))`. It renders `<LayerPanel>` and the dynamic `<MapView>`, and passes both down as props. `MapView` keeps no state. |
| 2 | Shared icon | `lib/markers.ts` exports `markerSvg(kind, color)` (one SVG string) and `circleStyle(color)`. The divIcon `html` and the legend's `dangerouslySetInnerHTML` both use `markerSvg`. |
| 3 | Control scope | Per layer card. Every function takes `(vis, layer, ...)` and changes only that layer's `groupKey`s. |
| 4 | Layout | Docked 20rem left column (CSS grid). It stacks at under 48rem with a fixed 40dvh panel. No collapse, so no `invalidateSize`. |
| 5 | Controls | Native checkbox per type plus an "Only" button. "Show all" and "Hide all" buttons per card, always enabled. |
| 6 | States | Panel only, per card. `MapStatus` is deleted. Counts shown when ready. |
| 7 | Checks | New `scripts/check-panel.ts` run by `npm run check:panel` (tsx). No test framework. |

**Implementation skills**: `vercel-react-best-practices` (`vercel-labs/agent-skills`, `.agents/skills/vercel-react-best-practices/`): use a functional `setState` for the visibility updates and a lazy initial state.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

### Component tree

```
app/page.tsx                 Server Component, unchanged: <MapClient layers={layerList} />
└─ components/MapClient.tsx  "use client". Owns states (useLayerData) and visibility (useState).
   ├─ components/LayerPanel.tsx    no leaflet. One card per layer.
   │  └─ components/MarkerSwatch.tsx   <span className="marker-swatch" dangerouslySetInnerHTML={markerSvg(...)}>
   └─ MapView (next/dynamic, ssr: false)   props: layers, states, visibility. No state.
      └─ LayerFeatures → FeatureMarker      FeatureMarker uses markerSvg / circleStyle
```

`useLayerData` stays in `components/useLayerData.ts`, unchanged. It has no Leaflet import, so calling it in `MapClient` is safe on the server render pass (its effect only runs in the browser). As a bonus, the WFS fetch now starts before the Leaflet chunk has loaded.

No new endpoint and no persisted data: `/api/wfs` and `lib/wfs.ts` are unchanged. The interface surface is the props and pure functions below.

### Props

| Component | Props |
|---|---|
| `MapClient` | `layers: readonly LayerConfig[]` (unchanged) |
| `MapView` | `layers`, `states: Readonly<Record<string, LayerState>>`, `visibility: Visibility` |
| `LayerPanel` | `layers`, `states`, `visibility`, `onChange: (update: (prev: Visibility) => Visibility) => void` |
| `MarkerSwatch` | `kind: MarkerKind`, `color: HexColor` |

`MapClient` passes `setVisibility` as `onChange`. The panel calls `onChange((v) => showOnly(v, layer, value))` and so on, always as a functional update, so two quick clicks never read stale state.

### State shape and pure functions (`lib/features.ts`)

State is the existing flat `Visibility = Readonly<Record<string, boolean>>`, keyed by `groupKey(layer.name, value)`, one object for all layers. `groupKey` cannot collide across layers, because a layer `name` has no `:` (spec 0002). These go in `lib/features.ts` beside `initialVisibility`, because that file owns the visibility keys (AGENTS.md):

```ts
export function toggleType(vis: Visibility, layer: LayerConfig, value: string): Visibility;
export function showOnly(vis: Visibility, layer: LayerConfig, value: string): Visibility;
export function showAll(vis: Visibility, layer: LayerConfig): Visibility;
export function hideAll(vis: Visibility, layer: LayerConfig): Visibility;
export function groupCount(data: GroupedLayer, value: string): number; // data.groups.get(value)?.length ?? 0
export function typeFieldLabel(layer: LayerConfig): string;            // fields[] entry named typeField → label
```

Rules for all four visibility functions:
- They return a new object and never mutate `vis`.
- They touch only keys of `layer.values`. Every other key (other layers) keeps its value, by identity.
- A missing key counts as `false`, matching `LayerFeatures` (`!visibility[key]`).
- A `value` that is not in `layer.values` returns `vis` unchanged (same reference).
- `showOnly` sets `value` true and the layer's other values false. `showAll` and `hideAll` set every value of the layer.

`typeFieldLabel` throws if `typeField` is not in `fields`. That cannot happen after `parseLayerConfig`, so the throw only guards against misuse.

### Marker look (`lib/markers.ts`)

Framework free, no Leaflet. It is the one source for marker geometry and style:

```ts
export const MARKER_SIZE = 16;
export function markerSvg(kind: MarkerKind, color: HexColor): string;
export function circleStyle(color: HexColor): {
  radius: number; color: string; weight: number; fillColor: string; fillOpacity: number;
};
```

- **Cross** (`divIcon`): `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">`, then two paths with `d="M8 3v10M3 8h10"` and `stroke-linecap="round"`, `fill="none"`. First a halo, `stroke="#FFFFFF" stroke-width="6"`, then the type, `stroke="<color>" stroke-width="3.5"`. Arms end at 3 and 13, so the round caps of the halo stop exactly at the box edge (no clipping).
- **Circle** (`circleMarker`): the same `<svg>` wrapper with `<circle cx="8" cy="8" r="6" fill="<color>" fill-opacity="0.85" stroke="#FFFFFF" stroke-width="1.5"/>`. `circleStyle(color)` returns `{ radius: 6, color: "#FFFFFF", weight: 1.5, fillColor: color, fillOpacity: 0.85 }` from the same constants. The map draws the circle as a Leaflet vector, so the circle has two renderers fed by one set of numbers. The cross has one renderer.
- `markerSvg` throws if `color` does not match `^#[0-9A-Fa-f]{6}$`, the same regex as `HEX_COLOR` in `lib/layers/validate.ts`. `parseLayerConfig` already guarantees this. The second check exists because the string now goes into `innerHTML`.
- `FeatureMarker` builds `L.divIcon({ className: "feature-marker", html: markerSvg("divIcon", color), iconSize: [16, 16], iconAnchor: [8, 8] })`, cached per colour as today, and passes `circleStyle(color)` to `<CircleMarker>` (`radius` as the prop, the rest as `pathOptions`). Its local `SIZE` and inline SVG go away.

### Panel content (per card)

In this order:
1. `<h2 id={`layer-${layer.name}-title`}>{layer.title}</h2>`
2. `<p>{layer.description}</p>`
3. A state slot. The `<div role="status">` is always rendered, so screen readers announce changes. It holds `Loading {layer.title}…` while loading and is empty otherwise. On error, a `<p role="alert"><strong>{layer.title} could not be loaded.</strong> {wfsErrorMessage(error)}</p>` sits after it. These are the strings `MapStatus` used, moved and not copied.
4. A button row: `Show all`, `Hide all`, each with `aria-describedby` pointing at the card's `h2`.
5. `<fieldset><legend>{typeFieldLabel(layer)}</legend><ul>`, then one `<li>` per `values[]` entry (`list-style: none`, no indent). In each `<li>`, a `<label>` wraps the checkbox, `<MarkerSwatch>`, the `values[].label`, and `(count)` when ready. After the label and outside it, `<button type="button" aria-label={`Show only ${v.label}`}>Only</button>`.

`MarkerSwatch` renders `<span className="marker-swatch" dangerouslySetInnerHTML={{ __html: markerSvg(kind, color) }} />` with no `aria-hidden` of its own, because the `<svg>` already has it. `.marker-swatch { display: inline-flex; }`.

### Layout (CSS in `app/globals.css`)

- `MapClient` renders `<div className="map-layout"><LayerPanel …/><div className="map-area"><MapView …/></div></div>`. `.page` stays `height: 100dvh`.
- `MapView` drops its `<div className="map-frame">` wrapper (it only existed to hold `MapStatus`) and returns the `MapContainer` directly. Delete `.map-frame` from the CSS. The height chain is `.page` → `.map-layout` → `.map-area` → `.map` (`height: 100%`, unchanged).
- `.map-layout { display: grid; grid-template-columns: 20rem minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); height: 100%; }`. The explicit `minmax(0, 1fr)` row stops a long panel from growing the row past the viewport.
- `.map-area { position: relative; min-width: 0; min-height: 0; }`. `.layer-panel { min-height: 0; overflow-y: auto; }`.
- `@media (width < 48rem) { .map-layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: 40dvh minmax(0, 1fr); } }`. The range syntax is strict, so exactly 48rem stays docked, matching AC-10.
- The panel's outer size comes from the grid only, never from its content. Its size changes only when the window resizes, and Leaflet handles that on its own (`trackResize`, on by default). So no `invalidateSize` call and no `ResizeObserver`.
- Controls: visible `:focus-visible` outline (do not remove the browser default), and buttons at least 24px tall. Neutral styling, no dudumapper branding (no logo, its colours or its name). The "Loading map…" placeholder fills `.map-area`.

### Value sourcing

| Action | Value produced / displayed | Source |
|---|---|---|
| Panel card | Card list and order | `layers` prop (`layerList`, spec 0002) |
| Panel card | Heading, blurb | `layer.title`, `layer.description` |
| Panel card | Fieldset legend | `typeFieldLabel(layer)`: `fields[]` entry where `name === typeField`, its `label` |
| Type row | Row list and order, label, icon colour | `layer.values[]` (`label`, `color`) |
| Type row | Icon shape | `layer.marker` → `markerSvg(kind, color)` |
| Type row | Checked state | `visibility[groupKey(layer.name, v.value)]` |
| Type row | Count | `groupCount(states[layer.name].data, v.value)`, only when `status === "ready"` |
| Only button | Accessible name | `` `Show only ${v.label}` `` |
| State slot | Loading text | `layer.title` in a fixed template |
| State slot | Error text | `layer.title` + `wfsErrorMessage(states[name].error)` (`lib/wfs.ts`) |
| Map | Which groups mount | `visibility` prop from `MapClient` (unchanged `LayerFeatures` rule) |
| Map marker | Icon markup, circle style | `markerSvg`, `circleStyle` from `lib/markers.ts` |
| Initial state | All types visible | `initialVisibility(layers)` (feature 5) |

### Pure function checks (`npm run check:panel`)

`scripts/check-panel.ts` uses the same `ok`/`FAIL` printing and exit code as `scripts/check-layers.ts`. It builds two fixture layers in memory: layer `a`, with values `x`, `y`, `z`, marker `divIcon`, and layer `b`, with values `x`, `y`, marker `circleMarker`. It derives them from `validConfig` in `lib/layers/validate.fixtures.ts` (a shared `x` value proves the keys do not collide), and checks:
- `toggleType` flips only `a:x`. `b:x` keeps its value. Toggling twice gives the start state back. The input object is unchanged (deep equal to a copy taken before).
- `showOnly(a, "y")` gives `a:x false, a:y true, a:z false`, with every `b:*` key unchanged. It works the same from all false, from all true, and with `a:y` false before.
- `showAll(a)` sets every `a:*` true, and `hideAll(a)` sets every `a:*` false. In both, `b:*` is unchanged, and the result is a new object.
- An unknown value returns the same reference for `toggleType` and `showOnly`.
- A missing key counts as false, so `toggleType` sets it true.
- `groupCount` returns each group's length, and 0 for an unknown value.
- `typeFieldLabel` returns the label of the `typeField` entry.
- `markerSvg("divIcon", "#123456")` contains `viewBox="0 0 16 16"`, both strokes (`#FFFFFF` width 6, the colour at width 3.5), and `M8 3v10M3 8h10`. `markerSvg("circleMarker", c)` contains `r="6"`. Both are the same for the same input. `markerSvg` throws for `"red"`, `"#12345"` and `"#123456\"><script>"`, each passed `as HexColor` (the template literal type accepts any `#` string, so only the runtime check stops them). Use neutral colours like `#123456`, not the dataset's colours.
- `circleStyle(c)` matches the numbers that `markerSvg("circleMarker", c)` writes (radius, weight, fill opacity).

### Key invariants

- Only `MapClient` holds visibility and layer data. `MapView`, `LayerPanel` and `LayerFeatures` take them as props.
- No component regroups features or computes keys by hand. They use `groupKey`, `groupCount` and `typeFieldLabel`.
- Every control changes only its own layer's keys.
- The legend icon and the cross marker use one string from `markerSvg`. No second copy of the geometry exists in components.
- Panel size is set by the layout grid alone.
- No layer field name, value, label, colour or noun is hardcoded (spec 0002 AC-5).

### Security model

Read only public data, no new input reaches a server. The one new risk is `dangerouslySetInnerHTML` in `MarkerSwatch`. Its only input is `markerSvg`, which interpolates nothing but a colour checked against `^#[0-9A-Fa-f]{6}$` twice (`parseLayerConfig` and `markerSvg`) and a `kind` from a closed union.

### Configuration required

No new env vars. One new npm script: `"check:panel": "tsx scripts/check-panel.ts"`.

### Edge cases

- **Data still loading or failed**: rows and controls render from config. Toggles change state normally, and the map applies it when (and if) the data arrives.
- **Features skipped by `groupFeatures`** (type not in values, or no point): not counted and not drawn. The existing `console.warn` stays.
- **Server render**: `MapClient` renders on the server too, so the static HTML shows every card in its loading state with an empty status region and no counts. The first client render matches it (no hydration mismatch). This is expected; do not "fix" it.
- **StrictMode double mount**: `useLayerData` already aborts on cleanup. It moves unchanged.
- **Many layers**: the panel column scrolls. No layer catalog (deferred in the scope).
- **Rapid clicks**: functional updates in `onChange` apply in order.

### Critical test scenarios

- Happy path: toggle, Only, Show all and Hide all change the marker pane count to the numbers the rows' `(N)` give. Verifies **AC-2**, **AC-3**, **AC-4**.
- Pure logic: `npm run check:panel` covers cross layer isolation, immutability, unknown values, and the marker markup. Verifies **AC-7**.
- Legend match: swatch `outerHTML` equals marker `outerHTML`. Verifies **AC-6**.
- Failure case: a dev server with `GEOSERVER_URL=http://127.0.0.1:9/geoserver` set in the shell shows the unreachable alert, no counts, and controls that still work. The `test_layer` rehearsal shows an error card next to a working one, and a throttled `/api/wfs` shows the loading text, no counts, and keeps a type unchecked during the load hidden once the data lands. Verifies **AC-5**, **AC-8**, **AC-11**.
- Keyboard: Tab through the panel, Space and Enter on each control type. Verifies **AC-9**.
- Layout: computed panel size, then compare the `.leaflet-container` and `.map-area` rects after each step and across 48rem both ways, plus a screenshot. Verifies **AC-10**.
- Boundaries: greps for imports and literals. Verifies **AC-11**, **AC-12**.

## Build plan

Skateboard: get a usable panel (title plus working checkboxes) on screen first, then grow it into the full card.

1. Add `toggleType`, `showOnly`, `showAll`, `hideAll`, `groupCount` and `typeFieldLabel` to `lib/features.ts`. Add `scripts/check-panel.ts` with its visibility and helper checks, and the `check:panel` npm script. Satisfies **AC-7**.
2. Lift state: `MapClient` calls `useLayerData` and owns `visibility`, and `MapView` takes `states` and `visibility` as props and drops its `useState`. Add `components/LayerPanel.tsx` with the `aside`, cards, title, description, fieldset and checkboxes. Add the docked grid layout. This is the first usable whole. Satisfies **AC-1**, **AC-2**, **AC-10**.
3. Add the "Only", "Show all" and "Hide all" buttons, wired through `onChange` with the lib functions. Satisfies **AC-3**, **AC-4**.
4. Add `lib/markers.ts` (`markerSvg`, `circleStyle`, `MARKER_SIZE`) with its checks in `check-panel.ts`. Switch `FeatureMarker` to it, and add `components/MarkerSwatch.tsx` to each row. Satisfies **AC-6**, **AC-7**.
5. Move loading and error into each card, add counts, then delete `components/MapStatus.tsx`, the `.map-frame` wrapper, and the `.map-status` and `.map-frame` CSS. Satisfies **AC-5**, **AC-8**.
6. Add the small screen breakpoint, focus styles, button sizing and the ARIA wiring (`aria-label`, `aria-describedby`, `aria-labelledby`, `aria-hidden`). Satisfies **AC-9**, **AC-10**.
7. Run `npm run check:panel`, `check:layers`, `lint`, `build` and `format:check`, the spec 0002 AC-5 grep, the import and `dangerouslySetInnerHTML` greps, the `test_layer` rehearsal with `circleMarker` (then revert), and the dead server run (shell variable only). Satisfies **AC-8**, **AC-11**, **AC-12**.

## Consequences

**Positive**:
- The panel shows up and the WFS fetch starts before the Leaflet chunk arrives.
- One marker source: the legend cannot drift from the map, and the `circleMarker` kind gets a matching icon for free.
- The visibility logic is pure and checked with tsx, and ports with `lib/`.
- The layout needs no resize code, because the panel's size never changes on its own.

**Negative / tradeoffs**:
- `dangerouslySetInnerHTML` enters the codebase, in one file. It is safe only while `markerSvg` keeps validating the colour, which the check covers.
- The circle still has two renderers (SVG in the legend, a Leaflet vector on the map) sharing constants. A style change must go through `circleStyle` and `markerSvg` together.
- A fixed 40dvh panel on small screens wastes space when there is one short card. Accepted for a demo, in exchange for zero resize handling.
- Changing visibility re-renders `MapView` and its `LayerFeatures`. That is trivial at 59 points, but worth a `memo` if a large layer arrives.
- No global "show all layers" control. With several layers, each card is reset on its own.

**Neutral**:
- `MapView` becomes stateless, and `MapStatus` is removed.
- The marker grows from 14 to 16px and gains a white halo, so feature 5's map looks a little different.
- Feature 7 (info box) will add its selected feature state to `MapClient` the same way.

## Follow-up

- [ ] `/check verify` writes `verify.md` for this spec from AC-1 to AC-12.
- [ ] When `/test` adds a TS test runner, move `check:panel` (and `check:layers`) into unit tests.
- [ ] Spec 0002 Follow-up "Feature 6 decides the cross icon look" is answered by *Marker look* here.
