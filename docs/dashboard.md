# Dashboard — Hướng dẫn giao diện

URL: **http://127.0.0.1:5000**

---

## Bố cục

| Cột trái | Cột phải |
|----------|----------|
| Tab profile, cấu hình bước, hẹn giờ, playback, Thiết lập, Chạy | Bản thiết lập, Lịch hẹn, Công việc, Log trực tiếp |

---

## 1. Profile

- **Tab** — bấm để mở khu cấu hình profile đó.
- **Ô tick trên tab** — đưa profile vào lượt chạy (viền xanh lá).
- **Tải lại** — đọc lại danh sách từ MoreLogin API.
- **Chọn tất cả / Bỏ chọn** — tick/bỏ tick mọi profile.
- **📥 Xuất Excel** — xuất profile đã tick ra file `.xlsx`.

Cấu hình mỗi profile được lưu tự động vào `state/ui_config.json`.

---

## 2. Chế độ chạy

### Tùy chỉnh

Tự thêm/sửa/xóa các bước. Mỗi bước có:

- **Loại bước** — dropdown (xem bảng bên dưới).
- **Từ khóa** — chỉ dùng cho bước Tìm kiếm (hoặc 🎲 random từ file).
- **Thời gian** — ô `min – max` giây; lúc Thiết lập/Chạy sẽ random trong khoảng.
- **Live: xem live** — chỉ hiện với bước TikTok; xem đến hết phiên live (giới hạn an toàn 6 giờ).

### Tự động chống trùng

Planner chọn blueprint từ `config/task_pool.json`, tránh lặp với `state/history.json`. Không cần cấu hình bước thủ công.

---

## 3. Các loại bước

| Loại | `type` (API) | Nguồn dữ liệu | Thời gian |
|------|--------------|---------------|-----------|
| Lướt trang chủ | `home_browse` | `youtube.com` | Lướt trang chủ |
| Tìm kiếm | `search` | Từ khóa tay hoặc 🎲 `keywords.txt` | Lướt trang kết quả |
| Lướt kết quả | `results_browse` | URL kết quả bước search phía trên | Lướt thêm |
| Xem video đầu tiên | `watch_first` | Click video trong kết quả | Xem video |
| Mở video (link từ file) | `open_video` | Random `video_links.txt` | Xem video |
| Mở video TikTok | `open_video_tiktok` | Random `tiktok_links.txt` | Xem video / live |

Bước chạy **tuần tự từ trên xuống**.

### Nút hỗ trợ

| Nút | Tác dụng |
|-----|----------|
| **+ Thêm bước** | Thêm bước cuối danh sách |
| **Mẫu từ file** | Nạp workflow 4 bước YouTube mặc định cho profile đang chọn |
| **Mẫu file → tất cả** | Áp workflow mẫu cho mọi profile |
| **Sao chép sang…** | Copy cấu hình sang profile khác (nhập tên hoặc `all`) |

Workflow mẫu mặc định (trong code):

1. Lướt trang chủ `8–15s`
2. Tìm kiếm 🎲 random `6–12s`
3. Lướt kết quả `8–15s`
4. Mở video random `120–300s`

---

## 4. Thời điểm chạy

- **Chạy ngay** — gửi job ngay khi bấm ▶ Chạy.
- **Hẹn giờ** — chọn ngày + giờ/phút/giây; có thể 🎲 random từng phần.

Khi hẹn nhiều profile: mỗi profile một khung giờ **tuần tự** (P-2 = P-1 + thời gian ước tính).

---

## 5. Quảng cáo & bình luận

| Tuỳ chọn | Mặc định | Mô tả |
|----------|----------|--------|
| Tự bỏ qua quảng cáo | Bật | Bấm Skip sau N giây (YouTube) |
| Bật bình luận | Bật | Gửi comment từ `video_comments.txt` |
| Xác suất comment | 65% | Mỗi video có thể bỏ qua comment (random) |

Xem chi tiết bình luận: [comments.md](comments.md).

---

## 6. Chế độ tự nhiên

Checkbox **🧑 Chế độ tự nhiên**:

- Gõ tìm kiếm thay vì `goto` URL.
- Cuộn, hover thumbnail, tạm dừng video ngẫu nhiên.

**Lưu ý:** Bình luận chạy khi bật **Bật bình luận**, không bắt buộc bật chế độ tự nhiên (nhưng có thể kèm hành vi tự nhiên khi comment bật).

---

## 7. Thiết lập & Chạy

### 💾 Thiết lập

- Chốt random: từ khóa, link video/TikTok, giây min–max.
- Chốt giờ hẹn (nếu có).
- Lưu `state/ui_config.json`.
- In **Bản thiết lập** (cột phải).

Ví dụ preview:

```
=== ĐÃ THIẾT LẬP (2 profile) ===
🧑 Chế độ tự nhiên: BẬT
⏭ Bỏ qua QC: sau 5s
💬 Bình luận theo video_comments.txt: ~65% video

▸ P-1  (tùy chỉnh)  — ⏰ Chạy ngay
   1. Lướt trang chủ — 12s (random 8–15s)
   2. Tìm kiếm "nhạc chill" (đã chốt từ keywords.txt) — 9s
   3. Lướt kết quả — 11s
   4. Mở video https://youtube.com/watch?v=... (đã chốt từ video_links.txt) — 180s
```

### ▶ Chạy

- Dùng plan đã Thiết lập (random đã chốt).
- Nếu sửa `data/*.txt` sau Thiết lập mà chưa Thiết lập lại, hệ thống có thể tự đọc file mới khi Chạy (tùy `wordlistRev`).

---

## 8. Nguồn random (editor trên UI)

Mục **📝 Chỉnh từ khóa & link video**:

| File | Mục đích |
|------|----------|
| `data/keywords.txt` | Từ khóa tìm kiếm |
| `data/video_links.txt` | Link YouTube |
| `data/tiktok_links.txt` | Link TikTok |
| `data/video_comments.txt` | Comment theo video |

Sửa → **Lưu** → **Thiết lập** lại.

---

## 9. Theo dõi (cột phải)

| Mục | Mô tả |
|-----|--------|
| **Bản thiết lập** | Preview plan + random đã chốt |
| **Lịch hẹn** | Từng profile một dòng, nút **Hủy** riêng |
| **Công việc** | Job đang chạy / xong / lỗi, nút **Dừng** |
| **Log trực tiếp** | Log chi tiết (~1.5s/lần cập nhật) |

---

## 10. TikTok Live song song

Khi **bất kỳ profile nào** trong job có bước `open_video_tiktok` + **Live: xem live**:

- Các profile chạy **song song** (tối đa **20** profile cùng lúc).
- Job thường (YouTube, TikTok không live) vẫn chạy **tuần tự**.

Log: `Bắt đầu chạy N profile (song song cho live TikTok, tối đa 20).`
