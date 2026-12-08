package com.carepath.dto.request;

import java.time.ZonedDateTime;

import jakarta.validation.constraints.NotNull;

public record CallNextRequest(@NotNull ZonedDateTime queueDate) {
}
