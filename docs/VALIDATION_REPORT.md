# Validation report — v0.1.0 alpha

Date: 2026-08-07

This report records software and synthetic numerical evidence for the first runnable alpha. It is not evidence of real-world kart accuracy. Hosted CI badges and workflow runs remain the authoritative platform record for the tagged revision.

## Scope

- React/TypeScript editor, project import/export, visualization, and browser fallback.
- FastAPI contract, request limits, geometry validation, and structured failure states.
- Periodic geometry preparation, constrained minimum-bending baseline, and cyclic point-mass speed profile.
- Documentation, shared project schema, supply-chain configuration, and release/community files.

## Local verification

This table is a dated snapshot, not a current record. An earlier revision of
this paragraph promised it would be re-measured whenever the numerical tables
below were, and it was not: from 2026-08-25 the table stood unchanged while the
Python and web test suites, the web coverage gates and the browser matrix all
moved. It has been re-measured since, but its counts still describe only the
revision named below. Hosted CI is the current record. The sample-count and
start-index tables further down are a different kind of evidence —
`scripts/validation_numbers.py` regenerates them from the engine — and the
engine's numerics have not changed since the 2026-08-25 snapshot, only its
schema examples.

Measured 2026-09-17 at 64da4c9 on Windows 11, Node.js 24.13.0, pnpm 11.16.0,
uv 0.11.31, Python 3.12.10. Python 3.11, 3.13 and 3.14 were not run locally for
this measurement; the CI matrix runs them. A first re-measurement on 2026-09-16
at 3a1d626 was overtaken before it merged: #115, #116, #117, #118, #119, #121
and #123 merged after it, adding tests and changing the web bundle, so every
row below was run again at 64da4c9 except Zizmor, which says so.

| Gate | Result |
|---|---|
| Python tests | 116 passed, 1 xfailed |
| Python coverage | 93.76% statements/branches combined; 92% gate satisfied |
| Python lint/types | Ruff format/lint and strict mypy passed |
| Python packaging | source distribution and universal wheel built |
| Web tests | 1228 passed, 1 skipped across 30 files |
| Web coverage | 92.54% statements, 86.59% branches, 94.03% functions, 94.29% lines; 91/85/92/92 gates satisfied |
| Web quality | Prettier, ESLint, TypeScript, and production build passed |
| Browser E2E | 37 passed with the Python API running: 17 in Chromium, 10 each in Firefox and WebKit, which skip `accessibility.spec.ts` |
| Static web bundle | 318.25 kB JavaScript / 101.22 kB gzip; 22.76 kB CSS / 5.95 kB gzip |
| Project contract | 0.1.0 and 0.2.0 schemas passed the JSON meta-schema; synthetic `circuito-aurora.okl.json` passed the 0.2.0 schema |
| Documentation | 37 Markdown files passed markdownlint-cli2 0.23.2; CFF 1.2 metadata passed |
| Workflow security | all 37 action references pinned by SHA; Zizmor was not re-run, and last reported no findings on 2026-08-25 |
| Dependency audit | `pnpm audit` and `pip-audit`, run as the scheduled audit runs them, found no known vulnerabilities |

In the Browser E2E run, three workers shared the machine, and 15 of the 17
Chromium tests timed out before their test body started, while setting up the
page or in a `beforeEach` hook; Firefox and WebKit passed in that run. Chromium
then passed on its own with one worker, all 17.

Expected non-blocking warning: Starlette's test client recommends the future `httpx2` package. It does not affect the running API or current test result.

## Numerical regression evidence

### Sample-count stability

Regenerate every table in this section with `uv run python scripts/validation_numbers.py`.
Figures quoted to twelve decimal places go stale the moment the engine changes,
and a report publishing numbers the code no longer produces is worse than one
publishing none. The script is what produced what follows.

For the committed circle fixture (12 controls) with 40 path iterations:

| Samples | Estimated lap time | Termination |
|---:|---:|---|
| 64 | 9.267674719504 s | `iteration_limit` |
| 128 | 9.286661970439 s | `iteration_limit` |
| 256 | 9.290100962770 s | `no_progress` |

Relative spread: **0.2416236%**. This regression protects against the earlier polygon-corner behavior in which adding samples could incorrectly make the same circuit much slower.

A circle is a weak fixture for this property: discretization error and path-solver
behavior are both curvature driven, so a near-analytic shape cannot expose a
regression that only appears once a circuit has corners. On the synthetic
serpentine fixture (`r = 50 + 14 sin 5θ`, 8 m corridor) the same measurement gave:

| Samples | Lap time | Path length | Termination |
|---:|---:|---:|---|
| 300 | 36.830 s | 423.42 m | `iteration_limit` |
| 600 | 38.087 s | 428.24 m | `iteration_limit` |
| 1200 | 38.344 s | 429.39 m | `iteration_limit` |
| 2400 | 37.237 s | 419.52 m | `iteration_limit` |

Relative lap-time spread: **4.0%**. Path-length spread: **2.32%**.

These numbers replace an earlier table that reported 1.8% and 0.07% after the
gradient preconditioner was given a width fixed in arc length rather than in
samples. That fix stands; the figures moved because the corridor is now
measured across the centreline normal rather than between independently
resampled boundary samples, and this fixture offsets its boundaries *radially*.
Its true width therefore varies between 4.55 m and 8.00 m along the lap, where
the old measurement reported roughly 8 m everywhere.

The narrower, genuinely varying corridor is the correct one, and it is harder:
the projected-gradient search settles into a different local minimum at each
resolution, which is the 4.0% above. That is tracked as a solver defect in
[issue #45](https://github.com/Navesz/openkartline/issues/45), with a
`xfail(strict=True)` regression in `tests/python/test_simulation.py` that turns
red again the moment it is fixed. On the five shipped circuits — all true
constant-width corridors — the same change *improved* stability, most visibly
on Circuito Aurora, from 5.98% to 1.95%.

### Start-index stability

A closed track is a cycle, so which boundary point is listed first is a
labelling choice and nothing more: the polygon, its winding and its geometry
are identical whichever index is called zero. A converged solver would return
the same lap.

This one does not. Every table in this section is printed by
`uv run python scripts/validation_numbers.py`, whose rotation
`tests/python/test_simulation.py::TestStartIndexSensitivity` imports rather
than copies: with `n` points and `d` start indices tried, the shifts are
`i · n // d`. A
spread is `(max − min) / min` over those rotations. It depends on which
rotations were tried, so every figure is given with its count. The shipped
circuits are the committed `--default` parity requests, which the web suite
exports through the same adapter the app uses to call the engine.

| Track | Boundary points | Start indices tried | Lap at index 0 | Spread | Relative |
|---|---:|---:|---:|---:|---:|
| Circle fixture | 12 | 4 | 9.34 s | 0 ms | **0** |
| Adria Karting Raceway | 200 | 5 | 73.79 s | 819 ms | 1.11% |
| Kartódromo de Baltar | 200 | 5 | 64.69 s | 306 ms | 0.47% |
| Kartódromo de Castelo Branco | 200 | 5 | 68.16 s | 438 ms | 0.64% |
| Circuito Aurora | 200 | 5 | 23.52 s | 341 ms | 1.47% |
| Kartódromo Internacional de Volta Redonda (traçado curto) | 200 | 5 | 53.42 s | 174 ms | 0.33% |
| Serpentine fixture | 400 | 12 | 36.83 s | 1250 ms | 3.48% |

The circle is unmoved because every shift of a uniformly sampled circle is an
exact symmetry of it, which isolates the effect to the shape rather than to the
mechanism.

Baltar's rows, here and in the three tables below, were measured again on
2026-12-24. The circuit file had it driven the wrong way round, and correcting
that changes its lap. The script printed every other row as it stands.

An earlier revision of this section blamed the path solver. That was wrong, and
not for want of a control. The revision that made the claim had already set
`path_smoothing_iterations` to 0, which skips `minimum_bending_path` entirely,
on the API example request, found a larger spread with the solver skipped than
with it running, and misread that row. The same control on every track above:

| Track | Start indices | No solver | Termination | Default | Termination |
|---|---:|---:|---|---:|---|
| Adria Karting Raceway | 5 | 0.36% | `skipped` | 1.11% | `iteration_limit` |
| Kartódromo de Baltar | 5 | 0.72% | `skipped` | 0.47% | `iteration_limit` |
| Kartódromo de Castelo Branco | 5 | 0.39% | `skipped` | 0.64% | `iteration_limit` |
| Circuito Aurora | 5 | 1.50% | `skipped` | 1.47% | `iteration_limit` |
| Kartódromo Internacional de Volta Redonda (traçado curto) | 5 | 0.36% | `skipped` | 0.33% | `iteration_limit` |
| Serpentine fixture | 12 | 2.09% | `skipped` | 3.48% | `iteration_limit` |

With the solver skipped, every track still spreads. The solver neither creates
the artefact nor removes it: stopped at its iteration limit, it widens the
spread on some tracks and narrows it on others. What the start index changes
before any solver runs is the corridor. Rotating the control-point list
re-lands the periodic spline resample, so the corridor `prepare_track` measures
is not quite the same object, and the curvature and speed pipeline — which is
not exactly start-free itself — carries that into the lap time:

| Track | Start indices | Centreline length moves | Mean width moves |
|---|---:|---:|---:|
| Adria Karting Raceway | 5 | 3.7e-04 | 7.2e-04 |
| Kartódromo de Baltar | 5 | 2.3e-04 | 3.4e-04 |
| Kartódromo de Castelo Branco | 5 | 1.1e-04 | 2.0e-04 |
| Circuito Aurora | 5 | 4.3e-04 | 2.0e-04 |
| Kartódromo Internacional de Volta Redonda (traçado curto) | 5 | 1.4e-04 | 6.1e-04 |
| Serpentine fixture | 12 | 5.8e-04 | 7.8e-04 |

Both columns are relative ranges of `validation.metrics`, which is what
`prepare_track` measured. The returned `summary.track_length_m` is the racing
line's length, which is solver output and says nothing about the corridor; an
earlier revision of the tests read it as a property of the polygon.

The pipeline after preparation is measured on its own by preparing the
serpentine once, with the solver skipped, and rolling that prepared corridor
through every one of its samples. The geometry is then the same to the last
bit, so what the lap still does comes from the zero-iteration midline,
`path_channels` and `solve_speed_profile`:

| Track | Prepared samples, every shift tried | Lap moves |
|---|---:|---:|
| Serpentine fixture | 300 | 7.5e-04 |

That is a relative range, like the corridor columns above, taken over 300
shifts rather than 12, and it is under a twentieth of the 2.09% the serpentine
spreads across its 12 start indices with the solver skipped.

The solver does have its own, separate defect, not to be confused with this
one. On every shipped request it stops on `iteration_limit` at 200 iterations,
the published cap — and since the loop reads the cap only to stop, at every
nonzero budget below it too — and the lap it returns depends on a knob
documented as a smoothing setting:

| Track | Lap at 20 | Lap at 60 | Lap at 200 | Run at 200 |
|---|---:|---:|---:|---|
| Adria Karting Raceway | 73.79 s | 73.30 s | 72.78 s | 200 iterations, `iteration_limit` |
| Kartódromo de Baltar | 64.69 s | 64.31 s | 64.17 s | 200 iterations, `iteration_limit` |
| Kartódromo de Castelo Branco | 68.16 s | 67.65 s | 66.56 s | 200 iterations, `iteration_limit` |
| Circuito Aurora | 23.52 s | 23.41 s | 23.31 s | 200 iterations, `iteration_limit` |
| Kartódromo Internacional de Volta Redonda (traçado curto) | 53.42 s | 53.25 s | 53.20 s | 200 iterations, `iteration_limit` |

Fixing that would remove the dependence on `path_smoothing_iterations`. It
would not make the corridor the solver is handed independent of the start
index, which is why the two must not be sold as one.
[ADR 0005](adr/0005-parity-constrains-the-solver.md) records why a quasi-Newton
replacement was measured and nevertheless ruled out, and what a future fix
would have to attack instead.

What makes this one uncomfortable is who meets it: a user who exports the same
circuit from a tool that happens to start the point list elsewhere gets a
different answer for the same track. `TestStartIndexSensitivity` measures
Adria's row in the first table and the serpentine's rows in the first three,
formats them with the script's own row functions, and fails unless this page
carries each resulting line verbatim. So a change that would print any figure
in those four rows differently — larger or smaller, a collapse included — fails
until this section is regenerated. How small a move that takes depends on where
the figure sits between two printed values: at most one unit of the last
printed digit, and it can be far less. The circle is held to within 1e-9 of
zero rather than to its row. The other shipped rows, and the rolled corridor,
are characterised here and checked by no test. None of it is suppressed:
pinning the anchor would make the figure stable without making it right.

### Path-solver termination

On the same serpentine fixture the projected-gradient line search previously
rejected every candidate step after 7–23 iterations and reported `no_progress`,
so `path_smoothing_iterations` had no observable effect between 20 and 200. The
preconditioned direction is now restricted to the free set before the corridor
bounds are applied, with the unsmoothed gradient as a fallback.

`no_progress` remains reachable, and remains a failure. An attempt to report it
as convergence instead was reverted; it rested on the claim that exhausting the
line search means the smallest displacement offered was `0.08 · 2^-16`, already
an order of magnitude below the 1e-5 step tolerance the same function trusts.
That is off by one — the step is halved *after* each try, so sixteen tries
reach `2^-15` — and the factor is not the point: a descent step can still exist
at the next halving, so an exhausted line search is not evidence that none
exists. Reporting convergence there would have claimed a criterion the solver
had not reached.

The annulus case that motivated the attempt is real. Sitting on the exact
analytic optimum the solver reports `no_progress` while the returned radius
matches the closed-form answer to 2e-4 m. But that is a stalled line search at a
point which happens to be optimal, and the solver cannot tell it apart from a
stalled line search anywhere else. The status it reports is the one it can
justify; a caller wanting the stronger claim should check the residual.

### Geometry preparation cost

Boundary self-intersection and corridor-crossing checks used exhaustive pairwise
testing and dominated the request. Replacing the broad phase with an x-interval
sweep — the exact narrow-phase predicate is unchanged — gave, on the serpentine
fixture (Apple Silicon, Python 3.12.13):

| Samples | Before | After |
|---:|---:|---:|
| 2000 | 648 ms | 428 ms |
| 4000 | 1018 ms | 501 ms |

`prepare_track` remains the dominant cost of a simulation request.

### Covered failure/correctness cases

- periodic C2 continuity, analytic circle curvature, seam behavior, and sample invariance;
- raw self-intersection hidden inside a 1,200-point boundary;
- clockwise/counter-clockwise travel-left and travel-right semantics;
- finite coordinate and total-track-span limits;
- exact trapezoidal lap-time reconstruction from returned samples;
- intersection of engine power and tire-friction limits;
- disabled, converged, no-progress, and iteration-limit path diagnostics;
- invalid geometry, oversized HTTP request (413), and saturated local computation slots (429);
- project byte/point/numeric limits, incompatible constants, and inconsistent derived mass;
- browser fallback isolation and live browser-to-FastAPI integration.

## What this does not prove

- No real kart/track telemetry correlation has been published.
- The minimum-bending path is local and is not a global minimum-time solution.
- Flat, dry, uniform grip and quasi-steady point-mass assumptions remain material.
- The browser fallback is intentionally simpler than the Python engine.
- Predicted braking, apex, and acceleration references are planning estimates, not safety instructions.

The next accuracy claim requires a redistributable telemetry protocol, held-out laps, error metrics, and a published comparison as defined in [VALIDATION.md](VALIDATION.md).
