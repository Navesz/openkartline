"""The OpenStreetMap importer, on saved responses and never on the network."""

from __future__ import annotations

import importlib.util
import json
import math
from pathlib import Path
from types import ModuleType

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _load_importer() -> ModuleType:
    path = ROOT / "scripts" / "import_osm_kart_track.py"
    spec = importlib.util.spec_from_file_location("import_osm_kart_track", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


importer = _load_importer()


def _circle(way_id: int, radius_m: float, *, closed: bool = True) -> dict[str, object]:
    """A made-up way: a circle of 72 nodes, drawn counterclockwise."""
    degree_m = math.radians(1) * importer.EARTH_RADIUS_M
    geometry = [
        {
            "lat": radius_m * math.sin(math.tau * i / 72) / degree_m,
            "lon": radius_m * math.cos(math.tau * i / 72) / degree_m,
        }
        for i in range(72)
    ]
    nodes = list(range(1, 73))
    if closed:
        geometry.append(geometry[0])
        nodes.append(nodes[0])
    return {
        "type": "way",
        "id": way_id,
        "version": 3,
        "nodes": nodes,
        "geometry": geometry,
        "tags": {"sport": "karting"},
    }


@pytest.fixture
def saved(tmp_path: Path) -> Path:
    path = tmp_path / "ways.json"
    ways = [_circle(11, 100.0), _circle(22, 150.0), _circle(33, 120.0, closed=False)]
    path.write_text(json.dumps({"elements": ways}), encoding="utf-8")
    return path


def _run(saved: Path, output: Path, way_id: int, *extra: str) -> dict[str, object]:
    arguments = ["--way-id", str(way_id), "--name", "Kartódromo Ø", "--output", str(output)]
    assert importer.main([*arguments, "--from-file", str(saved), *extra]) == 0
    project = json.loads(output.read_text(encoding="utf-8"))
    assert isinstance(project, dict)
    return project


def test_reads_one_way_out_of_a_saved_answer_and_asks_no_server(
    saved: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def no_network(*_args: object, **_kwargs: object) -> None:
        raise AssertionError("the importer went to the network")

    monkeypatch.setattr(importer.urllib.request, "urlopen", no_network)
    project = _run(saved, tmp_path / "out" / "circle.okl.json", 22)
    report = json.loads(capsys.readouterr().out)
    assert report["way_id"] == 22
    assert report["source_length_m"] == pytest.approx(math.tau * 150, rel=0.002)
    assert project["track"]["attribution"] == "© OpenStreetMap contributors · ODbL 1.0"
    assert project["track"]["direction"] == "counterclockwise"


def test_writes_the_same_bytes_on_every_system(saved: Path, tmp_path: Path) -> None:
    # On Windows the default encoding is cp1252 and "\n" becomes "\r\n", so a
    # name with an accent came out as a file no other tool could read.
    output = tmp_path / "circle.okl.json"
    _run(saved, output, 11)
    content = output.read_bytes()
    assert "Kartódromo Ø".encode() in content
    assert b"\r" not in content
    assert content.endswith(b"}\n")


def test_takes_the_direction_it_is_told_over_the_order_of_the_nodes(
    saved: Path, tmp_path: Path
) -> None:
    project = _run(saved, tmp_path / "circle.okl.json", 11, "--direction", "clockwise")
    assert project["track"]["direction"] == "clockwise"


def test_refuses_a_way_that_is_open_or_not_in_the_file(saved: Path, tmp_path: Path) -> None:
    output = tmp_path / "circle.okl.json"
    with pytest.raises(SystemExit, match="not a closed ring"):
        _run(saved, output, 33)
    with pytest.raises(SystemExit, match="returned no elements"):
        _run(saved, output, 44)
    assert not output.exists()
