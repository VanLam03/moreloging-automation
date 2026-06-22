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
| [docs/data-files.md](docs/data-files.md) | `keywords.txt`, `video_links.txt`, `video_comments.txt`, `tiktok_links.txt` |
| [docs/comments.md](docs/comments.md) | Hệ thống bình luận YouTube theo video |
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

| Bước | Mô tả |
|------|--------|
| Lướt trang chủ | Ở `youtube.com`, lướt `min–max` giây |
| Tìm kiếm | Mở kết quả search; 🎲 random từ `keywords.txt` |
| Lướt kết quả | Lướt trang kết quả của bước Tìm kiếm phía trên |
| Xem video đầu tiên | Click video đầu / random trong kết quả, xem `min–max` giây |
| Mở video (link từ file) | Mở random từ `video_links.txt`, xem `min–max` giây |
| Mở video TikTok (link từ file) | Mở random từ `tiktok_links.txt`; có thể bật **Live: xem live** |

Nút **Mẫu từ file** / **Mẫu file → tất cả** nạp nhanh workflow 4 bước YouTube mặc định (home → search random → results → open video random).

### Quảng cáo & bình luận

Trong mục **⚙️ Quảng cáo & bình luận**:

- **Tự bỏ qua quảng cáo** — bấm Skip sau N giây khi xem YouTube.
- **Bật bình luận** — lấy câu từ `video_comments.txt` theo `video_id`, gửi xong tự xóa khỏi file. Chi tiết: [docs/comments.md](docs/comments.md).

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
config/                # task_pool.json, personas.json (chế độ tự động)
data/                  # File nguồn: từ khóa, link, comment
scripts/               # CLI tiện ích
templates/             # HTML dashboard
static/                # JS + CSS
state/                 # Runtime (ui_config, history, comment_usage) — gitignore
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
| Không comment | Bật checkbox bình luận; video phải có section trong `video_comments.txt` |
| Random vẫn cũ | **Lưu file** (`Ctrl+S`) → **Thiết lập** lại |
| Timeout `domcontentloaded` | Kiểm tra proxy/mạng; thử mở profile thủ công |
| Sửa code không thấy đổi | Restart `python app.py` hoặc **Ctrl+F5** |

Chi tiết: [docs/troubleshooting.md](docs/troubleshooting.md).
