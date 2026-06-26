# MoreLogin Automation

Hệ thống điều khiển tự động hóa nhiều profile **MoreLogin** qua giao diện web: mỗi profile một kịch bản riêng, chạy YouTube/TikTok bằng Playwright CDP, hẹn giờ, random từ file, bình luận theo video, và theo dõi log trực tiếp.

---

## Yêu cầu

| Thành phần | Ghi chú |
|------------|---------|
| **Windows** | Môi trường phát triển chính |
| **MoreLogin Desktop** | Đăng nhập, Local API `http://127.0.0.1:40000` |
| **Python 3.10+** | `pip`, `playwright` |
| **Profile MoreLogin** | Tên dạng `P-1`, `P-2`, … |

---

## Cài đặt & khởi động

```powershell
cd d:\morelogin-automation
pip install -r requirements.txt
playwright install chromium
```

1. Mở **MoreLogin Desktop** và **đăng nhập**.
2. Chạy server:

```powershell
python app.py
```

3. Mở trình duyệt: **http://127.0.0.1:5000**

**Quy tắc vàng:** mở MoreLogin *trước*, rồi mới mở/refresh dashboard. Nếu báo đỏ *"MoreLogin chưa sẵn sàng"* → mở MoreLogin → bấm **Tải lại**.

| Thay đổi | Cần làm gì |
|----------|------------|
| File `.py` | Restart `python app.py` |
| HTML / CSS / JS | **Ctrl+F5** trên dashboard |

---

## Tài liệu chi tiết

| Tài liệu | Nội dung |
|----------|----------|
| [docs/dashboard.md](docs/dashboard.md) | Giao diện, quy trình Thiết lập → Chạy, các loại bước |
| [docs/data-files.md](docs/data-files.md) | `interaction_farming.json`, `actions_schema.json` |
| [docs/comments.md](docs/comments.md) | Hệ thống bình luận YouTube/TikTok theo kịch bản |
| [docs/architecture.md](docs/architecture.md) | Kiến trúc, luồng chạy, file trong `lib/` |
| [docs/api.md](docs/api.md) | REST API của Flask server |
| [docs/scripts.md](docs/scripts.md) | CLI: tạo profile, proxy, export, chạy session |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Lỗi thường gặp và cách xử lý |

---

## Tóm tắt nhanh

### Nguyên tắc vận hành

- **Mỗi profile = một tab cấu hình riêng** trên dashboard (không có một bộ bước chung cho tất cả).
- Chỉ profile được **tick "Đưa vào lượt chạy"** mới được chạy.
- Profile chạy **tuần tự** (P-1 xong → P-2), **trừ** job TikTok **live** (chạy song song, tối đa 20 profile).
- Sau mỗi job: **đóng tab đang automation** → **đóng profile** MoreLogin.

### Các loại bước (chế độ Tùy chỉnh)

| Bước | `type` (API) | Mô tả |
|------|--------------|-------|
| Truy cập nền tảng | `navigate` | Điều hướng trang đến YouTube hoặc TikTok |
| Duyệt trang | `browse` | Scroll, lướt ngẫu nhiên mô phỏng người thật |
| Tìm kiếm | `search` | Nhập từ khóa tìm kiếm (lấy từ kịch bản tương tác) |
| Mở kênh | `open_channel` | Tìm và mở trang profile/kênh chỉ định |
| Mở video & Tương tác | `open_video` | Mở video, xem và thực hiện thích/follow/comment |

Các dữ liệu như từ khóa, link kênh, link video, danh sách comment đều được lấy tương ứng từ file `data/interaction_farming.json` tùy theo thứ tự video đang tương tác.

Nút **Sao chép** trên UI hỗ trợ copy nhanh cấu hình kịch bản của profile đang sửa sang tất cả các profile khác.

### Cấu hình Tự nhiên & Playback

Trong mục **⚙️ Cấu hình Tự nhiên & Playback**:

- **Tự động skip Ads quảng cáo** — bấm Skip sau N giây khi xem YouTube.
- **Tự động bình luận ngẫu nhiên** — gửi bình luận từ bể comment được định nghĩa trong `interaction_farming.json`, có cơ chế chống trùng qua `state/used_comments.json`. Chi tiết: [docs/comments.md](docs/comments.md).

### Quy trình chuẩn

```
① Chọn tab profile → cấu hình bước → tick "Đưa vào lượt chạy"
② Lặp cho các profile khác
③ Chọn Chạy ngay / Hẹn giờ
④ Bấm 💾 Thiết lập → xem "Bản thiết lập"
⑤ Bấm ▶ Chạy
```

---

## Cấu trúc thư mục

```
app.py                 # Flask server — entry chính
requirements.txt
lib/                   # Logic lõi (jobs, runner, comments, …)
config/                # Cấu hình phụ trợ
data/                  # Kịch bản JSON (interaction_farming.json, actions_schema.json)
scripts/               # CLI tiện ích
frontend/              # Mã nguồn giao diện React (TS + Tailwind CSS v4)
  src/
    App.tsx            # Root component: state, hooks, logic API
    types.ts           # Interface TypeScript dùng chung
    components/        # 6 component con chuyên trách
static/                # Chứa file build tĩnh (static/dist)
state/                 # Runtime (ui_config.json, used_comments.json) — gitignore
docs/                  # Tài liệu chi tiết
```

---

## CLI nhanh

```powershell
python scripts/plan_session.py --profiles P-1,P-2   # Lập kế hoạch tự động
python scripts/run_session.py                        # Chạy kế hoạch đã lưu
python scripts/export_profiles.py                    # Xuất Excel
python scripts/create_profiles.py --count 10 --start 19
python scripts/assign_proxies.py --verify
```

Xem đầy đủ: [docs/scripts.md](docs/scripts.md).

---

## Khắc phục nhanh

| Hiện tượng | Xử lý |
|------------|--------|
| MoreLogin chưa sẵn sàng | Mở Desktop + đăng nhập → **Tải lại** |
| Không comment | Bật checkbox bình luận; video phải cấu hình `comments` trong `interaction_farming.json` |
| Random vẫn cũ | Lưu file trong tab Dữ liệu → **Thiết lập** lại |
| Timeout `domcontentloaded` | Kiểm tra proxy/mạng; thử mở profile thủ công |
| Sửa code UI không đổi | Chạy `npm run build` trong `frontend/` để đóng gói lại |

Chi tiết: [docs/troubleshooting.md](docs/troubleshooting.md).
