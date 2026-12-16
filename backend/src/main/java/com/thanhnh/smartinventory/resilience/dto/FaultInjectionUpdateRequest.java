package com.thanhnh.smartinventory.resilience.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record FaultInjectionUpdateRequest(
        @NotBlank String partner,
        @NotNull Boolean enabled,
        @Min(0) @Max(100) Integer failureRate,
        @Min(0) @Max(5000) Integer delayMs
) {
}
