# Hệ thống bình luận YouTube

Bình luận tự động khi profile **xem video YouTube** (bước `open_video` hoặc `watch_first`), không áp dụng TikTok.

---

## Bật / tắt

Trên dashboard → **⚙️ Quảng cáo & bình luận**:

- **Bật bình luận theo video_comments.txt** — master switch.
- **Xác suất comment** — % video thực sự comment (mặc định 65%).

Cài đặt lưu trong `state/ui_config.json` → `settings.playback`.

---

## Nguồn comment: `data/video_comments.txt`

```
[video_id_hoặc_url]
Câu comment 1
Câu comment 2
```

Ví dụ:

```
[fD2qcR79S20]
Hay quá!
Nghe chill thật

[https://www.youtube.com/watch?v=Xw0gr1AR9M4]
Video hay quá
```

Hệ thống chuẩn hoá `video_id` từ URL (`watch?v=...` hoặc `youtu.be/...`).

---

## Luồng khi chạy

```
Đang xem video (human_watch)
  → ~45–72% thời gian xem: chọn comment
  → pick_comment(profile, video_url)
  → post_youtube_comment(page, text)
  → thành công: confirm_comment_used → xóa câu khỏi file
  → thất bại: cancel_comment_pick → giữ queue
```

**Log thường thấy:**

```
[P-3] Bình luận video [fD2qcR79S20]
[P-3] Đã bình luận: Hay quá!…
```

**Bỏ qua:**

```
[P-3] Bỏ qua bình luận (không còn câu / profile đã comment video)
```

---

## Quy tắc phân phối

| Quy tắc | Chi tiết |
|---------|----------|
| Theo video | Mỗi section = một video, queue comment riêng |
| Theo profile | Mỗi profile comment **tối đa 1 lần** / video |
| Random câu | `random.choice` trong queue còn lại |
| Sau khi gửi | Câu bị xóa khỏi `video_comments.txt` + đánh dấu trong `comment_usage.json` |

---

## State: `state/comment_usage.json`

Lưu:

- `profile_video_used` — profile nào đã comment video nào.
- `video_queues` — comment còn lại (sync với file).
- `pending` — comment đang chờ confirm (tránh double-pick).

Có thể xóa file này để reset (profile được comment lại video cũ).

---

## Điều kiện comment thành công

1. Checkbox **Bật bình luận** đang bật.
2. Video đang xem có section trong `video_comments.txt`.
3. Còn câu comment trong queue.
4. Profile chưa comment video đó trước đó.
5. Random xác suất pass (`commentChance`).
6. YouTube hiển thị ô comment (đã đăng nhập, không bị chặn).
7. Thời gian xem đủ dài để tới mốc ~45–72%.

---

## Hành vi kèm theo (không phải bước workflow)

Khi bật bình luận, code gọi `human_watch()` có thể kèm:

- **Lướt phần bình luận** — scroll xuống vùng comment (~45% thời gian xem).
- **Tạm dừng video** — nếu chế độ tự nhiên bật hoặc chạy chung `human_watch`.

Đây là hành vi nội bộ trong `lib/humanize.py`, không phải bước riêng trên dashboard.

---

## Module liên quan

| File | Vai trò |
|------|---------|
| `lib/comments.py` | Đọc file, `CommentAssigner`, gửi comment Playwright |
| `lib/humanize.py` | `human_watch` — lên lịch comment khi xem |
| `lib/playback.py` | `postComment`, `commentChance` defaults |
| `lib/runner.py` | Truyền `playback` + `video_url` vào watch |
