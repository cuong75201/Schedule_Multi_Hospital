package com.carepath.controller;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.contracts.IPatientAccountService.UserAccount;
import com.carepath.dto.request.PatientInfoRequest;
import com.carepath.dto.request.RegisterRequest;
import com.carepath.dto.response.ApiResponse;
import com.carepath.dto.response.RegisterResponse;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.service.AccountService;
import com.carepath.service.PatientAccountService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RequiredArgsConstructor
@RestController
@RequestMapping("/api/users")
public class AccountController {
    private final AccountService userService;
    private final PatientAccountService patientAccountService;

    @PostMapping
    public ResponseEntity<ApiResponse<RegisterResponse>> registerAccount(
            @RequestBody @Valid RegisterRequest request) {

        if (!request.getPassword().equals(request.getConfirmPassword())) {
            throw new AppException(ErrorCode.PASSWORD_CONFIRM_MISMATCHING);
        }

        RegisterResponse result = userService.createUser(request);

        ApiResponse<RegisterResponse> body = ApiResponse.<RegisterResponse>builder()
                .result(result)
                .build();

        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }
    @PatchMapping("/me")
    public ApiResponse<UserAccount> updateUserAccount(@Valid @RequestBody PatientInfoRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        boolean isGoogleAuth = "GOOGLE".equals(jwt.getClaimAsString("authProvider"));
        UserAccount result = patientAccountService.updateUserAccount(
                request.getPhone(), request.getEmail(), request.getGender(), request.getDateOfBirth(), accountId, isGoogleAuth);
        return ApiResponse.<UserAccount>builder().result(result).build();
    }

}
