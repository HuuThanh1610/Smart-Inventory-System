import { http } from "./http";
import type {
  ApiResponse,
  CircuitBreakerStatus,
  FaultInjectionConfig,
  OutboxEvent,
  OutboxEventType,
  OutboxProcessResult,
  OutboxStatus,
  PageResponse,
  ResiliencePartner,
  ResilienceStatus,
} from "../types/api";

export async function getResilienceStatus(): Promise<ResilienceStatus> {
  const { data } = await http.get<ApiResponse<ResilienceStatus>>("/system/resilience/status");
  return data.data;
}

export async function updateFaultInjection(payload: {
  partner: ResiliencePartner;
  enabled: boolean;
  failureRate: number;
  delayMs: number;
}): Promise<FaultInjectionConfig> {
  const { data } = await http.put<ApiResponse<FaultInjectionConfig>>("/system/resilience/fault-injection", payload);
  return data.data;
}

export async function resetCircuitBreaker(name: string): Promise<CircuitBreakerStatus> {
  const { data } = await http.post<ApiResponse<CircuitBreakerStatus>>(
    `/system/resilience/circuit-breakers/${name}/reset`,
  );
  return data.data;
}

export async function listOutboxEvents(params: {
  status?: OutboxStatus;
  eventType?: OutboxEventType;
  page?: number;
  size?: number;
}): Promise<PageResponse<OutboxEvent>> {
  const { data } = await http.get<ApiResponse<PageResponse<OutboxEvent>>>("/system/resilience/outbox", { params });
  return data.data;
}

export async function replayOutboxEvent(id: string): Promise<OutboxEvent> {
  const { data } = await http.post<ApiResponse<OutboxEvent>>(`/system/resilience/outbox/${id}/replay`);
  return data.data;
}

export async function replayAllDeadOutbox(): Promise<OutboxProcessResult> {
  const { data } = await http.post<ApiResponse<OutboxProcessResult>>("/system/resilience/outbox/replay-all-dead");
  return data.data;
}

export async function processOutboxNow(): Promise<OutboxProcessResult> {
  const { data } = await http.post<ApiResponse<OutboxProcessResult>>("/system/resilience/outbox/process-now");
  return data.data;
}
