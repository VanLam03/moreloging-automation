#!/usr/bin/env python3
"""In danh sách proxy trong MoreLogin (kèm user/pass)."""

from __future__ import annotations

import sys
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

from lib.morelogin_api import API_BASE, parse_proxy_endpoint

CHECK = {1: "Normal", 2: "Failed"}


def post(path: str, payload: dict) -> dict:
    resp = requests.post(f"{API_BASE}{path}", json=payload, timeout=30)
    resp.raise_for_status()
    return resp.json()


def main() -> int:
    px = post("/api/proxyInfo/page", {"pageNo": 1, "pageSize": 100})["data"]["dataList"]
    px.sort(key=lambda x: x.get("proxyName", ""))

    print("=== DANH SÁCH PROXY TRONG MORELOGIN ===\n")
    for i, p in enumerate(px, 1):
        host, port = parse_proxy_endpoint(p)
        st = CHECK.get(p.get("proxyCheckStatus"), str(p.get("proxyCheckStatus")))
        print(f"{i}. {p.get('proxyName', '')}")
        print(f"   Host: {host or p.get('proxyIp', '')}")
        print(f"   Port: {port or p.get('proxyPort', '')}")
        print(f"   User: {p.get('username', '')}")
        print(f"   Pass: {p.get('password', '')}")
        print(f"   Trạng thái: {st}")
        print()

    prof = post("/api/env/page", {"pageNo": 1, "pageSize": 100})["data"]["dataList"]
    profiles = sorted(
        [x for x in prof if x.get("envName", "").startswith("P-")],
        key=lambda x: int(x["envName"].split("-")[1]),
    )
    print("=== PROFILE → PROXY ===\n")
    for p in profiles:
        x = p.get("proxy") or {}
        st = CHECK.get(x.get("proxyCheckStatus"), str(x.get("proxyCheckStatus")))
        name = x.get("proxyName") or "(không)"
        print(
            f"{p['envName']}: {name} | {st} | "
            f"user={x.get('username', '')} pass={x.get('password', '')}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
