package com.carepath.dto.request;

import java.time.ZonedDateTime;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record CallQueueByPositionRequest(@NotNull ZonedDateTime queueDate, @NotNull @Positive Integer position) {
}
