package com.carepath.configuration;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

@Getter
@RequiredArgsConstructor
public enum NotificationTemplateCode {
    APPOINTMENT_CONFIRMED("appointment-confirmed", "Xác nhận đặt lịch khám"),
    APPOINTMENT_CANCELLED("appointment-cancelled", "Thông báo hủy lịch khám"),
    APPOINTMENT_REMINDER("appointment-reminder", "Nhắc lịch khám sắp tới"),
    OTP_EMAIL("otp-email", "Mã xác thực OTP");

    private final String fileName;       // Tên file template tương ứng
    private final String defaultSubject; // Tiêu đề mặc định (dùng cho Email/Push)

    public record OTP_Data(String otp) {}
}

