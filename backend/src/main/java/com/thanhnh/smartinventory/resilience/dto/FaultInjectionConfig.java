package com.thanhnh.smartinventory.resilience.dto;

public record FaultInjectionConfig(
        boolean enabled,
        int failureRate,
        int delayMs
) {
    public static FaultInjectionConfig disabled() {
        return new FaultInjectionConfig(false, 0, 0);
    }

    public FaultInjectionConfig normalized() {
        int rate = Math.max(0, Math.min(100, failureRate));
        int delay = Math.max(0, Math.min(5000, delayMs));
        return new FaultInjectionConfig(enabled, rate, delay);
    }
}
