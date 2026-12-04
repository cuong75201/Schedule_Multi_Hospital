package com.carepath.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SetAppointmentPriorityRequest(@NotNull Boolean priority, @Size(max = 255) String reason) {
}
