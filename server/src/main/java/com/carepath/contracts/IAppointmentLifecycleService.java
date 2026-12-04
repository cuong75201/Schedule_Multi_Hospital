package com.carepath.contracts;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import com.carepath.entities.enums.AppointmentStatus;

/**
 * IAppointmentLifecycleService: Quản lý máy trạng thái (State Machine) của lịch khám,
 * thiết lập quyền ưu tiên tiếp nhận và truy vết lịch sử chuyển đổi trạng thái.
 *
 * Các bảng liên quan:
 * - Bảng chính: Appointment (*), AppointmentStatusHistory (*)
 * - Bảng tham chiếu: HospitalStaff, QueueEntry
 */
public interface IAppointmentLifecycleService {

    /**
     * Chuyển đổi trạng thái của lịch khám theo State Machine hợp lệ và ghi nhận lịch sử vào AppointmentStatusHistory: <br>
     * - Luồng chính: CHECKED_IN -> WAITING -> IN_PROGRESS -> COMPLETED <br>
     * - Check-in lịch BOOKED đi qua {@link ICheckInQueueService#checkIn} và chuyển thẳng sang WAITING. <br>
     * - Nhánh ngoại lệ: BOOKED -> NO_SHOW khi chưa check-in và đã quá ngưỡng noShowAfterMin.
     * - CANCELLED và RESCHEDULED đi qua BookingService để cập nhật sức chứa và dữ liệu liên quan.
     * Chỉ STAFF hoặc ADMIN đang hoạt động của bệnh viện sở hữu lịch được chuyển trạng thái.
     * @param hospitalId bệnh viện được gửi trong request; lịch phải thuộc bệnh viện này
     * @param appointmentId
     * @param toStatus
     * @param note
     * @return IBookingService.Appointment
     */
    IBookingService.Appointment transition(
            UUID hospitalId,
            String appointmentId,
            AppointmentStatus toStatus,
            String note      // Có thể null
    );

    /**
     * Lấy lịch sử theo thời gian, dành cho STAFF hoặc ADMIN của bệnh viện sở hữu lịch.
     * @param hospitalId
     * @param appointmentId
     * @return List<AppointmentStatusHistory>
     */
    List<AppointmentStatusHistory> getHistory(
            UUID hospitalId,
            String appointmentId
    );

    /** Bật hoặc bỏ đánh dấu ưu tiên cho lịch chưa bắt đầu khám khi chính sách cho phép. */
    void setPriority(UUID hospitalId, String appointmentId, boolean priority, String reason);


    record AppointmentStatusHistory(
            Long id, 
            String appointmentId,
            AppointmentStatus fromStatus, // Null nếu là lần khởi tạo đầu tiên (với trường hợp dùng String) -> Đang dùng ENUM
            AppointmentStatus toStatus,
            String changedBy,
            ZonedDateTime changedAt,
            String note
    ) {}
}
