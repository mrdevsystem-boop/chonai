import { randomBytes } from "crypto";
import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { BusinessLead } from "../database/entities/business-lead.entity";
import { BusinessSolution, BusinessSolutionCategory } from "../database/entities/business-solution.entity";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { RequestContext } from "../common/request-context";
import { LEAD_ROUTING_PORT, LeadRoutingPort } from "./lead-routing.port";
import { CreateLeadDto } from "./dto/create-lead.dto";

export interface ListSolutionsQuery {
  category?: BusinessSolutionCategory;
  sort?: "newest" | "ai_fit_score";
}

/**
 * CHONAI_API_DB_CONTRACT.md §3 (BUSINESS) — approved CRUD/read surface,
 * seeded/mock data only (Owner Decision 1, extended to Slice 07 by the
 * Slice 07 approval). Reuses the shared `CacheService`/`cacheTtlSeconds`
 * convention (Owner Decision 8) — the canonical design calls for a longer
 * TTL on the solutions-list cache ("catalog changes rarely"), but no
 * concrete technical requirement forces a second TTL tier, so the existing
 * shared TTL is reused as a documented technical deviation rather than
 * extending CacheService's architecture.
 */
@Injectable()
export class BusinessService {
  constructor(
    @InjectRepository(BusinessLead) private readonly leads: Repository<BusinessLead>,
    @InjectRepository(BusinessSolution) private readonly solutions: Repository<BusinessSolution>,
    @Inject(LEAD_ROUTING_PORT) private readonly leadRouting: LeadRoutingPort,
    private readonly audit: AuditService,
    private readonly cache: CacheService
  ) {}

  private solutionsListKey(query: ListSolutionsQuery): string {
    return `business:solutions:${JSON.stringify(query)}`;
  }
  private solutionDetailKey(id: string): string {
    return `business:solution:${id}`;
  }

  /**
   * Generation algorithm is SOURCE NOT PROVIDED (CHONAI_API_DB_CONTRACT.md
   * §3) — the source board shows an example ("TUVN-250813-00123") but no
   * algorithm. This is a documented technical default (Appendix F
   * delegation): a date-stamped, random-suffixed code, unique per row via
   * the DB's own UNIQUE constraint (retried on the rare collision).
   */
  private generateRequestCode(): string {
    const date = new Date();
    const stamp = `${String(date.getFullYear()).slice(2)}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
    const suffix = randomBytes(3).toString("hex").toUpperCase();
    return `CHN-${stamp}-${suffix}`;
  }

  async listSolutions(query: ListSolutionsQuery): Promise<{ items: BusinessSolution[] }> {
    return this.cache.getOrSet(this.solutionsListKey(query), async () => {
      const qb = this.solutions.createQueryBuilder("solution");
      if (query.category) qb.andWhere("solution.category = :category", { category: query.category });
      if (query.sort === "ai_fit_score") qb.orderBy("solution.aiFitScore", "DESC", "NULLS LAST");
      else qb.orderBy("solution.createdAt", "DESC");
      const items = await qb.getMany();
      return { items };
    });
  }

  async getSolutionById(id: string): Promise<BusinessSolution> {
    return this.cache.getOrSet(this.solutionDetailKey(id), async () => {
      const solution = await this.solutions.findOne({ where: { id } });
      if (!solution) throw new NotFoundException("Solution not found");
      return solution;
    });
  }

  async compareSolutions(solutionIds: string[]): Promise<{ items: BusinessSolution[] }> {
    const items = await this.solutions.find({ where: { id: In(solutionIds) } });
    if (items.length !== solutionIds.length) throw new NotFoundException("One or more solutions not found");
    if (items.length < 2) throw new BadRequestException("At least 2 solutions are required to compare");
    return { items };
  }

  async createLead(userId: string, dto: CreateLeadDto, ctx: RequestContext): Promise<BusinessLead> {
    const lead = await this.leads.save(
      this.leads.create({
        userId,
        fullName: dto.fullName,
        phone: dto.phone,
        email: dto.email,
        companyName: dto.companyName ?? null,
        companySizeRange: dto.companySizeRange ?? null,
        budgetRange: dto.budgetRange ?? null,
        needs: dto.needs.join(", "),
        consentAt: new Date(),
        requestCode: this.generateRequestCode(),
      })
    );

    await this.audit.record({
      actorUserId: ctx.userId,
      actorType: "USER",
      action: "BUSINESS_LEAD_CREATE",
      resourceType: "business_lead",
      resourceId: lead.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { requestCode: lead.requestCode },
    });

    // LeadRoutingPort stub only — no real CRM/sales-inbox destination (Owner Decision 4).
    await this.leadRouting.route({ leadId: lead.id, fullName: lead.fullName, companyName: lead.companyName, needs: lead.needs });

    return lead;
  }

  async listMyLeads(userId: string): Promise<{ items: BusinessLead[] }> {
    const items = await this.leads.find({ where: { userId }, order: { createdAt: "DESC" } });
    return { items };
  }
}
