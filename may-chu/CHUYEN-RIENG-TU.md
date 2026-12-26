# Chuyển kho Trong Veo sang riêng tư

Vì định thu phí nên mã nguồn không nên để công khai. Kho chuyển riêng tư **không** thu lại được những bản sao mà người khác đã tải từ trước.

## Anh làm (2 phút)

1. Mở https://github.com/future-edu-vn/trongveo/settings
2. Kéo xuống cuối, mục **Danger Zone** > **Change repository visibility** > **Change to private**, gõ tên kho để xác nhận.
3. Vào https://github.com/settings/security, bật xác thực hai lớp nếu chưa có.

## Hệ quả cần biết

| Việc | Ảnh hưởng | Cách xử lý |
|---|---|---|
| Nút "Có bản mới" trong ứng dụng, liên kết tải ở mục Releases | Người ngoài không xem được nữa | Tạo kho công khai mới, ví dụ `future-edu-vn/tai-ve`, chỉ chứa tệp cài đặt, không có mã nguồn. Đổi địa chỉ trong `desktop/core/banmoi.js` **trước** khi chuyển riêng tư |
| GitHub Actions | Kho riêng tư gói miễn phí có khoảng 2.000 phút mỗi tháng, tính chung cả tài khoản; máy Windows tính gấp 2, macOS tính gấp 10 | Chỉ chạy bản iOS khi cần phát hành |
| Website giới thiệu | Phần nào lấy dữ liệu từ kho này sẽ hỏng | Trỏ sang kho `tai-ve` |
| Bản đã phát hành | Vẫn chạy bình thường | |

Nên làm theo thứ tự: tạo kho `tai-ve`, phát hành một bản có địa chỉ mới, rồi mới chuyển riêng tư.
