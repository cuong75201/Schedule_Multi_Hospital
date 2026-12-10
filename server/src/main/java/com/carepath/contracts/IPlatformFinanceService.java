package com.carepath.contracts;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Page;

/**
 * Tài chính nền tảng: bậc phí, hóa đơn tháng, rút tiền, ví và danh sách thanh toán.
 * Nền tảng giữ tiền thanh toán online; bệnh viện rút qua yêu cầu rút tiền được Super Admin duyệt.
 */
public interface IPlatformFinanceService {

    // ---- Bậc phí toàn nền tảng
    record FeeTier(String id, String code, BigDecimal minRevenue, BigDecimal maxRevenue, BigDecimal feeRatePct,
            String status, ZonedDateTime effectiveFrom, ZonedDateTime effectiveTo) {
    }

    record FeeTierInput(BigDecimal minRevenue, BigDecimal maxRevenue, BigDecimal feeRatePct) {
    }

    /** Các bậc đang hiệu lực, sắp theo doanh thu tăng dần. */
    List<FeeTier> listActiveFeeTiers();

    /**
     * Thay toàn bộ bảng bậc phí: bậc đầu từ 0, các bậc nối tiếp không hở/chồng, bậc cuối không giới hạn trên.
     * Bậc cũ được chuyển INACTIVE (giữ lịch sử), không xóa.
     */
    List<FeeTier> replaceFeeTiers(List<FeeTierInput> tiers, UUID adminId);

    // ---- Hóa đơn tháng
    record Invoice(String id, String hospitalId, String hospitalCode, String hospitalName, int periodYear,
            int periodMonth, BigDecimal onlineRevenue, BigDecimal counterRevenue, BigDecimal totalRevenue,
            BigDecimal feeRatePct, String feeTierCode, BigDecimal feeAmount, String status, ZonedDateTime dueDate,
            ZonedDateTime paidAt, boolean paidFromWallet, BigDecimal debtAmount, ZonedDateTime createdAt) {
    }

    Invoice generateInvoice(UUID hospitalId, int year, int month, UUID adminId);

    /** Trừ phí từ ví nếu đủ số dư; không đủ thì giữ ISSUED (ghi nợ) và báo lỗi INSUFFICIENT_WALLET_BALANCE. */
    Invoice payInvoiceFromWallet(UUID invoiceId);

    Invoice markInvoiceOverdue(UUID invoiceId);

    List<Invoice> listInvoices(UUID hospitalId);

    // ---- Ví
    record WalletView(String hospitalId, String hospitalCode, String hospitalName, BigDecimal balance,
            String currency, String status, ZonedDateTime updatedAt) {
    }

    WalletView getWallet(UUID hospitalId);

    WalletView setWalletStatus(UUID hospitalId, String status);

    // ---- Rút tiền
    record Withdrawal(String id, String hospitalId, String hospitalCode, String hospitalName, BigDecimal amount,
            String bankName, String bankAccountNo, String accountHolder, String status, String requestedBy,
            String rejectionReason, ZonedDateTime requestedAt, ZonedDateTime processedAt) {
    }

    /** Admin bệnh viện tạo yêu cầu: số tiền được giữ (trừ khỏi ví) ngay khi tạo. */
    Withdrawal requestWithdrawal(UUID hospitalId, UUID staffId, BigDecimal amount, String bankName,
            String bankAccountNo, String accountHolder);

    Withdrawal approveWithdrawal(UUID withdrawalId, UUID adminId);

    /** Từ chối khi PENDING hoặc APPROVED: hoàn số tiền đã giữ về ví. */
    Withdrawal rejectWithdrawal(UUID withdrawalId, UUID adminId, String reason);

    /** Đánh dấu đã chuyển khoản cho bệnh viện (từ APPROVED). */
    Withdrawal markWithdrawalPaid(UUID withdrawalId, UUID adminId);

    /** hospitalId hoặc status null = không lọc. */
    List<Withdrawal> listWithdrawals(UUID hospitalId, String status);

    // ---- Thanh toán của bệnh nhân
    record PaymentRow(String id, String bookingCode, String hospitalId, String hospitalName, String patientName,
            String channel, String method, String status, BigDecimal amount, ZonedDateTime paidAt,
            ZonedDateTime createdAt) {
    }

    Page<PaymentRow> listPayments(UUID hospitalId, String channel, String status, int page, int size);
}
