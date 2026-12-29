# Daylist · Hướng dẫn chạy dự án

**Máy hiện tại đã có ba VM và Cloudflare Tunnel.** Để mở lại website sau khi bật máy, chỉ chạy mục 1. Khi dùng xong, chuyển sang mục 2.

| Mục đích | Địa chỉ | Hướng dẫn |
| --- | --- | --- |
| Dùng bản công khai | [https://shuttlex.io.vn](https://shuttlex.io.vn) | Mục 1–2 |
| Cập nhật mã từ GitHub | VMware đang chạy | Mục 3 |
| Kiểm tra lỗi website | [Nginx](http://127.0.0.1:28080/edge-health) · [API nội bộ](http://127.0.0.1:28080/health) · [API công khai](https://shuttlex.io.vn/health) | Mục 4 |
| Dựng trên máy mới | [VMware nội bộ](http://127.0.0.1:28080) | Mục 5–6 |
| Phát triển và kiểm thử riêng | [Docker Compose](http://localhost:18080) · [Mailpit](http://localhost:18025) | Mục 7 |

Các khối `powershell` chạy trên Windows. Các lệnh `vagrant ssh … -c` tự chạy trong Ubuntu rồi trả về PowerShell. Nếu đổi thư mục dự án, thay `D:\DevOpsTodoList` bằng đường dẫn thực tế.

## 1. Mở lại website trên máy hiện tại

Mở PowerShell. Nếu máy chưa nhận lệnh `vagrant`, đoạn đầu bổ sung đường dẫn cho phiên hiện tại. Docker chạy trong các VM nên không cần mở Docker Desktop cho bản này.

```powershell
Set-Location 'D:\DevOpsTodoList\infra\self-hosted'
if (-not (Get-Command vagrant -ErrorAction SilentlyContinue)) {
    $env:Path += ';C:\Program Files\Vagrant\bin'
}
vagrant status
```

Nếu ba VM đều là `running`, chuyển thẳng đến bước kiểm tra. Nếu VM đang tắt, chạy lần lượt từ dữ liệu tới ứng dụng rồi tới Nginx. Nếu máy từng chạy website nhưng hiện `not created`, hãy kiểm tra đúng thư mục và trạng thái `.vagrant` trước khi tạo VM mới để tránh dùng nhầm database trống.

```powershell
Set-Location 'D:\DevOpsTodoList\infra\self-hosted'
foreach ($vm in 'todo-data', 'todo-app', 'todo-edge') {
    vagrant up $vm --provider=vmware_desktop
    if ($LASTEXITCODE -ne 0) { throw "Khởi động $vm thất bại" }
}
vagrant status
```

**Kiểm tra trước khi đăng nhập**

```powershell
curl.exe -fsS --max-time 10 http://127.0.0.1:28080/edge-health
curl.exe -fsS --retry 6 --retry-delay 5 --retry-connrefused --max-time 10 http://127.0.0.1:28080/health
curl.exe -fsS --retry 6 --retry-delay 5 --max-time 15 https://shuttlex.io.vn/health
```

Nginx trả `todo-edge ready`. Hai lần gọi `/health` cần trả `{"postgres":true,"redis":true}`. Mở **[shuttlex.io.vn](https://shuttlex.io.vn)** để đăng nhập bằng cookie Secure. Đường dẫn HTTP nội bộ dùng để chẩn đoán khi đã bật HTTPS.

Tunnel `daylist-tunnel` tự chạy cùng `todo-edge`. Không cần tạo lại tunnel, đổi DNS hay chạy `vagrant provision` mỗi lần mở máy.

### Lịch việc hằng ngày

Trong **Cá nhân → Danh sách**, chọn **Hằng ngày** cạnh **Chi tiết**. Nhập mỗi dòng một việc, tối đa 50 việc khác nhau, rồi chọn **Lưu lịch**. Để tắt, xóa hết các dòng và chọn **Tắt lịch**. Việc đã tạo vẫn được giữ lại.

Chọn thứ, giờ tạo và khoảng ngày nếu cần. Lịch mới chạy sớm nhất từ ngày mai, mặc định lúc 0h theo giờ Việt Nam. Backend kiểm tra mỗi 5 giây, kể cả khi bạn đóng trình duyệt. Nếu máy chủ tắt qua nhiều ngày, khi chạy lại máy chỉ tạo bộ việc của ngày hiện tại. Lịch này độc lập với tùy chọn lặp sau khi hoàn thành trong **Chi tiết**.

### Phase 13–16

| Phase | Thử trên giao diện |
| --- | --- |
| 13 · Lịch cá nhân | Trong **Hằng ngày**, bật chuyển việc chưa xong để gia hạn việc do lịch tạo tới 23:59 ngày chạy tiếp theo, giữ ghi chú, không nhân bản. Việc đã hoàn thành sẽ có bản mới. **Ngày của tôi** tổng hợp tối đa 3 việc ưu tiên đã quá hạn hoặc đến hạn hôm nay. |
| 14 · Lập kế hoạch | Nhập “Học AWS lúc 8h tối mai” để xem hạn trước khi nhấn Enter. Mở **Hằng ngày → Mẫu công việc** để lưu nhiều dòng hoặc thêm ngay mà không bật lịch. Trong **Lịch** cá nhân, chọn ngày, mở **Xếp lịch 30 phút**, chọn việc và nhấn khung giờ. Kéo để chuyển, nhấn lại để bỏ. Khung giờ và nhập nhanh dùng giờ thiết bị. |
| 15 · Phần thưởng | Vào **Nhà thú cưng**. Mỗi hoa thưởng 10 DayCoin, mỗi phiên tập trung hoàn tất thêm 5. Số dư bao gồm tiến độ cũ. Hoàn thành lại cùng việc không sinh thêm xu. Không quy đổi tiền thật. |
| 16 · Đảo của tôi | Chọn 1 trong 6 ô, mua đồ hoặc chuyển đồ đã mua miễn phí. Đồ thay thế trở về kho. Sở hữu đủ 6 món để nhận huy hiệu Kiến trúc sư. |

## 2. Tắt website và giữ dữ liệu

Lệnh sau làm website công khai ngừng phục vụ. Dừng edge trước và database cuối cùng.

```powershell
Set-Location 'D:\DevOpsTodoList\infra\self-hosted'
vagrant halt todo-edge
vagrant halt todo-app
vagrant halt todo-data
vagrant status
```

Sau khi các VM dừng, có thể tắt máy. **Tránh `vagrant destroy`** vì xóa VM dữ liệu sẽ xóa cả volume PostgreSQL. Giữ nguyên `.vagrant`, `.local/secrets` và `.local/origin` trong thư mục lab. Bản Docker Compose trên Windows hoạt động độc lập và có lệnh dừng riêng ở mục 7.

## 3. Cập nhật sau khi merge vào main

Bật ba VM trước. Kiểm tra `git status` và lưu công việc đang sửa trước khi chuyển nhánh. Với bản đang build từ mã nguồn local, bật lại VM không tự build image mới.

```powershell
Set-Location 'D:\DevOpsTodoList'
git status --short --branch
if (git status --porcelain --untracked-files=no) { throw 'Có thay đổi ở file Git đang theo dõi. Lưu công việc trước khi cập nhật.' }
git switch main
if ($LASTEXITCODE -ne 0) { throw 'Không chuyển được sang main' }
git pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { throw 'Chưa cập nhật được main' }

Set-Location 'infra\self-hosted'
vagrant provision todo-app
if ($LASTEXITCODE -ne 0) { throw 'Cập nhật todo-app thất bại' }
curl.exe -fsS --retry 6 --retry-delay 5 --max-time 15 https://shuttlex.io.vn/health
```

`provision.sh` đọc mã nguồn được chia sẻ từ Windows, build lại React và Rust rồi cập nhật container. Nếu đã chuyển sang CD và có file `/opt/todo/current.env` trên VM app, script dùng image đã chọn trong file này. Khi đó triển khai phiên bản mới qua quy trình CD đã cấu hình.

## 4. Xem log và xử lý lỗi

Chạy `Set-Location 'D:\DevOpsTodoList\infra\self-hosted'` trước khi dùng các lệnh Vagrant dưới đây.

| Hiện tượng | Kiểm tra trước |
| --- | --- |
| Không vào được cổng 28080 | Trạng thái `todo-edge`, Nginx và cổng chuyển tiếp |
| `/edge-health` tốt nhưng `/health` trả 502 | Container trên `todo-app` và kết nối từ edge tới cổng 8080 |
| `/health` trả 503 | PostgreSQL, Redis và mạng riêng giữa app với data |
| Nội bộ tốt nhưng tên miền không vào được | Dịch vụ `daylist-tunnel` và DNS Cloudflare |
| Không giữ được phiên đăng nhập | Mở đúng URL HTTPS, kiểm tra origin ở mục 6 |

### Edge và Cloudflare

```powershell
vagrant ssh todo-edge -c 'sudo nginx -t && systemctl is-active nginx'
vagrant ssh todo-edge -c 'curl -fsS http://192.168.56.20:8080/health'
vagrant ssh todo-edge -c 'systemctl is-enabled daylist-tunnel && systemctl is-active daylist-tunnel'
vagrant ssh todo-edge -c 'curl -fsS http://127.0.0.1:20961/ready'
vagrant ssh todo-edge -c 'sudo journalctl -u daylist-tunnel -n 50 --no-pager'
```

Nếu tunnel hiện có bị lỗi, khởi động lại riêng dịch vụ này. Kết nối công khai có thể gián đoạn vài giây.

```powershell
vagrant ssh todo-edge -c 'sudo systemctl restart daylist-tunnel'
curl.exe -fsS --retry 6 --retry-delay 5 --max-time 15 https://shuttlex.io.vn/health
```

### Frontend, backend và dữ liệu

```powershell
vagrant ssh todo-app -c 'cd /opt/todo && sudo docker compose -f app.yml ps'
vagrant ssh todo-app -c 'cd /opt/todo && sudo docker compose -f app.yml logs --tail 60 backend frontend'
vagrant ssh todo-app -c 'nc -zvw3 192.168.57.30 5432 && nc -zvw3 192.168.57.30 6379'
vagrant ssh todo-data -c 'cd /opt/todo && sudo docker compose -f data.yml ps'
vagrant ssh todo-data -c 'cd /opt/todo && sudo docker compose -f data.yml exec -T postgres pg_isready -U todo -d todos'
vagrant ssh todo-data -c 'cd /opt/todo && sudo docker compose -f data.yml exec -T redis redis-cli ping'
```

Kết quả mong đợi cho PostgreSQL là `accepting connections` và Redis là `PONG`. Để mở phiên SSH tương tác, dùng `vagrant ssh todo-app`, `vagrant ssh todo-data` hoặc `vagrant ssh todo-edge`. Gõ `exit` để quay lại PowerShell.

## 5. Dựng VMware từ đầu trên máy mới

Chuẩn bị Git, VMware Workstation, Vagrant và Vagrant VMware Utility. Ba VM dùng tổng cộng 5 vCPU và 8 GB RAM. Kiểm tra mạng LAN hoặc VPN không trùng `192.168.56.0/24` và `192.168.57.0/24`.

Chỉ clone khi chưa có thư mục dự án. Nếu đã có mã nguồn, bỏ qua khối này.

```powershell
Set-Location D:\
git clone https://github.com/linhhoai1603-stack/todos-list-cloud.git DevOpsTodoList
```

```powershell
Set-Location 'D:\DevOpsTodoList\infra\self-hosted'
vagrant --version
vagrant plugin list
vagrant box list
```

Chạy từng lệnh tương ứng nếu còn thiếu plugin hoặc box.

```powershell
vagrant plugin install vagrant-vmware-desktop
vagrant box add bento/ubuntu-24.04 --provider=vmware_desktop
```

Kiểm tra và dựng lab. Lần đầu cần Internet để tải gói và build image. Chỉ chạy lệnh tiếp theo sau khi bước trước thành công.

```powershell
Set-Location 'D:\DevOpsTodoList\infra\self-hosted'
vagrant validate
vagrant up todo-data --provider=vmware_desktop
vagrant up todo-app --provider=vmware_desktop
vagrant up todo-edge --provider=vmware_desktop
vagrant status
curl.exe -fsS http://127.0.0.1:28080/edge-health
curl.exe -fsS http://127.0.0.1:28080/health
```

Mở [bản nội bộ](http://127.0.0.1:28080). Vagrant sinh mật khẩu trong `.local/secrets`. Máy mới có database trống. Git không lưu dữ liệu người dùng, khóa tunnel hay đĩa máy ảo.

## 6. Kết nối tên miền khi dựng lại máy

**Bỏ qua mục này trên máy hiện tại nếu HTTPS đang hoạt động.** Clone repository không khôi phục Cloudflare Tunnel. Muốn dùng lại tên miền, cần có credential riêng của tunnel đã tạo và quyền quản trị DNS. Không tạo bản ghi trùng hoặc ghi đè DNS đang phục vụ website.

Trên `todo-edge`, cài `cloudflared` và đặt các file theo [hướng dẫn Cloudflare của dự án](infra/self-hosted/README.md). Thay hostname và UUID trong mẫu bằng giá trị thực. Giữ `connector.json` ngoài Git.

| File nguồn | Đích trên todo-edge |
| --- | --- |
| [Cấu hình tunnel](infra/self-hosted/cloudflare/config.yml.example) | `/etc/daylist-tunnel/config.yml` |
| Credential của tunnel đang dùng | `/etc/daylist-tunnel/connector.json` |
| [Dịch vụ systemd](infra/self-hosted/cloudflare/daylist-tunnel.service) | `/etc/systemd/system/daylist-tunnel.service` |
| [Nginx HTTPS](infra/self-hosted/cloudflare/nginx.conf.example) | `/etc/nginx/conf.d/daylist-tunnel.conf` |

Khi đã có đủ file và DNS trỏ đúng tunnel, chạy từ Windows.

```powershell
Set-Location 'D:\DevOpsTodoList\infra\self-hosted'
vagrant ssh todo-edge -c 'sudo nginx -t && sudo systemctl reload nginx'
vagrant ssh todo-edge -c 'sudo cloudflared tunnel --config /etc/daylist-tunnel/config.yml ingress validate'
vagrant ssh todo-edge -c 'sudo systemctl daemon-reload && sudo systemctl enable --now daylist-tunnel'
vagrant ssh todo-edge -c 'curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:20961/ready'
Set-Content -Path .local/origin -Encoding ascii -Value 'https://shuttlex.io.vn'
vagrant provision todo-app
curl.exe -fsS --retry 6 --retry-delay 5 --max-time 15 https://shuttlex.io.vn/health
```

`TODO_ORIGIN` trong phiên PowerShell có ưu tiên cao hơn `.local/origin`. Kiểm tra bằng `$env:TODO_ORIGIN` nếu backend dùng sai tên miền. Không thêm dấu `/` cuối origin.

## 7. Chạy Docker Compose riêng để phát triển

Cần Node.js 22 và Docker Desktop chạy Linux containers. Bản này dùng database riêng trên Windows. Không cần bật các VM.

```powershell
Set-Location 'D:\DevOpsTodoList'
node --version
docker compose version
node scripts/init-env.mjs
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
curl.exe -fsS http://localhost:18080/health
```

Mở [ứng dụng](http://localhost:18080) hoặc [hộp thư thử Mailpit](http://localhost:18025). Script giữ nguyên `.env` nếu đã tồn tại. Các cổng trên là giá trị mặc định.

**Kiểm thử trên dữ liệu local dùng thử.** Các bài test tạo tài khoản và công việc mẫu. Giữ cổng mặc định cho các bài kiểm thử này.

```powershell
Set-Location 'D:\DevOpsTodoList'
node scripts/smoke.mjs http://127.0.0.1:18080
node scripts/planner-test.mjs
Set-Location frontend
npm ci
npx playwright install chromium
npm run e2e
```

**Xem log gần nhất**

```powershell
Set-Location 'D:\DevOpsTodoList'
docker compose logs --tail 60 backend frontend postgres redis
```

**Dừng bản local và giữ volume**

```powershell
Set-Location 'D:\DevOpsTodoList'
docker compose down
```

Không thêm `-v` nếu muốn giữ dữ liệu. Lệnh này chỉ dừng stack Docker Compose ở thư mục gốc.
