# Daylist · Phase 6–12

[README](../README.md) · [Cách chạy và sao lưu](phases.vi.md) · [Bản local](http://localhost:18080)

Sau khi sao lưu, chạy `docker compose up -d --build --wait` từ thư mục gốc. Backend tự áp dụng [migration 0006](../backend/migrations/0006_studio.sql). Nếu đang mở bản cũ, đóng các tab Daylist rồi mở lại. Có thể thử cả bảy mục bằng tài khoản local, để trống toàn bộ khóa tích hợp mới.

## Thử trên giao diện

| Phase | Mục | Cách dùng |
| --- | --- | --- |
| 6 | Nhà thú cưng | Hoàn thành một việc lần đầu để nhận hoa. Cứ 5 hoa tăng một cấp. Xem 6 mốc tiến hóa, mở đồ trang trí và theo dõi huy hiệu. Chọn lại một món để cất đi. |
| 7 | Tập trung | Chọn 15, 25, 45 hoặc 60 phút. Gắn việc cá nhân hoặc chọn phòng nhóm. Có thể tạm dừng, tiếp tục và bật tiếng mưa, sóng hoặc lửa trại. Phiên vẫn chạy khi đóng tab. Mỗi phiên đủ giờ thêm một cây khi ứng dụng cập nhật. |
| 8 | Thói quen và Tổng kết | Tạo thói quen, đánh dấu hoặc bỏ dấu trong 7 ngày gần nhất, lưu trữ hoặc khôi phục. Xem bản đồ hoạt động 26 tuần và tổng kết 7 ngày hoặc từ đầu tháng. |
| 9 | Bạn bè | Mời theo tên đăng nhập. Sau khi được đồng ý, hai bên có thể ghé nhà, xem vườn và tưới cây cho nhau mỗi ngày một lần theo UTC. Có thể thu hồi lời mời hoặc hủy kết bạn. |
| 10 | Tiện ích | Cài Daylist nếu trình duyệt hỗ trợ. Bật **Cho phép làm việc ngoại tuyến** khi dùng máy riêng. |
| 11 | Trợ lý | Nhập “Thứ sáu 8 giờ tối học Docker”, chọn **Phân tích**, kiểm tra hạn và chọn **Chia nhỏ theo mẫu**. Chỉnh các bước rồi chọn **Thêm vào kế hoạch**. Gợi ý theo mức năng lượng và các mẫu chạy trên thiết bị. |
| 12 | Tiện ích và Tổng kết | Chuyển giữa tiếng Việt và tiếng Anh, tải lịch `.ics` cho một việc cá nhân có hạn, tải ảnh PNG tổng kết hoặc chia sẻ khi thiết bị hỗ trợ. Ảnh tổng kết chỉ chứa số liệu. |

**Quyền riêng tư.** Kết bạn không cấp quyền xem danh sách việc. Chỉ thành viên nhóm mới thấy phòng tập trung và thú cưng chung của nhóm. Quản trị viên nhóm có thể đổi tên thú cưng. Trong phòng, mọi người thấy tên thành viên và trạng thái đồng hồ. Tiêu đề việc cá nhân được giữ riêng.

Nếu bạn bị xóa khỏi nhóm khi đang tập trung, phiên đang chạy sẽ chuyển sang chế độ riêng tư. Bạn vẫn có thể hoàn thành hoặc dừng phiên đó.

**Ngoại tuyến.** Mở ứng dụng một lần khi có mạng để trình duyệt tải giao diện. Khi bật tính năng, trình duyệt lưu tối đa 200 tiêu đề việc cá nhân chưa xong và các bản nháp trong `localStorage`. Khi mất mạng, bạn có thể đọc danh sách này, thêm và bỏ bản nháp. Chỉnh sửa việc cũ và thao tác nhóm cần kết nối. Khi có mạng và đăng nhập đúng tài khoản, mỗi bản nháp được đồng bộ một lần theo mã riêng. Đăng xuất xóa danh sách đã tải. Bản nháp chưa gửi vẫn ở trên thiết bị. Xóa dữ liệu trang web trước khi đồng bộ sẽ làm mất bản nháp.

## Kết nối tùy chọn

Các biến dưới đây mặc định trống trong [mẫu cấu hình](../.env.example). Khi cần, điền vào `.env` riêng của môi trường, chạy `docker compose up -d --wait backend` rồi tải lại trang. Giữ khóa bí mật ngoài Git và ảnh Docker. Chỉ các cờ trạng thái, mã ứng dụng công khai và khóa công khai VAPID được gửi cho giao diện qua `/api/auth/options`.

- **AI** cần `PLANNER_AI_URL` là địa chỉ HTTPS đầy đủ tương thích Chat Completions, `PLANNER_AI_MODEL` và `PLANNER_AI_KEY`. Chỉ khi chọn **Gửi tiêu đề cho AI**, máy chủ mới gửi tiêu đề đã chọn cùng chỉ dẫn ngôn ngữ. Người dùng xem lại tối đa 7 bước trước khi lưu. Nên đặt giới hạn chi tiêu ở nhà cung cấp trước khi bật.
- **Google Calendar** cần `CALENDAR_CLIENT_ID` của ứng dụng OAuth Web có origin khớp địa chỉ trang, ví dụ `http://localhost:18080`. Bật Calendar API cho dự án Google. Chọn **Nạp Google Calendar** để tải thư viện, rồi cấp quyền `calendar.events.owned` khi đồng bộ. Mỗi lần gửi sẽ tạo hoặc cập nhật một sự kiện 30 phút trên lịch chính. Lấy dữ liệu về yêu cầu xác nhận thay tên và hạn của việc đã liên kết. Daylist chỉ dùng mã truy cập cho thao tác đang thực hiện. Xem [Google Identity](https://developers.google.com/identity/oauth2/web/guides/use-token-model) và [Calendar Events](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert).
- **Web Push** cần `VAPID_CONTACT` dạng `mailto:` và `VAPID_PKCS8` là khóa riêng P-256 định dạng PKCS#8 DER mã hóa base64url không đệm. Dùng HTTPS hoặc localhost. Trong **Tiện ích**, bật thông báo và cấp quyền trình duyệt. Đặt hạn và thời gian nhắc cho một việc. Máy chủ gửi thông báo chung qua dịch vụ trình duyệt được hỗ trợ, không kèm tiêu đề. Xem [VAPID](https://www.rfc-editor.org/rfc/rfc8292) và [PushManager](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe).

## Kiểm thử trên dữ liệu tạm

Các bài kiểm thử tạo tài khoản và dữ liệu mẫu. Dùng một bản Compose thử nghiệm riêng có PostgreSQL, Redis và Mailpit riêng. Ví dụ bên dưới giả định bản thử đã chạy với `WEB_PORT=18181`, `CORS_ORIGIN=http://localhost:18181` và `MAIL_PORT=18125`. Nếu dùng cổng mặc định của CI, bỏ hai biến cổng kiểm thử để dùng 18080 và 18025.

```powershell
$env:DAYLIST_TEST_PORT = '18181'
$env:DAYLIST_MAIL_TEST_PORT = '18125'
node scripts/smoke.mjs http://localhost:18181
node scripts/planner-test.mjs
node scripts/extended-test.mjs
node scripts/studio-test.mjs
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run lint
$env:CHROME_CHANNEL = 'chrome'
npm.cmd --prefix frontend run e2e
```

Ví dụ dùng Chrome đã cài trên Windows. Các bài kiểm thử trình duyệt dùng phản hồi mô phỏng cho AI, Google và Web Push. Chúng kiểm tra giao diện và thao tác xác nhận. Việc gửi thông báo thật, quyền Google và phản hồi của mô hình thực cần được kiểm tra riêng sau khi bật từng dịch vụ.
