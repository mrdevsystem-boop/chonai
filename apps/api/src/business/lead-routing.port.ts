/**
 * External integration boundary (IMPLEMENTATION_PLAN.md §8/§22, Owner
 * Decision 4): no CRM/sales-inbox destination is named anywhere in the
 * canonical documents. This interface is the ONLY seam through which a
 * newly-submitted lead is handed off for follow-up — no HTTP call to any
 * external CRM/sales-routing provider is ever made directly from
 * BusinessService. The stub implementation only logs/stores internally
 * (the lead itself is already persisted in `business_leads` by
 * BusinessService before this is called) — never a real CRM, sales inbox,
 * or external routing provider. A real implementation can be dropped in
 * later behind this same interface without redesigning the domain.
 */
export const LEAD_ROUTING_PORT = "LEAD_ROUTING_PORT";

export interface LeadRoutingRequest {
  leadId: string;
  fullName: string;
  companyName: string | null;
  needs: string;
}

export interface LeadRoutingPort {
  /** Notifies whatever internal/external destination should follow up on a new lead. The stub never leaves this process. */
  route(request: LeadRoutingRequest): Promise<void>;
}
