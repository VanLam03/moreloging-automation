"""Xuất profile MoreLogin ra file Excel."""

from __future__ import annotations

import io
from datetime import datetime
from typing import Any

from lib.morelogin_api import (
    BROWSER_NAMES,
    OS_NAMES,
    get_profile_detail,
    list_all_profiles,
    parse_proxy_endpoint,
    proxy_type_label,
)

COLUMNS: list[tuple[str, str]] = [
    ("Profile Name", "envName"),
    ("Profile ID", "envId"),
    ("Group ID", "groupId"),
    ("Proxy Type", "proxyType"),
    ("Proxy Host", "proxyHost"),
    ("Proxy Port", "proxyPort"),
    ("Proxy User", "proxyUser"),
    ("Proxy Password", "proxyPassword"),
    ("Proxy Name", "proxyName"),
    ("Country", "country"),
    ("Remark", "remark"),
    ("Startup URLs", "startupUrls"),
    ("User-Agent", "userAgent"),
    ("Browser", "browser"),
    ("OS", "os"),
    ("UA Version", "uaVersion"),
    ("Account Username", "accountUser"),
    ("Account Password", "accountPassword"),
]


def _startup_urls(detail: dict[str, Any]) -> str:
    cfg = detail.get("afterStartupConfig") or {}
    urls = cfg.get("autoOpenUrls") or []
    if isinstance(urls, list):
        return " | ".join(str(u) for u in urls if u)
    return str(urls) if urls else ""


def build_rows(
    profiles: list[dict[str, Any]],
    *,
    include_passwords: bool,
    with_detail: bool,
    base_url: str,
) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    for p in profiles:
        proxy = p.get("proxy") or {}
        host, port = parse_proxy_endpoint(proxy)
        row: dict[str, str] = {
            "envName": p.get("envName", ""),
            "envId": p.get("id", ""),
            "groupId": str(p.get("groupId") or ""),
            "proxyType": proxy_type_label(proxy),
            "proxyHost": host,
            "proxyPort": port,
            "proxyUser": proxy.get("username", "") if include_passwords else "",
            "proxyPassword": proxy.get("password", "") if include_passwords else "",
            "proxyName": proxy.get("proxyName", ""),
            "country": proxy.get("countryCode", ""),
            "remark": "",
            "startupUrls": "",
            "userAgent": "",
            "browser": "",
            "os": "",
            "uaVersion": "",
            "accountUser": "",
            "accountPassword": "",
        }

        if with_detail:
            try:
                detail = get_profile_detail(p["id"], base_url=base_url)
            except Exception:
                detail = {}
            row["remark"] = detail.get("envRemark") or ""
            row["startupUrls"] = _startup_urls(detail)
            adv = detail.get("advancedSetting") or {}
            row["userAgent"] = adv.get("ua") or ""
            row["browser"] = BROWSER_NAMES.get(detail.get("browserTypeId"), "")
            row["os"] = OS_NAMES.get(detail.get("operatorSystemId"), "")
            row["uaVersion"] = str(detail.get("uaVersion") or "")
            acc = detail.get("accountInfo") or {}
            row["accountUser"] = acc.get("username") or ""
            if include_passwords:
                row["accountPassword"] = acc.get("password") or ""

        out.append(row)
    return out


def profiles_to_xlsx_bytes(
    profiles: list[dict[str, Any]],
    *,
    include_passwords: bool = True,
    with_detail: bool = True,
    base_url: str = "http://127.0.0.1:40000",
) -> bytes:
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font
    except ImportError as exc:
        raise RuntimeError("Thiếu openpyxl. Chạy: pip install openpyxl") from exc

    rows = build_rows(
        profiles,
        include_passwords=include_passwords,
        with_detail=with_detail,
        base_url=base_url,
    )

    wb = Workbook()
    ws = wb.active
    ws.title = "Profiles"

    headers = [h for h, _ in COLUMNS]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True)

    keys = [k for _, k in COLUMNS]
    for row in rows:
        ws.append([row.get(k, "") for k in keys])

    for col in ws.columns:
        max_len = 0
        letter = col[0].column_letter
        for cell in col:
            val = str(cell.value) if cell.value is not None else ""
            max_len = max(max_len, min(len(val), 60))
        ws.column_dimensions[letter].width = max(12, max_len + 2)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def export_by_names(
    profile_names: list[str],
    *,
    base_url: str = "http://127.0.0.1:40000",
    include_passwords: bool = True,
    with_detail: bool = True,
) -> tuple[bytes, str]:
    """Xuất các profile theo tên. Trả (bytes xlsx, tên file gợi ý)."""
    names = [n.strip() for n in profile_names if n and n.strip()]
    if not names:
        raise ValueError("Chưa chọn profile nào.")

    all_rows = list_all_profiles(name_pattern=None, base_url=base_url)
    by_name = {p["envName"]: p for p in all_rows}
    missing = [n for n in names if n not in by_name]
    if missing:
        raise ValueError(f"Không tìm thấy profile: {', '.join(missing)}")

    order = {n: i for i, n in enumerate(names)}
    selected = sorted((by_name[n] for n in names), key=lambda p: order[p["envName"]])

    data = profiles_to_xlsx_bytes(
        selected,
        include_passwords=include_passwords,
        with_detail=with_detail,
        base_url=base_url,
    )
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"profiles_export_{stamp}.xlsx"
    return data, filename
