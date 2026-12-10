package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.carepath.contracts.IPlatformFinanceService.FeeTierInput;
import com.carepath.entities.FeeTierConfigEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalWalletEntity;
import com.carepath.entities.WithdrawalRequestEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.PaymentChannel;
import com.carepath.entities.enums.WalletTxType;
import com.carepath.entities.enums.WithdrawalStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.FeeTierConfigRepository;
import com.carepath.repository.HospitalRepository;
import com.carepath.repository.HospitalStaffRepository;
import com.carepath.repository.HospitalWalletRepository;
import com.carepath.repository.MonthlyInvoiceRepository;
import com.carepath.repository.PaymentRepository;
import com.carepath.repository.PlatformAdminRepository;
import com.carepath.repository.WalletTransactionRepository;
import com.carepath.repository.WithdrawalRequestRepository;

class PlatformFinanceServiceTest {
    private final FeeTierConfigRepository tiers = mock(FeeTierConfigRepository.class);
    private final MonthlyInvoiceRepository invoices = mock(MonthlyInvoiceRepository.class);
    private final WithdrawalRequestRepository withdrawals = mock(WithdrawalRequestRepository.class);
    private final HospitalRepository hospitals = mock(HospitalRepository.class);
    private final HospitalWalletRepository wallets = mock(HospitalWalletRepository.class);
    private final PaymentRepository payments = mock(PaymentRepository.class);
    private final PlatformAdminRepository admins = mock(PlatformAdminRepository.class);
    private final WalletTransactionRepository walletTx = mock(WalletTransactionRepository.class);
    private final PlatformFinanceService service = new PlatformFinanceService(tiers, invoices, withdrawals, hospitals,
            wallets, mock(HospitalStaffRepository.class), admins, payments, new WalletLedger(wallets, walletTx),
            walletTx);

    private final HospitalEntity hospital = HospitalEntity.builder().id(UUID.randomUUID()).code("H").name("H")
            .timezone("Asia/Ho_Chi_Minh").build();
    private final HospitalWalletEntity wallet = HospitalWalletEntity.builder().hospital(hospital).build();

    private static FeeTierInput tier(String min, String max, String rate) {
        return new FeeTierInput(new BigDecimal(min), max == null ? null : new BigDecimal(max), new BigDecimal(rate));
    }

    @Test
    void feeTiersMustBeContiguousFromZeroAndOpenEnded() {
        PlatformFinanceService.validateTiers(List.of(tier("0", "1000000", "5"), tier("1000000", null, "3")));
        // hở giữa hai bậc
        assertInvalid(List.of(tier("0", "1000000", "5"), tier("2000000", null, "3")));
        // không bắt đầu từ 0
        assertInvalid(List.of(tier("100", null, "3")));
        // bậc cuối còn giới hạn trên
        assertInvalid(List.of(tier("0", "1000000", "5")));
        // tỷ lệ ngoài 0..100
        assertInvalid(List.of(tier("0", null, "101")));
    }

    private static void assertInvalid(List<FeeTierInput> input) {
        AppException e = assertThrows(AppException.class, () -> PlatformFinanceService.validateTiers(input));
        assertEquals(ErrorCode.INVALID_FEE_TIERS, e.getErrorCode());
    }

    @Test
    void invoiceFeeAppliesMatchingTierToOnlinePlusCounterRevenue() {
        YearMonth period = YearMonth.now().minusMonths(1);
        when(hospitals.findById(hospital.getId())).thenReturn(Optional.of(hospital));
        // online = thu 700.000 - hoàn 100.000 trong kỳ theo sổ ví = 600.000
        when(walletTx.sumByHospitalTypeBetween(any(), org.mockito.ArgumentMatchers.eq(WalletTxType.CREDIT_PAYMENT), any(), any()))
                .thenReturn(new BigDecimal("700000"));
        when(walletTx.sumByHospitalTypeBetween(any(), org.mockito.ArgumentMatchers.eq(WalletTxType.REFUND), any(), any()))
                .thenReturn(new BigDecimal("-100000"));
        when(payments.sumSuccessByHospitalChannelBetween(any(), org.mockito.ArgumentMatchers.eq(PaymentChannel.COUNTER), any(), any()))
                .thenReturn(new BigDecimal("400000"));
        FeeTierConfigEntity t = FeeTierConfigEntity.builder().code("T1").minRevenue(BigDecimal.ZERO)
                .feeRatePct(new BigDecimal("5.00")).status(EntityStatus.ACTIVE).build();
        t.setId(UUID.randomUUID());
        when(tiers.findAllByStatusOrderByMinRevenueAsc(EntityStatus.ACTIVE)).thenReturn(List.of(t));
        when(invoices.saveAndFlush(any())).thenAnswer(inv -> {
            var i = (com.carepath.entities.MonthlyInvoiceEntity) inv.getArgument(0);
            i.setId(UUID.randomUUID());
            return i;
        });

        var invoice = service.generateInvoice(hospital.getId(), period.getYear(), period.getMonthValue(), UUID.randomUUID());

        assertEquals(new BigDecimal("1000000"), invoice.totalRevenue());
        assertEquals(new BigDecimal("50000.00"), invoice.feeAmount());
        assertEquals("ISSUED", invoice.status());
        assertEquals(new BigDecimal("50000.00"), invoice.debtAmount());
    }

    @Test
    void withdrawalMoreThanBalanceIsRejected() {
        wallet.setBalance(new BigDecimal("100000"));
        when(hospitals.findById(hospital.getId())).thenReturn(Optional.of(hospital));
        when(wallets.findByHospitalIdForUpdate(hospital.getId())).thenReturn(Optional.of(wallet));

        AppException e = assertThrows(AppException.class, () -> service.requestWithdrawal(hospital.getId(),
                UUID.randomUUID(), new BigDecimal("150000"), "VCB", "0123", "Benh vien"));
        assertEquals(ErrorCode.INSUFFICIENT_WALLET_BALANCE, e.getErrorCode());
        assertEquals(new BigDecimal("100000"), wallet.getBalance());
    }

    @Test
    void rejectingWithdrawalReturnsHeldMoneyToWallet() {
        wallet.setBalance(new BigDecimal("20000"));
        var request = WithdrawalRequestEntity.builder().id(UUID.randomUUID()).hospital(hospital).wallet(wallet)
                .amount(new BigDecimal("80000")).bankName("b").bankAccountNo("1").accountHolder("h")
                .requestedAt(LocalDateTime.now()).build();
        when(withdrawals.findByIdForUpdate(request.getId())).thenReturn(Optional.of(request));
        when(wallets.findByHospitalIdForUpdate(hospital.getId())).thenReturn(Optional.of(wallet));

        var result = service.rejectWithdrawal(request.getId(), UUID.randomUUID(), "Sai thông tin");

        assertEquals("REJECTED", result.status());
        assertEquals(new BigDecimal("100000"), wallet.getBalance());

        // đã xử lý rồi thì không thao tác lại được
        request.setStatus(WithdrawalStatus.PAID);
        AppException e = assertThrows(AppException.class,
                () -> service.rejectWithdrawal(request.getId(), UUID.randomUUID(), "x"));
        assertEquals(ErrorCode.INVALID_WITHDRAWAL_STATE, e.getErrorCode());
    }
}
