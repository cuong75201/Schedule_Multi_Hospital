package com.carepath.contracts;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Thanh toán và ví đối soát của bệnh viện. Ví chỉ ghi sổ: tiền online chuyển
 * thẳng cho bệnh viện,
 * nền tảng không giữ tiền (không có rút tiền).
 */
public interface IPaymentWalletService {

    record Payment(String id, String status, String channel, String method, String hospitalId,
            String patientId, String appointmentId, BigDecimal amount, String gatewayTxnId,
            ZonedDateTime paidAt, String provider) {

    }

    /**
     * Mã trạng thái thanh toán
     * 
     * 00 Cập nhật thành công trạng thái giao dịch vào CSDL Merchant
     * 01 Không tìm thấy giao dịch VNPAY trả về trong CSDL Merchant
     * 02 Giao dịch đã được xác nhận (Confirmed)
     * 04 Số tiền không hợp lệ
     * 97 Sai chữ ký
     * 99 Lỗi hệ thống hoặc lỗi khác
     */
    public enum PayMentCode {
        SUCCESS("00"),
        NOT_FOUND("01"),
        ALREADY_CONFIRMED("02"),
        INVALID_AMOUNT("04"),
        INVALID_SIGNATURE("97"),
        SYSTEM_ERROR("99");

        private final String code;

        PayMentCode(String code) {
            this.code = code;
        }

        public String getCode() {
            return code;
        }
    }

    record PaymentGatewayResponse(String orderId, String transactionId, BigDecimal amount, boolean isSuccess,
            String message, PayMentCode code) {
    }

    record OnlinePaymentIntent(Payment payment, String payUrl, String qrCodeUrl) {
    }

    record WalletTransaction(String id, String hospitalId, String type, BigDecimal amount,
            BigDecimal balanceBefore, BigDecimal balanceAfter, String refType, String refId,
            String description, ZonedDateTime createdAt) {
    }

    /**
     * Bệnh nhân (chủ lịch) bấm "Thanh toán online": tạo Payment PENDING, số tiền
     * lấy từ giá dịch vụ.
     * provider: VNPAY hoặc MOCK; null = VNPAY nếu đã cấu hình, ngược lại MOCK.
     */
    OnlinePaymentIntent createOnlinePayment(String appointmentId, UUID accountId, String provider, String clientIp);

    /**
     * Staff ghi nhận thu tiền mặt tại quầy sau check-in. Không sinh giao dịch ví.
     */
    Payment createCounterPayment(UUID hospitalId, String appointmentId, UUID staffId);

    /**
     * Trả về thanh toán mới nhất của lịch hẹn (của bệnh nhân), hoặc null nếu chưa
     * có.
     */
    Payment getPaymentForAccount(String appointmentId, UUID accountId);

    /** Webhook thật: kiểm tra chữ ký HMAC rồi xử lý. */
    void handleGatewayWebhook(String signature, String rawBody);

    /**
     * Mock gateway: chủ thanh toán xác nhận thành công/thất bại (chỉ khi bật
     * app.payment.mock-enabled).
     */
    Payment confirmMockPayment(String paymentId, UUID accountId, boolean success);

    /**
     * Khi hủy lịch: hoàn tiền các payment online đã SUCCESS (payment=REFUNDED, trừ
     * ví) và hủy các payment còn PENDING
     * (=FAILED) để cổng thanh toán không thể thu tiền cho lịch đã hủy.
     */
    void settlePaymentsOnCancel(UUID appointmentId);

    /**
     * Khi đổi khung giờ: chuyển payment PENDING/SUCCESS của lịch cũ sang lịch mới
     * (cùng bệnh viện và dịch vụ).
     */
    void movePayments(UUID fromAppointmentId, UUID toAppointmentId);

    /**
     * Giải ngân các khoản thanh toán online đã SUCCESS của lịch hẹn vào ví bệnh
     * viện
     * (chỉ thực hiện khi bệnh nhân đã check-in hoặc bị đánh dấu vắng mặt, và đảm
     * bảo idempotent).
     */
    void releaseOnlinePaymentsToHospitalWallet(UUID appointmentId);

    List<WalletTransaction> listTransactions(UUID hospitalId, String type, ZonedDateTime from, ZonedDateTime to);

    PaymentGatewayResponse handlePaymentGatewayCallback(String provider, Map<String, String> params);

    PaymentGatewayResponse handlePaymentGatewayWebhook(String provider, Map<String, String> headers, Map<String, Object> payload);
}
