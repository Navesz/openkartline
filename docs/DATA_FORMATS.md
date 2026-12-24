# Data formats

OpenKartLine has three deliberately separate contract families:

1. `.okl.json` stores the editable local user project.
2. A lap link carries a track, a kart and a margin in an address.
3. API request/result models describe explicit boundaries and scientific output.

Do not send a project file directly to `/v1/simulations`; the web adapter validates it and derives an API request.

## Project format 0.2.0

The current schema is [okl-project-0.2.0.schema.json](../packages/schemas/okl-project-0.2.0.schema.json), with a redistributable example at [circuito-aurora.okl.json](../examples/tracks/circuito-aurora.okl.json). TypeScript representation and runtime checks live beside the web reader/writer. The previous [0.1.0 schema](../packages/schemas/okl-project-0.1.0.schema.json) remains valid for reading: the web importer accepts both versions and the writer always emits `0.2.0`.

```json
{
  "schema_version": "0.2.0",
  "project": {
    "name": "Synthetic oval",
    "created_at": "2026-08-06T00:00:00.000Z",
    "updated_at": "2026-08-06T00:00:00.000Z"
  },
  "track": {
    "coordinate_system": "local_cartesian_m",
    "direction": "clockwise",
    "width_m": 8.0,
    "raw_centerline": [[0.0, 0.0], [20.0, 0.0], [20.0, 10.0], [0.0, 10.0]],
    "background": {
      "image_data_url": "data:image/jpeg;base64,...",
      "image_width_px": 1280,
      "image_height_px": 720,
      "scale_m_per_px": 0.42
    }
  },
  "kart": {
    "model": "point_mass_v1",
    "total_mass_kg": 190.0,
    "parameters": {
      "power_hp": 13.0,
      "kart_mass_kg": 115.0,
      "driver_mass_kg": 75.0,
      "top_speed_kph": 82.0,
      "grip_coefficient": 1.05,
      "brake_decel_mps2": 7.5
    }
  },
  "simulation": {
    "solver": "speed_profile_v1",
    "settings": { "sample_count": 200 },
    "safety_margin_m": 0.55
  }
}
```

The centerline contains distinct points and closes implicitly. `width_m` is the uniform total usable width. `track.background` is optional editor chrome: a re-encoded JPEG/PNG data URL plus its pixel size and the metres-per-pixel scale set by the two-click calibration tool. Simulation is blocked while a background is present without `scale_m_per_px`, because pixel units would produce a plausible but wrong lap time. When the embedded image alone would push the project past the 1 MiB budget, the writer omits `image_data_url`, keeps the geometry and calibration, and surfaces a warning.

`simulation.settings.sample_count` records how many stations the saved lap was solved with. The web app writes and validates it, and does not solve with it on opening: it places stations by distance along the track, because a count that nobody can see would change the lap time for no visible reason.

Project timestamps describe the file record; they do not affect simulation. The reader rejects unsupported versions, excessive file/point sizes, non-finite or out-of-range values, and unsafe solver settings.

`0.2.0` is an alpha contract. Readers reject incompatible versions with an actionable message. Unknown-field preservation and automated migrations are future work and must land before any stable-format promise.

## Lap links

A lap link is the address of the app followed by `#` and `name=value` pairs, encoded as in a query string. The reader and the writer are in `apps/web/src/services/lapLink.ts`, and [ADR 0006](adr/0006-a-shared-lap-lives-in-the-address.md) records why the format is what it is.

A circuit from the app's list goes by name, and can be typed by hand:

```text
https://navesz.github.io/openkartline/#track=adria&kart=senior
https://navesz.github.io/openkartline/#track=le-mans&driver=82
```

Any other track carries its points:

```text
https://navesz.github.io/openkartline/#check=1k2j3h&line=5_CA…&name=Our+track&turns=ccw&width=8&driver=81.5
```

| Name | Value | When it is left out |
| --- | --- | --- |
| `track` | The name of a file in [examples/tracks](../examples/tracks/README.md) without its extension, such as `genk` or `volta-redonda`; or `aurora`, `oval` or `hairpin` | `le-mans`, unless there are points |
| `line` | The points in centimetres. Each coordinate is the step from the point before, as a base64 variable-length quantity like the ones in source maps, with `-` and `_` for the last two digits | The track goes by name, or in `points` |
| `points` | The points as little-endian 64-bit floats, x then y, in base64 with the same two digits. For tracks that have finer decimals than a centimetre, so that the lap time comes out the same | The track goes by name, or in `line` |
| `name`, `turns`, `width` | Track name, `cw` or `ccw`, metres | What the named circuit has |
| `credit` | Licence credit. Ignored on a circuit that comes with one | There is none, or the named circuit has its own |
| `kart` | `rental-indoor`, `rental-outdoor`, `cadete`, `junior`, `senior`, `shifter` or `superkart` | The app's own default kart |
| `power`, `chassis`, `driver`, `top`, `grip`, `brake` | hp, kg, kg, km/h, friction coefficient, m/s² | What the class has, or the default kart |
| `margin` | Metres between the kart and the edge | 0.15 |
| `check` | FNV-1a, 32 bits, base 36, over every other pair above as `name=value;` in the order they come. The app writes it first | The link has only `track` and `kart`, or somebody typed it. `line` and `points` need it |

What the reader promises:

- The values go through the `.okl.json` reader, so a link is held to the same limits as a project file. A link has no photo, date, or time.
- A link with a wrong `check` is refused, and so is one with points and no `check`. A messenger that cuts an address short would otherwise deliver another track, or the same one with other figures.
- More than 16,384 characters are refused before anything is decoded. The app writes about 700 for a lap of 120 points.
- A circuit whose shape cannot be fetched is not opened, and the app says to try the link again. The shapes come in one file, a moment after the app.
- Names it does not know are ignored, as long as one of its own is there. A fragment with none of them is not a lap link.
- A name stands for the circuit or class as the app has it on the day the link is opened. If its shape is corrected later, the lap follows.

## API contract 1.0

Pydantic models in `engine/openkartline_engine/schemas.py` are authoritative. FastAPI publishes their JSON Schema through `GET /openapi.json`, and interactive documentation through `GET /docs`.

A simulation request contains:

- a closed metric track with explicit travel-left and travel-right boundaries;
- a point-mass kart with total mass, power, top speed, acceleration, braking, lateral grip, and drivetrain efficiency;
- sample count, safety margin, smoothing iterations, and friction exponent.

A successful result contains:

- schema and engine versions;
- structured solver state and runtime/constraint diagnostics;
- validation findings and modeling assumptions;
- path-optimization diagnostics;
- lap summary;
- distance-indexed position, heading, curvature, speed, time, acceleration, controls, and friction-use samples;
- reproducible driving-reference markers.

`invalid_input` and `numerical_failure` use the same envelope but do not include successful numeric arrays.

## Units and compatibility

Engine fields use SI units and include unit suffixes such as `_m`, `_mps`, `_kg`, or `_rad`. `power_hp` is the explicit exception and is converted internally. Changing a field's physical meaning requires a new schema version and an ADR.

- Patch versions may clarify behavior or add optional fields without changing meaning.
- Minor versions may add compatible fields and require a reversible migration.
- Major versions may change structure or semantics.
- Golden examples remain deterministic and redistributable.

## GPS files

The web app reads track points from GPX (`<trkpt>`, with its `<time>` when there is one) and from CSV. The file is only read: what is kept is one centerline in local metres, to the centimetre.

A CSV needs a line of column names within its first 60 lines, with `lat` and `lon` (or `latitude` and `longitude`) among them, in any order. A column called `time`, `timestamp` or `elapsed time` times the laps: seconds, milliseconds when its name says `ms`, a clock such as `14:03:21.5`, or whole dates. Commas, semicolons and tabs separate; a decimal comma is read as one; units in brackets, a line of units and rows without a position are passed over. Without names, the first two columns have to be latitude and longitude.

- **A whole session** is cut into laps at a line across a straight, wherever the trace repeats itself (`apps/web/src/domain/sessionLaps.ts`). The jitter of a fast logger is taken out first. The track goes down the middle of the laps, leaving out any that took 20% longer than the best, with a point every 10 m. The best lap is timed line to line by the file's own clock. Where the app cuts is not where the start line is painted, and the braking table says so.
- **A single lap cut by hand** is taken whole and reduced to the fewest points within 1.5 m of the trace.
- **A file with no lap in it** is refused with the reason: too short, never closes, never goes round, too long with no repeat, several laps that could not be told apart, or laps whose path crosses over itself.

The path driven stands in for the middle of the track, which it is not: a driver uses the width, so the track comes out with corners more open than they are. All that is known about the size of that comes from simulated sessions, five laps from pits to pits on the 28 listed circuits, at 1, 5, 10 and 25 points a second, three times each, with half a metre of error on every point:

| 336 simulated sessions | least | middle | most |
| --- | ---: | ---: | ---: |
| How much quicker the estimate is than a driver who keeps the estimate's own pace | -0.1 s | 3.2 s | 6.8 s |
| Best lap, against the true one | -0.18 s | -0.06 s | 0.00 s |
| Length of the track, against the true one | -3.0% | -0.6% | -0.1% |

That is why the app shows the driven lap and the estimate without a verdict on the difference. No real session has been measured. Public fixtures may contain only synthetic or explicitly licensed data. Speed, heart rate and other channels are ignored, and a telemetry format that keeps them is future work.
