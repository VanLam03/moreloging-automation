"""Thực thi plan qua MoreLogin API + Playwright CDP."""

from __future__ import annotations

import random
import time
from typing import Any, Callable

import requests

LogFn = Callable[[str], None]


def _noop(_: str) -> None:
    pass


def start_profile(env_id: str, base_url: str = "http://127.0.0.1:40000") -> dict[str, Any]:
    resp = requests.post(
        f"{base_url}/api/env/start",
        json={"envId": env_id},
        timeout=120,
    )
    resp.raise_for_status()
    body = resp.json()
    if body.get("code") != 0:
        raise RuntimeError(body.get("msg") or f"start failed for {env_id}")
    return body["data"]


def close_profile(env_id: str, base_url: str = "http://127.0.0.1:40000") -> None:
    requests.post(
        f"{base_url}/api/env/close",
        json={"envId": env_id},
        timeout=60,
    )


def _wait_for_cdp(
    cdp_url: str,
    *,
    timeout: float = 45,
    log: LogFn = _noop,
    env_name: str = "",
) -> None:
    """Đợi Chrome CDP lắng nghe — MoreLogin đôi khi trả debugPort trước khi browser sẵn sàng."""
    deadline = time.time() + timeout
    last_err: Exception | None = None
    while time.time() < deadline:
        try:
            resp = requests.get(f"{cdp_url}/json/version", timeout=3)
            if resp.status_code == 200:
                return
        except Exception as exc:
            last_err = exc
        time.sleep(1)
    hint = f" ({last_err})" if last_err else ""
    raise RuntimeError(
        f"CDP chưa sẵn sàng tại {cdp_url}{hint}. "
        "Browser có thể đã tắt ngay sau khi mở — thử mở P-5 thủ công trong MoreLogin."
    )


def _connect_cdp(playwright: Any, cdp_url: str, *, log: LogFn, env_name: str) -> Any:
    last_exc: Exception | None = None
    for attempt in range(1, 4):
        try:
            return playwright.chromium.connect_over_cdp(cdp_url)
        except Exception as exc:
            last_exc = exc
            if attempt < 3:
                log(f"[{env_name}] CDP lỗi, thử lại {attempt}/3… ({exc})")
                time.sleep(3)
    raise last_exc or RuntimeError(f"Không kết nối được CDP: {cdp_url}")


def _close_active_tab(page: Any, *, log: LogFn, env_name: str) -> None:
    """Chỉ đóng tab đang dùng để chạy job, giữ các tab khác của profile."""
    try:
        if page.is_closed():
            return
        title = ""
        try:
            title = (page.title() or "").strip()[:60]
        except Exception:
            pass
        if title:
            log(f"[{env_name}] Đóng tab đang chạy ({title})…")
        else:
            log(f"[{env_name}] Đóng tab đang chạy…")
        page.close()
    except Exception as exc:
        log(f"[{env_name}] Không đóng được tab: {exc}")


def run_plan(
    plan: dict[str, Any],
    *,
    base_url: str = "http://127.0.0.1:40000",
    log: LogFn | None = None,
    close_after: bool = True,
    stop_check: Callable[[], bool] | None = None,
    human_mode: bool | None = None,
) -> None:
    from playwright.sync_api import sync_playwright

    log = log or _noop
    stop_check = stop_check or (lambda: False)
    env_id = plan["envId"]
    env_name = plan.get("envName", env_id)
    if human_mode is None:
        human_mode = bool(plan.get("humanMode", True))

    log(f"[{env_name}] Đang mở profile...")
    data = start_profile(env_id, base_url)
    debug_port = data["debugPort"]
    cdp_url = f"http://127.0.0.1:{debug_port}"
    mode_note = "chế độ tự nhiên" if human_mode else "chế độ cơ bản"
    log(f"[{env_name}] Đã mở, debugPort={debug_port} ({mode_note})")
    log(f"[{env_name}] Đợi CDP sẵn sàng…")

    try:
        _wait_for_cdp(cdp_url, log=log, env_name=env_name)
        with sync_playwright() as p:
            browser = _connect_cdp(p, cdp_url, log=log, env_name=env_name)
            if not browser.contexts:
                raise RuntimeError("Không có browser context sau khi start profile")
            context = browser.contexts[0]
            page = context.pages[0] if context.pages else context.new_page()

            try:
                total = len(plan["steps"])
                playback = plan.get("playback") or {}
                context_query = ""
                for i, step in enumerate(plan["steps"], 1):
                    if stop_check():
                        log(f"[{env_name}] Đã nhận yêu cầu dừng, thoát.")
                        break
                    if step.get("type") == "search" and step.get("query"):
                        context_query = step["query"]
                    desc = step.get("type")
                    if step.get("query"):
                        desc += f' "{step["query"]}"'
                    if step.get("durationSec"):
                        desc += f" (~{step['durationSec']}s)"
                    log(f"[{env_name}] Bước {i}/{total}: {desc}")
                    _run_step(
                        page,
                        step,
                        log,
                        env_name,
                        stop_check,
                        human_mode=human_mode,
                        playback=playback,
                        context_query=context_query,
                    )
            finally:
                _close_active_tab(page, log=log, env_name=env_name)
                try:
                    browser.close()
                except Exception:
                    pass
    finally:
        if close_after:
            log(f"[{env_name}] Đóng profile.")
            try:
                close_profile(env_id, base_url)
            except Exception as exc:
                log(f"[{env_name}] Lỗi khi đóng: {exc}")


def _interruptible_sleep(
    seconds: float, stop_check: Callable[[], bool]
) -> None:
    end = time.time() + seconds
    while time.time() < end:
        if stop_check():
            return
        time.sleep(min(1.0, end - time.time()))


def _watch_seconds(
    page: Any,
    watch_sec: int,
    *,
    human_mode: bool,
    stop_check: Callable[[], bool],
    log: LogFn,
    env_name: str,
    playback: dict[str, Any],
    context_query: str,
    profile_name: str,
    video_url: str,
    platform: str = "youtube",
) -> None:
    from lib.humanize import human_watch
    from lib.playback import normalize_playback, poll_skip_ads_during_sleep

    log(f"[{env_name}] Đang xem ~{watch_sec}s")
    pb = normalize_playback(playback)
    want_comments = bool(pb.get("postComment")) and (platform or "youtube").lower() == "youtube"
    if human_mode or want_comments:
        human_watch(
            page,
            watch_sec,
            stop_check=stop_check,
            log=log,
            env_name=env_name,
            playback=playback,
            context_query=context_query,
            platform=platform,
            profile_name=profile_name,
            video_url=video_url,
        )
    else:
        poll_skip_ads_during_sleep(
            page, watch_sec, playback, stop_check=stop_check, log=log, env_name=env_name
        )


def _watch_tiktok_live_until_end(
    page: Any,
    *,
    stop_check: Callable[[], bool],
    log: LogFn,
    env_name: str,
    playback: dict[str, Any],
    max_live_sec: int = 6 * 60 * 60,
) -> None:
    """Theo dõi live TikTok đến khi kết thúc (có giới hạn an toàn)."""
    from lib.playback import poll_skip_ads_during_sleep

    def live_ended() -> bool:
        try:
            return bool(
                page.evaluate(
                    """
                    () => {
                      const text = (document.body?.innerText || "").toLowerCase();
                      const marks = [
                        "live has ended",
                        "live ended",
                        "this live has ended",
                        "đã kết thúc live",
                        "buổi live đã kết thúc",
                        "phiên live đã kết thúc"
                      ];
                      return marks.some((m) => text.includes(m));
                    }
                    """
                )
            )
        except Exception:
            return False

    log(f"[{env_name}] Live TikTok: bắt đầu theo dõi đến khi kết thúc…")
    elapsed = 0.0
    while elapsed < max_live_sec:
        if stop_check():
            return
        if live_ended():
            log(f"[{env_name}] Live TikTok đã kết thúc.")
            return
        chunk = random.uniform(18, 35)
        poll_skip_ads_during_sleep(
            page, chunk, playback, stop_check=stop_check, log=log, env_name=env_name
        )
        elapsed += chunk
    log(f"[{env_name}] Đạt giới hạn an toàn {max_live_sec // 60} phút, dừng live.")


def _run_step(
    page: Any,
    step: dict[str, Any],
    log: LogFn,
    env_name: str,
    stop_check: Callable[[], bool],
    *,
    human_mode: bool = True,
    playback: dict[str, Any] | None = None,
    context_query: str = "",
) -> None:
    from lib.humanize import browse_page, human_scroll, human_type_search, hover_thumbnails
    from lib.playback import normalize_playback, try_skip_ad

    stype = step["type"]
    dur = step.get("durationSec", 10)
    pb = normalize_playback(playback)

    if stype == "home_browse":
        page.goto(step["url"], wait_until="domcontentloaded", timeout=60000)
        _dismiss_consent(page)
        if human_mode:
            browse_page(page, dur, stop_check=stop_check)
        else:
            _interruptible_sleep(dur, stop_check)
            _scroll_random(page, random.randint(2, 4))

    elif stype == "search":
        if human_mode and step.get("query"):
            human_type_search(page, step["query"], youtube_url="https://www.youtube.com")
            _dismiss_consent(page)
            browse_page(page, dur, scroll_times=random.randint(2, 3), stop_check=stop_check)
        else:
            page.goto(step["url"], wait_until="domcontentloaded", timeout=60000)
            _dismiss_consent(page)
            if human_mode:
                browse_page(page, dur, stop_check=stop_check)
            else:
                _interruptible_sleep(dur, stop_check)
                _scroll_random(page, random.randint(2, 4))

    elif stype == "results_browse":
        if step.get("url"):
            page.goto(step["url"], wait_until="domcontentloaded", timeout=60000)
        _dismiss_consent(page)
        if human_mode:
            human_scroll(page, times=step.get("scrollTimes", 3), stop_check=stop_check)
            hover_thumbnails(page)
            browse_page(page, dur, scroll_times=1, stop_check=stop_check)
        else:
            _scroll_random(page, step.get("scrollTimes", 3))
            _interruptible_sleep(dur, stop_check)

    elif stype == "watch_first":
        watch_sec = step.get("durationSec", 180)
        pick = step.get("pick", "first")  # "first" | "random"
        if not _open_first_video(page, log, env_name, pick):
            log(f"[{env_name}] Không tìm thấy video, bỏ qua bước xem.")
            return
        _ensure_playing(page, log, env_name)
        try_skip_ad(page, min_wait_sec=pb["skipAdsAfterSec"], log=log, env_name=env_name)
        _watch_seconds(
            page,
            watch_sec,
            human_mode=human_mode,
            stop_check=stop_check,
            log=log,
            env_name=env_name,
            playback=pb,
            context_query=context_query,
            profile_name=env_name,
            video_url=page.url,
            platform="youtube",
        )

    elif stype == "open_video":
        url = step.get("url")
        if not url:
            log(f"[{env_name}] Không có link video, bỏ qua.")
            return
        try:
            page.bring_to_front()
        except Exception:
            pass
        log(f"[{env_name}] Mở video: {url}")
        page.goto(url, wait_until="domcontentloaded", timeout=60000)
        _dismiss_consent(page)
        _ensure_playing(page, log, env_name)
        try_skip_ad(page, min_wait_sec=pb["skipAdsAfterSec"], log=log, env_name=env_name)
        watch_sec = step.get("durationSec", 180)
        _watch_seconds(
            page,
            watch_sec,
            human_mode=human_mode,
            stop_check=stop_check,
            log=log,
            env_name=env_name,
            playback=pb,
            context_query=context_query,
            profile_name=env_name,
            video_url=url,
            platform="youtube",
        )

    elif stype == "open_video_tiktok":
        url = step.get("url")
        if not url:
            log(f"[{env_name}] Không có link TikTok, bỏ qua.")
            return
        try:
            page.bring_to_front()
        except Exception:
            pass
        log(f"[{env_name}] Mở video TikTok: {url}")
        page.goto(url, wait_until="domcontentloaded", timeout=60000)
        _dismiss_consent(page)
        _ensure_playing(page, log, env_name)
        try_skip_ad(page, min_wait_sec=pb["skipAdsAfterSec"], log=log, env_name=env_name)
        if step.get("liveFull"):
            _watch_tiktok_live_until_end(
                page,
                stop_check=stop_check,
                log=log,
                env_name=env_name,
                playback=pb,
            )
        else:
            watch_sec = step.get("durationSec", 180)
            _watch_seconds(
                page,
                watch_sec,
                human_mode=human_mode,
                stop_check=stop_check,
                log=log,
                env_name=env_name,
                playback=pb,
                context_query=context_query,
                profile_name=env_name,
                video_url=url,
                platform="tiktok",
            )


# JS gom tất cả link video trên trang (kết quả tìm kiếm + trang chủ + đề xuất).
_COLLECT_VIDEOS_JS = r"""
() => {
  const out = [];
  const seen = new Set();
  const sel = [
    "a#video-title-link",
    "a#video-title",
    "a.yt-lockup-metadata-view-model-wiz__title",
    "ytd-video-renderer a",
    "ytd-rich-item-renderer a",
    "a[href*='/watch?v=']"
  ].join(",");
  document.querySelectorAll(sel).forEach((a) => {
    const href = a.href || "";
    if (!href.includes("/watch")) return;
    if (seen.has(href)) return;
    const r = a.getBoundingClientRect();
    const visible = r.width > 4 && r.height > 4;
    seen.add(href);
    out.push({ href, title: (a.title || a.textContent || "").trim().slice(0, 80), visible });
  });
  return out;
}
"""


def _dismiss_consent(page: Any) -> None:
    """Đóng popup đồng ý cookie nếu có (YouTube/Google)."""
    labels = ["Accept all", "Tôi đồng ý", "Chấp nhận tất cả", "Đồng ý tất cả", "I agree"]
    for label in labels:
        try:
            btn = page.get_by_role("button", name=label)
            if btn.count() > 0:
                btn.first.click(timeout=2000)
                page.wait_for_timeout(800)
                return
        except Exception:
            continue




def _open_first_video(page: Any, log: LogFn, env_name: str, pick: str = "first") -> bool:
    # 1. Đưa tab ra trước để được tính là đang xem.
    try:
        page.bring_to_front()
    except Exception:
        pass

    # 2. Đợi trang ổn định.
    try:
        page.wait_for_load_state("domcontentloaded", timeout=20000)
    except Exception:
        pass
    _dismiss_consent(page)

    # 3. Scroll vài lần để lazy-load video.
    for _ in range(2):
        try:
            page.evaluate("window.scrollBy(0, 500)")
        except Exception:
            pass
        page.wait_for_timeout(900)

    # 4. Đợi selector video xuất hiện trong DOM (tối đa ~15s).
    deadline = time.time() + 15
    videos: list[dict[str, Any]] = []
    while time.time() < deadline:
        try:
            videos = page.evaluate(_COLLECT_VIDEOS_JS) or []
        except Exception:
            videos = []
        if any(v.get("visible") for v in videos) or videos:
            break
        page.wait_for_timeout(1000)

    visible_videos = [v for v in videos if v.get("visible")] or videos
    log(f"[{env_name}] Tìm thấy {len(visible_videos)} video (URL hiện tại: {page.url}).")
    if not visible_videos:
        return False

    # 5. Chọn video: đầu tiên hoặc ngẫu nhiên trong 5 video đầu.
    if pick == "random":
        chosen = random.choice(visible_videos[:5])
    else:
        chosen = visible_videos[0]
    title = chosen.get("title") or chosen["href"]

    # 6. Thử click đúng phần tử; nếu không được thì điều hướng thẳng URL.
    if _try_click_href(page, chosen["href"]):
        log(f"[{env_name}] Đã click video: {title}")
    else:
        page.goto(chosen["href"], wait_until="domcontentloaded", timeout=60000)
        log(f"[{env_name}] Đã mở video: {title}")
    return True


def _try_click_href(page: Any, href: str) -> bool:
    import re

    m = re.search(r"[?&]v=([\w-]{6,})", href)
    vid = m.group(1) if m else None
    candidates = []
    if vid:
        candidates.append(f"a[href*='v={vid}']")
    candidates.append(f"a[href='{href}']")

    for sel in candidates:
        try:
            loc = page.locator(sel).first
            loc.wait_for(state="visible", timeout=3000)
            loc.scroll_into_view_if_needed(timeout=2000)
            loc.click(timeout=3000)
            return True
        except Exception:
            continue
    return False


def _ensure_playing(page: Any, log: LogFn, env_name: str) -> None:
    """Đợi player rồi ép phát."""
    try:
        page.wait_for_selector("video", timeout=15000)
    except Exception:
        log(f"[{env_name}] Chưa thấy player, vẫn tiếp tục giữ tab.")
        return
    page.wait_for_timeout(1500)
    try:
        page.bring_to_front()
    except Exception:
        pass
    try:
        state = page.evaluate(
            """
            () => {
              const v = document.querySelector('video');
              if (!v) return 'no-video';
              const p = v.play();
              if (p && p.catch) p.catch(() => {});
              return v.paused ? 'paused' : 'playing';
            }
            """
        )
        if state == "paused":
            # Thử bấm nút play của YouTube.
            try:
                page.locator("button.ytp-play-button").first.click(timeout=2000)
            except Exception:
                pass
        log(f"[{env_name}] Trạng thái player: {state}")
    except Exception:
        pass


def _scroll_random(page: Any, times: int) -> None:
    for _ in range(times):
        delta = random.randint(400, 900)
        page.evaluate(f"window.scrollBy(0, {delta})")
        time.sleep(random.uniform(0.8, 1.6))
