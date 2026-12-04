package com.carepath.dto.request;

import com.carepath.entities.enums.AppointmentStatus;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record TransitionAppointmentRequest(@NotNull AppointmentStatus toStatus, @Size(max = 255) String note) {
}
