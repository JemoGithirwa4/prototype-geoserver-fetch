# Verify: Stack & architecture · spec 0001 · updated 2026-12-17
_Steps come from feature 1's "Done when" in the scope (this decision spec has no AC-N). `/check verify` runs these, and `/test` can lock the ones that last._

## UI / manual
- [ ] Run `npm run dev` and open `http://localhost:3000` → a full screen OpenStreetMap map centered on Ethiopia (about 9.1 N, 40.5 E, zoom 6) with OSM attribution bottom right, no markers, and no errors in the browser console → Done when: empty map page loads
- [ ] Pan and zoom the map → tiles load, and you see no broken marker images or missing Leaflet CSS (controls are styled) → Done when: empty map page loads

## Commands
- [ ] `npm run check:geoserver` → prints `GET …/ows?service=WFS&request=GetCapabilities -> 200` and `GeoServer is reachable.`, exits 0 → Done when: GeoServer reachable
- [ ] Remove `GEOSERVER_URL` temporarily (or point it at a bad host) and run `npm run check:geoserver` again → exits non zero with a clear message → Done when: GeoServer reachable (the check really checks)
- [ ] `npm run lint` and `npm run build` → both pass clean → scaffold runs
- [ ] `git status --short` → `.env` and `scripts/.env` are not listed, while `.env.example` and `scripts/.env.example` are → spec 0001 Settings and secrets
- [ ] `ls upload_layer.py Ethiopia_healthfacilities.csv data/` → the two root files are gone, and the CSV sits in `data/` → spec 0001 Feature ownership

## Acceptance-criteria coverage
- Decisions recorded in a spec: spec 0001 exists (`In Progress`)
- GeoServer reachable: the two `check:geoserver` steps
- Empty map page loads: the two UI steps
