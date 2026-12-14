package com.carepath.contracts;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import com.carepath.entities.enums.CheckInMethod;
import com.carepath.entities.enums.QueueStatus;

/**
 * ICheckInQueueService: Quản lý quy trình xác nhận bệnh nhân đến khám
 * (Check-in),
 * xử lý đến trễ, đánh dấu không đến (No-show) và điều phối hàng đợi khám bệnh
 * trong ngày.
 *
 * Các bảng liên quan:
 * - Bảng chính: CheckIn (*), QueueEntry (*), Appointment (*),
 * AppointmentStatusHistory (*)
 * - Bảng tham chiếu & đồng bộ: HospitalPolicy, ReceptionWindow, CapacityCounter
 */
public interface ICheckInQueueService {

        /**
         * Xác nhận bệnh nhân đã đến cơ sở y tế (Check-in): <br>
         * - Chỉ nhận lịch BOOKED, trong khoảng từ giờ hẹn trừ checkinEarlyMin đến giờ
         * hẹn cộng
         * checkinLateMin, không vượt quá ngưỡng noShowAfterMin. <br>
         * - Tạo CheckIn duy nhất, đánh dấu isLate nếu sau giờ hẹn, dùng cùng thời điểm
         * cho Appointment. <br>
         * - Chuyển Appointment sang WAITING, ghi lịch sử và cấp số hàng đợi trong cùng
         * transaction.
         * Controller kiểm tra quyền trên lịch hẹn trước khi gọi service.
         *
         * @param appointmentId
         * @param method        STAFF cần nhân viên đúng bệnh viện; SELF/KIOSK cần tài
         *                      khoản bệnh nhân sở hữu lịch
         * @param staffId       ID HospitalStaff của người đăng nhập nếu là STAFF, null
         *                      cho SELF/KIOSK
         * @param note          ghi chú tùy chọn, tối đa 255 ký tự
         * @return CheckIn
         */
        CheckIn checkIn(
                        String appointmentId,
                        CheckInMethod method,
                        String staffId,
                        String note);

        /**
         * Xử lý bệnh nhân đến trễ theo quyết định vận hành của bệnh viện:
         * giữ nguyên vị trí (KEEP), đưa xuống cuối hàng đợi (MOVE_TO_END) hoặc hủy lịch
         * (CANCEL).
         * STAFF/ADMIN có thể dùng MOVE_TO_END để tiếp nhận lịch BOOKED đã quá hạn
         * check-in trong ngày hẹn.
         * KEEP và CANCEL chỉ áp dụng cho lượt WAITING đã check-in trễ.
         * 
         * @param appointmentId
         * @param action
         */
        void handleLateArrival(
                        String appointmentId,
                        String action // KEEP | MOVE_TO_END | CANCEL
        );

        /** Xử lý đến trễ cho lịch thuộc bệnh viện được chỉ định. */
        void handleLateArrival(UUID hospitalId, String appointmentId, String action);

        /**
         * Đánh dấu bệnh nhân không đến khám (NO_SHOW) khi vượt quá thời hạn
         * noShowAfterMin trong HospitalPolicy;
         * cập nhật Appointment.status -> NO_SHOW và quyết định giải phóng chỗ
         * CapacityCounter theo chính sách bệnh viện.
         * 
         * @param appointmentId
         * @return QueueEntry
         */
        QueueEntry markNoShow(
                        String appointmentId);

        /**
         * Xếp lịch hẹn đang WAITING vào hàng đợi theo ngày tiếp nhận của bệnh viện.
         * Giữ vị trí đã gán và đồng bộ cờ ưu tiên từ lịch hẹn.
         * 
         * @param appointmentId
         * @return QueueEntry
         */
        QueueEntry enqueue(
                        String appointmentId);

        /**
         * STAFF/ADMIN của bệnh viện sắp xếp lại vị trí (queuePosition) của các lượt
         * đang WAITING.
         * Chỉ hoán đổi các vị trí đã cấp cho lượt WAITING, không đánh số lại từ 1.
         * 
         * @param hospitalId
         * @param queueDate  ngày hàng đợi, tính theo múi giờ bệnh viện
         * @param orderedIds toàn bộ QueueEntry.id đang WAITING, mỗi ID đúng một lần,
         *                   theo thứ tự mong muốn
         * @return List<QueueEntry>
         */
        List<QueueEntry> reorderQueue(
                        String hospitalId,
                        ZonedDateTime queueDate,
                        List<String> orderedIds);

        /**
         * STAFF/ADMIN gọi lượt WAITING có vị trí nhỏ nhất trong ngày của bệnh viện.
         * Chỉ chuyển QueueStatus sang CALLED, không chuyển trạng thái lịch hẹn.
         * 
         * @param hospitalId
         * @param queueDate
         * @return QueueEntry
         */
        QueueEntry callNext(
                        String hospitalId,
                        ZonedDateTime queueDate);

        /** Gọi lượt WAITING tại đúng vị trí và ngày tiếp nhận của bệnh viện. */
        QueueEntry callByPosition(UUID hospitalId, ZonedDateTime queueDate, int position);

        /** Bỏ qua lượt WAITING hoặc CALLED khi lịch hẹn vẫn đang WAITING. */
        QueueEntry skipQueueEntry(UUID hospitalId, String queueEntryId);

        /** Khôi phục lượt đã SKIPPED về lại WAITING (xếp xuống cuối hàng nếu phía sau còn người chờ). */
        QueueEntry restoreQueueEntry(UUID hospitalId, String queueEntryId);

        /**
         * STAFF/ADMIN hoàn thành lượt CALLED hoặc IN_PROGRESS khi lịch hẹn đang
         * IN_PROGRESS.
         * Chuyển lượt sang DONE và lịch sang COMPLETED trong cùng transaction.
         * 
         * @param queueEntryId
         * @return QueueEntry
         */
        QueueEntry completeQueueEntry(
                        String queueEntryId);

        /** Hoàn thành lượt khám trong phạm vi bệnh viện được chỉ định. */
        QueueEntry completeQueueEntry(UUID hospitalId, String queueEntryId);

        record CheckIn(
                        UUID id,
                        UUID appointmentId,
                        UUID hospitalId,
                        UUID checkedInById,
                        CheckInMethod method, // SELF | STAFF | KIOSK
                        ZonedDateTime checkedInAt,
                        boolean isLate,
                        String note) {
        }

        record QueueEntry(
                        String id,
                        String appointmentId,
                        String hospitalId,
                        ZonedDateTime queueDate,
                        Integer queuePosition,
                        QueueStatus status, // WAITING | CALLED | IN_PROGRESS | DONE | SKIPPED
                        boolean priorityFlag,
                        ZonedDateTime createdAt,
                        ZonedDateTime updatedAt) {
        }
}
