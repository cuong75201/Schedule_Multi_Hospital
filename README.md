# CarePath — Nền tảng đặt lịch khám đa bệnh viện

CarePath là dự án xây dựng nền tảng kết nối bệnh nhân với nhiều bệnh viện để **tra cứu và đăng ký khung tiếp nhận khám**. Bệnh nhân có thể tìm theo bệnh viện, chuyên khoa, dịch vụ hoặc bác sĩ (nếu bệnh viện cho phép), sau đó theo dõi, đổi hoặc hủy lịch theo chính sách của từng cơ sở. Nền tảng hỗ trợ điều phối đăng ký; bệnh viện vẫn chủ động về năng lực tiếp nhận và quy trình khám thực tế.

## Định hướng chức năng

- **Bệnh nhân:** tra cứu thông tin, đăng ký nhiều lịch tại các bệnh viện khác nhau, quản lý lịch hẹn, nhận thông báo và lựa chọn thanh toán online hoặc tại quầy theo chính sách bệnh viện.
- **Bệnh viện:** công bố cơ sở, chuyên khoa, dịch vụ, bác sĩ và các khung tiếp nhận; cấu hình sức chứa, chính sách đặt/đổi/hủy lịch; xác nhận bệnh nhân đã đến bằng check-in và xử lý các trường hợp phát sinh.
- **Quản trị nền tảng:** quản lý các bệnh viện tham gia, theo dõi giao dịch và tính phí sử dụng nền tảng theo kỳ tháng. Thanh toán online qua VNPay (sandbox) hoặc cổng giả lập, do nền tảng giữ và cộng vào ví từng bệnh viện; bệnh viện tạo yêu cầu rút tiền để Super Admin duyệt. Tiền mặt thu tại quầy không đi qua ví.

Một khung tiếp nhận có thể nhận **nhiều bệnh nhân** theo sức chứa do bệnh viện cấu hình. Giờ đăng ký là **thời gian tiếp nhận dự kiến**, không phải cam kết bác sĩ sẽ bắt đầu khám đúng giờ. Việc ưu tiên, xếp hàng sau check-in và các quyết định chuyên môn thuộc bệnh viện.

## Công nghệ và cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `client/` | Giao diện React, TypeScript, Vite và Tailwind CSS |
| `server/` | Backend Java Spring Boot, Maven |
| `index.html`, `tailwind.src.css`, `tailwind.css` | Trang giới thiệu độc lập và CSS đã biên dịch |

## Chạy thử giao diện

Yêu cầu Node.js và npm tương thích với phiên bản Vite trong `client/package.json`.

```bash
cd client
npm ci
npm run dev
```

## Chạy bằng Docker Compose

Dự án hỗ trợ cả môi trường **Development** (hot-reload + Mailpit) và **Production** (tối ưu build, Nginx reverse proxy, non-root backend).

### 1. Môi trường Development (`docker-compose.dev.yml`)

Chạy ngay với cấu hình dev mặc định (hoặc copy `.env.dev.example` sang `.env.dev` để tùy chỉnh):

```bash
docker compose -f docker-compose.dev.yml up -d --build
```

Hoặc dùng file `.env.dev`:

```bash
cp .env.dev.example .env.dev
docker compose -f docker-compose.dev.yml --env-file .env.dev up -d --build
```

- **Client (Vite HMR):** http://localhost:5173 (tự động proxy `/api/` sang `server:8080`)
- **Server (Spring Boot DevTools + Live Compile):** http://localhost:8080 (Remote Debug port `5005`)
- **Mailpit UI (xem email OTP local):** http://localhost:8025
- **PostgreSQL:** `localhost:5432` (`carepath` / `carepath_dev`)
- **Redis:** `127.0.0.1:6379`

#### Chạy bằng VS Code

1. Tạo `.env.dev` từ `.env.dev.example` nếu chưa có và cài dependencies của client bằng `npm ci` trong thư mục `client`.
2. Cài extension **Extension Pack for Java** trong VS Code.
3. Mở Run and Debug, chọn **CarePath (API + Web)** rồi nhấn F5. VS Code khởi động PostgreSQL, Redis và Mailpit qua Docker Compose, sau đó chạy Spring API và Vite. Trang web mở tại `http://localhost:5173`.

Nạp dữ liệu bệnh viện mẫu (sau khi `server` đã khởi động và tạo bảng):

```bash
docker compose -f docker-compose.dev.yml exec -T postgres psql -U carepath -d carepath < server/scripts/seed-hospitals.sql
```

### 2. Môi trường Production (`docker-compose.prod.yml`)

Tạo `.env.prod` từ `.env.prod.example` và điền đầy đủ các secret (`POSTGRES_PASSWORD`, `OTP_HMAC_SECRET`, `JWT_SECRET_KEY`, cấu hình SMTP, `CORS_ALLOWED_ORIGINS`):

```bash
cp .env.prod.example .env.prod
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

- **Client + Reverse Proxy (Nginx):** http://localhost (hoặc port `CLIENT_PORT` cấu hình trong `.env.prod`)
- Request tới `/api/` được Nginx chuyển tiếp nội bộ sang `server:8080`; PostgreSQL, Redis và Backend không mở port ra ngoài host.
- Nếu chạy lần đầu với database trắng chưa có migration tạo bảng, hãy tạm đặt `SPRING_JPA_HIBERNATE_DDL_AUTO=update` trong `.env.prod` cho lần khởi chạy đầu tiên, sau đó đổi lại thành `validate`.

### 3. Chạy nhanh mặc định (`docker-compose.yml`)

```bash
cp .env.example .env
docker compose up -d --build
```

- **Client (Nginx):** http://localhost:3000
- **Server (Spring Boot):** http://localhost:8080

Dữ liệu PostgreSQL và Redis được lưu trong Docker volumes; dùng `docker compose down` (không thêm `-v`) để dừng mà không mất dữ liệu.

## Thanh toán VNPay (sandbox)

1. Đăng ký merchant thử nghiệm tại <https://sandbox.vnpayment.vn/devreg> để lấy `TMN Code` và `Hash Secret`.
2. Đặt `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` (và `VNPAY_RETURN_URL` nếu frontend không chạy ở `http://localhost:5173`) trong môi trường của server. Bỏ trống thì hệ thống dùng cổng giả lập (`PAYMENT_MOCK_ENABLED=true`).
3. Bệnh nhân bấm "Thanh toán online" → chuyển sang trang VNPay → quay về `/payment/vnpay-return`, nơi frontend gửi kết quả lên server để xác thực chữ ký và ghi nhận.
4. Để nhận IPN (khuyến nghị), khai báo IPN URL `https://<host-công-khai>/api/payments/vnpay/ipn` trên portal VNPay. VNPay không gọi được `localhost`, nên cục bộ dùng luồng trang trả về.
5. Thẻ thử: xem mục "Thông tin thẻ test" trong tài liệu sandbox của VNPay (ngân hàng NCB).

Giới hạn hiện tại: hoàn tiền khi hủy lịch mới chỉ ghi sổ ví và đánh dấu `REFUNDED`; chưa gọi API hoàn tiền của VNPay (hoàn thủ công qua portal VNPay). Nếu VNPay báo thu tiền cho một giao dịch đã bị hủy hoặc hết hạn, server ghi log cảnh báo và lưu sự kiện để đối soát/hoàn tay.

## Thanh toán SePay (VietQR)

1. Cấu hình `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER` và `SEPAY_API_KEY` trên server. Giá trị API key phải khớp API key cấu hình cho webhook trên SePay.
2. Đặt webhook URL trong SePay là `https://<host-công-khai>/api/payments/SEPAY/webhook`. Endpoint nhận payload JSON và xác thực header `Authorization: Apikey <SEPAY_API_KEY>`.
3. Bệnh nhân chọn **SePay · VietQR**, quét mã để chuyển khoản đúng số tiền và nội dung QR. Trạng thái trang được làm mới tự động sau khi webhook xác nhận giao dịch.
4. Cần bật `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER` và `SEPAY_API_KEY` trước khi cung cấp SePay cho người dùng. Webhook chỉ ghi nhận giao dịch tiền vào có đúng mã thanh toán và số tiền.

Khi chạy Docker Compose, điền các biến này trong `.env.dev` hoặc `.env.prod` rồi khởi động bằng lệnh `--env-file` tương ứng. Compose truyền chúng vào container server; khi chạy Spring trực tiếp, `application.properties` cũng tự nạp `.env.dev` ở thư mục dự án hoặc thư mục cha của `server` nếu file có mặt.
