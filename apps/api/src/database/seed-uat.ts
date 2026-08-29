import "reflect-metadata";
import { AppDataSource } from "./data-source";
import { User } from "./entities/user.entity";
import { Family } from "./entities/family.entity";
import { FamilyMember, FamilyRole } from "./entities/family-member.entity";
import { Task, TaskPriority, TaskStatus } from "./entities/task.entity";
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
import { DealWatchlistItem, DealWatchlistStatus } from "./entities/deal-watchlist-item.entity";
import { Notification, NotificationType } from "./entities/notification.entity";

/**
 * Dedicated UAT dataset (`npm run seed:uat`) — deliberately separate from
 * `seed.ts`'s long-running dev-history demo data (which has accumulated
 * cross-session test artifacts, see LOCAL_ONBOARDING_FAMILY_DEMO_DATA_
 * IMPLEMENTATION_REPORT.md §16), so an Owner running a UAT pass gets a
 * clean, purpose-built "Gia đình UAT" family instead. Same architecture as
 * seed.ts on purpose (§4 of the request this file implements — "không tạo
 * hệ thống seed/mock riêng biệt làm sai kiến trúc hiện tại"): the same
 * TypeORM DataSource/repositories, the same idempotent find-or-create-by-
 * natural-key pattern, no new framework, no raw SQL. Every row here is
 * real backend data, reachable through the exact same
 * services/controllers/entities the app uses at runtime — nothing here is
 * frontend-visible mock data.
 *
 * Idempotent: every insert below is guarded by a find-by-natural-key check
 * (title within family/list/checklist, or the unique (userId,productId)
 * constraint for watchlist items), so re-running this script never
 * duplicates rows — safe to reseed/reset by re-running.
 */
async function seedUat() {
  const ds = await AppDataSource.initialize();

  const users = ds.getRepository(User);
  const families = ds.getRepository(Family);
  const members = ds.getRepository(FamilyMember);
  const tasks = ds.getRepository(Task);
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
  const watchlistItems = ds.getRepository(DealWatchlistItem);
  const notifications = ds.getRepository(Notification);

  async function findOrCreateUser(phone: string, displayName: string): Promise<User> {
    return (await users.findOne({ where: { phone } })) ?? (await users.save(users.create({ phone, displayName })));
  }

  // --- A. UAT Family ---
  const owner = await findOrCreateUser("+84900001001", "Chủ hộ UAT");
  const spouse = await findOrCreateUser("+84900001002", "Vợ/Chồng UAT");
  const child1 = await findOrCreateUser("+84900001003", "Con 1 UAT");
  const child2 = await findOrCreateUser("+84900001004", "Con 2 UAT");

  let family = await families.findOne({ where: { ownerId: owner.id, name: "Gia đình UAT" } });
  if (!family) {
    family = await families.save(families.create({ name: "Gia đình UAT", ownerId: owner.id }));
  }
  async function findOrCreateMembership(userId: string, role: FamilyRole): Promise<void> {
    const existing = await members.findOne({ where: { familyId: family!.id, userId } });
    if (!existing) await members.save(members.create({ familyId: family!.id, userId, role }));
  }
  await findOrCreateMembership(owner.id, FamilyRole.OWNER);
  await findOrCreateMembership(spouse.id, FamilyRole.ADMIN);
  await findOrCreateMembership(child1.id, FamilyRole.MEMBER);
  await findOrCreateMembership(child2.id, FamilyRole.MEMBER);

  // --- B. Tasks (7, mixed status/priority/assignee/due date) ---
  // "Việc đã quá hạn" (7) demonstrates overdue via the existing dueAt field
  // on a TODO task in the past — TaskStatus has no OVERDUE value in the
  // schema (TODO/IN_PROGRESS/COMPLETED/CANCELLED only) and none is added
  // here (§10 of the request: minimal schema changes only when required —
  // this doesn't require one, "overdue" is a derived UI/query concept, not
  // a stored state).
  const inDays = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);
  async function findOrCreateTask(title: string, fields: Partial<Task>): Promise<Task> {
    const existing = await tasks.findOne({ where: { familyId: family!.id, title } });
    if (existing) return existing;
    return tasks.save(tasks.create({ familyId: family!.id, title, createdBy: owner.id, ...fields }));
  }
  await findOrCreateTask("Tìm tivi tầm giá 10 triệu", {
    assigneeId: owner.id,
    priority: TaskPriority.NORMAL,
    status: TaskStatus.COMPLETED,
    completedAt: new Date(),
    description: "Được tạo từ đề xuất của Trợ lý AI, đã xác nhận và hoàn thành.",
  });
  await findOrCreateTask("Đặt lịch khám cho con", { assigneeId: owner.id, priority: TaskPriority.HIGH, status: TaskStatus.TODO, dueAt: inDays(2) });
  await findOrCreateTask("Mua sữa cho con", { assigneeId: spouse.id, priority: TaskPriority.NORMAL, status: TaskStatus.TODO });
  await findOrCreateTask("Thanh toán tiền điện", { assigneeId: owner.id, priority: TaskPriority.NORMAL, status: TaskStatus.TODO, dueAt: inDays(1) });
  await findOrCreateTask("Chuẩn bị đồ đi du lịch", { assigneeId: spouse.id, priority: TaskPriority.NORMAL, status: TaskStatus.IN_PROGRESS });
  await findOrCreateTask("Kiểm tra hợp đồng bảo hiểm", { assigneeId: owner.id, priority: TaskPriority.LOW, status: TaskStatus.TODO });
  await findOrCreateTask("Việc đã quá hạn", { assigneeId: owner.id, priority: TaskPriority.HIGH, status: TaskStatus.TODO, dueAt: inDays(-3) });

  // --- C. Calendar (5 events: today x3, tomorrow, this weekend) ---
  const atToday = (hour: number, minute = 0) => {
    const d = new Date();
    d.setHours(hour, minute, 0, 0);
    return d;
  };
  const atInDays = (n: number, hour: number, minute = 0) => {
    const d = new Date(Date.now() + n * 24 * 60 * 60 * 1000);
    d.setHours(hour, minute, 0, 0);
    return d;
  };
  const daysUntilSaturday = (6 - new Date().getDay() + 7) % 7 || 7;
  async function findOrCreateEvent(title: string, startAt: Date, endAt: Date, attendeeIds: string[]): Promise<void> {
    const existing = await calendarEvents.findOne({ where: { familyId: family!.id, title } });
    if (existing) return;
    const event = await calendarEvents.save(calendarEvents.create({ familyId: family!.id, title, startAt, endAt, createdBy: owner.id }));
    await eventMembers.save(attendeeIds.map((userId) => eventMembers.create({ eventId: event.id, userId })));
  }
  await findOrCreateEvent("Đưa con đi học", atToday(8), atToday(8, 30), [spouse.id, child1.id, child2.id]);
  await findOrCreateEvent("Họp công việc", atToday(10), atToday(11), [owner.id]);
  await findOrCreateEvent("Đón con", atToday(15, 30), atToday(16), [spouse.id, child1.id, child2.id]);
  await findOrCreateEvent("Đánh pickleball", atInDays(1, 19), atInDays(1, 20, 30), [owner.id]);
  await findOrCreateEvent("Sinh nhật gia đình", atInDays(daysUntilSaturday, 18), atInDays(daysUntilSaturday, 21), [owner.id, spouse.id, child1.id, child2.id]);

  // --- D. Checklists (2) ---
  async function findOrCreateChecklist(title: string, items: { label: string; done: boolean }[]): Promise<void> {
    const existing = await checklists.findOne({ where: { familyId: family!.id, title } });
    if (existing) return;
    const checklist = await checklists.save(checklists.create({ familyId: family!.id, title, createdBy: owner.id }));
    await checklistItems.save(
      items.map((it, i) => checklistItems.create({ checklistId: checklist.id, label: it.label, position: i, completedAt: it.done ? new Date() : null }))
    );
  }
  await findOrCreateChecklist("Chuẩn bị đi du lịch", [
    { label: "Vé máy bay", done: true },
    { label: "CCCD/hộ chiếu", done: true },
    { label: "Quần áo", done: true },
    { label: "Đồ cho con", done: false },
    { label: "Thuốc", done: false },
    { label: "Sạc điện thoại", done: false },
  ]);
  await findOrCreateChecklist("Việc nhà cuối tuần", [
    { label: "Dọn nhà", done: false },
    { label: "Giặt quần áo", done: true },
    { label: "Mua thực phẩm", done: false },
    { label: "Dọn tủ lạnh", done: false },
  ]);

  // --- E. Shopping (2 lists) ---
  async function findOrCreateShoppingList(name: string, items: { name: string; quantity?: string; status: ShoppingItemStatus }[]): Promise<void> {
    const existing = await shoppingLists.findOne({ where: { familyId: family!.id, name } });
    if (existing) return;
    const list = await shoppingLists.save(shoppingLists.create({ familyId: family!.id, name, createdBy: owner.id }));
    await shoppingItems.save(
      items.map((it) => shoppingItems.create({ shoppingListId: list.id, name: it.name, quantity: it.quantity ?? null, status: it.status, createdBy: owner.id }))
    );
  }
  await findOrCreateShoppingList("Siêu thị cuối tuần", [
    { name: "Sữa", quantity: "2 hộp", status: ShoppingItemStatus.PURCHASED },
    { name: "Trứng", quantity: "1 chục", status: ShoppingItemStatus.PURCHASED },
    { name: "Rau", status: ShoppingItemStatus.NEEDED },
    { name: "Thịt", status: ShoppingItemStatus.NEEDED },
    { name: "Hoa quả", status: ShoppingItemStatus.IN_CART },
    { name: "Nước uống", status: ShoppingItemStatus.NEEDED },
  ]);
  await findOrCreateShoppingList("Mua đồ cho con", [
    { name: "Sách", status: ShoppingItemStatus.NEEDED },
    { name: "Quần áo", status: ShoppingItemStatus.NEEDED },
    { name: "Đồ dùng học tập", status: ShoppingItemStatus.IN_CART },
  ]);

  // --- F. Deal Radar (5 products, cross-family-shared catalog like seed.ts's) ---
  async function findOrCreateMerchant(name: string): Promise<Merchant> {
    return (await merchants.findOne({ where: { name } })) ?? (await merchants.save(merchants.create({ name })));
  }
  const dienMayXanh = await findOrCreateMerchant("Điện Máy Xanh");
  const cellphoneS = await findOrCreateMerchant("CellphoneS");

  async function findOrCreateProduct(name: string, fields: Partial<Product>): Promise<Product> {
    return (await products.findOne({ where: { name } })) ?? (await products.save(products.create({ name, ...fields })));
  }
  const smartTv = await findOrCreateProduct("Smart TV 55 inch", { brand: "Samsung", category: "electronics", aiScore: 88, dealScore: 95 });
  const robotVacuum = await findOrCreateProduct("Robot hút bụi UAT", { brand: "Xiaomi", category: "home-appliance", aiScore: 75, dealScore: 60 });
  const airPurifier = await findOrCreateProduct("Máy lọc không khí UAT", { brand: "Sharp", category: "home-appliance", aiScore: 70, dealScore: 55 });
  const laptop = await findOrCreateProduct("Laptop UAT", { brand: "Dell", category: "electronics", aiScore: 82, dealScore: 50 });
  const washer = await findOrCreateProduct("Máy giặt UAT", { brand: "LG", category: "home-appliance", aiScore: 78, dealScore: 58 });

  async function ensurePrice(product: Product, merchant: Merchant, price: string): Promise<void> {
    const existing = await productMerchantPrices.findOne({ where: { productId: product.id, merchantId: merchant.id } });
    if (!existing) await productMerchantPrices.save(productMerchantPrices.create({ productId: product.id, merchantId: merchant.id, price, observedAt: new Date() }));
  }
  await ensurePrice(smartTv, dienMayXanh, "9990000");
  await ensurePrice(robotVacuum, cellphoneS, "5990000");
  await ensurePrice(airPurifier, dienMayXanh, "3490000");
  await ensurePrice(laptop, cellphoneS, "14990000");
  await ensurePrice(washer, dienMayXanh, "7990000");

  // Smart TV: declining history from 12.990.000 -> 9.990.000 (~23% off) so
  // the "Đang có deal" tab has a real, visible discount, not a flat line.
  if ((await priceHistoryPoints.count({ where: { productId: smartTv.id } })) === 0) {
    const points: { price: string; daysAgo: number }[] = [
      { price: "12990000", daysAgo: 30 },
      { price: "11990000", daysAgo: 15 },
      { price: "9990000", daysAgo: 0 },
    ];
    await priceHistoryPoints.save(
      points.map((p) => {
        const observedAt = new Date();
        observedAt.setDate(observedAt.getDate() - p.daysAgo);
        return priceHistoryPoints.create({ productId: smartTv.id, merchantId: null, price: p.price, observedAt });
      })
    );
  }
  for (const p of [robotVacuum, airPurifier, laptop, washer]) {
    if ((await priceHistoryPoints.count({ where: { productId: p.id } })) === 0) {
      await priceHistoryPoints.save(priceHistoryPoints.create({ productId: p.id, merchantId: null, price: (await productMerchantPrices.findOneBy({ productId: p.id }))!.price, observedAt: new Date() }));
    }
  }

  // Watchlist: TV's real price (9.990.000) is already at/below its target
  // -> TARGET_REACHED (the "Đang có deal" tab). Robot vacuum's target is
  // above current price -> still WATCHING (the "Đang theo dõi" tab). Both
  // tabs therefore show real, distinct data, not the same list twice.
  async function findOrCreateWatchlistItem(product: Product, targetPrice: string, status: DealWatchlistStatus): Promise<void> {
    const existing = await watchlistItems.findOne({ where: { userId: owner.id, productId: product.id } });
    if (!existing) await watchlistItems.save(watchlistItems.create({ userId: owner.id, productId: product.id, targetPrice, status }));
  }
  await findOrCreateWatchlistItem(smartTv, "10500000", DealWatchlistStatus.TARGET_REACHED);
  await findOrCreateWatchlistItem(robotVacuum, "5000000", DealWatchlistStatus.WATCHING);
  await findOrCreateWatchlistItem(airPurifier, "3000000", DealWatchlistStatus.WATCHING);

  // --- G. Notifications (5, via the Notification entity/repository — same
  // mechanism seed.ts's own notification block already uses; there is no
  // separate NotificationsService.enqueue() call in that precedent either,
  // since these are offline-seeded historical rows, not live BullMQ-queued
  // events — see this file's header comment). No AI-specific
  // NotificationType exists in the schema (§10: not adding one for a single
  // cosmetic label) — notification 5 below is expressed using the existing
  // TASK_ASSIGNED type, its title text carrying the "AI proposed this" framing.
  async function findOrCreateNotification(type: NotificationType, title: string, body: string, familyId: string | null): Promise<void> {
    const existing = await notifications.findOne({ where: { userId: owner.id, title } });
    if (!existing) await notifications.save(notifications.create({ userId: owner.id, familyId, type, title, body }));
  }
  await findOrCreateNotification(NotificationType.TASK_ASSIGNED, "Bạn có một nhiệm vụ sắp đến hạn", "Thanh toán tiền điện — hạn trong 1 ngày", family.id);
  await findOrCreateNotification(NotificationType.CALENDAR_REMINDER, "Đã đến giờ sự kiện Đưa con đi học", "08:00 hôm nay", family.id);
  await findOrCreateNotification(NotificationType.PRICE_ALERT_TRIGGERED, "Deal Smart TV đang giảm giá", "Smart TV 55 inch giảm còn 9.990.000đ (~23%)", null);
  await findOrCreateNotification(NotificationType.TASK_ASSIGNED, "Bạn được giao nhiệm vụ Mua sữa cho con", "Giao bởi Chủ hộ UAT", family.id);
  await findOrCreateNotification(NotificationType.TASK_ASSIGNED, "AI đã đề xuất tạo nhiệm vụ Tìm tivi tầm giá 10 triệu", "Đã xác nhận và hoàn thành", family.id);

  // eslint-disable-next-line no-console
  console.log(
    `UAT seed complete. Family "Gia đình UAT" (${family.id}), owner phone +84900001001. ` +
      `4 members, 7 tasks, 5 calendar events, 2 checklists (10 items), 2 shopping lists (9 items), ` +
      `5 Deal Radar products + 3 watchlist items, 5 notifications.`
  );
  await ds.destroy();
}

seedUat().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
