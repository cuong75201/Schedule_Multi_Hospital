package com.carepath.controller;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.IHospitalStaffService.HospitalStaff;
import com.carepath.dto.request.AddHospitalStaffRequest;
import com.carepath.dto.request.RegisterRequest;
import com.carepath.dto.response.ApiResponse;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.service.HospitalStaffService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/hospitals/{hospitalId}/staff")
public class HospitalStaffController {
    private final HospitalStaffService staffService;

    record UpdateStaffRequest(
            @NotBlank(message = "Họ tên nhân sự không được để trống")
            @Size(max = 255, message = "Họ tên tối đa 255 ký tự")
            String fullName) {
    }

    @PostMapping
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ResponseEntity<ApiResponse<HospitalStaff>> addStaff(
            @PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody AddHospitalStaffRequest request) {
        HospitalStaff created = staffService.addStaff(
                hospitalId.toString(),
                request.fullName(),
                request.userAccountId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<HospitalStaff>builder().result(created).build());
    }

    @PostMapping("/accounts")
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ResponseEntity<ApiResponse<HospitalStaff>> createStaffAccount(
            @PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody RegisterRequest request) {
        if (!Objects.equals(request.getPassword(), request.getConfirmPassword())) {
            throw new AppException(ErrorCode.PASSWORD_CONFIRM_MISMATCHING);
        }
        HospitalStaff created = staffService.createStaffAccount(hospitalId.toString(), request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<HospitalStaff>builder().result(created).build());
    }

    @PatchMapping("/{staffId}")
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ApiResponse<HospitalStaff> updateStaff(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("staffId") UUID staffId,
            @Valid @RequestBody UpdateStaffRequest request) {
        return ApiResponse.<HospitalStaff>builder()
                .message("Cập nhật nhân sự thành công")
                .result(staffService.updateStaff(
                        hospitalId.toString(),
                        staffId.toString(),
                        request.fullName()))
                .build();
    }

    @PatchMapping("/{staffId}/deactivate")
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ApiResponse<Void> deactivateStaff(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("staffId") UUID staffId) {
        staffService.deactivateStaff(hospitalId, staffId.toString());
        return ApiResponse.<Void>builder().message("Đã ngừng kích hoạt nhân sự").build();
    }

    @PatchMapping("/{staffId}/activate")
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ApiResponse<Void> activateStaff(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("staffId") UUID staffId) {
        staffService.activateStaff(hospitalId, staffId.toString());
        return ApiResponse.<Void>builder().message("Đã khôi phục nhân sự").build();
    }

    @GetMapping
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ApiResponse<List<HospitalStaff>> listStaffByRole(
            @PathVariable("hospitalId") UUID hospitalId,
            @RequestParam("role") String role) {
        return ApiResponse.<List<HospitalStaff>>builder()
                .result(staffService.listStaffByRole(hospitalId.toString(), role))
                .build();
    }
}
