package com.carepath.controller;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.configuration.HospitalAccess;
import com.carepath.contracts.IPaymentWalletService;
import com.carepath.contracts.IPaymentWalletService.WalletTransaction;
import com.carepath.contracts.IPlatformFinanceService;
import com.carepath.contracts.IPlatformFinanceService.Invoice;
import com.carepath.contracts.IPlatformFinanceService.WalletView;
import com.carepath.contracts.IPlatformFinanceService.Withdrawal;
import com.carepath.dto.response.ApiResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;

/** Ví, rút tiền và hóa đơn phí của một bệnh viện: chỉ Admin bệnh viện đó hoặc Super Admin. */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/hospitals/{hospitalId}")
@PreAuthorize("hasRole('SUPERADMIN') or @hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
public class HospitalFinanceController {
    private final IPlatformFinanceService finance;
    private final IPaymentWalletService paymentService;
    private final HospitalAccess hospitalAccess;

    public record WithdrawalRequestBody(@NotNull @DecimalMin("0.01") BigDecimal amount, @NotBlank String bankName,
            @NotBlank String bankAccountNo, @NotBlank String accountHolder) {
    }

    private static <T> ApiResponse<T> ok(T result) {
        return ApiResponse.<T>builder().result(result).build();
    }

    @GetMapping("/wallet")
    public ApiResponse<WalletView> wallet(@PathVariable("hospitalId") UUID hospitalId) {
        return ok(finance.getWallet(hospitalId));
    }

    @GetMapping("/wallet/transactions")
    public ApiResponse<List<WalletTransaction>> transactions(@PathVariable("hospitalId") UUID hospitalId,
            @RequestParam(value = "type", required = false) String type,
            @RequestParam(value = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) ZonedDateTime from,
            @RequestParam(value = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) ZonedDateTime to) {
        return ok(paymentService.listTransactions(hospitalId, type, from, to));
    }

    @GetMapping("/withdrawals")
    public ApiResponse<List<Withdrawal>> withdrawals(@PathVariable("hospitalId") UUID hospitalId) {
        return ok(finance.listWithdrawals(hospitalId, null));
    }

    /** Chỉ Admin của bệnh viện (không phải Super Admin) mới tạo được yêu cầu rút tiền. */
    @PostMapping("/withdrawals")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@hospitalAccess.hasAnyRole(#hospitalId, authentication, 'ADMIN')")
    public ApiResponse<Withdrawal> requestWithdrawal(@PathVariable("hospitalId") UUID hospitalId,
            @RequestBody @Valid WithdrawalRequestBody body, @AuthenticationPrincipal Jwt jwt) {
        UUID accountId = CurrentUser.requireUserAccountId(jwt);
        UUID staffId = hospitalAccess.requireAppointmentStaff(hospitalId, accountId).getId();
        return ok(finance.requestWithdrawal(hospitalId, staffId, body.amount(), body.bankName(), body.bankAccountNo(),
                body.accountHolder()));
    }

    @GetMapping("/invoices")
    public ApiResponse<List<Invoice>> invoices(@PathVariable("hospitalId") UUID hospitalId) {
        return ok(finance.listInvoices(hospitalId));
    }
}
