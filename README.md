# OpenKartLine

**Pick a kart track and a kart, and see where to brake.** You get the racing line, a braking point for every corner, and an estimated lap time. It runs in your browser, free, with no account.

**[Open the app](https://navesz.github.io/openkartline/)** · [Leia em português](README.pt-BR.md)

<a href="https://navesz.github.io/openkartline/">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/assets/openkartline-demo-phone.gif">
    <img src="docs/assets/openkartline-demo.gif" alt="The app replaying a lap at Genk, Lonato and Le Mans: the kart moves along the racing line while the braking table and the speed chart follow it">
  </picture>
</a>

[![CI](https://github.com/Navesz/openkartline/actions/workflows/ci.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Navesz/openkartline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/codeql.yml)
[![Documentation](https://github.com/Navesz/openkartline/actions/workflows/docs.yml/badge.svg)](https://github.com/Navesz/openkartline/actions/workflows/docs.yml)
[![License](https://img.shields.io/github/license/Navesz/openkartline)](LICENSE)
[![Status](https://img.shields.io/badge/status-alpha-orange)](docs/ROADMAP.md)

## What it does

- **Tells you where to brake.** One row for each corner: where to brake, the slowest speed, and where to get back on the throttle. The same corners are numbered on the map and in the speed chart, and you can watch the lap play back.
- **Knows real tracks, and takes yours.** 28 real circuits are in the list. For any other, import a GPS session and it finds the laps, trace a photo, or draw it.
- **Goes to the track with you.** It [works on a phone](docs/assets/openkartline-demo-phone.gif). Send a lap as a link that opens the same track, kart and lap time, or print the map and the table on one page.

## Your track may be here

Each link opens the circuit, already solved.

| Country | Circuits |
|---|---|
| Belgium | [Genk](https://navesz.github.io/openkartline/#track=genk) |
| Brazil | [Foz do Iguaçu](https://navesz.github.io/openkartline/#track=foz-do-iguacu) · [Limeira](https://navesz.github.io/openkartline/#track=limeira) · [Tarumã](https://navesz.github.io/openkartline/#track=taruma) · [Volta Redonda (short layout)](https://navesz.github.io/openkartline/#track=volta-redonda) |
| Canada | [Greg Moore (Chilliwack)](https://navesz.github.io/openkartline/#track=greg-moore) |
| Denmark | [Rødby](https://navesz.github.io/openkartline/#track=rodby) |
| France | [Aunay-les-Bois (Essay)](https://navesz.github.io/openkartline/#track=aunay-les-bois) · [Jean Brun (Varennes-sur-Allier)](https://navesz.github.io/openkartline/#track=varennes) · [JPR (Ostricourt)](https://navesz.github.io/openkartline/#track=ostricourt) · [Le Mans](https://navesz.github.io/openkartline/#track=le-mans) · [Val d'Argenton](https://navesz.github.io/openkartline/#track=argenton) |
| Germany | [Wackersdorf](https://navesz.github.io/openkartline/#track=wackersdorf) |
| Italy | [Adria](https://navesz.github.io/openkartline/#track=adria) · [Napoli (Sarno)](https://navesz.github.io/openkartline/#track=sarno) · [South Garda (Lonato)](https://navesz.github.io/openkartline/#track=lonato) · [Viterbo](https://navesz.github.io/openkartline/#track=viterbo) |
| Macau | [Coloane](https://navesz.github.io/openkartline/#track=macau) |
| Portugal | [Baltar](https://navesz.github.io/openkartline/#track=baltar) · [Castelo Branco](https://navesz.github.io/openkartline/#track=castelo-branco) |
| Slovakia | [Slovak Karting Center](https://navesz.github.io/openkartline/#track=slovak-karting) |
| Spain | [Campillos](https://navesz.github.io/openkartline/#track=campillos) · [MotorLand Aragón](https://navesz.github.io/openkartline/#track=motorland-aragon) · [Zuera](https://navesz.github.io/openkartline/#track=zuera) |
| United Kingdom | [Larkhall](https://navesz.github.io/openkartline/#track=larkhall) · [Shenington](https://navesz.github.io/openkartline/#track=shenington) |
| United States | [New Castle](https://navesz.github.io/openkartline/#track=new-castle) · [SpeedSportz (New Caney)](https://navesz.github.io/openkartline/#track=speedsportz) |

The shapes are from OpenStreetMap, © its contributors, under the ODbL. [Where each one comes from](examples/tracks/README.md), and how it was checked, is written down. Yours is missing? [Add it](https://github.com/Navesz/openkartline/issues/41).

## What it does not do

**This is an alpha.** Read every lap time, speed and braking point as an estimate.

- It treats the kart as a single point with limits on power, braking and grip (a quasi-steady point-mass model), on a flat, dry track with uniform grip.
- The racing line is a smooth baseline, not the fastest line. The solver looks for the line that bends least, and that one stays wide where a driver would clip the apex.
- Every circuit in the list is drawn 8 m wide. That is an estimate, because the map does not say. Set the width if you know it: at Castelo Branco, one metre more takes 1.1 s off the lap.
- Distances count from the start marked on the app's map. The line painted on the track may be somewhere else.
- The model has not been validated against real lap times yet. The [validation report](docs/VALIDATION_REPORT.md) records what has been checked so far, and what that does not prove.
- It is an engineering and learning tool, not a safety system. Check what it says little by little, in a controlled place.

Tell us where it is wrong. If you know a track or a kart better than the model does, [start a discussion](https://github.com/Navesz/openkartline/discussions) or [offer lap data](https://github.com/Navesz/openkartline/issues/new?template=data_contribution.yml).

## Everything in it today

- Edit a closed 2D centerline, add or drag points, pan, zoom, fit, and undo/redo.
- Import a satellite/photo background and calibrate its scale with two clicks, or import a GPS session (GPX, or a CSV with `lat` and `lon` columns): it finds the laps, draws the track down the middle of them, and shows your best time.
- Set track width and direction, and describe kart power, mass, top speed, lateral grip, and braking capability.
- Calculate a deterministic minimum-bending path and cyclic point-mass speed profile.
- Copy the braking table as text, or print it with the map on one page.
- Send a lap as a link. The lap is in the link itself, so nothing is uploaded.
- Save and reopen portable `.okl.json` projects (schema 0.2.0, with optional background image).
- Run entirely in the browser with a TypeScript port of the engine (parity-tested against Python fixtures) or connect to the local FastAPI engine.
- Receive explicit assumptions, geometry errors, solver state, model version, and diagnostics.

Independent left/right boundaries, telemetry calibration, joint path/control optimization, and native installers are on the [roadmap](docs/ROADMAP.md).

## How it compares

Lap-time simulation is a well-served field, and for most of it there are better tools than this one. The honest positioning:

| Project | Strength | Where it beats OpenKartLine |
|---|---|---|
| [TUMFTM/global_racetrajectory_optimization](https://github.com/TUMFTM/global_racetrajectory_optimization) | Minimum-curvature and minimum-time raceline optimization, used in real autonomous racing | The optimization itself, by a wide margin. Genuine minimum-time formulations, richer track handling, published research behind it |
| [fastest-lap](https://github.com/juanmanzanero/fastest-lap) | Vehicle dynamics simulator with optimal-lap-time solvers | Vehicle model fidelity: suspension, aerodynamics, and load transfer, none of which a point-mass model has |
| [OpenLAP](https://github.com/mc12027/OpenLAP-Lap-Time-Simulator) | Well-documented MATLAB lap-time simulator with detailed vehicle modelling | Depth of the vehicle model and its teaching material, if you already have MATLAB |
| [TUMFTM/laptime-simulation](https://github.com/TUMFTM/laptime-simulation) | Quasi-steady-state lap time simulation in Python, with a minimum-curvature raceline | The vehicle: it shows what a change to the car does to its lap time and its energy use |

Those four target full-size race cars and expect you to bring a Python, C++, or MATLAB setup before you see a result.

OpenKartLine differs in scope and in delivery. The scope is karts and a point-mass model, which is a deliberately smaller problem. The delivery is an interactive metric track editor plus a solver that runs with no install and no account, where the browser numbers match the Python numbers because the TypeScript port is parity-tested against committed Python fixtures to roundoff. Import a satellite image or a GPX lap, drag the points, and read braking references off the line.

If you want the best possible racing line for a race car, use the first one on that list. If you want to reason about a kart lap in your browser and read the code that produced the number, this is aimed at you.

## Run it locally (for development)

Only want to try it? The [web demo](https://navesz.github.io/openkartline/) runs in your browser with nothing to install.

Requirements: Node.js 24, pnpm 11 through Corepack, Python 3.11–3.14, and [uv](https://docs.astral.sh/uv/).

```bash
git clone https://github.com/Navesz/openkartline.git
cd openkartline
corepack enable
pnpm install --frozen-lockfile
uv sync --locked --all-extras --dev
```

Run the API in one terminal:

```bash
uv run openkartline-api
```

Run the web application in another:

```bash
pnpm dev
```

Open `http://localhost:5173`. The header says **Python engine connected** when the Python API is in use and **Runs in your browser** when the browser solver answers. The interface is in English by default and switches to Portuguese from the EN/PT control in the header. API documentation is available at `http://127.0.0.1:8000/docs`.

Run the complete local verification:

```bash
pnpm check
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e
uv run ruff check .
uv run ruff format --check .
uv run mypy engine services
uv run pytest
```

See [Development](docs/DEVELOPMENT.md) for platform notes and troubleshooting.

## How it fits together

```mermaid
flowchart LR
    A["2D track editor"] --> B["Versioned request adapter"]
    K["Kart and driver inputs"] --> B
    B --> C{"Local API available?"}
    C -->|yes| D["Python geometry + physics engine"]
    C -->|no| E["Browser fallback"]
    D --> F["Lap plan + diagnostics"]
    E --> F
    F --> G["Line, charts and driving references"]
    A <--> H[".okl.json project"]
```

| Layer | Current implementation | Responsibility |
|---|---|---|
| Web | React 19, TypeScript, Vite, SVG | Metric editor, local files, visualization, browser fallback |
| API | FastAPI, Pydantic | Versioned HTTP boundary, validation, OpenAPI |
| Engine | Python, NumPy | Geometry preparation, minimum-bending baseline, speed profile, markers |
| Quality | pytest, Vitest, Playwright, Ruff, mypy, ESLint, Prettier | Deterministic regression and cross-platform gates |
| Operations | GitHub Actions, CodeQL, Dependabot, Pages | CI, security checks, dependency updates, static demo |

The scientific core has no React or HTTP dependency. The local API is deliberately synchronous and bounded for this alpha; a separate worker is reserved for future long-running nonlinear solvers. Read [Architecture](docs/ARCHITECTURE.md), [Physics](docs/PHYSICS.md), the evidence standards in [Validation](docs/VALIDATION.md), and the measured [v0.1.0 validation report](docs/VALIDATION_REPORT.md).

## Repository map

```text
apps/web/          Interactive editor, viewer, and browser solver
services/api/      Thin local FastAPI service
engine/            Framework-independent geometry and physics
packages/schemas/  Shared format documentation and schemas
tests/python/      Engine/API tests and deterministic fixtures
docs/              Architecture, product, safety, roadmap, and operations
examples/          Synthetic or explicitly redistributable examples only
```

## Contributing and project health

Contributions in English or Brazilian Portuguese are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), choose an issue, and use the pull-request template. The project includes governance, a code of conduct, security and privacy policies, issue forms, locked dependencies, release procedures, and a public roadmap.

Funding is intentionally transparent: no donation destination is published until the repository owner activates and verifies one. See [Funding](docs/FUNDING.md).

## Safety and privacy

Track accuracy, tires, surface, temperature, kart condition, and driver behavior can move every suggested reference. Keep a conservative margin, obey the circuit, and never treat a predicted brake point as an instruction to exceed your ability. Project files remain local unless you choose to share them; do not commit private telemetry or imagery without redistribution rights. Read [Safety](docs/SAFETY.md) and [Privacy](docs/PRIVACY.md).

## License and citation

Code is licensed under [Apache-2.0](LICENSE). Third-party and data provenance rules are in [THIRD_PARTY.md](THIRD_PARTY.md). If the project contributes to research, cite the exact release or commit using [CITATION.cff](CITATION.cff).
