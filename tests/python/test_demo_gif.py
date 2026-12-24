"""The moving pictures at the top of the README move, and do not weigh the page down."""

from __future__ import annotations

from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
WIDE = "docs/assets/openkartline-demo.gif"
PHONE = "docs/assets/openkartline-demo-phone.gif"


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


@pytest.mark.parametrize("gif", [WIDE, PHONE])
def test_demo_runs_at_twelve_frames_a_second_or_more_in_under_four_megabytes(gif: str) -> None:
    data = (ROOT / gif).read_bytes()
    delays = _delays_ms(data)
    assert len(data) < 4_000_000
    assert 5_000 < sum(delays) < 15_000
    # Of the whole film, so a slideshow with one quick stretch would not pass.
    assert len(delays) / (sum(delays) / 1000) >= 12


@pytest.mark.parametrize("readme", ["README.md", "README.pt-BR.md"])
def test_a_phone_is_given_the_picture_of_the_phone(readme: str) -> None:
    # The other one is a desktop 1440 px wide, and a phone shows it at 320.
    text = (ROOT / readme).read_text(encoding="utf-8")
    assert f'media="(max-width: 600px)" srcset="{PHONE}"' in text
    assert f'<img src="{WIDE}"' in text
