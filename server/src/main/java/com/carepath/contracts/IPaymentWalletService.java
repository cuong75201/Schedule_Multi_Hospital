package com.carepath.contracts;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Thanh toán và ví đối soát của bệnh viện. Ví chỉ ghi sổ: tiền online chuyển thẳng cho bệnh viện,
 * nền tảng không giữ tiền (không có rút tiền).
 */
public interface IPaymentWalletService {

    record Payment(String id, String status, String channel, String method, String hospitalId,
            String patientId, String appointmentId, BigDecimal amount, String gatewayTxnId,
            ZonedDateTime paidAt, String provider) {
    }

    /** Kết quả xử lý callback VNPay: rspCode/message theo định dạng IPN của VNPay; payment null nếu không tìm thấy. */
    record VnpayResult(String rspCode, String message, Payment payment) {
    }

    record OnlinePaymentIntent(Payment payment, String payUrl) {
    }

    record WalletTransaction(String id, String hospitalId, String type, BigDecimal amount,
            BigDecimal balanceBefore, BigDecimal balanceAfter, String refType, String refId,
            String description, ZonedDateTime createdAt) {
    }

    /**
     * Bệnh nhân (chủ lịch) bấm "Thanh toán online": tạo Payment PENDING, số tiền lấy từ giá dịch vụ.
     * provider: VNPAY hoặc MOCK; null = VNPAY nếu đã cấu hình, ngược lại MOCK.
     */
    OnlinePaymentIntent createOnlinePayment(String appointmentId, UUID accountId, String provider, String clientIp);

    /**
     * Xử lý tham số VNPay gửi về (IPN hoặc return URL, cùng một logic và idempotent): kiểm tra chữ ký, mã giao dịch,
     * số tiền rồi cập nhật payment và ví.
     */
    VnpayResult handleVnpayCallback(Map<String, String> params);

    /** Staff ghi nhận thu tiền mặt tại quầy sau check-in. Không sinh giao dịch ví. */
    Payment createCounterPayment(UUID hospitalId, String appointmentId, UUID staffId);

    /** Trả về thanh toán mới nhất của lịch hẹn (của bệnh nhân), hoặc null nếu chưa có. */
    Payment getPaymentForAccount(String appointmentId, UUID accountId);

    /** Webhook thật: kiểm tra chữ ký HMAC rồi xử lý. */
    void handleGatewayWebhook(String signature, String rawBody);

    /** Mock gateway: chủ thanh toán xác nhận thành công/thất bại (chỉ khi bật app.payment.mock-enabled). */
    Payment confirmMockPayment(String paymentId, UUID accountId, boolean success);

    /**
     * Khi hủy lịch: hoàn tiền các payment online đã SUCCESS (payment=REFUNDED, trừ ví) và hủy các payment còn PENDING
     * (=FAILED) để cổng thanh toán không thể thu tiền cho lịch đã hủy.
     */
    void settlePaymentsOnCancel(UUID appointmentId);

    /** Khi đổi khung giờ: chuyển payment PENDING/SUCCESS của lịch cũ sang lịch mới (cùng bệnh viện và dịch vụ). */
    void movePayments(UUID fromAppointmentId, UUID toAppointmentId);

    /**
     * Giải ngân các khoản thanh toán online đã SUCCESS của lịch hẹn vào ví bệnh viện
     * (chỉ thực hiện khi bệnh nhân đã check-in hoặc bị đánh dấu vắng mặt, và đảm bảo idempotent).
     */
    void releaseOnlinePaymentsToHospitalWallet(UUID appointmentId);

    List<WalletTransaction> listTransactions(UUID hospitalId, String type, ZonedDateTime from, ZonedDateTime to);
}
