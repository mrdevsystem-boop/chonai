import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { ResponseInterceptor } from "./common/interceptors/response.interceptor";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";
import { AppConfig } from "./config/configuration";
import { MetricsLoggingInterceptor } from "./observability/metrics-logging.interceptor";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Security hardening (SLICE_01_SECURITY_HARDENING_REPORT.md §3): standard
  // HTTP security headers, safe in any environment, no product-scope impact.
  app.use(helmet());

  const config = app.get(ConfigService<AppConfig, true>);
  // Local-dev CORS allowlist only — never a production/infra choice. Origins
  // come from config.corsOrigins (env `CORS_ORIGINS`), defaulting to this
  // repo's own User Web (3000) / Admin Web (3001) dev servers.
  app.enableCors({ origin: config.get("corsOrigins", { infer: true }), credentials: true });

  // /metrics and /health live outside /api/v1 — Slice 09 Owner Decision 2,
  // the standard convention for scrape/probe endpoints (not part of the
  // versioned product API surface).
  app.setGlobalPrefix("api/v1", { exclude: ["metrics", "health", "health/ready"] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalInterceptors(new ResponseInterceptor(), app.get(MetricsLoggingInterceptor));
  app.useGlobalFilters(new HttpExceptionFilter());

  await app.listen(config.get("port", { infer: true }));
}
bootstrap();
