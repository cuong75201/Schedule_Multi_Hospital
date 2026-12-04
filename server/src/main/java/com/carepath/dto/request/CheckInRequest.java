package com.carepath.dto.request;

import jakarta.validation.constraints.Size;

public record CheckInRequest(@Size(max = 255) String note) {
}
