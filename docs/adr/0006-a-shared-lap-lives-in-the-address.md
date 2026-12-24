# ADR 0006: A shared lap lives in the address

- Status: Accepted
- Date: 2026-12-24

## Context

A lap could be passed on only as a `.okl.json` file. Karters talk in messaging groups, where a file has to be downloaded, found and imported, and on a phone most people stop at the first step.

[ADR 0003](0003-local-first-project-files.md) keeps projects local, and [the privacy principles](../PRIVACY.md) require a new review for hosted sharing. The public demo is a static page: there is no server to keep a lap on, and running one would mean accounts, retention and abuse handling.

The solver stops at an iteration limit ([ADR 0005](0005-parity-constrains-the-solver.md)), so two people see the same lap time only if they solve the same numbers.

## Decision

Put the lap in the fragment of the address, the part after `#`, which browsers do not send.

- **Readable pairs, one format.** A listed circuit goes by name, `#track=adria&kart=senior`, short enough to say aloud. Another track differs only in carrying its points instead of a name.
- **Points exact, not nearly.** Coordinates to the centimetre are written as steps in a base64 variable-length code. Anything finer is written as the 64-bit numbers themselves. Tracks imported from GPS or drawn by hand are kept to the centimetre from the start, so nearly every link takes the short form.
- **One reader.** Whatever a link says is turned into a project and read by the `.okl.json` reader. There is no second set of limits to keep in step.
- **A check on every link nobody would type.** A shortened address is still a valid one, and would open as another track, or as the same one with another driver. The check covers everything but the names of a circuit and a class, and goes first, so that a link cut short still has it. A link typed by hand needs none.
- **Names only, unless asked.** The app keeps the address in step with the circuit and class picked from its lists. It never writes there what was typed, drawn or imported, because an address goes into the browser's history. Once the lap on screen is not the one in the address, the address is cleared.

## Consequences

- Sharing works on a static host, offline copies included, with nothing to operate.
- A link cannot be taken back or corrected. Whoever has it has the lap.
- The names of circuits, classes and pairs in [DATA_FORMATS.md](../DATA_FORMATS.md) are a public contract. Renaming one breaks links people already sent, so an old name has to keep working.
- A link gives the same inputs, not a stored result. If the solver, a circuit, or a class changes, an old link shows the new lap.
- Every link shows the same preview card, since the crawlers that draw them do not see the fragment either.

## Alternatives considered

- **The project JSON, deflated and in base64.** One format fewer, but about twice as long for a GPS lap, unreadable for a listed circuit, and only available through an asynchronous browser API. The page would draw the default lap first or wait, and a small link could inflate to any size.
- **The query string.** It would reach the host's logs with the driver's figures in it.
- **A service that stores laps behind a short code.** It needs an operator, a retention policy and a privacy notice, for a file of 700 characters.
- **Rounding every link to the centimetre.** Simpler, and wrong for a project file with finer coordinates: the lap time could differ between the two ends.
