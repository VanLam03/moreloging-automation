# Dashboard — Hướng dẫn giao diện

Phiên bản giao diện: **React SPA + Tailwind CSS v4**.
URL mặc định: **http://127.0.0.1:5000**

---

## Bố cục giao diện (Responsive Layout)

Giao diện được tổ chức theo mô hình **Left Sidebar + Right Main Area** có khả năng co giãn linh hoạt:

* **Trên Desktop (màn hình lớn):**
  * **Thanh Left Bar (Profiles):** Cố định ở lề trái (`w-80`), cuộn độc lập chứa danh sách các profile.
  * **Bên phải (Vùng làm việc chính):** Cuộn dọc độc lập, chứa lưới grid gồm **Trình dựng kịch bản** (`lg:col-span-8`) và **Panel cấu hình/chạy** (`lg:col-span-4`).
* **Trên Mobile/Tablet (màn hình nhỏ):**
  * Thanh Left Bar mặc định ẩn đi để tiết kiệm không gian.
  * Xuất hiện nút **Toggle Menu** (icon hamburger) trên Header để trượt mở Left Bar dưới dạng Overlay phủ mờ (Backdrop).
  * Chạm ra ngoài vùng Left Bar hoặc bấm chọn một Profile bất kỳ sẽ tự động đóng Left Bar lại.

---

## 1. Quản lý Profiles (Left Bar)

* **Danh sách Profile:** Hiển thị toàn bộ các profile nhận diện được từ MoreLogin API.
* **Hộp tìm kiếm:** Gõ từ khóa để lọc nhanh tên profile mong muốn.
* **Nút Làm mới 🔄:** Đọc lại danh sách profile trực tiếp từ MoreLogin Local API `:40000`.
* **Nút Tất cả / Bỏ:** Chọn nhanh (tick) hoặc bỏ chọn toàn bộ profile.
* **Checkbox trên từng dòng:** Đánh dấu đưa profile đó vào lượt chạy hiện tại.

---

## 2. Trình dựng kịch bản (Scenario Builder)

Tại khung chính giữa, bạn có thể tự do xây dựng các bước hành động cho từng Profile được chọn:

* **Tự do sắp xếp:** Thêm, xóa hoặc hoán đổi thứ tự các bước bằng các nút mũi tên lên/xuống (Kéo thả/di chuyển tự do).
* **Copy cấu hình:** Nút **Sao chép** cho phép sao chép nhanh kịch bản đang thiết lập của profile hiện tại cho tất cả các profile khác.

---

## 3. Các loại bước hành động (Action Types)

| Loại bước | Mã định danh (`type`) | Các cấu hình tùy chọn |
|-----------|------------------------|-----------------------|
| **1. Truy cập nền tảng** | `navigate` | Tự động mở YouTube hoặc TikTok tương ứng |
| **2. Duyệt trang** | `browse` | Chọn số lần cuộn trang, thời gian chờ `min–max` ngẫu nhiên |
| **3. Tìm kiếm** | `search` | Tự động gõ từ khóa tìm kiếm (lấy từ kịch bản tương tác) |
| **4. Mở kênh** | `open_channel` | Mở trang cá nhân của kênh chỉ định |
| **5. Mở video & Tương tác** | `open_video` | Mở video, xem và tùy chọn thích, follow, lướt ngẫu nhiên, bình luận |

Các tham số động như từ khóa, link kênh, link video, danh sách comment sẽ được phân bổ tự động tuần tự từ dữ liệu file [interaction_farming.json](file:///c:/Users/ADMIN/moreloging-automation/data/interaction_farming.json).

---

## 4. Panel Cấu hình & Trực quan (Cột phải)

Được tổ chức thành 4 tab chức năng tiện lợi:

### Tab 1: Chạy (RunConfigPanel)
* **Cấu hình Tự nhiên & Playback:** Bật/tắt chế độ tự nhiên (mô phỏng gõ phím, cuộn ngẫu nhiên), cấu hình bỏ qua quảng cáo sau N giây, tỷ lệ bình luận.
* **Hẹn lịch kịch bản:** Chọn chạy ngay lập tức hoặc hẹn giờ chạy cụ thể (có hỗ trợ random giây/phút để tránh bị phát hiện).
* **Nút Thiết lập 💾:** Biên dịch và chốt các giá trị ngẫu nhiên trước khi chạy.
* **Nút Chạy ▶:** Gửi lệnh chạy hàng loạt các profile đã tick.
* **Xuất dữ liệu Profile:** Xuất Excel danh sách profile kèm thông tin tài khoản, mật khẩu, proxy.

### Tab 2: Đang chạy (ActiveJobsPanel)
* Hiển thị danh sách các Lượt chạy đang hoạt động (Running), Đã dừng (Stopped) hoặc Đã xong.
* Nút **Dừng** để ngắt tiến trình đang chạy.
* **Live Log Viewport:** Hiển thị log chi tiết thời gian thực của từng profile (cơ chế tự động cập nhật mỗi 1.5 giây).

### Tab 3: Dữ liệu (WordlistEditorPanel)
* Cho phép sửa đổi trực tiếp dữ liệu [interaction_farming.json](file:///c:/Users/ADMIN/moreloging-automation/data/interaction_farming.json) và [actions_schema.json](file:///c:/Users/ADMIN/moreloging-automation/data/actions_schema.json) trực tiếp trên trình duyệt bằng trình soạn thảo JSON có kiểm tra cú pháp.

### Tab 4: Lịch hẹn (ScheduleListPanel)
* Quản lý các phiên chạy đã hẹn lịch chờ trong tương lai, cho phép Hủy lịch hẹn riêng lẻ.
