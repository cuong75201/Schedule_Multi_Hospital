package com.carepath.service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;

import com.carepath.configuration.NotificationTemplateCode;
import com.carepath.contracts.IEmail.EmailRequest;
import com.carepath.contracts.INotificationOutboxService.NotificationOutbox;
import com.carepath.entities.NotificationOutboxEntity;
import com.carepath.entities.enums.NotificationChannel;
import com.carepath.repository.PatientRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class NotificationOutboxWorker {
    private final NotificationOutboxService notificationOutboxService;
    private final EmailService emailService;
    private final SpringTemplateEngine templateEngine; 
    private final PatientRepository patientRepository;

    private record NotificationOutboxSendResult(boolean isSuccess, String errorMessage) {}
            

    @Scheduled(fixedDelay = 5000)
    public void processOutbox() {
        // Lấy danh sách các outbox chưa gửi
        List<NotificationOutbox> pendingOutboxes = notificationOutboxService.retryPending(10);

        for (NotificationOutbox outbox : pendingOutboxes) {
            try {
                // Gửi thông báo dựa trên channel
                NotificationOutboxSendResult result = sendNotification(outbox);

                if (result.isSuccess()) {
                    notificationOutboxService.markSent(outbox.id());
                } else {
                    notificationOutboxService.markFailed(outbox.id(),
                            result.errorMessage() != null ? result.errorMessage() : "Unknown error");
                }
            } catch (Exception e) {
                notificationOutboxService.markFailed(outbox.id(), e.getMessage());
            }
        }
    }

    private NotificationOutboxSendResult sendNotification(NotificationOutbox outbox) {
        switch (outbox.channel()) {
            case EMAIL:
                return sendEmail(outbox);
            case SMS:
                return sendSms(outbox);
            case PUSH:
                return sendPushNotification(outbox);
            default:
                throw new IllegalArgumentException(
                        "Unsupported notification channel: " + outbox.channel());
        }
    }

    private NotificationOutboxSendResult sendPushNotification(NotificationOutbox outbox) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'sendPushNotification'");
    }

    private NotificationOutboxSendResult sendSms(NotificationOutbox outbox) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'sendSms'");
    }

    private NotificationOutboxSendResult sendEmail(NotificationOutbox outbox) {
        // Lấy thông tin email từ payload

        String subject = NotificationTemplateCode.valueOf(outbox.templateCode()).getDefaultSubject();
        String body = render(outbox.channel(), outbox.templateCode(), outbox.payload());

        String toEmail = patientRepository.findById(UUID.fromString(outbox.patientId())).orElseThrow().getEmail();

        var emaiR = emailService.send(new EmailRequest(
                toEmail,
                subject,
                body,
                true
        ));

        if (emaiR.isSuccess()) {
            return new NotificationOutboxSendResult(true, null);
        } else {
            return new NotificationOutboxSendResult(false, emaiR.errorMessage());
        }
    }

    public String render(NotificationChannel channel, String templateCode, Object payload) {
        try {
            Context context = new Context();

            if (payload instanceof NotificationTemplateCode.OTP_Data) {
                NotificationTemplateCode.OTP_Data otpData = (NotificationTemplateCode.OTP_Data) payload;
                context.setVariable("otp", otpData.otp());
            } else if (payload instanceof Map) {
                // Nếu payload là Map, thêm tất cả các key-value vào context
                Map<String, Object> payloadMap = (Map<String, Object>) payload;
                for (Map.Entry<String, Object> entry : payloadMap.entrySet()) {
                    context.setVariable(entry.getKey(), entry.getValue());
                }
            } else {
                throw new IllegalArgumentException("Unsupported payload type: " + payload.getClass().getName());

            }

            // 2. Xác định đường dẫn file template dựa trên channel & templateCode
            NotificationTemplateCode codeEnum = NotificationTemplateCode.valueOf(templateCode);
            String folder = channel.name().toLowerCase(); // email, sms, push
            String extension = (channel == NotificationChannel.EMAIL) ? ".html" : ".txt";
            String templatePath = "notifications/" + folder + "/" + codeEnum.getFileName() + extension;

            // context.setVariables(variables);
            return templateEngine.process(templatePath, context);

        } catch (Exception e) {
            throw new RuntimeException("Lỗi render template: " + templateCode, e);
        }
    }


}
