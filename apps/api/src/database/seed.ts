import "reflect-metadata";
import * as bcrypt from "bcrypt";
import { AppDataSource } from "./data-source";
import { User } from "./entities/user.entity";
import { Family } from "./entities/family.entity";
import { FamilyMember, FamilyRole } from "./entities/family-member.entity";
import { Task, TaskPriority, TaskStatus } from "./entities/task.entity";
import { AdminUser, AdminRole } from "./entities/admin-user.entity";
import { CalendarEvent } from "./entities/calendar-event.entity";
import { EventMember } from "./entities/event-member.entity";
import { Checklist } from "./entities/checklist.entity";
import { ChecklistItem } from "./entities/checklist-item.entity";
import { ShoppingList } from "./entities/shopping-list.entity";
import { ShoppingItem, ShoppingItemStatus } from "./entities/shopping-item.entity";
import { Product } from "./entities/product.entity";
import { Merchant } from "./entities/merchant.entity";
import { ProductMerchantPrice } from "./entities/product-merchant-price.entity";
import { PriceHistoryPoint } from "./entities/price-history-point.entity";
import { BusinessSolution, BusinessSolutionCategory } from "./entities/business-solution.entity";

/**
 * Dev/staging seed data (IMPLEMENTATION_PLAN.md §35 Slice 01/02
 * deliverables). Idempotent — find-or-create on each natural key (phone,
 * family name+owner, admin email) — so re-running this script against a
 * database that already has Slice 01's seed rows extends it with Slice 02
 * data instead of failing on the unique `users.phone`/`admin_users.email`
 * constraints or creating duplicates. All data below is clearly synthetic
 * local-dev content, never production data.
 */
async function seed() {
  const ds = await AppDataSource.initialize();

  const users = ds.getRepository(User);
  const families = ds.getRepository(Family);
  const members = ds.getRepository(FamilyMember);
  const tasks = ds.getRepository(Task);
  const adminUsers = ds.getRepository(AdminUser);
  const calendarEvents = ds.getRepository(CalendarEvent);
  const eventMembers = ds.getRepository(EventMember);
  const checklists = ds.getRepository(Checklist);
  const checklistItems = ds.getRepository(ChecklistItem);
  const shoppingLists = ds.getRepository(ShoppingList);
  const shoppingItems = ds.getRepository(ShoppingItem);
  const products = ds.getRepository(Product);
  const merchants = ds.getRepository(Merchant);
  const productMerchantPrices = ds.getRepository(ProductMerchantPrice);
  const priceHistoryPoints = ds.getRepository(PriceHistoryPoint);
  const businessSolutions = ds.getRepository(BusinessSolution);

  async function findOrCreateUser(phone: string, displayName: string): Promise<User> {
    return (await users.findOne({ where: { phone } })) ?? (await users.save(users.create({ phone, displayName })));
  }

  const owner = await findOrCreateUser("+84900000001", "Minh (Owner)");
  const admin = await findOrCreateUser("+84900000002", "Linh (Admin)");
  const member = await findOrCreateUser("+84900000003", "Bin (Member)");

  let family = await families.findOne({ where: { ownerId: owner.id, name: "Gia đình Minh" } });
  if (!family) {
    family = await families.save(families.create({ name: "Gia đình Minh", ownerId: owner.id }));
    await members.save([
      members.create({ familyId: family.id, userId: owner.id, role: FamilyRole.OWNER }),
      members.create({ familyId: family.id, userId: admin.id, role: FamilyRole.ADMIN }),
      members.create({ familyId: family.id, userId: member.id, role: FamilyRole.MEMBER }),
    ]);
  }

  if ((await tasks.count({ where: { familyId: family.id } })) === 0) {
    await tasks.save([
      tasks.create({ familyId: family.id, title: "Mua sữa", createdBy: owner.id, assigneeId: member.id, priority: TaskPriority.NORMAL, status: TaskStatus.TODO }),
      tasks.create({ familyId: family.id, title: "Dọn nhà", createdBy: owner.id, assigneeId: admin.id, priority: TaskPriority.HIGH, status: TaskStatus.IN_PROGRESS }),
      tasks.create({ familyId: family.id, title: "Đưa đón con", createdBy: owner.id, assigneeId: owner.id, priority: TaskPriority.URGENT, status: TaskStatus.COMPLETED, completedAt: new Date() }),
      tasks.create({ familyId: family.id, title: "Đặt bàn nhà hàng", createdBy: owner.id, priority: TaskPriority.LOW, status: TaskStatus.CANCELLED, cancelledAt: new Date() }),
    ]);
  }

  const passwordHash = await bcrypt.hash("chonai-dev-password", 10);
  async function findOrCreateAdmin(email: string, displayName: string, role: AdminRole): Promise<void> {
    const existing = await adminUsers.findOne({ where: { email } });
    if (!existing) await adminUsers.save(adminUsers.create({ email, displayName, passwordHash, role }));
  }
  await findOrCreateAdmin("viewer@chonai.dev", "Admin Viewer", AdminRole.PLATFORM_VIEWER);
  await findOrCreateAdmin("support@chonai.dev", "Admin Support", AdminRole.PLATFORM_SUPPORT);
  await findOrCreateAdmin("admin@chonai.dev", "Admin Platform", AdminRole.PLATFORM_ADMIN);

  // --- Slice 02: Calendar, Checklists, Family Shopping List ---

  if ((await calendarEvents.count({ where: { familyId: family.id } })) === 0) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(18, 0, 0, 0);
    const event = await calendarEvents.save(
      calendarEvents.create({
        familyId: family.id,
        title: "Họp mặt gia đình",
        description: "Ăn tối cùng cả nhà",
        startAt: tomorrow,
        endAt: new Date(tomorrow.getTime() + 2 * 60 * 60 * 1000),
        createdBy: owner.id,
      })
    );
    await eventMembers.save([
      eventMembers.create({ eventId: event.id, userId: owner.id }),
      eventMembers.create({ eventId: event.id, userId: member.id }),
    ]);
  }

  if ((await checklists.count({ where: { familyId: family.id } })) === 0) {
    const checklist = await checklists.save(checklists.create({ familyId: family.id, title: "Chuẩn bị đi du lịch", createdBy: owner.id }));
    await checklistItems.save([
      checklistItems.create({ checklistId: checklist.id, label: "Đặt vé máy bay", position: 0, completedAt: new Date() }),
      checklistItems.create({ checklistId: checklist.id, label: "Đặt khách sạn", position: 1 }),
      checklistItems.create({ checklistId: checklist.id, label: "Đóng gói hành lý", position: 2 }),
    ]);
  }

  if ((await shoppingLists.count({ where: { familyId: family.id } })) === 0) {
    const list = await shoppingLists.save(shoppingLists.create({ familyId: family.id, name: "Danh sách mua sắm", createdBy: owner.id }));
    await shoppingItems.save([
      shoppingItems.create({ shoppingListId: list.id, name: "Sữa tươi", quantity: "2 hộp", status: ShoppingItemStatus.NEEDED, createdBy: owner.id }),
      shoppingItems.create({ shoppingListId: list.id, name: "Trứng gà", quantity: "1 chục", status: ShoppingItemStatus.IN_CART, createdBy: member.id }),
      shoppingItems.create({ shoppingListId: list.id, name: "Gạo", quantity: "5 kg", status: ShoppingItemStatus.PURCHASED, createdBy: owner.id }),
      shoppingItems.create({ shoppingListId: list.id, name: "Nước ngọt", status: ShoppingItemStatus.CANCELLED, createdBy: owner.id }),
    ]);
  }

  // --- Slice 06: Shopping catalog + Deal Radar (seeded/mock data only, PriceIngestionPort stub boundary) ---

  async function findOrCreateMerchant(name: string): Promise<Merchant> {
    return (await merchants.findOne({ where: { name } })) ?? (await merchants.save(merchants.create({ name })));
  }
  const dienMayXanh = await findOrCreateMerchant("Điện Máy Xanh");
  const cellphoneS = await findOrCreateMerchant("CellphoneS");

  async function findOrCreateProduct(name: string, fields: Partial<Product>): Promise<Product> {
    return (await products.findOne({ where: { name } })) ?? (await products.save(products.create({ name, ...fields })));
  }

  const tv = await findOrCreateProduct("Tivi Samsung 55 inch 4K", { brand: "Samsung", category: "electronics", aiScore: 85, dealScore: 92 });
  const phone = await findOrCreateProduct("iPhone 15 128GB", { brand: "Apple", category: "electronics", aiScore: 90, dealScore: 60 });
  const fryer = await findOrCreateProduct("Nồi chiên không dầu 5L", { brand: "Philips", category: "home-appliance", aiScore: 70, dealScore: 75 });

  if ((await productMerchantPrices.count({ where: { productId: tv.id } })) === 0) {
    const now = new Date();
    await productMerchantPrices.save([
      productMerchantPrices.create({ productId: tv.id, merchantId: dienMayXanh.id, price: "10990000", productUrl: "https://dienmayxanh.example/tv-samsung-55", observedAt: now }),
      productMerchantPrices.create({ productId: tv.id, merchantId: cellphoneS.id, price: "11290000", productUrl: "https://cellphones.example/tv-samsung-55", observedAt: now }),
    ]);
  }
  if ((await productMerchantPrices.count({ where: { productId: phone.id } })) === 0) {
    const now = new Date();
    await productMerchantPrices.save([
      productMerchantPrices.create({ productId: phone.id, merchantId: cellphoneS.id, price: "22990000", productUrl: "https://cellphones.example/iphone-15", observedAt: now }),
    ]);
  }
  if ((await productMerchantPrices.count({ where: { productId: fryer.id } })) === 0) {
    const now = new Date();
    await productMerchantPrices.save([
      productMerchantPrices.create({ productId: fryer.id, merchantId: dienMayXanh.id, price: "1690000", productUrl: "https://dienmayxanh.example/noi-chien", observedAt: now }),
    ]);
  }

  // 40-day declining price history on the TV — exercises price-history
  // range filtering (30d/90d/6m/1y) and a realistic price-check
  // target_reached/price_drop_amount scenario in E2E tests.
  if ((await priceHistoryPoints.count({ where: { productId: tv.id } })) === 0) {
    const points: { price: string; daysAgo: number }[] = [
      { price: "13990000", daysAgo: 40 },
      { price: "13490000", daysAgo: 30 },
      { price: "12990000", daysAgo: 20 },
      { price: "11990000", daysAgo: 10 },
      { price: "10990000", daysAgo: 0 },
    ];
    await priceHistoryPoints.save(
      points.map((p) => {
        const observedAt = new Date();
        observedAt.setDate(observedAt.getDate() - p.daysAgo);
        return priceHistoryPoints.create({ productId: tv.id, merchantId: null, price: p.price, observedAt });
      })
    );
  }
  if ((await priceHistoryPoints.count({ where: { productId: phone.id } })) === 0) {
    await priceHistoryPoints.save(priceHistoryPoints.create({ productId: phone.id, merchantId: null, price: "22990000", observedAt: new Date() }));
  }
  if ((await priceHistoryPoints.count({ where: { productId: fryer.id } })) === 0) {
    await priceHistoryPoints.save(priceHistoryPoints.create({ productId: fryer.id, merchantId: null, price: "1690000", observedAt: new Date() }));
  }

  // --- Slice 07: Business solutions catalog (seeded/demo data only, Owner Decision 5 — static, never computed) ---

  const seededSolutions: { name: string; vendor: string; category: BusinessSolutionCategory; priceFrom: string; priceUnit: string; aiFitScore: number; trustedByCount: number; rating: string }[] = [
    { name: "MISA AMIS", vendor: "MISA", category: BusinessSolutionCategory.ACCOUNTING, priceFrom: "1680000", priceUnit: "/tháng", aiFitScore: 95, trustedByCount: 236, rating: "4.8" },
    { name: "MISA SME.NET", vendor: "MISA", category: BusinessSolutionCategory.ACCOUNTING, priceFrom: "990000", priceUnit: "/tháng", aiFitScore: 82, trustedByCount: 180, rating: "4.5" },
    { name: "Meinvoice.vn", vendor: "MISA", category: BusinessSolutionCategory.EINVOICE, priceFrom: "500000", priceUnit: "/tháng", aiFitScore: 88, trustedByCount: 310, rating: "4.6" },
    { name: "MISA eSign", vendor: "MISA", category: BusinessSolutionCategory.DIGITAL_SIGNATURE, priceFrom: "300000", priceUnit: "/tháng", aiFitScore: 79, trustedByCount: 120, rating: "4.3" },
    { name: "MISA Salary", vendor: "MISA", category: BusinessSolutionCategory.HR, priceFrom: "800000", priceUnit: "/tháng", aiFitScore: 84, trustedByCount: 150, rating: "4.4" },
    { name: "FastWork", vendor: "FastWork", category: BusinessSolutionCategory.OTHER, priceFrom: "1200000", priceUnit: "/tháng", aiFitScore: 76, trustedByCount: 95, rating: "4.2" },
    { name: "Bravo", vendor: "Bravo", category: BusinessSolutionCategory.ACCOUNTING, priceFrom: "2500000", priceUnit: "/tháng", aiFitScore: 90, trustedByCount: 140, rating: "4.5" },
  ];
  for (const s of seededSolutions) {
    if ((await businessSolutions.count({ where: { name: s.name } })) === 0) {
      await businessSolutions.save(businessSolutions.create(s));
    }
  }

  // eslint-disable-next-line no-console
  console.log("Seed complete: family+members+tasks+admins (Slice 01), calendar event+checklist+shopping list (Slice 02), shopping catalog+deal radar (Slice 06), business solutions catalog (Slice 07).");
  await ds.destroy();
}

seed().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
