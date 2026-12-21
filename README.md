# todos-list-cloud

[![CI](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/ci.yml)

Daylist là ứng dụng TODO 3 tầng. Xem [quy trình CI/CD và cách phát hành lên AWS](CI-CD.md).

Trình duyệt → Nginx (React, Vite, TypeScript, Tailwind) → Axum (Rust, Tokio, SQLx) → PostgreSQL 16 và Redis 7.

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

## Kiểm thử

```sh
node scripts/smoke.mjs http://127.0.0.1:18080
```

Chạy khi không có người khác ghi dữ liệu. Script tạo và xóa một TODO thử nghiệm, kiểm tra health, validation, CRUD, mã lỗi và cache. Dockerfile backend cũng chạy unit test trước khi tạo image.

Để xem trực tiếp cache, chạy trong PowerShell (trên Linux/macOS thay `curl.exe` bằng `curl`).

```powershell
docker compose exec -T redis redis-cli DEL todos:v1:list
curl.exe -i http://localhost:18080/api/todos
curl.exe -i http://localhost:18080/api/todos
docker compose exec -T redis redis-cli TTL todos:v1:list
```

Lần đầu trả `X-Cache: MISS`, lần sau trả `HIT`. TTL tối đa 60 giây. Thêm, sửa hoặc xóa trên giao diện rồi gọi GET ngay sẽ thấy `MISS`. Khi Redis mất kết nối sau startup, GET có thể trả `BYPASS` và đọc PostgreSQL. Nếu thao tác xóa cache thất bại, bản cũ có thể tồn tại đến khi hết TTL.

| Phương thức và đường dẫn | Kết quả |
| --- | --- |
| GET /live | 200 khi tiến trình còn phản hồi |
| GET /health | 200 khi cả hai kết nối tốt, 503 nếu có lỗi |
| GET /api/todos | 200, danh sách mới nhất trước |
| POST /api/todos | `{"title":"Đọc sách"}` → 201 |
| PATCH /api/todos/{id} | `{"completed":true}` hoặc `title` hoặc cả hai → 200 |
| DELETE /api/todos/{id} | 204, không có body |

Tiêu đề dài 1–255 ký tự sau khi bỏ khoảng trắng hai đầu. API trả 400 khi dữ liệu sai, 404 khi không tìm thấy và 500 khi thao tác cơ sở dữ liệu lỗi.

## Triển khai

Compose chỉ công bố Nginx trên loopback. Đây là danh sách dùng chung, chưa có xác thực người dùng. Trước khi công khai, đặt sau gateway có HTTPS, xác thực và giới hạn tần suất. Quản lý bí mật ngoài Git, sao lưu PostgreSQL và dùng `/live` cho liveness, `/health` cho readiness. Với cơ sở dữ liệu quản lý sẵn, cấp role có quyền chạy migration trên schema đích. Không đưa bí mật vào `VITE_*`.
