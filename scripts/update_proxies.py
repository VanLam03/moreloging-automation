#!/usr/bin/env python3
"""Cập nhật IP proxy trong MoreLogin (giữ port, user, pass).

  python scripts/update_proxies.py --dry-run
  python scripts/update_proxies.py
"""

from __future__ import annotations

import argparse
import re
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

from lib.morelogin_api import API_BASE, list_all_profiles, parse_proxy_endpoint
from scripts.assign_proxies import _post, proxy_payload

# IPv4 cũ → IPv4 mới (từ nhà cung cấp, 07/06/26)
IP_REPLACEMENTS: dict[str, str] = {
    "183.80.3.199": "58.187.254.194",
    "42.112.100.148": "1.55.197.159",
    "118.70.94.105": "58.187.199.170",
    "42.114.150.28": "113.22.132.17",
    "183.80.3.220": "1.55.197.157",
    "183.80.85.98": "58.187.254.125",
    "58.186.89.61": "1.55.196.203",
    "1.53.7.242": "42.112.176.64",
    "58.186.108.130": "58.187.217.166",
    "183.80.29.168": "1.55.197.14",
    "183.81.104.139": "42.117.119.177",
    "42.116.87.228": "1.55.197.51",
    "42.112.233.198": "1.55.196.241",
    "183.80.29.146": "58.187.212.46",
    "183.81.104.141": "183.80.163.19",
}


def port_from_proxy(proxy: dict) -> int:
    _, port = parse_proxy_endpoint(proxy)
    if port and str(port).isdigit():
        return int(port)
    name = proxy.get("proxyName", "")
    m = re.search(r":(\d+)$", name)
    if m:
        return int(m.group(1))
    raise ValueError(f"Không lấy được port cho {proxy.get('proxyName')}")


def update_payload(proxy: dict, new_ip: str) -> dict:
    port = port_from_proxy(proxy)
    return {
        "id": int(proxy["id"]),
        "proxyIp": new_ip,
        "proxyPort": port,
        "proxyName": f"http://{new_ip}:{port}",
        "proxyType": proxy.get("proxyType", 0),
        "proxyProvider": int(proxy.get("proxyProvider", 0)),
        "username": proxy.get("username", ""),
        "password": proxy.get("password", ""),
        "country": proxy.get("countryCode", "VN"),
        "city": "",
        "encryptionType": 0,
        "ipMonitor": False,
        "ipChangeAction": 0,
        "refreshUrl": proxy.get("refreshUrl") or "",
    }


def refresh_profile_proxies(proxies_by_id: dict[str, dict]) -> None:
    """Gán lại proxy đã cập nhật cho profile đang dùng proxy đó."""
    profiles = list_all_profiles(name_pattern=r"^P-\d+$")
    for prof in profiles:
        px = prof.get("proxy") or {}
        pid = str(px.get("id", ""))
        if not pid or pid not in proxies_by_id:
            continue
        updated = proxies_by_id[pid]
        _post(
            "/api/env/setProxy/batch",
            {"envIds": [prof["id"]], "proxy": proxy_payload(updated)},
        )
        print(f"  ↻ {prof['envName']} → {updated.get('proxyName')}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Cập nhật IP proxy MoreLogin")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--no-refresh-profiles", action="store_true")
    args = parser.parse_args()

    data = _post("/api/proxyInfo/page", {"pageNo": 1, "pageSize": 100})["data"]
    rows = data.get("dataList") or []

    updated_proxies: dict[str, dict] = {}
    print(f"Cập nhật {len(IP_REPLACEMENTS)} IP proxy\n")

    for proxy in rows:
        old_ip = (proxy.get("proxyIp") or "").strip()
        new_ip = IP_REPLACEMENTS.get(old_ip)
        if not new_ip:
            if old_ip in IP_REPLACEMENTS.values():
                print(f"  = {old_ip} (đã là IP mới, bỏ qua)")
            else:
                print(f"  ? {old_ip} — không có trong bảng đổi IP")
            continue

        port = port_from_proxy(proxy)
        print(f"  {old_ip}:{port}  →  {new_ip}:{port}")

        if args.dry_run:
            merged = dict(proxy)
            merged["proxyIp"] = new_ip
            merged["proxyName"] = f"http://{new_ip}:{port}"
            updated_proxies[str(proxy["id"])] = merged
            continue

        payload = update_payload(proxy, new_ip)
        _post("/api/proxyInfo/update", payload)
        merged = dict(proxy)
        merged.update(
            {
                "proxyIp": new_ip,
                "proxyName": payload["proxyName"],
                "exportIp": new_ip,
            }
        )
        updated_proxies[str(proxy["id"])] = merged
        print(f"    ✓ đã cập nhật id={proxy['id']}")

    if args.dry_run:
        print("\n(dry-run — chưa ghi MoreLogin)")
        return 0

    if not args.no_refresh_profiles and updated_proxies:
        print("\nGán lại proxy cho profile:")
        refresh_profile_proxies(updated_proxies)

    print(f"\nHoàn tất — {len(updated_proxies)} proxy.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
