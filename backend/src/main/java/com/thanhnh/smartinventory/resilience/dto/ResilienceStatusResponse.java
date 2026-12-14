package com.thanhnh.smartinventory.resilience.dto;

import java.util.List;
import java.util.Map;

public record ResilienceStatusResponse(
        List<CircuitBreakerStatusResponse> circuitBreakers,
        Map<String, Long> outboxCounts,
        Map<String, FaultInjectionConfig> faultInjection
) {
}
