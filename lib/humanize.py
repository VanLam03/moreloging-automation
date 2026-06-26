"""Hành vi lướt YouTube giống người thật — dùng khi humanMode bật."""

from __future__ import annotations

import random
import time
from typing import Any, Callable
from urllib.parse import quote_plus

StopFn = Callable[[], bool]


def _sleep(seconds: float, stop_check: StopFn | None) -> None:
    end = time.time() + seconds
    while time.time() < end:
        if stop_check and stop_check():
            return
        time.sleep(min(0.5, end - time.time()))


def mouse_wander(page: Any) -> None:
    try:
        size = page.viewport_size or {"width": 1280, "height": 720}
        w, h = size["width"], size["height"]
        for _ in range(random.randint(1, 3)):
            x = random.randint(40, max(60, w - 40))
            y = random.randint(60, max(80, h - 40))
            page.mouse.move(x, y, steps=random.randint(6, 18))
            time.sleep(random.uniform(0.08, 0.35))
    except Exception:
        pass


def human_scroll(
    page: Any,
    *,
    times: int | None = None,
    stop_check: StopFn | None = None,
) -> None:
    count = times or random.randint(3, 6)
    for _ in range(count):
        if stop_check and stop_check():
            return
        direction = -1 if random.random() < 0.18 else 1
        delta = direction * random.randint(200, 750)
        chunks = random.randint(2, 5)
        step = delta // chunks
        for _ in range(chunks):
            try:
                page.evaluate(f"window.scrollBy(0, {step})")
            except Exception:
                pass
            time.sleep(random.uniform(0.04, 0.14))
        _sleep(random.uniform(0.9, 2.6), stop_check)
        if random.random() < 0.4:
            mouse_wander(page)


def hover_thumbnails(page: Any, *, count: int | None = None) -> None:
    n = count or random.randint(1, 3)
    js = r"""
    () => {
      const sel = [
        "a#video-title",
        "a#video-title-link",
        "ytd-video-renderer a[href*='/watch']",
        "ytd-rich-item-renderer a[href*='/watch']"
      ].join(",");
      const seen = new Set();
      const out = [];
      document.querySelectorAll(sel).forEach((a) => {
        const href = a.href || "";
        if (!href.includes("/watch") || seen.has(href)) return;
        const r = a.getBoundingClientRect();
        if (r.width < 20 || r.height < 10 || r.top < 0 || r.top > window.innerHeight) return;
        seen.add(href);
        out.push(href);
      });
      return out.slice(0, 14);
    }
    """
    try:
        hrefs = page.evaluate(js) or []
        if not hrefs:
            return
        for href in random.sample(hrefs, min(n, len(hrefs))):
            try:
                page.locator(f"a[href='{href}']").first.hover(timeout=2500)
                _sleep(random.uniform(0.7, 2.0), None)
            except Exception:
                continue
    except Exception:
        pass


def human_type_search(page: Any, query: str, *, youtube_url: str) -> None:
    """Gõ từ khóa vào ô tìm kiếm thay vì mở URL kết quả trực tiếp."""
    page.goto(youtube_url, wait_until="domcontentloaded", timeout=60000)
    _sleep(random.uniform(1.0, 2.2), None)

    selectors = [
        "input#search",
        "ytd-searchbox input",
        "input[name='search_query']",
    ]
    box = None
    for sel in selectors:
        try:
            loc = page.locator(sel).first
            loc.wait_for(state="visible", timeout=4000)
            box = loc
            break
        except Exception:
            continue
    if not box:
        page.goto(
            f"{youtube_url}/results?search_query={quote_plus(query)}",
            wait_until="domcontentloaded",
            timeout=60000,
        )
        return

    box.click(timeout=3000)
    _sleep(random.uniform(0.2, 0.6), None)
    try:
        box.fill("")
    except Exception:
        pass
    for ch in query:
        box.type(ch, delay=random.randint(55, 190))
        if ch == " " and random.random() < 0.12:
            _sleep(random.uniform(0.15, 0.45), None)
    _sleep(random.uniform(0.4, 1.0), None)
    page.keyboard.press("Enter")
    try:
        page.wait_for_load_state("domcontentloaded", timeout=30000)
    except Exception:
        pass
    _sleep(random.uniform(0.8, 1.8), None)


def _toggle_player(page: Any) -> None:
    try:
        page.locator("button.ytp-play-button").first.click(timeout=2000)
    except Exception:
        try:
            page.locator("video").first.click(timeout=2000)
        except Exception:
            pass


def _scroll_to_comments(page: Any) -> None:
    try:
        page.evaluate(
            """
            () => {
              const t = document.querySelector('#comments, ytd-comments#comments');
              if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
              else window.scrollBy(0, window.innerHeight * 0.85);
            }
            """
        )
    except Exception:
        pass



def browse_page(
    page: Any,
    seconds: int,
    *,
    scroll_times: int | None = None,
    stop_check: StopFn | None = None,
) -> None:
    """Lướt trang trong khoảng thời gian — scroll + hover xen kẽ."""
    end = time.time() + seconds
    while time.time() < end:
        if stop_check and stop_check():
            return
        human_scroll(page, times=scroll_times or random.randint(1, 2), stop_check=stop_check)
        if random.random() < 0.55:
            hover_thumbnails(page)
        _sleep(random.uniform(0.5, 1.5), stop_check)
