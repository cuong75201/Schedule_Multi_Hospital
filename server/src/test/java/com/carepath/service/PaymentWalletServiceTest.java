package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalWalletEntity;
import com.carepath.entities.PaymentEntity;
import com.carepath.entities.PatientEntity;
import com.carepath.entities.WalletTransactionEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.entities.enums.PaymentChannel;
import com.carepath.entities.enums.PaymentMethod;
import com.carepath.entities.enums.PaymentStatus;
import com.carepath.entities.enums.WalletTxType;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.HospitalStaffRepository;
import com.carepath.repository.HospitalWalletRepository;
import com.carepath.repository.PaymentRepository;
import com.carepath.repository.PaymentWebhookEventRepository;
import com.carepath.repository.UserAccountRepository;
import com.carepath.repository.WalletTransactionRepository;

class PaymentWalletServiceTest {
    private final PaymentRepository payments = mock(PaymentRepository.class);
    private final HospitalWalletRepository wallets = mock(HospitalWalletRepository.class);
    private final WalletTransactionRepository transactions = mock(WalletTransactionRepository.class);
    private final PaymentWebhookEventRepository events = mock(PaymentWebhookEventRepository.class);
    private final AppointmentRepository appointments = mock(AppointmentRepository.class);
    private final PaymentWalletService service = new PaymentWalletService(payments, new WalletLedger(wallets, transactions), transactions, events,
            appointments, mock(UserAccountRepository.class), mock(HospitalStaffRepository.class), gateway());

    private static VnpayGateway gateway() {
        return new VnpayGateway().configure("TMN1", "TESTSECRET123", "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
                "http://localhost:5173/payment/vnpay-return", 15);
    }

    /** Giả lập VNPay: ký tham số callback bằng cùng thuật toán. */
    private static Map<String, String> vnpayParams(String txn, String amountX100, String rsp, String txStatus, String no) {
        Map<String, String> p = new HashMap<>(Map.of("vnp_TxnRef", txn, "vnp_Amount", amountX100, "vnp_ResponseCode", rsp,
                "vnp_TransactionStatus", txStatus, "vnp_TransactionNo", no, "vnp_OrderInfo", "Thanh toan"));
        String data = new java.util.TreeMap<>(p).entrySet().stream()
                .map(e -> e.getKey() + "=" + java.net.URLEncoder.encode(e.getValue(), java.nio.charset.StandardCharsets.US_ASCII))
                .collect(java.util.stream.Collectors.joining("&"));
        p.put("vnp_SecureHash", gateway().sign(data));
        return p;
    }

    private final HospitalEntity hospital = HospitalEntity.builder().id(UUID.randomUUID()).code("H").name("H")
            .timezone("Asia/Ho_Chi_Minh").build();
    private final HospitalWalletEntity wallet = HospitalWalletEntity.builder().hospital(hospital).build();

    PaymentWalletServiceTest() {
        ReflectionTestUtils.setField(service, "webhookSecret", "secret");
        when(wallets.findByHospitalIdForUpdate(hospital.getId())).thenReturn(Optional.of(wallet));
    }

    private PaymentEntity pending() {
        return PaymentEntity.builder().id(UUID.randomUUID()).hospital(hospital)
                .patient(PatientEntity.builder().id(UUID.randomUUID()).build())
                .amount(new BigDecimal("200000")).method(PaymentMethod.ONLINE_GATEWAY)
                .channel(PaymentChannel.ONLINE).status(PaymentStatus.PENDING).gatewayTxnId("T1").gatewayProvider("MOCK").build();
    }

    private String webhook(String eventId) {
        return "{\"eventId\":\"" + eventId + "\",\"gatewayTxnId\":\"T1\",\"status\":\"SUCCESS\",\"amount\":200000}";
    }

    @Test
    void webhookWithBadSignatureIsRejectedAndWalletUntouched() {
        AppException e = assertThrows(AppException.class, () -> service.handleGatewayWebhook("bad", webhook("e1")));
        assertEquals(ErrorCode.INVALID_WEBHOOK_SIGNATURE, e.getErrorCode());
        verify(transactions, never()).save(any());
    }

    @Test
    void validWebhookCreditsWalletOnce() {
        PaymentEntity payment = pending();
        when(payments.findByGatewayTxnIdForUpdate("T1")).thenReturn(Optional.of(payment));
        String body = webhook("e1");
        service.handleGatewayWebhook(service.sign(body), body);

        assertEquals(PaymentStatus.SUCCESS, payment.getStatus());
        assertEquals(new BigDecimal("200000"), wallet.getBalance());

        // cùng eventId gửi lại: bị bỏ qua, không cộng thêm
        when(events.existsByProviderAndEventId("MOCK", "e1")).thenReturn(true);
        service.handleGatewayWebhook(service.sign(body), body);
        assertEquals(new BigDecimal("200000"), wallet.getBalance());
    }

    @Test
    void cancelRefundsPaidOnlineAndFailsPendingPayments() {
        PaymentEntity paid = pending();
        paid.setStatus(PaymentStatus.SUCCESS);
        PaymentEntity stale = pending();
        wallet.setBalance(new BigDecimal("500000"));
        UUID appointmentId = UUID.randomUUID();
        when(payments.findByAppointmentAndStatusesForUpdate(any(), any())).thenReturn(java.util.List.of(paid, stale));
        when(transactions.existsByRefTypeAndRefIdAndType("PAYMENT", paid.getId().toString(),
                WalletTxType.CREDIT_PAYMENT)).thenReturn(true);

        service.settlePaymentsOnCancel(appointmentId);

        assertEquals(PaymentStatus.REFUNDED, paid.getStatus());
        assertEquals(PaymentStatus.FAILED, stale.getStatus());
        assertEquals(new BigDecimal("300000"), wallet.getBalance());
        verify(transactions).save(any(WalletTransactionEntity.class));
    }

    @Test
    void bookedAppointmentPaymentIsHeldInEscrowUntilCheckInOrNoShow() {
        AppointmentEntity booked = AppointmentEntity.builder().id(UUID.randomUUID())
                .status(AppointmentStatus.BOOKED).build();
        PaymentEntity payment = pending();
        payment.setAppointment(booked);
        when(payments.findByGatewayTxnIdForUpdate("T1")).thenReturn(Optional.of(payment));
        String body = webhook("e-escrow");

        service.handleGatewayWebhook(service.sign(body), body);

        assertEquals(PaymentStatus.SUCCESS, payment.getStatus());
        assertEquals(BigDecimal.ZERO, wallet.getBalance());
        verify(transactions, never()).save(any());

        // Khi check-in (WAITING) hoặc NO_SHOW, tiền mới được giải ngân vào ví bệnh viện (idempotent)
        booked.setStatus(AppointmentStatus.WAITING);
        when(payments.findByAppointmentAndStatusesForUpdate(booked.getId(), java.util.List.of(PaymentStatus.SUCCESS)))
                .thenReturn(java.util.List.of(payment));
        service.releaseOnlinePaymentsToHospitalWallet(booked.getId());
        assertEquals(new BigDecimal("200000"), wallet.getBalance());

        // Gọi lại lần 2 khi đã có CREDIT_PAYMENT: không cộng trùng
        when(transactions.existsByRefTypeAndRefIdAndType("PAYMENT", payment.getId().toString(),
                WalletTxType.CREDIT_PAYMENT)).thenReturn(true);
        service.releaseOnlinePaymentsToHospitalWallet(booked.getId());
        assertEquals(new BigDecimal("200000"), wallet.getBalance());
    }

    @Test
    void cancelWhileHeldInEscrowRefundsWithoutTouchingHospitalWallet() {
        PaymentEntity paidInEscrow = pending();
        paidInEscrow.setStatus(PaymentStatus.SUCCESS);
        when(payments.findByAppointmentAndStatusesForUpdate(any(), any())).thenReturn(java.util.List.of(paidInEscrow));
        when(transactions.existsByRefTypeAndRefIdAndType("PAYMENT", paidInEscrow.getId().toString(),
                WalletTxType.CREDIT_PAYMENT)).thenReturn(false);

        service.settlePaymentsOnCancel(UUID.randomUUID());

        assertEquals(PaymentStatus.REFUNDED, paidInEscrow.getStatus());
        assertEquals(BigDecimal.ZERO, wallet.getBalance());
        verify(transactions, never()).save(any());
    }

    @Test
    void cancelDoesNotTouchWalletForCounterPayment() {
        PaymentEntity cash = pending();
        cash.setChannel(PaymentChannel.COUNTER);
        cash.setStatus(PaymentStatus.SUCCESS);
        when(payments.findByAppointmentAndStatusesForUpdate(any(), any())).thenReturn(java.util.List.of(cash));

        service.settlePaymentsOnCancel(UUID.randomUUID());

        assertEquals(PaymentStatus.SUCCESS, cash.getStatus());
        verify(transactions, never()).save(any());
    }

    @Test
    void webhookWithoutEventIdOrWithWrongAmountIsRejected() {
        String noEvent = "{\"gatewayTxnId\":\"T1\",\"status\":\"SUCCESS\",\"amount\":200000}";
        assertEquals(ErrorCode.INVALID_KEY, assertThrows(AppException.class,
                () -> service.handleGatewayWebhook(service.sign(noEvent), noEvent)).getErrorCode());

        when(payments.findByGatewayTxnIdForUpdate("T1")).thenReturn(Optional.of(pending()));
        String wrongAmount = "{\"eventId\":\"e9\",\"gatewayTxnId\":\"T1\",\"status\":\"SUCCESS\",\"amount\":1}";
        assertEquals(ErrorCode.INVALID_KEY, assertThrows(AppException.class,
                () -> service.handleGatewayWebhook(service.sign(wrongAmount), wrongAmount)).getErrorCode());
        verify(transactions, never()).save(any());
    }

    @Test
    void successForCancelledAppointmentIsNotCreditedToHospital() {
        PaymentEntity payment = pending();
        payment.setAppointment(com.carepath.entities.AppointmentEntity.builder().id(UUID.randomUUID())
                .status(com.carepath.entities.enums.AppointmentStatus.CANCELLED).build());
        when(payments.findByGatewayTxnIdForUpdate("T1")).thenReturn(Optional.of(payment));
        String body = "{\"eventId\":\"e2\",\"gatewayTxnId\":\"T1\",\"status\":\"SUCCESS\",\"amount\":200000}";

        service.handleGatewayWebhook(service.sign(body), body);

        assertEquals(PaymentStatus.REFUNDED, payment.getStatus());
        assertEquals(BigDecimal.ZERO, wallet.getBalance());
        verify(transactions, never()).save(any());
    }

    @Test
    void movePaymentsRelinksPendingAndSuccessToNewAppointment() {
        PaymentEntity paid = pending();
        paid.setStatus(PaymentStatus.SUCCESS);
        var target = com.carepath.entities.AppointmentEntity.builder().id(UUID.randomUUID()).build();
        UUID from = UUID.randomUUID();
        when(appointments.getReferenceById(target.getId())).thenReturn(target);
        when(payments.findByAppointmentAndStatusesForUpdate(any(), any())).thenReturn(java.util.List.of(paid));

        service.movePayments(from, target.getId());

        assertEquals(target, paid.getAppointment());
    }

    private PaymentEntity vnpayPending() {
        PaymentEntity p = pending();
        p.setGatewayTxnId("VNPT1");
        p.setGatewayProvider("VNPAY");
        return p;
    }

    @Test
    void vnpaySuccessCreditsOnceEvenWhenIpnAndReturnBothArrive() {
        PaymentEntity payment = vnpayPending();
        when(payments.findByGatewayTxnIdForUpdate("VNPT1")).thenReturn(Optional.of(payment));
        var params = vnpayParams("VNPT1", "20000000", "00", "00", "555");

        var first = service.handleVnpayCallback(params);
        assertEquals("00", first.rspCode());
        assertEquals(PaymentStatus.SUCCESS, payment.getStatus());
        assertEquals(new BigDecimal("200000"), wallet.getBalance());

        // Lần hai: sự kiện đã ghi nhận -> không cộng thêm, báo 02 cho VNPay.
        when(events.existsByProviderAndEventId(any(), any())).thenReturn(true);
        var second = service.handleVnpayCallback(params);
        assertEquals("02", second.rspCode());
        assertEquals(new BigDecimal("200000"), wallet.getBalance());
    }

    @Test
    void vnpayRejectsBadSignatureUnknownOrderAndWrongAmount() {
        PaymentEntity payment = vnpayPending();
        when(payments.findByGatewayTxnIdForUpdate("VNPT1")).thenReturn(Optional.of(payment));
        var tampered = vnpayParams("VNPT1", "20000000", "00", "00", "555");
        tampered.put("vnp_Amount", "100");
        assertEquals("97", service.handleVnpayCallback(tampered).rspCode());
        assertEquals("01", service.handleVnpayCallback(vnpayParams("NOPE", "20000000", "00", "00", "1")).rspCode());
        assertEquals("04", service.handleVnpayCallback(vnpayParams("VNPT1", "100", "00", "00", "1")).rspCode());
        assertEquals(PaymentStatus.PENDING, payment.getStatus());
        assertEquals(BigDecimal.ZERO, wallet.getBalance());
        verify(transactions, never()).save(any());
    }

    @Test
    void vnpayFailureKeepsPendingSoLaterSuccessStillCounts() {
        PaymentEntity payment = vnpayPending();
        when(payments.findByGatewayTxnIdForUpdate("VNPT1")).thenReturn(Optional.of(payment));

        assertEquals("00", service.handleVnpayCallback(vnpayParams("VNPT1", "20000000", "24", "02", "0")).rspCode());
        assertEquals(PaymentStatus.PENDING, payment.getStatus());

        assertEquals("00", service.handleVnpayCallback(vnpayParams("VNPT1", "20000000", "00", "00", "777")).rspCode());
        assertEquals(PaymentStatus.SUCCESS, payment.getStatus());
        assertEquals(new BigDecimal("200000"), wallet.getBalance());
    }

    @Test
    void vnpayResponseCodeOkButTransactionStatusNotOkIsNotSuccess() {
        PaymentEntity payment = vnpayPending();
        when(payments.findByGatewayTxnIdForUpdate("VNPT1")).thenReturn(Optional.of(payment));

        service.handleVnpayCallback(vnpayParams("VNPT1", "20000000", "00", "01", "9"));

        assertEquals(PaymentStatus.PENDING, payment.getStatus());
        assertEquals(BigDecimal.ZERO, wallet.getBalance());
    }

    @Test
    void mockConfirmAndGenericWebhookCannotSettleAVnpayPayment() {
        PaymentEntity payment = vnpayPending();
        when(payments.findByIdForUpdate(payment.getId())).thenReturn(Optional.of(payment));
        when(payments.findByGatewayTxnIdForUpdate("VNPT1")).thenReturn(Optional.of(payment));
        ReflectionTestUtils.setField(service, "mockEnabled", true);
        var accounts = mock(UserAccountRepository.class);
        var account = com.carepath.entities.UserAccountEntity.builder().patient(payment.getPatient()).build();
        when(accounts.findById(any())).thenReturn(Optional.of(account));
        ReflectionTestUtils.setField(service, "userAccountRepository", accounts);

        assertEquals(ErrorCode.PAYMENT_NOT_FOUND, assertThrows(AppException.class,
                () -> service.confirmMockPayment(payment.getId().toString(), UUID.randomUUID(), true)).getErrorCode());
        String body = "{\"eventId\":\"e1\",\"gatewayTxnId\":\"VNPT1\",\"status\":\"SUCCESS\",\"amount\":200000}";
        assertEquals(ErrorCode.INVALID_KEY, assertThrows(AppException.class,
                () -> service.handleGatewayWebhook(service.sign(body), body)).getErrorCode());
        assertEquals(PaymentStatus.PENDING, payment.getStatus());
        assertEquals(BigDecimal.ZERO, wallet.getBalance());
    }

    @Test
    void unconfiguredVnpayIsRejectedAndMockDisabledIsRejected() {
        var unconfigured = new PaymentWalletService(payments, new WalletLedger(wallets, transactions), transactions, events,
                appointments, mock(UserAccountRepository.class), mock(HospitalStaffRepository.class),
                new VnpayGateway().configure("", "", "", "", 15));
        ReflectionTestUtils.setField(unconfigured, "mockEnabled", false);
        UUID account = UUID.randomUUID();
        assertEquals(ErrorCode.VNPAY_NOT_CONFIGURED, assertThrows(AppException.class,
                () -> unconfigured.createOnlinePayment("x", account, "VNPAY", "127.0.0.1")).getErrorCode());
        // Không chỉ định cổng và VNPay chưa cấu hình => rơi về mock, mà mock đang tắt.
        assertEquals(ErrorCode.MOCK_GATEWAY_DISABLED, assertThrows(AppException.class,
                () -> unconfigured.createOnlinePayment("x", account, null, "127.0.0.1")).getErrorCode());
    }
}
