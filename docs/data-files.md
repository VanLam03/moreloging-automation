# File dữ liệu (`data/`)

Tất cả file nguồn nằm trong `data/`. Dashboard có editor để sửa và **Lưu** qua API; hoặc sửa trực tiếp bằng editor + **Ctrl+S**.

Dòng bắt đầu bằng `#` bị bỏ qua (trừ khi nằm trong nội dung comment).

---

## `keywords.txt`

**Dùng cho:** bước **Tìm kiếm** khi tick 🎲 random.

**Định dạng:** mỗi dòng một từ khóa.

```
nhạc chill
lofi study
triết lí cổ nhân
```

- Mỗi profile có thể trúng từ khóa khác nhau khi Thiết lập/Chạy.
- File rỗng → lỗi khi build plan có bước search random.

---

## `video_links.txt`

**Dùng cho:** bước **Mở video (link từ file)**.

**Định dạng:** mỗi dòng một URL YouTube đầy đủ.

```
https://www.youtube.com/watch?v=fD2qcR79S20
https://www.youtube.com/watch?v=Xw0gr1AR9M4
```

- Luôn random từ file (không nhập link tay trong bước).
- Comment trong file (`#https://...`) không được chọn.

---

## `tiktok_links.txt`

**Dùng cho:** bước **Mở video TikTok (link từ file)**.

**Định dạng:** mỗi dòng một URL TikTok (video hoặc live).

```
https://www.tiktok.com/@user/video/1234567890
https://www.tiktok.com/@channel/live
```

- Luôn random từ file.
- Bật **Live: xem live** trên bước → xem đến hết phiên (cap 6 giờ).

---

## `video_comments.txt`

**Dùng cho:** bình luận YouTube khi xem video.

**Định dạng:** section `[video_id hoặc url]`, mỗi dòng dưới section là một câu comment.

```
[fD2qcR79S20]
Hay quá, nghe đi nghe lại không chán
Bài này chill thật

[https://www.youtube.com/watch?v=Xw0gr1AR9M4]
Video hay, nội dung rõ ràng
Cảm ơn bạn đã chia sẻ
```

**Quy tắc:**

- `video_id` trong `[...]` phải **khớp** video đang xem (so khớp qua `v=` trong URL).
- Mỗi profile chỉ comment **một lần** trên một video (theo `state/comment_usage.json`).
- Comment gửi **thành công** → tự **xóa** khỏi file nguồn.

Chi tiết: [comments.md](comments.md).

---

## Fingerprint thay đổi file

Hệ thống tính `wordlistRev` từ hash nội dung:

- `keywords.txt`
- `video_links.txt`
- `video_comments.txt`
- `tiktok_links.txt`

Đổi file → rev đổi → cần **Thiết lập** lại để preview khớp (hoặc hệ thống rebuild khi Chạy).

---

## Ví dụ bộ file tối thiểu

| File | Tối thiểu |
|------|-----------|
| `keywords.txt` | ≥ 1 dòng từ khóa (nếu dùng search random) |
| `video_links.txt` | ≥ 1 link active (nếu dùng open_video) |
| `tiktok_links.txt` | ≥ 1 link (nếu dùng open_video_tiktok) |
| `video_comments.txt` | Section trùng `video_id` với link trong `video_links.txt` (nếu bật comment) |
