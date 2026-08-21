import { BadRequestException, NotFoundException } from "@nestjs/common";
import { BusinessService } from "./business.service";
import { RequestContext } from "../common/request-context";

describe("BusinessService", () => {
  let service: BusinessService;
  let leads: any;
  let solutions: any;
  let leadRouting: any;
  let audit: any;
  let cache: any;

  const userId = "user-1";
  const ctx: RequestContext = { userId, requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };
  const solution1 = { id: "s-1", name: "MISA AMIS", vendor: "MISA", category: "accounting", aiFitScore: 95 };
  const solution2 = { id: "s-2", name: "MISA Salary", vendor: "MISA", category: "hr", aiFitScore: 84 };

  beforeEach(() => {
    const qb: any = {
      andWhere: jest.fn(() => qb),
      orderBy: jest.fn(() => qb),
      getMany: jest.fn(async () => [solution1]),
    };
    leads = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "lead-1", ...x })),
      find: jest.fn(async () => []),
    };
    solutions = {
      createQueryBuilder: jest.fn(() => qb),
      findOne: jest.fn(async () => solution1),
      find: jest.fn(async () => [solution1, solution2]),
    };
    leadRouting = { route: jest.fn() };
    audit = { record: jest.fn() };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn() };
    service = new BusinessService(leads, solutions, leadRouting, audit, cache);
  });

  describe("solutions", () => {
    it("listSolutions returns items", async () => {
      const result = await service.listSolutions({});
      expect(result.items).toEqual([solution1]);
    });

    it("getSolutionById returns the solution", async () => {
      const result = await service.getSolutionById("s-1");
      expect(result).toEqual(solution1);
    });

    it("getSolutionById 404s for a missing solution", async () => {
      solutions.findOne.mockResolvedValueOnce(undefined);
      await expect(service.getSolutionById("missing")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("compareSolutions returns all found solutions for 2+ ids", async () => {
      const result = await service.compareSolutions(["s-1", "s-2"]);
      expect(result.items).toHaveLength(2);
    });

    it("compareSolutions 404s if any solution id is missing", async () => {
      solutions.find.mockResolvedValueOnce([solution1]);
      await expect(service.compareSolutions(["s-1", "missing"])).rejects.toBeInstanceOf(NotFoundException);
    });

    it("compareSolutions rejects fewer than 2 valid solutions", async () => {
      solutions.find.mockResolvedValueOnce([solution1]);
      await expect(service.compareSolutions(["s-1"])).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("createLead", () => {
    const dto = {
      fullName: "Nguyễn Văn A",
      phone: "+84900000001",
      email: "a@example.com",
      companyName: "Acme Co",
      companySizeRange: "20-50",
      budgetRange: "2-5 triệu",
      needs: ["accounting", "einvoice"],
      consent: true as const,
    };

    it("joins chip-selected needs into the single text column", async () => {
      const lead = await service.createLead(userId, dto, ctx);
      expect(lead.needs).toBe("accounting, einvoice");
    });

    it("generates a unique-looking requestCode", async () => {
      const lead = await service.createLead(userId, dto, ctx);
      expect(lead.requestCode).toMatch(/^CHN-\d{6}-[0-9A-F]{6}$/);
    });

    it("writes a BUSINESS_LEAD_CREATE audit row", async () => {
      await service.createLead(userId, dto, ctx);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "BUSINESS_LEAD_CREATE" }));
    });

    it("calls LeadRoutingPort.route (stub boundary) after persisting — never before", async () => {
      const order: string[] = [];
      leads.save.mockImplementationOnce(async (x: unknown) => {
        order.push("persisted");
        return { id: "lead-1", ...(x as object) };
      });
      leadRouting.route.mockImplementationOnce(async () => {
        order.push("routed");
      });
      await service.createLead(userId, dto, ctx);
      expect(order).toEqual(["persisted", "routed"]);
      expect(leadRouting.route).toHaveBeenCalledWith(expect.objectContaining({ leadId: "lead-1", fullName: dto.fullName }));
    });
  });

  describe("listMyLeads", () => {
    it("returns only the given user's leads", async () => {
      await service.listMyLeads(userId);
      expect(leads.find).toHaveBeenCalledWith(expect.objectContaining({ where: { userId } }));
    });
  });
});
