package com.carepath.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.contracts.IPatientAccountService.UserAccount;
import com.carepath.dto.request.GoogleLoginRequest;
import com.carepath.dto.request.LoginRequest;
import com.carepath.dto.request.VerifyEmailOtpRequest;
import com.carepath.dto.response.AboutMeResponse;
import com.carepath.dto.response.ApiResponse;
import com.carepath.dto.response.LoginResponse;
import com.carepath.service.AuthService;
import com.carepath.service.PatientAccountService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService authService;
    private final PatientAccountService patientAccountService;

    @PostMapping("/login")
    public ApiResponse<LoginResponse> loginAccount(@Valid @RequestBody LoginRequest request) {
        LoginResponse res = this.authService.authenticate(request);
        return ApiResponse.<LoginResponse>builder().result(res).build();
    }

    @PostMapping("/login-admin")
    public ApiResponse<LoginResponse> loginAdminAccount(@Valid @RequestBody LoginRequest request) {
        LoginResponse res = this.authService.adminAuthenticate(request);
        return ApiResponse.<LoginResponse>builder().result(res).build();
    }

    @GetMapping("/me")
    public ApiResponse<AboutMeResponse> AboutMe(@AuthenticationPrincipal Jwt jwt) {
        return ApiResponse.<AboutMeResponse>builder().result(authService.aboutMe(jwt)).build();
    }

    @PostMapping("/me/send-otp")
    public ResponseEntity<Void> sendOtp(@AuthenticationPrincipal Jwt jwt) {
        if (!patientAccountService.sendOtp(CurrentUser.requireUserAccountId(jwt))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).build();
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/me/verify-otp")
    public ApiResponse<UserAccount> verifyOtp(@Valid @RequestBody VerifyEmailOtpRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        String accountId = CurrentUser.requireUserAccountId(jwt).toString();
        UserAccount result = patientAccountService.verifyAccountbyEmailOtp(accountId, request.otp());
        return ApiResponse.<UserAccount>builder().result(result).build();
    }

    @PostMapping("/google")
    public ApiResponse<LoginResponse> loginWithGoogle(@Valid @RequestBody GoogleLoginRequest request) {
        LoginResponse res = this.authService.authenticateWithGoogle(request.idToken());
        return ApiResponse.<LoginResponse>builder().result(res).build();
    }
}
