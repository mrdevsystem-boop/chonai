import "reflect-metadata";
import { randomBytes } from "crypto";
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
import { DealWatchlistItem, DealWatchlistStatus } from "./entities/deal-watchlist-item.entity";
import { PriceAlert, PriceAlertType, PriceAlertChannel, PriceAlertStatus } from "./entities/price-alert.entity";
import { AiConversation } from "./entities/ai-conversation.entity";
import { AiMessage } from "./entities/ai-message.entity";
import { AiMemoryEntry, AiMemoryCategory } from "./entities/ai-memory-entry.entity";
import { UserPreference } from "./entities/user-preference.entity";
import { Notification, NotificationType } from "./entities/notification.entity";
import { BusinessLead, BusinessLeadStatus } from "./entities/business-lead.entity";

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
  const watchlistItems = ds.getRepository(DealWatchlistItem);
  const priceAlerts = ds.getRepository(PriceAlert);
  const aiConversations = ds.getRepository(AiConversation);
  const aiMessages = ds.getRepository(AiMessage);
  const aiMemoryEntries = ds.getRepository(AiMemoryEntry);
  const userPreferences = ds.getRepository(UserPreference);
  const notifications = ds.getRepository(Notification);
  const businessLeads = ds.getRepository(BusinessLead);

  async function findOrCreateUser(phone: string, displayName: string): Promise<User> {
    return (await users.findOne({ where: { phone } })) ?? (await users.save(users.create({ phone, displayName })));
  }

  const owner = await findOrCreateUser("+84900000001", "Minh (Owner)");
  const admin = await findOrCreateUser("+84900000002", "Linh (Admin)");
  const member = await findOrCreateUser("+84900000003", "Bin (Member)");

  // Local Onboarding + Family + Demo Data Phase: ordered explicitly (was a
  // plain findOne) — this dev DB was discovered during this phase to
  // already have 2 pre-existing rows both named "Gia đình Minh" for the
  // same owner (createdAt 2026-08-15 and 2026-08-20, predating this
  // phase's work), almost certainly from an early seed re-run before this
  // find-or-create's idempotency was solid. Not resolved here — deleting or
  // merging demo data is a data-destructive call left to the Owner (see
  // LOCAL_ONBOARDING_FAMILY_DEMO_DATA_IMPLEMENTATION_REPORT.md "Known
  // limitations"). Ordering by createdAt ASC just makes every future
  // find-or-create in this script target the same (oldest) row
  // deterministically, instead of whichever one Postgres happens to return.
  let family = (await families.find({ where: { ownerId: owner.id, name: "Gia đình Minh" }, order: { createdAt: "ASC" }, take: 1 }))[0];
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

  // --- Local Onboarding + Family + Demo Data Phase (2026-08-23): extends
  // the demo family's tasks to 8-12 rows (Part 5B) with a mix of
  // pending/completed/deadline/priority/assignee — per-title find-or-create
  // (not the coarse count-guard above) so re-running seed against this
  // already-partially-seeded dev DB still converges to the full target set.
  async function findOrCreateTask(title: string, fields: Partial<Task>): Promise<void> {
    const existing = await tasks.findOne({ where: { familyId: family!.id, title } });
    if (!existing) await tasks.save(tasks.create({ familyId: family!.id, title, createdBy: owner.id, ...fields }));
  }
  const inDays = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);
  await findOrCreateTask("Thanh toán tiền điện", { assigneeId: admin.id, priority: TaskPriority.NORMAL, status: TaskStatus.TODO, dueAt: inDays(2) });
  await findOrCreateTask("Đặt lịch khám", { assigneeId: member.id, priority: TaskPriority.HIGH, status: TaskStatus.TODO, dueAt: inDays(1) });
  await findOrCreateTask("Mua quà sinh nhật", { assigneeId: owner.id, priority: TaskPriority.NORMAL, status: TaskStatus.TODO, dueAt: inDays(3) });
  await findOrCreateTask("Kiểm tra bảo hiểm", { assigneeId: admin.id, priority: TaskPriority.LOW, status: TaskStatus.IN_PROGRESS });
  await findOrCreateTask("Đặt vé cuối tuần", { assigneeId: owner.id, priority: TaskPriority.HIGH, status: TaskStatus.TODO, dueAt: inDays(5) });
  await findOrCreateTask("Mua đồ dùng học tập", { assigneeId: member.id, priority: TaskPriority.NORMAL, status: TaskStatus.COMPLETED, completedAt: new Date() });

  // Phase 4 (Authentication) bootstrap fix: the initial PLATFORM_ADMIN
  // password used to be a literal string committed in this source file —
  // the exact anti-pattern flagged ("Owner phải biết một account/password
  // hardcode bí mật trong source code"). It now comes from
  // ADMIN_BOOTSTRAP_PASSWORD (apps/api/.env, gitignored, never committed —
  // see .gitignore) with a loud, impossible-to-miss console warning if that
  // var is unset, rather than a silent insecure default. The demo
  // viewer/support accounts (not "the" initial admin — RBAC-matrix test
  // fixtures) keep a separate, clearly-dev-only fallback password so
  // existing local/E2E flows that reference them by name are unaffected.
  const bootstrapPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!bootstrapPassword) {
    // eslint-disable-next-line no-console
    console.warn(
      "[seed] ADMIN_BOOTSTRAP_PASSWORD is not set in apps/api/.env — falling back to an insecure dev-only " +
        "password for admin@chonai.dev. Set ADMIN_BOOTSTRAP_PASSWORD before running this against anything " +
        "other than a throwaway local database, then change it via Admin Settings → Change Password."
    );
  }
  const adminPasswordHash = await bcrypt.hash(bootstrapPassword ?? "chonai-dev-password", 10);
  const demoPasswordHash = await bcrypt.hash(process.env.ADMIN_DEMO_PASSWORD ?? "chonai-dev-password", 10);
  async function findOrCreateAdmin(email: string, displayName: string, role: AdminRole, passwordHash: string): Promise<void> {
    const existing = await adminUsers.findOne({ where: { email } });
    if (!existing) await adminUsers.save(adminUsers.create({ email, displayName, passwordHash, role }));
  }
  await findOrCreateAdmin("viewer@chonai.dev", "Admin Viewer", AdminRole.PLATFORM_VIEWER, demoPasswordHash);
  await findOrCreateAdmin("support@chonai.dev", "Admin Support", AdminRole.PLATFORM_SUPPORT, demoPasswordHash);
  await findOrCreateAdmin("admin@chonai.dev", "Admin Platform", AdminRole.PLATFORM_ADMIN, adminPasswordHash);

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

  // --- Local Onboarding + Family + Demo Data Phase: extends calendar to
  // 6-10 events (Part 5C) — today, upcoming, family-linked. Per-title
  // find-or-create, same reasoning as the tasks extension above.
  async function findOrCreateEvent(title: string, startAt: Date, endAt: Date | null, attendeeIds: string[]): Promise<void> {
    const existing = await calendarEvents.findOne({ where: { familyId: family!.id, title } });
    if (existing) return;
    const event = await calendarEvents.save(calendarEvents.create({ familyId: family!.id, title, startAt, endAt, createdBy: owner.id }));
    await eventMembers.save(attendeeIds.map((userId) => eventMembers.create({ eventId: event.id, userId })));
  }
  const atToday = (hour: number) => {
    const d = new Date();
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const atInDays = (n: number, hour: number) => {
    const d = new Date(Date.now() + n * 24 * 60 * 60 * 1000);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  await findOrCreateEvent("Đưa con đi học", atToday(7), atToday(8), [owner.id, member.id]);
  await findOrCreateEvent("Xem phim gia đình", atToday(20), atToday(22), [owner.id, admin.id, member.id]);
  await findOrCreateEvent("Họp phụ huynh", atInDays(2, 18), atInDays(2, 19), [admin.id]);
  await findOrCreateEvent("Đi siêu thị cuối tuần", atInDays(3, 9), atInDays(3, 11), [owner.id, admin.id]);
  await findOrCreateEvent("Sinh nhật con", atInDays(5, 18), atInDays(5, 21), [owner.id, admin.id, member.id]);
  await findOrCreateEvent("Khám sức khỏe định kỳ", atInDays(7, 9), atInDays(7, 10), [member.id]);

  if ((await checklists.count({ where: { familyId: family.id } })) === 0) {
    const checklist = await checklists.save(checklists.create({ familyId: family.id, title: "Chuẩn bị đi du lịch", createdBy: owner.id }));
    await checklistItems.save([
      checklistItems.create({ checklistId: checklist.id, label: "Đặt vé máy bay", position: 0, completedAt: new Date() }),
      checklistItems.create({ checklistId: checklist.id, label: "Đặt khách sạn", position: 1 }),
      checklistItems.create({ checklistId: checklist.id, label: "Đóng gói hành lý", position: 2 }),
    ]);
  }

  // --- Local Onboarding + Family + Demo Data Phase: 2nd checklist (Part 5D
  // needs "at least 2"), mixed completed/uncompleted.
  if ((await checklists.count({ where: { familyId: family.id, title: "Chuẩn bị sinh nhật con" } })) === 0) {
    const checklist = await checklists.save(checklists.create({ familyId: family.id, title: "Chuẩn bị sinh nhật con", createdBy: owner.id }));
    await checklistItems.save([
      checklistItems.create({ checklistId: checklist.id, label: "Đặt bánh kem", position: 0, completedAt: new Date() }),
      checklistItems.create({ checklistId: checklist.id, label: "Chuẩn bị quà tặng", position: 1, completedAt: new Date() }),
      checklistItems.create({ checklistId: checklist.id, label: "Mua bóng bay trang trí", position: 2 }),
      checklistItems.create({ checklistId: checklist.id, label: "Gửi thiệp mời", position: 3 }),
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

  // --- Local Onboarding + Family + Demo Data Phase: extends shopping to
  // 10-15 items (Part 5E). Per-name find-or-create within the same demo
  // list, same reasoning as the tasks/calendar extensions above.
  {
    const list = await shoppingLists.findOne({ where: { familyId: family.id, name: "Danh sách mua sắm" } });
    if (list) {
      const findOrCreateShoppingItem = async (name: string, quantity: string | null, status: ShoppingItemStatus, createdBy: string): Promise<void> => {
        const existing = await shoppingItems.findOne({ where: { shoppingListId: list.id, name } });
        if (!existing) await shoppingItems.save(shoppingItems.create({ shoppingListId: list.id, name, quantity, status, createdBy }));
      };
      await findOrCreateShoppingItem("Rau củ", "1 kg", ShoppingItemStatus.NEEDED, member.id);
      await findOrCreateShoppingItem("Thịt heo", "500 g", ShoppingItemStatus.NEEDED, owner.id);
      await findOrCreateShoppingItem("Cá", "1 con", ShoppingItemStatus.IN_CART, admin.id);
      await findOrCreateShoppingItem("Bánh mì", "3 ổ", ShoppingItemStatus.PURCHASED, member.id);
      await findOrCreateShoppingItem("Nước rửa chén", "1 chai", ShoppingItemStatus.NEEDED, owner.id);
      await findOrCreateShoppingItem("Giấy vệ sinh", "1 lốc", ShoppingItemStatus.PURCHASED, admin.id);
      await findOrCreateShoppingItem("Dầu ăn", "1 chai", ShoppingItemStatus.IN_CART, owner.id);
      await findOrCreateShoppingItem("Bột giặt", "1 túi", ShoppingItemStatus.NEEDED, member.id);
    }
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

  // --- Local Onboarding + Family + Demo Data Phase: 3 more Deal Radar
  // products (Part 5F's named examples), each with a declining price
  // history so the "giảm giá" UI state is visible without waiting for the
  // real PriceCheckScheduler tick.
  const airpods = await findOrCreateProduct("AirPods Pro 2", { brand: "Apple", category: "electronics", aiScore: 88, dealScore: 80 });
  const robotVacuum = await findOrCreateProduct("Robot hút bụi Xiaomi", { brand: "Xiaomi", category: "home-appliance", aiScore: 75, dealScore: 82 });
  const vacuum = await findOrCreateProduct("Máy hút bụi cầm tay", { brand: "Dyson", category: "home-appliance", aiScore: 80, dealScore: 65 });

  if ((await productMerchantPrices.count({ where: { productId: airpods.id } })) === 0) {
    const now = new Date();
    await productMerchantPrices.save([
      productMerchantPrices.create({ productId: airpods.id, merchantId: cellphoneS.id, price: "4990000", productUrl: "https://cellphones.example/airpods-pro-2", observedAt: now }),
      productMerchantPrices.create({ productId: airpods.id, merchantId: dienMayXanh.id, price: "5190000", productUrl: "https://dienmayxanh.example/airpods-pro-2", observedAt: now }),
    ]);
  }
  if ((await productMerchantPrices.count({ where: { productId: robotVacuum.id } })) === 0) {
    await productMerchantPrices.save(
      productMerchantPrices.create({ productId: robotVacuum.id, merchantId: dienMayXanh.id, price: "5990000", productUrl: "https://dienmayxanh.example/robot-hut-bui", observedAt: new Date() })
    );
  }
  if ((await productMerchantPrices.count({ where: { productId: vacuum.id } })) === 0) {
    await productMerchantPrices.save(
      productMerchantPrices.create({ productId: vacuum.id, merchantId: cellphoneS.id, price: "3490000", productUrl: "https://cellphones.example/may-hut-bui", observedAt: new Date() })
    );
  }

  if ((await priceHistoryPoints.count({ where: { productId: airpods.id } })) === 0) {
    const points: { price: string; daysAgo: number }[] = [
      { price: "5990000", daysAgo: 30 },
      { price: "5590000", daysAgo: 15 },
      { price: "4990000", daysAgo: 0 },
    ];
    await priceHistoryPoints.save(
      points.map((p) => {
        const observedAt = new Date();
        observedAt.setDate(observedAt.getDate() - p.daysAgo);
        return priceHistoryPoints.create({ productId: airpods.id, merchantId: null, price: p.price, observedAt });
      })
    );
  }
  if ((await priceHistoryPoints.count({ where: { productId: robotVacuum.id } })) === 0) {
    await priceHistoryPoints.save(priceHistoryPoints.create({ productId: robotVacuum.id, merchantId: null, price: "5990000", observedAt: new Date() }));
  }
  if ((await priceHistoryPoints.count({ where: { productId: vacuum.id } })) === 0) {
    await priceHistoryPoints.save(priceHistoryPoints.create({ productId: vacuum.id, merchantId: null, price: "3490000", observedAt: new Date() }));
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

  // --- Local Product Completion Phase (2026-08-22): demo data across the
  // remaining pillars, so the Owner's first local run already has content
  // to click through instead of empty states everywhere
  // (LOCAL_PRODUCT_COMPLETION_READINESS_REPORT.md Phase 3). All idempotent
  // via count guards on the owner's rows, matching this file's existing
  // convention. Deliberately does NOT seed `audit_logs` — an audit trail's
  // whole purpose is to record genuinely real actions, so a synthetic
  // seed-time entry would misrepresent the log; the audit trail instead
  // fills in naturally the moment the Owner performs real actions locally.

  // Deal Radar: one item already past its target (fryer, target above
  // current price) so PriceCheckScheduler flips it to TARGET_REACHED and
  // fires a real notification on the very first tick after boot — and one
  // item still genuinely watching (TV, target below current price, won't
  // trigger) so both list states are visible immediately.
  if ((await watchlistItems.count({ where: { userId: owner.id } })) === 0) {
    await watchlistItems.save([
      watchlistItems.create({ userId: owner.id, productId: fryer.id, targetPrice: "2000000", status: DealWatchlistStatus.WATCHING }),
      watchlistItems.create({ userId: owner.id, productId: tv.id, targetPrice: "9000000", status: DealWatchlistStatus.WATCHING }),
    ]);
  }

  // --- Local Onboarding + Family + Demo Data Phase: watchlist entries for
  // the 3 new Deal Radar products, per-product find-or-create.
  async function findOrCreateWatchlistItem(productId: string, targetPrice: string, status: DealWatchlistStatus): Promise<void> {
    const existing = await watchlistItems.findOne({ where: { userId: owner.id, productId } });
    if (!existing) await watchlistItems.save(watchlistItems.create({ userId: owner.id, productId, targetPrice, status }));
  }
  await findOrCreateWatchlistItem(airpods.id, "5000000", DealWatchlistStatus.TARGET_REACHED);
  await findOrCreateWatchlistItem(robotVacuum.id, "5000000", DealWatchlistStatus.WATCHING);
  await findOrCreateWatchlistItem(vacuum.id, "3000000", DealWatchlistStatus.WATCHING);
  if ((await priceAlerts.count({ where: { userId: owner.id } })) === 0) {
    await priceAlerts.save(
      priceAlerts.create({
        userId: owner.id,
        productId: phone.id,
        alertType: PriceAlertType.PRICE_DROP_AMOUNT,
        targetPrice: "1000000",
        channels: [PriceAlertChannel.APP],
        status: PriceAlertStatus.ACTIVE,
      })
    );
  }

  // --- AI: one demo conversation so the AI screen isn't empty on first load ---
  if ((await aiConversations.count({ where: { userId: owner.id } })) === 0) {
    const conversation = await aiConversations.save(aiConversations.create({ familyId: family.id, userId: owner.id, title: "Tư vấn mua TV" }));
    await aiMessages.save([
      aiMessages.create({ conversationId: conversation.id, role: "user", content: "Tôi nên mua TV nào cho phòng khách?" }),
      aiMessages.create({ conversationId: conversation.id, role: "assistant", content: "Với ngân sách dưới 15 triệu, Tivi Samsung 55 inch 4K đang có giá tốt trên Deal Radar." }),
      aiMessages.create({ conversationId: conversation.id, role: "user", content: "Giá này có giảm thêm không?" }),
    ]);
  }

  // --- Local Onboarding + Family + Demo Data Phase: a few more AI
  // conversations (Part 5G's named examples) illustrating family context
  // (tasks/calendar/shopping), per-title find-or-create.
  async function findOrCreateConversation(title: string, messages: { role: "user" | "assistant"; content: string }[]): Promise<void> {
    const existing = await aiConversations.findOne({ where: { userId: owner.id, title } });
    if (existing) return;
    const conversation = await aiConversations.save(aiConversations.create({ familyId: family!.id, userId: owner.id, title }));
    await aiMessages.save(messages.map((m) => aiMessages.create({ conversationId: conversation.id, role: m.role, content: m.content })));
  }
  await findOrCreateConversation("Kế hoạch cuối tuần", [
    { role: "user", content: "Giúp tôi lên kế hoạch cuối tuần cho cả nhà." },
    { role: "assistant", content: "Gia đình mình có sự kiện 'Đi siêu thị cuối tuần' và task 'Đặt vé cuối tuần' đang chờ — mình có thể sắp xếp đi siêu thị buổi sáng, sau đó xử lý việc đặt vé nhé." },
  ]);
  await findOrCreateConversation("Danh sách mua sắm", [
    { role: "user", content: "Danh sách mua sắm nhà mình còn thiếu gì không?" },
    { role: "assistant", content: "Hiện còn 'Rau củ', 'Thịt heo', 'Nước rửa chén' và 'Bột giặt' đang ở trạng thái cần mua trong danh sách 'Danh sách mua sắm' của gia đình." },
  ]);
  await findOrCreateConversation("Chuẩn bị sinh nhật cho con", [
    { role: "user", content: "Sinh nhật con còn thiếu chuẩn bị gì?" },
    { role: "assistant", content: "Trong checklist 'Chuẩn bị sinh nhật con', bánh kem và quà tặng đã xong — còn bóng bay trang trí và thiệp mời chưa hoàn thành." },
  ]);

  // --- AI Memory: one entry per category so all filter chips have content ---
  if ((await aiMemoryEntries.count({ where: { userId: owner.id } })) === 0) {
    await aiMemoryEntries.save([
      aiMemoryEntries.create({ userId: owner.id, category: AiMemoryCategory.SHOPPING, summary: "Thích TV Samsung, ngân sách dưới 15 triệu", itemRef: { productId: tv.id } }),
      aiMemoryEntries.create({ userId: owner.id, category: AiMemoryCategory.FAMILY, summary: "Có 2 con nhỏ, cần lên kế hoạch việc nhà cẩn thận", itemRef: null }),
      aiMemoryEntries.create({ userId: owner.id, category: AiMemoryCategory.PREFERENCES, summary: "Ưu tiên mua hàng online vào buổi tối", itemRef: null }),
    ]);
  }
  if ((await aiMemoryEntries.count({ where: { userId: owner.id, category: AiMemoryCategory.BUSINESS } })) === 0) {
    await aiMemoryEntries.save(
      aiMemoryEntries.create({ userId: owner.id, category: AiMemoryCategory.BUSINESS, summary: "Quan tâm phần mềm kế toán đơn giản cho hộ kinh doanh nhỏ", itemRef: null })
    );
  }

  // --- Preferences: only the 3 Slice-08-exposed fields are set; the 4 reserved columns stay null ---
  if ((await userPreferences.count({ where: { userId: owner.id } })) === 0) {
    await userPreferences.save(
      userPreferences.create({
        userId: owner.id,
        interests: ["Điện tử", "Du lịch"],
        budgetRange: "5-20 triệu",
        preferredChannels: ["Shopee", "Tiki"],
      })
    );
  }

  // --- Notifications: 2 unread rows so Home's unreadCount > 0 on first load ---
  if ((await notifications.count({ where: { userId: owner.id } })) === 0) {
    await notifications.save([
      notifications.create({ userId: owner.id, familyId: family.id, type: NotificationType.TASK_ASSIGNED, title: "Bạn được giao việc mới", body: "Dọn nhà" }),
      notifications.create({ userId: owner.id, familyId: null, type: NotificationType.PRICE_ALERT_TRIGGERED, title: "Giá đã giảm!", body: "Nồi chiên không dầu 5L đã đạt giá mục tiêu" }),
    ]);
  }

  // --- Local Onboarding + Family + Demo Data Phase: extends notifications
  // to 5-8 rows (Part 5I) — task reminder, deal alert, family activity,
  // calendar reminder. Per-title find-or-create.
  async function findOrCreateNotification(type: NotificationType, title: string, body: string, familyId: string | null): Promise<void> {
    const existing = await notifications.findOne({ where: { userId: owner.id, title } });
    if (!existing) await notifications.save(notifications.create({ userId: owner.id, familyId, type, title, body }));
  }
  await findOrCreateNotification(NotificationType.CALENDAR_REMINDER, "Sắp diễn ra: Họp phụ huynh", "Còn 2 ngày nữa", family.id);
  await findOrCreateNotification(NotificationType.TASK_COMPLETED, "Đã hoàn thành: Mua đồ dùng học tập", "Bin đã hoàn thành việc này", family.id);
  await findOrCreateNotification(NotificationType.FAMILY_INVITATION, "Hoạt động gia đình", "Linh đã thêm 1 checklist mới: Chuẩn bị sinh nhật con", family.id);
  await findOrCreateNotification(NotificationType.PRICE_ALERT_TRIGGERED, "AirPods Pro 2 đã giảm giá", "Đã đạt giá mục tiêu 5.000.000đ", null);

  // --- Business: one demo lead (Owner Decision from business-lead.entity.ts's own requestCode format, CHN-YYMMDD-XXXXXX) ---
  if ((await businessLeads.count({ where: { userId: owner.id } })) === 0) {
    const now = new Date();
    const stamp = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const requestCode = `CHN-${stamp}-${randomBytes(3).toString("hex").toUpperCase()}`;
    await businessLeads.save(
      businessLeads.create({
        userId: owner.id,
        fullName: owner.displayName ?? "Minh (Owner)",
        phone: owner.phone ?? undefined,
        email: "minh@example.com",
        companyName: "Gia đình Minh Co.",
        companySizeRange: "1-10",
        budgetRange: "5-20 triệu/tháng",
        needs: "Cần phần mềm kế toán đơn giản cho hộ kinh doanh nhỏ",
        consentAt: now,
        requestCode,
        status: BusinessLeadStatus.NEW,
      })
    );
  }

  // eslint-disable-next-line no-console
  console.log(
    "Seed complete: family+members+tasks+admins (Slice 01), calendar event+checklist+shopping list (Slice 02), shopping catalog+deal radar (Slice 06), business solutions catalog (Slice 07), watchlist+alerts+AI conversation+AI memory+preferences+notifications+business lead (Local Product Completion Phase), extended tasks/calendar/checklists/shopping/deal-radar-products/AI-conversations/notifications to demo-ready counts (Local Onboarding + Family + Demo Data Phase)."
  );
  await ds.destroy();
}

seed().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
