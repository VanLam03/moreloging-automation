# File dữ liệu (`data/`)

Tất cả file nguồn cấu hình kịch bản và các bước của dự án MoreLogin Automation nằm trong thư mục `data/`. Bạn có thể chỉnh sửa trực tiếp qua tab **Dữ liệu** trên Dashboard và bấm **Lưu thay đổi** hoặc sửa trực tiếp qua file vật lý.

---

## 1. `interaction_farming.json`

**Mục đích:** File này chứa toàn bộ danh sách các mục tương tác cần thực thi (bể dữ liệu). Các bước của profile (như Tìm kiếm, Mở kênh, Mở video & Tương tác) sẽ tự động lấy dữ liệu tương ứng từ file này để chạy thay vì lấy từ các file text riêng lẻ.

**Định dạng:** Mảng JSON các đối tượng.

Ví dụ:
```json
[
  {
    "platform": "youtube",
    "keyword": "nhạc lofi chill",
    "idChannel": "@lofigirl",
    "videoDuration": 120,
    "comments": [
      "Nghe nhạc học bài tập trung quá",
      "Giai điệu thư giãn thật sự",
      "Bài này chill thế"
    ]
  },
  {
    "platform": "tiktok",
    "keyword": "vlog đời sống",
    "idChannel": "linh_vlog",
    "videoDuration": 60,
    "comments": [
      "Video thú vị quá bạn ơi",
      "Follow và tim cho bạn nè"
    ]
  }
]
```

**Các trường thông tin:**
* `platform`: Nền tảng thực thi (`youtube` hoặc `tiktok`).
* `keyword`: Từ khóa tìm kiếm (sử dụng trong bước `search`).
* `idChannel`: ID kênh/profile để tìm kiếm hoặc mở trực tiếp (sử dụng trong bước `open_channel` hoặc `open_video`).
* `videoDuration`: Thời lượng xem video tối đa tính bằng giây (sử dụng trong bước `open_video`).
* `comments`: Danh sách bình luận mẫu dành riêng cho mục tương tác này.

---

## 2. `actions_schema.json`

**Mục đích:** Định nghĩa danh sách các loại bước hành động (Action Types) và các tham số tương ứng để hiển thị động trên giao diện **Trình dựng kịch bản (Scenario Builder)**.

**Định dạng:** Mảng JSON định nghĩa cấu trúc.

Ví dụ:
```json
[
  {
    "type": "navigate",
    "label": "1. Truy cập nền tảng",
    "description": "Điều hướng trình duyệt đến trang chủ YouTube hoặc TikTok"
  },
  {
    "type": "browse",
    "label": "2. Duyệt trang",
    "description": "Thực hiện cuộn lướt ngẫu nhiên để mô phỏng người dùng thật",
    "options": [
      {
        "name": "scrollTimes",
        "label": "Số lần cuộn trang",
        "type": "number",
        "default": 3
      }
    ]
  }
]
```

---

## 3. Fingerprint thay đổi file (`wordlistRev`)

Hệ thống tự động tính toán mã hash đại diện (`wordlistRev`) từ nội dung của cả hai file JSON trên:
* Khi bạn lưu thay đổi, mã `wordlistRev` sẽ thay đổi.
* Bạn cần bấm **Thiết lập** lại trên Dashboard để cập nhật bản xem trước của kịch bản khớp chính xác với dữ liệu mới nhất.
