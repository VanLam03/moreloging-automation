"""Quản lý job: chạy nền tuần tự, log trực tiếp, hẹn giờ."""

from __future__ import annotations

import hashlib
import random
import threading
import uuid
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote_plus
from concurrent.futures import ThreadPoolExecutor, as_completed

from lib.paths import KEYWORDS_PATH, TIKTOK_LINKS_PATH, VIDEO_COMMENTS_PATH, VIDEO_LINKS_PATH, CHANNELS_PATH, FARMING_PATH
from lib.planner import build_session_plan, load_history, record_session_completed
from lib.runner import run_plan
from lib.wordlists import read_keywords, read_lines, read_tiktok_links, read_video_links, read_channels

YOUTUBE = "https://www.youtube.com"
LIVE_TIKTOK_MAX_PARALLEL = 20


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _as_local_aware(dt: datetime) -> datetime:
    """Chuẩn hoá datetime hẹn giờ theo giờ máy (tránh nhầm UTC)."""
    if dt.tzinfo is None:
        return dt.astimezone()
    return dt


def estimate_plan_seconds(plan: dict[str, Any]) -> int:
    """Ước tính thời gian chạy 1 profile (giây) để xếp lịch tuần tự."""
    steps = plan.get("steps") or []
    dur = sum(int(s.get("durationSec", 10) or 10) for s in steps)
    return dur + len(steps) * 15


def wordlist_revision() -> str:
    """Fingerprint nội dung file random (đổi file → đổi rev)."""
    h = hashlib.sha256()
    for path in (KEYWORDS_PATH, VIDEO_LINKS_PATH, VIDEO_COMMENTS_PATH, TIKTOK_LINKS_PATH, CHANNELS_PATH, FARMING_PATH):
        h.update(path.name.encode())
        h.update(path.read_bytes() if path.exists() else b"")
    return h.hexdigest()[:16]


def _resolve_dur(spec: dict[str, Any]) -> tuple[int, int, int]:
    """Trả (giá trị chốt, min, max). Nếu có khoảng min–max thì random trong khoảng."""
    dmin = spec.get("durMin")
    dmax = spec.get("durMax")
    if dmin is not None and dmax is not None:
        a = max(1, int(dmin or 1))
        b = max(1, int(dmax or a))
        if b < a:
            a, b = b, a
        return random.randint(a, b), a, b
    d = max(1, int(spec.get("durationSec", 10) or 10))
    return d, d, d


def build_custom_plan(
    env_id: str,
    env_name: str,
    steps_spec: list[dict[str, Any]],
) -> dict[str, Any]:
    """Dựng plan từ các bước người dùng cấu hình trên UI.

    steps_spec mỗi phần tử: {type, query?, durationSec?, scrollTimes?}
    type ∈ home_browse | search | results_browse | watch_first
    """
    steps: list[dict[str, Any]] = []
    last_results_url = None
    keywords = read_keywords()
    video_links = read_video_links()
    tiktok_links = read_tiktok_links()
    channels = read_channels()

    for spec in steps_spec:
        stype = spec.get("type")
        dur, dmin, dmax = _resolve_dur(spec)
        dur_meta = {"durationSec": dur, "durMin": dmin, "durMax": dmax}

        if stype == "home_browse":
            steps.append({"id": "home_browse", "type": "home_browse", "url": YOUTUBE, **dur_meta})
        elif stype == "search":
            if spec.get("random"):
                if not keywords:
                    raise ValueError("keywords.txt rỗng — hãy thêm từ khóa.")
                query = random.choice(keywords)
            else:
                query = (spec.get("query") or "").strip()
            if not query:
                continue
            url = f"{YOUTUBE}/results?search_query={quote_plus(query)}"
            last_results_url = url
            steps.append(
                {
                    "id": "search",
                    "type": "search",
                    "query": query,
                    "url": url,
                    "random": bool(spec.get("random")),
                    **dur_meta,
                }
            )
        elif stype == "results_browse":
            steps.append(
                {
                    "id": "results_browse",
                    "type": "results_browse",
                    "url": last_results_url,
                    "scrollTimes": int(spec.get("scrollTimes", 3) or 3),
                    **dur_meta,
                }
            )
        elif stype == "watch_first":
            steps.append(
                {
                    "id": "watch_first",
                    "type": "watch_first",
                    "pick": spec.get("pick", "first"),
                    **dur_meta,
                }
            )
        elif stype == "open_video":
            if not video_links:
                raise ValueError("video_links.txt rỗng — hãy thêm link video.")
            url = spec.get("url") or random.choice(video_links)
            steps.append(
                {
                    "id": "open_video",
                    "type": "open_video",
                    "url": url,
                    "random": True,
                    **dur_meta,
                }
            )
        elif stype == "open_video_tiktok":
            # TikTok luôn lấy link từ file tiktok_links.txt.
            is_random = True
            if not tiktok_links:
                raise ValueError("tiktok_links.txt rỗng — hãy thêm link TikTok.")
            url = random.choice(tiktok_links)
            steps.append(
                {
                    "id": "open_video_tiktok",
                    "type": "open_video_tiktok",
                    "url": url,
                    "random": is_random,
                    "liveFull": bool(spec.get("liveFull")),
                    **dur_meta,
                }
            )
        elif stype == "find_channel":
            yt_channels = []
            for c in channels:
                parts = c.split("|", 1)
                if len(parts) == 2:
                    p_name = parts[0].strip().lower()
                    c_id = parts[1].strip()
                    if p_name == "youtube":
                        yt_channels.append(c_id)
                else:
                    yt_channels.append(c.strip())
            
            if not yt_channels:
                raise ValueError("channels.txt rỗng hoặc không chứa dòng bắt đầu bằng 'youtube|'.")
            
            channel_id = random.choice(yt_channels)
            query = f"@{channel_id}" if not channel_id.startswith("@") else channel_id
            url = f"{YOUTUBE}/results?search_query={quote_plus(query)}"
            steps.append(
                {
                    "id": "find_channel",
                    "type": "find_channel",
                    "platform": "youtube",
                    "channelId": channel_id,
                    "query": query,
                    "url": url,
                    "random": True,
                    **dur_meta,
                }
            )
        elif stype == "interaction_farming":
            steps.append(
                {
                    "id": "interaction_farming",
                    "type": "interaction_farming",
                    **dur_meta,
                }
            )

    return {
        "envId": env_id,
        "envName": env_name,
        "createdAt": _now_iso(),
        "mode": "custom",
        "steps": steps,
    }


class Job:
    def __init__(self, plans: list[dict[str, Any]], *, record_history: bool):
        self.id = uuid.uuid4().hex[:12]
        self.plans = plans
        self.record_history = record_history
        self.status = "pending"  # pending | running | done | error | stopped
        self.logs: deque[str] = deque(maxlen=2000)
        self.created_at = _now_iso()
        self.started_at: str | None = None
        self.finished_at: str | None = None
        self.current_profile: str | None = None
        self._stop = threading.Event()

    def log(self, msg: str) -> None:
        ts = datetime.now().strftime("%H:%M:%S")
        self.logs.append(f"[{ts}] {msg}")

    def stop(self) -> None:
        self._stop.set()

    def stop_requested(self) -> bool:
        return self._stop.is_set()

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "status": self.status,
            "createdAt": self.created_at,
            "startedAt": self.started_at,
            "finishedAt": self.finished_at,
            "currentProfile": self.current_profile,
            "profiles": [p["envName"] for p in self.plans],
            "logs": list(self.logs),
        }


class JobManager:
    def __init__(self, api_base: str = "http://127.0.0.1:40000"):
        self.api_base = api_base
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()
        self._scheduled: dict[str, dict[str, Any]] = {}
        self._scheduler_started = False

    # ---- jobs ----
    def create_job(self, plans: list[dict[str, Any]], *, record_history: bool) -> Job:
        job = Job(plans, record_history=record_history)
        with self._lock:
            self._jobs[job.id] = job
        return job

    def start_job(self, job: Job) -> None:
        t = threading.Thread(target=self._run_job, args=(job,), daemon=True)
        t.start()

    def _run_job(self, job: Job) -> None:
        job.status = "running"
        job.started_at = _now_iso()
        is_live_parallel = False
        for plan in job.plans:
            for st in plan.get("steps") or []:
                if st.get("type") == "open_video_tiktok" and st.get("liveFull"):
                    is_live_parallel = True
                    break
            if is_live_parallel:
                break

        if is_live_parallel and len(job.plans) > 1:
            max_workers = min(LIVE_TIKTOK_MAX_PARALLEL, len(job.plans))
            job.log(
                f"Bắt đầu chạy {len(job.plans)} profile (song song cho live TikTok, tối đa {max_workers})."
            )
        else:
            job.log(f"Bắt đầu chạy {len(job.plans)} profile (tuần tự).")
        try:
            if is_live_parallel and len(job.plans) > 1:
                max_workers = min(LIVE_TIKTOK_MAX_PARALLEL, len(job.plans))

                def _run_one(p: dict[str, Any]) -> None:
                    env_name = p.get("envName", "")
                    try:
                        if job.stop_requested():
                            return
                        job.current_profile = env_name
                        run_plan(
                            p,
                            base_url=self.api_base,
                            log=job.log,
                            close_after=True,
                            stop_check=job.stop_requested,
                        )
                        if job.record_history and p.get("signature"):
                            record_session_completed(p)
                        job.log(f"[{env_name}] Hoàn thành.")
                    except Exception as exc:
                        job.log(f"[{env_name}] LỖI: {exc}")

                with ThreadPoolExecutor(max_workers=max_workers) as ex:
                    futures = [ex.submit(_run_one, plan) for plan in job.plans]
                    for fut in as_completed(futures):
                        if job.stop_requested():
                            break
            else:
                for plan in job.plans:
                    if job.stop_requested():
                        job.status = "stopped"
                        job.log("Đã dừng theo yêu cầu.")
                        break
                    job.current_profile = plan["envName"]
                    try:
                        run_plan(
                            plan,
                            base_url=self.api_base,
                            log=job.log,
                            close_after=True,
                            stop_check=job.stop_requested,
                        )
                        if job.record_history and plan.get("signature"):
                            record_session_completed(plan)
                        job.log(f"[{plan['envName']}] Hoàn thành.")
                    except Exception as exc:
                        job.log(f"[{plan['envName']}] LỖI: {exc}")

            if job.status == "running":
                job.status = "done"
        except Exception as exc:
            job.status = "error"
            job.log(f"Lỗi job: {exc}")
        finally:
            job.current_profile = None
            job.finished_at = _now_iso()

    def get_job(self, job_id: str) -> Job | None:
        return self._jobs.get(job_id)

    def list_jobs(self) -> list[dict[str, Any]]:
        with self._lock:
            jobs = list(self._jobs.values())
        jobs.sort(key=lambda j: j.created_at, reverse=True)
        return [
            {k: v for k, v in j.to_dict().items() if k != "logs"} for j in jobs
        ]

    # ---- plans ----
    def build_auto_plans(self, profiles: list[dict[str, str]]) -> list[dict[str, Any]]:
        history = load_history()
        batch_used: set[str] = set()
        plans = []
        for p in profiles:
            plan = build_session_plan(
                p["envName"],
                p["envId"],
                history=history,
                batch_used_blueprints=batch_used,
            )
            batch_used.add(plan["blueprintFp"])
            plans.append(plan)
        return plans

    # ---- scheduling ----
    def schedule_plans(
        self,
        run_at: datetime,
        plans: list[dict[str, Any]],
        *,
        record_history: bool,
    ) -> list[str]:
        """Hẹn từng profile riêng; giờ chạy lệch nhau theo thời lượng ước tính (tuần tự)."""
        ids: list[str] = []
        t = _as_local_aware(run_at)
        for plan in plans:
            sched_id = uuid.uuid4().hex[:12]
            name = plan["envName"]
            self._scheduled[sched_id] = {
                "id": sched_id,
                "runAt": t,
                "plans": [plan],
                "recordHistory": record_history,
                "profiles": [name],
                "profile": name,
                "status": "scheduled",
                "jobId": None,
            }
            ids.append(sched_id)
            t = t + timedelta(seconds=estimate_plan_seconds(plan))
        self._ensure_scheduler()
        return ids

    def list_schedules(self) -> list[dict[str, Any]]:
        out = []
        for s in self._scheduled.values():
            out.append(
                {
                    "id": s["id"],
                    "runAt": s["runAt"].isoformat(),
                    "profile": s.get("profile") or (s["profiles"][0] if s["profiles"] else ""),
                    "profiles": s["profiles"],
                    "status": s["status"],
                    "jobId": s["jobId"],
                }
            )
        out.sort(key=lambda x: x["runAt"])
        return out

    def cancel_schedule(self, sched_id: str) -> bool:
        s = self._scheduled.get(sched_id)
        if s and s["status"] == "scheduled":
            s["status"] = "cancelled"
            return True
        return False

    def _ensure_scheduler(self) -> None:
        if self._scheduler_started:
            return
        self._scheduler_started = True
        t = threading.Thread(target=self._scheduler_loop, daemon=True)
        t.start()

    def _scheduler_loop(self) -> None:
        import time

        while True:
            now = datetime.now().astimezone()
            for s in list(self._scheduled.values()):
                if s["status"] != "scheduled":
                    continue
                run_at = _as_local_aware(s["runAt"])
                if now >= run_at:
                    job = self.create_job(
                        s["plans"], record_history=s["recordHistory"]
                    )
                    s["status"] = "launched"
                    s["jobId"] = job.id
                    self.start_job(job)
            time.sleep(5)
