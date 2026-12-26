# Mở máy chủ tài khoản (làm một lần, khoảng 10 phút)

Dùng gói Spark miễn phí của Firebase, không cần thẻ. Hạn mức mỗi ngày: 50.000 lượt đọc, 20.000 lượt ghi; dung lượng 1 GB.

1. Mở https://console.firebase.google.com, bấm tạo dự án, đặt tên `trongveo`. Tắt Google Analytics.
2. Mục **Authentication** > Get started > **Email/Password** > bật, Save. Không bật "Email link".
3. Vẫn ở Authentication, tab **Templates**: đổi ngôn ngữ mẫu thư sang tiếng Việt. Tab **Settings** > Password policy: đặt tối thiểu 8 ký tự.
4. Mục **Firestore Database** > Create database > vị trí **asia-southeast1 (Singapore)** > Production mode. Vị trí không đổi được về sau.
5. Tab **Rules** của Firestore: xóa hết, dán nội dung tệp `may-chu/firestore.rules`, bấm Publish.
6. **Project settings** (hình bánh răng) > General: chép **Project ID**. Kéo xuống Your apps, bấm biểu tượng Web `</>`, đặt tên `Trong Veo`, đăng ký, chép **apiKey**.
7. Điền hai giá trị vào `khoa` và `duAn` trong `desktop/core/may-chu.js` (hoặc gửi cho Claude điền), rồi build lại. Ba ô `mayChu`, `khoaCong`, `moDen` là của máy chủ bản quyền, cách lấy ở `may-chu/HUONG-DAN.md` trong kho `studioflow`; để trống thì mọi tính năng mở.

`apiKey` của Firebase được thiết kế để nằm công khai trong ứng dụng, chỉ dùng để nhận ra dự án. Việc bảo vệ dữ liệu nằm ở luật truy cập tại bước 5, nên **không được bỏ qua bước 5**. Không gửi cho ai tệp service account (tệp JSON có `private_key`).

Trước khi phát hành rộng: có trang chính sách dữ liệu cá nhân nêu rõ những gì được lưu và cách xóa tài khoản. CH Play và App Store đều đòi trang này.
