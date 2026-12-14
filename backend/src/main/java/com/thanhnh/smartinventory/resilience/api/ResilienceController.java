package com.thanhnh.smartinventory.resilience.api;

import com.thanhnh.smartinventory.common.api.ApiResponse;
import com.thanhnh.smartinventory.common.api.PageResponse;
import com.thanhnh.smartinventory.resilience.domain.OutboxEventType;
import com.thanhnh.smartinventory.resilience.domain.OutboxStatus;
import com.thanhnh.smartinventory.resilience.dto.CircuitBreakerStatusResponse;
import com.thanhnh.smartinventory.resilience.dto.FaultInjectionConfig;
import com.thanhnh.smartinventory.resilience.dto.FaultInjectionUpdateRequest;
import com.thanhnh.smartinventory.resilience.dto.OutboxEventResponse;
import com.thanhnh.smartinventory.resilience.dto.OutboxProcessResult;
import com.thanhnh.smartinventory.resilience.dto.ResilienceStatusResponse;
import com.thanhnh.smartinventory.resilience.service.ResilienceAdminService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/system/resilience")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class ResilienceController {

    private final ResilienceAdminService resilienceAdminService;

    public ResilienceController(ResilienceAdminService resilienceAdminService) {
        this.resilienceAdminService = resilienceAdminService;
    }

    @GetMapping("/status")
    public ApiResponse<ResilienceStatusResponse> status() {
        return ApiResponse.ok(resilienceAdminService.status());
    }

    @PutMapping("/fault-injection")
    public ApiResponse<FaultInjectionConfig> updateFaultInjection(@Valid @RequestBody FaultInjectionUpdateRequest request) {
        return ApiResponse.ok("Fault injection updated", resilienceAdminService.updateFaultInjection(request));
    }

    @PostMapping("/circuit-breakers/{name}/reset")
    public ApiResponse<CircuitBreakerStatusResponse> resetCircuitBreaker(@PathVariable String name) {
        return ApiResponse.ok("Circuit breaker reset", resilienceAdminService.resetCircuitBreaker(name));
    }

    @GetMapping("/outbox")
    public ApiResponse<PageResponse<OutboxEventResponse>> searchOutbox(
            @RequestParam(required = false) OutboxStatus status,
            @RequestParam(required = false) OutboxEventType eventType,
            @PageableDefault(size = 20, sort = "createdAt") Pageable pageable
    ) {
        return ApiResponse.ok(resilienceAdminService.searchOutbox(status, eventType, pageable));
    }

    @PostMapping("/outbox/{id}/replay")
    public ApiResponse<OutboxEventResponse> replay(@PathVariable UUID id) {
        return ApiResponse.ok("Outbox event queued for replay", resilienceAdminService.replay(id));
    }

    @PostMapping("/outbox/replay-all-dead")
    public ApiResponse<OutboxProcessResult> replayAllDead() {
        return ApiResponse.ok("Dead-letter events replayed", resilienceAdminService.replayAllDead());
    }

    @PostMapping("/outbox/process-now")
    public ApiResponse<OutboxProcessResult> processNow() {
        return ApiResponse.ok("Outbox worker executed", resilienceAdminService.processNow());
    }
}
