"""Chọn kịch bản session không trùng giữa profile và không lặp lịch sử gần đây."""

from __future__ import annotations

import hashlib
import json
import random
import re
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote_plus

from lib.paths import HISTORY_PATH, PERSONAS_PATH, TASK_POOL_PATH
from lib.wordlists import read_keywords, read_video_links

STATE_PATH = HISTORY_PATH

HISTORY_SESSIONS_KEEP = 12
MAX_SAME_CATEGORY_IN_ROW = 2


def _load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _save_history(state: dict[str, Any]) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def load_history() -> dict[str, Any]:
    if not STATE_PATH.exists():
        return {"profiles": {}, "global": {"usedBlueprints": []}}
    return _load_json(STATE_PATH)


def list_profiles_from_api(
    base_url: str = "http://127.0.0.1:40000",
    name_pattern: str = r"^P-\d+$",
) -> list[dict[str, str]]:
    import requests

    resp = requests.post(
        f"{base_url}/api/env/page",
        json={"pageNo": 1, "pageSize": 100},
        timeout=30,
    )
    resp.raise_for_status()
    body = resp.json()
    if body.get("code") != 0:
        raise RuntimeError(body.get("msg") or "API env/page failed")

    pattern = re.compile(name_pattern)
    profiles: list[dict[str, str]] = []
    for row in body["data"]["dataList"]:
        name = row["envName"]
        if pattern.match(name):
            profiles.append({"envId": row["id"], "envName": name})
    profiles.sort(key=lambda p: p["envName"])
    return profiles


def _resolve_task(
    template: dict[str, Any],
    pool: dict[str, Any],
    persona: dict[str, Any],
    profile_history: dict[str, Any],
    rng: random.Random,
) -> dict[str, Any]:
    task = deepcopy(template)
    used_queries: set[str] = set(profile_history.get("recentQueries", []))

    if task["type"] == "search":
        keywords = read_keywords()
        if keywords:
            candidates = keywords
        else:
            query_pool_name = task.get("queryPool", "music")
            candidates = list(pool["searchQueries"].get(query_pool_name, []))
            bias = persona.get("queryBias", [])
            if query_pool_name != "specific" and bias:
                biased: list[str] = []
                for b in bias:
                    if b == query_pool_name:
                        biased.extend(pool["searchQueries"].get(b, []))
                if biased:
                    candidates = biased + [c for c in candidates if c not in biased]

        fresh = [q for q in candidates if q not in used_queries]
        query = rng.choice(fresh or candidates)
        task["query"] = query
        task["random"] = bool(keywords)
        task["url"] = (
            f"{pool['sites']['youtube']}/results?search_query={quote_plus(query)}"
        )

    elif task["type"] == "home_browse":
        task["url"] = pool["sites"]["youtube"]
        task["durationSec"] = rng.choice(pool["browseDurationsSec"])

    elif task["type"] == "results_browse":
        task["durationSec"] = rng.choice(pool["browseDurationsSec"])
        task["scrollTimes"] = rng.randint(2, 4)

    elif task["type"] == "watch_first":
        watch_pool = task.get("watchPool")
        durations = pool["watchDurationsSec"]
        if watch_pool == "long":
            durations = [d for d in durations if d >= 300] or durations
        else:
            durations = [d for d in durations if d < 420] or durations
        task["durationSec"] = rng.choice(durations)

    elif task["type"] == "open_video":
        links = read_video_links()
        if not links:
            raise ValueError("video_links.txt rỗng — hãy thêm link video.")
        task["url"] = rng.choice(links)
        task["random"] = True
        task["durationSec"] = rng.choice(pool["watchDurationsSec"])

    return task


def _session_signature(env_name: str, steps: list[dict[str, Any]]) -> str:
    payload = {
        "profile": env_name,
        "steps": [
            {
                "id": s["id"],
                "query": s.get("query"),
                "durationSec": s.get("durationSec"),
            }
            for s in steps
        ],
    }
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


def _blueprint_fingerprint(blueprint_ids: list[str]) -> str:
    return hashlib.sha256("|".join(blueprint_ids).encode()).hexdigest()[:12]


def pick_blueprint(
    pool: dict[str, Any],
    profile_name: str,
    history: dict[str, Any],
    batch_used_blueprints: set[str],
    rng: random.Random,
) -> list[str]:
    profiles_hist = history.setdefault("profiles", {})
    prof = profiles_hist.setdefault(profile_name, {"sessions": [], "recentQueries": []})
    used_sigs = {s["signature"] for s in prof.get("sessions", [])}
    used_blueprints = {
        s.get("blueprintFp")
        for s in prof.get("sessions", [])
        if s.get("blueprintFp")
    } | batch_used_blueprints

    blueprints = pool["sessionBlueprints"]
    persona = _load_json(PERSONAS_PATH).get(profile_name) or _load_json(PERSONAS_PATH)["default"]

    scored: list[tuple[float, list[str]]] = []
    for bp in blueprints:
        fp = _blueprint_fingerprint(bp)
        if fp in used_blueprints:
            continue
        score = rng.random()
        categories = []
        templates = {t["id"]: t for t in pool["taskTemplates"]}
        for tid in bp:
            categories.append(templates[tid].get("category", ""))
        pref = persona.get("preferredCategories", [])
        score += sum(0.15 for c in categories if c in pref)
        scored.append((score, bp))

    if not scored:
        scored = [(rng.random(), rng.choice(blueprints)) for _ in blueprints]

    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[0][1]


def build_session_plan(
    env_name: str,
    env_id: str,
    *,
    seed: int | None = None,
    history: dict[str, Any] | None = None,
    batch_used_blueprints: set[str] | None = None,
) -> dict[str, Any]:
    pool = _load_json(TASK_POOL_PATH)
    personas = _load_json(PERSONAS_PATH)
    history = history if history is not None else load_history()
    batch_used_blueprints = batch_used_blueprints or set()

    rng = random.Random(seed if seed is not None else f"{env_name}-{datetime.now(timezone.utc).date()}")

    persona = personas.get(env_name, personas["default"])
    prof_hist = history.setdefault("profiles", {}).setdefault(
        env_name, {"sessions": [], "recentQueries": []}
    )

    blueprint = pick_blueprint(pool, env_name, history, batch_used_blueprints, rng)
    templates = {t["id"]: t for t in pool["taskTemplates"]}

    steps: list[dict[str, Any]] = []
    last_url = pool["sites"]["youtube"]
    for tid in blueprint:
        if tid not in templates:
            continue
        step = _resolve_task(templates[tid], pool, persona, prof_hist, rng)
        if step["type"] == "results_browse" and steps and steps[-1].get("url"):
            step["url"] = steps[-1]["url"]
        elif step["type"] in ("home_browse", "search") and step.get("url"):
            last_url = step["url"]
        steps.append(step)

    signature = _session_signature(env_name, steps)
    attempts = 0
    while signature in {s["signature"] for s in prof_hist.get("sessions", [])} and attempts < 8:
        rng = random.Random(rng.randint(0, 2**31))
        blueprint = pick_blueprint(pool, env_name, history, batch_used_blueprints, rng)
        steps = []
        for tid in blueprint:
            step = _resolve_task(templates[tid], pool, persona, prof_hist, rng)
            if step["type"] == "results_browse" and steps and steps[-1].get("url"):
                step["url"] = steps[-1]["url"]
            steps.append(step)
        signature = _session_signature(env_name, steps)
        attempts += 1

    plan = {
        "envId": env_id,
        "envName": env_name,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "signature": signature,
        "blueprintFp": _blueprint_fingerprint(blueprint),
        "blueprint": blueprint,
        "steps": steps,
    }
    return plan


def plan_batch(
    profile_names: list[str] | None = None,
    *,
    api_base: str = "http://127.0.0.1:40000",
) -> dict[str, Any]:
    profiles = list_profiles_from_api(api_base)
    if profile_names:
        wanted = set(profile_names)
        profiles = [p for p in profiles if p["envName"] in wanted]

    history = load_history()
    batch_used: set[str] = set()
    plans: list[dict[str, Any]] = []

    for p in profiles:
        plan = build_session_plan(
            p["envName"],
            p["envId"],
            history=history,
            batch_used_blueprints=batch_used,
        )
        batch_used.add(plan["blueprintFp"])
        plans.append(plan)

    return {
        "plannedAt": datetime.now(timezone.utc).isoformat(),
        "profileCount": len(plans),
        "plans": plans,
    }


def record_session_completed(plan: dict[str, Any]) -> None:
    history = load_history()
    name = plan["envName"]
    prof = history.setdefault("profiles", {}).setdefault(
        name, {"sessions": [], "recentQueries": []}
    )

    sessions: list[dict[str, Any]] = prof.setdefault("sessions", [])
    sessions.insert(
        0,
        {
            "signature": plan["signature"],
            "blueprintFp": plan.get("blueprintFp"),
            "completedAt": datetime.now(timezone.utc).isoformat(),
            "stepIds": [s["id"] for s in plan["steps"]],
        },
    )
    prof["sessions"] = sessions[:HISTORY_SESSIONS_KEEP]

    queries = [s.get("query") for s in plan["steps"] if s.get("query")]
    recent = prof.get("recentQueries", [])
    for q in queries:
        if q in recent:
            recent.remove(q)
        recent.insert(0, q)
    prof["recentQueries"] = recent[:30]

    _save_history(history)
