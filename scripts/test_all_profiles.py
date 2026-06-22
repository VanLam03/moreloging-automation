#!/usr/bin/env python3
"""Start thử từng profile — kiểm tra proxy."""

from __future__ import annotations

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

CHECK = {1: "Normal", 2: "Failed"}


def post(path: str, payload: dict) -> dict:
    resp = requests.post(f"{API_BASE}{path}", json=payload, timeout=120)
    resp.raise_for_status()
    return resp.json()


def main() -> int:
    profiles = list_all_profiles(name_pattern=r"^P-\d+$")
    profiles.sort(key=lambda p: int(p["envName"].split("-")[1]))

    print(f"=== Test start {len(profiles)} profile ===\n")
    ok_list: list[str] = []
    fail_list: list[tuple[str, str, str]] = []

    for prof in profiles:
        name = prof["envName"]
        px = prof.get("proxy") or {}
        proxy_name = px.get("proxyName", "(không proxy)")
        proxy_st = CHECK.get(px.get("proxyCheckStatus"), "?")

        post("/api/env/close", {"envId": prof["id"]})
        time.sleep(0.5)

        result = post("/api/env/start", {"envId": prof["id"]})
        success = result.get("code") == 0
        msg = result.get("msg") or "OK"

        if success:
            port = result.get("data", {}).get("debugPort", "?")
            print(f"OK   {name}  |  {proxy_name}  |  debugPort={port}")
            ok_list.append(name)
            post("/api/env/close", {"envId": prof["id"]})
        else:
            print(f"FAIL {name}  |  {proxy_name}  |  {msg}  (check={proxy_st})")
            fail_list.append((name, proxy_name, msg))
            post("/api/env/close", {"envId": prof["id"]})
        time.sleep(1)

    print(f"\n=== KẾT QUẢ ===")
    print(f"OK:   {len(ok_list)}/{len(profiles)}")
    print(f"FAIL: {len(fail_list)}/{len(profiles)}")

    if ok_list:
        print("\nProfile OK:", ", ".join(ok_list))
    if fail_list:
        print("\nProfile LỖI:")
        seen_proxy: set[str] = set()
        for name, proxy, msg in fail_list:
            print(f"  {name}: {proxy} → {msg}")
            seen_proxy.add(proxy)
        print("\nProxy có profile lỗi:")
        for p in sorted(seen_proxy):
            print(f"  {p}")

    return 0 if not fail_list else 1


if __name__ == "__main__":
    raise SystemExit(main())
