package com.carepath.contracts;

import java.math.BigDecimal;
import java.util.Map;

import lombok.Builder;

public interface IPaymentGateway {
    public enum PaymentProvider {
        MOMO,
        SEPAY,
        VNPAY
    }

    public record PaymentRequest(
            String orderId,
            long amount,
            String orderInfo,
            String ipAddress,
            String returnUrl,
            Integer expireMinutes) {
    }

    public record PaymentResponse(
            PaymentProvider provider,
            String transactionId,
            String paymentUrl, // Used by MoMo & VNPay for redirects
            String qrCodeUrl, // Used by SePay (VietQR) or MoMo
            boolean isSuccess,
            String message) {
    }

    @Builder
    public record CallbackResult(
            String orderId,
            String transactionId,
            BigDecimal amount,
            boolean isSuccess,
            String rawResponse) {
    }
    

    /**
     * Identifies which gateway this implementation handles.
     */
    PaymentProvider getProvider();

    String getReturnUrl();

    /**
     * Generates a redirect URL (VNPay/MoMo) or a VietQR link (SePay).
     */
    PaymentResponse createPayment(PaymentRequest request);

    /**
     * Validates signatures/API keys and parses the IPN (MoMo/VNPay) or Webhook (SePay).
     * 
     * @param headers HTTP headers (crucial for SePay API Key/Bearer verification)
     * @param params  Query parameters (VNPay) or JSON body mapped to Map (MoMo/SePay)
     */
    CallbackResult verifyCallback(Map<String, String> headers, Map<String, Object> payload);

    /**
     * Optional: Actively checks transaction status with the provider's API.
     */
    default CallbackResult queryTransaction(String orderId, String transactionId) {
        throw new UnsupportedOperationException("Query not supported by " + getProvider());
    }

}
