# REST API của Flask server

Base URL mặc định: **http://127.0.0.1:5000**

Tất cả response JSON của API đều ở định dạng dạng `{ "ok": true/false, ... }`. Nếu có lỗi xảy ra, mã HTTP 4xx/5xx được trả về kèm thông tin chi tiết qua trường `error`.

---

## 1. Profiles

### `GET /api/profiles`
* Lấy danh sách các profile hiện có được MoreLogin Desktop quản lý.
* **Phản hồi mẫu:**
```json
{
  "ok": true,
  "profiles": [
    { "envId": "env_abc123", "envName": "P-1" },
    { "envId": "env_xyz789", "envName": "P-2" }
  ]
}
```

### `POST /api/profiles/export`
* Xuất danh sách profiles được chọn ra định dạng file Excel.
* **Payload mẫu:**
```json
{
  "profiles": ["P-1", "P-2"],
  "includePasswords": true,
  "withDetail": true
}
```
* **Phản hồi:** Trả về file Excel dạng binary stream.

---

## 2. Cấu hình hệ thống

### `GET /api/config`
* Lấy metadata cho giao diện Dashboard bao gồm các cấu trúc bước chạy hành động, rev của kịch bản, và cấu hình mặc định.
* **Phản hồi mẫu:**
```json
{
  "ok": true,
  "stepTypes": [
    { "type": "navigate", "label": "1. Truy cập nền tảng", "description": "..." },
    { "type": "browse", "label": "2. Duyệt trang", "description": "...", "options": [...] }
  ],
  "wordlistRev": "f9a2b8e3c4...",
  "playbackDefaults": {
    "skipAds": true,
    "skipAdsAfterSec": 5,
    "skipAdsPollSec": 2,
    "postComment": true,
    "commentChance": 0.65
  }
}
```

---

## 3. Quản lý kịch bản & Chạy

### `POST /api/preview`
* Xem trước kịch bản của các profile (không lưu trữ, không chạy).
* **Payload:**
```json
{
  "tasks": [
    {
      "profile": "P-1",
      "steps": [
        { "type": "navigate" },
        { "type": "search" },
        { "type": "open_video" }
      ]
    }
  ]
}
```

### `POST /api/run`
* Ra lệnh chạy ngay lập tức cho danh sách các profile.
* **Payload:**
```json
{
  "plans": [
    {
      "envId": "env_abc123",
      "envName": "P-1",
      "steps": [
        { "type": "navigate" },
        { "type": "search" },
        { "type": "open_video" }
      ]
    }
  ],
  "humanMode": true,
  "playback": {
    "skipAds": true,
    "skipAdsAfterSec": 5,
    "postComment": true,
    "commentChance": 0.65
  }
}
```
* **Phản hồi mẫu:** `{ "ok": true, "jobId": "a1b2c3d4e5" }`

### `POST /api/schedule`
* Đăng ký hẹn lịch chạy cho các profile.
* **Payload:** Thêm trường `runAt` dạng ISO không múi giờ (Local Time):
```json
{
  "plans": [...],
  "humanMode": true,
  "playback": {},
  "runAt": "2026-06-26T15:30:00"
}
```
* **Phản hồi mẫu:** `{ "ok": true, "scheduleIds": ["sched_123"] }`

---

## 4. Quản lý Lượt chạy (Jobs)

### `GET /api/jobs`
* Lấy danh sách tóm tắt toàn bộ các Job gần đây (loại trừ trường `logs` để tối ưu dung lượng).

### `GET /api/jobs/<job_id>`
* Lấy thông tin chi tiết và mảng **logs** thời gian thực của Job tương ứng.
* **Phản hồi mẫu:**
```json
{
  "ok": true,
  "job": {
    "id": "a1b2c3d4e5",
    "status": "running",
    "createdAt": "2026-06-26T15:00:00Z",
    "currentProfile": "P-1",
    "profiles": ["P-1", "P-2"],
    "logs": [
      "[15:00:01] Bắt đầu chạy 2 profile (tuần tự).",
      "[15:00:05] [P-1] Đang mở profile..."
    ]
  }
}
```

### `POST /api/jobs/<job_id>/stop`
* Ra lệnh dừng khẩn cấp cho Job đang hoạt động.

---

## 5. Wordlists (JSON Data)

### `GET /api/wordlist/<name>`
* Lấy nội dung file dữ liệu cấu hình.
* `<name>` được hỗ trợ:
  * `farming`: Đọc file [interaction_farming.json](file:///c:/Users/ADMIN/moreloging-automation/data/interaction_farming.json)
  * `actions_schema`: Đọc file [actions_schema.json](file:///c:/Users/ADMIN/moreloging-automation/data/actions_schema.json)
* **Phản hồi mẫu:**
```json
{
  "ok": true,
  "content": "[ ... nội dung file JSON ... ]"
}
```

### `POST /api/wordlist/<name>`
* Cập nhật nội dung file dữ liệu cấu hình.
* **Payload:** `{ "content": "[ ... chuỗi nội dung JSON mới ... ]" }`
* **Phản hồi mẫu:** `{ "ok": true, "wordlistRev": "f9a2b8e3c4..." }`

---

## 6. UI State (Trạng thái giao diện)

### `GET /api/state`
* Đọc cấu hình giao diện Dashboard đã lưu trên đĩa (`state/ui_config.json`).
* **Phản hồi mẫu:**
```json
{
  "ok": true,
  "state": {
    "configs": { "P-1": { "include": true, "mode": "custom", "steps": [...] } },
    "settings": { "humanMode": true, "playback": { ... } },
    "schedule": { "mode": "now", "date": "2026-06-26", ... }
  }
}
```

### `POST /api/state`
* Lưu trạng thái giao diện Dashboard (cấu hình profile, playback, lịch hẹn).
* **Payload:** Toàn bộ đối tượng state cần lưu.
* **Phản hồi mẫu:** `{ "ok": true }`

---

## 7. Quản lý Lịch hẹn (Schedules)

### `GET /api/schedules`
* Lấy danh sách toàn bộ các phiên chạy đã hẹn lịch.
* **Phản hồi mẫu:**
```json
{
  "ok": true,
  "schedules": [
    { "id": "sched_123", "runAt": "2026-06-26T15:30:00", "profiles": ["P-1", "P-2"], "status": "pending" }
  ]
}
```

### `POST /api/schedules/<sched_id>/cancel`
* Hủy một lịch hẹn chạy cụ thể.
* **Phản hồi mẫu:** `{ "ok": true }`
