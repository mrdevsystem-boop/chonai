import { normalizePhone } from "./phone.util";

describe("normalizePhone (P1-1)", () => {
  it("adds a leading + when the input has none", () => {
    expect(normalizePhone("84900000001")).toBe("+84900000001");
  });

  it("leaves an already-canonical value unchanged", () => {
    expect(normalizePhone("+84900000001")).toBe("+84900000001");
  });

  it("strips internal spaces", () => {
    expect(normalizePhone("+84 900 000 001")).toBe("+84900000001");
  });

  it("strips dashes", () => {
    expect(normalizePhone("+84-900-000-001")).toBe("+84900000001");
  });

  it("strips surrounding whitespace", () => {
    expect(normalizePhone("  +84900000001  ")).toBe("+84900000001");
  });

  it("collapses every equivalent representation of the same number to one identical value", () => {
    const variants = ["+84900000001", "84900000001", "+84 900 000 001", "84 900 000 001", "+84-900-000-001", " +84900000001 "];
    const normalized = new Set(variants.map(normalizePhone));
    expect(normalized.size).toBe(1);
    expect([...normalized][0]).toBe("+84900000001");
  });
});
