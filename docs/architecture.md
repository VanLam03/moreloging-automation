# Kiến trúc hệ thống

---

## Tổng quan mô hình

```
┌──────────────────┐     HTTP      ┌──────────────────┐
│  Dashboard       │ ◄────────────► │  app.py (Flask)  │
│  (React SPA)     │   :5000        │  JobManager      │
└────────┬─────────┘                └────────┬─────────┘
         │                                   │
         ▼ (build)                   ┌───────┴───────┐
┌──────────────────┐                 ▼               ▼
│  static/dist/    │         ┌──────────────┐┌──────────────┐
│  Built Assets    │         │ lib/jobs.py  ││ data/*.json  │
└──────────────────┘         │ build plan   ││ kịch bản     │
                             └──────┬───────┘└──────────────┘
                                    │
                                    ▼
                             ┌──────────────┐ Local API :40000
                             │ lib/runner   │ ◄────────────────────────► MoreLogin Desktop
                             │ Playwright   │        CDP debugPort
                             └──────────────┘
```

---

## Luồng chạy một Job

1. **Dashboard** gửi `POST /api/run` kèm theo `plans` kịch bản đã Thiết lập + tùy chọn `humanMode` + `playback`.
2. **JobManager** tạo đối tượng `Job` chạy nền thông qua `threading`.
3. Với mỗi plan (profile):
   - Gọi API MoreLogin mở profile (`start_profile`) -> Lấy cổng gỡ lỗi `debugPort`.
   - Kết nối Playwright thông qua `connect_over_cdp` đến cổng debug.
   - Duyệt lần lượt qua danh sách video trong `interaction_farming.json`.
   - Với mỗi video, chạy tuần tự các bước cấu hình (`_run_step()`).
   - Sau khi hoàn thành hoặc có sự cố, thực hiện `_close_active_tab()` (chỉ đóng tab đang được điều khiển tự động) và đóng profile qua MoreLogin API (`close_profile`).
4. Log chi tiết trong lúc chạy được đẩy về bộ nhớ của Job. Frontend liên tục thăm dò (polling) API `/api/jobs/<jobId>` mỗi 1.5 giây để hiển thị real-time.

### Xử lý song song (TikTok Live)
* Nếu kịch bản có chứa bước chạy `open_video_tiktok` kèm cấu hình xem Live và có nhiều profile được chạy cùng lúc:
  * Hệ thống sử dụng `ThreadPoolExecutor` để chạy song song (tối đa 20 profile đồng thời).

---

## Các Module trong thư mục `lib/`

| Module | Trách nhiệm chính |
|--------|-------------------|
| `paths.py` | Quản lý đường dẫn chuẩn của toàn dự án (`ROOT`, `DATA_DIR`, `STATE_DIR`...) |
| `jobs.py` | Quản lý `Job`, `JobManager`, scheduler, dựng cấu hình kế hoạch chạy |
| `runner.py` | Giao tiếp với MoreLogin API, kết nối Playwright CDP và thực thi chi tiết từng bước kịch bản |
| `humanize.py` | Mô phỏng hành vi người thật: cuộn trang (`human_scroll`), gõ từ khóa tìm kiếm (`human_type_search`), duyệt xem ngẫu nhiên (`browse_page`) |
| `comments.py` | Chứa logic gửi comment trên nền tảng YouTube/TikTok |
| `playback.py` | Logic tự động phát hiện và bỏ qua quảng cáo YouTube |
| `morelogin_api.py` | API wrapper để giao tiếp với MoreLogin Desktop |
| `profile_export.py` | Xuất thông tin profile (tài khoản, proxy, mật khẩu) ra file Excel |

---

## Thực thi bước chạy (`runner.py`)

| Mã bước (`type`) | Hành động chính | Dữ liệu nạp động từ `interaction_farming.json` |
|------------------|-----------------|-----------------------------------------------|
| `navigate` | Điều hướng trình duyệt đến trang chủ YouTube/TikTok | Nền tảng (`platform`) |
| `browse` | Cuộn lướt trang ngẫu nhiên mô phỏng người thật | |
| `search` | Nhập từ khóa tìm kiếm vào thanh Search | Từ khóa (`keyword`) |
| `open_channel` | Tìm và mở trang profile của kênh | ID kênh (`idChannel`) |
| `open_video` | Mở xem video và thực hiện tương tác con (like, follow, comment) | ID kênh, thời lượng xem, danh sách bình luận mẫu |

---

## Trạng thái runtime (`state/`)

| File | Nội dung lưu trữ |
|------|------------------|
| `ui_config.json` | Cấu hình lưu trữ của Dashboard (trạng thái các kịch bản của profile, cấu hình playback, giờ hẹn lịch) |
| `used_comments.json` | Mảng danh sách các comment đã gửi thành công theo từng kênh (`platform::channel_id::comment_text`) để khóa trạng thái, tránh bình luận trùng lặp |

Thư mục `state/` được cấu hình bỏ qua trong `.gitignore` do chỉ lưu trữ trạng thái chạy cục bộ của máy.

---

## Kiến trúc Frontend (React SPA)

Mã nguồn giao diện nằm trong `frontend/src/`, được viết bằng **React + TypeScript + Tailwind CSS v4**, build bằng Vite và phục vụ qua Flask dưới `static/dist/`.

### Cấu trúc thư mục

```
frontend/src/
├── main.tsx                       # Entry point React
├── App.tsx                        # Root component: chứa toàn bộ state, hooks, logic API
├── App.css                        # Các style bổ sung
├── index.css                      # Import Tailwind CSS
├── types.ts                       # Interface TypeScript dùng chung
└── components/
    ├── ProfileSidebar.tsx          # Left Bar: danh sách profile, tìm kiếm, chọn/bỏ chọn
    ├── ScenarioBuilder.tsx         # Trình dựng kịch bản: thêm/xóa/sắp xếp bước
    ├── RunConfigPanel.tsx          # Tab Chạy: cấu hình playback, hẹn giờ, thiết lập, export
    ├── ActiveJobsPanel.tsx         # Tab Đang chạy: danh sách job, live log viewport
    ├── WordlistEditorPanel.tsx     # Tab Dữ liệu: sửa JSON kịch bản trực tiếp
    └── ScheduleListPanel.tsx       # Tab Lịch hẹn: quản lý phiên hẹn giờ
```

### Quản lý State

Toàn bộ state ứng dụng được tập trung trong `App.tsx` và truyền xuống các component con qua **props** (prop drilling). Các interface TypeScript dùng chung được khai báo trong `types.ts`:

| Interface | Mô tả |
|-----------|-------|
| `StepType`, `StepOption` | Cấu trúc loại bước hành động từ `actions_schema.json` |
| `PlaybackConfig` | Cấu hình skip ads, bình luận |
| `ConfigState` | Trạng thái cấu hình API từ backend |
| `Step`, `ProfileConfig`, `ProfilesConfigs` | Cấu hình kịch bản từng profile |
| `Job`, `Schedule` | Dữ liệu job đang chạy và lịch hẹn |
