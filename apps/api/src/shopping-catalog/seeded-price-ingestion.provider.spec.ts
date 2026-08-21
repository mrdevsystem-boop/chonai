import { SeededPriceIngestionPort } from "./seeded-price-ingestion.provider";

describe("SeededPriceIngestionPort", () => {
  it("reads only already-seeded rows via distinctOn, never calls out to any external source", async () => {
    const rows = [
      { merchantId: "m-1", price: "10990000", productUrl: "https://a", observedAt: new Date("2026-01-01") },
      { merchantId: "m-2", price: "11290000", productUrl: "https://b", observedAt: new Date("2026-01-02") },
    ];
    const qb: any = {
      distinctOn: jest.fn(() => qb),
      where: jest.fn(() => qb),
      orderBy: jest.fn(() => qb),
      addOrderBy: jest.fn(() => qb),
      getMany: jest.fn(async () => rows),
    };
    const prices: any = { createQueryBuilder: jest.fn(() => qb) };
    const port = new SeededPriceIngestionPort(prices);

    const result = await port.fetchLatestPrices("p-1");

    expect(prices.createQueryBuilder).toHaveBeenCalledWith("pmp");
    expect(qb.distinctOn).toHaveBeenCalledWith(["pmp.merchantId"]);
    expect(qb.where).toHaveBeenCalledWith("pmp.productId = :productId", { productId: "p-1" });
    expect(result).toEqual([
      { merchantId: "m-1", price: "10990000", productUrl: "https://a", observedAt: new Date("2026-01-01") },
      { merchantId: "m-2", price: "11290000", productUrl: "https://b", observedAt: new Date("2026-01-02") },
    ]);
  });
});
