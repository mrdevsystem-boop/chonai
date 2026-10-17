/**
 * Feature: hot-products (ARCHITECTURE.md "Categories"). Static code
 * constants, not a table — adding a category is a code change on purpose
 * (each one needs a verified Tiki category id). Order here is the display
 * order of `GET /hot/categories`. Manual products pick one of these slugs.
 *
 * `tikiCategoryId`s were verified live against Tiki's listing API on
 * 2026-10-17.
 */
export interface HotCategory {
  slug: string;
  label: string;
  tikiCategoryId: number;
  /** Tiki parent categories contain off-topic items (desk phones under "Điện thoại", monitors under "Laptop"); names matching this are dropped at fetch time. */
  excludeNamePattern?: RegExp;
}

export const HOT_CATEGORIES: readonly HotCategory[] = [
  { slug: "dien-thoai", label: "Điện thoại - Máy tính bảng", tikiCategoryId: 1789, excludeNamePattern: /điện\s+thoại\s+(bàn|cố\s+định|không\s+dây|treo\s+tường)/i },
  // Tiki's parent category 1846 ("Laptop - Máy vi tính - Linh kiện") ranks by
  // sales to routers/printers/Microsoft 365 licences, not laptops (verified
  // live 2026-10-17: cheap accessories outsell laptops). Its child 8095
  // ("Laptop") returns real laptops/MacBooks — thin (~13 items on Tiki) but
  // honest, so the tab is not filled with non-laptops.
  { slug: "laptop", label: "Laptop", tikiCategoryId: 8095, excludeNamePattern: /màn\s+hình|monitor|mac\s?mini/i },
  { slug: "thiet-bi-so", label: "Thiết bị số - Phụ kiện số", tikiCategoryId: 1815 },
  { slug: "dien-gia-dung", label: "Điện gia dụng", tikiCategoryId: 1882 },
  { slug: "dien-tu-dien-lanh", label: "Điện tử - Điện lạnh", tikiCategoryId: 4221 },
  { slug: "nha-cua-doi-song", label: "Nhà cửa - Đời sống", tikiCategoryId: 1883 },
  { slug: "lam-dep-suc-khoe", label: "Làm đẹp - Sức khỏe", tikiCategoryId: 1520 },
  { slug: "thoi-trang-nu", label: "Thời trang nữ", tikiCategoryId: 931 },
];

export const HOT_CATEGORY_SLUGS: readonly string[] = HOT_CATEGORIES.map((c) => c.slug);

export function findHotCategory(slug: string): HotCategory | undefined {
  return HOT_CATEGORIES.find((c) => c.slug === slug);
}
