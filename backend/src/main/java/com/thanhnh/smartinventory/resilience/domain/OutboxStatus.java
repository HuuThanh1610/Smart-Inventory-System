package com.thanhnh.smartinventory.resilience.domain;

public enum OutboxStatus {
    PENDING,
    PROCESSING,
    PUBLISHED,
    DEAD
}
