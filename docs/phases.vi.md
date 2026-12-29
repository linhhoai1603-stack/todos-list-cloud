# Daylist · Tính năng và vận hành Phase 1–5

[README](../README.md) · [Ứng dụng local](local.vi.md) · [Phase 6–12](studio.vi.md) · [VMware](../infra/self-hosted/README.md)

Mã trên GitHub và phiên bản trong VM có thể khác nhau. Merge vào nhánh chính của repo public không bật VM, không cập nhật tunnel và không tự triển khai lên máy cá nhân.

## 1. Nâng cấp bản local

Chạy ở thư mục gốc với Node.js 22 và Docker Compose v2. Sao lưu dữ liệu và khóa trước khi nâng cấp. Backend tự chạy các migration còn thiếu đến `0006_studio.sql` lúc khởi động.

```powershell
node scripts/init-env.mjs
node scripts/init-extras.mjs
docker compose up -d --build --wait
curl.exe -fsS http://localhost:18080/health
```

`init-env` giữ nguyên file .env cũ. `init-extras` bổ sung biến còn thiếu và tạo mật khẩu cho **kho Restic mới**. Nếu đã có dữ liệu 2FA hoặc backup, phải khôi phục khóa gốc trước. Giá trị đã khai báo rỗng cần được điền thủ công. Không đưa .env, runtime.env, khóa, mật khẩu hoặc bản dump vào Git.

Mở [Daylist local](http://localhost:18080). Trong **Chi tiết**, thêm mô tả Markdown và việc con. Nút bình luận trên thẻ mở nội dung và checklist. Người có quyền sửa việc có thể đánh dấu từng bước. Hoàn tất việc lặp sẽ sao chép mô tả, đặt lại checklist và tạo kỳ mới.

- **Ngày của tôi** tổng hợp việc chưa xong có hạn của cá nhân và việc được giao trong các nhóm còn tham gia. Các mốc thời gian theo thiết bị.
- **Lịch** cho phép chọn ngày, di chuyển theo tháng và kéo việc sang ngày khác. Trên di động, sửa hạn trong trình chỉnh sửa.
- **Thùng rác** cho phép người có quyền quản lý khôi phục trong 30 ngày. Worker chạy mỗi giờ để xóa vĩnh viễn việc hết hạn cùng bình luận và thông báo liên quan. Sao lưu cũ có thể vẫn chứa nội dung đó.

### Khu vườn và thú cưng

Nhấn vào **Vườn của Bơ** trên ảnh bìa. Mở **Tủ đồ** để chọn mèo, thỏ hoặc cún, đổi tên và chọn phụ kiện. Nhấn **Lưu thay đổi** để dùng trên mọi thiết bị. Chạm vào thú cưng để vuốt ve. Bạn có thể tắt **Hiệu ứng** riêng trên thiết bị.

Mỗi việc chỉ tặng một hoa cho người đầu tiên đánh dấu hoàn thành. Việc nhóm cũng áp dụng quy tắc này. Mở lại, xóa hoặc khôi phục việc không làm thay đổi số hoa. Mỗi kỳ của việc lặp là một việc riêng. Mỗi 5 hoa tăng một cấp. Khăn len, cúc trắng, mũ cói, vương miện và mũ sao mở lần lượt ở mốc 1, 3, 6, 10 và 20 hoa. Dùng phụ kiện không tốn hoa. Nghỉ bao lâu cũng giữ nguyên tiến độ.

Biểu đồ 7 ngày dùng giờ thiết bị. Khi nâng cấp, các việc cá nhân đang hoàn thành được cộng vào tổng. Dữ liệu cũ thiếu ngày hoàn thành nên không hiện trên biểu đồ. Việc nhóm đã hoàn thành trước bản cập nhật không được gán thưởng vì không rõ người hoàn thành.

**Tải bưu thiếp** tạo ảnh PNG ngay trong trình duyệt, có tên thú cưng, tổng hoa và cấp. Ảnh không chứa tên tài khoản hay nội dung công việc và không tự đăng lên mạng.

**API** yêu cầu đăng nhập. `GET /api/garden` trả về vườn của tài khoản hiện tại. `PATCH /api/garden` nhận `name`, `pet` và `item`. Backend kiểm tra mốc mở khóa. Bảng `garden_blooms` dùng UUID công việc làm khóa chính, ghi cùng giao dịch cập nhật công việc và không lưu tiêu đề.

## 2. Cộng tác và WebSocket

Viết `@username` trong bình luận để nhắc thành viên. Người tạo và người được giao cũng nhận thông báo khi người khác bình luận. Chuông hiển thị tối đa 100 thông báo gần nhất. Người bị gỡ khỏi nhóm mất quyền đọc nội dung và thông báo của nhóm.

Backend dùng PostgreSQL LISTEN/NOTIFY sau khi giao dịch commit. WebSocket `/api/events` chỉ gửi tín hiệu tải lại. Mọi yêu cầu đọc lại phải qua kiểm tra phiên và quyền, Redis vẫn dùng cho danh sách cá nhân. Khi socket mất kết nối, client thử kết nối lại và tải định kỳ. Origin phải khớp chính xác với `CORS_ORIGIN`, kể cả hostname và cổng.

**Khi nâng cấp VMware** cập nhật [Nginx công khai](../infra/self-hosted/cloudflare/nginx.conf.example) trên edge với đúng hostname. Giữ cấu hình tunnel và thay file `/etc/nginx/conf.d/daylist-tunnel.conf` sau khi sao lưu. Chạy `sudo nginx -t && sudo systemctl reload nginx`. Provision lại app và edge khi đã sẵn sàng mở website. Kiểm tra trình duyệt nhận HTTP 101 tại `/api/events`.

## 3. GHCR và triển khai VMware

[CI](../.github/workflows/ci.yml) chỉ gọi [workflow VMware](../.github/workflows/vmware.yml) sau khi các kiểm tra thành công trên push có thay đổi ứng dụng vào main của **repo private** và biến `VMWARE_DEPLOY_ENABLED` bằng `true`. Mặc định tắt. Không gắn runner nội bộ vào repo public.

1. Làm theo [hướng dẫn runner, key và GHCR](../infra/self-hosted/README.md). Đặt SSH private key ở secret `TODO_DEPLOY_SSH_KEY` trong environment `vmware`. Đặt host key đã xác minh vào biến `TODO_DEPLOY_KNOWN_HOSTS`.
2. Trên app, cài lại khóa giới hạn nguồn SSH bằng `sudo bash /tmp/todo-guest/enable-cd.sh /tmp/todo-deploy.pub owner/repo`. Dùng tên repo private thực tế, chữ thường. Bước này tạo danh sách cho phép image đúng repo. Runner chỉ chuyển hai digest.
3. Bật cờ sau khi đã kiểm tra quyền đọc package trên app và bảo vệ nhánh chính. Nếu probe hoặc digest chạy thực tế không khớp, script thử quay lại image cũ. Migration dữ liệu không tự đảo ngược. Luôn kiểm tra khả năng tương thích schema trước khi rollout.

Kiểm thử không cần mạng trên Linux bằng `bash scripts/test-vmware.sh`. Bài này dùng lệnh giả lập cho Docker và curl.

## 4. Giám sát tùy chọn

```powershell
docker compose -f docker-compose.yml -f monitoring/daylist/compose.yml up -d --build --wait
docker compose -f docker-compose.yml -f monitoring/daylist/compose.yml ps
```

Mở [Grafana](http://127.0.0.1:13000/d/daylist-ops) với tài khoản `admin` và `GRAFANA_PASSWORD` của lần khởi tạo đầu tiên. Dashboard hiển thị trạng thái API, PostgreSQL, Redis, tốc độ yêu cầu, thời gian trung bình và log. Prometheus đọc `backend:9108/metrics` qua mạng Docker. Alloy nhận syslog UDP, chuyển phương thức HTTP, mã trạng thái và thời gian xử lý tới Loki. UDP có thể mất sự kiện. Metric và log được cấu hình lưu 7 ngày.

Alertmanager mặc định chỉ nhận cảnh báo nội bộ. [Quy tắc](../monitoring/daylist/rules.yml) theo dõi API ngừng phản hồi, mất kết nối dữ liệu và lỗi 5xx. Để bật Telegram sau này, sao chép `monitoring/daylist/telegram.yml.example` thành `.local/telegram.private.yml`, thay chat ID mẫu và lưu riêng token vào `.local/alert_bot`. Đặt `ALERT_CONFIG=./.local/telegram.private.yml` và `ALERT_BOT_FILE=./.local/alert_bot` trong .env rồi thêm `-f monitoring/daylist/telegram.compose.yml` sau file giám sát. Dùng bot khác với bot báo cáo GitHub Actions. Không công khai các cổng giám sát.

Trên VM app, sao chép thư mục `monitoring/daylist` sang `/opt/todo/monitoring/daylist` và chạy lệnh tương tự ở `/opt/todo` với `-f app.yml` thay cho file gốc. Đặt `GRAFANA_PASSWORD` qua môi trường runtime. Khi deploy hoặc provision lại, chạy lại lệnh với overlay để khôi phục kết nối monitoring. Nếu có `current.env`, truyền `--env-file .env --env-file current.env` trước `-f` để giữ image đã triển khai. Grafana chỉ lắng nghe loopback, truy cập qua SSH port forwarding.

## 5. Backup, restore và xác thực

### Sao lưu PostgreSQL bằng Restic

```powershell
docker compose -f docker-compose.yml -f infra/backup/compose.yml up -d --build backup
docker compose -f docker-compose.yml -f infra/backup/compose.yml logs --tail 30 backup
docker compose -f docker-compose.yml -f infra/backup/compose.yml run --rm --no-deps backup list
docker compose -f docker-compose.yml -f infra/backup/compose.yml run --rm --no-deps backup check
```

Container tạo bản sao ngay khi khởi động rồi lặp mỗi 86.400 giây. Chạy `backup now` thay cho `backup list` để tạo thêm bản sao. Kho mặc định là volume Docker trên cùng máy. Để chịu được mất máy, đặt `BACKUP_STORE` là đường dẫn tuyệt đối tới ổ lưu trữ khác được mount trước khi khởi động. Giữ `.local/restic-password` và `MFA_KEY` bên ngoài kho backup. Chưa tự xóa snapshot cũ, cần theo dõi dung lượng. Backup chỉ chứa database, cần giữ các role gốc và khóa riêng.

**Diễn tập khôi phục** vào database mới, tên bắt đầu bằng `daylist_restore_`. Chọn tên chưa dùng. Lệnh từ chối ghi đè database hiện có.

```powershell
docker compose -f docker-compose.yml -f infra/backup/compose.yml run --rm --no-deps backup restore latest daylist_restore_qa
```

Có thể thay `latest` bằng snapshot ID. Kiểm tra số migration và công việc, thử đọc dữ liệu trước khi quyết định chuyển ứng dụng sang database phục hồi. Lệnh không thay đổi `DATABASE_URL`. Không khôi phục session cũ vào hệ thống public mà chưa thu hồi chúng.

Cho VM data, đặt `infra/backup` tại `/opt/todo/infra/backup` và mật khẩu Restic tại `/opt/todo/.local/restic-password`. Chạy từ `/opt/todo` với `-f data.yml` thay file gốc và `BACKUP_NETWORK=default`. Dùng cùng bộ file Compose khi kiểm tra và dừng các dịch vụ.

### Xác thực

- Tài khoản mật khẩu có thể bật **Tài khoản → Xác thực hai bước** khi backend có `MFA_KEY` gồm 64 ký tự hex thường ngẫu nhiên. Khóa này dùng để mã hóa seed TOTP. Dùng cùng một khóa cho mọi replica. Trên VM app, đặt biến trong `/opt/todo/runtime.env` thuộc root, quyền 0600 trước khi provision. Không thay khóa khi đã có người dùng bật 2FA.
- Nhập khóa thiết lập vào ứng dụng TOTP, xác nhận mã 6 chữ số trong 10 phút, lưu mã khôi phục dùng một lần. Hãy đợi mã mới nếu mã trước đã dùng. Sau khi dùng mã khôi phục để đăng nhập, cần thiết bị TOTP hoặc hỗ trợ quản trị nếu đã mất thiết bị. Liên kết đổi mật khẩu không gỡ 2FA.
- Turnstile mặc định tắt. Đặt cả `TURNSTILE_SITE_KEY` và `TURNSTILE_SECRET_KEY` cho cùng hostname trong .env hoặc runtime.env. Backend kiểm tra Siteverify, hostname và action cho đăng nhập và đăng ký. Không đưa secret vào biến Vite. [Hướng dẫn Cloudflare](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

### Kiểm thử và dừng stack

Chỉ chạy trên môi trường thử, sử dụng origin mặc định và bật MFA_KEY do script sinh. Các test tạo tài khoản mẫu và dùng Mailpit.

```powershell
node scripts/smoke.mjs
node scripts/planner-test.mjs
node scripts/extended-test.mjs
npm ci --prefix frontend
Set-Location frontend
npx playwright install chromium
npm run e2e
Set-Location ..
```

Nếu đã bật cả hai overlay, dùng `docker compose -f docker-compose.yml -f monitoring/daylist/compose.yml -f infra/backup/compose.yml down`. Chỉ truyền những file đã bật. Bỏ cờ xóa volume để giữ dữ liệu.
