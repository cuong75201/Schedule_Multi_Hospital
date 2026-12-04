package com.carepath.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

public record HandleLateArrivalRequest(
        @NotNull @Pattern(regexp = "KEEP|MOVE_TO_END|CANCEL") String action) {
}
