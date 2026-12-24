# Architecture

This document separates the architecture that runs today from the components planned for heavier solvers. That distinction is intentional: an alpha should be easy to reproduce without pretending that future infrastructure already exists.

## Design rules

- Scientific code is usable without React or HTTP.
- Canonical geometry uses meters; SVG pixels are only a view transform.
- Every public payload and project file has an explicit version.
- A failed or rejected solve never becomes a successful-looking scientific result.
- Identical valid inputs and settings produce equivalent outputs.
- The application remains useful locally without accounts, a database, or telemetry upload.

## Runnable alpha

```mermaid
flowchart TB
    subgraph Web["apps/web"]
      Editor["SVG track editor"]
      Form["Kart + solver inputs"]
      Adapter["Versioned API adapter"]
      BrowserSolver["Ported browser engine (TS)"]
      Viewer["Line + charts + references"]
      Project[".okl.json reader/writer"]
    end

    subgraph API["services/api"]
      HTTP["FastAPI / OpenAPI"]
    end

    subgraph Core["engine"]
      Contract["Strict Pydantic contracts"]
      Geometry["Validation + metric geometry"]
      Path["Minimum-bending baseline"]
      Physics["Cyclic point-mass speed profile"]
      Explain["Diagnostics + markers"]
    end

    Editor --> Adapter
    Form --> Adapter
    Adapter -->|API available| HTTP
    Adapter -->|network unavailable| BrowserSolver
    HTTP --> Contract --> Geometry --> Path --> Physics --> Explain
    Explain --> Viewer
    BrowserSolver --> Viewer
    Project <--> Editor
    Project <--> Form
```

The Vite development server proxies `/api` to a loopback-only FastAPI service. The endpoint runs a bounded synchronous MVP calculation. The static GitHub Pages demo cannot host Python, so it runs a TypeScript port of the engine (`apps/web/src/domain/engine/`): the same corridor preparation, minimum-bending optimizer, and iterative speed solver, held to roundoff-level parity with the Python engine by a committed fixture gate that runs in both directions (`engineParity.test.ts` checks the port against the fixtures, `tests/python/test_parity_fixtures.py` checks the engine against the same ones, and `scripts/export_parity_fixtures.py` regenerates them). The original anchor heuristic survives only as a defensive fallback so the demo never breaks.

### Current HTTP contract

```text
GET  /health
POST /v1/tracks/validate
POST /v1/simulations
GET  /docs
GET  /openapi.json
```

`POST /v1/simulations` accepts explicit left/right boundaries, kart parameters, and solver settings. A syntactically valid request returns one structured state: `success`, `invalid_input`, or `numerical_failure`. Validation and scientific failures are returned to the UI; only transport unavailability permits browser fallback.

### Dependency direction

1. `engine/openkartline_engine` depends on Pydantic and NumPy, never FastAPI or React.
2. `services/api` translates HTTP requests to engine calls.
3. `apps/web` owns presentation and maps its centerline/width editor model to explicit boundaries.
4. `.okl.json` is a local user-project format; API request/result schemas are separate contracts.

## Coordinate and unit conventions

- Length: meters.
- Time: seconds.
- Speed: meters per second inside the engine; km/h only for display/input fields that say so.
- Angles: radians.
- Mass: kilograms.
- Local frame: right-handed Cartesian `(x, y)`.
- Distance `s`: meters from the start sample in driving direction.
- Boundaries: `left_boundary` and `right_boundary` as seen while travelling in the declared direction.

The API accepts `power_hp` because it is familiar in karting and converts it immediately to mechanical watts. Raw project centerline coordinates remain metric and are independent of viewport size.

## Current calculation pipeline

1. Validate size, finite numeric range, closure, self-intersections, nesting, side semantics, and usable width.
2. Normalize direction and align the two boundaries.
3. Produce a periodic smooth representation and resample it by arc length.
4. Search for a corridor-constrained, deterministic minimum-bending baseline.
5. Derive station, heading, signed curvature, and segment lengths.
6. Apply lateral speed limits and cyclic forward-acceleration/backward-braking passes under a combined friction envelope.
7. Return samples, assumptions, warnings, solver/path diagnostics, and reproducible driving references.

The path is a local baseline, not proof of global minimum curvature and not a joint minimum-time solution.

### What the web app asks the pipeline for

The solver is shared with the Python engine and pinned by the parity fixtures ([ADR 0005](adr/0005-parity-constrains-the-solver.md)). Two of its shortcomings are therefore handled in what the app asks for, not in the solver:

- **Stations by distance.** `stationCountFor` (`apps/web/src/domain/stations.ts`) spaces them 3 m apart, or closer on short circuits. The solver stops at an iteration limit, so its answer depends on the station count; a fixed spacing gives each track one answer. `stations.test.ts` bounds what is left.
- **The margin on the finished line.** The solver holds the margin at its stations, inside a smoothed corridor. `planRacingLine` (`apps/web/src/domain/plannedLine.ts`) measures the finished line against the drawn edges and, when it is short, solves again with the shortfall added. The same margin is sent to the Python engine. A line that still comes too close carries a warning.

The braking table is derived from the drive mode of each sample (`apps/web/src/domain/corners.ts`), the same field that colours the line, for either engine. The engine's own markers are part of the API contract and are not displayed.

### The circuits arrive after the first lap

The shapes of the real circuits are the project files in `examples/tracks/`, with no second copy in the app. The one it opens on is in the first download. The rest are one chunk (`apps/web/src/domain/circuitShapes.ts`), asked for as soon as the first lap is on screen. The picker lists every circuit from the start, since names and countries are small (`circuits.ts`). `PRESETS` holds the shapes that are here, and components follow it with `useCircuits`.

Until a shape is here, picking its circuit leaves the map and the lap as they are and says what is being fetched. A link to one waits for it before the app is drawn, so nobody sees the example first. A shape that never comes is an error with the name of the circuit in it.

### One page, two orders

On a phone the document runs circuit, map, lap, table, chart, forms; on a desktop the forms sit beside the map and come before it. `usePhone` (`apps/web/src/hooks/usePhone.ts`) holds the same media query as the stylesheet, and `App.tsx` reorders keyed children instead of mounting a second tree, so turning a phone keeps what is typed, selected and open. The document order is the reading order in both.

`useMapGestures` owns every pointer on the map. While the map is only looked at, `touch-action: pan-y` leaves a finger to the page. Zoomed in or editing, the map takes it.

## Failure boundaries

- HTML limits improve input ergonomics but domain validation remains authoritative.
- Project imports have byte, point-count, numeric-range, and schema-version limits. A lap link goes through the same reader, after a length limit and a check of its own.
- API request collections and solver iterations are bounded.
- Domain rejection is shown to the user and is never silently replaced by fallback output.
- Numeric arrays are returned only for a successful state.
- Localhost CORS is explicit and credentials are disabled.

## Planned long-running solver architecture

Joint path/control optimization may take seconds or minutes and must not run inside FastAPI background tasks. When that backend lands, an ADR must introduce a supervised process and a lifecycle such as:

```text
queued -> validating -> running -> succeeded
                              \-> failed
                 \------------> cancelled
```

That future API would add job submission, progress, timeout, cancellation, restart recovery, and immutable input/result hashes. None of those endpoints are claimed by the current alpha.

## Deployment modes

- **Static demo:** GitHub Pages plus the ported TypeScript engine; no Python engine.
- **Developer/local:** Vite plus loopback FastAPI; current complete alpha workflow.
- **Future local release:** one launcher serving the built UI and supervised solver process.
- **Future container/desktop:** evaluated only after the physics MVP and cross-platform packaging tests.
- **Future hosted service:** requires authentication, quotas, durable jobs, privacy review, and abuse controls.
