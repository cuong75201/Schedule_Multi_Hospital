package com.carepath.controller;

import java.util.List;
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
import com.carepath.dto.response.ApiResponse;
import com.carepath.service.HospitalStaffService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/hospitals/{hospitalId}/staff")
public class HospitalStaffController {
    private final HospitalStaffService staffService;

    @PostMapping
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ResponseEntity<ApiResponse<HospitalStaff>> addStaff(
            @PathVariable("hospitalId") UUID hospitalId,
            @Valid @RequestBody AddHospitalStaffRequest request) {
        HospitalStaff created = staffService.addStaff(
                hospitalId.toString(),
                request.fullName(),
                request.role(),
                request.userAccountId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.<HospitalStaff>builder().result(created).build());
    }

    @PatchMapping("/{staffId}/deactivate")
    @PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ApiResponse<Void> deactivateStaff(
            @PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("staffId") UUID staffId) {
        staffService.deactivateStaff(hospitalId, staffId.toString());
        return ApiResponse.<Void>builder().message("Đã ngừng kích hoạt nhân sự").build();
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
