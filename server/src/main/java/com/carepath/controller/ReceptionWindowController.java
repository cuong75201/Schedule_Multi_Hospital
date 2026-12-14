package com.carepath.controller;

import java.time.LocalDate;
import java.time.LocalTime;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.IReceptionCapacityService;
import com.carepath.contracts.IReceptionCapacityService.EffectiveCapacity;
import com.carepath.contracts.IReceptionCapacityService.HospitalReceptionWindow;
import com.carepath.contracts.IReceptionCapacityService.ReceptionWindow;
import com.carepath.contracts.IReceptionCapacityService.ReceptionWindowDraft;
import com.carepath.dto.response.ApiResponse;

import jakarta.annotation.Nullable;
import jakarta.validation.Valid;
import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;

@Validated
@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class ReceptionWindowController {
    private final IReceptionCapacityService capacityService;

    public record CreateReceptionWindowRequest(
            @NotNull(message = "Dịch vụ không được để trống")
            UUID serviceId,

            @Nullable
            UUID scheduleId,

            @NotNull(message = "Ngày tiếp nhận không được để trống")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate windowDate,

            @NotNull(message = "Giờ bắt đầu không được để trống")
            LocalTime startTime,

            @NotNull(message = "Giờ kết thúc không được để trống")
            LocalTime endTime,

            @Min(value = 1, message = "Sức chứa tối thiểu là 1")
            int capacity,

            @Nullable
            @Min(value = 0, message = "Giới hạn đặt vượt không được âm")
            Integer overbookingLimit) {}

    public record BatchCreateReceptionWindowsRequest(
            @NotNull(message = "Ca trực bác sĩ không được để trống")
            UUID scheduleId,

            @NotNull(message = "Dịch vụ không được để trống")
            UUID serviceId,

            @Min(value = 5, message = "Thời lượng mỗi khung tối thiểu 5 phút")
            @Max(value = 480, message = "Thời lượng mỗi khung tối đa 480 phút")
            int slotDurationMin,

            @Min(value = 1, message = "Sức chứa mỗi khung tối thiểu là 1")
            int capacityPerSlot,

            @Nullable
            @Min(value = 0, message = "Giới hạn đặt vượt không được âm")
            Integer overbookingLimitPerSlot) {}

    public record UpdateWindowCapacityRequest(
            @Min(value = 1, message = "Sức chứa tối thiểu là 1")
            int capacity,

            @Min(value = 0, message = "Giới hạn đặt vượt không được âm")
            int overbookingLimit) {}

    public record CloseWindowRequest(
            @NotBlank(message = "Lý do đóng khung tiếp nhận không được để trống")
            @Size(max = 255, message = "Lý do đóng khung tối đa 255 ký tự")
            String reason) {}

    @GetMapping("/reception-windows/{windowId}/available-capacity")
    public ApiResponse<EffectiveCapacity> getAvailableCapacity(@PathVariable("windowId") UUID windowId) {
        return ApiResponse.<EffectiveCapacity>builder()
                .result(capacityService.getAvailableCapacity(windowId))
                .build();
    }

    @GetMapping("/reception-windows/hospitals/{hospitalId}/services/{serviceId}/reception-windows")
    public ApiResponse<List<ReceptionWindow>> listOpenWindows(@PathVariable("hospitalId") String hospitalId,
            @PathVariable("serviceId") String serviceId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @FutureOrPresent(message = "Ngày khám không được ở trong quá khứ") LocalDate date) {
        List<ReceptionWindow> windows = capacityService.listOpenWindows(hospitalId, serviceId, date);
        return ApiResponse.<List<ReceptionWindow>>builder()
                .result(windows).build();
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'STAFF', 'ADMIN')")
    @GetMapping("/hospitals/{hospitalId}/reception-windows")
    public ApiResponse<List<HospitalReceptionWindow>> listHospitalWindows(
            @PathVariable("hospitalId") UUID hospitalId,
            @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(value = "serviceId", required = false) UUID serviceId) {
        return ApiResponse.<List<HospitalReceptionWindow>>builder()
                .message("Danh sách khung tiếp nhận của bệnh viện")
                .result(capacityService.listHospitalWindows(hospitalId, date, serviceId))
                .build();
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    @GetMapping("/hospitals/{hospitalId}/reception-windows/draft")
    public ApiResponse<ReceptionWindowDraft> generateDraftFromSchedule(
            @PathVariable("hospitalId") UUID hospitalId,
            @RequestParam("scheduleId") UUID scheduleId,
            @RequestParam("serviceId") UUID serviceId) {
        return ApiResponse.<ReceptionWindowDraft>builder()
                .message("Gợi ý thông tin khung tiếp nhận từ ca trực")
                .result(capacityService.generateReceptionWindows(hospitalId, scheduleId, serviceId))
                .build();
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    @PostMapping("/hospitals/{hospitalId}/reception-windows")
    public ResponseEntity<ApiResponse<HospitalReceptionWindow>> createHospitalWindow(
            @PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody CreateReceptionWindowRequest request) {
        HospitalReceptionWindow created = capacityService.createHospitalWindow(
                hospitalId,
                request.serviceId(),
                request.scheduleId(),
                request.windowDate(),
                request.startTime(),
                request.endTime(),
                request.capacity(),
                request.overbookingLimit());

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<HospitalReceptionWindow>builder()
                        .status_code(HttpStatus.CREATED.value())
                        .message("Tạo khung tiếp nhận thành công")
                        .result(created)
                        .build());
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    @PostMapping("/hospitals/{hospitalId}/reception-windows/batch")
    public ResponseEntity<ApiResponse<List<HospitalReceptionWindow>>> generateBatchWindowsFromSchedule(
            @PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody BatchCreateReceptionWindowsRequest request) {
        List<HospitalReceptionWindow> created = capacityService.generateBatchWindowsFromSchedule(
                hospitalId,
                request.scheduleId(),
                request.serviceId(),
                request.slotDurationMin(),
                request.capacityPerSlot(),
                request.overbookingLimitPerSlot());

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<List<HospitalReceptionWindow>>builder()
                        .status_code(HttpStatus.CREATED.value())
                        .message("Đã tạo hàng loạt khung tiếp nhận từ ca trực")
                        .result(created)
                        .build());
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    @PatchMapping("/hospitals/{hospitalId}/reception-windows/{windowId}/capacity")
    public ApiResponse<HospitalReceptionWindow> updateWindowCapacity(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("windowId") UUID windowId,
            @Valid @RequestBody UpdateWindowCapacityRequest request) {
        return ApiResponse.<HospitalReceptionWindow>builder()
                .message("Cập nhật sức chứa khung tiếp nhận thành công")
                .result(capacityService.updateHospitalWindowCapacity(
                        hospitalId, windowId, request.capacity(), request.overbookingLimit()))
                .build();
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    @PatchMapping("/hospitals/{hospitalId}/reception-windows/{windowId}/close")
    public ApiResponse<HospitalReceptionWindow> closeWindow(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("windowId") UUID windowId,
            @Valid @RequestBody CloseWindowRequest request) {
        return ApiResponse.<HospitalReceptionWindow>builder()
                .message("Đã đóng khung tiếp nhận")
                .result(capacityService.closeHospitalWindow(hospitalId, windowId, request.reason()))
                .build();
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    @PatchMapping("/hospitals/{hospitalId}/reception-windows/{windowId}/reopen")
    public ApiResponse<HospitalReceptionWindow> reopenWindow(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("windowId") UUID windowId) {
        return ApiResponse.<HospitalReceptionWindow>builder()
                .message("Đã mở lại khung tiếp nhận")
                .result(capacityService.reopenHospitalWindow(hospitalId, windowId))
                .build();
    }
}
