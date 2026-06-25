"""Bình luận theo video — 1 file video_comments.txt, không dùng LLM."""

from __future__ import annotations

import json
import random
import re
import threading
import time
import unicodedata
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, urlparse

from lib.paths import COMMENT_USAGE_PATH, VIDEO_COMMENTS_PATH

LogFn = Callable[[str], None]


def _strip_accents(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(c for c in nfkd if not unicodedata.combining(c))


def _norm(text: str) -> str:
    cleaned = _strip_accents(text.lower().strip())
    return re.sub(r"\s+", " ", cleaned)


def extract_video_id(video_url: str) -> str:
    if not video_url:
        return ""
    raw = video_url.strip()
    parsed = urlparse(raw)
    host = (parsed.netloc or "").lower()
    if "youtu.be" in host:
        return parsed.path.strip("/").split("/")[0]
    qs = parse_qs(parsed.query)
    vid = (qs.get("v") or [""])[0]
    if vid:
        return vid
    m = re.search(r"^[a-zA-Z0-9_-]{6,}$", raw)
    return raw if m else ""


def read_video_comments(path: Path = VIDEO_COMMENTS_PATH) -> dict[str, dict[str, Any]]:
    """Đọc video_comments.txt — section [url hoặc video_id], mỗi dòng 1 câu."""
    if not path.exists():
        return {}
    out: dict[str, dict[str, Any]] = {}
    current_header = ""
    current_id = ""
    current_comments: list[str] = []

    def flush() -> None:
        nonlocal current_header, current_id, current_comments
        if not current_id or not current_comments:
            current_header = ""
            current_id = ""
            current_comments = []
            return
        out[current_id] = {
            "header": current_header,
            "comments": list(current_comments),
        }
        current_header = ""
        current_id = ""
        current_comments = []

    for line in path.read_text(encoding="utf-8").splitlines():
        raw = line.strip()
        if not raw or raw.startswith("#"):
            continue
        m = re.match(r"^\[([^\]]+)\]\s*$", raw)
        if m:
            flush()
            current_header = m.group(1).strip()
            current_id = extract_video_id(current_header) or current_header
            continue
        if current_id:
            current_comments.append(raw)
    flush()
    return out


def _write_video_comments_from_queues(
    queues: dict[str, list[str]],
    headers: dict[str, str],
    *,
    path: Path = VIDEO_COMMENTS_PATH,
) -> None:
    """Ghi lại file nguồn — chỉ còn comment chưa dùng trong queue."""
    lines = [
        "# Mỗi section [youtube_url hoặc video_id], mỗi dòng 1 câu comment.",
        "# Comment đã gửi sẽ tự bị loại khỏi list khi chạy.",
        "",
    ]
    for vid in sorted(queues.keys(), key=lambda x: headers.get(x, x)):
        remaining = queues.get(vid) or []
        if not remaining:
            continue
        lines.append(f"[{headers.get(vid, vid)}]")
        lines.extend(remaining)
        lines.append("")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")


class CommentAssigner:
    """Phân phối comment per-video từ video_comments.txt."""

    def __init__(
        self,
        *,
        source_path: Path = VIDEO_COMMENTS_PATH,
        usage_path: Path = COMMENT_USAGE_PATH,
    ):
        self.source_path = source_path
        self.usage_path = usage_path
        self._lock = threading.Lock()

    def _load_state(self) -> dict[str, Any]:
        if not self.usage_path.exists():
            return {
                "profile_video_used": {},
                "video_queues": {},
                "section_headers": {},
                "pending": {},
            }
        try:
            data = json.loads(self.usage_path.read_text(encoding="utf-8"))
        except Exception:
            data = {}
        data.setdefault("profile_video_used", {})
        data.setdefault("video_queues", {})
        data.setdefault("section_headers", {})
        data.setdefault("pending", {})
        return data

    def _save_state(self, state: dict[str, Any]) -> None:
        self.usage_path.parent.mkdir(parents=True, exist_ok=True)
        self.usage_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")

    def _resolve_video_id(self, video_url: str, catalog: dict[str, dict[str, Any]]) -> str:
        vid = extract_video_id(video_url)
        if vid and vid in catalog:
            return vid
        if video_url in catalog:
            return video_url
        for key in catalog:
            if _norm(key) == _norm(video_url):
                return key
        return vid or video_url

    def _ensure_queues(self, state: dict[str, Any], catalog: dict[str, dict[str, Any]]) -> None:
        queues = state["video_queues"]
        headers = state["section_headers"]
        for vid, entry in catalog.items():
            headers[vid] = entry.get("header") or vid
            file_comments = entry.get("comments") or []
            if vid not in queues:
                queues[vid] = list(file_comments)
                continue
            existing_norm = {_norm(c) for c in queues[vid]}
            for text in file_comments:
                if _norm(text) not in existing_norm:
                    queues[vid].append(text)
                    existing_norm.add(_norm(text))

    def pick(self, *, profile: str, video_url: str) -> tuple[str, str] | None:
        """Chọn 1 câu từ queue video (chưa ghi nhận cho tới khi confirm)."""
        profile = (profile or "").strip() or "unknown"
        if not video_url:
            return None

        with self._lock:
            catalog = read_video_comments(self.source_path)
            if not catalog:
                return None

            state = self._load_state()
            video_id = self._resolve_video_id(video_url, catalog)
            if video_id not in catalog:
                return None

            self._ensure_queues(state, catalog)
            pv_used = state["profile_video_used"].setdefault(profile, {})
            if pv_used.get(video_id):
                return None

            queue = state["video_queues"].get(video_id) or []
            if not queue:
                return None

            pending_key = f"{profile}::{video_id}"
            if pending_key in state["pending"]:
                return state["pending"][pending_key], video_id

            chosen = random.choice(queue)
            state["pending"][pending_key] = chosen
            self._save_state(state)
            return chosen, video_id

    def confirm(self, *, profile: str, video_url: str, text: str) -> bool:
        """Gửi comment thành công → loại khỏi queue + profile không comment lại video."""
        profile = (profile or "").strip() or "unknown"
        if not video_url or not text:
            return False

        with self._lock:
            catalog = read_video_comments(self.source_path)
            state = self._load_state()
            video_id = self._resolve_video_id(video_url, catalog)
            if video_id not in catalog:
                return False

            self._ensure_queues(state, catalog)
            pending_key = f"{profile}::{video_id}"
            state["pending"].pop(pending_key, None)

            queue = state["video_queues"].setdefault(video_id, [])
            target_norm = _norm(text)
            new_queue = [c for c in queue if _norm(c) != target_norm]
            if len(new_queue) == len(queue):
                return False
            state["video_queues"][video_id] = new_queue
            state["profile_video_used"].setdefault(profile, {})[video_id] = True
            self._save_state(state)
            _write_video_comments_from_queues(
                state["video_queues"],
                state["section_headers"],
                path=self.source_path,
            )
            return True

    def cancel(self, *, profile: str, video_url: str) -> None:
        """Gửi thất bại → bỏ pending, giữ nguyên queue."""
        profile = (profile or "").strip() or "unknown"
        if not video_url:
            return
        with self._lock:
            catalog = read_video_comments(self.source_path)
            state = self._load_state()
            video_id = self._resolve_video_id(video_url, catalog)
            pending_key = f"{profile}::{video_id}"
            if pending_key in state["pending"]:
                state["pending"].pop(pending_key, None)
                self._save_state(state)


_ASSIGNER = CommentAssigner()


def pick_comment(
    query: str = "",
    *,
    profile: str = "",
    video_url: str = "",
) -> tuple[str, str]:
    """Trả (câu comment, video_id). Không có thì ("", "")."""
    _ = query
    if profile and video_url:
        picked = _ASSIGNER.pick(profile=profile, video_url=video_url)
        if picked:
            return picked
    return "", ""


def confirm_comment_used(*, profile: str, video_url: str, text: str) -> bool:
    return _ASSIGNER.confirm(profile=profile, video_url=video_url, text=text)


def cancel_comment_pick(*, profile: str, video_url: str) -> None:
    _ASSIGNER.cancel(profile=profile, video_url=video_url)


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

