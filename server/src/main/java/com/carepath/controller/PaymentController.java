package com.carepath.controller;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.contracts.IPaymentWalletService.OnlinePaymentIntent;
import com.carepath.contracts.IPaymentWalletService.Payment;
import com.carepath.dto.request.MockPaymentConfirmRequest;
import com.carepath.dto.response.ApiResponse;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class PaymentController {
    private final IPaymentWalletService paymentService;
    private final HospitalAccess hospitalAccess;

    @PostMapping("/appointments/{appointmentId}/payments/online")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<OnlinePaymentIntent> createOnlinePayment(@PathVariable("appointmentId") String appointmentId,
            @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        return ApiResponse.<OnlinePaymentIntent>builder()
                .result(paymentService.createOnlinePayment(appointmentId, accountId)).build();
    }

    @GetMapping("/appointments/{appointmentId}/payment")
    public ApiResponse<Payment> getPayment(@PathVariable("appointmentId") String appointmentId,
            @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        return ApiResponse.<Payment>builder()
                .result(paymentService.getPaymentForAccount(appointmentId, accountId)).build();
    }

    @PostMapping("/payments/{paymentId}/mock-confirm")
    public ApiResponse<Payment> mockConfirm(@PathVariable("paymentId") String paymentId,
            @Valid @RequestBody MockPaymentConfirmRequest request, @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        return ApiResponse.<Payment>builder()
                .result(paymentService.confirmMockPayment(paymentId, accountId, request.success())).build();
    }

    /** Công khai (không JWT) nhưng bắt buộc chữ ký HMAC trong header X-Signature. */
    @PostMapping("/payments/webhook")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void webhook(@RequestHeader(value = "X-Signature", required = false) String signature,
            @RequestBody String rawBody) {
        paymentService.handleGatewayWebhook(signature, rawBody);
    }

    @PostMapping("/hospitals/{hospitalId}/appointments/{appointmentId}/counter-payment")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Payment> counterPayment(@PathVariable("hospitalId") UUID hospitalId,
            @PathVariable("appointmentId") String appointmentId, @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        UUID staffId = hospitalAccess.requireAppointmentStaff(hospitalId, accountId).getId();
        return ApiResponse.<Payment>builder()
                .result(paymentService.createCounterPayment(hospitalId, appointmentId, staffId)).build();
    }
}
