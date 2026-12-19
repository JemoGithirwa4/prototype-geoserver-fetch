# Verify: Layer panel · spec 0003 · updated 2026-12-19
_Steps come from spec 0003 AC-1 to AC-12. `/check verify` ran these on 2026-12-19. Browser checks were run by the engineer in Firefox with console snippets; the engineer's own hand pass on 2026-12-18 covered AC-2 to AC-10 and is recorded where noted. `/test` can lock the ones that last._

## UI / manual (Firefox, `npm run dev`, `http://localhost:3000`)
- [x] Panel card → `h2` "Ethiopia health facilities", the config description, `legend` "VL facility type", rows "Diagnosis Only" then "Diagnosis and Treatment" in config order → AC-1
- [x] Snippet clicks on the card, counting `.leaflet-marker-pane` children: start 59; uncheck Diagnosis Only → 33, checkboxes `[false,true]`; check it again → 59 → AC-2
- [x] "Only" on Diagnosis and Treatment → 33, `[false,true]`; then "Only" on Diagnosis Only (it was unchecked) → 26, `[true,false]` → AC-3
- [x] "Hide all" → 0, `[false,false]`; "Hide all" again → 0 (harmless); "Show all" → 59, `[true,true]` → AC-4
- [x] Ready rows show `(26)` and `(33)`, matching the pane counts above; dead server and `test_layer` error cards show 0 counts. Loading state with a throttled `/api/wfs` (no counts, `Loading …` in `role="status"`, a type unchecked during the load stays hidden after the data lands): engineer's hand check, 2026-12-18 → AC-5, AC-8
- [x] `.marker-swatch svg` `outerHTML` equals `.feature-marker svg` `outerHTML` for a marker (`svgMatch: true`); crosses purple and green on screen → AC-6
- [x] Dead server: `GEOSERVER_URL=http://127.0.0.1:9/geoserver npm run dev` (shell only, no `.env` change) → `role="alert"` text `Ethiopia health facilities could not be loaded. The map server (GeoServer) could not be reached. Check your connection or try again in a moment.`, `role="status"` empty, 0 counts, 0 markers, `/api/wfs` 502; controls still change state: toggle `[false,true]`, Only `[false,true]`, Show all `[true,true]`, Hide all `[false,false]`, Show all `[true,true]`. Server stopped afterwards → AC-8
- [x] "Only" buttons named `Show only Diagnosis Only` and `Show only Diagnosis and Treatment`; `aside` `aria-label` "Map layers"; no positive `tabindex`. Tab order, Space and Enter, visible focus: engineer's hand check, 2026-12-18 → AC-9
- [x] At 1469px wide: panel computed width `320px`, `.leaflet-container` rect equals `.map-area` rect `[320,0,1149,498]`. Below 48rem (40dvh panel), resize across 48rem both ways, no grey tile gaps, panel visible during `Loading map…`: engineer's hand check, 2026-12-18 → AC-10
- [x] `test_layer` rehearsal (`config/layers/test_layer.json` with `typeField` `kind`, values `A`/`B`, `marker` `circleMarker`, plus one import and one array entry in `lib/layers/index.ts`, no component change) → second card "Test layer" with its description, legend "Test kind", rows `A`, `B`, circle legend icons `#E41A1C` and `#377EB8`, alert `Test layer could not be loaded. The map server is up, but this layer is not available on it. It may not be uploaded yet.`, 0 counts; health facilities card still `(26)`, `(33)` and 59 markers. Reverted, `git status --short` empty → AC-11

## Commands
- [x] `npm run check:panel` → 37 `ok` lines, `All panel checks passed.`, exit 0; covers every *Pure function checks* case → AC-7
- [x] Scratch copy of `scripts/check-panel.ts` with one expectation broken (`viewBox` 99) → `FAIL cross has viewBox="0 0 16 16"`, `1 check(s) failed.`, exit 1 → AC-7
- [x] `ls components/MapStatus.tsx` → missing; no `map-status` or `map-frame` in `app components lib`; each of the five `MESSAGES` strings found only in `lib/wfs.ts` → AC-8
- [x] Spec 0002 AC-5 grep over `app components lib scripts/*.py` (minus `validate.fixtures.ts`) → only the `lib/layers/index.ts` import → AC-11
- [x] With the rehearsal in place: `npm run check:layers` lists `test_layer` and `getLayer("test_layer")` is defined; `npm run build` exit 0 → AC-11
- [x] `grep -rn 'from "leaflet"\|react-leaflet' app components lib` → only `components/MapView.tsx`, `components/FeatureMarker.tsx`, `components/LayerFeatures.tsx`; no React, Next or Leaflet import in `lib/`; `dangerouslySetInnerHTML` only in `components/MarkerSwatch.tsx` → AC-12
- [x] `npm run lint`, `npm run build`, `npm run check:layers`, `npm run format:check` → all pass → AC-12

## Acceptance-criteria coverage
- AC-1 to AC-6, AC-9, AC-10: *UI / manual* above (snippets on 2026-12-19, plus the engineer's 2026-12-18 hand pass where noted)
- AC-7: `check:panel` and its broken copy · AC-8: dead server card and the `MapStatus` greps · AC-11: rehearsal and spec 0002 AC-5 grep · AC-12: import greps and the four npm commands
