package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.net.URI;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

class VnpayGatewayTest {
    private final VnpayGateway gateway = new VnpayGateway().configure("TMN1", "TESTSECRET123",
            "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html", "http://localhost:5173/payment/vnpay-return", 15);

    @Test
    void signatureMatchesReferenceHmacSha512() {
        // Giá trị tính độc lập bằng Python hmac/hashlib trên chuỗi đã sắp xếp và url-encode.
        String data = "vnp_Amount=20000000&vnp_OrderInfo=Thanh+toan+lich+kham&vnp_ResponseCode=00"
                + "&vnp_TransactionNo=14226112&vnp_TransactionStatus=00&vnp_TxnRef=VNPabc";
        assertEquals("2525873070b63d4228f75b255a5bee92559270a61863501e94d7207a109479aba2ef2d944a6ba15f3c855761e65580fb"
                + "03709aead6422452aed03d2ac73217b1", gateway.sign(data));
    }

    @Test
    void verifyAcceptsGenuineAndRejectsTamperedOrUnsigned() {
        Map<String, String> p = new HashMap<>(Map.of("vnp_Amount", "20000000", "vnp_OrderInfo", "Thanh toan lich kham",
                "vnp_ResponseCode", "00", "vnp_TransactionNo", "14226112", "vnp_TransactionStatus", "00",
                "vnp_TxnRef", "VNPabc"));
        p.put("vnp_SecureHash", "2525873070b63d4228f75b255a5bee92559270a61863501e94d7207a109479aba2ef2d944a6ba15f3c855761e65580fb"
                + "03709aead6422452aed03d2ac73217b1");
        assertTrue(gateway.verify(p));
        p.put("vnp_SecureHashType", "HmacSHA512"); // không tham gia ký
        assertTrue(gateway.verify(p));
        p.put("vnp_Amount", "1");
        assertFalse(gateway.verify(p));
        p.remove("vnp_SecureHash");
        assertFalse(gateway.verify(p));
        assertFalse(new VnpayGateway().configure("", "", "", "", 15).verify(Map.of("vnp_SecureHash", "x")));
    }

    @Test
    void payUrlCarriesVndTimes100GmtPlus7DatesAndValidSignature() {
        LocalDateTime created = LocalDateTime.of(2026, 12, 10, 10, 0, 0);
        String url = gateway.buildPayUrl("VNPabc", new BigDecimal("200000.00"), "Thanh toan", "127.0.0.1", created);
        Map<String, String> q = new HashMap<>();
        for (String kv : URI.create(url).getRawQuery().split("&")) {
            String[] parts = kv.split("=", 2);
            q.put(parts[0], java.net.URLDecoder.decode(parts[1], java.nio.charset.StandardCharsets.UTF_8));
        }
        assertEquals("20000000", q.get("vnp_Amount"));
        assertEquals("VNPabc", q.get("vnp_TxnRef"));
        assertEquals("http://localhost:5173/payment/vnpay-return", q.get("vnp_ReturnUrl"));
        // 10:00 giờ máy chủ quy về GMT+7.
        String expected = created.atZone(ZoneId.systemDefault()).withZoneSameInstant(ZoneId.of("Asia/Ho_Chi_Minh"))
                .toLocalDateTime().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));
        assertEquals(expected, q.get("vnp_CreateDate"));
        var fmt = java.time.format.DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
        assertEquals(15, java.time.Duration.between(LocalDateTime.parse(q.get("vnp_CreateDate"), fmt),
                LocalDateTime.parse(q.get("vnp_ExpireDate"), fmt)).toMinutes());
        assertTrue(gateway.verify(q));
    }
}
