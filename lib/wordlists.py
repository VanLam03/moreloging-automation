"""Đọc danh sách từ khóa / link video từ data/."""

from __future__ import annotations

from pathlib import Path

from lib.paths import KEYWORDS_PATH, TIKTOK_LINKS_PATH, VIDEO_LINKS_PATH, CHANNELS_PATH


def read_lines(path: Path) -> list[str]:
    """Đọc các dòng hợp lệ (bỏ trống và dòng #)."""
    if not path.exists():
        return []
    out: list[str] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            out.append(line)
    return out


def read_keywords() -> list[str]:
    return read_lines(KEYWORDS_PATH)


def read_video_links() -> list[str]:
    return read_lines(VIDEO_LINKS_PATH)


def read_tiktok_links() -> list[str]:
    return read_lines(TIKTOK_LINKS_PATH)


def read_channels() -> list[str]:
    return read_lines(CHANNELS_PATH)
