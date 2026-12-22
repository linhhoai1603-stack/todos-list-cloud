# Daylist trên VMware Workstation

Vagrant dựng ba VM Ubuntu. **todo-edge** chạy Nginx, **todo-app** chạy React và Rust bằng Docker Compose, **todo-data** chạy PostgreSQL 16 và Redis 7. PostgreSQL bắt đầu trống, dùng file khởi tạo role có sẵn trong repo. Backend chạy SQLx migrations khi khởi động. **todo-runner** là VM tùy chọn dành cho CD.

## Dựng lab trên Windows

Cài VMware Workstation, Vagrant, VMware Utility và plugin VMware Desktop. Mở PowerShell tại thư mục này. Vagrant dùng box bento/ubuntu-24.04 đã tải trên máy. Với một box VMware amd64 khác đã có trong danh sách vagrant box list, đặt biến TODO_BOX theo tên của box trước khi chạy.

```powershell
vagrant plugin install vagrant-vmware-desktop
vagrant box list
vagrant validate
vagrant up todo-data --provider=vmware_desktop
vagrant up todo-app --provider=vmware_desktop
vagrant up todo-edge --provider=vmware_desktop
curl.exe -fsS http://127.0.0.1:28080/edge-health
curl.exe -fsS http://127.0.0.1:28080/health
```

Trên Windows, dùng **http://127.0.0.1:28080**. Đường dẫn `/edge-health` kiểm tra riêng Nginx. Đường dẫn `/health` kiểm tra ứng dụng khi cả ba VM đã chạy. Thử đăng ký, đăng nhập, tạo Todo rồi restart app để kiểm tra dữ liệu. Mạng web dùng 192.168.56.0/24, mạng data dùng 192.168.57.0/24. Nếu trùng LAN, VPN hoặc VMnet đang dùng, đổi địa chỉ đồng bộ trong Vagrantfile, các file `guest/`, `provision.sh` và workflow trước khi chạy. Lab cấp tổng cộng 8 GB RAM, runner thêm 1 GB. Docker tải base image trực tiếp trong guest. Build lần đầu có thể mất vài phút.

Vagrant tạo ba mật khẩu một lần trong `.local/secrets`. Giữ file này khi dựng lại app với volume data cũ. PostgreSQL dùng volume Docker trên VM data. `vagrant halt` giữ dữ liệu, còn xóa VM data sẽ xóa cả volume trên VM đó.

## Công khai qua Cloudflare

Bản demo [shuttlex.io.vn](https://shuttlex.io.vn) dùng Named Tunnel chạy bằng systemd trên `todo-edge`. Trình duyệt kết nối HTTPS tới Cloudflare. Tunnel chuyển yêu cầu tới Nginx trên `127.0.0.1:8082`. Cổng này chỉ nhận kết nối bên trong VM. Cổng `80` của [Nginx nội bộ](guest/nginx.conf) phục vụ lab qua `127.0.0.1:28080` trên Windows.

| Mẫu cấu hình | Đích trên VM edge |
| --- | --- |
| [Ingress của cloudflared](cloudflare/config.yml.example) | `/etc/daylist-tunnel/config.yml` |
| [Dịch vụ systemd](cloudflare/daylist-tunnel.service) | `/etc/systemd/system/daylist-tunnel.service` |
| [Nginx cho hostname công khai](cloudflare/nginx.conf.example) | `/etc/nginx/conf.d/daylist-tunnel.conf` |

### Dựng một tunnel mới

1. Dựng đủ ba VM và kiểm tra `/health` trước. Làm theo [hướng dẫn tạo tunnel do máy chủ quản lý](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/) cho tên miền của bạn. Trên edge, kiểm tra `command -v cloudflared` và sửa đường dẫn trong unit nếu khác `/usr/local/bin/cloudflared`.
2. Tạo thư mục `/etc/daylist-tunnel` thuộc root với quyền `0700`. Cài file JSON của riêng tunnel thành `/etc/daylist-tunnel/connector.json` với quyền `0600`. Unit dùng `LoadCredential` để cấp file cho tiến trình. Chứng chỉ quản lý `cert.pem` chỉ cần trong bước quản trị, không đưa lên Git hoặc gửi vào chat.
3. Chép ba mẫu ở trên vào đúng đích. Thay `TUNNEL_UUID` bằng ID tunnel và mọi chuỗi `todo.example.com` bằng hostname đã chọn. Nginx giới hạn tần suất gọi API xác thực và chuyển HTTP sang HTTPS. Dùng các lệnh sau trên edge để kiểm tra và bật dịch vụ.

```sh
sudo nginx -t && sudo systemctl reload nginx
sudo cloudflared tunnel --config /etc/daylist-tunnel/config.yml ingress validate
sudo systemctl daemon-reload
sudo systemctl enable --now daylist-tunnel
curl -fsS http://127.0.0.1:20961/ready
```

4. Trên máy đã ủy quyền Cloudflare, chạy `cloudflared tunnel route dns TUNNEL_UUID todo.example.com` với ID và hostname thực. Kiểm tra DNS hiện có trước khi thêm. Không ghi đè bản ghi của dịch vụ khác.
5. Từ thư mục `infra/self-hosted` trên Windows, lưu origin HTTPS vào file local. Thay hostname mẫu rồi chạy PowerShell.

```powershell
Set-Content -Path .local/origin -Encoding ascii -Value 'https://todo.example.com'
vagrant provision todo-app
curl.exe -fsS https://todo.example.com/health
```

Vagrant ưu tiên biến môi trường `TODO_ORIGIN`, sau đó đọc `.local/origin`, cuối cùng dùng địa chỉ lab. Với HTTPS, backend bật cookie Secure. Kiểm thử đăng nhập bằng tên miền công khai. Khi thiết lập xong, chỉ giữ thông tin kết nối của tunnel trên edge. Không chia sẻ thư mục `.vagrant` hoặc `.local`.

### Kiểm tra khi website không phản hồi

- Trên Windows, dùng `vagrant status` và kiểm tra `http://127.0.0.1:28080/health`. Nếu `/edge-health` hoạt động nhưng `/health` trả 502, kiểm tra container trên `todo-app` và mạng giữa hai VM.
- Trên edge, dùng `systemctl status daylist-tunnel` và `curl -fsS http://127.0.0.1:20961/ready` để kiểm tra connector. Dịch vụ tự chạy khi VM khởi động. Máy chủ vật lý và cả ba VM phải hoạt động để demo truy cập được.
- Khi `/health` trả 503, kiểm tra `cd /opt/todo && sudo docker compose -f data.yml ps` trên `todo-data`.

## Bật GitHub Actions CD

Workflow mẫu `deploy.workflow.yml` chỉ chạy trên repo private từ nhánh mặc định, sau khi được kích hoạt thủ công. Pipeline AWS hiện tại có thể cùng tồn tại. Nếu repo nguồn public, dùng một repo private riêng cho CD và điều chỉnh bước checkout/image build tương ứng trước khi bật runner.

1. Chạy `$env:TODO_RUNNER = '1'` rồi `vagrant up todo-runner --provider=vmware_desktop`. Đăng ký runner cấp repository trong Settings → Actions → Runners, thêm nhãn `todo-vmware`, rồi cài nó làm service. Giữ biến `TODO_RUNNER=1` khi thao tác với VM này.
2. Tạo cặp khóa Ed25519 dành riêng cho deploy. Chuyển **public key** vào VM app (ví dụ `/tmp/todo-deploy.pub`) qua phiên Vagrant quản trị, rồi chạy `sudo bash /tmp/todo-guest/enable-cd.sh /tmp/todo-deploy.pub`. Khóa chỉ được dùng từ IP runner và chỉ gọi script cập nhật image. Lưu **private key** trong GitHub Environment `vmware` dưới tên `TODO_DEPLOY_SSH_KEY`.
3. Qua console Vagrant đã tin cậy, đọc SSH host key bằng `cat /etc/ssh/ssh_host_ed25519_key.pub` trên app. Tạo biến environment `TODO_DEPLOY_KNOWN_HOSTS` có nội dung dạng `192.168.56.20 ssh-ed25519 AAAA...`. Cấu hình environment chỉ triển khai từ nhánh mặc định nếu gói GitHub hỗ trợ.
4. Cho root trên app đăng nhập GHCR bằng token chỉ đọc package nếu image private. Chạy `sudo docker login ghcr.io -u <github-user>` và nhập token ở prompt. GHCR cần cấp quyền ghi package cho workflow build và quyền đọc cho token dùng ở app.
5. Từ thư mục này, sao chép workflow bằng `Copy-Item deploy.workflow.yml ../../.github/workflows/deploy-vmware.yml`. Sau khi commit lên nhánh mặc định, chạy **Deploy Todo to VMware** bằng Actions. GitHub build và push image amd64. Runner nội bộ gửi hai digest qua SSH. App pull image, restart và kiểm tra frontend cùng `/health`. Nếu thất bại, script thử khôi phục image trước đó. Nếu SQL migration đã chạy, khôi phục image chỉ hữu ích khi schema vẫn tương thích.

## Kiểm tra và sao lưu

- Trên edge, `curl -fsS http://127.0.0.1/health` phải qua frontend đến backend và kiểm tra cả PostgreSQL lẫn Redis.
- Từ edge hay Windows, kết nối trực tiếp tới cổng 5432 hoặc 6379 của data phải bị chặn. Từ app, truy cập hai cổng đó phải thành công.
- Trên VM data, chạy `cd /opt/todo && sudo docker compose -f data.yml exec -T postgres pg_dump -U todo -Fc todos > ~/todos.dump` rồi chép dump ra khỏi VM. Tập khôi phục trên một database thử trước khi dùng bản dump cho dữ liệu thật.
