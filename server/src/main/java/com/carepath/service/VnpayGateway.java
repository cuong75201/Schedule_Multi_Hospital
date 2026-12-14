package com.carepath.service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

import com.carepath.contracts.IPaymentGateway;

/** Dựng URL thanh toán và kiểm tra chữ ký VNPay (API 2.1.0, HMAC-SHA512). */
@Service
public class VnpayGateway implements IPaymentGateway {
    static final String HASH = "vnp_SecureHash";
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    @Value("${app.payment.vnpay.tmn-code:}")
    private String tmnCode;
    @Value("${app.payment.vnpay.hash-secret:}")
    private String hashSecret;
    @Value("${app.payment.vnpay.pay-url:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}")
    private String payUrl;
    @Value("${app.payment.vnpay.return-url:http://localhost:5173/payment/vnpay-return}")
    private String returnUrl;
    @Value("${app.payment.vnpay.expire-minutes:15}")
    private long expireMinutes;

    public boolean enabled() {
        return !tmnCode.isBlank() && !hashSecret.isBlank();
    }

    public long expireMinutes() {
        return expireMinutes;
    }

    public String getReturnUrl() {
        return returnUrl;
    }

    private static String canonical(Map<String, String> sorted) {
        StringBuilder sb = new StringBuilder();
        sorted.forEach((k, v) -> {
            if (sb.length() > 0) {
                sb.append('&');
            }
            sb.append(k).append('=').append(URLEncoder.encode(v, StandardCharsets.US_ASCII));
        });
        return sb.toString();
    }

    String sign(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(hashSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // /** Dùng cho test: cấu hình thủ công thay vì qua Spring. */
    VnpayGateway configure(String tmn, String secret, String url, String ret, long expire) {
        this.tmnCode = tmn;
        this.hashSecret = secret;
        this.payUrl = url;
        this.returnUrl = ret;
        this.expireMinutes = expire;
        return this;
    }

    @Override
    public PaymentProvider getProvider() {
        return PaymentProvider.VNPAY;
    }

    @Override
    public PaymentResponse createPayment(PaymentRequest request) {
        LocalDateTime created = LocalDateTime.now().atZone(ZoneId.systemDefault()).withZoneSameInstant(VN).toLocalDateTime();
        Map<String, String> p = new java.util.TreeMap<>();
        p.put("vnp_Version", "2.1.0");
        p.put("vnp_Command", "pay");
        p.put("vnp_TmnCode", tmnCode);
        // VNPay tính theo đơn vị nhỏ nhất: nhân 100.
        p.put("vnp_Amount", String.valueOf(request.amount() * 100));
        p.put("vnp_CurrCode", "VND");
        p.put("vnp_TxnRef", request.orderId());
        p.put("vnp_OrderInfo", request.orderInfo());
        p.put("vnp_OrderType", "other");
        p.put("vnp_Locale", "vn");
        p.put("vnp_ReturnUrl", request.returnUrl());
        p.put("vnp_IpAddr", request.ipAddress());
        p.put("vnp_CreateDate", created.format(STAMP));
        p.put("vnp_ExpireDate", created.plusMinutes(request.expireMinutes() != null ? request.expireMinutes() : this.expireMinutes).format(STAMP));
        String query = canonical(p);
        String paymentUrl = payUrl + "?" + query + "&" + HASH + "=" + sign(query);
        return new PaymentResponse(getProvider(), request.orderId(), paymentUrl, null, true, "Payment URL generated successfully");
    }

    @Override
    public CallbackResult verifyCallback(Map<String, String> headers, Map<String, Object> payload) {
        String given = (String) payload.get(HASH);
        if (!enabled() || given == null) {
            return CallbackResult.builder()
                    .orderId(null)
                    .transactionId(null)
                    .amount(null)
                    .isSuccess(false)
                    .rawResponse("VNPay gateway not enabled or missing signature")
                    .build();
            // return new CallbackResult(
            //     null, null, 0, false, "VNPay gateway not enabled or missing signature"
            // );
        }
        Map<String, String> p = new java.util.TreeMap<>();
        payload.forEach((k, v) -> {
            if (k.startsWith("vnp_") && !k.equals(HASH) && !k.equals("vnp_SecureHashType") && v != null && !v.toString().isEmpty()) {
                p.put(k, v.toString());
            }
        });
        boolean isValid = java.security.MessageDigest.isEqual(sign(canonical(p)).getBytes(StandardCharsets.US_ASCII),
                given.toLowerCase().getBytes(StandardCharsets.US_ASCII));
        boolean isSuccess = "00".equals(p.get("vnp_ResponseCode"));
        String orderId = p.get("vnp_TxnRef");
        String transactionId = p.get("vnp_TransactionNo");
        long amount = Long.parseLong(p.getOrDefault("vnp_Amount", "0")) / 100;
        return CallbackResult.builder()
                .orderId(orderId)
                .transactionId(transactionId)
                .amount(java.math.BigDecimal.valueOf(amount))
                .isSuccess(isValid && isSuccess)
                .rawResponse(payload.toString())
                .build();
    }
}
