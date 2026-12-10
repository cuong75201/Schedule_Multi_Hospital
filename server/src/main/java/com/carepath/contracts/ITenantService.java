package com.carepath.contracts;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Pageable;

import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.HospitalStatus;

/**
 * ITenantService: Quản lý thông tin bệnh viện (Tenant), khoa/phòng ban, danh
 * mục dịch vụ y tế
 * và cấu hình chính sách đặt/hủy/đổi lịch, check-in riêng biệt cho từng bệnh
 * viện.
 *
 * Các bảng liên quan:
 * - Bảng chính: Hospital (*), Department (*), Service (*), HospitalPolicy (*)
 * - Bảng log: AuditLog
 */
public interface ITenantService {

        /**
         * Khởi tạo mới một bệnh viện trên hệ thống.
         * 
         * @param code
         * @param name
         * @param address
         * @param phone
         * @param timezone
         * @return Hospital
         */
        Hospital createHospital(
                        String code,
                        String name,
                        String address,
                        String phone,
                        String timezone // Mặc định "Asia/Ho_Chi_Minh" nếu null
        );

        /**
         * Lấy danh sách bệnh viện theo trang.
         *
         * @param pageable thông tin phân trang và sắp xếp
         * @return các bệnh viện trong trang được yêu cầu
         */
        List<Hospital> getListHospital(Pageable pageable);

        HospitalDirectoryPage searchHospitals(String query, HospitalStatus status, Pageable pageable);

        record HospitalDirectoryPage(List<Hospital> items, long totalElements, int totalPages, int page) {}

        record ServiceDirectoryPage(List<Service> items, long totalElements, int totalPages, int page) {}

        ServiceDirectoryPage getServicesByHospital(UUID hospitalId, Pageable pageable);

        ServiceDirectoryPage getServicesByDepartment(String departmentCode, UUID hospitalId, Pageable pageable);

        ServiceDirectoryPage searchServices(String query, UUID hospitalId, String departmentCode, Pageable pageable);

        /**
         * Cập nhật thông tin hành chính hoặc trạng thái hoạt động của bệnh viện (tách
         * từng biến từ patch)
         * 
         * @param hospitalId
         * @param name
         * @param address
         * @param phone
         * @param timezone
         * @param status
         * @return Hospital
         */
        Hospital updateHospital(
                        UUID hospitalId,
                        String name,
                        String address,
                        String phone,
                        String timezone,
                        HospitalStatus status);

        /**
         * Lấy thông tin chi tiết bệnh viện
         * 
         * @param hospitalId
         * @return Hospital
         */
        Hospital getHospitalScope(
                        UUID hospitalId);

        /**
         * Tạo mới một khoa/phòng ban trực thuộc bệnh viện
         * 
         * @param hospitalId
         * @param code
         * @param name
         * @return Department
         */
        Department createDepartment(
                        UUID hospitalId,
                        String code,
                        String name);

        Department updateDepartment(
                        UUID hospitalId,
                        UUID departmentId,
                        String code,
                        String name);

        /**
         * Lấy tất cả khoa theo từng bệnh viện
         * 
         * @param hospitalId
         * @return List<Department>
         */
        List<Department> getAllDepartments(
                        UUID hospitalId);

        /**
         * Tạo mới một dịch vụ khám/y tế của bệnh viện (có thể gắn với một khoa hoặc để
         * trống departmentId).
         * 
         * @param hospitalId
         * @param departmentId
         * @param code
         * @param name
         * @param durationMin
         * @param price
         * @param requiresDoctorSelection
         * @return Service
         */
        Service createService(
                        UUID hospitalId,
                        UUID departmentId, // Có thể null
                        String code,
                        String name,
                        Integer durationMin, // Có thể null
                        BigDecimal price, // Có thể null
                        boolean requiresDoctorSelection);

        Service updateService(
                        UUID hospitalId,
                        UUID serviceId,
                        UUID departmentId,
                        String code,
                        String name,
                        Integer durationMin,
                        BigDecimal price,
                        boolean requiresDoctorSelection);

        /**
         * Lấy danh sách dịch vụ của một bệnh viện theo trang.
         *
         * @param hospitalId mã bệnh viện
         * @param pageable thông tin phân trang và sắp xếp
         * @return các dịch vụ trong trang được yêu cầu
         */
        List<Service> getListService(UUID hospitalId, Pageable pageable);

        /** Lấy danh sách dịch vụ của mọi bệnh viện theo trang. */
        List<Service> getAllServices(Pageable pageable);

        /**
         * hàm tiện ích: lấy thông tin của service
         * 
         * @param serviceId
         * @return Service
         */
        Service getService(
                        UUID serviceId);

        /**
         * Cấu hình dịch vụ có bắt buộc/cho phép bệnh nhân chọn bác sĩ khi đặt lịch hay
         * không.
         * 
         * @param hospitalId
         * @param serviceId
         * @param requiresDoctorSelection
         * @return Service
         */
        Service setServiceDoctorSelection(
                        UUID hospitalId,
                        UUID serviceId,
                        boolean requiresDoctorSelection);

        /**
         * Khởi tạo hoặc cập nhật chính sách cho bệnh viện dựa vào cặp (hospitalId,
         * serviceId):
         * 1. Nếu cặp (hospitalId, serviceId) đã tồn tại -> cập nhật/ghi đè.
         * 2. Nếu chưa tồn tại -> tạo bản ghi mới (serviceId = null là chính sách mặc
         * định của bệnh viện).
         * Ghi nhận thay đổi cấu hình vào AuditLog. (Trường priorityPolicyEnabled mặc
         * định gán false).
         * 
         * @param hospitalId
         * @param serviceId
         * @param bookingAdvanceDays
         * @param allowOverbooking
         * @param overbookingLimitPct
         * @param preventDuplicateBooking
         * @param checkinEarlyMin
         * @param checkinLateMin
         * @param cancelCutoffMin
         * @param allowSelfCancelAfterCutoff
         * @param noShowAfterMin
         * @return HospitalPolicy
         */
        HospitalPolicy upsertHospitalPolicy(
                        UUID hospitalId,
                        UUID serviceId, // Null nếu là chính sách mặc định toàn bệnh viện
                        int bookingAdvanceDays,
                        boolean allowOverbooking,
                        BigDecimal overbookingLimitPct,
                        boolean preventDuplicateBooking,
                        int checkinEarlyMin,
                        int checkinLateMin,
                        int cancelCutoffMin,
                        boolean allowSelfCancelAfterCutoff,
                        int noShowAfterMin);

        /**
         * Lấy chính sách đang có hiệu lực thực tế theo cơ chế Fallback:
         * 1. Tìm bản ghi có (hospitalId, serviceId).
         * 2. Nếu không có cấu hình riêng cho dịch vụ (hoặc serviceId == null), trả về
         * bản ghi mặc định (hospitalId, NULL).
         * 
         * @param hospitalId
         * @param serviceId
         * @return HospitalPolicy
         */
        HospitalPolicy resolvePolicy(
                        UUID hospitalId,
                        UUID serviceId);

        /**
         * Lấy toàn bộ danh sách chính sách của một bệnh viện (gồm policy mặc định và
         * các policy theo từng dịch vụ).
         * 
         * @param hospitalId
         * @return List<HospitalPolicy>
         */
        List<HospitalPolicy> getAllPoliciesByHospital(
                        UUID hospitalId);

        /**
         * Xóa chính sách ghi đè của một dịch vụ để dịch vụ đó quay về áp dụng chính
         * sách mặc định của bệnh viện.
         * (Không cho phép xóa chính sách mặc định khi serviceId = null).
         * 
         * @param hospitalId
         * @param serviceId
         */
        void deleteServicePolicyOverride(
                        UUID hospitalId,
                        UUID serviceId);

        /**
         * Hàm tiện ích kiểm tra quy tắc thời gian động (Read-only Validation), KHÔNG
         * thêm/sửa/xóa dữ liệu trong database.
         *
         * Mục đích: Tập trung toàn bộ logic so sánh chính sách thời gian vào một nơi
         * duy nhất; trả về kết quả
         * cho phép hay từ chối kèm mã lỗi và lý do cụ thể.
         *
         * Ai gọi và dùng khi nào? Được gọi nội bộ ở bước kiểm tra đầu vào bởi các
         * Service nghiệp vụ khác
         * (BookingService với actionType = "BOOK", AppointmentService với "CANCEL",
         * CheckInService với "CHECK_IN")
         * trước khi thực hiện thay đổi dữ liệu.
         * 
         * @param hospitalId
         * @param serviceId
         * @param actionType
         * @param actionTime
         * @return PolicyCheckResult
         */
        PolicyCheckResult validatePolicyRule(
                        UUID hospitalId,
                        UUID serviceId,
                        String actionType, // BOOK | CANCEL | CHECK_IN
                        ZonedDateTime actionTime // Thời gian thực hiện hành vi lúc đó
        );

        record Hospital(
                        String id,
                        String code,
                        String name,
                        String address,
                        String phone,
                        String timezone,
                        HospitalStatus status,
                        ZonedDateTime createdAt,
                        ZonedDateTime updatedAt) {
        }

        record Department(
                        String id,
                        UUID hospitalId,
                        String code,
                        String name,
                        EntityStatus status) {
        }

        record Service(
                        String id,
                        UUID hospitalId,
                        UUID departmentId,
                        String code,
                        String name,
                        Integer durationMin,
                        BigDecimal price,
                        boolean requiresDoctorSelection,
                        EntityStatus status,
                        Hospital hospital) {
        }

        record HospitalPolicy(
                        String id,
                        UUID hospitalId,
                        UUID serviceId, // null nếu là chính sách mặc định
                        int bookingAdvanceDays,
                        boolean allowOverbooking,
                        BigDecimal overbookingLimitPct,
                        boolean preventDuplicateBooking,
                        int checkinEarlyMin,
                        int checkinLateMin,
                        int cancelCutoffMin,
                        boolean allowSelfCancelAfterCutoff,
                        int noShowAfterMin,
                        boolean priorityPolicyEnabled,
                        ZonedDateTime createdAt) {
        }

        record PolicyCheckResult(
                        boolean allowed,
                        String violatedRuleCode, // VD: CANCEL_CUTOFF_EXCEEDED, CHECKIN_TOO_EARLY, BOOKING_TOO_FAR...
                        String message) {
        }
}
