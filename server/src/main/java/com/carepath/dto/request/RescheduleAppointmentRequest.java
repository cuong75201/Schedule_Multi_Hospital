package com.carepath.dto.request;

import java.util.UUID;

import jakarta.validation.constraints.NotNull;

public record RescheduleAppointmentRequest(@NotNull UUID newWindowId) {
}
