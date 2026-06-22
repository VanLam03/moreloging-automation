#!/usr/bin/env python3
"""Gán proxy cho profile — 1 proxy / 3 profile.

  python scripts/assign_proxies.py
  python scripts/assign_proxies.py --dry-run
  python scripts/assign_proxies.py --verify   # chỉ gán proxy start được (khuyến nghị)
"""

from __future__ import annotations

import argparse
import re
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

from lib.morelogin_api import API_BASE, list_all_profiles, parse_proxy_endpoint

PROFILES_PER_PROXY = 3
PROFILE_PATTERN = r"^P-\d+$"
VERIFY_PROFILE = "P-1"


def _post(path: str, payload: dict, *, strict: bool = True) -> dict:
    resp = requests.post(f"{API_BASE}{path}", json=payload, timeout=60)
    resp.raise_for_status()
    body = resp.json()
    if strict and body.get("code") != 0:
        raise RuntimeError(body.get("msg") or f"API {path} failed")
    return body


def verify_proxy(proxy: dict, env_id: str) -> tuple[bool, str]:
    """Thử start profile với proxy — trả (ok, message)."""
    _post("/api/env/setProxy/batch", {"envIds": [env_id], "proxy": proxy_payload(proxy)})
    result = _post("/api/env/start", {"envId": env_id}, strict=False)
    ok = result.get("code") == 0
    msg = result.get("msg") or "OK"
    _post("/api/env/close", {"envId": env_id}, strict=False)
    return ok, msg


def filter_working_proxies(proxies: list[dict], env_id: str) -> list[dict]:
    working: list[dict] = []
    print(f"Đang kiểm tra {len(proxies)} proxy (start thử qua {VERIFY_PROFILE})...\n")
    for proxy in proxies:
        name = proxy.get("proxyName", "")
        ok, msg = verify_proxy(proxy, env_id)
        label = "OK  " if ok else "FAIL"
        print(f"  {label}  {name}  ->  {msg}")
        if ok:
            working.append(proxy)
        time.sleep(1)
    print()
    return working


def list_all_proxies() -> list[dict]:
    data = _post("/api/proxyInfo/page", {"pageNo": 1, "pageSize": 100})["data"]
    rows = data.get("dataList") or []
    rows.sort(key=lambda p: p.get("proxyName", ""))
    return rows


def list_normal_proxies() -> list[dict]:
    normal = [p for p in list_all_proxies() if p.get("proxyCheckStatus") == 1]
    return normal


def proxy_payload(proxy: dict) -> dict:
    host, port = parse_proxy_endpoint(proxy)
    return {
        "proxyId": int(proxy["id"]),
        "proxyIp": host,
        "proxyPort": int(port),
        "proxyType": proxy.get("proxyType", 0),
        "proxyProvider": str(proxy.get("proxyProvider", 0)),
        "proxyName": proxy.get("proxyName", ""),
        "username": proxy.get("username", ""),
        "password": proxy.get("password", ""),
        "country": proxy.get("countryCode", "VN"),
        "refreshUrl": proxy.get("refreshUrl") or "",
        "ipMonitor": False,
        "ipChangeAction": 0,
    }


def profile_sort_key(name: str) -> int:
    m = re.search(r"P-(\d+)", name)
    return int(m.group(1)) if m else 0


def build_assignments(profiles: list[dict], proxies: list[dict]) -> list[tuple[dict, list[dict]]]:
    names = sorted([p for p in profiles if re.match(PROFILE_PATTERN, p.get("envName", ""))],
                   key=lambda p: profile_sort_key(p["envName"]))
    needed = (len(names) + PROFILES_PER_PROXY - 1) // PROFILES_PER_PROXY
    if len(proxies) < needed:
        raise RuntimeError(
            f"Cần {needed} proxy Normal nhưng chỉ có {len(proxies)}. "
            f"({len(names)} profile, {PROFILES_PER_PROXY} profile/proxy)"
        )

    out: list[tuple[dict, list[dict]]] = []
    for i in range(0, len(names), PROFILES_PER_PROXY):
        chunk = names[i : i + PROFILES_PER_PROXY]
        proxy = proxies[i // PROFILES_PER_PROXY]
        out.append((proxy, chunk))
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Gán proxy Normal cho profile (1 proxy / 3 profile)")
    parser.add_argument("--dry-run", action="store_true", help="Chỉ in kế hoạch, không gán")
    parser.add_argument(
        "--verify",
        action="store_true",
        help="Start thử từng proxy trước khi gán (tránh proxy báo Normal nhưng chết)",
    )
    parser.add_argument(
        "--all-proxies",
        action="store_true",
        help="Khi --verify: test cả proxy Failed (không chỉ Normal)",
    )
    args = parser.parse_args()

    try:
        profiles = list_all_profiles(name_pattern=PROFILE_PATTERN)
        proxies = list_all_proxies() if args.all_proxies else list_normal_proxies()
        if args.verify:
            test_profile = next(p for p in profiles if p.get("envName") == VERIFY_PROFILE)
            _post("/api/env/close", {"envId": test_profile["id"]}, strict=False)
            proxies = filter_working_proxies(proxies, test_profile["id"])
            if not proxies:
                raise RuntimeError(
                    "Không có proxy nào start được. Vào MoreLogin → Proxy → Check lại hoặc thêm proxy mới."
                )
        plan = build_assignments(profiles, proxies)
    except Exception as exc:
        print(f"Lỗi: {exc}", file=sys.stderr)
        return 1

    print(f"Kế hoạch gán: {len(plan)} proxy × {PROFILES_PER_PROXY} profile\n")
    for proxy, chunk in plan:
        names = ", ".join(p["envName"] for p in chunk)
        print(f"  {proxy['proxyName']}  →  {names}")

    if args.dry_run:
        print("\n(dry-run — chưa gán)")
        return 0

    print()
    for proxy, chunk in plan:
        env_ids = [p["id"] for p in chunk]
        _post("/api/env/setProxy/batch", {"envIds": env_ids, "proxy": proxy_payload(proxy)})
        print(f"✓ Đã gán {proxy['proxyName']} → {', '.join(p['envName'] for p in chunk)}")

    print(f"\nHoàn tất — {len(profiles)} profile.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
