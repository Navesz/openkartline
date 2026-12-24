# Web application

The React/TypeScript application is the runnable OpenKartLine workspace. It uses an accessible SVG editor so canonical geometry stays in meters and remains independent of screen pixels.

## Run

From the repository root:

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Vite serves `http://localhost:5173` and proxies `/api` to `http://127.0.0.1:8000`. Without the API the app solves laps in the browser, and the header says so.

## Current capabilities

- 27 real circuits by country, three synthetic ones, and a closed centerline editor.
- Point drag/add/remove, pan, zoom, fit, undo, and redo.
- Kart, driver, grip, braking, and margin inputs with visible bounds.
- `.okl.json` local import/export, and links that carry a lap (`src/services/lapLink.ts`).
- GPS import that cuts a session into laps (`src/domain/sessionLaps.ts`).
- A phone layout with pinch, pan and tap (`src/hooks/useMapGestures.ts`).
- API adapter from centerline/width input to explicit boundaries.
- Browser port of the engine, and a coarser fallback that says when it answered.
- Laps that solve themselves: `src/hooks/useLap.ts` keeps the result, and what it answers, together.
- SVG racing line, distance chart, and a braking table (`src/domain/corners.ts`) that can be copied or printed.
- Previous-lap, solving, invalid-input, fallback, and success states.

## Verify

```bash
pnpm check
pnpm exec playwright install chromium
pnpm test:e2e
```

`scripts/share-card.mjs` redraws the picture shown with a shared link, out of the running app. Run it after a change that moves the line or the lap time.

Build GitHub Pages with `VITE_BASE_PATH=/openkartline/ VITE_API_URL=none`. The static demo cannot host the Python service and therefore uses the browser fallback; `VITE_API_URL=none` tells the page there is no engine, so it does not probe `/api/health` for one. Leave `VITE_API_URL` unset for `pnpm dev` and `pnpm preview`, which proxy `/api` to the local Python service. Clone the repository to use the scientific engine.
