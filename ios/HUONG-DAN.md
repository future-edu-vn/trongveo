# Bản iPhone, iPad và CarPlay

Tệp `TrongVeo.ipa` do GitHub Actions dựng (workflow **iOS**) là bản **chưa ký**. iOS không cho cài app chưa ký, nên phải ký bằng một tài khoản Apple.

| Cách cài | Chi phí | Hạn dùng | CarPlay |
|---|---|---|---|
| Sideloadly hoặc AltStore, tài khoản Apple miễn phí | 0 đồng | 7 ngày, sau đó ký lại (dữ liệu giữ nguyên) | Tiếng ra loa xe, màn hình Đang phát, nút trên vô lăng. Không có biểu tượng Trong Veo trên CarPlay |
| Tài khoản Apple Developer, cài qua TestFlight | 99 USD mỗi năm | TestFlight 90 ngày mỗi bản | Như trên; có đủ thư viện khi Apple cấp quyền |
| App Store | 99 USD mỗi năm | Không hạn | Đủ, khi Apple cấp quyền |

## Quyền CarPlay
Biểu tượng Trong Veo và danh sách Bài hát, Album, Danh sách, Radio trên màn hình CarPlay cần quyền `com.apple.developer.carplay-audio`. Quyền này do Apple xét cho từng tài khoản Developer, xin tại https://developer.apple.com/contact/carplay. Mã trong app đã viết sẵn, có quyền là chạy.

## Dựng trên máy Mac
`npm ci && node tools/dung-android.mjs ios && bash tools/dung-ios-thu-vien.sh && cd ios && BAN=0.2.0 SO=1 xcodegen && open TrongVeo.xcodeproj`

## Khác bản Android
- Nhạc nằm trong app Tệp, mục "Trên iPhone", thư mục "Trong Veo". Thêm nhạc bằng nút "Thêm nhạc" hoặc chép thẳng vào thư mục đó.
- iOS cho phần giao diện ngủ khi app xuống nền. Nhạc trên máy, trên Drive và radio vẫn phát tiếp; nhạc Telegram và việc tải về dài có thể dừng, mở app lại thì chạy tiếp.
