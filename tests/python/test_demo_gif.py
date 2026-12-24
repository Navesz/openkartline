"""The moving picture at the top of the README moves, and does not weigh the page down."""

from __future__ import annotations

from pathlib import Path

GIF = Path(__file__).resolve().parents[2] / "docs" / "assets" / "openkartline-demo.gif"


def _skip_blocks(data: bytes, at: int) -> int:
    while data[at]:
        at += data[at] + 1
    return at + 1


def _delays_ms(data: bytes) -> list[int]:
    """How long each frame stays, read off the file: no imaging library is a dependency."""
    assert data[:6] == b"GIF89a"
    at = 13 + (3 << ((data[10] & 7) + 1) if data[10] & 0x80 else 0)
    delays: list[int] = []
    delay = 0
    while data[at] != 0x3B:
        if data[at] == 0x21:
            if data[at + 1] == 0xF9:
                delay = int.from_bytes(data[at + 4 : at + 6], "little") * 10
            at = _skip_blocks(data, at + 2)
        else:
            assert data[at] == 0x2C, "neither an extension nor a picture"
            flags = data[at + 9]
            at += 10 + (3 << ((flags & 7) + 1) if flags & 0x80 else 0)
            at = _skip_blocks(data, at + 1)
            delays.append(delay)
    return delays


def test_demo_runs_at_twelve_frames_a_second_or_more_in_under_four_megabytes() -> None:
    data = GIF.read_bytes()
    delays = _delays_ms(data)
    assert len(data) < 4_000_000
    assert 5_000 < sum(delays) < 15_000
    # Of the whole film, so a slideshow with one quick stretch would not pass.
    assert len(delays) / (sum(delays) / 1000) >= 12
