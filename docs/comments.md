# Hệ thống bình luận tự động

Hệ thống hỗ trợ gửi bình luận tự động khi các profile thực thi hành động xem video (trong bước `open_video` của cả YouTube và TikTok).

---

## 1. Bật / tắt

Trên Dashboard → **⚙️ Cấu hình Tự nhiên & Playback**:
* **Tự động bình luận ngẫu nhiên** — Công tắc chính để bật/tắt tính năng gửi bình luận.
* **Tỷ lệ bình luận** — Tỷ lệ phần trăm video thực sự được gửi bình luận (ví dụ: mặc định là 65% số video).

Cài đặt này được lưu trữ trong `state/ui_config.json` -> `settings.playback`.

---

## 2. Nguồn bình luận: `data/interaction_farming.json`

Bể chứa câu bình luận được cấu hình trực tiếp theo từng mục video trong file [interaction_farming.json](file:///c:/Users/ADMIN/moreloging-automation/data/interaction_farming.json) ở trường `comments`:

```json
{
  "platform": "youtube",
  "idChannel": "@lofigirl",
  "comments": [
    "Nghe nhạc học bài tập trung quá",
    "Giai điệu thư giãn thật sự",
    "Bài này chill thế"
  ]
}
```

---

## 3. Cơ chế chống trùng bình luận: `state/used_comments.json`

Để tránh việc một profile gửi đi gửi lại cùng một câu bình luận hoặc spam lặp lại trên cùng một kênh, hệ thống sử dụng cơ chế khóa trạng thái:
* Trạng thái đã sử dụng được lưu tại [used_comments.json](file:///c:/Users/ADMIN/moreloging-automation/state/used_comments.json) dưới dạng mảng các khóa duy nhất theo định dạng: `{platform}::{channel_id}::{nội_dung_bình_luận}`.
* **Luồng phân phối:**
  1. Khi đến mốc thời gian ngẫu nhiên trong khoảng thời gian xem video (khoảng 10% đến 90% thời lượng xem).
  2. Hệ thống đọc danh sách khóa đã dùng từ `used_comments.json`.
  3. Lọc ra các câu bình luận chưa từng được gửi cho kênh này bởi bất cứ profile nào.
  4. Lựa chọn ngẫu nhiên một câu chưa dùng để tiến hành bình luận.
  5. Nếu gửi thành công, ghi nhận khóa mới vào `used_comments.json`.
  6. Nếu toàn bộ bể bình luận của kênh đã được sử dụng hết, hệ thống sẽ tự động chọn ngẫu nhiên lại một câu từ bể cũ để tiếp tục nhằm tránh bị thiếu log.

---

## 4. Điều kiện để gửi bình luận thành công
1. Đã bật tùy chọn **Tự động bình luận ngẫu nhiên** trên bảng điều khiển.
2. Mục video đang xem trong `interaction_farming.json` có định nghĩa danh sách `comments`.
3. Vượt qua kiểm tra xác suất ngẫu nhiên (`commentChance`).
4. Profile đã đăng nhập vào nền tảng thành công và có ô bình luận hiển thị trên giao diện trình duyệt.
