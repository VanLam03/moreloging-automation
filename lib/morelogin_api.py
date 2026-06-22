"""Gọi MoreLogin Local API — lấy danh sách profile."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

import requests

API_BASE = "http://127.0.0.1:40000"

PROXY_TYPE_NAMES = {
    0: "http",
    1: "https",
    2: "socks5",
    3: "ssh",
}

BROWSER_NAMES = {1: "Chrome", 2: "Firefox"}
OS_NAMES = {1: "Windows", 2: "macOS", 3: "Android", 4: "iOS"}


def _post(path: str, payload: dict[str, Any], *, base_url: str = API_BASE) -> dict[str, Any]:
    resp = requests.post(f"{base_url}{path}", json=payload, timeout=60)
    resp.raise_for_status()
    body = resp.json()
    if body.get("code") != 0:
        raise RuntimeError(body.get("msg") or f"API {path} failed")
    return body


def list_profiles_page(
    page_no: int = 1,
    page_size: int = 100,
    *,
    base_url: str = API_BASE,
) -> dict[str, Any]:
    return _post("/api/env/page", {"pageNo": page_no, "pageSize": page_size}, base_url=base_url)["data"]


def list_all_profiles(
    *,
    name_pattern: str | None = None,
    base_url: str = API_BASE,
) -> list[dict[str, Any]]:
    """Lấy toàn bộ profile (phân trang). Mỗi phần tử gồm id, envName, proxy…"""
    pattern = re.compile(name_pattern) if name_pattern else None
    rows: list[dict[str, Any]] = []
    page_no = 1
    page_size = 100

    while True:
        data = list_profiles_page(page_no, page_size, base_url=base_url)
        batch = data.get("dataList") or []
        if not batch:
            break
        for row in batch:
            if pattern and not pattern.match(row.get("envName", "")):
                continue
            rows.append(row)
        total = int(data.get("total") or 0)
        if page_no * page_size >= total:
            break
        page_no += 1

    rows.sort(key=lambda r: r.get("envName", ""))
    return rows


def get_profile_detail(env_id: str, *, base_url: str = API_BASE) -> dict[str, Any]:
    return _post("/api/env/detail", {"envId": env_id}, base_url=base_url)["data"]


def parse_proxy_endpoint(proxy: dict[str, Any] | None) -> tuple[str, str]:
    """Trả (host, port) từ object proxy."""
    if not proxy:
        return "", ""
    host = (proxy.get("proxyIp") or "").strip()
    port = ""
    name = (proxy.get("proxyName") or "").strip()
    if name:
        parsed = urlparse(name if "://" in name else f"//{name}")
        if parsed.hostname:
            host = host or parsed.hostname
        if parsed.port:
            port = str(parsed.port)
    if not port and host and ":" in name:
        tail = name.rsplit(":", 1)[-1]
        if tail.isdigit():
            port = tail
    return host, port


def proxy_type_label(proxy: dict[str, Any] | None) -> str:
    if not proxy:
        return ""
    ptype = proxy.get("proxyType")
    if ptype in PROXY_TYPE_NAMES:
        return PROXY_TYPE_NAMES[ptype]
    provider = proxy.get("proxyProvider")
    if provider in PROXY_TYPE_NAMES:
        return PROXY_TYPE_NAMES[provider]
    return str(ptype if ptype is not None else "")
