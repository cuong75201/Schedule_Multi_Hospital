package com.carepath.contracts;

import java.util.List;
import java.util.Map;

public interface IEmail {

    public record EmailRequest(
            String to,
            List<String> cc,
            List<String> bcc,
            String subject,
            String body,
            boolean isHtml,
            Map<String, byte[]> attachments // filename -> file bytes
    ) {
        // Convenience constructor for simple emails
        public EmailRequest(String to, String subject, String body, boolean isHtml) {
            this(to, List.of(), List.of(), subject, body, isHtml, Map.of());
        }
    }

    record EmailResponse(
            boolean isSuccess,
            String messageId,
            String errorMessage
    ) {}

    EmailResponse send(EmailRequest request);
}

