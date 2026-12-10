package com.carepath.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.carepath.configuration.CurrentUser;
import com.carepath.contracts.IPlatformFinanceService;
import com.carepath.contracts.IPlatformFinanceService.FeeTier;
import com.carepath.contracts.IPlatformFinanceService.FeeTierInput;
import com.carepath.contracts.IPlatformFinanceService.Invoice;
import com.carepath.contracts.IPlatformFinanceService.PaymentRow;
import com.carepath.contracts.IPlatformFinanceService.WalletView;
import com.carepath.contracts.IPlatformFinanceService.Withdrawal;
import com.carepath.dto.response.ApiResponse;
import com.carepath.dto.response.PageResult;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;

/** Tài chính nền tảng cho Super Admin (đã được SecurityConfig khóa /api/admin/** cho SUPERADMIN). */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/admin")
public class PlatformFinanceController {
    private final IPlatformFinanceService finance;

    public record FeeTiersRequest(@NotNull @Valid List<FeeTierInput> tiers) {
    }

    public record GenerateInvoiceRequest(@NotNull UUID hospitalId, @Min(2000) @Max(2100) int year,
            @Min(1) @Max(12) int month) {
    }

    public record RejectRequest(@NotBlank String reason) {
    }

    public record WalletStatusRequest(@NotBlank String status) {
    }

    private static <T> ApiResponse<T> ok(T result) {
        return ApiResponse.<T>builder().result(result).build();
    }

    // ---- bậc phí
    @GetMapping("/fee-tiers")
    public ApiResponse<List<FeeTier>> feeTiers() {
        return ok(finance.listActiveFeeTiers());
    }

    @PutMapping("/fee-tiers")
    public ApiResponse<List<FeeTier>> replaceFeeTiers(@RequestBody @Valid FeeTiersRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        return ok(finance.replaceFeeTiers(request.tiers(), CurrentUser.requireSuperAdminAccountId(jwt)));
    }

    // ---- hóa đơn
    @GetMapping("/invoices")
    public ApiResponse<List<Invoice>> invoices(@RequestParam(value = "hospitalId", required = false) UUID hospitalId) {
        return ok(finance.listInvoices(hospitalId));
    }

    @PostMapping("/invoices")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Invoice> generateInvoice(@RequestBody @Valid GenerateInvoiceRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        return ok(finance.generateInvoice(request.hospitalId(), request.year(), request.month(),
                CurrentUser.requireSuperAdminAccountId(jwt)));
    }

    @PostMapping("/invoices/{invoiceId}/pay-from-wallet")
    public ApiResponse<Invoice> payFromWallet(@PathVariable("invoiceId") UUID invoiceId) {
        return ok(finance.payInvoiceFromWallet(invoiceId));
    }

    @PostMapping("/invoices/{invoiceId}/mark-overdue")
    public ApiResponse<Invoice> markOverdue(@PathVariable("invoiceId") UUID invoiceId) {
        return ok(finance.markInvoiceOverdue(invoiceId));
    }

    // ---- ví
    @PatchMapping("/wallets/{hospitalId}/status")
    public ApiResponse<WalletView> setWalletStatus(@PathVariable("hospitalId") UUID hospitalId,
            @RequestBody @Valid WalletStatusRequest request) {
        return ok(finance.setWalletStatus(hospitalId, request.status()));
    }

    // ---- rút tiền
    @GetMapping("/withdrawals")
    public ApiResponse<List<Withdrawal>> withdrawals(@RequestParam(value = "status", required = false) String status) {
        return ok(finance.listWithdrawals(null, status));
    }

    @PostMapping("/withdrawals/{id}/approve")
    public ApiResponse<Withdrawal> approve(@PathVariable("id") UUID id, @AuthenticationPrincipal Jwt jwt) {
        return ok(finance.approveWithdrawal(id, CurrentUser.requireSuperAdminAccountId(jwt)));
    }

    @PostMapping("/withdrawals/{id}/reject")
    public ApiResponse<Withdrawal> reject(@PathVariable("id") UUID id, @RequestBody @Valid RejectRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        return ok(finance.rejectWithdrawal(id, CurrentUser.requireSuperAdminAccountId(jwt), request.reason()));
    }

    @PostMapping("/withdrawals/{id}/mark-paid")
    public ApiResponse<Withdrawal> markPaid(@PathVariable("id") UUID id, @AuthenticationPrincipal Jwt jwt) {
        return ok(finance.markWithdrawalPaid(id, CurrentUser.requireSuperAdminAccountId(jwt)));
    }

    // ---- thanh toán của bệnh nhân
    @GetMapping("/payments")
    public ApiResponse<PageResult<PaymentRow>> payments(
            @RequestParam(value = "hospitalId", required = false) UUID hospitalId,
            @RequestParam(value = "channel", required = false) String channel,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size) {
        return ok(PageResult.of(finance.listPayments(hospitalId, channel, status, page, size)));
    }
}
