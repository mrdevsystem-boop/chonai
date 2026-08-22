import { Injectable } from "@nestjs/common";
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from "prom-client";

/**
 * Slice 09 Owner Decision 2: real, Prometheus-compatible application-side
 * instrumentation — not a production Grafana/Prometheus platform (none is
 * required since the cloud provider is unspecified). `GET /metrics`
 * (`metrics.controller.ts`) exposes this registry in the standard
 * exposition format; any local Prometheus instance, or a bare `curl`, can
 * scrape/read it today with zero cloud dependency.
 */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();

  readonly httpRequestDuration = new Histogram({
    name: "http_request_duration_seconds",
    help: "HTTP request duration in seconds",
    labelNames: ["method", "route", "status_code"],
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [this.registry],
  });

  readonly httpRequestsTotal = new Counter({
    name: "http_requests_total",
    help: "Total HTTP requests, labeled by status code (4xx/5xx yields error rate)",
    labelNames: ["method", "route", "status_code"],
    registers: [this.registry],
  });

  readonly aiRequestDuration = new Histogram({
    name: "ai_request_duration_seconds",
    help: "AI Gateway LLM call duration in seconds",
    labelNames: ["operation", "outcome"],
    buckets: [0.1, 0.5, 1, 2, 5, 10, 20],
    registers: [this.registry],
  });

  readonly aiRequestsTotal = new Counter({
    name: "ai_requests_total",
    help: "Total AI Gateway LLM calls, labeled by operation and outcome (success/error)",
    labelNames: ["operation", "outcome"],
    registers: [this.registry],
  });

  readonly cacheOperationsTotal = new Counter({
    name: "cache_operations_total",
    help: "Total CacheService read operations, labeled by result (hit/miss)",
    labelNames: ["result"],
    registers: [this.registry],
  });

  readonly queueDepth = new Gauge({
    name: "queue_depth",
    help: "Current BullMQ job counts, labeled by queue and state (waiting/active/delayed/failed)",
    labelNames: ["queue", "state"],
    registers: [this.registry],
  });

  readonly queueJobsProcessedTotal = new Gauge({
    name: "queue_jobs_processed_total",
    help: "Cumulative queue job outcomes (mirrors the Slice 03 QueueMetricsService Redis counters)",
    labelNames: ["queue", "outcome"],
    registers: [this.registry],
  });

  readonly dbUp = new Gauge({ name: "db_up", help: "1 if a Postgres query succeeded on the last health probe, else 0", registers: [this.registry] });
  readonly redisUp = new Gauge({ name: "redis_up", help: "1 if a Redis PING succeeded on the last health probe, else 0", registers: [this.registry] });
  readonly dbActiveConnections = new Gauge({ name: "db_active_connections", help: "Active Postgres connections for this database (pg_stat_activity)", registers: [this.registry] });

  constructor() {
    // Node.js process metrics (memory, CPU, event loop lag, GC) — standard
    // prom-client defaults, no cloud dependency.
    collectDefaultMetrics({ register: this.registry });
  }

  observeHttpRequest(method: string, route: string, statusCode: number, durationSeconds: number): void {
    const labels = { method, route, status_code: String(statusCode) };
    this.httpRequestDuration.observe(labels, durationSeconds);
    this.httpRequestsTotal.inc(labels);
  }

  observeAiCall(operation: string, outcome: "success" | "error", durationSeconds: number): void {
    const labels = { operation, outcome };
    this.aiRequestDuration.observe(labels, durationSeconds);
    this.aiRequestsTotal.inc(labels);
  }

  recordCacheResult(result: "hit" | "miss"): void {
    this.cacheOperationsTotal.inc({ result });
  }
}
