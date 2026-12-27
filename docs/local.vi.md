# Daylist · Docker Compose và API

[README](../README.md) · [CI/CD](../CI-CD.md)

## Chạy bằng Docker Compose

Cần Docker với Linux containers và Compose v2. Tại thư mục gốc, chạy các lệnh sau.

```sh
node scripts/init-env.mjs
docker compose up -d --build --wait
docker compose ps
```

Mở [Daylist](http://localhost:18080) và [health check](http://localhost:18080/health). Dừng bằng `docker compose down`. Named volume `pg_data` giữ dữ liệu qua các lần khởi động. Cờ `-v` sẽ xóa volume.

- Script dùng Node.js 22 để tạo ba mật khẩu ngẫu nhiên, giữ nguyên `.env` nếu đã có. Nếu chỉ có Docker, sao chép `.env.example` thành `.env` và điền ba mật khẩu độc lập bằng chuỗi hex ngẫu nhiên. Compose nội suy URL từ các biến này.
- Đổi `WEB_PORT` nếu cổng đang bận. `PORT` là cổng nội bộ của Axum. `VITE_API_URL` là tiền tố API công khai khi build, mặc định `/api`. Khi đổi, build lại frontend. `CORS_ORIGIN` phải khớp chính xác origin được phép.
- PostgreSQL khởi tạo role ứng dụng từ `postgres/init.sql` khi volume còn trống. API tự chạy migration khi khởi động. Thay đổi mật khẩu trong `.env` không tự đổi mật khẩu trên volume cũ.

## Tài khoản và phiên đăng nhập

Chọn **Tạo tài khoản** trên màn hình đăng nhập. Tên đăng nhập có 3–32 ký tự gồm chữ Latin không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới. Tên được chuyển về chữ thường. Mật khẩu dài 8–128 ký tự. Đăng ký thành công sẽ tự đăng nhập. Chọn **Đăng xuất** ở góc trên bên phải để kết thúc phiên trên trình duyệt hiện tại.

Cookie HttpOnly có thời hạn tối đa 7 ngày. API lưu mã băm của token phiên trong PostgreSQL. Các yêu cầu POST, PATCH và DELETE cần header `X-Daylist: 1`. Dùng JSON cho dữ liệu đầu vào và gửi kèm cookie. Các thao tác TODO yêu cầu phiên hợp lệ (401) và trả 404 khi ID không thuộc người dùng. TODO cũ chưa có chủ vẫn nằm trong dữ liệu, không tự động gán cho tài khoản mới.

## Dùng Daylist

- Nhấn Enter để thêm nhanh. **Chi tiết** cho phép đặt ưu tiên, trạng thái, danh mục, thẻ, hạn, lặp và nhắc qua Telegram. Hạn được nhập theo múi giờ trình duyệt. Lịch lặp dùng ngày, tuần, tháng theo giờ UTC trên database. Khi hoàn thành một việc lặp, hệ thống tạo một việc mới tính từ hạn trước. Mở lại rồi hoàn thành lần nữa không tạo trùng.
- Dùng **Kanban** để kéo thả hoặc dùng ô trạng thái trên từng thẻ khi sử dụng điện thoại. **Thống kê** hiển thị tiến độ và mức ưu tiên của các việc còn lại. **Lịch sử** lưu 100 hoạt động gần nhất của không gian đang mở. Giao diện sáng hoặc tối được ghi nhớ trên thiết bị.
- Chọn biểu tượng thư mục có dấu cộng để tạo nhóm. Trong **Thành viên**, thêm người đã có tài khoản bằng tên đăng nhập. Thành viên mới tải lại trang và chọn nhóm ở đầu trang. Chọn người nhận ở **Chi tiết**. Danh sách nhóm đọc trực tiếp PostgreSQL sau khi kiểm tra quyền. Danh sách cá nhân dùng Redis riêng.

| Vai trò | Quyền |
| --- | --- |
| Quản trị viên | Người tạo nhóm, quản lý thành viên, vai trò và mọi công việc |
| Quản lý | Tạo, sửa, giao, xóa và đổi trạng thái mọi việc trong nhóm |
| Thành viên | Xem nhóm, chỉ đổi trạng thái việc được giao cho mình |

## Khôi phục mật khẩu

1. Dùng [localhost:18080](http://localhost:18080) và mở **Tài khoản**. Nhập email và chọn **Gửi thư xác minh**.
2. Chọn **Mở hộp thư thử Mailpit** ngay trong ứng dụng hoặc truy cập [Mailpit](http://localhost:18025) với cổng mặc định. Chọn thư **Xác nhận email Daylist**, mở liên kết trong trình duyệt đang đăng nhập và nhấn **Xác nhận**. Tab Tài khoản sẽ tự cập nhật. Mailpit chỉ giữ thư trên máy này. Gmail và Outlook sẽ không nhận được thư thử. Giữ cổng Mailpit trên loopback.
3. Đăng xuất, chọn **Quên mật khẩu?** và nhập email đã xác minh. Mở thư mới trong Mailpit và đặt mật khẩu mới. Link có hiệu lực 20 phút, chỉ dùng một lần và việc đặt lại thu hồi mọi phiên. Mỗi tài khoản được yêu cầu cùng loại thư tối đa một lần mỗi phút.

Nếu chưa thấy thư, kiểm tra địa chỉ đã nhập và chạy `docker compose ps mailpit backend`. Nút mở Mailpit dùng cổng `MAIL_PORT`. Liên kết xác minh yêu cầu đúng tài khoản và đúng trình duyệt. Nếu lần gửi thất bại do máy chủ thư tạm ngừng, hãy thử lại sau khi máy chủ hoạt động. Lần gửi lỗi không làm mất hiệu lực liên kết cũ. Màn hình quên mật khẩu luôn trả lời chung để giữ kín địa chỉ nào đã đăng ký.

Muốn gửi thư thật, cấu hình `SMTP_HOST`, `SMTP_FROM`, `SMTP_USERNAME`, `SMTP_PASSWORD` của backend trong `.env` riêng. Cấu hình bên ngoài dùng STARTTLS trên cổng 587. Đặt `CORS_ORIGIN` trùng địa chỉ mở Daylist. Chạy `docker compose up -d --no-deps --wait backend` rồi tải lại trang. Tài khoản Google dùng cơ chế khôi phục của Google.

## Tích hợp tùy chọn

Đặt các biến trong .env local và chạy `docker compose up -d --force-recreate --no-deps backend` sau khi thay đổi. Không đặt secret trong biến VITE_*.

- **Google** dùng [OAuth cho ứng dụng web](https://developers.google.com/identity/protocols/oauth2/web-server). Tạo web client với redirect URI chính xác `http://localhost:18080/api/auth/google/callback`, trùng origin CORS_ORIGIN. Đặt GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET. Mở Daylist qua đúng host localhost. Tài khoản Google được nhận diện bằng sub, không tự ghép với tài khoản mật khẩu.
- **Telegram** dùng DAYLIST_BOT_TOKEN của một bot riêng do BotFather cấp. Dùng một backend polling, không đặt webhook hay dùng chung bot với CI. Trong **Tài khoản** chọn **Kết nối Telegram**, mở link và nhấn Start trong vòng 10 phút, đợi 15 giây rồi kiểm tra kết nối. Việc cá nhân nhắc cho chủ tài khoản. Việc nhóm chỉ nhắc cho người được giao đã kết nối. Đồng hồ trong tin nhắn dùng UTC+7. Worker quét mỗi 15 giây, thử lại sau một phút khi gửi thất bại, bỏ qua công việc hoàn thành hoặc quá hạn hơn 5 phút. Gửi Telegram sẽ chuyển tiêu đề và hạn cho Telegram.

## Kiểm thử

```sh
node scripts/smoke.mjs http://127.0.0.1:18080
node scripts/planner-test.mjs
```

Chỉ chạy các script trên môi trường thử với Mailpit mặc định. Smoke test tạo tài khoản ngẫu nhiên để kiểm tra quyền truy cập chéo, đăng xuất, CRUD và cache. Planner test kiểm tra phân quyền, lịch lặp, email và thu hồi phiên. Chạy `npm --prefix frontend run e2e` sau khi cài Chromium của Playwright để kiểm thử trình duyệt. Các tài khoản thử vẫn tồn tại nếu dùng volume lâu dài.

Để xem cache trong trình duyệt, đăng nhập, mở Network trong DevTools, thêm một việc rồi nhấn nút tải lại của Daylist hai lần. Xem header trả về của hai yêu cầu GET /api/todos.

Lần đầu trả `X-Cache: MISS`, lần sau trả `HIT`. TTL tối đa 60 giây. Thêm, sửa hoặc xóa trên giao diện rồi gọi GET ngay sẽ thấy `MISS`. Khi Redis mất kết nối sau startup, GET có thể trả `BYPASS` và đọc PostgreSQL. Nếu thao tác xóa cache thất bại, bản cũ có thể tồn tại đến khi hết TTL.

| Phương thức và đường dẫn | Kết quả |
| --- | --- |
| GET /live | 200 khi tiến trình còn phản hồi |
| GET /health | 200 khi cả hai kết nối tốt, 503 nếu có lỗi |
| POST /api/auth/register | username và password → 201 và cookie, trùng tên → 409 |
| POST /api/auth/login | username và password → 200 và cookie, sai thông tin → 401 |
| GET /api/auth/me | 200 kèm id và username hoặc 401 |
| POST /api/auth/logout | 204, thu hồi phiên và xóa cookie |
| GET /api/todos | 200, danh sách mới nhất trước |
| POST /api/todos | `{"title":"Đọc sách"}` → 201 |
| PATCH /api/todos/{id} | `{"completed":true}` hoặc `title` hoặc cả hai → 200 |
| DELETE /api/todos/{id} | 204, không có body |

Tiêu đề dài 1–255 ký tự sau khi bỏ khoảng trắng hai đầu. API trả 400 khi dữ liệu sai, 404 khi không tìm thấy và 500 khi thao tác cơ sở dữ liệu lỗi.

## Triển khai

Compose chỉ mở Nginx và hộp thư thử Mailpit trên loopback. Khi triển khai công khai, bỏ Mailpit và dùng SMTP thật. Cấu hình HTTPS, đặt CORS_ORIGIN đúng origin HTTPS để cookie có cờ Secure và giới hạn tần suất tại gateway. Quản lý bí mật ngoài Git, sao lưu PostgreSQL và dùng `/live` cho liveness, `/health` cho readiness. Không đưa bí mật vào `VITE_*`.
