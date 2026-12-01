package com.carepath.controller;

import java.time.ZonedDateTime;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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

@RestController
@RequestMapping("/api")
public class DoctorScheduleController {
    private final IDoctorSchedulingService doctorSchedulingService;

    public DoctorScheduleController(IDoctorSchedulingService doctorSchedulingService) {
        this.doctorSchedulingService = doctorSchedulingService;
    }

    record CreateDoctorRequest(String fullName, @Nullable String licenseNo, @Nullable String phone, @Nullable String email) {}
    record AssignDoctorServicesRequest(List<String> serviceIds) {}
    record CreateDoctorScheduleRequest(@Nullable String departmentId, ZonedDateTime scheduleDate, Shift shift, ZonedDateTime startTime, ZonedDateTime endTime) {}
    record SetScheduleLeaveRequest(String reason) {}

    @PostMapping("/doctors")
    public ResponseEntity<ApiResponse<Doctor>> createDoctor(@RequestBody CreateDoctorRequest request) {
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

    @PostMapping("/hospitals/{hospitalId}/doctors/{doctorId}")
    public ResponseEntity<ApiResponse<DoctorHospital>> attachDoctorToHospital(@PathVariable("hospitalId") String hospitalId, @PathVariable("doctorId") String doctorId) {
        DoctorHospital doctorHospital = doctorSchedulingService.attachDoctorToHospital(doctorId, hospitalId);

        ApiResponse<DoctorHospital> body = ApiResponse.<DoctorHospital>builder()
                .status_code(HttpStatus.CREATED.value())
                .message("Gắn bác sĩ vào bệnh viện thành công")
                .result(doctorHospital)
                .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PutMapping("/hospitals/{hospitalId}/doctors/{doctorId}/services")
    public ResponseEntity<ApiResponse<List<DoctorService>>> assignDoctorServices(
            @PathVariable("hospitalId") String hospitalId,
            @PathVariable("doctorId") String doctorId,
            @RequestBody AssignDoctorServicesRequest request) {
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

    @PostMapping("/hospitals/{hospitalId}/doctors/{doctorId}/schedules")
    public ResponseEntity<ApiResponse<DoctorSchedule>> createDoctorSchedule(
            @PathVariable("hospitalId") String hospitalId,
            @PathVariable("doctorId") String doctorId,
            @RequestBody CreateDoctorScheduleRequest request) {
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

    @GetMapping("/hospitals/{hospitalId}/schedules")
    public ResponseEntity<ApiResponse<List<DoctorSchedule>>> getSchedulesByHospitalDate(
            @PathVariable("hospitalId") String hospitalId,
            @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) ZonedDateTime date) {
        List<DoctorSchedule> schedules = doctorSchedulingService.getSchedulesByHospitalDate(hospitalId, date);

        ApiResponse<List<DoctorSchedule>> body = ApiResponse.<List<DoctorSchedule>>builder()
                .status_code(HttpStatus.OK.value())
                .message("Danh sách ca làm việc của bệnh viện")
                .result(schedules)
                .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @PatchMapping("/hospitals/{hospitalId}/schedules/{scheduleId}/leave")
    public ResponseEntity<ApiResponse<DoctorSchedule>> setScheduleLeave(
            @PathVariable("hospitalId") String hospitalId,
            @PathVariable("scheduleId") String scheduleId,
            @RequestBody SetScheduleLeaveRequest request) {
        DoctorSchedule schedule = doctorSchedulingService.setScheduleLeave(scheduleId, request.reason());

        ApiResponse<DoctorSchedule> body = ApiResponse.<DoctorSchedule>builder()
                .status_code(HttpStatus.OK.value())
                .message("Đánh dấu ca làm việc nghỉ thành công")
                .result(schedule)
                .build();

        return ResponseEntity.status(HttpStatus.OK).body(body);
    }

    @GetMapping("/hospitals/{hospitalId}/doctors/{doctorId}/availability")
    public ResponseEntity<ApiResponse<Boolean>> isDoctorAvailableForService(
            @PathVariable("hospitalId") String hospitalId,
            @PathVariable("doctorId") String doctorId,
            @RequestParam("serviceId") String serviceId,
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
