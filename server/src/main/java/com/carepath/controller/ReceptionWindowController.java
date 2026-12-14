package com.carepath.controller;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.IReceptionCapacityService.EffectiveCapacity;
import com.carepath.contracts.IReceptionCapacityService.ReceptionWindow;
import com.carepath.dto.response.ApiResponse;
import com.carepath.entities.enums.WindowStatus;
import com.carepath.service.ReceptionCapacityService;

import jakarta.annotation.Nullable;
import jakarta.validation.Valid;
import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;

@Validated
@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class ReceptionWindowController {
    private final ReceptionCapacityService capacityService;

    public record CreateReceptionWindowRequest(
            @NotNull(message = "Dịch vụ không được để trống") UUID serviceId,
            @Nullable UUID departmentId,
            @Nullable UUID doctorId,
            @Nullable UUID scheduleId,
            @NotNull(message = "Ngày tiếp nhận không được để trống")
            @FutureOrPresent(message = "Ngày tiếp nhận không được ở trong quá khứ") LocalDate windowDate,
            @NotNull(message = "Giờ bắt đầu không được để trống") LocalTime startTime,
            @NotNull(message = "Giờ kết thúc không được để trống") LocalTime endTime,
            @NotNull(message = "Sức chứa không được để trống")
            @Min(value = 1, message = "Sức chứa phải lớn hơn hoặc bằng 1") Integer capacity,
            @Nullable
            @Min(value = 0, message = "Giới hạn đặt vượt phải lớn hơn hoặc bằng 0") Integer overbookingLimit) {
    }

    public record UpdateWindowStatusRequest(
            @NotNull(message = "Trạng thái không được để trống") WindowStatus status) {
    }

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

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN', 'STAFF')")
    @GetMapping("/hospitals/{hospitalId}/reception-windows")
    public ApiResponse<List<ReceptionWindow>> listHospitalWindows(
            @PathVariable("hospitalId") UUID hospitalId,
            @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ApiResponse.<List<ReceptionWindow>>builder()
                .message("Danh sách khung giờ tiếp nhận")
                .result(capacityService.listHospitalWindows(hospitalId, date))
                .build();
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PostMapping("/hospitals/{hospitalId}/reception-windows")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ReceptionWindow> createReceptionWindow(
            @PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody CreateReceptionWindowRequest request) {
        ReceptionWindow created = capacityService.createReceptionWindow(
                hospitalId,
                request.serviceId(),
                request.departmentId(),
                request.doctorId(),
                request.scheduleId(),
                request.windowDate(),
                request.startTime(),
                request.endTime(),
                request.capacity(),
                request.overbookingLimit());
        return ApiResponse.<ReceptionWindow>builder()
                .status_code(HttpStatus.CREATED.value())
                .message("Tạo khung giờ tiếp nhận thành công")
                .result(created)
                .build();
    }

    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#p0, authentication, 'ADMIN')")
    @PatchMapping("/hospitals/{hospitalId}/reception-windows/{windowId}/status")
    public ApiResponse<ReceptionWindow> updateWindowStatus(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("windowId") UUID windowId,
            @Valid @RequestBody UpdateWindowStatusRequest request) {
        ReceptionWindow updated = capacityService.updateWindowStatus(hospitalId, windowId, request.status());
        return ApiResponse.<ReceptionWindow>builder()
                .message("Cập nhật trạng thái khung giờ thành công")
                .result(updated)
                .build();
    }
}
