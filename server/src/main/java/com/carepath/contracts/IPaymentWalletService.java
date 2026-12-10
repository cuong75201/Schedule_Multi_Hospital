package com.carepath.contracts;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Thanh toán và ví đối soát của bệnh viện. Ví chỉ ghi sổ: tiền online chuyển thẳng cho bệnh viện,
 * nền tảng không giữ tiền (không có rút tiền).
 */
public interface IPaymentWalletService {

    record Payment(String id, String status, String channel, String method, String hospitalId,
            String patientId, String appointmentId, BigDecimal amount, String gatewayTxnId,
            ZonedDateTime paidAt) {
    }

    record OnlinePaymentIntent(Payment payment, String payUrl) {
    }

    record WalletTransaction(String id, String hospitalId, String type, BigDecimal amount,
            BigDecimal balanceBefore, BigDecimal balanceAfter, String refType, String refId,
            String description, ZonedDateTime createdAt) {
    }

    /** Bệnh nhân (chủ lịch) bấm "Thanh toán online": tạo Payment PENDING, số tiền lấy từ giá dịch vụ. */
    OnlinePaymentIntent createOnlinePayment(String appointmentId, UUID accountId);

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

    List<WalletTransaction> listTransactions(UUID hospitalId, String type, ZonedDateTime from, ZonedDateTime to);
}
