"""Cài đặt xem video: bỏ qua quảng cáo."""

from __future__ import annotations

import time
from typing import Any, Callable

LogFn = Callable[[str], None]

DEFAULT_PLAYBACK: dict[str, Any] = {
    "skipAds": True,
    "skipAdsAfterSec": 5,
    "skipAdsPollSec": 2,
    "postComment": True,
    "commentChance": 0.65,
}

_SKIP_SELECTORS = (
    "button.ytp-ad-skip-button",
    "button.ytp-skip-ad-button",
    ".ytp-ad-skip-button-modern",
    ".ytp-skip-ad-button",
)

_SKIP_LABELS = (
    "Skip",
    "Bỏ qua",
    "跳过",
)


def normalize_playback(raw: dict[str, Any] | None) -> dict[str, Any]:
    out = dict(DEFAULT_PLAYBACK)
    if not raw:
        return out
    for key in DEFAULT_PLAYBACK:
        if key in raw:
            out[key] = raw[key]
    out["skipAds"] = bool(out.get("skipAds", True))
    out["skipAdsAfterSec"] = max(0, int(out.get("skipAdsAfterSec", 5) or 5))
    out["skipAdsPollSec"] = max(1, int(out.get("skipAdsPollSec", 2) or 2))
    out["postComment"] = bool(out.get("postComment", False))
    out["commentChance"] = min(1.0, max(0.0, float(out.get("commentChance", 0.65) or 0.65)))
    return out


def _ad_is_showing(page: Any) -> bool:
    try:
        return bool(
            page.evaluate(
                """
                () => {
                  const p = document.querySelector('.html5-video-player');
                  if (p && p.classList.contains('ad-showing')) return true;
                  if (document.querySelector('.ytp-ad-player-overlay, .ytp-ad-module')) return true;
                  return false;
                }
                """
            )
        )
    except Exception:
        return False


def try_skip_ad(
    page: Any,
    *,
    min_wait_sec: int = 5,
    log: LogFn | None = None,
    env_name: str = "",
) -> bool:
    """Bấm bỏ qua quảng cáo nếu nút đã hiện và đủ thời gian chờ."""
    if not _ad_is_showing(page):
        return False

    for sel in _SKIP_SELECTORS:
        try:
            btn = page.locator(sel).first
            if btn.count() == 0:
                continue
            btn.wait_for(state="visible", timeout=1500)
            # YouTube thường enable skip sau ~5s — đợi thêm chút.
            time.sleep(min_wait_sec)
            if btn.is_enabled():
                btn.click(timeout=2000)
                if log:
                    log(f"[{env_name}] Đã bỏ qua quảng cáo")
                time.sleep(0.8)
                return True
        except Exception:
            continue

    for label in _SKIP_LABELS:
        try:
            btn = page.get_by_role("button", name=label)
            if btn.count() > 0:
                time.sleep(min_wait_sec)
                btn.first.click(timeout=2000)
                if log:
                    log(f"[{env_name}] Đã bỏ qua quảng cáo ({label})")
                time.sleep(0.8)
                return True
        except Exception:
            continue
    return False


def poll_skip_ads_during_sleep(
    page: Any,
    seconds: float,
    playback: dict[str, Any],
    *,
    stop_check: Callable[[], bool] | None = None,
    log: LogFn | None = None,
    env_name: str = "",
) -> None:
    """Ngủ theo chunk, mỗi chunk kiểm tra quảng cáo."""
    if not playback.get("skipAds"):
        end = time.time() + seconds
        while time.time() < end:
            if stop_check and stop_check():
                return
            time.sleep(min(1.0, end - time.time()))
        return

    poll = playback.get("skipAdsPollSec", 2)
    min_wait = playback.get("skipAdsAfterSec", 5)
    end = time.time() + seconds
    while time.time() < end:
        if stop_check and stop_check():
            return
        try_skip_ad(page, min_wait_sec=min_wait, log=log, env_name=env_name)
        time.sleep(min(poll, max(0.1, end - time.time())))
