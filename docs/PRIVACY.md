# Privacy

OpenKartLine is designed to work locally without an account. Track projects and telemetry can still contain sensitive information, including precise locations, timestamps, schedules, device identifiers, and driving behavior.

## Product principles

- No telemetry or project upload occurs without an explicit user action.
- Local files remain the source of truth for the initial product.
- Importers preserve provenance and expose what will be exported.
- Logs avoid raw coordinates, filenames containing personal data, and complete imported records by default.
- Analytics and crash reporting are opt-in if they are ever introduced.
- Hosted sharing, accounts, or synchronization require a new privacy review and ADR.

## Links to a lap

"Copy link" (on a phone, "Share") puts the lap in the part of the address after the `#`. A browser does not send that part to any server, so opening a link tells GitHub Pages, or whoever hosts the app, that the page was opened and nothing about the lap. The app itself sends nothing either: a browser test opens a copied link and checks that no request carries the track.

- **In the link:** the shape of the track in metres, its name, width, direction and credit line, the kart and driver figures, and the margin. A circuit from the app's own list goes by name instead of by shape.
- **Not in the link:** the background photo, where on Earth the track is, the driven lap time, and any date or time.
- **Who can read it:** everyone who has the link. It stays in the chat it was pasted into and in the browser history of whoever opened it, and it cannot be taken back. A name or a body weight typed into the app is in it, so look before sending.

The app writes only the names of a listed circuit and kart class into the address by itself. Anything typed, drawn, or imported stays out of it until you copy the link.

## What stays on the device

The lap on screen is kept in the tab's own storage (`sessionStorage`), so that a reload, or a phone that drops the tab to save memory, does not lose it. That covers the track, the photo behind it, the kart and driver figures, and the best lap out of a GPS file. It never leaves the browser and is gone when the tab is closed; "Restore example" removes it sooner. Only the chosen language is kept for longer. To keep a lap, save the project file.

## GPS files

A GPS file is read in the browser and is not uploaded. The app keeps the shape of the track that the laps in it make, in metres from the middle of the track, and the best lap time. The positions on Earth, the dates and the single laps are dropped once the file is read. The file's name becomes the name of the track: change it before saving or sharing if it says more than you want.

## User responsibilities

Review projects before sharing. Remove unnecessary timestamps and metadata, confirm track imagery rights, and obtain consent from anyone whose information is represented. Public bug reports should use synthetic fixtures.

Deleting a local project removes only copies controlled by the user; exported files, backups, forks, issue attachments, or recipient copies may remain.

## Contributor responsibilities

Do not commit real telemetry or imagery without a documented lawful basis, redistribution permission, minimization review, and provenance record. Avoid fixtures that reveal a person's routine even when direct identifiers have been removed. Treat location histories as potentially re-identifiable.

## Future network features

Any hosted feature must document the operator, data categories, purpose, retention, deletion, access controls, subprocessors, cross-border processing, incident process, and applicable user rights before collection begins. This repository policy is not a substitute for a deployment-specific privacy notice.

Report accidental exposure using [SECURITY.md](../SECURITY.md).
