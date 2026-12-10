package com.carepath.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.contracts.IPlatformFinanceService;
import com.carepath.entities.FeeTierConfigEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalWalletEntity;
import com.carepath.entities.MonthlyInvoiceEntity;
import com.carepath.entities.PaymentEntity;
import com.carepath.entities.WalletTransactionEntity;
import com.carepath.entities.WithdrawalRequestEntity;
import com.carepath.entities.enums.EntityStatus;
import com.carepath.entities.enums.InvoiceStatus;
import com.carepath.entities.enums.PaymentChannel;
import com.carepath.entities.enums.PaymentStatus;
import com.carepath.entities.enums.WalletStatus;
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

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class PlatformFinanceService implements IPlatformFinanceService {
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final int INVOICE_DUE_DAYS = 10;

    private final FeeTierConfigRepository feeTierRepository;
    private final MonthlyInvoiceRepository invoiceRepository;
    private final WithdrawalRequestRepository withdrawalRepository;
    private final HospitalRepository hospitalRepository;
    private final HospitalWalletRepository walletRepository;
    private final HospitalStaffRepository staffRepository;
    private final PlatformAdminRepository adminRepository;
    private final PaymentRepository paymentRepository;
    private final WalletLedger ledger;
    private final WalletTransactionRepository walletTransactionRepository;

    // ---------------------------------------------------------------- bậc phí

    @Override
    @Transactional(readOnly = true)
    public List<FeeTier> listActiveFeeTiers() {
        return feeTierRepository.findAllByStatusOrderByMinRevenueAsc(EntityStatus.ACTIVE).stream()
                .map(PlatformFinanceService::toFeeTier).toList();
    }

    @Override
    @Transactional
    public List<FeeTier> replaceFeeTiers(List<FeeTierInput> tiers, UUID adminId) {
        validateTiers(tiers);
        LocalDateTime now = LocalDateTime.now();
        feeTierRepository.findAllByStatusOrderByMinRevenueAsc(EntityStatus.ACTIVE).forEach(old -> {
            old.setStatus(EntityStatus.INACTIVE);
            old.setEffectiveTo(now);
        });
        String batch = java.time.format.DateTimeFormatter.ofPattern("yyyyMMddHHmmssSSS").format(now);
        var creator = adminRepository.getReferenceById(adminId);
        List<FeeTierConfigEntity> saved = new ArrayList<>();
        for (int i = 0; i < tiers.size(); i++) {
            FeeTierInput t = tiers.get(i);
            saved.add(FeeTierConfigEntity.builder()
                    .code("TIER-" + batch + "-" + (i + 1))
                    .minRevenue(t.minRevenue().setScale(2, RoundingMode.HALF_UP))
                    .maxRevenue(t.maxRevenue() == null ? null : t.maxRevenue().setScale(2, RoundingMode.HALF_UP))
                    .feeRatePct(t.feeRatePct().setScale(2, RoundingMode.HALF_UP))
                    .effectiveFrom(now).createdBy(creator).build());
        }
        return feeTierRepository.saveAll(saved).stream().map(PlatformFinanceService::toFeeTier).toList();
    }

    static void validateTiers(List<FeeTierInput> tiers) {
        if (tiers == null || tiers.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_FEE_TIERS);
        }
        BigDecimal expectedMin = BigDecimal.ZERO;
        for (int i = 0; i < tiers.size(); i++) {
            FeeTierInput t = tiers.get(i);
            boolean last = i == tiers.size() - 1;
            if (t == null || t.minRevenue() == null || t.feeRatePct() == null
                    || t.minRevenue().compareTo(expectedMin) != 0
                    || t.feeRatePct().signum() < 0 || t.feeRatePct().compareTo(HUNDRED) > 0) {
                throw new AppException(ErrorCode.INVALID_FEE_TIERS);
            }
            if (last) {
                if (t.maxRevenue() != null) {
                    throw new AppException(ErrorCode.INVALID_FEE_TIERS);
                }
            } else {
                if (t.maxRevenue() == null || t.maxRevenue().compareTo(t.minRevenue()) <= 0) {
                    throw new AppException(ErrorCode.INVALID_FEE_TIERS);
                }
                expectedMin = t.maxRevenue();
            }
        }
    }

    private FeeTierConfigEntity resolveTier(BigDecimal totalRevenue) {
        return feeTierRepository.findAllByStatusOrderByMinRevenueAsc(EntityStatus.ACTIVE).stream()
                .filter(t -> totalRevenue.compareTo(t.getMinRevenue()) >= 0
                        && (t.getMaxRevenue() == null || totalRevenue.compareTo(t.getMaxRevenue()) < 0))
                .findFirst().orElseThrow(() -> new AppException(ErrorCode.FEE_TIER_NOT_CONFIGURED));
    }

    // -------------------------------------------------------------- hóa đơn

    @Override
    @Transactional
    public Invoice generateInvoice(UUID hospitalId, int year, int month, UUID adminId) {
        HospitalEntity hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));
        YearMonth period;
        try {
            period = YearMonth.of(year, month);
        } catch (java.time.DateTimeException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        if (period.isAfter(YearMonth.now())) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        if (invoiceRepository.existsByHospital_IdAndPeriodYearAndPeriodMonth(hospitalId, year, month)) {
            throw new AppException(ErrorCode.INVOICE_ALREADY_EXISTS);
        }
        LocalDateTime from = period.atDay(1).atStartOfDay();
        LocalDateTime to = period.plusMonths(1).atDay(1).atStartOfDay();
        // Doanh thu online = thu - hoàn trong kỳ theo sổ ví (kể cả hoàn cho thanh toán của tháng trước), nên hoàn tiền
        // sau khi đã lập hóa đơn một tháng sẽ giảm doanh thu tính phí của tháng phát sinh khoản hoàn.
        BigDecimal online = walletTransactionRepository.sumByHospitalTypeBetween(hospitalId, WalletTxType.CREDIT_PAYMENT, from, to)
                .add(walletTransactionRepository.sumByHospitalTypeBetween(hospitalId, WalletTxType.REFUND, from, to));
        BigDecimal counter = paymentRepository.sumSuccessByHospitalChannelBetween(hospitalId, PaymentChannel.COUNTER, from, to);
        BigDecimal total = online.add(counter).max(BigDecimal.ZERO);
        FeeTierConfigEntity tier = resolveTier(total);
        BigDecimal fee = total.multiply(tier.getFeeRatePct()).divide(HUNDRED, 2, RoundingMode.HALF_UP);
        boolean nothingToCollect = fee.signum() == 0;

        MonthlyInvoiceEntity invoice = MonthlyInvoiceEntity.builder()
                .hospital(hospital).periodYear(year).periodMonth(month)
                .onlineRevenue(online).counterRevenue(counter).totalRevenue(total)
                .feeRatePct(tier.getFeeRatePct()).feeTierCode(tier.getCode()).feeTierConfig(tier).feeAmount(fee)
                .status(nothingToCollect ? InvoiceStatus.PAID : InvoiceStatus.ISSUED)
                .paidAt(nothingToCollect ? LocalDateTime.now() : null)
                .debtAmount(nothingToCollect ? BigDecimal.ZERO : fee)
                .dueDate(to.plusDays(INVOICE_DUE_DAYS))
                .generatedByType("PLATFORM_ADMIN").generatedBy(adminRepository.getReferenceById(adminId))
                .build();
        try {
            return toInvoice(invoiceRepository.saveAndFlush(invoice));
        } catch (DataIntegrityViolationException e) {
            throw new AppException(ErrorCode.INVOICE_ALREADY_EXISTS);
        }
    }

    @Override
    @Transactional
    public Invoice payInvoiceFromWallet(UUID invoiceId) {
        MonthlyInvoiceEntity invoice = lockInvoice(invoiceId);
        if (invoice.getStatus() != InvoiceStatus.ISSUED && invoice.getStatus() != InvoiceStatus.OVERDUE) {
            throw new AppException(ErrorCode.INVALID_INVOICE_STATE);
        }
        WalletTransactionEntity tx = ledger.post(invoice.getHospital(), WalletTxType.MONTHLY_FEE,
                invoice.getFeeAmount().negate(), "INVOICE", invoice.getId().toString(),
                "Phí nền tảng tháng " + invoice.getPeriodMonth() + "/" + invoice.getPeriodYear());
        invoice.setStatus(InvoiceStatus.PAID);
        invoice.setPaidAt(LocalDateTime.now());
        invoice.setPaidFromWallet(true);
        invoice.setWalletTransaction(tx);
        invoice.setDebtAmount(BigDecimal.ZERO);
        return toInvoice(invoice);
    }

    @Override
    @Transactional
    public Invoice markInvoiceOverdue(UUID invoiceId) {
        MonthlyInvoiceEntity invoice = lockInvoice(invoiceId);
        if (invoice.getStatus() != InvoiceStatus.ISSUED || invoice.getDueDate() == null
                || invoice.getDueDate().isAfter(LocalDateTime.now())) {
            throw new AppException(ErrorCode.INVALID_INVOICE_STATE);
        }
        invoice.setStatus(InvoiceStatus.OVERDUE);
        return toInvoice(invoice);
    }

    private MonthlyInvoiceEntity lockInvoice(UUID id) {
        return invoiceRepository.findByIdForUpdate(id).orElseThrow(() -> new AppException(ErrorCode.INVOICE_NOT_FOUND));
    }

    @Override
    @Transactional(readOnly = true)
    public List<Invoice> listInvoices(UUID hospitalId) {
        var rows = hospitalId == null
                ? invoiceRepository.findAllByOrderByPeriodYearDescPeriodMonthDescCreatedAtDesc()
                : invoiceRepository.findAllByHospital_IdOrderByPeriodYearDescPeriodMonthDesc(hospitalId);
        return rows.stream().map(PlatformFinanceService::toInvoice).toList();
    }

    // ------------------------------------------------------------------- ví

    @Override
    @Transactional(readOnly = true)
    public WalletView getWallet(UUID hospitalId) {
        HospitalEntity hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));
        return walletRepository.findByHospital_Id(hospitalId).map(PlatformFinanceService::toWalletView)
                .orElseGet(() -> new WalletView(hospital.getId().toString(), hospital.getCode(), hospital.getName(),
                        BigDecimal.ZERO, "VND", WalletStatus.ACTIVE.name(), null));
    }

    @Override
    @Transactional
    public WalletView setWalletStatus(UUID hospitalId, String status) {
        WalletStatus target;
        try {
            target = WalletStatus.valueOf(status);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        if (target == WalletStatus.CLOSED) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        HospitalEntity hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));
        HospitalWalletEntity wallet = ledger.lockWallet(hospital);
        wallet.setStatus(target);
        return toWalletView(wallet);
    }

    // ------------------------------------------------------------- rút tiền

    @Override
    @Transactional
    public Withdrawal requestWithdrawal(UUID hospitalId, UUID staffId, BigDecimal amount, String bankName,
            String bankAccountNo, String accountHolder) {
        if (amount == null || amount.signum() <= 0 || amount.scale() > 2 || blank(bankName) || blank(bankAccountNo)
                || blank(accountHolder)) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        HospitalEntity hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.HOSPITAL_NOT_FOUND));
        HospitalWalletEntity wallet = ledger.lockWallet(hospital);
        if (wallet.getStatus() != WalletStatus.ACTIVE) {
            throw new AppException(ErrorCode.WALLET_LOCKED);
        }
        if (wallet.getBalance().compareTo(amount) < 0) {
            throw new AppException(ErrorCode.INSUFFICIENT_WALLET_BALANCE);
        }
        WithdrawalRequestEntity request = withdrawalRepository.saveAndFlush(WithdrawalRequestEntity.builder()
                .hospital(hospital).wallet(wallet).amount(amount)
                .bankName(bankName.strip()).bankAccountNo(bankAccountNo.strip()).accountHolder(accountHolder.strip())
                .requestedBy(staffRepository.getReferenceById(staffId)).build());
        ledger.post(hospital, WalletTxType.WITHDRAWAL, amount.negate(), "WITHDRAWAL", request.getId().toString(),
                "Yêu cầu rút tiền (giữ chỗ)");
        return toWithdrawal(request);
    }

    @Override
    @Transactional
    public Withdrawal approveWithdrawal(UUID withdrawalId, UUID adminId) {
        WithdrawalRequestEntity request = lockWithdrawal(withdrawalId);
        requireStatus(request, WithdrawalStatus.PENDING);
        request.setStatus(WithdrawalStatus.APPROVED);
        request.setApprovedBy(adminRepository.getReferenceById(adminId));
        request.setProcessedAt(LocalDateTime.now());
        return toWithdrawal(request);
    }

    @Override
    @Transactional
    public Withdrawal rejectWithdrawal(UUID withdrawalId, UUID adminId, String reason) {
        if (blank(reason) || reason.strip().length() > 255) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        WithdrawalRequestEntity request = lockWithdrawal(withdrawalId);
        requireStatus(request, WithdrawalStatus.PENDING, WithdrawalStatus.APPROVED);
        ledger.post(request.getHospital(), WalletTxType.ADJUSTMENT, request.getAmount(), "WITHDRAWAL",
                request.getId().toString(), "Hoàn tiền: yêu cầu rút bị từ chối");
        request.setStatus(WithdrawalStatus.REJECTED);
        request.setRejectionReason(reason.strip());
        request.setApprovedBy(adminRepository.getReferenceById(adminId));
        request.setProcessedAt(LocalDateTime.now());
        return toWithdrawal(request);
    }

    @Override
    @Transactional
    public Withdrawal markWithdrawalPaid(UUID withdrawalId, UUID adminId) {
        WithdrawalRequestEntity request = lockWithdrawal(withdrawalId);
        requireStatus(request, WithdrawalStatus.APPROVED);
        request.setStatus(WithdrawalStatus.PAID);
        request.setApprovedBy(adminRepository.getReferenceById(adminId));
        request.setProcessedAt(LocalDateTime.now());
        return toWithdrawal(request);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Withdrawal> listWithdrawals(UUID hospitalId, String status) {
        WithdrawalStatus parsed = null;
        if (!blank(status)) {
            try {
                parsed = WithdrawalStatus.valueOf(status);
            } catch (IllegalArgumentException e) {
                throw new AppException(ErrorCode.INVALID_KEY);
            }
        }
        List<WithdrawalRequestEntity> rows = hospitalId != null
                ? withdrawalRepository.findAllByHospital_IdOrderByRequestedAtDesc(hospitalId)
                : parsed != null ? withdrawalRepository.findAllByStatusOrderByRequestedAtDesc(parsed)
                        : withdrawalRepository.findAllByOrderByRequestedAtDesc();
        final WithdrawalStatus filter = parsed;
        return rows.stream().filter(w -> filter == null || w.getStatus() == filter)
                .map(PlatformFinanceService::toWithdrawal).toList();
    }

    private WithdrawalRequestEntity lockWithdrawal(UUID id) {
        return withdrawalRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new AppException(ErrorCode.WITHDRAWAL_NOT_FOUND));
    }

    private static void requireStatus(WithdrawalRequestEntity request, WithdrawalStatus... allowed) {
        for (WithdrawalStatus s : allowed) {
            if (request.getStatus() == s) {
                return;
            }
        }
        throw new AppException(ErrorCode.INVALID_WITHDRAWAL_STATE);
    }

    // ------------------------------------------------------------ thanh toán

    @Override
    @Transactional(readOnly = true)
    public Page<PaymentRow> listPayments(UUID hospitalId, String channel, String status, int page, int size) {
        PaymentChannel ch = parseEnum(PaymentChannel.class, channel);
        PaymentStatus st = parseEnum(PaymentStatus.class, status);
        Specification<PaymentEntity> spec = (root, query, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            if (hospitalId != null) ps.add(cb.equal(root.get("hospital").get("id"), hospitalId));
            if (ch != null) ps.add(cb.equal(root.get("channel"), ch));
            if (st != null) ps.add(cb.equal(root.get("status"), st));
            return cb.and(ps.toArray(new Predicate[0]));
        };
        return paymentRepository.findAll(spec,
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), Sort.by(Sort.Direction.DESC, "createdAt")))
                .map(PlatformFinanceService::toPaymentRow);
    }

    private static <E extends Enum<E>> E parseEnum(Class<E> type, String value) {
        if (blank(value)) {
            return null;
        }
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    // -------------------------------------------------------------- mapping

    private static ZonedDateTime zoned(LocalDateTime t) {
        return t == null ? null : t.atZone(ZoneId.systemDefault());
    }

    static FeeTier toFeeTier(FeeTierConfigEntity t) {
        return new FeeTier(t.getId().toString(), t.getCode(), t.getMinRevenue(), t.getMaxRevenue(), t.getFeeRatePct(),
                t.getStatus().name(), zoned(t.getEffectiveFrom()), zoned(t.getEffectiveTo()));
    }

    static Invoice toInvoice(MonthlyInvoiceEntity i) {
        HospitalEntity h = i.getHospital();
        return new Invoice(i.getId().toString(), h.getId().toString(), h.getCode(), h.getName(), i.getPeriodYear(),
                i.getPeriodMonth(), i.getOnlineRevenue(), i.getCounterRevenue(), i.getTotalRevenue(),
                i.getFeeRatePct(), i.getFeeTierCode(), i.getFeeAmount(), i.getStatus().name(), zoned(i.getDueDate()),
                zoned(i.getPaidAt()), i.isPaidFromWallet(), i.getDebtAmount(), zoned(i.getCreatedAt()));
    }

    static WalletView toWalletView(HospitalWalletEntity w) {
        HospitalEntity h = w.getHospital();
        return new WalletView(h.getId().toString(), h.getCode(), h.getName(), w.getBalance(), w.getCurrency(),
                w.getStatus().name(), zoned(w.getUpdatedAt()));
    }

    static Withdrawal toWithdrawal(WithdrawalRequestEntity w) {
        HospitalEntity h = w.getHospital();
        return new Withdrawal(w.getId().toString(), h.getId().toString(), h.getCode(), h.getName(), w.getAmount(),
                w.getBankName(), w.getBankAccountNo(), w.getAccountHolder(), w.getStatus().name(),
                w.getRequestedBy() == null ? null : w.getRequestedBy().getFullName(), w.getRejectionReason(),
                zoned(w.getRequestedAt()), zoned(w.getProcessedAt()));
    }

    static PaymentRow toPaymentRow(PaymentEntity p) {
        return new PaymentRow(p.getId().toString(),
                p.getAppointment() == null ? null : p.getAppointment().getBookingCode(),
                p.getHospital().getId().toString(), p.getHospital().getName(), p.getPatient().getFullName(),
                p.getChannel().name(), p.getMethod().name(), p.getStatus().name(), p.getAmount(), zoned(p.getPaidAt()),
                zoned(p.getCreatedAt()));
    }
}
