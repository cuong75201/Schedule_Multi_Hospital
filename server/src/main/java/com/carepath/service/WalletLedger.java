package com.carepath.service;

import java.math.BigDecimal;

import org.springframework.stereotype.Component;

import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalWalletEntity;
import com.carepath.entities.WalletTransactionEntity;
import com.carepath.entities.enums.WalletStatus;
import com.carepath.entities.enums.WalletTxType;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.HospitalWalletRepository;
import com.carepath.repository.WalletTransactionRepository;

import lombok.RequiredArgsConstructor;

/** Điểm ghi sổ duy nhất của ví bệnh viện: khóa ví, đổi số dư và ghi WalletTransaction trong cùng transaction. */
@Component
@RequiredArgsConstructor
public class WalletLedger {
    private final HospitalWalletRepository walletRepository;
    private final WalletTransactionRepository transactionRepository;

    /** Khóa ghi ví của bệnh viện; tự tạo ví nếu chưa có. Gọi trong transaction. */
    public HospitalWalletEntity lockWallet(HospitalEntity hospital) {
        walletRepository.insertIfAbsent(hospital.getId());
        return walletRepository.findByHospitalIdForUpdate(hospital.getId())
                .orElseThrow(() -> new AppException(ErrorCode.CONFLICT));
    }

    /**
     * Cộng/trừ số dư. Rút tiền và phí tháng không được làm số dư âm; hoàn tiền cho bệnh nhân và điều chỉnh thì được
     * (bệnh viện có thể đã rút tiền trước khi lịch bị hủy).
     */
    public WalletTransactionEntity post(HospitalEntity hospital, WalletTxType type, BigDecimal delta, String refType,
            String refId, String description) {
        HospitalWalletEntity wallet = lockWallet(hospital);
        if (wallet.getStatus() == WalletStatus.CLOSED) {
            throw new AppException(ErrorCode.CONFLICT);
        }
        BigDecimal before = wallet.getBalance();
        BigDecimal after = before.add(delta);
        boolean mustStayNonNegative = type == WalletTxType.WITHDRAWAL || type == WalletTxType.MONTHLY_FEE;
        if (mustStayNonNegative && after.signum() < 0) {
            throw new AppException(ErrorCode.INSUFFICIENT_WALLET_BALANCE);
        }
        wallet.setBalance(after);
        return transactionRepository.save(WalletTransactionEntity.builder()
                .wallet(wallet).hospital(hospital).type(type).amount(delta)
                .balanceBefore(before).balanceAfter(after)
                .refType(refType).refId(refId).description(description).build());
    }
}
