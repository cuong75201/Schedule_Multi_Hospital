# API CarePath

Tài liệu liệt kê **26 endpoint đang có trong backend**. Các ID trong URL là UUID. Thay ID, ngày giờ và dữ liệu minh họa bằng dữ liệu thực tế khi gọi.

- Trừ ba API công khai (`POST /api/users`, `POST /api/auth/login`, `POST /api/auth/login-admin`), gửi header `Authorization: Bearer <JWT>`. Với request có JSON, gửi thêm `Content-Type: application/json`.
- API quản lý lịch và hàng đợi của bệnh viện yêu cầu `STAFF` hoặc `ADMIN` đang hoạt động của đúng bệnh viện. `SUPERADMIN` là vai trò quản trị nền tảng, không thay thế quyền nhân sự bệnh viện.
- Thành công có dữ liệu dùng `ApiResponse`, ví dụ `{"status_code":1000,"message":null,"result":{...}}`. Các ô **Response** bên dưới mô tả HTTP status và nội dung `result`. `204` không có body. Lỗi nghiệp vụ dùng mã số trong `status_code` và thông báo trong `message`; ví dụ lỗi trùng lịch trả HTTP `409` với `status_code: 1029` (`DUPLICATE_BOOKING`). Thiếu JWT hợp lệ thường trả `401`, không đủ quyền trả `403`.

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
| `POST /api/admin` | Tạo tài khoản quản trị nền tảng. Yêu cầu JWT có quyền `SUPERADMIN`. | `{"fullName":"Quản trị viên","email":"admin@example.com","username":"platform-admin-2","password":"MatKhauAdmin123","confirmPassword":"MatKhauAdmin123"}`. Có thể bỏ `email`. | `201`: `{"id":"<uuid>","username":"platform-admin-2","fullName":"Quản trị viên","email":"admin@example.com","status":"ACTIVE","createdAt":"2026-12-02T08:00:00"}`.<br>`400`: dữ liệu không hợp lệ hoặc tài khoản trùng. |

## Khung tiếp nhận và lịch của bệnh nhân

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
