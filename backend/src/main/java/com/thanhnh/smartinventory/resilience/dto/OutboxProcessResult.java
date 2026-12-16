package com.thanhnh.smartinventory.resilience.dto;

public record OutboxProcessResult(
        int claimed,
        int published,
        int retried,
        int dead
) {
}
