# Verify: Layer data model & config · spec 0002 · updated 2026-12-18
_Steps derived from spec 0002 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Commands
- [ ] Parse `config/layers/health_facilities.json` and the JSON block under *Layer config file* in `index.md` → deep equal → AC-1
- [ ] `git diff --quiet HEAD -- config/map.json lib/map.ts` → exit 0 → AC-1
- [ ] `npm run check:layers` → prints `health_facilities`, `getLayer("health_facilities")` defined, `constructor`/`toString`/`__proto__` undefined, ends `All layer checks passed.` → AC-2
- [ ] `npx tsc --noEmit`, `npm run lint`, `npm run build` → all pass → AC-2
- [ ] `npm run check:layers` → 17 invalid fixtures each print `ok` with an error naming their key path; valid fixture parses unchanged; `duplicate layer name` thrown → AC-3
- [ ] Break `config/layers/health_facilities.json` (for example set `"marker": "pin"`), run `npm run build` → fails with `layer config health_facilities: marker: ...`; restore → AC-2, AC-3
- [ ] `grep -rnE "\bfs\b|readFile|require\(" app components lib` → no matches → AC-4
- [ ] `grep -rniE "health_facilities|vl_type|VL_Facility_Type|New_Latitude|New_Longitude|Diagnosis Only|Diagnosis and Treatment|984EA3|4DAF4A|\"Hospital\"|'Hospital'" app components lib scripts/*.py | grep -v lib/layers/validate.fixtures.ts` → only `lib/layers/index.ts` import line (exit 2 is fine while no `scripts/*.py` exists) → AC-5
- [ ] Add `config/layers/test_layer.json` (`typeField` `kind` from column `Kind`, values `A`/`B`, other colours) plus one import and one array entry in `lib/layers/index.ts`; run `npm run check:layers` and `npm run build` → both pass, `test_layer` listed, `getLayer("test_layer")` returns it; rehearsal adds exactly those 2 paths; revert → AC-6

## Value sourcing
- [ ] Change a `values[].color` or `label` in the JSON → `npm run check:layers` and build still pass with no code change (colours and labels come only from `values[]`) → AC-5, AC-11 seed
- [ ] Rename `typeField` in the rehearsal layer → registry still loads; no code names a field → AC-5, AC-6

## Acceptance-criteria coverage
- AC-1 steps 1, 2 · AC-2 steps 3, 4, 6 · AC-3 steps 5, 6 · AC-4 step 7 · AC-5 step 8 and value sourcing · AC-6 step 9
- AC-7 to AC-11 are built and checked by features 4 to 7.
