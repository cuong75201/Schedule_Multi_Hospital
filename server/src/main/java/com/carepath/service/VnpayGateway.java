package com.carepath.service;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Dựng URL thanh toán và kiểm tra chữ ký VNPay (API 2.1.0, HMAC-SHA512). */
@Component
public class VnpayGateway {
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

    /** createdAt là giờ máy chủ; VNPay yêu cầu GMT+7. */
    public String buildPayUrl(String txnRef, BigDecimal amountVnd, String orderInfo, String ip, LocalDateTime createdAt) {
        LocalDateTime created = createdAt.atZone(ZoneId.systemDefault()).withZoneSameInstant(VN).toLocalDateTime();
        Map<String, String> p = new TreeMap<>();
        p.put("vnp_Version", "2.1.0");
        p.put("vnp_Command", "pay");
        p.put("vnp_TmnCode", tmnCode);
        // VNPay tính theo đơn vị nhỏ nhất: nhân 100.
        p.put("vnp_Amount", amountVnd.movePointRight(2).setScale(0, java.math.RoundingMode.UNNECESSARY).toPlainString());
        p.put("vnp_CurrCode", "VND");
        p.put("vnp_TxnRef", txnRef);
        p.put("vnp_OrderInfo", orderInfo);
        p.put("vnp_OrderType", "other");
        p.put("vnp_Locale", "vn");
        p.put("vnp_ReturnUrl", returnUrl);
        p.put("vnp_IpAddr", ip);
        p.put("vnp_CreateDate", created.format(STAMP));
        p.put("vnp_ExpireDate", created.plusMinutes(expireMinutes).format(STAMP));
        String query = canonical(p);
        return payUrl + "?" + query + "&" + HASH + "=" + sign(query);
    }

    /** Kiểm tra chữ ký của tham số VNPay trả về (return URL hoặc IPN). */
    public boolean verify(Map<String, String> params) {
        String given = params.get(HASH);
        if (!enabled() || given == null) {
            return false;
        }
        Map<String, String> p = new TreeMap<>();
        params.forEach((k, v) -> {
            if (k.startsWith("vnp_") && !k.equals(HASH) && !k.equals("vnp_SecureHashType") && v != null && !v.isEmpty()) {
                p.put(k, v);
            }
        });
        return MessageDigest.isEqual(sign(canonical(p)).getBytes(StandardCharsets.US_ASCII),
                given.toLowerCase().getBytes(StandardCharsets.US_ASCII));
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

    /** Dùng cho test: cấu hình thủ công thay vì qua Spring. */
    VnpayGateway configure(String tmn, String secret, String url, String ret, long expire) {
        this.tmnCode = tmn;
        this.hashSecret = secret;
        this.payUrl = url;
        this.returnUrl = ret;
        this.expireMinutes = expire;
        return this;
    }
}
