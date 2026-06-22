# REST API

Base URL: **http://127.0.0.1:5000**

Tất cả response JSON dạng `{ "ok": true/false, ... }`. Lỗi thường có `error` và HTTP 4xx/5xx.

---

## Profiles

### `GET /api/profiles`

Danh sách profile từ MoreLogin Local API.

```json
{ "ok": true, "profiles": [{ "envId": "...", "envName": "P-1" }] }
```

### `POST /api/profiles/export`

Xuất Excel profile đã chọn.

Body:

```json
{
  "profiles": ["P-1", "P-2"],
  "includePasswords": true,
  "withDetail": true
}
```

Response: file `.xlsx` (binary).

---

## Cấu hình

### `GET /api/config`

Metadata cho dashboard: loại bước, `wordlistRev`, playback defaults.

```json
{
  "ok": true,
  "stepTypes": [{ "type": "home_browse", "label": "Lướt trang chủ" }],
  "wordlistRev": "abc123...",
  "playbackDefaults": { "skipAds": true, "postComment": true }
}
```

---

## Plan & chạy

### `POST /api/preview`

Dựng plan từ tasks (chưa chạy).

Body:

```json
{
  "tasks": [
    {
      "profile": "P-1",
      "mode": "custom",
      "steps": [
        { "type": "open_video", "random": true, "durMin": 120, "durMax": 300 }
      ]
    }
  ]
}
```

Hoặc dùng plan có sẵn:

```json
{ "plans": [...], "humanMode": true, "playback": { "postComment": true } }
```

### `POST /api/run`

Chạy ngay. Body giống preview + `plans` đã build:

```json
{
  "plans": [...],
  "humanMode": true,
  "playback": {
    "skipAds": true,
    "skipAdsAfterSec": 5,
    "postComment": true,
    "commentChance": 0.65
  }
}
```

Response: `{ "ok": true, "jobId": "abc123" }`

### `POST /api/schedule`

Hẹn giờ. Thêm `runAt` ISO local:

```json
{
  "plans": [...],
  "humanMode": true,
  "playback": {},
  "runAt": "2026-06-18T14:30:00"
}
```

---

## Jobs

### `GET /api/jobs`

Liệt kê job gần đây.

### `GET /api/jobs/<job_id>`

Chi tiết job + logs.

### `POST /api/jobs/<job_id>/stop`

Yêu cầu dừng job đang chạy.

---

## Lịch hẹn

### `GET /api/schedules`

Danh sách lịch đang chờ.

### `POST /api/schedules/<sched_id>/cancel`

Hủy một lịch (theo profile).

---

## State UI

### `GET /api/state`

Đọc `state/ui_config.json`.

### `POST /api/state`

Lưu toàn bộ state từ dashboard.

---

## Wordlists

### `GET /api/wordlist/<name>`

| `name` | File |
|--------|------|
| `keywords` | `data/keywords.txt` |
| `videos` | `data/video_links.txt` |
| `tiktok_links` | `data/tiktok_links.txt` |
| `video_comments` | `data/video_comments.txt` |

Response: `{ "ok": true, "content": "..." }`

### `POST /api/wordlist/<name>`

Body: `{ "content": "..." }`

Response: `{ "ok": true, "wordlistRev": "..." }`

---

## MoreLogin Local API (tham chiếu)

Dashboard **không** gọi trực tiếp từ browser; `lib/runner.py` và scripts dùng:

| Endpoint | Mục đích |
|----------|----------|
| `POST /api/env/start` | Mở profile → `debugPort` |
| `POST /api/env/close` | Đóng profile |
| (profiles list) | Qua `lib/planner.py` / `morelogin_api.py` |

Base: **http://127.0.0.1:40000**
