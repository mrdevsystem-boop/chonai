import { Injectable, Logger } from "@nestjs/common";
import { LeadRoutingPort, LeadRoutingRequest } from "./lead-routing.port";

/**
 * Non-production stub (Owner Decision 4): logs the lead for internal
 * follow-up only. No CRM, no sales inbox, no external routing provider —
 * no network call is ever made. Clearly marked non-production; swap this
 * class for a real implementation behind LeadRoutingPort when a
 * destination is named and approved.
 */
@Injectable()
export class StubLeadRoutingProvider implements LeadRoutingPort {
  private readonly logger = new Logger(StubLeadRoutingProvider.name);

  async route(request: LeadRoutingRequest): Promise<void> {
    this.logger.log(`New business lead ${request.leadId} awaiting internal follow-up (no external routing configured)`);
  }
}
