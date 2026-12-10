package com.carepath.dto.request;

import jakarta.validation.constraints.NotNull;

public record MockPaymentConfirmRequest(@NotNull Boolean success) {
}
