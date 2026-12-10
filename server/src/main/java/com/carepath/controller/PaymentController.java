package com.carepath.controller;

import java.util.Map;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.contracts.IPaymentWalletService.OnlinePaymentIntent;
import com.carepath.contracts.IPaymentWalletService.Payment;
import com.carepath.contracts.IPaymentWalletService.VnpayResult;
import com.carepath.dto.request.MockPaymentConfirmRequest;
import com.carepath.dto.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;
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
            @RequestParam(value = "provider", required = false) String provider,
            @AuthenticationPrincipal Jwt jwt, HttpServletRequest request) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        return ApiResponse.<OnlinePaymentIntent>builder()
                .result(paymentService.createOnlinePayment(appointmentId, accountId, provider, clientIp(request)))
                .build();
    }

    /** IPv6 loopback viết ở dạng VNPay không nhận; còn lại dùng địa chỉ kết nối trực tiếp. */
    private static String clientIp(HttpServletRequest request) {
        String ip = request.getRemoteAddr();
        return ip == null || ip.contains(":") ? "127.0.0.1" : ip;
    }

    /** VNPay gọi server-to-server (GET) sau khi giao dịch kết thúc; phản hồi theo định dạng IPN của VNPay. */
    @GetMapping("/payments/vnpay/ipn")
    public Map<String, String> vnpayIpn(@RequestParam Map<String, String> params) {
        VnpayResult result = paymentService.handleVnpayCallback(params);
        return Map.of("RspCode", result.rspCode(), "Message", result.message());
    }

    /**
     * Trang trả về của frontend chuyển tham số VNPay lên đây. Công khai, nhưng chỉ chấp nhận khi chữ ký hợp lệ,
     * nên không cần JWT; cùng logic idempotent với IPN (cục bộ không có IPN vì VNPay không gọi được localhost).
     */
    @PostMapping("/payments/vnpay/return")
    public ApiResponse<VnpayResult> vnpayReturn(@RequestBody Map<String, String> params) {
        return ApiResponse.<VnpayResult>builder().result(paymentService.handleVnpayCallback(params)).build();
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
