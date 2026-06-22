#!/usr/bin/env python3
"""Kiểm tra proxy thực tế — wrapper của assign_proxies --verify."""



from __future__ import annotations



import sys

from pathlib import Path



ROOT = Path(__file__).resolve().parents[1]

if str(ROOT) not in sys.path:

    sys.path.insert(0, str(ROOT))



from scripts.assign_proxies import (  # noqa: E402

    VERIFY_PROFILE,

    _post,

    filter_working_proxies,

    list_normal_proxies,

)

from lib.morelogin_api import list_all_profiles  # noqa: E402





def main() -> int:

    if hasattr(sys.stdout, "reconfigure"):

        try:

            sys.stdout.reconfigure(encoding="utf-8")

        except Exception:

            pass



    profiles = list_all_profiles(name_pattern=r"^P-\d+$")

    test_profile = next(p for p in profiles if p.get("envName") == VERIFY_PROFILE)

    _post("/api/env/close", {"envId": test_profile["id"]}, strict=False)



    proxies = list_normal_proxies()

    working = filter_working_proxies(proxies, test_profile["id"])

    print(f"Proxy chạy được: {len(working)}/{len(proxies)}")

    for p in working:

        print(f"  {p['proxyName']}")

    return 0 if working else 1





if __name__ == "__main__":

    raise SystemExit(main())

