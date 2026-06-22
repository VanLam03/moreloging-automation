#!/usr/bin/env python3
"""Tạo kế hoạch session không trùng — chạy: python scripts/plan_session.py [--profiles P-1,P-8]"""

from __future__ import annotations

import argparse
import json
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

from lib.paths import LATEST_PLAN_PATH
from lib.planner import plan_batch


def main() -> int:
    parser = argparse.ArgumentParser(description="Lập kế hoạch tác vụ MoreLogin không trùng lặp")
    parser.add_argument(
        "--profiles",
        help="Danh sách tên profile, cách nhau bởi dấu phẩy (mặc định: tất cả P-*)",
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=LATEST_PLAN_PATH,
        help="File JSON kế hoạch đầu ra",
    )
    args = parser.parse_args()

    names = None
    if args.profiles:
        names = [n.strip() for n in args.profiles.split(",") if n.strip()]

    try:
        batch = plan_batch(names)
    except Exception as exc:
        print(f"Lỗi: {exc}", file=sys.stderr)
        return 1

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(batch, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Đã lập kế hoạch cho {batch['profileCount']} profile → {args.output}\n")
    for plan in batch["plans"]:
        print(f"=== {plan['envName']} (sig: {plan['signature']}) ===")
        for j, step in enumerate(plan["steps"], 1):
            extra = ""
            if step.get("query"):
                extra = f' — tìm "{step["query"]}"'
            if step.get("durationSec"):
                extra += f" — ~{step['durationSec']}s"
            print(f"  {j}. {step['id']}{extra}")
        print()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
