import { Controller, Get, Header } from "@nestjs/common";
import { MetricsService } from "./metrics.service";

/**
 * `GET /metrics` — deliberately outside the `/api/v1` prefix (excluded in
 * `main.ts`) since Prometheus-style scrapers conventionally expect metrics
 * at the bare `/metrics` path, not under a versioned API prefix. No auth
 * guard — same posture as a production Prometheus scrape endpoint, which
 * is reached over a private network, not the public API surface.
 */
@Controller("metrics")
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  @Header("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
  async getMetrics(): Promise<string> {
    return this.metrics.registry.metrics();
  }
}
