# Khắc phục sự cố

---

## MoreLogin & kết nối

| Hiện tượng | Nguyên nhân | Cách xử lý |
|------------|-------------|------------|
| *MoreLogin chưa sẵn sàng* | Local API `:40000` không chạy | Mở MoreLogin Desktop, đăng nhập → **Tải lại** |
| CDP chưa sẵn sàng | Browser chưa kịp mở sau `start` | Đợi; thử mở profile thủ công trong MoreLogin |
| Không kết nối được CDP | Profile crash / port sai | Đóng profile trong MoreLogin → chạy lại job |

---

## Dashboard & cấu hình

| Hiện tượng | Cách xử lý |
|------------|------------|
| Bấm Chạy không phản hồi | Tick **Đưa vào lượt chạy** ít nhất 1 profile |
| Random vẫn dùng link/từ cũ | **Ctrl+S** lưu file → **Thiết lập** lại |
| Sửa file trong editor không đổi | File chưa lưu ra đĩa |
| Sửa `.py` không thấy đổi | Restart `python app.py` |
| Sửa giao diện không đổi | **Ctrl+F5** (cache bust `app.js?v=...`) |
| Cấu hình mất khi mở lại | Kiểm tra `state/ui_config.json` có ghi được không |

---

## YouTube / Playwright

| Hiện tượng | Nguyên nhân | Cách xử lý |
|------------|-------------|------------|
| `navigating to ... domcontentloaded` timeout | Mạng/proxy chậm, captcha, popup cookie | Kiểm tra proxy; mở profile tay vào cùng URL |
| Không tìm thấy video | Trang chưa load / selector đổi | Xem log `Tìm thấy N video (URL hiện tại: ...)` |
| `interaction_farming.json` rỗng | File chưa có mục nào hoặc JSON không hợp lệ | Thêm ít nhất 1 mục (bao gồm `platform`, `keyword`, `idChannel`) |
| Skip QC không hoạt động | Không có nút Skip / chưa đủ thời gian chờ | Tăng *Chờ tối thiểu* trong playback |

---

## Bình luận

| Hiện tượng | Nguyên nhân | Cách xử lý |
|------------|-------------|------------|
| Không thấy log bình luận | Checkbox tắt | Bật **Tự động bình luận ngẫu nhiên** trong ⚙️ Cấu hình Tự nhiên & Playback |
| `Bỏ qua bình luận (không còn câu...)` | Mục video không có trường `comments` | Thêm mảng `comments` vào mục tương ứng trong `interaction_farming.json` |
| Profile đã comment video | `used_comments.json` | Xóa `state/used_comments.json` để reset (cẩn thận) |
| `Không thấy ô bình luận` | Chưa đăng nhập YT / UI đổi | Đăng nhập profile; kiểm tra tay trên browser |
| Comment xong nhưng không thấy trên YT | Gửi thất bại / moderation | Xem log `Không gửi được bình luận` |

---

## TikTok

| Hiện tượng | Cách xử lý |
|------------|------------|
| Không có mục TikTok trong `interaction_farming.json` | Thêm mục có `"platform": "tiktok"` vào `interaction_farming.json` |
| Live không kết thúc | Có cap 6 giờ an toàn; bấm **Dừng** job |
| Chỉ 5/20 profile chạy live | Đã nâng cap lên 20; kiểm tra `LIVE_TIKTOK_MAX_PARALLEL` trong `jobs.py` |

---

## Tab & đóng profile

| Hiện tượng | Ghi chú |
|------------|---------|
| Tab YouTube vẫn còn sau job | Chỉ đóng **tab đang automation**; profile vẫn đóng qua API |
| Muốn giữ tab sau job | Cần sửa `close_after` / logic trong `runner.py` |

---

## Hẹn giờ

| Hiện tượng | Cách xử lý |
|------------|------------|
| *Giờ hẹn đã qua* | Đổi ngày/giờ hoặc bật 🎲 random → **Thiết lập** lại |
| Ngày hẹn qua khi mở dashboard | UI tự chuyển sang hôm nay, cần Thiết lập lại |

---

## Log hữu ích

Khi báo lỗi, gửi kèm:

1. Dòng log đầy đủ (sau `LỖI:` hoặc `Timeout`).
2. Profile name (`P-x`).
3. Bước đang chạy (số thứ tự / loại).
4. Đã **Thiết lập** chưa, `postComment` bật hay tắt.

---

## Kiểm tra nhanh từ terminal

```powershell
# MoreLogin API
curl http://127.0.0.1:40000

# Dashboard
curl http://127.0.0.1:5000/api/profiles

# Đọc dữ liệu kịch bản
curl http://127.0.0.1:5000/api/wordlist/farming
```
