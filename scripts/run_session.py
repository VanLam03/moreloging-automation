#!/usr/bin/env python3
"""Chạy kế hoạch đã lập — tuần tự từng profile.

  python scripts/plan_session.py --profiles P-1,P-8
  python scripts/run_session.py
  python scripts/run_session.py --profile P-8
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from lib.paths import LATEST_PLAN_PATH
from lib.planner import record_session_completed
from lib.runner import run_plan


def main() -> int:
    parser = argparse.ArgumentParser(description="Thực thi kế hoạch MoreLogin")
    parser.add_argument(
        "-p",
        "--plan",
        type=Path,
        default=LATEST_PLAN_PATH,
        help="File plan JSON",
    )
    parser.add_argument(
        "--profile",
        help="Chỉ chạy một profile (envName)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Chỉ in, không start browser",
    )
    args = parser.parse_args()

    if not args.plan.exists():
        print(
            f"Chưa có file plan: {args.plan}\nChạy trước: python scripts/plan_session.py",
            file=sys.stderr,
        )
        return 1

    batch = json.loads(args.plan.read_text(encoding="utf-8"))
    plans = batch["plans"]
    if args.profile:
        plans = [pl for pl in plans if pl["envName"] == args.profile]
        if not plans:
            print(f"Không tìm thấy profile {args.profile} trong plan", file=sys.stderr)
            return 1

    for plan in plans:
        print(f"\n>>> Bắt đầu {plan['envName']} ({len(plan['steps'])} bước)")
        if args.dry_run:
            continue
        try:
            run_plan(plan)
            record_session_completed(plan)
            print(f">>> Hoàn thành {plan['envName']}, đã ghi lịch sử (không lặp lần sau)")
        except Exception as exc:
            print(f">>> Lỗi {plan['envName']}: {exc}", file=sys.stderr)
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
