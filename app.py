#!/usr/bin/env python3
"""Giao diện điều khiển MoreLogin Automation.

  pip install -r requirements.txt
  playwright install chromium
  python app.py
  → mở http://127.0.0.1:5000
"""

from __future__ import annotations

import json
import sys
from datetime import datetime

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from flask import Flask, Response, jsonify, request, send_from_directory

from lib.jobs import JobManager, build_custom_plan, wordlist_revision
from lib.paths import (
    KEYWORDS_PATH,
    ROOT,
    STATE_DIR,
    TASK_POOL_PATH,
    UI_STATE_PATH,
    VIDEO_COMMENTS_PATH,
    VIDEO_LINKS_PATH,
    TIKTOK_LINKS_PATH,
    CHANNELS_PATH,
    FARMING_PATH,
)
from lib.playback import DEFAULT_PLAYBACK, normalize_playback
from lib.planner import list_profiles_from_api
from lib.profile_export import export_by_names

API_BASE = "http://127.0.0.1:40000"

app = Flask(__name__, static_folder=str(ROOT / "static"))
manager = JobManager(api_base=API_BASE)


@app.after_request
def add_no_cache_headers(resp):
    # Tránh trình duyệt giữ bản JS/CSS/HTML cũ trong lúc phát triển.
    if request.path == "/" or request.path.startswith("/static/"):
        resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        resp.headers["Pragma"] = "no-cache"
        resp.headers["Expires"] = "0"
    return resp


@app.get("/")
def index():
    return send_from_directory(ROOT / "templates", "index.html")


@app.get("/api/profiles")
def api_profiles():
    try:
        profiles = list_profiles_from_api(API_BASE)
        return jsonify({"ok": True, "profiles": profiles})
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502


@app.post("/api/profiles/export")
def api_profiles_export():
    body = request.get_json(force=True) or {}
    names = body.get("profiles") or []
    if not names:
        return jsonify({"ok": False, "error": "Chưa chọn profile nào."}), 400
    try:
        data, filename = export_by_names(
            names,
            base_url=API_BASE,
            include_passwords=bool(body.get("includePasswords", True)),
            with_detail=bool(body.get("withDetail", True)),
        )
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502

    return Response(
        data,
        mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/config")
def api_config():
    pool = json.loads(TASK_POOL_PATH.read_text(encoding="utf-8"))
    return jsonify(
        {
            "ok": True,
            "searchQueries": pool.get("searchQueries", {}),
            "browseDurationsSec": pool.get("browseDurationsSec", []),
            "watchDurationsSec": pool.get("watchDurationsSec", []),
            "stepTypes": [
                {"type": "home_browse", "label": "Lướt trang chủ"},
                {"type": "search", "label": "Tìm kiếm từ khóa"},
                {"type": "results_browse", "label": "Lướt kết quả"},
                {"type": "watch_first", "label": "Xem video đầu tiên"},
                {"type": "open_video", "label": "Mở video (link từ file)"},
                {"type": "open_video_tiktok", "label": "Mở video TikTok (link từ file)"},
                {"type": "find_channel", "label": "Tìm kênh"},
                {"type": "interaction_farming", "label": "Cày tương tác"},
            ],
            "wordlistRev": wordlist_revision(),
            "playbackDefaults": DEFAULT_PLAYBACK,
        }
    )


def _resolve_profiles(selected_names: list[str]) -> list[dict[str, str]]:
    all_profiles = list_profiles_from_api(API_BASE)
    by_name = {p["envName"]: p for p in all_profiles}
    out = []
    for name in selected_names:
        if name in by_name:
            out.append(by_name[name])
    return out


def _attach_run_options(plans: list[dict], body: dict) -> None:
    human_mode = body.get("humanMode", True)
    playback = normalize_playback(body.get("playback"))
    for plan in plans:
        plan["humanMode"] = bool(human_mode)
        plan["playback"] = playback


def _build_plans(body: dict) -> list[dict]:
    """Dựng danh sách plan từ cấu hình theo từng profile.

    Hỗ trợ 2 dạng:
      - { "plans": [...] }  → dùng trực tiếp kế hoạch đã dựng sẵn (sau Thiết lập)
      - { "tasks": [ {profile, mode, steps?}, ... ] }  → tự dựng (random resolve tại đây)
    """
    prebuilt = body.get("plans")
    if prebuilt:
        if not isinstance(prebuilt, list):
            raise ValueError("plans không hợp lệ.")
        valid = [p for p in prebuilt if p.get("envId") and p.get("steps")]
        if not valid:
            raise ValueError("Không có kế hoạch hợp lệ nào.")
        _attach_run_options(valid, body)
        return valid

    tasks = body.get("tasks")
    if not tasks:
        raise ValueError("Chưa có profile nào được đưa vào lượt chạy.")

    all_profiles = list_profiles_from_api(API_BASE)
    by_name = {p["envName"]: p for p in all_profiles}

    # Build trước các plan auto để planner dedup blueprint trong cùng batch.
    auto_profiles = [
        by_name[t["profile"]]
        for t in tasks
        if t.get("mode") == "auto" and t.get("profile") in by_name
    ]
    auto_map: dict[str, dict] = {}
    if auto_profiles:
        for plan in manager.build_auto_plans(auto_profiles):
            auto_map[plan["envName"]] = plan

    plans: list[dict] = []
    for t in tasks:
        name = t.get("profile")
        prof = by_name.get(name)
        if not prof:
            continue
        if t.get("mode") == "auto":
            if name in auto_map:
                plans.append(auto_map[name])
        else:
            steps_spec = t.get("steps", [])
            if not steps_spec:
                raise ValueError(f"Profile {name}: chế độ tùy chỉnh cần ít nhất 1 bước.")
            plans.append(build_custom_plan(prof["envId"], name, steps_spec))

    if not plans:
        raise ValueError("Không có profile hợp lệ nào để chạy.")
    _attach_run_options(plans, body)
    return plans


@app.post("/api/preview")
def api_preview():
    body = request.get_json(force=True)
    try:
        plans = _build_plans(body)
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    return jsonify({"ok": True, "plans": plans})


@app.post("/api/run")
def api_run():
    body = request.get_json(force=True)
    try:
        plans = _build_plans(body)
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400

    job = manager.create_job(plans, record_history=True)
    manager.start_job(job)
    return jsonify({"ok": True, "jobId": job.id})


@app.post("/api/schedule")
def api_schedule():
    body = request.get_json(force=True)
    run_at_raw = body.get("runAt")
    if not run_at_raw:
        return jsonify({"ok": False, "error": "Thiếu thời gian chạy (runAt)."}), 400
    try:
        # "2026-06-08T08:27:50" — giờ địa phương (không có Z)
        local_dt = datetime.fromisoformat(run_at_raw)
        run_at = local_dt.astimezone() if local_dt.tzinfo is None else local_dt
        if run_at <= datetime.now().astimezone():
            return jsonify({"ok": False, "error": "Giờ hẹn đã qua — bấm Thiết lập lại."}), 400
        plans = _build_plans(body)
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400

    sched_ids = manager.schedule_plans(run_at, plans, record_history=True)
    return jsonify({"ok": True, "scheduleIds": sched_ids, "scheduleId": sched_ids[0] if sched_ids else None})


@app.get("/api/jobs")
def api_jobs():
    return jsonify({"ok": True, "jobs": manager.list_jobs()})


@app.get("/api/jobs/<job_id>")
def api_job_detail(job_id: str):
    job = manager.get_job(job_id)
    if not job:
        return jsonify({"ok": False, "error": "Không tìm thấy job."}), 404
    return jsonify({"ok": True, "job": job.to_dict()})


@app.post("/api/jobs/<job_id>/stop")
def api_job_stop(job_id: str):
    job = manager.get_job(job_id)
    if not job:
        return jsonify({"ok": False, "error": "Không tìm thấy job."}), 404
    job.stop()
    return jsonify({"ok": True})


WORDLISTS = {
    "keywords": KEYWORDS_PATH,
    "videos": VIDEO_LINKS_PATH,
    "video_comments": VIDEO_COMMENTS_PATH,
    "tiktok_links": TIKTOK_LINKS_PATH,
    "channels": CHANNELS_PATH,
    "farming": FARMING_PATH,
}


@app.get("/api/state")
def api_get_state():
    if UI_STATE_PATH.exists():
        try:
            return jsonify({"ok": True, "state": json.loads(UI_STATE_PATH.read_text(encoding="utf-8"))})
        except Exception:
            pass
    return jsonify({"ok": True, "state": None})


@app.post("/api/state")
def api_save_state():
    body = request.get_json(force=True)
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    UI_STATE_PATH.write_text(json.dumps(body, ensure_ascii=False, indent=2), encoding="utf-8")
    return jsonify({"ok": True})


@app.get("/api/wordlist/<name>")
def api_get_wordlist(name: str):
    path = WORDLISTS.get(name)
    if not path:
        return jsonify({"ok": False, "error": "Danh sách không hợp lệ."}), 404
    content = path.read_text(encoding="utf-8") if path.exists() else ""
    return jsonify({"ok": True, "content": content})


@app.post("/api/wordlist/<name>")
def api_save_wordlist(name: str):
    path = WORDLISTS.get(name)
    if not path:
        return jsonify({"ok": False, "error": "Danh sách không hợp lệ."}), 404
    body = request.get_json(force=True)
    path.write_text(body.get("content", ""), encoding="utf-8")
    return jsonify({"ok": True, "wordlistRev": wordlist_revision()})


@app.get("/api/schedules")
def api_schedules():
    return jsonify({"ok": True, "schedules": manager.list_schedules()})


@app.post("/api/schedules/<sched_id>/cancel")
def api_schedule_cancel(sched_id: str):
    ok = manager.cancel_schedule(sched_id)
    return jsonify({"ok": ok})


if __name__ == "__main__":
    print("Mở giao diện tại: http://127.0.0.1:5000")
    app.run(host="0.0.0.0", port=5000, debug=False, threaded=True)
