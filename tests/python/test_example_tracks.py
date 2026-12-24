"""Every shipped circuit has its source written down, and the page about them is true."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
TRACKS = ROOT / "examples" / "tracks"
APP = "https://navesz.github.io/openkartline/"
SOURCES: dict[str, dict[str, Any]] = json.loads(
    (TRACKS / "sources.json").read_text(encoding="utf-8")
)
SYNTHETIC = {"circuito-aurora"}


def _project(slug: str) -> dict[str, Any]:
    project = json.loads((TRACKS / f"{slug}.okl.json").read_text(encoding="utf-8"))
    assert isinstance(project, dict)
    return project


def _length_m(slug: str) -> float:
    points = _project(slug)["track"]["raw_centerline"]
    return sum(math.dist(point, points[index - 1]) for index, point in enumerate(points))


def table_row(slug: str) -> str:
    """The line about a circuit in examples/tracks/README.md."""
    project, source = _project(slug), SOURCES[slug]
    length = _length_m(slug)
    published = source["published_length_m"]
    return " | ".join(
        [
            f"| [{project['project']['name']}]({APP}#track={slug})",
            f"{source['way']}, version {source['way_version']}",
            f"{length:,.0f} m, {len(project['track']['raw_centerline'])} points",
            f"{published:,} m, {source['published_by']}",
            f"{(length / published - 1) * 100:+.1f}%",
            f"{project['track']['direction']}: {source['direction_from']} |",
        ]
    )


def test_every_circuit_file_has_a_source_and_every_source_a_file() -> None:
    files = {path.name.removesuffix(".okl.json") for path in TRACKS.glob("*.okl.json")}
    assert files - SYNTHETIC == set(SOURCES)
    ways = [source["way"] for source in SOURCES.values()]
    assert len(ways) == len(set(ways))


@pytest.mark.parametrize("slug", sorted(SOURCES))
def test_circuit_carries_its_credit_and_its_line_in_the_readme(slug: str) -> None:
    project, source = _project(slug), SOURCES[slug]
    assert project["track"]["attribution"] == "© OpenStreetMap contributors · ODbL 1.0"
    points = project["track"]["raw_centerline"]
    assert points[0] != points[-1], "the lap is closed by the app, not by a repeated point"
    assert source["published_at"].startswith("https://")

    readme = (TRACKS / "README.md").read_text(encoding="utf-8")
    row = table_row(slug)
    assert row in readme.splitlines(), f"examples/tracks/README.md needs this line:\n{row}"
    if abs(_length_m(slug) / source["published_length_m"] - 1) > 0.05:
        assert source["note"] in readme, "a length that is off by more than 5% needs its reason"


@pytest.mark.parametrize("name", ["README.md", "README.pt-BR.md"])
def test_front_page_links_every_circuit_and_no_other(name: str) -> None:
    text = (ROOT / name).read_text(encoding="utf-8")
    linked = re.findall(re.escape(APP) + r"#track=([a-z-]+)", text)
    assert sorted(linked) == sorted(SOURCES)
    assert f"{len(SOURCES)} " in text, "the page says how many there are"
