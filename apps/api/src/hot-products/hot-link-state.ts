import { Injectable } from "@nestjs/common";

/**
 * Process-local result of the once-per-refresh health gate for the
 * Accesstrade-wrapped Tiki link (ARCHITECTURE.md "Effective link"). The
 * refresh job writes it; the public/admin read path reads it. Starts
 * `false` ("unknown -> serve direct") so a freshly-booted API never ships a
 * wrapped link before the first check has actually passed — the scheduler
 * runs the check at boot, immediately. The Admin override is unaffected.
 */
@Injectable()
export class HotLinkState {
  private healthy = false;
  private checkedAt: Date | null = null;

  setAffiliateHealthy(healthy: boolean): void {
    this.healthy = healthy;
    this.checkedAt = new Date();
  }

  isAffiliateHealthy(): boolean {
    return this.healthy;
  }

  getCheckedAt(): Date | null {
    return this.checkedAt;
  }
}
