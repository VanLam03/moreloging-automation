# Scripts CLI (`scripts/`)

Chạy từ thư mục gốc dự án. MoreLogin Desktop phải mở và đăng nhập.

```powershell
cd d:\morelogin-automation
python scripts/<tên_script>.py [options]
```

---

## Session (không qua dashboard)

### `plan_session.py`

Lập kế hoạch chế độ tự động, ghi `state/latest_plan.json`.

```powershell
python scripts/plan_session.py --profiles P-1,P-2,P-3
python scripts/plan_session.py --profiles P-1 --dry-run
```

### `run_session.py`

Chạy plan đã lưu trong `state/latest_plan.json`.

```powershell
python scripts/run_session.py
python scripts/run_session.py --profile P-1
python scripts/run_session.py --dry-run
```

---

## Profile & proxy

### `create_profiles.py`

Tạo profile `P-N` hàng loạt và gán proxy (1 proxy / 3 profile).

```powershell
python scripts/create_profiles.py --count 10 --start 19
python scripts/create_profiles.py --count 10 --start 19 --dry-run
python scripts/create_profiles.py --count 10 --start 19 --no-assign
```

### `assign_proxies.py`

Gán lại proxy cho profile hiện có.

```powershell
python scripts/assign_proxies.py
python scripts/assign_proxies.py --dry-run
python scripts/assign_proxies.py --verify
```

`--verify`: chỉ gán proxy start được (khuyến nghị).

### `list_proxies.py`

Liệt kê proxy trong MoreLogin.

### `update_proxies.py`

Cập nhật thông tin proxy.

### `test_proxies.py`

Kiểm tra proxy.

### `test_all_profiles.py`

Test mở/đóng tất cả profile.

---

## Export

### `export_profiles.py`

Xuất profile ra Excel (CLI).

```powershell
python scripts/export_profiles.py
```

Trên dashboard: tick profile → **📥 Xuất Excel** (tương đương, có chọn thư mục lưu).

---

## Khác

### `test_schedule_random.mjs`

Script Node kiểm tra logic random lịch hẹn (phát triển).

---

## Quy ước proxy

- **1 proxy / 3 profile** — dùng trong `create_profiles.py` và `assign_proxies.py`.
- Profile tên khớp pattern `P-<số>`.

---

## Thư viện dùng chung

Scripts import từ `lib/`:

- `lib.morelogin_api` — `API_BASE`, `list_all_profiles`
- `lib.paths` — đường dẫn chuẩn
- `lib.runner` — (qua `run_session.py`)

Thêm `ROOT` vào `sys.path` nếu chạy script trực tiếp (đã có sẵn trong mỗi script).
