import { DiscoveredProduct, ProductDiscoveryPort } from "../product-discovery.port";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §K1). Test-only double for
 * `ProductDiscoveryPort` — returns deterministic canned products, or throws
 * on command. Used ONLY via Nest testing module `overrideProvider` /
 * constructed directly in unit tests; NEVER wired into
 * `PRODUCT_DISCOVERY_DRIVER` as a real runtime driver option
 * (`product-discovery.module.ts`'s factory only recognizes "accesstrade"), so
 * there is no code path by which fabricated data could ever reach a real
 * running instance.
 */
export class FakeProductDiscoveryProvider implements ProductDiscoveryPort {
  private configured = true;
  private nextResult: DiscoveredProduct[] | Error = [];

  isConfigured(): boolean {
    return this.configured;
  }

  setConfigured(value: boolean): void {
    this.configured = value;
  }

  /** Queue the next `searchProducts()` outcome: an array of products, or an Error to throw. */
  setNextResult(result: DiscoveredProduct[] | Error): void {
    this.nextResult = result;
  }

  async searchProducts(_keyword: string, _campaign: string): Promise<DiscoveredProduct[]> {
    if (this.nextResult instanceof Error) throw this.nextResult;
    return this.nextResult;
  }
}

export function fakeProduct(overrides: Partial<DiscoveredProduct> = {}): DiscoveredProduct {
  return {
    externalId: "1083_1016576030::lazada",
    name: "Sữa bột trẻ em 900g",
    imageUrl: "https://example.com/image.jpg",
    price: "250000",
    currency: "VND",
    affiliateUrl: "https://go.isclix.com/affiliate/item-1",
    ...overrides,
  };
}
