<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- Project context below. Keep it outside the nextjs-agent-* blocks above: `next dev` rewrites only those blocks. -->

# prototype-geoserver

Internal demo: the Ethiopia health facilities CSV goes into a remote GeoServer, and a Next.js + Leaflet page shows it. The code will later be ported into an existing Next.js project.

## Stack

From [spec 0001](docs/specs/0001-stack-architecture/index.md).

- **Language / Runtime**: TypeScript (strict), Node 20; Python 3.10+ for the upload script
- **Framework**: Next.js 16.5 (App Router), React 19.3
- **Key dependencies**: Leaflet 1.9.4, react-leaflet 5.0; script side `requests`, `pyshp`, `python-dotenv` in `scripts/.venv`
- **Map server**: existing remote GeoServer (`test-dmmg`), workspace `va_prototype`, read over WFS 1.0.0 GeoJSON through `app/api/wfs/route.ts`. No local Docker.
- **Package manager**: npm (Python: `pip` in `scripts/.venv` with `scripts/requirements.txt`)

## Build approach

Skateboard: ship the thinnest usable whole (facilities on a map), then grow it (panel, info box).

## Commands

```bash
npm install                # Install
npm run dev                # Dev server (local only, no hosting)
npm run build              # Build
npm run lint               # Lint (ESLint, next core web vitals + TS)
npm run format             # Format (Prettier, defaults)
npm run format:check       # Check formatting without writing
npm run check:geoserver    # Anonymous WFS GetCapabilities against GEOSERVER_URL in .env
npm run check:layers       # Validate config/layers/*.json and the lib/layers/ registry (tsx, spec 0002)
npm run check:panel        # Check the lib/features.ts visibility functions and lib/markers.ts (tsx, spec 0003)
npm run check:info         # Check the lib/info.ts content and lookup functions (tsx, feature 7)
npm run lint:py            # Lint Python (ruff check scripts, needs scripts/.venv)
npm run format:py          # Format Python (ruff format scripts)
npm run format:py:check    # Check Python formatting without writing

# Python venv for the upload script
python3 -m venv scripts/.venv && scripts/.venv/bin/pip install -r scripts/requirements-dev.txt
scripts/.venv/bin/python scripts/upload_layer.py [layer] [--source <csv>] [--dry-run]
npm run test:py            # Test the upload script (pytest in scripts/tests, no network)
scripts/.venv/bin/pytest scripts/tests/test_rows.py -q   # Run one test file
```

Tests: pytest only (`test-preferences.json`, `scripts/tests/test_*.py`). The TypeScript side has no test runner yet; `npm run check:layers`, `npm run check:panel` and `npm run check:info` are its checks.

## Specs

Stored in `docs/specs/NNNN-title/` (`index.md`, `rationale.md`, `verify.md`). Scope lives in `docs/scope/scope.md`.

## Rules

- **Do not upgrade Next.js, React, or react-leaflet unless the engineer asks.** Versions track the Next.js project this prototype will be ported into. This counts as declining the Next.js upgrade reminders above.
- `lib/` is framework free TypeScript (no React or Next imports). `components/` render and hold React state only: fetching goes through `lib/wfs.ts`, grouping through `lib/features.ts`, and no GeoServer, config-parsing or grouping logic lives in a component.
- The map is client only: `app/page.tsx` stays a Server Component and renders `components/MapClient.tsx`, which loads `MapView` with `next/dynamic(..., { ssr: false })`.
- No default Leaflet PNG markers. Use `CircleMarker` or a `divIcon`.
- Filter by mounting one `LayerGroup` per type value from React state. Never hide features via `style`, never change `<GeoJSON data>` after mount, no imperative `addLayer`/`removeLayer`.
- Config comes from `config/*.json` through static imports (the `lib/layers/` registry). Never read `config/` with `fs` at runtime. Never hardcode a layer field name.
- The browser never calls GeoServer directly; only `app/api/wfs/route.ts` does, and only WFS GetFeature (never `/rest`). `lib/wfs.ts` is the only code that knows the proxy path.
- `lib/features.ts` groups a layer's features by its config type field and owns the visibility keys (`groupKey`). Components take groups from it and never regroup.
- `components/MapClient.tsx` alone holds layer data, visibility and selection state. `MapView`, `LayerPanel`, `LayerFeatures` and `InfoBox` take them as props and hold none of their own.
- `lib/markers.ts` (`markerSvg`, `circleStyle`) is the one source for the marker and legend look. The map's `divIcon` and the panel's legend use the same `markerSvg` string.
- `dangerouslySetInnerHTML` appears only in `components/MarkerSwatch.tsx`, for the `markerSvg` string.
- `leaflet` and `react-leaflet` are imported only in `MapView`, `LayerFeatures` and `FeatureMarker`, so `LayerPanel` and `InfoBox` render without the map chunk.
- `lib/info.ts` builds the info box content (heading, rows, coordinates) from the layer config. Components hold no dataset nouns, aria labels included.
- Every `CircleMarker` gets `bubblingMouseEvents={false}`, so a marker click never reaches the map's click handler that clears the selection.
- `scripts/upload_layer.py` resolves every path (env files, config, the config's `source` CSV) from the repo root (`ROOT`), never the current directory. The one exception is a typed `--source` path, which resolves from the current directory like any CLI argument.
- Env split: root `.env` holds `GEOSERVER_URL` and `GEOSERVER_WORKSPACE` only; REST credentials live only in `scripts/.env`. Do not create `.env.local` or `.env.development`.
- `cacheComponents` stays off in `next.config.ts` (the WFS route uses `dynamic = "force-dynamic"`).

## Agent skills

- [vercel-react-best-practices](.agents/skills/vercel-react-best-practices/): `vercel-labs/agent-skills`, React and Next.js performance rules for app and component code

Declined: community Leaflet, GeoServer and Next.js pattern skills, `geoserver-mcp` · MCP servers: `next-devtools` (recommended, not connected yet)

## Context files

<!-- Nested AGENTS.md files are listed here as they are created -->

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
