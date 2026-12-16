package com.thanhnh.smartinventory.resilience.dto;

public record CircuitBreakerStatusResponse(
        String name,
        String state,
        float failureRate,
        int bufferedCalls,
        int failedCalls,
        int successfulCalls,
        long notPermittedCalls
) {
}
