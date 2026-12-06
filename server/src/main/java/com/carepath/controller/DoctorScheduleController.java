package com.carepath.controller;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.IDoctorSchedulingService;
import com.carepath.contracts.IDoctorSchedulingService.*;
import com.carepath.dto.response.ApiResponse;
import com.carepath.entities.enums.Shift;

import jakarta.annotation.Nullable;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@Validated
@RestController
@RequestMapping("/api")
public class DoctorScheduleController {
    private final IDoctorSchedulingService doctorSchedulingService;

    public DoctorScheduleController(IDoctorSchedulingService doctorSchedulingService) {
        this.doctorSchedulingService = doctorSchedulingService;
    }

    record CreateDoctorRequest(
        @NotBlank(message = "Họ tên bác sĩ không được để trống")
        @Size(max = 255, message = "Họ tên bác sĩ tối đa 255 ký tự")
        String fullName,

        @Nullable
        @Size(max = 255, message = "Số giấy phép tối đa 255 ký tự")
        String licenseNo,

        @Nullable
        @Size(max = 20, message = "Số điện thoại tối đa 20 ký tự")
        @Pattern(regexp = "(?:0|\\+84)[1-9][0-9]{8,9}", message = "Số điện thoại không hợp lệ")
        String phone,

        @Nullable
        @Email(message = "Email không đúng định dạng")
        @Size(max = 255, message = "Email tối đa 255 ký tự")
        String email) {}
    record AssignDoctorServicesRequest(
        @NotEmpty(message = "Danh sách dịch vụ không được để trống")
        List<@NotNull(message = "Mã dịch vụ không được để trống") UUID> serviceIds) {}
    record CreateDoctorScheduleRequest(
        @Nullable UUID departmentId,

        @NotNull(message = "Ngày làm việc không được để trống")
        ZonedDateTime scheduleDate,

        @NotNull(message = "Ca làm việc không được để trống")
        Shift shift,

        @NotNull(message = "Giờ bắt đầu không được để trống")
        ZonedDateTime startTime,

        @NotNull(message = "Giờ kết thúc không được để trống")
        ZonedDateTime endTime) {}
    record SetScheduleLeaveRequest(
        @NotBlank(message = "Lý do nghỉ không được để trống")
        String reason) {}

    @PreAuthorize("@hospitalAccess.hasAnyRole(authentication, 'ADMIN')")
    @PostMapping("/doctors")
    public ResponseEntity<ApiResponse<Doctor>> createDoctor(@Valid @RequestBody CreateDoctorRequest request) {
        Doctor doctor = doctorSchedulingService.createDoctor(
                request.fullName(),
                request.licenseNo(),
                request.phone(),
                request.email());

        ApiResponse<Doctor> body = ApiResponse.<Doctor>builder()
                .status_code(HttpStatus.CREATED.value())
                .message("Tạo bác sĩ thành công")
                .result(doctor)
                .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PreAuthorize("authentication.tokenAttributes['accountType'] == 'SUPERADMIN'")
    @PostMapping("/hospitals/{hospitalId}/doctors/{doctorId}")
    public ResponseEntity<ApiResponse<DoctorHospital>> attachDoctorToHospital(@PathVariable("hospitalId") UUID hospitalId, @PathVariable("doctorId") UUID doctorId) {
        DoctorHospital doctorHospital = doctorSchedulingService.attachDoctorToHospital(doctorId, hospitalId);

        ApiResponse<DoctorHospital> body = ApiResponse.<DoctorHospital>builder()
                .status_code(HttpStatus.CREATED.value())
                .message("Gắn bác sĩ vào bệnh viện thành công")
                .result(doctorHospital)
                .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PutMapping("/hospitals/{hospitalId}/doctors/{doctorId}/services")
    public ResponseEntity<ApiResponse<List<DoctorService>>> assignDoctorServices(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("doctorId") UUID doctorId,
            @Valid @RequestBody AssignDoctorServicesRequest request) {
        List<DoctorService> doctorServices = doctorSchedulingService.assignDoctorServices(
                doctorId,
                hospitalId,
                request.serviceIds());

        ApiResponse<List<DoctorService>> body = ApiResponse.<List<DoctorService>>builder()
                .status_code(HttpStatus.OK.value())
                .message("Phân công dịch vụ cho bác sĩ thành công")
                .result(doctorServices)
                .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PostMapping("/hospitals/{hospitalId}/doctors/{doctorId}/schedules")
    public ResponseEntity<ApiResponse<DoctorSchedule>> createDoctorSchedule(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("doctorId") UUID doctorId,
            @Valid @RequestBody CreateDoctorScheduleRequest request) {
        DoctorSchedule schedule = doctorSchedulingService.createDoctorSchedule(
                doctorId,
                hospitalId,
                request.departmentId(),
                request.scheduleDate(),
                request.shift(),
                request.startTime(),
                request.endTime());

        ApiResponse<DoctorSchedule> body = ApiResponse.<DoctorSchedule>builder()
                .status_code(HttpStatus.CREATED.value())
                .message("Tạo ca làm việc thành công")
                .result(schedule)
                .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN', 'STAFF')")
    @GetMapping("/hospitals/{hospitalId}/schedules")
    public ResponseEntity<ApiResponse<List<DoctorSchedule>>> getSchedulesByHospitalDate(
            @PathVariable("hospitalId") UUID hospitalId,
            @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) ZonedDateTime date) {
        List<DoctorSchedule> schedules = doctorSchedulingService.getSchedulesByHospitalDate(hospitalId, date);

        ApiResponse<List<DoctorSchedule>> body = ApiResponse.<List<DoctorSchedule>>builder()
                .status_code(HttpStatus.OK.value())
                .message("Danh sách ca làm việc của bệnh viện")
                .result(schedules)
                .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PatchMapping("/hospitals/{hospitalId}/schedules/{scheduleId}/leave")
    public ResponseEntity<ApiResponse<DoctorSchedule>> setScheduleLeave(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("scheduleId") UUID scheduleId,
            @Valid @RequestBody SetScheduleLeaveRequest request) {
        DoctorSchedule schedule = doctorSchedulingService.setScheduleLeave(scheduleId, request.reason());

        ApiResponse<DoctorSchedule> body = ApiResponse.<DoctorSchedule>builder()
                .status_code(HttpStatus.OK.value())
                .message("Đánh dấu ca làm việc nghỉ thành công")
                .result(schedule)
                .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PreAuthorize("@hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN', 'STAFF')")
    @GetMapping("/hospitals/{hospitalId}/doctors/{doctorId}/availability")
    public ResponseEntity<ApiResponse<Boolean>> isDoctorAvailableForService(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("doctorId") UUID doctorId,
            @RequestParam("serviceId") UUID serviceId,
            @RequestParam(value = "time", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) ZonedDateTime time) {
        boolean available = doctorSchedulingService.isDoctorAvailableForService(doctorId, hospitalId, serviceId);

        ApiResponse<Boolean> body = ApiResponse.<Boolean>builder()
                .status_code(HttpStatus.OK.value())
                .message("Kiểm tra khả dụng của bác sĩ thành công")
                .result(available)
                .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }
}
