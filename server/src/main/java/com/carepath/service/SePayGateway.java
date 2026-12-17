package com.carepath.service;

import java.util.Map;

import com.carepath.contracts.IPaymentGateway;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Objects;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service

public class SePayGateway implements IPaymentGateway {

    private static final String QR_BASE_URL = "https://vietqr.app/img";

    @Value("${app.sepay.bank-code:}")
    private String bankCode;

    @Value("${app.sepay.account-number:}")
    private String accountNumber;
    @Value("${app.sepay.api-key:}")
    private String apiKey;
    @Value("${app.sepay.return-url:}")
    private String returnUrl;


    @Override
    public PaymentProvider getProvider() {
        return PaymentProvider.SEPAY;
    }

    @Override
    public String getReturnUrl() {
        return returnUrl;
    }

    /**
     * Generate VietQR payment URL.
     */
    @Override
    public PaymentResponse createPayment(PaymentRequest request) {

        if (request == null) {
            throw new IllegalArgumentException("Payment request is required");
        }
        if (bankCode.isBlank() || accountNumber.isBlank()) {
            throw new IllegalStateException("SePay bank code and account number must be configured");
        }

        if (request.amount() <= 0) {
            throw new IllegalArgumentException("Amount must be greater than zero");
        }

        if (request.orderId() == null || request.orderId().isBlank()) {
            throw new IllegalArgumentException("Order ID is required");
        }

        // Use orderInfo as transfer description.
        // Fallback to orderId if orderInfo is empty.
        String description = request.orderInfo() == null
                || request.orderInfo().isBlank()
                        ? request.orderId()
                        : request.orderInfo();

        String qrCodeUrl = QR_BASE_URL
                + "?acc=" + encode(accountNumber)
                + "&bank=" + encode(bankCode)
                + "&amount=" + request.amount()
                + "&des=" + encode(description);

        return new PaymentResponse(
                PaymentProvider.SEPAY,
                null,
                null,
                qrCodeUrl,
                true,
                "QR payment created successfully");
    }

    /**
     * Verify SePay webhook.
     *
     * Expected header:
     * Authorization: Apikey YOUR_API_KEY
     */
    @Override
    public CallbackResult verifyCallback(
            Map<String, String> headers,
            Map<String, Object> payload) {

        if (!verifyApiKey(headers)) {
            throw new SecurityException("Invalid SePay API Key");
        }

        if (payload == null || payload.isEmpty()) {
            throw new IllegalArgumentException("Webhook payload is empty");
        }

        // SePay transaction ID
        String transactionId = getString(payload, "id");

        // Payment code configured in SePay
        String orderId = getString(payload, "code");
        String content = getString(payload, "content");
        if (content != null) {
            // The merchant transaction token is embedded in the QR transfer description.
            java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("SEPAY[0-9a-fA-F]{32}").matcher(content);
            if (matcher.find()) orderId = matcher.group();
        }

        // Transaction amount
        BigDecimal amount = getAmount(payload, "transferAmount");

        // Transaction direction: in / out
        String transferType = getString(payload, "transferType");

        boolean isSuccess = orderId != null && transactionId != null && "in".equalsIgnoreCase(transferType)
                && amount != null
                && amount.compareTo(BigDecimal.ZERO) > 0;

        return CallbackResult.builder()
                .orderId(orderId)
                .transactionId(transactionId)
                .amount(amount)
                .isSuccess(isSuccess)
                .rawResponse(payload.toString())
                .build();
    }

    /**
     * Verify SePay API Key using constant-time comparison.
     */
    private boolean verifyApiKey(Map<String, String> headers) {

        if (headers == null || headers.isEmpty()) {
            return false;
        }

        String authorization = headers.entrySet()
                .stream()
                .filter(entry -> "Authorization".equalsIgnoreCase(entry.getKey()))
                .map(Map.Entry::getValue)
                .findFirst()
                .orElse(null);

        if (authorization == null) {
            return false;
        }

        String prefix = "Apikey ";

        if (!authorization.regionMatches(
                true, 0, prefix, 0, prefix.length())) {
            return false;
        }

        String receivedKey = authorization.substring(prefix.length()).trim();

        if (receivedKey.isEmpty() || apiKey.isBlank()) {
            return false;
        }

        return MessageDigest.isEqual(
                apiKey.getBytes(StandardCharsets.UTF_8),
                receivedKey.getBytes(StandardCharsets.UTF_8));
    }

    SePayGateway configure(String bank, String account, String key) {
        this.bankCode = bank;
        this.accountNumber = account;
        this.apiKey = key;
        return this;
    }

    private String getString(
            Map<String, Object> payload,
            String key) {
        Object value = payload.get(key);

        return value == null ? null : value.toString();
    }

    private BigDecimal getAmount(
            Map<String, Object> payload,
            String key) {
        Object value = payload.get(key);

        if (value == null) {
            return null;
        }

        try {
            return new BigDecimal(value.toString());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(
                    "Invalid transaction amount: " + value, e);
        }
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
