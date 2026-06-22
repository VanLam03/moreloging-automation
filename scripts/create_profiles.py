#!/usr/bin/env python3
"""Tạo profile MoreLogin P-N và gán proxy (1 proxy / 3 profile).

  python scripts/create_profiles.py --count 10 --start 19
  python scripts/create_profiles.py --count 10 --start 19 --dry-run
  python scripts/create_profiles.py --count 10 --start 19 --no-assign
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

import requests

from lib.morelogin_api import API_BASE, list_all_profiles

PROFILE_PATTERN = re.compile(r"^P-(\d+)$")


def _post(path: str, payload: dict, *, strict: bool = True) -> dict:
    resp = requests.post(f"{API_BASE}{path}", json=payload, timeout=120)
    resp.raise_for_status()
    body = resp.json()
    if strict and body.get("code") != 0:
        raise RuntimeError(body.get("msg") or f"API {path} failed: {body}")
    return body


def existing_profile_numbers() -> set[int]:
    nums: set[int] = set()
    for p in list_all_profiles(name_pattern=r"^P-\d+$"):
        m = PROFILE_PATTERN.match(p.get("envName", ""))
        if m:
            nums.add(int(m.group(1)))
    return nums


def create_and_name(start: int, count: int) -> list[str]:
    taken = existing_profile_numbers()
    names: list[str] = []
    n = start
    while len(names) < count:
        if n not in taken:
            names.append(f"P-{n}")
        n += 1

    created: list[str] = []
    for name in names:
        body = _post(
            "/api/env/create/quick",
            {"browserTypeId": 1, "operatorSystemId": 1, "quantity": 1},
        )
        env_ids = body.get("data") or []
        if not env_ids:
            raise RuntimeError(f"Không nhận được envId khi tạo {name}")
        env_id = str(env_ids[0] if isinstance(env_ids, list) else env_ids)
        _post("/api/env/update", {"envId": env_id, "envName": name})
        print(f"✓ Đã tạo {name} (id={env_id})")
        created.append(name)
        time.sleep(0.5)
    return created


def main() -> int:
    parser = argparse.ArgumentParser(description="Tạo profile P-N và gán proxy")
    parser.add_argument("--count", type=int, default=10, help="Số profile cần tạo")
    parser.add_argument("--start", type=int, default=19, help="Số bắt đầu (vd: 19 → P-19)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--no-assign", action="store_true", help="Chỉ tạo, không gán proxy")
    args = parser.parse_args()

    if args.count < 1:
        print("count phải >= 1", file=sys.stderr)
        return 1

    planned: list[str] = []
    n = args.start
    taken = existing_profile_numbers()
    while len(planned) < args.count:
        if n not in taken:
            planned.append(f"P-{n}")
        n += 1

    print(f"Sẽ tạo {len(planned)} profile: {', '.join(planned)}\n")
    if args.dry_run:
        print("(dry-run — chưa tạo)")
        return 0

    try:
        created = create_and_name(args.start, args.count)
    except Exception as exc:
        print(f"Lỗi tạo profile: {exc}", file=sys.stderr)
        return 1

    print(f"\nĐã tạo {len(created)} profile.")
    if args.no_assign:
        return 0

    print("\n--- Gán proxy (1 proxy / 3 profile, --verify) ---\n")
    assign_script = ROOT / "scripts" / "assign_proxies.py"
    rc = subprocess.call(
        [sys.executable, str(assign_script), "--verify", "--all-proxies"],
        cwd=str(ROOT),
    )
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
