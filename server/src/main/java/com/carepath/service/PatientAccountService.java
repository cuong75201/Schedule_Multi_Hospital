package com.carepath.service;

import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Base64;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.carepath.configuration.NotificationTemplateCode;
import com.carepath.contracts.IPatientAccountService;
import com.carepath.contracts.IEmail.EmailRequest;
import com.carepath.entities.enums.NotificationChannel;
import com.carepath.exception.AppException;
import com.carepath.exception.ErrorCode;
import com.carepath.redis.VerifycationCodeStore;
import com.carepath.repository.PatientRepository;
import com.carepath.repository.UserAccountRepository;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class PatientAccountService implements IPatientAccountService {
    private final UserAccountRepository userRepository;
    private final VerifycationCodeStore verificationCodeStore;
    private final NotificationOutboxService notificationOutboxService;
    private final SecureRandom random = new SecureRandom();
    private static final String HMAC_ALGORITHM = "HmacSHA256";

    @Value("${app.otp.hmac-secret}")
    private String otpHmacSecret;


    @Override
    public void confirmDataResponsibility(String patientId, boolean accepted) {
        // TODO Auto-generated method stub
        throw new UnsupportedOperationException("Unimplemented method 'confirmDataResponsibility'");
    }

    @Override
    @Transactional
    public UserAccount verifyAccountbyEmailOtp(String accountId, String otp) {
        if (otp == null || !otp.matches("[0-9]{6}")) {
            throw new AppException(ErrorCode.INVALID_EMAIL_OTP);
        }
        if (accountId == null) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        UUID id;
        try {
            id = UUID.fromString(accountId);
        } catch (IllegalArgumentException e) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        var account = userRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        var patient = account.getPatient();
        String email = patient.getEmail();
        if (email == null || email.isBlank()) {
            throw new AppException(ErrorCode.ACCOUNT_EMAIL_MISSING);
        }

        if (!verificationCodeStore.verifyAndConsumeOtp(id, computeOtpHmac(id, email, otp))) {
            throw new AppException(ErrorCode.INVALID_EMAIL_OTP);
        }

        LocalDateTime verifiedAt = LocalDateTime.now();
        account.setVerified(true);
        account.setVerifiedAt(verifiedAt);

        ZoneId zone = ZoneId.systemDefault();
        return new UserAccount(
                id.toString(),
                patient.getId().toString(),
                account.getUsername(),
                true,
                verifiedAt.atZone(zone),
                account.getStatus().name(),
                account.getCreatedAt().atZone(zone));
    }

    @Transactional
    public UserAccount updateUserAccount(String phone, String email, String gender, LocalDate dateOfBirth,
            UUID accountId) {
        return updateUserAccount(phone, email, gender, dateOfBirth, accountId, false);
    }

    @Transactional
    public UserAccount updateUserAccount(String phone, String email, String gender, LocalDate dateOfBirth,
            UUID accountId, boolean isGoogleAuth) {
        var account = userRepository.findByIdForUpdate(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        var patient = account.getPatient();

        if (phone != null) {
            patient.setPhone(phone.strip());
        }
        if (email != null) {
            String updatedEmail = email.strip();
            if (!Objects.equals(patient.getEmail(), updatedEmail)) {
                if (isGoogleAuth) {
                    throw new AppException(ErrorCode.GOOGLE_EMAIL_CHANGE_NOT_ALLOWED);
                }
                patient.setEmail(updatedEmail);
                account.setVerified(false);
                account.setVerifiedAt(null);
            }
        }
        if (gender != null) {
            patient.setGender(gender.strip());
        }
        if (dateOfBirth != null) {
            patient.setDateOfBirth(dateOfBirth);
        }

        ZoneId zone = ZoneId.systemDefault();
        return new UserAccount(
                account.getId().toString(),
                patient.getId().toString(),
                account.getUsername(),
                account.isVerified(),
                account.getVerifiedAt() == null ? null : account.getVerifiedAt().atZone(zone),
                account.getStatus().name(),
                account.getCreatedAt().atZone(zone));
    }

    public boolean sendOtp(UUID accountId) {
        var account = userRepository.findById(accountId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        String email = account.getPatient().getEmail();
        if (email == null || email.isBlank()) {
            throw new AppException(ErrorCode.ACCOUNT_EMAIL_MISSING);
        }

        if (!verificationCodeStore.tryStartCooldown(accountId)) {
            return false;
        }
        String otp = generateOtp();
        String otpHmac = computeOtpHmac(accountId, email, otp);
        verificationCodeStore.saveOtp(accountId, otpHmac);
        sendOtpEmail(otp, account.getPatient().getId());
        return true;

    }

    private String generateOtp() {
        return String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
    }

    private String computeOtpHmac(UUID accountId, String email, String otp) {
        byte[] key = Base64.getDecoder().decode(otpHmacSecret);
        byte[] message = (accountId + ":" + email.strip() + ":" + otp)
                .getBytes(StandardCharsets.UTF_8);

        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(key, HMAC_ALGORITHM));
            return Base64.getEncoder().encodeToString(mac.doFinal(message));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Unable to compute OTP HMAC", e);
        }
    }

    private void sendOtpEmail(String otp, UUID accountId) {

        NotificationTemplateCode.OTP_Data payload = new NotificationTemplateCode.OTP_Data(otp);

        notificationOutboxService.enqueue(
            null, // hospitalId
            accountId.toString(), // patientId
            NotificationChannel.EMAIL,
            NotificationTemplateCode.OTP_EMAIL.name(),
            payload
        );

        // MimeMessage message = mailSender.createMimeMessage();
        // MimeMessageHelper helper = new MimeMessageHelper(message, "UTF-8");

        // helper.setFrom(mailFrom, "CarePath");
        // helper.setTo(email);
        // helper.setSubject("Mã xác thực CarePath");

        // String html = """
        //         <!doctype html>
        //         <html lang="vi">
        //         <head>
        //           <meta charset="UTF-8">
        //           <meta name="viewport" content="width=device-width, initial-scale=1">
        //           <title>Mã xác thực CarePath</title>
        //         </head>
        //         <body style="margin:0;padding:0;background-color:#f5f8fc;font-family:Arial,sans-serif">
        //           <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" border="0"
        //                  style="background-color:#f5f8fc">
        //             <tr>
        //               <td align="center" style="padding:32px 12px">
        //                 <!--[if mso]><table role="presentation" width="480" align="center" cellpadding="0"
        //                     cellspacing="0" border="0"><tr><td><![endif]-->
        //                 <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" border="0"
        //                        style="max-width:480px;background-color:#ffffff;border:1px solid #cdd9e9">
        //                   <tr>
        //                     <td style="padding:20px 24px;background-color:#1948a6">
        //                       <h1 style="margin:0;color:#ffffff;font-size:22px;line-height:30px">
        //                         Xác thực email CarePath
        //                       </h1>
        //                     </td>
        //                   </tr>
        //                   <tr>
        //                     <td style="padding:24px;color:#102e70">
        //                       <p style="margin:0 0 8px;font-size:16px;line-height:24px">
        //                         Mã xác thực của bạn là:
        //                       </p>
        //                       <p align="center" style="margin:0;padding:12px 16px;background-color:#dce8ff;
        //                                 color:#102e70;text-align:center;
        //                                 font-size:36px;line-height:44px;font-weight:700;letter-spacing:4px">%s</p>
        //                       <p style="margin:20px 0 0;color:#526582;font-size:14px;line-height:22px">
        //                         Mã có hiệu lực trong <strong>5 phút</strong>. Không chia sẻ mã này với người khác.
        //                       </p>
        //                     </td>
        //                   </tr>
        //                 </table>
        //                 <!--[if mso]></td></tr></table><![endif]-->
        //               </td>
        //             </tr>
        //           </table>
        //         </body>
        //         </html>
        //         """.formatted(otp);

        // helper.setText(html, true);
        // mailSender.send(message);
    }


}
