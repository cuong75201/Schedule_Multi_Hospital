package com.carepath.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.contracts.IPlatformAdminService.PlatformAdmin;
import com.carepath.dto.request.AdminRegisterRequest;
import com.carepath.dto.response.ApiResponse;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.service.PlatformAdminService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/admin")
public class PlatformAdminController {
    private final PlatformAdminService adminService;

    @PostMapping("/")
    public ResponseEntity<ApiResponse<PlatformAdmin>> registerAdmin(
            @RequestBody @Valid AdminRegisterRequest request) {
        if (!request.getPassword().equals(request.getConfirmPassword())) {
            throw new AppException(ErrorCode.PASSWORD_CONFIRM_MISMATCHING);
        }

        PlatformAdmin admin = adminService.createAdmin(
            request.getUsername(), 
            request.getPassword(), 
            request.getFullName(), 
            request.getEmail()
        );

        ApiResponse<PlatformAdmin> body = ApiResponse.<PlatformAdmin>builder().result(admin).build();
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }
}
