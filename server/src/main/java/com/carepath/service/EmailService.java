package com.carepath.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import com.carepath.contracts.IEmail;

import jakarta.mail.internet.MimeMessage;
import jakarta.mail.util.ByteArrayDataSource;
import lombok.RequiredArgsConstructor;


@Service
@RequiredArgsConstructor
public class EmailService implements IEmail {

    private final JavaMailSender mailSender;

    @Value("${app.mail.from}")
    private String mailFrom;


    @Override
    public EmailResponse send(EmailRequest request) {
        MimeMessage mimeMessage = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, "UTF-8");


        try {
            helper.setFrom(mailFrom);
            helper.setTo(request.to());
            if (!request.cc().isEmpty()) {
                helper.setCc(request.cc().toArray(new String[0]));
            }
            if (!request.bcc().isEmpty()) {
                helper.setBcc(request.bcc().toArray(new String[0]));
            }
            helper.setSubject(request.subject());
            helper.setText(request.body(), request.isHtml());

            // Attach files if any
            for (var entry : request.attachments().entrySet()) {
                helper.addAttachment(entry.getKey(), new ByteArrayDataSource(entry.getValue(), "application/octet-stream"));
            }

            mailSender.send(mimeMessage);
            return new EmailResponse(true, mimeMessage.getMessageID(), null);
        } catch (Exception e) {
            return new EmailResponse(false, null, e.getMessage());
        }
    }

    
}
