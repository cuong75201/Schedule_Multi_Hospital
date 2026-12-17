package com.carepath.controller;

import com.carepath.configuration.CurrentUser;
import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.contracts.IPaymentWalletService.OnlinePaymentIntent;
import com.carepath.contracts.IPaymentWalletService.Payment;
import com.carepath.contracts.IPaymentWalletService.PaymentGatewayResponse;
import com.carepath.dto.request.MockPaymentConfirmRequest;
import com.carepath.dto.response.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api")
public class PaymentController {

    private final IPaymentWalletService paymentService;
    private final HospitalAccess hospitalAccess;

    @PostMapping("/appointments/{appointmentId}/payments/online")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<OnlinePaymentIntent> createOnlinePayment(
        @PathVariable("appointmentId") String appointmentId,
        @RequestParam(
            value = "provider",
            required = false,
            defaultValue = "VNPAY"
        ) String provider,
        @AuthenticationPrincipal Jwt jwt,
        HttpServletRequest request
    ) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        return ApiResponse.<OnlinePaymentIntent>builder()
            .result(
                paymentService.createOnlinePayment(
                    appointmentId,
                    accountId,
                    provider,
                    clientIp(request)
                )
            )
            .build();
    }

    /**
     * IPv6 loopback viết ở dạng VNPay không nhận; còn lại dùng địa chỉ kết nối trực
     * tiếp.
     */
    private static String clientIp(HttpServletRequest request) {
        String ip = request.getRemoteAddr();
        return ip == null || ip.contains(":") ? "127.0.0.1" : ip;
    }

    @PostMapping("/payments/{provider}/callback")
    public ApiResponse<PaymentGatewayResponse> handleCallback(
        @PathVariable("provider") String provider,
        @RequestParam Map<String, String> params
    ) {
        return ApiResponse.<PaymentGatewayResponse>builder()
            .result(
                paymentService.handlePaymentGatewayCallback(provider, params)
            )
            .build();
    }

    @PostMapping("/payments/{provider}/webhook")
    public Map<String, Boolean> handleWebhook(
        @PathVariable("provider") String provider,
        @RequestHeader Map<String, String> headers,
        @RequestBody Map<String, Object> payload
    ) {
        paymentService.handlePaymentGatewayWebhook(provider, headers, payload);
        // SePay retries unless the response body explicitly acknowledges receipt.
        return Map.of("success", true);
    }

    @GetMapping("/payments/vnpay/callback")
    public Map<String, String> handleVnpayIpn(
        @RequestParam Map<String, String> params
    ) {
        PaymentGatewayResponse result =
            paymentService.handlePaymentGatewayCallback("VNPAY", params);
        return Map.of(
            "RspCode",
            result.code().getCode(),
            "Message",
            result.message()
        );
    }

    @GetMapping("/appointments/{appointmentId}/payment")
    public ApiResponse<Payment> getPayment(
        @PathVariable("appointmentId") String appointmentId,
        @AuthenticationPrincipal Jwt jwt
    ) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        return ApiResponse.<Payment>builder()
            .result(
                paymentService.getPaymentForAccount(appointmentId, accountId)
            )
            .build();
    }

    @PostMapping(
        "/hospitals/{hospitalId}/appointments/{appointmentId}/counter-payment"
    )
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Payment> counterPayment(
        @PathVariable("hospitalId") UUID hospitalId,
        @PathVariable("appointmentId") String appointmentId,
        @AuthenticationPrincipal Jwt jwt
    ) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        UUID staffId = hospitalAccess
            .requireAppointmentStaff(hospitalId, accountId)
            .getId();
        return ApiResponse.<Payment>builder()
            .result(
                paymentService.createCounterPayment(
                    hospitalId,
                    appointmentId,
                    staffId
                )
            )
            .build();
    }
}
