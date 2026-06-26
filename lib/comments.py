"""Bình luận trên YouTube và TikTok bằng Playwright."""

from __future__ import annotations

import random
import time
from typing import Any, Callable

LogFn = Callable[[str], None]


def post_youtube_comment(
    page: Any,
    text: str,
    *,
    log: LogFn | None = None,
    env_name: str = "",
) -> bool:
    """Gõ và gửi bình luận trên trang video."""
    try:
        page.evaluate(
            """
            () => {
              const t = document.querySelector('#comments, ytd-comments#comments');
              if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
              else window.scrollBy(0, window.innerHeight * 0.9);
            }
            """
        )
        time.sleep(random.uniform(1.5, 2.8))

        box = None
        for sel in (
            "ytd-comment-simplebox-renderer #contenteditable-root",
            "#contenteditable-root",
            "div#placeholder-area",
        ):
            try:
                loc = page.locator(sel).first
                loc.wait_for(state="visible", timeout=8000)
                box = loc
                break
            except Exception:
                continue
        if not box:
            if log:
                log(f"[{env_name}] Không thấy ô bình luận")
            return False

        box.click(timeout=3000)
        time.sleep(random.uniform(0.4, 0.9))

        editable = page.locator("ytd-comment-simplebox-renderer #contenteditable-root").first
        try:
            editable.wait_for(state="visible", timeout=5000)
        except Exception:
            editable = box

        for ch in text:
            editable.type(ch, delay=random.randint(45, 140))
            if ch in ".,!? " and random.random() < 0.15:
                time.sleep(random.uniform(0.1, 0.35))

        time.sleep(random.uniform(0.8, 1.6))

        for sel in ("#submit-button", "ytd-comment-simplebox-renderer #submit-button"):
            try:
                btn = page.locator(sel).first
                btn.wait_for(state="visible", timeout=4000)
                if btn.is_enabled():
                    btn.click(timeout=3000)
                    if log:
                        log(f"[{env_name}] Đã bình luận: {text[:60]}{'…' if len(text) > 60 else ''}")
                    time.sleep(random.uniform(1.0, 2.0))
                    return True
            except Exception:
                continue

        if log:
            log(f"[{env_name}] Không gửi được bình luận (nút Submit)")
        return False
    except Exception as exc:
        if log:
            log(f"[{env_name}] Lỗi bình luận: {exc}")
        return False


def post_tiktok_comment(
    page: Any,
    text: str,
    *,
    log: LogFn | None = None,
    env_name: str = "",
) -> bool:
    """Gõ và gửi bình luận trên trang video TikTok."""
    try:
        # Đợi ô bình luận xuất hiện
        selectors = [
            '[data-e2e="comment-input"] [contenteditable="true"]',
            '[data-e2e="comment-input"]',
            'div[contenteditable="true"]',
            '.tiktok-83o7ic-DivInputArea [contenteditable="true"]',
            '[placeholder*="Add comment" i]',
            '[placeholder*="Thêm bình luận" i]'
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
            if log:
                log(f"[{env_name}] Không tìm thấy ô bình luận TikTok.")
            return False
            
        box.click(timeout=3000)
        time.sleep(random.uniform(0.4, 0.9))
        
        # Gõ bình luận
        for ch in text:
            box.type(ch, delay=random.randint(45, 140))
            if ch in ".,!? " and random.random() < 0.15:
                time.sleep(random.uniform(0.1, 0.35))
                
        time.sleep(random.uniform(0.8, 1.6))
        
        # Click nút đăng
        post_selectors = [
            '[data-e2e="comment-post"]',
            'button[class*="ButtonPost"]',
            'button[class*="Post"]',
            'div[class*="ButtonPost"]',
            'button:has-text("Post")',
            'button:has-text("Đăng")'
        ]
        for sel in post_selectors:
            try:
                btn = page.locator(sel).first
                btn.wait_for(state="visible", timeout=3000)
                if btn.is_enabled():
                    btn.click(timeout=3000)
                    if log:
                        log(f"[{env_name}] Đã bình luận TikTok: {text[:60]}{'…' if len(text) > 60 else ''}")
                    time.sleep(random.uniform(1.0, 2.0))
                    return True
            except Exception:
                continue
                
        if log:
            log(f"[{env_name}] Không bấm được nút Đăng bình luận TikTok.")
        return False
    except Exception as exc:
        if log:
            log(f"[{env_name}] Lỗi bình luận TikTok: {exc}")
        return False

