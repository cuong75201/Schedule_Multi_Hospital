package com.carepath.service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.contracts.IPaymentWalletService;
import com.carepath.entities.AppointmentEntity;
import com.carepath.entities.PaymentEntity;
import com.carepath.entities.PaymentWebhookEventEntity;
import com.carepath.entities.WalletTransactionEntity;
import com.carepath.entities.enums.AppointmentStatus;
import com.carepath.entities.enums.PaymentChannel;
import com.carepath.entities.enums.PaymentMethod;
import com.carepath.entities.enums.PaymentStatus;
import com.carepath.entities.enums.WalletTxType;
import com.carepath.entities.enums.WebhookEventStatus;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.repository.AppointmentRepository;
import com.carepath.repository.HospitalStaffRepository;
import com.carepath.repository.PaymentRepository;
import com.carepath.repository.PaymentWebhookEventRepository;
import com.carepath.repository.UserAccountRepository;
import com.carepath.repository.WalletTransactionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.carepath.contracts.IPaymentGateway;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentWalletService implements IPaymentWalletService {
    private static final String HMAC = "HmacSHA256";

    private final PaymentRepository paymentRepository;
    private final WalletLedger ledger;
    private final WalletTransactionRepository transactionRepository;
    private final PaymentWebhookEventRepository webhookRepository;
    private final AppointmentRepository appointmentRepository;
    private final UserAccountRepository userAccountRepository;
    private final HospitalStaffRepository staffRepository;
    private final PaymentGatewayFactory gatewayFactory;
    // Boot 4 không còn bean Jackson 2 ObjectMapper; dùng bản cục bộ như AuthEntryPointJwt.
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${app.payment.webhook-secret}")
    private String webhookSecret;
    @Value("${app.payment.mock-enabled:false}")
    private boolean mockEnabled;

    @Value("${app.payment.expire-minutes:15}")
    private long defaultExpireMinutes;

    @Override
    @Transactional
    public OnlinePaymentIntent createOnlinePayment(String appointmentId, UUID accountId, String provider, String clientIp) {
        if (provider == null || provider.isBlank()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        try {
            IPaymentGateway.PaymentProvider.valueOf(provider.toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.PAYMENT_PROVIDER_NOT_SUPPORTED);
        }

        AppointmentEntity appointment = ownedAppointment(appointmentId, accountId, true);
        BigDecimal amount = appointment.getService().getPrice();
        if (!isPayable(appointment) || amount == null || amount.signum() <= 0
                || paymentRepository.existsByAppointment_IdAndStatusIn(appointment.getId(), List.of(PaymentStatus.SUCCESS))) {
            throw new AppException(ErrorCode.PAYMENT_NOT_ALLOWED);
        }



        var pending = paymentRepository.findFirstByAppointment_IdAndChannelAndStatusOrderByCreatedAtDesc(
                appointment.getId(), PaymentChannel.ONLINE, PaymentStatus.PENDING);
        PaymentEntity payment = null;
        if (pending.isPresent()) {
            PaymentEntity existing = pending.get();
            // boolean reusable = provider.equalsIgnoreCase(existing.getGatewayProvider())
            //         && (!VNPAY.equalsIgnoreCase(provider) || existing.getCreatedAt()
            //                 .plusMinutes(gatewayFactory.getGateway(IPaymentGateway.PaymentProvider.VNPAY).expireMinutes())
            //                 .isAfter(LocalDateTime.now()));
            boolean reusable = provider.equalsIgnoreCase(existing.getGatewayProvider())
                    && (!IPaymentGateway.PaymentProvider.VNPAY.name().equalsIgnoreCase(provider) || existing.getCreatedAt()
                            .plusMinutes(defaultExpireMinutes)
                            .isAfter(LocalDateTime.now()));
            if (reusable) {
                payment = existing;
            } else {
                existing.setStatus(PaymentStatus.FAILED);
            }
        }
        if (payment == null) {
            payment = paymentRepository.saveAndFlush(PaymentEntity.builder()
                    .hospital(appointment.getHospital())
                    .patient(appointment.getPatient())
                    .appointment(appointment)
                    .amount(amount)
                    .method(PaymentMethod.ONLINE_GATEWAY)
                    .channel(PaymentChannel.ONLINE)
                    .status(PaymentStatus.PENDING)
                    .gatewayProvider(provider.toUpperCase())
                    .gatewayTxnId(provider + UUID.randomUUID().toString().replace("-", ""))
                    .build());
        }

        IPaymentGateway gateway = gatewayFactory.getGateway(IPaymentGateway.PaymentProvider.valueOf(provider.toUpperCase()));

        IPaymentGateway.PaymentRequest request = new IPaymentGateway.PaymentRequest(
            payment.getGatewayTxnId(),
            amount.longValue(),
            "Thanh toan lich kham " + payment.getGatewayTxnId(),
            clientIp == null || clientIp.isBlank() ? "127.0.0.1" : clientIp,
            gateway.getReturnUrl(),
            null
        );

        IPaymentGateway.PaymentResponse response = gateway.createPayment(request);
        
        return new OnlinePaymentIntent(toPayment(payment), response.paymentUrl(), response.qrCodeUrl());
    }

    @Override
    public PaymentGatewayResponse handlePaymentGatewayCallback(String provider, Map<String, String> params) {
        if (provider == null || provider.isBlank()) {
            throw new AppException(ErrorCode.PAYMENT_PROVIDER_NOT_SUPPORTED);
        }

        try {
            IPaymentGateway.PaymentProvider.valueOf(provider.toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.PAYMENT_PROVIDER_NOT_SUPPORTED);
        }


        IPaymentGateway gateway = gatewayFactory.getGateway(IPaymentGateway.PaymentProvider.valueOf(provider.toUpperCase()));

        Map<String, Object> payload = new java.util.HashMap<>();
        payload.putAll(params);
        IPaymentGateway.CallbackResult result = gateway.verifyCallback(Map.of(), payload);

        return processGatewayResult(provider, result, payload);
    }

    @Override
    @Transactional
    public PaymentGatewayResponse handlePaymentGatewayWebhook(String provider, Map<String, String> headers, Map<String, Object> payload) {
        if (provider == null || provider.isBlank()) throw new AppException(ErrorCode.PAYMENT_PROVIDER_NOT_SUPPORTED);
        IPaymentGateway gateway;
        try {
            gateway = gatewayFactory.getGateway(IPaymentGateway.PaymentProvider.valueOf(provider.toUpperCase()));
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.PAYMENT_PROVIDER_NOT_SUPPORTED);
        }
        IPaymentGateway.CallbackResult result = gateway.verifyCallback(headers, payload);
        if (!result.isSuccess()) {
            return new PaymentGatewayResponse(result.orderId(), result.transactionId(), result.amount(), false,
                    "Webhook ignored", PayMentCode.SUCCESS);
        }
        return processGatewayResult(provider, result, payload);
    }

    private PaymentGatewayResponse processGatewayResult(String provider, IPaymentGateway.CallbackResult result, Map<String, Object> payload) {

        if (!result.isSuccess()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        PaymentEntity payment = paymentRepository.findByGatewayTxnIdForUpdate(result.orderId()).orElse(null);
        if (payment == null || !provider.equalsIgnoreCase(payment.getGatewayProvider())) {
            return new PaymentGatewayResponse(result.orderId(), result.transactionId(), result.amount(), false, "Order not found or provider mismatch", PayMentCode.NOT_FOUND);
        }

        if (result.amount() == null || payment.getAmount().compareTo(result.amount()) != 0 || !provider.equalsIgnoreCase(payment.getGatewayProvider())) {
            return new PaymentGatewayResponse(result.orderId(), result.transactionId(), result.amount(), false, "Invalid amount or provider", PayMentCode.INVALID_AMOUNT);
        }

        boolean wasPending = payment.getStatus() == PaymentStatus.PENDING;
        boolean success = result.isSuccess();
        String eventId = payment.getGatewayTxnId() + ":" + result.transactionId() + ":" + (success ? "SUCCESS" : "FAILED");
        processEvent(provider.toUpperCase(), eventId, payment, success, payload, false);

        return 
            wasPending
                ? new PaymentGatewayResponse(result.orderId(), result.transactionId(), result.amount(), true, "Payment processed successfully", PayMentCode.SUCCESS)
                : new PaymentGatewayResponse(result.orderId(), result.transactionId(), result.amount(), false, "Order already confirmed", PayMentCode.ALREADY_CONFIRMED);
    }

    private static boolean isPayable(AppointmentEntity appointment) {
        AppointmentStatus s = appointment.getStatus();
        return s != AppointmentStatus.CANCELLED && s != AppointmentStatus.NO_SHOW && s != AppointmentStatus.RESCHEDULED;
    }

    @Override
    @Transactional
    public Payment createCounterPayment(UUID hospitalId, String appointmentId, UUID staffId) {
        AppointmentEntity appointment = appointmentRepository
                .findByIdAndHospitalIdForUpdate(parse(appointmentId), hospitalId)
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
        AppointmentStatus status = appointment.getStatus();
        boolean checkedIn = status == AppointmentStatus.CHECKED_IN || status == AppointmentStatus.WAITING
                || status == AppointmentStatus.IN_PROGRESS || status == AppointmentStatus.COMPLETED;
        BigDecimal amount = appointment.getService().getPrice();
        if (!checkedIn || amount == null || amount.signum() <= 0
                || paymentRepository.existsByAppointment_IdAndStatusIn(appointment.getId(), List.of(PaymentStatus.SUCCESS))) {
            throw new AppException(ErrorCode.PAYMENT_NOT_ALLOWED);
        }
        // Bệnh nhân bỏ dở thanh toán online: huỷ giao dịch chờ để cổng không thu thêm sau khi đã trả tiền mặt.
        failPending(appointment.getId());
        PaymentEntity payment = paymentRepository.save(PaymentEntity.builder()
                .hospital(appointment.getHospital())
                .patient(appointment.getPatient())
                .appointment(appointment)
                .amount(amount)
                .method(PaymentMethod.CASH_AT_COUNTER)
                .channel(PaymentChannel.COUNTER)
                .status(PaymentStatus.SUCCESS)
                .paidAt(LocalDateTime.now())
                .collectedBy(staffRepository.getReferenceById(staffId))
                .build());
        return toPayment(payment);
    }

    @Override
    @Transactional(readOnly = true)
    public Payment getPaymentForAccount(String appointmentId, UUID accountId) {
        AppointmentEntity appointment = ownedAppointment(appointmentId, accountId);
        return paymentRepository.findFirstByAppointment_IdOrderByCreatedAtDesc(appointment.getId())
                .map(PaymentWalletService::toPayment).orElse(null);
    }

    @Override
    @Transactional
    public void handleGatewayWebhook(String signature, String rawBody) {
        // if (webhookSecret.isBlank() || signature == null || !MessageDigest.isEqual(
        //         sign(rawBody).getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8))) {
        //     throw new AppException(ErrorCode.INVALID_WEBHOOK_SIGNATURE);
        // }
        // Map<String, Object> payload;
        // try {
        //     payload = objectMapper.readValue(rawBody, new com.fasterxml.jackson.core.type.TypeReference<>() {});
        // } catch (Exception e) {
        //     throw new AppException(ErrorCode.INVALID_KEY);
        // }
        // String eventId = text(payload.get("eventId"));
        // String txn = text(payload.get("gatewayTxnId"));
        // String status = text(payload.get("status"));
        // BigDecimal amount = decimal(payload.get("amount"));
        // if (eventId == null || txn == null || amount == null || !("SUCCESS".equals(status) || "FAILED".equals(status))) {
        //     throw new AppException(ErrorCode.INVALID_KEY);
        // }
        // PaymentEntity payment = paymentRepository.findByGatewayTxnIdForUpdate(txn)
        //         .orElseThrow(() -> new AppException(ErrorCode.PAYMENT_NOT_FOUND));
        // if (payment.getAmount().compareTo(amount) != 0 || !MOCK.equals(payment.getGatewayProvider())) {
        //     throw new AppException(ErrorCode.INVALID_KEY);
        // }
        // processEvent(MOCK, eventId, payment, "SUCCESS".equals(status), payload, true);
    }

    private static String text(Object value) {
        return value instanceof String str && !str.isBlank() ? str : null;
    }

    private static BigDecimal decimal(Object value) {
        try {
            return value instanceof Number || value instanceof String ? new BigDecimal(value.toString()) : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    @Override
    @Transactional
    public Payment confirmMockPayment(String paymentId, UUID accountId, boolean success) {
        throw new AppException(ErrorCode.MOCK_GATEWAY_DISABLED);
        // if (!mockEnabled) {
        //     throw new AppException(ErrorCode.MOCK_GATEWAY_DISABLED);
        // }
        // PaymentEntity payment = paymentRepository.findByIdForUpdate(parse(paymentId))
        //         .orElseThrow(() -> new AppException(ErrorCode.PAYMENT_NOT_FOUND));
        // UUID patientId = userAccountRepository.findById(accountId)
        //         .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATE)).getPatient().getId();
        // // Chỉ giao dịch của cổng giả lập mới tự xác nhận được; giao dịch VNPay chỉ đổi trạng thái qua callback có chữ ký.
        // if (!payment.getPatient().getId().equals(patientId) || payment.getChannel() != PaymentChannel.ONLINE
        //         || !MOCK.equals(payment.getGatewayProvider())) {
        //     throw new AppException(ErrorCode.PAYMENT_NOT_FOUND);
        // }
        // Map<String, Object> payload = Map.of("gatewayTxnId", payment.getGatewayTxnId(),
        //         "status", success ? "SUCCESS" : "FAILED", "amount", payment.getAmount(), "source", "mock-confirm");
        // processEvent(MOCK, "mock-" + UUID.randomUUID(), payment, success, payload, true);
        // return toPayment(payment);
    }

    /** Ghi sự kiện (unique provider+eventId chống xử lý trùng) rồi áp dụng kết quả lên payment và ví. */
    private void processEvent(String provider, String eventId, PaymentEntity payment, boolean success,
            Map<String, Object> payload, boolean failureIsFinal) {
        if (webhookRepository.existsByProviderAndEventId(provider, eventId)) {
            return;
        }
        WebhookEventStatus outcome = WebhookEventStatus.IGNORED;
        if (payment.getStatus() == PaymentStatus.PENDING) {
            if (success && payment.getAppointment() != null && !isPayable(payment.getAppointment())) {
                // Lịch đã hủy/vắng mặt/đổi lịch mà cổng vẫn báo đã thu: không ghi doanh thu cho bệnh viện,
                // chuyển REFUNDED để cổng thanh toán thật hoàn tiền cho bệnh nhân.
                payment.setStatus(PaymentStatus.REFUNDED);
                payment.setPaidAt(LocalDateTime.now());
                outcome = WebhookEventStatus.PROCESSED;
            } else if (success) {
                payment.setStatus(PaymentStatus.SUCCESS);
                payment.setPaidAt(LocalDateTime.now());
                if (shouldCreditImmediately(payment.getAppointment())) {
                    creditOnlinePayment(payment, "Thanh toán online lịch hẹn");
                }
                outcome = WebhookEventStatus.PROCESSED;
            } else if (failureIsFinal) {
                payment.setStatus(PaymentStatus.FAILED);
                outcome = WebhookEventStatus.PROCESSED;
            }
            // else (VNPay): khách hủy hoặc thẻ lỗi vẫn thử lại được trên cùng mã giao dịch cho tới khi hết hạn,
            // nên giữ PENDING để lần thanh toán thành công sau đó vẫn được ghi nhận.
        } else if (success) {
            log.warn("{} reported a successful charge for payment {} that is {}: needs a manual refund (event {})",
                    provider, payment.getId(), payment.getStatus(), eventId);
        }
        try {
            webhookRepository.saveAndFlush(PaymentWebhookEventEntity.builder()
                    .provider(provider).eventId(eventId).payment(payment).rawPayload(payload)
                    .status(outcome).processedAt(LocalDateTime.now()).build());
        } catch (DataIntegrityViolationException duplicate) {
            throw new AppException(ErrorCode.CONFLICT);
        }
    }

    @Override
    @Transactional
    public void settlePaymentsOnCancel(UUID appointmentId) {
        for (PaymentEntity payment : paymentRepository.findByAppointmentAndStatusesForUpdate(appointmentId,
                List.of(PaymentStatus.PENDING, PaymentStatus.SUCCESS))) {
            if (payment.getStatus() == PaymentStatus.PENDING) {
                payment.setStatus(PaymentStatus.FAILED);
            } else if (payment.getChannel() == PaymentChannel.ONLINE) {
                payment.setStatus(PaymentStatus.REFUNDED);
                if (transactionRepository.existsByRefTypeAndRefIdAndType("PAYMENT", payment.getId().toString(),
                        WalletTxType.CREDIT_PAYMENT)) {
                    ledger.post(payment.getHospital(), WalletTxType.REFUND, payment.getAmount().negate(), "PAYMENT",
                            payment.getId().toString(), "Hoàn tiền do hủy lịch hẹn");
                }
            }
        }
    }

    @Override
    @Transactional
    public void movePayments(UUID fromAppointmentId, UUID toAppointmentId) {
        AppointmentEntity target = appointmentRepository.getReferenceById(toAppointmentId);
        paymentRepository.findByAppointmentAndStatusesForUpdate(fromAppointmentId,
                List.of(PaymentStatus.PENDING, PaymentStatus.SUCCESS)).forEach(p -> p.setAppointment(target));
    }

    @Override
    @Transactional
    public void releaseOnlinePaymentsToHospitalWallet(UUID appointmentId) {
        if (appointmentId == null) {
            return;
        }
        for (PaymentEntity payment : paymentRepository.findByAppointmentAndStatusesForUpdate(appointmentId,
                List.of(PaymentStatus.SUCCESS))) {
            if (payment.getChannel() == PaymentChannel.ONLINE) {
                AppointmentEntity appt = payment.getAppointment();
                String desc = appt != null && appt.getStatus() == AppointmentStatus.NO_SHOW
                        ? "Thanh toán online lịch hẹn (vắng mặt)"
                        : "Thanh toán online lịch hẹn (đã check-in)";
                creditOnlinePayment(payment, desc);
            }
        }
    }

    private static boolean shouldCreditImmediately(AppointmentEntity appointment) {
        if (appointment == null) {
            return true;
        }
        AppointmentStatus status = appointment.getStatus();
        return status == AppointmentStatus.CHECKED_IN
                || status == AppointmentStatus.WAITING
                || status == AppointmentStatus.IN_PROGRESS
                || status == AppointmentStatus.COMPLETED
                || status == AppointmentStatus.NO_SHOW;
    }

    private void creditOnlinePayment(PaymentEntity payment, String description) {
        String refId = payment.getId().toString();
        if (transactionRepository.existsByRefTypeAndRefIdAndType("PAYMENT", refId, WalletTxType.CREDIT_PAYMENT)) {
            return;
        }
        ledger.post(payment.getHospital(), WalletTxType.CREDIT_PAYMENT, payment.getAmount(), "PAYMENT", refId,
                description);
    }

    private void failPending(UUID appointmentId) {
        paymentRepository.findByAppointmentAndStatusesForUpdate(appointmentId, List.of(PaymentStatus.PENDING))
                .forEach(p -> p.setStatus(PaymentStatus.FAILED));
    }

    @Override
    @Transactional(readOnly = true)
    public List<WalletTransaction> listTransactions(UUID hospitalId, String type, ZonedDateTime from, ZonedDateTime to) {
        ZoneId zone = ZoneId.systemDefault();
        LocalDateTime start = from == null ? LocalDateTime.of(2000, 1, 1, 0, 0) : from.withZoneSameInstant(zone).toLocalDateTime();
        LocalDateTime end = to == null ? LocalDateTime.of(2100, 1, 1, 0, 0) : to.withZoneSameInstant(zone).toLocalDateTime();
        WalletTxType txType;
        try {
            txType = type == null || type.isBlank() ? null : WalletTxType.valueOf(type);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        var rows = txType == null
                ? transactionRepository.searchAllTypes(hospitalId, start, end)
                : transactionRepository.search(hospitalId, txType, start, end);
        return rows.stream()
                .map(PaymentWalletService::toTransaction).toList();
    }

    String sign(String body) {
        try {
            Mac mac = Mac.getInstance(HMAC);
            mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), HMAC));
            return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private AppointmentEntity ownedAppointment(String appointmentId, UUID accountId) {
        return ownedAppointment(appointmentId, accountId, false);
    }

    private AppointmentEntity ownedAppointment(String appointmentId, UUID accountId, boolean forUpdate) {
        UUID patientId = userAccountRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHENTICATE)).getPatient().getId();
        var found = forUpdate
                ? appointmentRepository.findByIdAndPatient_Id(parse(appointmentId), patientId)
                : appointmentRepository.findOneByIdAndPatient_Id(parse(appointmentId), patientId);
        return found
                .orElseThrow(() -> new AppException(ErrorCode.APPOINTMENT_NOT_FOUND));
    }

    private static UUID parse(String id) {
        try {
            return UUID.fromString(id);
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
    }

    private static ZonedDateTime zoned(LocalDateTime t) {
        return t == null ? null : t.atZone(ZoneId.systemDefault());
    }

    static Payment toPayment(PaymentEntity p) {
        return new Payment(p.getId().toString(), p.getStatus().name(), p.getChannel().name(), p.getMethod().name(),
                p.getHospital().getId().toString(), p.getPatient().getId().toString(),
                p.getAppointment() == null ? null : p.getAppointment().getId().toString(), p.getAmount(),
                p.getGatewayTxnId(), zoned(p.getPaidAt()), p.getGatewayProvider());
    }

    static WalletTransaction toTransaction(WalletTransactionEntity t) {
        return new WalletTransaction(t.getId().toString(), t.getHospital().getId().toString(), t.getType().name(),
                t.getAmount(), t.getBalanceBefore(), t.getBalanceAfter(), t.getRefType(), t.getRefId(),
                t.getDescription(), zoned(t.getCreatedAt()));
    }
}
