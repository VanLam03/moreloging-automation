# Kiến trúc hệ thống

---

## Tổng quan

```
┌─────────────────┐     HTTP      ┌──────────────────┐
│  Dashboard      │ ◄────────────► │  app.py (Flask)  │
│  (browser)      │   :5000        │  JobManager      │
└─────────────────┘                └────────┬─────────┘
                                            │
                    ┌───────────────────────┼───────────────────────┐
                    ▼                       ▼                       ▼
            ┌──────────────┐        ┌──────────────┐        ┌──────────────┐
            │ lib/jobs.py  │        │ lib/planner  │        │ data/*.txt   │
            │ build plan   │        │ auto mode    │        │ wordlists    │
            └──────┬───────┘        └──────────────┘        └──────────────┘
                   │
                   ▼
            ┌──────────────┐        Local API :40000
            │ lib/runner   │ ◄────────────────────────► MoreLogin Desktop
            │ Playwright   │        CDP debugPort
            └──────────────┘
```

---

## Luồng chạy một job

1. **Dashboard** gửi `POST /api/run` với `plans` (đã preview) + `humanMode` + `playback`.
2. **JobManager** tạo `Job`, chạy nền (`threading`).
3. Với mỗi plan (profile):
   - `start_profile(envId)` → MoreLogin mở browser, trả `debugPort`.
   - Playwright `connect_over_cdp`.
   - Lần lượt `_run_step()` cho từng bước.
   - `_close_active_tab()` — đóng tab đang automation.
   - `close_profile(envId)`.
4. Ghi log realtime vào `Job.logs` → dashboard poll `GET /api/jobs`.

### Song song (TikTok Live)

Nếu plan có `open_video_tiktok` + `liveFull: true` và nhiều profile:

- `ThreadPoolExecutor` tối đa `LIVE_TIKTOK_MAX_PARALLEL` (20).
- Mỗi thread chạy `run_plan()` độc lập.

---

## Module `lib/`

| Module | Trách nhiệm |
|--------|-------------|
| `paths.py` | Đường dẫn chuẩn (`ROOT`, `DATA_DIR`, `STATE_DIR`, …) |
| `jobs.py` | `Job`, `JobManager`, scheduler, `build_custom_plan`, `wordlist_revision` |
| `runner.py` | MoreLogin API, Playwright CDP, thực thi từng bước |
| `humanize.py` | Hành vi giống người: scroll, search, `human_watch` |
| `comments.py` | Phân phối & gửi comment YouTube |
| `playback.py` | Skip ads, cài đặt `postComment` / `commentChance` |
| `wordlists.py` | Đọc `keywords.txt`, `video_links.txt`, `tiktok_links.txt` |
| `planner.py` | Chế độ tự động chống trùng, `history.json` |
| `morelogin_api.py` | Wrapper API MoreLogin dùng chung scripts |
| `profile_export.py` | Xuất profile ra Excel |

---

## Build plan (chế độ Tùy chỉnh)

`build_custom_plan(env_id, env_name, steps_spec)` trong `jobs.py`:

- Resolve `durMin`/`durMax` → `durationSec` random.
- `search` + random → chọn từ `keywords.txt`.
- `open_video` → chọn từ `video_links.txt`.
- `open_video_tiktok` → chọn từ `tiktok_links.txt`, giữ `liveFull`.

Output plan:

```json
{
  "envId": "...",
  "envName": "P-1",
  "mode": "custom",
  "steps": [
    { "type": "open_video", "url": "https://...", "durationSec": 180, "durMin": 120, "durMax": 300 }
  ]
}
```

---

## Thực thi bước (`runner.py`)

| `type` | Hành động chính |
|--------|-----------------|
| `home_browse` | `goto` YouTube, lướt |
| `search` | `human_type_search` hoặc `goto` results URL |
| `results_browse` | `goto` results, scroll |
| `watch_first` | Tìm link video DOM → click/goto → `_watch_seconds` |
| `open_video` | `goto` URL → `_watch_seconds` |
| `open_video_tiktok` | `goto` TikTok → xem hoặc `_watch_tiktok_live_until_end` |

`_watch_seconds`:

- Nếu `humanMode` hoặc `postComment` (YouTube) → `human_watch()`.
- Ngược lại → `poll_skip_ads_during_sleep` đơn giản.

---

## State runtime (`state/`)

| File | Nội dung |
|------|----------|
| `ui_config.json` | Cấu hình dashboard: `configs` per profile, `schedule`, `settings` |
| `history.json` | Lịch sử blueprint (chế độ tự động) |
| `comment_usage.json` | Queue comment, profile đã comment video nào |
| `latest_plan.json` | Output CLI `plan_session.py` |

Thư mục `state/` nên gitignore (dữ liệu máy local).

---

## Config (`config/`)

| File | Dùng cho |
|------|----------|
| `task_pool.json` | Blueprint, query gợi ý, chế độ tự động |
| `personas.json` | Persona theo profile (planner) |

---

## Frontend

| File | Vai trò |
|------|---------|
| `templates/index.html` | Layout dashboard |
| `static/app.js` | Logic: profiles, builder, setup, run, wordlists |
| `static/style.css` | Giao diện |

Biến quan trọng trong `app.js`:

- `CONFIGS` — cấu hình từng profile.
- `PREPARED` — plan đã Thiết lập (`tasksJson`, `plans`, `wordlistRev`).
- `fileRandomSteps()` — workflow mẫu 4 bước YouTube.

---

## Kết thúc profile

Trong `run_plan()` (`finally`):

1. `_close_active_tab(page)` — chỉ đóng tab đang dùng automation.
2. `browser.close()` — ngắt Playwright CDP.
3. `close_profile(env_id)` — MoreLogin API đóng profile.

Các tab khác của profile (nếu có) không bị đóng trước bước 3.
