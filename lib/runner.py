"""Thực thi plan qua MoreLogin API + Playwright CDP."""

from __future__ import annotations

import random
import threading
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


_used_comments_lock = threading.Lock()

def _get_and_mark_unused_comment(
    platform: str,
    channel_id: str,
    comments_pool: list[str],
    log: LogFn,
    env_name: str,
) -> str | None:
    import json
    from lib.paths import STATE_DIR
    used_comments_path = STATE_DIR / "used_comments.json"
    
    if not comments_pool:
        return None
        
    with _used_comments_lock:
        used_set = set()
        if used_comments_path.exists():
            try:
                data = json.loads(used_comments_path.read_text(encoding="utf-8"))
                if isinstance(data, list):
                    used_set = set(data)
            except Exception as e:
                log(f"[{env_name}] Lỗi đọc used_comments.json: {e}")
        
        unused = []
        for c in comments_pool:
            key = f"{platform}::{channel_id}::{c}"
            if key not in used_set:
                unused.append((c, key))
                
        if not unused:
            log(f"[{env_name}] Tất cả bình luận cho kênh này đã được sử dụng. Chọn ngẫu nhiên một cái từ bể.")
            return random.choice(comments_pool)
            
        chosen_comment, chosen_key = random.choice(unused)
        used_set.add(chosen_key)
        
        try:
            STATE_DIR.mkdir(parents=True, exist_ok=True)
            used_comments_path.write_text(
                json.dumps(list(used_set), ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
        except Exception as e:
            log(f"[{env_name}] Lỗi ghi used_comments.json: {e}")
            
        return chosen_comment


def _execute_sub_action(
    page: Any,
    action_type: str,
    platform: str,
    step: dict[str, Any],
    log: LogFn,
    env_name: str,
) -> None:
    from lib.comments import post_youtube_comment, post_tiktok_comment
    
    if action_type == "like_follow":
        if platform == "youtube":
            log(f"[{env_name}] Tiến hành thích video YouTube...")
            _like_youtube_video(page, log, env_name)
            page.wait_for_timeout(1000)
            log(f"[{env_name}] Tiến hành đăng ký kênh YouTube...")
            _subscribe_youtube_channel(page, log, env_name)
        elif platform == "tiktok":
            log(f"[{env_name}] Tiến hành thích video TikTok...")
            _like_tiktok_video(page, log, env_name)
            page.wait_for_timeout(1000)
            log(f"[{env_name}] Tiến hành follow kênh TikTok...")
            _follow_tiktok_channel(page, log, env_name)
            
    elif action_type == "browse_during":
        log(f"[{env_name}] Tiến hành cuộn lướt ngẫu nhiên...")
        _scroll_random(page, random.randint(1, 2))
        
    elif action_type == "comment":
        comments_pool = step.get("comments") or []
        channel_id = step.get("channelId", "")
        chosen_comment = _get_and_mark_unused_comment(
            platform, channel_id, comments_pool, log, env_name
        )
        if chosen_comment:
            log(f"[{env_name}] Tiến hành gửi bình luận: '{chosen_comment}'")
            if platform == "youtube":
                post_youtube_comment(page, chosen_comment, log=log, env_name=env_name)
                try:
                    page.evaluate("window.scrollTo({ top: 0, behavior: 'smooth' })")
                except Exception:
                    pass
            elif platform == "tiktok":
                post_tiktok_comment(page, chosen_comment, log=log, env_name=env_name)
        else:
            log(f"[{env_name}] Không có bình luận mẫu để gửi.")


def _interruptible_sleep(
    seconds: float, stop_check: Callable[[], bool]
) -> None:
    end = time.time() + seconds
    while time.time() < end:
        if stop_check():
            return
        time.sleep(min(1.0, end - time.time()))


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
    import json
    from lib.paths import FARMING_PATH

    log = log or _noop
    stop_check = stop_check or (lambda: False)
    env_id = plan["envId"]
    env_name = plan.get("envName", env_id)
    if human_mode is None:
        human_mode = bool(plan.get("humanMode", True))

    if not FARMING_PATH.exists():
        log(f"[{env_name}] Không tìm thấy file dữ liệu tương tác tại {FARMING_PATH}")
        return
        
    try:
        farming_items = json.loads(FARMING_PATH.read_text(encoding="utf-8"))
    except Exception as exc:
        log(f"[{env_name}] Lỗi đọc file dữ liệu tương tác: {exc}")
        return
        
    if not farming_items:
        log(f"[{env_name}] Danh sách cày tương tác trống.")
        return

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
                playback = plan.get("playback") or {}
                total_items = len(farming_items)
                
                for idx, item in enumerate(farming_items, 1):
                    if stop_check():
                        log(f"[{env_name}] Đã nhận yêu cầu dừng, thoát.")
                        break
                        
                    platform = item.get("platform", "youtube").lower()
                    keyword = item.get("keyword")
                    channel_id = item.get("idChannel")
                    video_dur = int(item.get("videoDuration") or 180)
                    comments = item.get("comments") or []
                    
                    log(f"[{env_name}] =========================================")
                    log(f"[{env_name}] Bắt đầu video {idx}/{total_items} [{platform.upper()}]: keyword='{keyword}', channel='{channel_id}'")
                    log(f"[{env_name}] =========================================")
                    
                    total_steps = len(plan["steps"])
                    for step_idx, step in enumerate(plan["steps"], 1):
                        if stop_check():
                            break
                            
                        # Clone step config and attach target information
                        current_step = dict(step)
                        current_step["platform"] = platform
                        current_step["keyword"] = keyword
                        current_step["channelId"] = channel_id
                        current_step["videoDuration"] = video_dur
                        current_step["comments"] = comments
                        
                        desc = current_step.get("type")
                        log(f"[{env_name}] [Video {idx}] Bước {step_idx}/{total_steps}: {desc}")
                        
                        _run_step(
                            page,
                            current_step,
                            log,
                            env_name,
                            stop_check,
                            human_mode=human_mode,
                            playback=playback,
                        )
                        
                    log(f"[{env_name}] Hoàn thành cày tương tác video {idx}/{total_items}.")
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


def _run_step(
    page: Any,
    step: dict[str, Any],
    log: LogFn,
    env_name: str,
    stop_check: Callable[[], bool],
    *,
    human_mode: bool = True,
    playback: dict[str, Any] | None = None,
) -> None:
    from lib.humanize import browse_page, human_scroll, human_type_search, hover_thumbnails
    from lib.playback import normalize_playback, try_skip_ad
    from urllib.parse import quote_plus
    import random
    import time

    stype = step["type"]
    dur = step.get("durationSec", 10)
    pb = normalize_playback(playback)
    platform = step.get("platform", "youtube").lower()
    keyword = step.get("keyword")
    channel_id = step.get("channelId")
    video_dur = step.get("videoDuration", 180)

    if stype == "navigate":
        url = "https://www.youtube.com" if platform == "youtube" else "https://www.tiktok.com"
        log(f"[{env_name}] Truy cập {platform.upper()}: {url}")
        page.goto(url, wait_until="domcontentloaded", timeout=60000)
        _dismiss_consent(page)
        if human_mode:
            browse_page(page, dur, stop_check=stop_check)
        else:
            _interruptible_sleep(dur, stop_check)

    elif stype == "browse":
        log(f"[{env_name}] Lướt trang và tương tác tự nhiên...")
        _dismiss_consent(page)
        if human_mode:
            human_scroll(page, times=step.get("scrollTimes", 3), stop_check=stop_check)
            hover_thumbnails(page)
            browse_page(page, dur, scroll_times=1, stop_check=stop_check)
        else:
            _scroll_random(page, step.get("scrollTimes", 3))
            _interruptible_sleep(dur, stop_check)

    elif stype == "search":
        if not keyword:
            log(f"[{env_name}] Bỏ qua bước tìm kiếm: thiếu keyword.")
            return
        log(f"[{env_name}] Tìm kiếm từ khóa: \"{keyword}\"")
        if platform == "tiktok":
            search_url = f"https://www.tiktok.com/search?q={quote_plus(keyword)}"
            page.goto(search_url, wait_until="domcontentloaded", timeout=60000)
            _dismiss_consent(page)
            if human_mode:
                browse_page(page, dur, stop_check=stop_check)
            else:
                _interruptible_sleep(dur, stop_check)
        else:  # youtube
            if human_mode:
                human_type_search(page, keyword, youtube_url="https://www.youtube.com")
                _dismiss_consent(page)
                browse_page(page, dur, scroll_times=random.randint(2, 3), stop_check=stop_check)
            else:
                search_url = f"https://www.youtube.com/results?search_query={quote_plus(keyword)}"
                page.goto(search_url, wait_until="domcontentloaded", timeout=60000)
                _dismiss_consent(page)
                _interruptible_sleep(dur, stop_check)

    elif stype == "open_channel":
        if not channel_id:
            log(f"[{env_name}] Bỏ qua bước mở kênh: thiếu idChannel.")
            return
        log(f"[{env_name}] Tìm và mở trang cá nhân của kênh: [{channel_id}]")
        if platform == "tiktok":
            cid_clean = channel_id.lower().lstrip('@')
            profile_url = f"https://www.tiktok.com/@{cid_clean}"
            page.goto(profile_url, wait_until="domcontentloaded", timeout=60000)
            _dismiss_consent(page)
            if human_mode:
                browse_page(page, dur, stop_check=stop_check)
            else:
                _interruptible_sleep(dur, stop_check)
        else:  # youtube
            channel_url = _find_youtube_channel_link(page, channel_id)
            if channel_url:
                log(f"[{env_name}] Tìm thấy link kênh, mở link: {channel_url}")
                try:
                    if not _try_click_href(page, channel_url):
                        page.goto(channel_url, wait_until="domcontentloaded", timeout=60000)
                except Exception:
                    page.goto(channel_url, wait_until="domcontentloaded", timeout=60000)
            else:
                log(f"[{env_name}] Không tìm thấy link kênh trên giao diện, mở trực tiếp...")
                direct_url = f"https://www.youtube.com/@{channel_id.lstrip('@')}"
                page.goto(direct_url, wait_until="domcontentloaded", timeout=60000)
            _dismiss_consent(page)
            if human_mode:
                browse_page(page, dur, stop_check=stop_check)
            else:
                _interruptible_sleep(dur, stop_check)

    elif stype == "open_video":
        if not channel_id:
            log(f"[{env_name}] Bỏ qua bước mở video: thiếu idChannel.")
            return
        log(f"[{env_name}] Tìm kiếm video của kênh [{channel_id}] trên trang kết quả...")
        video_url = None
        if platform == "tiktok":
            video_url = _find_tiktok_video_by_channel(page, channel_id)
            if not video_url:
                log(f"[{env_name}] Không thấy video TikTok từ kết quả tìm kiếm. Mở profile...")
                cid_clean = channel_id.lower().lstrip('@')
                profile_url = f"https://www.tiktok.com/@{cid_clean}"
                try:
                    page.goto(profile_url, wait_until="domcontentloaded", timeout=60000)
                    _dismiss_consent(page)
                    _interruptible_sleep(random.uniform(2, 4), stop_check)
                    video_url = page.evaluate("""
                        () => {
                            const a = document.querySelector('[data-e2e="user-post-item"] a, a[href*="/video/"]');
                            return a ? a.href : null;
                        }
                    """)
                except Exception as exc:
                    log(f"[{env_name}] Lỗi mở profile TikTok: {exc}")
        else:  # youtube
            video_url = _find_video_by_channel(page, channel_id)
            
        if not video_url:
            log(f"[{env_name}] KHÔNG tìm thấy video nào của kênh [{channel_id}]. Bỏ qua.")
            return
            
        log(f"[{env_name}] Tìm thấy video, mở video: {video_url}")
        try:
            if not _try_click_href(page, video_url):
                page.goto(video_url, wait_until="domcontentloaded", timeout=60000)
        except Exception:
            page.goto(video_url, wait_until="domcontentloaded", timeout=60000)
            
        _dismiss_consent(page)
        _ensure_playing(page, log, env_name)
        if platform == "youtube":
            try_skip_ad(page, min_wait_sec=pb["skipAdsAfterSec"], log=log, env_name=env_name)
            
        # Parse sub-actions checkboxes
        watch_full = step.get("watch_full", True)
        like_follow = step.get("like_follow", True)
        browse_during = step.get("browse_during", True)
        comment = step.get("comment", True)
        
        sub_actions = []
        if like_follow:
            sub_actions.append("like_follow")
        if browse_during:
            sub_actions.append("browse_during")
        if comment:
            sub_actions.append("comment")
            
        if watch_full:
            dur_watch = video_dur
            log(f"[{env_name}] Xem video đầy đủ (~{dur_watch}s)...")
            
            timestamps = []
            if sub_actions:
                min_time = min(10, dur_watch * 0.1)
                max_time = max(dur_watch - 10, dur_watch * 0.9)
                if max_time > min_time:
                    raw_ts = [random.uniform(min_time, max_time) for _ in sub_actions]
                    timestamps = sorted(raw_ts)
                else:
                    timestamps = [dur_watch / 2.0] * len(sub_actions)
                    
            start_time = time.time()
            action_idx = 0
            while time.time() - start_time < dur_watch:
                if stop_check():
                    break
                if platform == "youtube":
                    try_skip_ad(page, min_wait_sec=pb["skipAdsAfterSec"], log=log, env_name=env_name)
                try:
                    ended = page.evaluate("() => document.querySelector('video')?.ended")
                except Exception:
                    ended = False
                if ended:
                    log(f"[{env_name}] Video đã phát xong sớm.")
                    break
                    
                elapsed = time.time() - start_time
                if action_idx < len(sub_actions) and elapsed >= timestamps[action_idx]:
                    act = sub_actions[action_idx]
                    _execute_sub_action(page, act, platform, step, log, env_name)
                    action_idx += 1
                    
                time.sleep(1)
                
            # Execute any remaining sub-actions
            while action_idx < len(sub_actions):
                act = sub_actions[action_idx]
                _execute_sub_action(page, act, platform, step, log, env_name)
                action_idx += 1
        else:
            log(f"[{env_name}] Thực hiện các tương tác tuần tự và thoát ngay...")
            for act in sub_actions:
                if stop_check():
                    break
                _execute_sub_action(page, act, platform, step, log, env_name)
                time.sleep(random.uniform(1.5, 3.0))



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


def _find_youtube_channel_link(page: Any, channel_id: str) -> str | None:
    cid_lower = channel_id.lower().lstrip('@')
    js_code = f"""
    () => {{
      const cid = "{cid_lower}";
      const renderers = document.querySelectorAll('ytd-channel-renderer');
      for (const r of renderers) {{
        const mainLink = r.querySelector('a#main-link') || r.querySelector('a');
        if (mainLink) {{
          const href = (mainLink.getAttribute('href') || '').toLowerCase();
          if (href.includes('@' + cid) || href.includes('/' + cid)) {{
            return mainLink.href;
          }}
        }}
      }}
      const links = document.querySelectorAll('a');
      for (const link of links) {{
        const href = (link.getAttribute('href') || '').toLowerCase();
        if (href.includes('/@' + cid) || href.includes('/c/' + cid) || href.includes('/channel/' + cid)) {{
          return link.href;
        }}
      }}
      if (renderers.length > 0) {{
        const mainLink = renderers[0].querySelector('a#main-link') || renderers[0].querySelector('a');
        if (mainLink) return mainLink.href;
      }}
      return null;
    }}
    """
    try:
        return page.evaluate(js_code)
    except Exception:
        return None


def _find_video_by_channel(page: Any, channel_id: str) -> str | None:
    cid_lower = channel_id.lower().lstrip('@')
    js_code = f"""
    () => {{
      const cid = "{cid_lower}";
      const renderers = document.querySelectorAll('ytd-video-renderer');
      for (const r of renderers) {{
        const channelLinks = r.querySelectorAll('a[href*="/@"], a[href*="/channel/"], a[href*="/c/"], #channel-info a, #byline-container a');
        for (const link of channelLinks) {{
          const href = (link.getAttribute('href') || '').toLowerCase();
          const text = (link.textContent || '').toLowerCase();
          if (href.includes('/@' + cid) || href.includes('/c/' + cid) || href.includes('/' + cid) || text.includes(cid)) {{
            const titleLink = r.querySelector('a#video-title-link, a#video-title');
            if (titleLink) {{
              return titleLink.href;
            }}
          }}
        }}
      }}
      return null;
    }}
    """
    try:
        return page.evaluate(js_code)
    except Exception:
        return None


def _find_tiktok_video_by_channel(page: Any, channel_id: str) -> str | None:
    cid_lower = channel_id.lower().lstrip('@')
    js_code = f"""
    () => {{
      const cid = "@{cid_lower}";
      const cidNoAt = "{cid_lower}";
      
      const items = document.querySelectorAll('[data-e2e="search-item-video"], [class*="DivVideoCardContainer"], div[class*="DivItemContainer"]');
      for (const item of items) {{
        const authorLink = item.querySelector('a[href*="/@"]');
        const authorText = (authorLink ? authorLink.getAttribute('href') : '').toLowerCase();
        const allText = (item.textContent || '').toLowerCase();
        if (authorText.includes('/' + cid) || authorText.includes('/@' + cidNoAt) || allText.includes(cid) || allText.includes(cidNoAt)) {{
          const videoLink = item.querySelector('a[href*="/video/"]');
          if (videoLink) return videoLink.href;
        }}
      }}
      
      const links = document.querySelectorAll('a[href*="/video/"]');
      for (const link of links) {{
        let parent = link.parentElement;
        for (let i = 0; i < 5 && parent; i++) {{
          const text = (parent.textContent || '').toLowerCase();
          if (text.includes(cid) || text.includes(cidNoAt)) {{
            return link.href;
          }}
          parent = parent.parentElement;
        }}
      }}
      return null;
    }}
    """
    try:
        return page.evaluate(js_code)
    except Exception:
        return None



def _like_youtube_video(page: Any, log: LogFn, env_name: str) -> None:
    js_code = """
    () => {
      const selectors = [
        'ytd-segmented-like-dislike-button-renderer button[aria-label*="like" i]',
        'ytd-segmented-like-dislike-button-renderer button[aria-label*="thích" i]',
        'button[aria-label*="like this video" i]',
        'button[aria-label*="thích video này" i]',
        '#like-button-renderer button'
      ];
      for (const sel of selectors) {
        const btn = document.querySelector(sel);
        if (btn) {
          const pressed = btn.getAttribute('aria-pressed') === 'true' || btn.classList.contains('style-default-active');
          if (pressed) {
            return 'already-liked';
          }
          btn.click();
          return 'liked';
        }
      }
      return 'not-found';
    }
    """
    try:
        page.evaluate("window.scrollBy(0, 250)")
        page.wait_for_timeout(1000)
        res = page.evaluate(js_code)
        if res == "liked":
            log(f"[{env_name}] Đã bấm Thích video.")
        elif res == "already-liked":
            log(f"[{env_name}] Video đã được thích từ trước.")
        else:
            log(f"[{env_name}] Không tìm thấy nút Thích.")
    except Exception as exc:
        log(f"[{env_name}] Lỗi khi bấm Thích: {exc}")


def _subscribe_youtube_channel(page: Any, log: LogFn, env_name: str) -> None:
    js_code = """
    () => {
      const btn = document.querySelector('ytd-subscribe-button-renderer button');
      if (btn) {
        const text = (btn.textContent || '').trim().toLowerCase();
        const isSubscribed = text.includes('subscribed') || text.includes('đã đăng ký') || text.includes('unsubscribe') || text.includes('hủy đăng ký');
        if (isSubscribed) {
          return 'already-subscribed';
        }
        btn.click();
        return 'subscribed';
      }
      return 'not-found';
    }
    """
    try:
        res = page.evaluate(js_code)
        if res == "subscribed":
            log(f"[{env_name}] Đã bấm Đăng ký kênh.")
        elif res == "already-subscribed":
            log(f"[{env_name}] Kênh đã được đăng ký từ trước.")
        else:
            log(f"[{env_name}] Không tìm thấy nút Đăng ký.")
    except Exception as exc:
        log(f"[{env_name}] Lỗi khi bấm Đăng ký: {exc}")


def _like_tiktok_video(page: Any, log: LogFn, env_name: str) -> None:
    js_code = """
    () => {
      const btn = document.querySelector('[data-e2e="like-icon"], [data-e2e="like-btn"], [data-e2e="browse-like-icon"]');
      if (btn) {
        const svg = btn.querySelector('svg') || btn;
        const fill = window.getComputedStyle(svg).fill || '';
        const color = window.getComputedStyle(svg).color || '';
        const isRed = fill.includes('254') || fill.includes('44') || fill.includes('85') ||
                      color.includes('254') || color.includes('44') || color.includes('85') ||
                      fill.includes('rgb(255') || color.includes('rgb(255') ||
                      fill.includes('#ff') || color.includes('#ff');
        
        const classStr = (btn.className || '').toLowerCase();
        const isLiked = isRed || classStr.includes('active') || classStr.includes('liked');
        
        if (isLiked) {
          return 'already-liked';
        }
        btn.click();
        return 'liked';
      }
      return 'not-found';
    }
    """
    try:
        res = page.evaluate(js_code)
        if res == "liked":
            log(f"[{env_name}] Đã bấm Thích video TikTok.")
        elif res == "already-liked":
            log(f"[{env_name}] Video TikTok đã được thích từ trước.")
        else:
            log(f"[{env_name}] Không tìm thấy nút Thích TikTok.")
    except Exception as exc:
        log(f"[{env_name}] Lỗi khi bấm Thích TikTok: {exc}")


def _follow_tiktok_channel(page: Any, log: LogFn, env_name: str) -> None:
    js_code = """
    () => {
      const btn = document.querySelector('[data-e2e="follow-btn"]');
      if (btn) {
        const text = (btn.textContent || '').trim().toLowerCase();
        const isFollowed = text.includes('following') || text.includes('đang follow') || 
                           text.includes('friend') || text.includes('bạn bè') ||
                           text.includes('hủy follow') || text.includes('unfollow') || 
                           text.includes('đang theo dõi');
        if (isFollowed) {
          return 'already-followed';
        }
        btn.click();
        return 'followed';
      }
      const btns = Array.from(document.querySelectorAll('button'));
      for (const b of btns) {
        const text = (b.textContent || '').trim().toLowerCase();
        if (text === 'follow' || text === 'theo dõi') {
          b.click();
          return 'followed';
        }
        if (text === 'following' || text === 'đang follow' || text === 'đang theo dõi') {
          return 'already-followed';
        }
      }
      return 'not-found';
    }
    """
    try:
        res = page.evaluate(js_code)
        if res == "followed":
            log(f"[{env_name}] Đã bấm Theo dõi kênh TikTok.")
        elif res == "already-followed":
            log(f"[{env_name}] Kênh TikTok đã được theo dõi từ trước.")
        else:
            log(f"[{env_name}] Không tìm thấy nút Theo dõi TikTok.")
    except Exception as exc:
        log(f"[{env_name}] Lỗi khi bấm Theo dõi TikTok: {exc}")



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
