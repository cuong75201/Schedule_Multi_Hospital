package com.carepath.dto.request;

import java.time.ZonedDateTime;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record ReorderQueueRequest(@NotNull ZonedDateTime queueDate, @NotNull List<@NotBlank String> orderedIds) {
}
