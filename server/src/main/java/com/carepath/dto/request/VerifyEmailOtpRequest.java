package com.carepath.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record VerifyEmailOtpRequest(
        @NotNull(message = "Mã OTP là bắt buộc")
        @Pattern(regexp = "[0-9]{6}", message = "Mã OTP phải có đúng 6 chữ số")
        String otp) {
}
