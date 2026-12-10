# API CarePath

Tài liệu liệt kê **các endpoint nghiệp vụ đang có trong backend** (đã gồm nhóm thanh toán và quản trị nền tảng ở cuối tài liệu). Các ID trong URL là UUID. Thay ID, ngày giờ và dữ liệu minh họa bằng dữ liệu thực tế khi gọi.

- Khi chạy backend local: [Swagger UI](http://localhost:8080/swagger-ui/index.html) · [OpenAPI JSON](http://localhost:8080/v3/api-docs).

- Trừ ba API công khai (`POST /api/users`, `POST /api/auth/login`, `POST /api/auth/login-admin`), gửi header `Authorization: Bearer <JWT>`. Với request có JSON, gửi thêm `Content-Type: application/json`.
- API quản lý lịch **hẹn** và hàng đợi yêu cầu `STAFF` hoặc `ADMIN` đang hoạt động của đúng bệnh viện. `SUPERADMIN` không thay thế quyền nhân sự cho hai nhóm này. API cấu hình bệnh viện và lịch làm việc bác sĩ hiện yêu cầu JWT nhưng chưa kiểm tra vai trò riêng.
- Thành công có dữ liệu dùng `ApiResponse`, ví dụ `{"status_code":1000,"message":null,"result":{...}}`. Hai nhóm cấu hình bệnh viện và lịch làm việc bác sĩ dùng mã HTTP `200` hoặc `201` làm `status_code`. Các ô **Response** mô tả HTTP status và nội dung `result`. `204` không có body. Lỗi nghiệp vụ dùng mã số trong `status_code` và thông báo trong `message`; ví dụ lỗi trùng lịch trả HTTP `409` với `status_code: 1029` (`DUPLICATE_BOOKING`). Thiếu JWT hợp lệ thường trả `401`, không đủ quyền trả `403`.

## ID người thực hiện được lưu ở đâu?

`staffId` là ID hồ sơ nhân sự tại bệnh viện (`hospital_staff.id`), còn `accountId` trong các nghiệp vụ dưới đây là ID tài khoản đăng nhập (`user_account.id`). Hai ID liên kết qua `hospital_staff.user_account_id` và không dùng thay thế cho nhau.

| Bảng và cột | Loại ID được lưu | Khi nào ghi |
| --- | --- | --- |
| `appointment.priority_set_by_id` (`prioritySetBy`) | `staffId` → `hospital_staff.id` | API `PATCH .../priority` lưu hồ sơ của Staff/Admin khi bật ưu tiên. Bỏ ưu tiên thì đặt cột này về `NULL`. |
| `check_in.checked_in_by_id` (`checkedInById`) | `staffId` → `hospital_staff.id` | Khi nhân viên check-in (`STAFF`), kể cả khi tiếp nhận ngoại lệ qua `/late-arrival`. Tự check-in (`SELF`) thì để `NULL`. |
| `appointment_status_history.changed_by` (`changedBy`) | `accountId` → `user_account.id` | Bản ghi lịch sử **mới** lưu ID tài khoản của người thực hiện, bất kể là bệnh nhân, Staff hay Admin bệnh viện. Các bản ghi cũ từng lưu `staffId` không được chuyển đổi. |

Các API này không nhận `staffId` hoặc `accountId` từ request body. Backend xác định người thao tác từ JWT và tra hồ sơ nhân sự theo bệnh viện khi cần.

## Tài khoản và xác thực

| API và method | Mô tả chi tiết | Request (ví dụ) | Response |
| --- | --- | --- | --- |
| `POST /api/users` | Đăng ký tài khoản bệnh nhân. Mật khẩu 6–20 ký tự và phải khớp xác nhận. Có thể gửi kèm thông tin bệnh nhân. | Tối thiểu: `{"fullName":"Nguyễn An","username":"nguyenan","password":"MatKhau123","confirmPassword":"MatKhau123"}`.<br>Có thông tin bệnh nhân: `{"fullName":"Nguyễn An","username":"nguyenan","password":"MatKhau123","confirmPassword":"MatKhau123","patientInfo":{"email":"an@example.com","phone":"0912345678","gender":"Nam","dateOfBirth":"1995-07-15"}}`. | `201`: `{"accountId":"<uuid>","username":"nguyenan","verified":false}`.<br>`400`: dữ liệu không hợp lệ, mật khẩu không khớp hoặc tài khoản đã tồn tại. |
| `PATCH /api/users/me` | Cập nhật hồ sơ của tài khoản `USER`. Chỉ cập nhật trường có giá trị khác `null`. Đổi email sẽ xóa trạng thái xác thực cũ. | Chỉ đổi email: `{"email":"an.moi@example.com"}`.<br>Cập nhật nhiều trường: `{"phone":"0912345678","gender":"Nam","dateOfBirth":"1995-07-15"}`. | `200`: [UserAccount](#kiểu-dữ-liệu-response).<br>`400`: thông tin sai định dạng. |
| `POST /api/auth/login` | Đăng nhập tài khoản thường đang hoạt động, gồm bệnh nhân và tài khoản liên kết hồ sơ nhân sự. | `{"username":"nguyenan","password":"MatKhau123"}` | `200`: `{"token":"<JWT>","authenticated":true}`.<br>`400`: thiếu dữ liệu hoặc không tìm thấy tài khoản; `401`: sai mật khẩu hoặc tài khoản không hoạt động. |
| `POST /api/auth/login-admin` | Đăng nhập tài khoản quản trị nền tảng (`SUPERADMIN`) đang hoạt động. | `{"username":"platform-admin","password":"MatKhauAdmin123"}` | `200`: `{"token":"<JWT>","authenticated":true}`.<br>`400`: thiếu dữ liệu hoặc không tìm thấy tài khoản; `401`: sai mật khẩu hoặc tài khoản không hoạt động. |
| `GET /api/auth/me` | Xem tài khoản đang đăng nhập và các vai trò đang hoạt động tại từng bệnh viện. Super Admin có danh sách vai trò bệnh viện rỗng. | Chỉ gửi JWT, không có body. | `200`: `{"accountId":"<uuid>","username":"nguyenan","accountType":"USER","hospitalRole":[{"hospitalId":"<uuid>","hospitalName":"Bệnh viện A","role":"STAFF"}]}`. Nếu không có vai trò bệnh viện, `hospitalRole: []`. |
| `POST /api/auth/me/send-otp` | Gửi OTP đến email hiện tại của tài khoản `USER`. OTP có hiệu lực 5 phút; chờ 60 giây trước khi gửi lại. | Chỉ gửi JWT, không có body. | `204`: đã gửi.<br>`400`: tài khoản chưa có email hoặc không tồn tại; `429`: gửi lại quá sớm, không có body. |
| `POST /api/auth/me/verify-otp` | Xác thực email bằng OTP gồm đúng 6 chữ số. OTP hợp lệ được dùng một lần. | `{"otp":"012345"}`. Gửi dưới dạng chuỗi để giữ số `0` ở đầu. | `200`: [UserAccount](#kiểu-dữ-liệu-response) với `isVerified: true` và `verifiedAt`.<br>`400`: OTP sai, hết hạn, sai định dạng hoặc thiếu email. |
| `POST /api/admin/` | Tạo tài khoản quản trị nền tảng. Yêu cầu JWT có quyền `SUPERADMIN`. | `{"fullName":"Quản trị viên","email":"admin@example.com","username":"platform-admin-2","password":"MatKhauAdmin123","confirmPassword":"MatKhauAdmin123"}`. Có thể bỏ `email`. | `201`: `{"id":"<uuid>","username":"platform-admin-2","fullName":"Quản trị viên","email":"admin@example.com","status":"ACTIVE","createdAt":"2026-12-02T08:00:00"}`.<br>`400`: dữ liệu không hợp lệ hoặc tài khoản trùng. |

## Bệnh viện, khoa, dịch vụ và chính sách

| API và method | Mô tả chi tiết | Request (ví dụ) | Response |
| --- | --- | --- | --- |
| `POST /api/hospitals` | Tạo bệnh viện. Bắt buộc `code` và `name`; `address`, `phone`, `timezone` là tùy chọn. Múi giờ mặc định là `Asia/Ho_Chi_Minh`. | `{"code":"BV01","name":"Bệnh viện A","timezone":"Asia/Ho_Chi_Minh"}` | `201`: [Hospital](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`409`: xung đột dữ liệu, ví dụ mã bệnh viện trùng. |
| `GET /api/hospitals/{id}` | Xem chi tiết bệnh viện. | `{id}` là ID bệnh viện; không có body. | `200`: [Hospital](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không tìm thấy bệnh viện. |
| `PATCH /api/hospitals/{id}` | Cập nhật `name`, `address`, `phone`, `timezone` hoặc `status`. Bỏ qua trường không gửi hoặc có giá trị `null`. | `{"name":"Bệnh viện A – cơ sở 1","status":"ACTIVE"}` | `200`: [Hospital](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không tìm thấy bệnh viện. |
| `POST /api/hospitals/{id}/departments` | Tạo khoa cho bệnh viện. Bắt buộc `code` và `name`. | `{"code":"NOI","name":"Khoa Nội"}` | `201`: [Department](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không tìm thấy bệnh viện; `409`: xung đột dữ liệu. |
| `GET /api/hospitals/{id}/departments` | Liệt kê các khoa của bệnh viện. | Không có body. | `200`: danh sách [Department](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ) hoặc `[]`.<br>`404`: không tìm thấy bệnh viện. |
| `POST /api/hospitals/{id}/services` | Tạo dịch vụ. Bắt buộc `departmentId`, `code` và `name`. Nếu gửi `durationMin` thì phải lớn hơn 0; `price` là số nguyên không âm, tối đa 12 chữ số. | `{"departmentId":"11111111-1111-4111-8111-111111111111","code":"KHAM_NOI","name":"Khám nội tổng quát","durationMin":30,"price":200000,"requiresDoctorSelection":false}` | `201`: [Service](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không tìm thấy bệnh viện hoặc khoa; `409`: xung đột dữ liệu. |
| `PATCH /api/hospitals/{hospitalId}/services/{serviceId}/doctor-selection` | Bật/tắt cấu hình chọn bác sĩ cho dịch vụ. | `{"requiresDoctorSelection":true}` | `200`: [Service](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không có dịch vụ trong bệnh viện. |
| `PUT /api/hospitals/{hospitalId}/policies` | Tạo hoặc ghi đè chính sách mặc định nếu bỏ `serviceId` hoặc gửi `null`; nếu có `serviceId`, lưu chính sách riêng cho dịch vụ đó. | [Body chính sách](#body-lưu-chính-sách). | `200`: [HospitalPolicy](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không tìm thấy bệnh viện hoặc dịch vụ; `409`: xung đột dữ liệu. |
| `PUT /api/hospitals/{hospitalId}/services/{serviceId}/policy` | Tạo hoặc ghi đè chính sách riêng. Dùng `serviceId` trên URL, không dùng giá trị trong body. | [Body chính sách](#body-lưu-chính-sách), bỏ `serviceId`. | `200`: [HospitalPolicy](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không tìm thấy bệnh viện hoặc dịch vụ; `409`: xung đột dữ liệu. |
| `GET /api/hospitals/{hospitalId}/policies/effective` | Lấy chính sách riêng của dịch vụ nếu có; nếu không, dùng chính sách mặc định của bệnh viện. | Query tùy chọn: `?serviceId=<uuid>`; không có body. | `200`: [HospitalPolicy](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không tìm thấy bệnh viện hoặc không có chính sách áp dụng. |

### Body lưu chính sách

`PUT` ghi đè các trường cấu hình, không cập nhật từng phần. Nên gửi đủ các trường dưới đây. Số ngày và số phút không được âm; `overbookingLimitPct` là phần trăm từ 0 đến 100, tối đa 2 chữ số thập phân. Hai API `PUT` hiện không nhận trường `priorityPolicyEnabled`.

```json
{
  "bookingAdvanceDays": 30,
  "allowOverbooking": true,
  "overbookingLimitPct": 10,
  "preventDuplicateBooking": true,
  "checkinEarlyMin": 30,
  "checkinLateMin": 15,
  "cancelCutoffMin": 120,
  "allowSelfCancelAfterCutoff": false,
  "noShowAfterMin": 30
}
```

## Bác sĩ và lịch làm việc

Gửi ngày giờ dưới dạng ISO 8601 có độ lệch múi giờ. Trong query, mã hóa dấu `+` thành `%2B`. Khi tạo hoặc lọc ca, backend xác định ngày theo múi giờ của bệnh viện.

| API và method | Mô tả chi tiết | Request (ví dụ) | Response |
| --- | --- | --- | --- |
| `POST /api/doctors` | Tạo hồ sơ bác sĩ cấp hệ thống. Chỉ `fullName` bắt buộc. | `{"fullName":"BS. Nguyễn An","licenseNo":"CCHN-123","email":"bs.an@example.com"}` | `201`: [Doctor](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`409`: xung đột dữ liệu. |
| `POST /api/hospitals/{hospitalId}/doctors/{doctorId}` | Gắn bác sĩ đã có vào bệnh viện. | Không có body. | `201`: [DoctorHospital](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`404`: không tìm thấy bác sĩ hoặc bệnh viện. |
| `PUT /api/hospitals/{hospitalId}/doctors/{doctorId}/services` | Bổ sung phân công dịch vụ cho bác sĩ đã được gắn với bệnh viện. Không xóa phân công cũ. Danh sách không được rỗng; dịch vụ phải thuộc bệnh viện. | `{"serviceIds":["11111111-1111-4111-8111-111111111111"]}` | `200`: toàn bộ danh sách [DoctorService](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ) của bác sĩ tại bệnh viện.<br>`404`: thiếu bác sĩ, bệnh viện, liên kết hoặc dịch vụ phù hợp. |
| `POST /api/hospitals/{hospitalId}/doctors/{doctorId}/schedules` | Tạo ca cho bác sĩ đã được gắn với bệnh viện. `departmentId` tùy chọn và phải thuộc bệnh viện nếu gửi. `shift`: `MORNING`, `AFTERNOON` hoặc `EVENING`. Giờ bắt đầu phải trước giờ kết thúc và cả hai phải cùng ngày làm việc theo múi giờ bệnh viện. | `{"scheduleDate":"2026-12-10T00:00:00+07:00","shift":"MORNING","startTime":"2026-12-10T08:00:00+07:00","endTime":"2026-12-10T11:30:00+07:00"}` | `201`: [DoctorSchedule](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ).<br>`400`: giờ không hợp lệ; `404`: thiếu dữ liệu liên quan; `409`: trùng ca hoặc chồng giờ. |
| `GET /api/hospitals/{hospitalId}/schedules` | Liệt kê ca làm việc của bệnh viện theo ngày. Query `date` bắt buộc. | `?date=2026-12-10T00:00:00%2B07:00` | `200`: danh sách [DoctorSchedule](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ) hoặc `[]`.<br>`404`: không tìm thấy bệnh viện. |
| `PATCH /api/hospitals/{hospitalId}/schedules/{scheduleId}/leave` | Chuyển ca sang `LEAVE`. Bắt buộc `reason` không rỗng; hiện lý do không được lưu hoặc trả về. | `{"reason":"Bác sĩ nghỉ phép"}` | `200`: [DoctorSchedule](#kiểu-dữ-liệu-cấu-hình-và-lịch-bác-sĩ) với `status: "LEAVE"`.<br>`404`: không tìm thấy ca; `409`: ca đã nghỉ. |
| `GET /api/hospitals/{hospitalId}/doctors/{doctorId}/availability` | Kiểm tra liên kết bác sĩ–bệnh viện đang `ACTIVE`, có phân công dịch vụ và có ít nhất một ca `ACTIVE` tại bệnh viện. Query `time` tùy chọn hiện **không được dùng** để kiểm tra theo giờ cụ thể. | `?serviceId=<uuid>`; `serviceId` bắt buộc. | `200`: `true` hoặc `false` trong `result`. |

### Kiểu dữ liệu cấu hình và lịch bác sĩ

Các trường bên dưới nằm trong `result`:

| Kiểu | Trường |
| --- | --- |
| Hospital | `id`, `code`, `name`, `address`, `phone`, `timezone`, `status`, `createdAt`, `updatedAt` |
| Department | `id`, `hospitalId`, `code`, `name`, `status` |
| Service | `id`, `hospitalId`, `departmentId`, `code`, `name`, `durationMin`, `price`, `requiresDoctorSelection`, `status`, `hospital` (đối tượng `Hospital`) |
| HospitalPolicy | Các trường trong [body chính sách](#body-lưu-chính-sách), cùng `id`, `hospitalId`, `serviceId` (`null` nếu là mặc định), `priorityPolicyEnabled`, `createdAt` |
| Doctor | `id`, `fullName`, `licenseNo`, `phone`, `email`, `status`, `createdAt` |
| DoctorHospital | `doctorId`, `hospitalId`, `status` |
| DoctorService | `doctorId`, `serviceId`, `hospitalId` |
| DoctorSchedule | `id`, `doctorId`, `hospitalId`, `departmentId`, `scheduleDate`, `shift`, `startTime`, `endTime`, `status` (`ACTIVE` hoặc `LEAVE`) |

## Khung tiếp nhận và lịch của bệnh nhân

**Contract chưa triển khai:** `GET /api/hospitals/{hospitalId}/services/{serviceId}/reception-windows?date=YYYY-MM-DD` để tra cứu khung tiếp nhận theo bệnh viện, dịch vụ và ngày khám.

| API và method | Mô tả chi tiết | Request (ví dụ) | Response |
| --- | --- | --- | --- |
| `GET /api/reception-windows/{windowId}/available-capacity` | Xem số chỗ còn lại. Chỉ cộng hạn mức vượt sức chứa nếu chính sách cho phép overbooking. Trả `available: 0` nếu khung không còn nhận đặt. | `{windowId} = 11111111-1111-4111-8111-111111111111`; không có body. | `200`: `{"windowId":"<uuid>","capacity":10,"overbookingLimit":2,"bookedCount":8,"available":4}`.<br>`404`: không tìm thấy khung; `500`: thiếu chính sách hoặc bộ đếm không hợp lệ. |
| `GET /api/appointments` | Xem các lịch thuộc bệnh nhân đang đăng nhập, mới nhất trước. | Chỉ gửi JWT, không có body hay query bắt buộc. | `200`: danh sách [Appointment](#kiểu-dữ-liệu-response), hoặc `[]` nếu chưa có lịch. |
| `GET /api/appointments/{appointmentId}` | Xem chi tiết một lịch của mình. | `{appointmentId}` là ID lịch; không có body. | `200`: [Appointment](#kiểu-dữ-liệu-response).<br>`404`: lịch không tồn tại hoặc không thuộc bệnh nhân. |
| `POST /api/appointments` | Đặt lịch online. Tài khoản phải xác thực email; khung phải mở, chưa đến giờ bắt đầu, nằm trong thời hạn đặt trước và còn sức chứa. Có thể chặn trùng theo chính sách. Thành công tạo lịch `BOOKED`, không cần bác sĩ duyệt. | `{"windowId":"11111111-1111-4111-8111-111111111111"}` | `201`: [Appointment](#kiểu-dữ-liệu-response) với `status: "BOOKED"`.<br>`403`: chưa xác thực email; `404`: không có khung; `409`: khung không nhận đặt, hết chỗ hoặc trùng lịch. |
| `POST /api/appointments/{appointmentId}/check-in` | Bệnh nhân tự check-in (`SELF`) cho lịch `BOOKED` của mình trong thời gian được phép. Check-in thành công chuyển lịch sang `WAITING`, cấp số cuối hàng và đánh dấu `isLate` nếu sau giờ hẹn. API không xác minh bệnh nhân đang có mặt tại bệnh viện. | Không body, hoặc `{"note":"Tôi đã đến"}`. Không gửi `method`, `accountId` hoặc `staffId`. | `201`: [CheckIn](#kiểu-dữ-liệu-response), `method: "SELF"`, `checkedInById: null`.<br>`404`: không có lịch của mình; `409`: không đúng thời gian, đã check-in hoặc sai trạng thái. |
| `POST /api/appointments/{appointmentId}/cancel` | Hủy lịch `BOOKED` của mình và giải phóng một chỗ. Hết hạn hủy chỉ được tự hủy nếu chính sách `allowSelfCancelAfterCutoff` cho phép. | Không body, hoặc `{"reason":"Không thể đến đúng ngày"}`. Lý do tối đa 255 ký tự. | `200`: [Appointment](#kiểu-dữ-liệu-response) với `status: "CANCELLED"`, `cancelledBy: "PATIENT"`.<br>`404`: không có lịch của mình; `409`: không được hủy hoặc đã quá hạn. |
| `POST /api/appointments/{appointmentId}/reschedule` | Đổi lịch `BOOKED` trước giờ bắt đầu sang khung khác cùng bệnh viện và dịch vụ, nếu khung mới đủ điều kiện. Lịch cũ chuyển `RESCHEDULED` và giải phóng chỗ; lịch mới liên kết về lịch cũ. | `{"newWindowId":"22222222-2222-4222-8222-222222222222"}` | `200`: [Appointment](#kiểu-dữ-liệu-response) mới với `status: "BOOKED"` và `parentAppointmentId`.<br>`400`: khung mới không phù hợp; `404`: không có lịch hoặc khung; `409`: không thể đổi hoặc khung mới không nhận đặt. |

## Bệnh viện quản lý lịch hẹn

| API và method | Mô tả chi tiết | Request (ví dụ) | Response |
| --- | --- | --- | --- |
| `PATCH /api/hospitals/{hospitalId}/appointments/{appointmentId}/status` | Chuyển trạng thái và ghi lịch sử. Cho phép `BOOKED → NO_SHOW` khi chưa check-in và đã quá `noShowAfterMin`; `CHECKED_IN → WAITING`; `WAITING → IN_PROGRESS`; `IN_PROGRESS → COMPLETED`. Không dùng để check-in. Nếu cần hoàn thành cả lượt khám và lịch hẹn, dùng API `/queue/{queueEntryId}/complete`. Đánh dấu `NO_SHOW` không tự giải phóng chỗ. | Vắng mặt: `{"toStatus":"NO_SHOW","note":"Bệnh nhân không đến"}`.<br>Chuyển chờ: `{"toStatus":"WAITING"}`.<br>Bắt đầu khám: `{"toStatus":"IN_PROGRESS"}`.<br>Hoàn thành lịch: `{"toStatus":"COMPLETED"}`. | `200`: [Appointment](#kiểu-dữ-liệu-response) với trạng thái mới.<br>`404`: lịch không thuộc bệnh viện hoặc không tồn tại; `409`: bước chuyển không hợp lệ hoặc chưa đến hạn `NO_SHOW`. |
| `GET /api/hospitals/{hospitalId}/appointments/{appointmentId}/history` | Chỉ `STAFF` hoặc `ADMIN` của bệnh viện sở hữu lịch được xem lịch sử, từ cũ đến mới. Với bản ghi mới, `changedBy` luôn là `user_account.id` của người thực hiện, kể cả thao tác của nhân viên. Dữ liệu lịch sử cũ không được chuyển đổi. | `{hospitalId}` và `{appointmentId}` trên URL; không có body. | `200`: danh sách [AppointmentStatusHistory](#kiểu-dữ-liệu-response).<br>`404`: không có lịch trong bệnh viện. |
| `PATCH /api/hospitals/{hospitalId}/appointments/{appointmentId}/priority` | Bật hoặc bỏ ưu tiên cho lịch `BOOKED`, `CHECKED_IN` hoặc `WAITING` nếu chính sách bật `priorityPolicyEnabled`. Đồng bộ cờ với lượt chờ nếu đã có, không đổi số thứ tự. | Bật: `{"priority":true,"reason":"Thuộc nhóm ưu tiên tiếp nhận"}`.<br>Bỏ: `{"priority":false}`. | `204`: không có body.<br>`400`: bật nhưng thiếu lý do hợp lệ; `404`: không có lịch trong bệnh viện; `409`: trạng thái hoặc chính sách không cho phép. |
| `POST /api/hospitals/{hospitalId}/appointments/{appointmentId}/check-in` | Staff/Admin xác nhận bệnh nhân đến (`STAFF`) cho lịch `BOOKED` đúng bệnh viện và trong giờ cho phép. Hệ thống tra người tiếp nhận từ JWT, ghi check-in, chuyển lịch sang `WAITING` và cấp số. | Không body, hoặc `{"note":"Đã tiếp nhận tại quầy"}`. Không gửi `staffId` hay `accountId`. | `201`: [CheckIn](#kiểu-dữ-liệu-response), `method: "STAFF"`, `checkedInById` là `hospital_staff.id`.<br>`404`: không có lịch trong bệnh viện; `409`: quá giờ, đã check-in hoặc sai trạng thái. |
| `POST /api/hospitals/{hospitalId}/appointments/{appointmentId}/late-arrival` | `MOVE_TO_END`: tiếp nhận ngoại lệ cho lịch `BOOKED` đã quá hạn check-in nhưng vẫn trong ngày hẹn, hoặc dời lượt đã check-in trễ còn `WAITING` xuống cuối. `KEEP` và `CANCEL` chỉ áp dụng cho lượt đã check-in trễ còn chờ; hủy sẽ chuyển lượt thành `SKIPPED`. Không dùng để đặt `NO_SHOW`. | Tiếp nhận/dời: `{"action":"MOVE_TO_END"}`.<br>Giữ: `{"action":"KEEP"}`.<br>Hủy: `{"action":"CANCEL"}`. | `204`: không có body.<br>`400`: thiếu hoặc sai `action`; `404`: không có lịch/lượt cần xử lý; `409`: lịch hoặc lượt không đủ điều kiện. |
| `POST /api/hospitals/{hospitalId}/appointments/{appointmentId}/cancel` | Bệnh viện hủy lịch `BOOKED`, bắt buộc có lý do. Giải phóng một chỗ; không áp dụng hạn tự hủy của bệnh nhân. | `{"reason":"Bác sĩ nghỉ đột xuất"}`. Lý do tối đa 255 ký tự. | `200`: [Appointment](#kiểu-dữ-liệu-response) với `status: "CANCELLED"`, `cancelledBy: "HOSPITAL"`.<br>`400`: thiếu lý do hợp lệ; `404`: không có lịch; `409`: lịch không còn `BOOKED`. |

## Bệnh viện điều phối hàng đợi

`queueDate` là thời điểm ISO 8601 có độ lệch múi giờ. Backend quy đổi sang múi giờ bệnh viện để xác định ngày tiếp nhận. `queueEntryId` là ID lượt chờ, **không phải** `appointmentId`. Số thứ tự được cấp riêng cho từng bệnh viện và ngày tiếp nhận.

| API và method | Mô tả chi tiết | Request (ví dụ) | Response |
| --- | --- | --- | --- |
| `POST /api/hospitals/{hospitalId}/queue/call-next` | Gọi lượt đủ điều kiện có số nhỏ nhất trong ngày. Cả lượt và lịch hẹn phải đang `WAITING`. Chỉ đổi lượt thành `CALLED`; lịch hẹn và số thứ tự giữ nguyên. | `{"queueDate":"2026-12-02T00:00:00+07:00"}` | `200`: [QueueEntry](#kiểu-dữ-liệu-response) với `status: "CALLED"`.<br>`400`: ngày thiếu hoặc sai định dạng; `409`: không còn lượt đủ điều kiện (`NO_WAITING_QUEUE_ENTRY`). |
| `POST /api/hospitals/{hospitalId}/queue/call-by-position` | Gọi đúng lượt theo ngày và số thứ tự. `position` là số nguyên dương. Cả lượt và lịch hẹn phải đang `WAITING`; không gọi lại lượt `SKIPPED`. | `{"queueDate":"2026-12-02T00:00:00+07:00","position":5}` | `200`: [QueueEntry](#kiểu-dữ-liệu-response) với `status: "CALLED"` và `queuePosition: 5`.<br>`400`: ngày hoặc số sai; `404`: không có vị trí; `409`: vị trí bị trùng hoặc trạng thái không cho phép gọi. |
| `POST /api/hospitals/{hospitalId}/queue/{queueEntryId}/skip` | Bỏ qua lượt `WAITING` hoặc `CALLED` nếu lịch hẹn vẫn `WAITING`. Không hủy lịch, không đánh dấu `NO_SHOW` và không đổi số thứ tự. | `{queueEntryId}` là ID lượt cần bỏ qua; không có body. | `200`: [QueueEntry](#kiểu-dữ-liệu-response) với `status: "SKIPPED"`.<br>`404`: không có lượt trong bệnh viện; `409`: trạng thái không cho phép bỏ qua. |
| `POST /api/hospitals/{hospitalId}/queue/{queueEntryId}/complete` | Chuyển lượt `CALLED` hoặc `IN_PROGRESS` thành `DONE` khi lịch đang `IN_PROGRESS`. Đồng thời chuyển lịch sang `COMPLETED`, lưu thời điểm hoàn thành và ghi `accountId` của người thực hiện vào lịch sử. | `{queueEntryId}` là ID lượt cần hoàn thành; không có body. | `200`: [QueueEntry](#kiểu-dữ-liệu-response) với `status: "DONE"`.<br>`404`: không có lượt trong bệnh viện; `409`: trạng thái không cho phép hoàn thành. |
| `PATCH /api/hospitals/{hospitalId}/queue/reorder` | Hoán đổi các vị trí hiện có của lượt `WAITING`, không đánh lại từ `1`. Gửi toàn bộ ID lượt đang chờ, mỗi ID đúng một lần. Không đổi cờ ưu tiên hoặc vị trí của lượt đã `DONE`, `CALLED` hay không còn chờ. | Xếp lượt B trước A: `{"queueDate":"2026-12-02T00:00:00+07:00","orderedIds":["44444444-4444-4444-8444-444444444444","33333333-3333-4333-8333-333333333333"]}`.<br>Nếu không có lượt chờ: `{"queueDate":"2026-12-02T00:00:00+07:00","orderedIds":[]}`. | `200`: danh sách [QueueEntry](#kiểu-dữ-liệu-response) theo thứ tự mới. Ví dụ hai slot chờ `1` và `5` được hoán đổi, khoảng trống giữa chúng giữ nguyên.<br>`400`: ID thiếu, trùng hoặc không thuộc hàng chờ đã chọn; `409`: vị trí hiện tại thiếu hoặc trùng. |

## Kiểu dữ liệu response

Các ví dụ dưới đây là dữ liệu **bên trong `result`**. Chuỗi `<uuid>` là giá trị minh họa; các trường tùy chọn có thể là `null`.

**UserAccount**

```json
{"id":"<uuid>","patientId":"<uuid>","username":"nguyenan","isVerified":true,"verifiedAt":"2026-12-02T08:00:00+07:00","status":"ACTIVE","createdAt":"2026-12-01T10:00:00+07:00"}
```

**Appointment**

```json
{"id":"<uuid>","bookingCode":"<mã đặt lịch>","hospitalId":"<uuid>","patientId":"<uuid>","serviceId":"<uuid>","windowId":"<uuid>","doctorId":null,"windowDate":"2026-12-02T00:00:00+07:00","status":"BOOKED","supersededById":null,"parentAppointmentId":null,"cancelledBy":null,"cancelReason":null,"bookedAt":"2026-12-01T10:00:00+07:00","checkedInAt":null,"completeAt":null}
```

**AppointmentStatusHistory**

```json
{"id":1,"appointmentId":"<uuid>","fromStatus":"BOOKED","toStatus":"WAITING","changedBy":"<uuid>","changedAt":"2026-12-02T08:10:00+07:00","note":null}
```

**CheckIn**

```json
{"id":"<uuid>","appointmentId":"<uuid>","hospitalId":"<uuid>","checkedInById":"<staff-uuid>","method":"STAFF","checkedInAt":"2026-12-02T08:10:00+07:00","isLate":true,"note":"Đã tiếp nhận tại quầy"}
```

**QueueEntry**

```json
{"id":"<uuid>","appointmentId":"<uuid>","hospitalId":"<uuid>","queueDate":"2026-12-02T00:00:00+07:00","queuePosition":5,"status":"CALLED","priorityFlag":false,"createdAt":"2026-12-02T08:10:00+07:00","updatedAt":"2026-12-02T08:20:00+07:00"}
```

**Chưa có endpoint riêng** cho check-in kiosk, duyệt lịch bởi bác sĩ, xem danh sách hàng đợi, gọi lại lượt đã `SKIPPED` hoặc tự động đánh dấu `NO_SHOW`.

## Thanh toán và ví đối soát

Nền tảng giữ tiền thanh toán online và cộng vào ví của bệnh viện; bệnh viện rút tiền qua yêu cầu rút tiền do Super Admin duyệt. Tiền mặt thu tại quầy không đi qua ví. Số tiền thanh toán luôn lấy từ giá dịch vụ ở server, client không gửi số tiền.

| API và method | Mô tả chi tiết | Request (ví dụ) | Response |
| --- | --- | --- | --- |
| `POST /api/appointments/{appointmentId}/payments/online` | Bệnh nhân (chủ lịch) tạo thanh toán online `PENDING`. Lỗi `409` nếu lịch đã hủy/vắng mặt, không có giá hoặc đã có thanh toán `PENDING`/`SUCCESS`. | Chỉ gửi JWT, không có body. Query `provider=VNPAY\|MOCK` (tùy chọn): mặc định VNPAY nếu đã cấu hình `VNPAY_TMN_CODE`/`VNPAY_HASH_SECRET`, ngược lại MOCK. Đã có giao dịch chờ cùng cổng và chưa hết hạn thì trả lại chính giao dịch đó; khác cổng hoặc quá 15 phút thì giao dịch cũ chuyển `FAILED` và tạo mới. VNPay chưa cấu hình: `503` (`1059`). | `201`: `{"payment":{...,"provider":"VNPAY"},"payUrl":"https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?..."}` (VNPay, URL tuyệt đối) hoặc `"/payment/mock-gateway?paymentId=<uuid>"` (mock). |
| `GET /api/appointments/{appointmentId}/payment` | Thanh toán mới nhất của lịch hẹn, hoặc `result: null` nếu chưa có. | Chỉ gửi JWT. | `200`: Payment hoặc `null`. |
| `POST /api/payments/{paymentId}/mock-confirm` | Cổng giả lập: chủ thanh toán xác nhận thành công/thất bại. Chỉ áp dụng cho giao dịch cổng MOCK (giao dịch VNPay trả `404`). Chỉ hoạt động khi `PAYMENT_MOCK_ENABLED=true`, nếu không trả `404` (`1048`). | `{"success":true}` | `200`: Payment (`SUCCESS` hoặc `FAILED`). Thành công thì cộng ví và ghi `CREDIT_PAYMENT`. |
| `GET /api/payments/vnpay/ipn?vnp_...` | **IPN của VNPay** (server-to-server, không JWT): kiểm tra chữ ký HMAC-SHA512, mã giao dịch `vnp_TxnRef`, số tiền (`vnp_Amount` = số tiền × 100) rồi cập nhật payment và ví. Thành công khi `vnp_ResponseCode=00` và `vnp_TransactionStatus=00`. Khách hủy/thẻ lỗi: payment vẫn `PENDING` để thử lại đến khi hết hạn. Xử lý idempotent. | Query do VNPay gửi. | `200`: `{"RspCode":"00","Message":"Confirm Success"}`. `RspCode`: `00` ok, `01` không thấy đơn, `02` đã xác nhận trước đó, `04` sai số tiền, `97` sai chữ ký. |
| `POST /api/payments/vnpay/return` | Trang `/payment/vnpay-return` của frontend chuyển nguyên các tham số `vnp_*` lên đây để ghi nhận kết quả (cục bộ VNPay không gọi được IPN vào localhost). Không cần JWT nhưng chỉ chấp nhận khi chữ ký hợp lệ; cùng logic và idempotent với IPN. | Object các tham số `vnp_*` từ URL trả về. | `200`: `{"rspCode","message","payment":{...}}`; `rspCode` như bảng IPN. |
| `POST /api/payments/webhook` | Webhook cổng thanh toán chung (chỉ cho giao dịch cổng MOCK), **không cần JWT** nhưng bắt buộc header `X-Signature` = HMAC-SHA256 (hex) của raw body với `PAYMENT_WEBHOOK_SECRET`. Sự kiện trùng `eventId` bị bỏ qua. | `{"eventId":"evt-1","gatewayTxnId":"MOCK-...","status":"SUCCESS","amount":200000}` | `204`. `401` (`1047`): chữ ký sai hoặc chưa cấu hình secret. |
| `POST /api/hospitals/{hospitalId}/appointments/{appointmentId}/counter-payment` | Staff/Admin bệnh viện ghi nhận thu tiền mặt tại quầy, chỉ sau check-in. Không sinh giao dịch ví. | Chỉ gửi JWT. | `201`: Payment (`channel=COUNTER`, `status=SUCCESS`). `409`: chưa check-in hoặc đã thanh toán. |

Hủy lịch (bệnh nhân hoặc bệnh viện) đã thanh toán online sẽ tự chuyển payment sang `REFUNDED` và ghi giao dịch ví `REFUND` (số âm). Đổi khung giờ chưa xử lý thanh toán.

`GET /api/hospitals/{hospitalId}/appointments` trả thêm `paymentStatus` và `price` cho mỗi lịch.

## Quản trị nền tảng (`SUPERADMIN`)

Toàn bộ `/api/admin/**` yêu cầu JWT của `SUPERADMIN` (đăng nhập qua `POST /api/auth/login-admin`).

| API và method | Mô tả chi tiết | Response |
| --- | --- | --- |
| `GET /api/admin/stats` | Tổng quan: số bệnh viện (hoạt động/tạm khóa), doanh thu online, doanh thu quầy, tổng số dư ví. | `200`: `{"totalHospitals":6,"activeHospitals":6,"suspendedHospitals":0,"onlineRevenue":200000,"counterRevenue":150000,"totalWalletBalance":200000}` |
| `GET /api/admin/hospitals` | Danh sách bệnh viện kèm số dư ví. | `200`: danh sách `{id,code,name,status,walletBalance,createdAt}`. |
| `GET /api/admin/wallets` | Ví của mọi bệnh viện (ví tạo khi có thanh toán online đầu tiên). | `200`: danh sách `{id,hospitalId,hospitalCode,hospitalName,balance,currency,status,updatedAt}`. |
| `GET /api/admin/wallets/{hospitalId}/transactions` | Giao dịch ví. Query tùy chọn: `type` (`CREDIT_PAYMENT`, `REFUND`, ...), `from`, `to` (ISO date-time). | `200`: danh sách `{id,type,amount,balanceBefore,balanceAfter,refType,refId,description,createdAt}`. |

Quản lý tài khoản, bậc phí, hóa đơn, rút tiền và thanh toán xem các bảng dưới. Tạo và khóa/mở bệnh viện dùng `POST /api/hospitals` và `PATCH /api/hospitals/{id}` (`status`: `ACTIVE`/`SUSPENDED`) đã có ở trên. Giao diện: `/platform-admin/login`, `/platform-admin`.

### Quản lý tài khoản (Super Admin)

| API và method | Mô tả chi tiết | Request / Response |
| --- | --- | --- |
| `GET /api/admin/admins` | Danh sách tài khoản Super Admin. | `200`: `{id,username,fullName,email,status,createdAt}`. |
| `POST /api/admin/` | Tạo Super Admin (đã mô tả ở phần Tài khoản). | |
| `PATCH /api/admin/admins/{id}/status` | Khóa/mở khóa Super Admin. Không được tự khóa chính mình (`1058`). | `{"status":"ACTIVE"}` hoặc `"SUSPENDED"`. |
| `GET /api/admin/users?q=&page=&size=` | Tìm tài khoản người dùng theo tên đăng nhập, họ tên, email, điện thoại. | `200`: `{items,page,size,totalElements,totalPages}`; mỗi item `{id,username,fullName,email,phone,status,verified,createdAt}`. |
| `PATCH /api/admin/users/{id}/status` | Khóa/mở khóa tài khoản người dùng; tài khoản bị khóa không đăng nhập được. | `{"status":"SUSPENDED"}` |
| `/api/hospitals/{hospitalId}/staff/**` | Quản lý Admin/Staff của từng bệnh viện (Super Admin được phép). | Xem phần nhân sự bệnh viện. |

### Cấu hình phí và hóa đơn tháng (Super Admin)

Phí tháng = tổng doanh thu tháng (thanh toán online + tại quầy thành công, không tính đã hoàn tiền) × tỷ lệ của bậc chứa doanh thu đó. Bảng bậc phí áp dụng chung cho mọi bệnh viện.

| API và method | Mô tả chi tiết | Request / Response |
| --- | --- | --- |
| `GET /api/admin/fee-tiers` | Các bậc phí đang hiệu lực. | `200`: `[{code,minRevenue,maxRevenue,feeRatePct,status,effectiveFrom}]`. |
| `PUT /api/admin/fee-tiers` | Thay toàn bộ bảng bậc: bậc đầu từ 0, các bậc nối tiếp không hở/chồng, bậc cuối `maxRevenue: null`, tỷ lệ 0–100. Bậc cũ chuyển `INACTIVE` (giữ lịch sử). Sai quy tắc trả `1052`. | `{"tiers":[{"minRevenue":0,"maxRevenue":1000000,"feeRatePct":5},{"minRevenue":1000000,"maxRevenue":null,"feeRatePct":3}]}` |
| `GET /api/admin/invoices?hospitalId=` | Danh sách hóa đơn tháng. | `200`: `[{id,hospitalName,periodYear,periodMonth,onlineRevenue,counterRevenue,totalRevenue,feeRatePct,feeAmount,status,dueDate,paidFromWallet,debtAmount}]`. |
| `POST /api/admin/invoices` | Tạo hóa đơn cho một bệnh viện và tháng (không quá tháng hiện tại). Phí 0 thì `PAID` ngay, ngược lại `ISSUED` với `debtAmount` = phí, hạn thanh toán 10 ngày sau cuối tháng. Chưa cấu hình bậc phí: `1050`; đã có hóa đơn: `1051`. | `{"hospitalId":"<uuid>","year":2026,"month":11}` |
| `POST /api/admin/invoices/{id}/pay-from-wallet` | Trừ phí từ ví bệnh viện. Ví không đủ: `1049`, hóa đơn giữ nguyên (ghi nợ). | |
| `POST /api/admin/invoices/{id}/mark-overdue` | Đánh dấu quá hạn khi `ISSUED` và đã qua hạn (`1057` nếu chưa). | |

### Ví, rút tiền và hóa đơn của bệnh viện

Các API dưới `/api/hospitals/{hospitalId}` yêu cầu Admin của bệnh viện đó (hoặc Super Admin, trừ tạo yêu cầu rút tiền).

| API và method | Mô tả chi tiết | Request / Response |
| --- | --- | --- |
| `GET /api/hospitals/{hospitalId}/wallet` | Số dư và trạng thái ví. | `200`: `{balance,currency,status}`. |
| `GET /api/hospitals/{hospitalId}/wallet/transactions?type=&from=&to=` | Lịch sử biến động ví: `CREDIT_PAYMENT`, `REFUND`, `WITHDRAWAL`, `MONTHLY_FEE`, `ADJUSTMENT`. | `200`: giao dịch kèm `balanceBefore`, `balanceAfter`. |
| `POST /api/hospitals/{hospitalId}/withdrawals` | **Chỉ Admin bệnh viện.** Tạo yêu cầu rút tiền; số tiền bị giữ khỏi ví ngay. Vượt số dư: `1049`; ví bị khóa rút: `1055`. | `{"amount":100000,"bankName":"VCB","bankAccountNo":"001","accountHolder":"BV A"}` |
| `GET /api/hospitals/{hospitalId}/withdrawals` | Các yêu cầu rút tiền của bệnh viện. | |
| `GET /api/hospitals/{hospitalId}/invoices` | Hóa đơn phí của bệnh viện. | |
| `GET /api/admin/withdrawals?status=` | (Super Admin) Mọi yêu cầu rút tiền; `status`: `PENDING`, `APPROVED`, `REJECTED`, `PAID`. | |
| `POST /api/admin/withdrawals/{id}/approve` | Duyệt yêu cầu `PENDING` → `APPROVED`. | |
| `POST /api/admin/withdrawals/{id}/reject` | Từ chối `PENDING`/`APPROVED`, hoàn tiền về ví (giao dịch `ADJUSTMENT`). | `{"reason":"Sai số tài khoản"}` |
| `POST /api/admin/withdrawals/{id}/mark-paid` | Đánh dấu đã chuyển khoản (`APPROVED` → `PAID`). Trạng thái không hợp lệ: `1054`. | |
| `PATCH /api/admin/wallets/{hospitalId}/status` | Khóa/mở rút tiền của ví: `WITHDRAW_LOCKED` hoặc `ACTIVE`. | `{"status":"WITHDRAW_LOCKED"}` |
| `GET /api/admin/payments?hospitalId=&channel=&status=&page=&size=` | (Super Admin) Danh sách thanh toán của bệnh nhân, mới nhất trước. | `200`: `{items:[{bookingCode,hospitalName,patientName,channel,status,amount,paidAt}],page,size,totalElements,totalPages}`. |
