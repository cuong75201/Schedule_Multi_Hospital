package com.carepath.controller;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.contracts.IPaymentWalletService.WalletTransaction;
import com.carepath.contracts.IPlatformAdminService.AdminAccount;
import com.carepath.contracts.IPlatformAdminService.HospitalSummary;
import com.carepath.contracts.IPlatformAdminService.HospitalWallet;
import com.carepath.contracts.IPlatformAdminService.PlatformAdmin;
import com.carepath.contracts.IPlatformAdminService.PlatformStats;
import com.carepath.contracts.IPlatformAdminService.UserPage;
import com.carepath.contracts.IPlatformAdminService.UserRow;
import com.carepath.dto.request.AdminRegisterRequest;
import com.carepath.dto.response.ApiResponse;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.service.PlatformAdminService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/admin")
public class PlatformAdminController {
    private final PlatformAdminService adminService;
    private final IPaymentWalletService paymentService;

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

    @GetMapping("/hospitals")
    public ApiResponse<List<HospitalSummary>> hospitals() {
        return ApiResponse.<List<HospitalSummary>>builder().result(adminService.listHospitals()).build();
    }

    @GetMapping("/wallets")
    public ApiResponse<List<HospitalWallet>> wallets() {
        return ApiResponse.<List<HospitalWallet>>builder().result(adminService.viewAllWallets()).build();
    }

    @GetMapping("/wallets/{hospitalId}/transactions")
    public ApiResponse<List<WalletTransaction>> transactions(@PathVariable("hospitalId") UUID hospitalId,
            @RequestParam(value = "type", required = false) String type,
            @RequestParam(value = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) ZonedDateTime from,
            @RequestParam(value = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) ZonedDateTime to) {
        return ApiResponse.<List<WalletTransaction>>builder()
                .result(paymentService.listTransactions(hospitalId, type, from, to)).build();
    }

    @GetMapping("/stats")
    public ApiResponse<PlatformStats> stats() {
        return ApiResponse.<PlatformStats>builder().result(adminService.getStats()).build();
    }

    public record StatusRequest(@NotBlank String status) {
    }

    @GetMapping("/admins")
    public ApiResponse<List<AdminAccount>> admins() {
        return ApiResponse.<List<AdminAccount>>builder().result(adminService.listAdmins()).build();
    }

    @PatchMapping("/admins/{adminId}/status")
    public ApiResponse<AdminAccount> setAdminStatus(@PathVariable("adminId") UUID adminId,
            @RequestBody @Valid StatusRequest request, @AuthenticationPrincipal Jwt jwt) {
        UUID actorId = CurrentUser.requireSuperAdminAccountId(jwt);
        return ApiResponse.<AdminAccount>builder()
                .result(adminService.setAdminStatus(adminId, request.status(), actorId)).build();
    }

    @GetMapping("/users")
    public ApiResponse<UserPage> users(@RequestParam(value = "q", required = false) String q,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size) {
        return ApiResponse.<UserPage>builder().result(adminService.listUsers(q, page, size)).build();
    }

    @PatchMapping("/users/{accountId}/status")
    public ApiResponse<UserRow> setUserStatus(@PathVariable("accountId") UUID accountId,
            @RequestBody @Valid StatusRequest request) {
        return ApiResponse.<UserRow>builder().result(adminService.setUserStatus(accountId, request.status())).build();
    }
}
