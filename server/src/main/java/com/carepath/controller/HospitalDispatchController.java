package com.carepath.controller;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.dto.response.ApiResponse;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.QueueEntryEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.entities.enums.QueueStatus;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.QueueEntryRepository;

import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/hospitals/{hospitalId}/appointments")
public class HospitalDispatchController {
    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("HH:mm");

    private final AppointmentRepository appointmentRepository;
    private final QueueEntryRepository queueEntryRepository;
    private final com.carepath.repository.PaymentRepository paymentRepository;

    public record HospitalDispatchItem(
            UUID appointmentId,
            String bookingCode,
            AppointmentStatus status,
            boolean priorityFlag,
            String patientName,
            String patientPhone,
            String serviceName,
            String departmentName,
            String doctorName,
            LocalDate windowDate,
            String startTime,
            String endTime,
            UUID queueEntryId,
            Integer queuePosition,
            QueueStatus queueStatus,
            String paymentStatus,
            String paymentMethod,
            String paymentChannel,
            String paymentProvider,
            java.math.BigDecimal price) {
    }

    @GetMapping
    @Transactional(readOnly = true)
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'STAFF', 'ADMIN')")
    public ApiResponse<List<HospitalDispatchItem>> listHospitalAppointments(
            @PathVariable("hospitalId") UUID hospitalId) {
        List<AppointmentEntity> appointments = appointmentRepository
                .findAllByHospital_IdOrderByWindow_WindowDateDescWindow_StartTimeAscBookedAtAsc(hospitalId);

        List<UUID> appointmentIds = appointments.stream().map(AppointmentEntity::getId).toList();
        Map<UUID, QueueEntryEntity> queueByAppointmentId = appointmentIds.isEmpty()
                ? Map.of()
                : queueEntryRepository.findAllByAppointment_IdIn(appointmentIds).stream()
                        .collect(Collectors.toMap(
                                q -> q.getAppointment().getId(),
                                Function.identity(),
                                (first, second) -> first));

        // Thanh toán mới nhất của mỗi lịch hẹn (danh sách đã sắp xếp mới nhất trước)
        Map<UUID, com.carepath.entities.PaymentEntity> paymentByAppointmentId = appointmentIds.isEmpty()
                ? Map.of()
                : paymentRepository.findAllByAppointment_IdInOrderByCreatedAtDesc(appointmentIds).stream()
                        .collect(Collectors.toMap(p -> p.getAppointment().getId(), Function.identity(),
                                (first, second) -> first));

        List<HospitalDispatchItem> items = appointments.stream().map(appt -> {
            ZoneId zone = ZoneId.of(appt.getHospital().getTimezone());
            var window = appt.getWindow();
            var service = appt.getService();
            var department = service.getDepartment();
            var doctor = appt.getDoctor();
            var queue = queueByAppointmentId.get(appt.getId());

            var payment = paymentByAppointmentId.get(appt.getId());

            String deptLabel = department == null
                    ? "Chung"
                    : department.getName() + " (" + department.getCode() + ")";

            return new HospitalDispatchItem(
                    appt.getId(),
                    appt.getBookingCode(),
                    appt.getStatus(),
                    appt.isPriorityFlag(),
                    appt.getPatient().getFullName(),
                    appt.getPatient().getPhone() == null ? "" : appt.getPatient().getPhone(),
                    service.getName(),
                    deptLabel,
                    doctor == null ? null : doctor.getFullName(),
                    window.getWindowDate(),
                    window.getStartTime().atZone(zone).format(TIME_FORMATTER),
                    window.getEndTime().atZone(zone).format(TIME_FORMATTER),
                    queue == null ? null : queue.getId(),
                    queue == null ? null : queue.getQueuePosition(),
                    queue == null ? null : queue.getStatus(),
                    payment == null ? null : payment.getStatus().name(),
                    payment == null || payment.getMethod() == null ? null : payment.getMethod().name(),
                    payment == null || payment.getChannel() == null ? null : payment.getChannel().name(),
                    payment == null ? null : payment.getGatewayProvider(),
                    service.getPrice());
        }).toList();

        return ApiResponse.<List<HospitalDispatchItem>>builder()
                .result(items)
                .build();
    }
}
