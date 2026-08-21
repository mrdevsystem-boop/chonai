import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ShoppingCatalogService } from "./shopping-catalog.service";

describe("ShoppingCatalogService", () => {
  let service: ShoppingCatalogService;
  let products: any;
  let merchants: any;
  let priceIngestion: any;
  let cache: any;

  const product1 = { id: "p-1", name: "Tivi Samsung", brand: "Samsung", category: "electronics", aiScore: 85, dealScore: 92 };
  const product2 = { id: "p-2", name: "iPhone 15", brand: "Apple", category: "electronics", aiScore: 90, dealScore: 60 };

  beforeEach(() => {
    const qb: any = {
      andWhere: jest.fn(() => qb),
      orderBy: jest.fn(() => qb),
      skip: jest.fn(() => qb),
      take: jest.fn(() => qb),
      getManyAndCount: jest.fn(async () => [[product1], 1]),
    };
    products = {
      createQueryBuilder: jest.fn(() => qb),
      findOne: jest.fn(async () => product1),
      find: jest.fn(async () => [product1, product2]),
    };
    merchants = { find: jest.fn(async () => [{ id: "m-1", name: "CellphoneS", logoUrl: null }]) };
    priceIngestion = { fetchLatestPrices: jest.fn(async () => [{ merchantId: "m-1", price: "10990000", productUrl: "https://x", observedAt: new Date() }]) };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn() };
    service = new ShoppingCatalogService(products, merchants, priceIngestion, cache);
  });

  it("search returns paginated results", async () => {
    const result = await service.search({ q: "tivi" });
    expect(result).toEqual({ items: [product1], total: 1, page: 1 });
  });

  it("getById returns the product", async () => {
    const result = await service.getById("p-1");
    expect(result).toEqual(product1);
  });

  it("getById throws NotFoundException for a missing product", async () => {
    products.findOne.mockResolvedValueOnce(undefined);
    await expect(service.getById("missing")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("getMerchantPrices calls PriceIngestionPort, never queries product_merchant_prices directly", async () => {
    const result = await service.getMerchantPrices("p-1");
    expect(priceIngestion.fetchLatestPrices).toHaveBeenCalledWith("p-1");
    expect(result.items).toEqual([
      { merchant: { id: "m-1", name: "CellphoneS", logoUrl: null }, price: "10990000", url: "https://x", observedAt: expect.any(Date) },
    ]);
  });

  it("getMerchantPrices 404s if the product itself doesn't exist", async () => {
    products.findOne.mockResolvedValueOnce(undefined);
    await expect(service.getMerchantPrices("missing")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("compare returns all found products for 2+ ids", async () => {
    products.find.mockResolvedValueOnce([product1, product2]);
    const result = await service.compare(["p-1", "p-2"]);
    expect(result.items).toHaveLength(2);
  });

  it("compare 404s if any product id is missing", async () => {
    products.find.mockResolvedValueOnce([product1]);
    await expect(service.compare(["p-1", "missing"])).rejects.toBeInstanceOf(NotFoundException);
  });

  it("compare rejects fewer than 2 valid products", async () => {
    products.find.mockResolvedValueOnce([product1]);
    await expect(service.compare(["p-1"])).rejects.toBeInstanceOf(BadRequestException);
  });
});
