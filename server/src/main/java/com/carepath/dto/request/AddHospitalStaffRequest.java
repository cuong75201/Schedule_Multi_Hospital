package com.carepath.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AddHospitalStaffRequest(
        @NotBlank(message = "Họ tên nhân sự không được để trống")
        @Size(max = 255, message = "Họ tên tối đa 255 ký tự")
        String fullName,

        @NotBlank(message = "Vai trò không được để trống")
        String role,

        String userAccountId
) {
}
