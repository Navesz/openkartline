# Changelog

All notable changes to OpenKartLine are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and releases follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

What is here is meant for 0.2.0.

**In short.** The app opens on a real circuit, already solved. There are 28 of them to pick from, each with its own link. Every braking zone on the map has a row in a table that can be copied, sent as a link, or printed on one page. It works on a phone, and a GPS session goes in whole.

**If you used 0.1.0.** Project files open as before. The lap time they show is new: the friction and kart models were corrected, stations are placed by distance, and the kart keeps its margin on the finished line. The "Samples" field and the "Recalculate lap" button are gone, because the app does both by itself.

**What it still does not do.** The line is a smooth baseline and not the fastest one. No lap time has been checked against a real lap. Varying how finely the track is cut still moves a lap by up to 2.1%.

### Added

- Twenty-four more real circuits, 28 in all: Genk, Le Mans, Lonato, Sarno, Zuera, Wackersdorf, Campillos, Macau, Limeira and others, from closed OpenStreetMap ways. Each was held against a published length and a sourced racing direction, and `examples/tracks/README.md` says where both are from. The picker groups them by country in the reader's language, and each has a link of its own, such as `#track=genk`. Their shapes are fetched after the first lap is on screen, so the first download grows by 1 kB.
- A layout for phones. The circuit, its map and the lap time are on the first screen, then the braking table, the chart, and the forms closed at the end, in that order for Tab and screen readers too. Two fingers zoom and move the map, one finger scrolls the page over it until it is zoomed, two quick taps come closer, and a tap on a corner reads out where to brake on the map itself. No text is under 12 px and nothing to press is under 44 px.
- "Copy link", or "Share" on a phone with a share sheet. The link opens the same track, kart, margin and lap time in any browser. The lap is in the part of the address that browsers do not send, and the photo is left out. Listed circuits have short links such as `#track=adria&kart=senior`. A link that was cut short or changed is refused with a reason, unless it is no more than the names of a circuit and a class. Recorded in ADR 0006.
- GPS import takes a whole session. It finds the laps, draws the track down the middle of them, and shows the best lap driven, by the file's own clock, beside the estimate. The two are not compared in seconds: the estimate takes the path driven as the middle of the track, and in simulated sessions that alone made it up to 7 s quicker than the driver. The track gets the name of the file.
- A CSV is read by the names of its columns, in any order, with decimal commas, a time column and lines about the session above them. A file whose columns cannot be told is refused with the names to use.
- A reload brings back the lap that was on screen, with a typed kart or an imported track, and so does a phone that had dropped the tab. It is kept in the tab and goes when the tab is closed.
- A preview card for shared links: title, description and a picture drawn out of the app by `apps/web/scripts/share-card.mjs`, which also redraws `docs/assets/social-preview.png` and replaces `scripts/build_social_preview.py`.
- A new opening for the README, in both languages, with the app replaying laps at 12.5 frames a second. `apps/web/scripts/record-demo.mjs` steps the page's own clock, so the replay in the picture runs at the speed the app plays it. A phone gets a picture of the phone layout.
- A braking table. One row per corner: where to brake, the slowest speed, and where the throttle goes back on, in metres from the start marked on the map. A row lights its corner on the map and in the chart, and follows the kart during the replay. The table can be copied as plain text, with a visible failure and the text to copy by hand when the browser refuses, or printed with the map on one A4 page that has a column for your own notes.
- The smallest distance between the kart and the edge, measured on the finished line, with a warning beside the lap time when it is less than the margin asked for.
- The start of the lap is named on the map, with the direction of travel and a scale bar.
- A parity gate that runs in both directions. `engineParity.test.ts` only ever checked the TypeScript port against the committed fixtures, so a Python-only change with the export step skipped left every job green; `tests/python/test_parity_fixtures.py` now holds the engine to the same fixtures and tolerances.
- A scheduled supply-chain audit of the committed lockfiles. `dependency-review` inspects a pull request's diff, so an advisory published against an already-pinned package was invisible to it.
- An ESLint rule that fails the build on user-facing text written directly into a component, and tests that fail on a message key nobody renders or one whose locales disagree about placeholders.
- `scripts/validation_numbers.py`, which regenerates the sample-count and start-index tables in `docs/VALIDATION_REPORT.md`, so those figures can be checked against the engine instead of taken on trust. The start-index tables used to be typed in by hand and did not reproduce: the serpentine's published 6.31% is 3.48% over the start indices its test tries.
- Lap playback: a toggle animates the kart along the racing line at 1x, 2x or 3x, with a scrub bar and live speed, throttle and brake. The rate scales the replay clock only; the simulated lap time and every channel stay exactly as solved, and one clock drives the kart, the chart cursor and the panels.
- Per-sample elapsed time on the result contract, integrated from the same trapezoidal clock that produces the reported lap time.
- Drive-mode stabilisation that drops brake/throttle bands too short to be a real input. On the reference circuit this takes the racing line from 85 colour bands to 17.

- Corner-rich synthetic fixture plus regressions for sample-count stability and for path-iteration effectiveness, which the near-analytic circle fixture could not detect.
- Web coverage thresholds enforced in CI, matching the intent of the Python `fail_under` gate.

### Changed

- A point dragged or added on the map lands on the nearest centimetre, which keeps links and project files short.
- The heading says "Know where to brake." instead of promising a faster lap, which the line on the map is not.
- Every circuit from a map is drawn 8 m wide, and the app says that this is an estimate for as long as nobody has set it. Volta Redonda is called the short layout, which is the one the map has.
- The kart the app opens with is called an example instead of "Custom", and the replay button says "Stop" while the lap plays.
- A track that is not from the list is called by its name in the circuit picker, not only "Custom track".
- The app opens on a real circuit, Le Mans, already solved, with the map in a view that has nothing to grab. "Edit track" or V brings the control points out; Escape puts them away. Dragging the ground moves the map in either mode, so the separate Move tool is gone.
- Laps solve themselves. A new circuit, a project, a GPS trace, or an undo back to another circuit is solved before the next paint, and an edit 150 ms after it stops. "Recalculate lap" is gone; "Simulate again" is shown only while the Python engine is connected.
- The "Samples" field is gone. Across its range it moved the lap time by 6% to 37% on the circuits of 0.1.0, with nothing to say why. Stations are now 3 m apart, or closer on circuits under 480 m, up to the 500 the project format allows. A project's `sample_count` is still written and checked, and no longer changes the lap when the file is opened. Varying the spacing by 15% still moves a shipped circuit by up to 2.1%.
- The lap time carries the words "smooth baseline" beside it, in both languages.
- "Local mode" and "Local fallback" read "Runs in your browser", and the solver's name moved to "How this lap was solved". The two cases that need attention, the coarser fallback solver and a margin that was not kept, are shown in the open.
- The speed chart gives each pedal a lane of its own and shades and numbers the braking zones.
- Python 3.14 is supported, and `requires-python` is now `>=3.11,<3.15`. CI runs the Python suite on 3.14 alongside 3.11–3.13, and the upper bound keeps the published wheel from admitting a Python version the suite has never run on; a test fails when the bound and the CI matrix name different versions.
- Figures are formatted in the reader's language. Every number came from `toFixed`, so Portuguese showed `1.05` for a grip coefficient and `1200` where the language groups as `1.200`. SVG path data and lap times are deliberately excluded: a comma is a coordinate separator in the first, and motorsport convention in the second.
- A solved lap follows the language toggle. Event labels, result notes and the status line were rendered to strings when the lap was computed, so switching locale left the panel half translated.
- The published `.okl.json` schema describes what the app produces: `power_hp` and `brake_decel_mps2` are widened to the editor's own limits, so the shipped Superkart preset stops emitting a file that fails its own schema, and `attribution` is added so the ODbL credit on OpenStreetMap-derived circuits survives a save. Recorded in ADR 0004.
- Calibration is reachable from the keyboard, and the run-bar live region is scoped to the message rather than to a bar containing a button whose label changes.
- Engine power and mass now change the lap. The longitudinal ceiling was a flat `0.52 * mu * g`, an undocumented constant that in practice set the lap time: every kart above roughly 30 hp produced an identical lap, and 10 kg of ballast cost 0.022 s against 0.7-0.8 s measured in the field. The ceiling is now the rear-axle traction limit including longitudinal load transfer, aerodynamic drag and rolling resistance are modelled, and tyre load sensitivity makes cornering respond to mass. Ballast sensitivity rose to 0.158 s per 10 kg and a 3 hp kart is now 4 s a lap slower than a 13 hp one.
- The usable corridor accounts for the kart's 1.4 m width, so the racing line can reach the track edge exactly as far as the chassis allows. `safety_margin_m` is now the driver's own buffer on top of that, defaulting to 0.15 m.
- The racing line uses the full remaining corridor at the apex, following the out-in-out principle, instead of 62% of it.
- The path-solver gradient filter keeps a constant width in arc length instead of in samples, so the returned line no longer depends on the requested resolution. Lap-time spread across 300–2400 samples on the serpentine fixture fell from 12.0% to 1.8%. (That 1.8% no longer holds: correcting the corridor measurement, below, made this fixture genuinely narrower and harder, and the spread is now 4.0%. The filter change stands; see issue #45.)
- Boundary self-intersection and corridor-crossing checks use an x-interval sweep for the broad phase, halving simulation wall time at 4,000 samples. The exact intersection predicate is unchanged.
- Sample alignment between the two boundaries uses an FFT cross-correlation instead of testing every rotation.
- The browser fallback and the engine adapter derive the kart envelope from one shared module, so switching engines no longer changes the modelled kart.
- The racing line renders as one polyline per drive-mode run instead of one filtered SVG node per sample.

### Fixed

- A straight drawn with several points is no longer read as a lap that crosses itself. When a point was exactly in line with an earlier stretch of the same straight, the lap was refused, though nothing was wrong with it. The test is now the one the Python engine uses.
- Baltar is driven clockwise, as it is raced. Its file took the direction from the order the map was drawn in, so every braking point was for the lap run backwards.
- The braking table says that its distances count from the start marked on the map, and that the line painted on the track may be somewhere else. It used to claim the painted line, which nothing in a map, a GPS file or a drawing gives.
- Dragging a point with a mouse moves the point under the pointer. Where points are closer together than their targets are wide, as on an imported lap, it moved the one after it.
- A GPX file of tags that are never closed no longer freezes the page. 512 kB of them took 42 s.
- The numbers on the map keep off the arrow and the word at the start line, and a table of sixteen corners or more still prints on one page.
- `scripts/import_osm_kart_track.py` writes UTF-8 on Windows too, and can read a saved answer with many circuits in it instead of asking the public server for each.
- A GPS file of several laps is no longer turned away as a centreline that crosses itself, or as a circuit too long for karts. A file with no lap in it, such as a drive along the pit lane, says so and leaves the lap on screen alone.
- A swipe that starts on the map or on the chart scrolls the page on a phone. Both used to swallow it.
- The last lap, shown while an input is out of range, is readable: it was faded below the contrast that WCAG AA asks for.
- Braking points no longer go missing. The list came from the solver's raw markers, was cut to twelve events of any kind and then to ten, so Adria showed one of its nine braking zones and Baltar one of eight. The table is read off the same drive modes that colour the line, and a test holds the two equal on every circuit with two karts.
- Choosing another circuit no longer draws the previous circuit's line over it, or keeps its lap time. While a point is being moved the old line is faded and the lap is headed "Previous lap".
- The margin is kept on the finished line. The solver holds it at its own stations against a smoothed corridor, so with the 200 samples the app used, the kart hung over the drawn edge on all four real circuits, by 42 cm on Adria. The solver is unchanged; the app now asks it for enough extra margin to end up with the one the user typed, and asks the Python engine for the same.
- A kart held at its top speed is drawn on the throttle. The solver reports no throttle there, since there is no acceleration left to ask for, and the map showed the fastest part of the lap as coasting.
- Undoing back to another circuit re-frames the map, which used to stay where the other circuit had been.
- Numbers on the map are sized on screen instead of in metres, at which they were about 5 px tall, and are placed clear of the road, of each other and of the edge of the map, on a phone too.
- During the replay the chart reads out the kart's own instant. It used the nearest sample, up to 3 m away, so the bar above it gave another distance and speed.
- The link on the logo is named by the text it shows. An `aria-label` stood in for that text and left "RACING LINE LAB" out, so voice control could not reach the link by those words.
- The scheduled audit reports on both lockfiles every time. The Python audit was a later step of the same job and was skipped whenever the JavaScript one failed, which hid an advisory against certifi. Both lockfiles are refreshed past every advisory known on 2026-12-23.
- Canvas input lands under the pointer. The surface and the view box rarely share an aspect ratio, and the browser draws the view box at one uniform scale with bands on the longer side, but the pointer mapping stretched each axis across the whole surface. A point dragged near the top of Aurora Circuit on a 1280x720 desktop came to rest 14 px below the cursor on Chromium, Firefox and WebKit alike; panning lagged the hand along that axis, and a calibration span along it measured short, so the photo was scaled up by as much as that axis was stretched. None of the end-to-end specs dragged a point, so none could see it.
- Corridor width is measured across the centreline normal instead of between independently resampled boundary samples. Equal-arc sampling advances through a corner at different rates on the inner and outer edge, so pairing them by index gave a skewed chord: on a corridor 8.00 m wide everywhere the engine reported up to 11.16 m, delivered 0.2884 m of a 0.3500 m safety margin, and in tight corners the chord left the corridor entirely, so no fraction of it was safe. The five shipped circuits were reported with mean widths of 12.6–15.1 m and maxima up to 30.9 m.
- Driving markers receive the racing line's length rather than the centreline's, matching the engine. The apex spacing rule wraps with `trackLengthM - gap`, so the wrong length made that term negative for apexes straddling the start line and changed which ones survived.
- Calibrating a background image no longer resizes the track. Every centreline in the app is already in metres, and scaling one turned a 900 m circuit into 360 m; a first attempt guarded that with a flag which any point edit armed, turning a 319 m circuit into 128 m instead. Calibration now only records the scale, which is what sizes the picture.
- Track images are re-encoded after the encoder gives up pixels. The quality ladder shrank the canvas on its last iteration and then exited, so an oversized upload kept its full-size payload while reporting the smaller dimensions — a 33% scale error in every lap time traced over it, and a project saved without the background at all.
- Undo and redo survive StrictMode. Checkpoints were queued from inside a state updater, which development double-invokes, so walking back three edits took six presses.
- A result that lands after the inputs changed no longer claims to be current, and one that lands after "Restore example" no longer replaces the freshly restored result.
- `Ctrl/Cmd + A`, `C`, `V` and `H` no longer switch the canvas tool. Ctrl+A armed the add tool, and the next canvas click inserted a control point.
- `validateTrack` keeps scanning for self-intersections past the first pair of points under 1 m apart, which previously ended the scan and downgraded a crossing lap to a warning with Simulate still enabled.
- A canvas drag is keyed to the pointer that started it, so a second touch cannot hijack it, and its undo checkpoint is taken on first movement rather than on pointer-down, so a plain click no longer marks the project dirty.
- Engine validation errors reach the user: a FastAPI 422 body is a list, and only a string branch was read, so every rejection surfaced as a bare "HTTP 422". `max_accel_mps2` also rises to 50, matching its sibling ceilings, because the editor's own extremes derive 42.53 m/s².
- One transient fallback no longer disables the engine for the session; availability is re-probed rather than inferred.
- Lap times just under a minute no longer render as `0:60.00`.
- The corridor is drawn at a resolution scaled to the lap instead of a fixed 180 stations, which put up to 9.56 m between boundary points on a real circuit — wider than the track.

- The projected-gradient line search restricts the preconditioned direction to the free set before applying corridor bounds, and falls back to the unsmoothed gradient. It previously reported `no_progress` while a feasible descent step still existed, which made `path_smoothing_iterations` inert on any circuit with corners.
- Engine results are paired with the centerline station nearest to each sample instead of assuming index parity, which could draw the corridor out of phase with the returned line.
- Canvas zoom no longer scrolls the page: the wheel listener is bound with `{ passive: false }` because React registers `wheel` passively.
- Project export appends the download anchor and defers `revokeObjectURL`, which Firefox and Safari need.
- A busy local solver (HTTP 429) falls back to the browser solver instead of surfacing a transient capacity error.
- Numeric fields can be cleared and retyped instead of collapsing to `0` on the first keystroke.
- The engine health probe repeats when the window regains focus, so an engine started after page load is detected.
- Removed the artificial 160 ms delay before every simulation and an unused exported component.
- The selection ring no longer follows the kart during playback: it tracked an integer sample index, so it jumped roughly every 145 ms next to the smoothly interpolated kart marker.
- The racing line renders as one filtered group rather than one filter per colour band, so overlapping blurs no longer make the line look thick at some joins and thin at others.
- The playback toggle no longer drives other state from inside a state updater, which StrictMode ran twice.

### Security

- `nanoid` is pinned past a moderate advisory that Dependabot could not close on its own: the fixed release sits under the `legacy` dist-tag, so its resolver never reached it. The override belongs in `pnpm-workspace.yaml`, because pnpm 11 silently ignores `pnpm.overrides` in `package.json`.
- The request-size guard is covered by tests. Its streaming half could be deleted with the whole suite still green, and that half is the one that bounds a chunked request carrying no `Content-Length`.

## [0.1.0] - 2026-08-07

### Added

- Runnable MVP preview with 2D centerline editing, a uniform-width track corridor, local project import/export, and an offline browser simulation fallback.
- Deterministic Python geometry and point-mass speed-profile engine with a typed local API and explicit validation/solver states.
- Explainable lap preview with brake/coast/throttle colors, summary metrics, driving markers, and model warnings.
- Initial open-source project structure and community policies.
- Architecture, product, physics, data-format, validation, stack, and roadmap documentation.
- Cross-platform Python and web quality workflows.
- CodeQL, dependency review, Dependabot, documentation checks, and automated draft release notes.
- Versioned `.okl.json` schema, validated synthetic project, API OpenAPI contract, and local/API browser E2E coverage.
- Keyboard-operable numeric control-point editor and bounded project import.

### Changed

- Periodic C2 geometry and equal-arc resampling keep lap estimates stable across sample counts.
- Browser and Python solvers enforce a combined longitudinal/lateral friction envelope.
- Scientific API errors remain visible; browser fallback is restricted to network unavailability.
- Driving references are coalesced and limited so raw numerical chatter does not become false precision.

### Fixed

- Reject dense self-intersections, incorrect left/right boundary semantics, extreme coordinates, oversized API bodies, and incompatible project constants.
- Integrate lap time exactly from returned nodal speeds and distinguish path convergence termination reasons.
- Align UI, project schema, and API minimum sample count.

### Security

- Private vulnerability reporting guidance and a local-first telemetry privacy policy.

[Unreleased]: https://github.com/Navesz/openkartline/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Navesz/openkartline/releases/tag/v0.1.0
