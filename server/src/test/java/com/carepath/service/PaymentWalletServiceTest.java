package com.carepath.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.carepath.entities.HospitalEntity;
import com.carepath.entities.HospitalWalletEntity;
import com.carepath.entities.PaymentEntity;
import com.carepath.entities.PatientEntity;
import com.carepath.entities.WalletTransactionEntity;
import com.carepath.entities.enums.PaymentChannel;
import com.carepath.entities.enums.PaymentMethod;
import com.carepath.entities.enums.PaymentStatus;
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
            appointments, mock(UserAccountRepository.class), mock(HospitalStaffRepository.class));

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
                .channel(PaymentChannel.ONLINE).status(PaymentStatus.PENDING).gatewayTxnId("T1").build();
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

        service.settlePaymentsOnCancel(appointmentId);

        assertEquals(PaymentStatus.REFUNDED, paid.getStatus());
        assertEquals(PaymentStatus.FAILED, stale.getStatus());
        assertEquals(new BigDecimal("300000"), wallet.getBalance());
        verify(transactions).save(any(WalletTransactionEntity.class));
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
}
