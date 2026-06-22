#!/usr/bin/env python3
"""Xuất profile MoreLogin ra file Excel (CLI).

  python scripts/export_profiles.py
  python scripts/export_profiles.py --profiles P-1,P-2
  python scripts/export_profiles.py --no-passwords
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

from lib.morelogin_api import list_all_profiles
from lib.paths import DATA_DIR
from lib.profile_export import export_by_names, profiles_to_xlsx_bytes


def main() -> int:
    parser = argparse.ArgumentParser(description="Xuất profile MoreLogin ra Excel")
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        help="File .xlsx đầu ra",
    )
    parser.add_argument(
        "--profiles",
        help="Danh sách tên profile, cách nhau dấu phẩy (mặc định: tất cả P-*)",
    )
    parser.add_argument(
        "--pattern",
        default=r"^P-\d+$",
        help='Lọc tên profile (regex) khi không chỉ định --profiles',
    )
    parser.add_argument(
        "--api",
        default="http://127.0.0.1:40000",
        help="MoreLogin Local API base URL",
    )
    parser.add_argument(
        "--no-detail",
        action="store_true",
        help="Chỉ lấy thông tin từ /api/env/page (nhanh hơn)",
    )
    parser.add_argument(
        "--no-passwords",
        action="store_true",
        help="Không xuất mật khẩu proxy/account",
    )
    args = parser.parse_args()

    try:
        if args.profiles:
            names = [n.strip() for n in args.profiles.split(",") if n.strip()]
            data, suggested = export_by_names(
                names,
                base_url=args.api,
                include_passwords=not args.no_passwords,
                with_detail=not args.no_detail,
            )
        else:
            pattern = args.pattern or None
            profiles = list_all_profiles(name_pattern=pattern, base_url=args.api)
            if not profiles:
                print("Không tìm thấy profile nào.", file=sys.stderr)
                return 1
            data = profiles_to_xlsx_bytes(
                profiles,
                include_passwords=not args.no_passwords,
                with_detail=not args.no_detail,
                base_url=args.api,
            )
            suggested = f"profiles_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    except Exception as exc:
        print(f"Lỗi: {exc}", file=sys.stderr)
        print("Hãy mở MoreLogin Desktop và đăng nhập trước.", file=sys.stderr)
        return 1

    out = args.output or (DATA_DIR / suggested)
    if out.suffix.lower() != ".xlsx":
        out = out.with_suffix(".xlsx")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    print(f"Đã lưu → {out}")
    if not args.no_passwords:
        print("Lưu ý: file có thể chứa mật khẩu — không chia sẻ công khai.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
