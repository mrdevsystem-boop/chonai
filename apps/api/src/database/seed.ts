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

  // eslint-disable-next-line no-console
  console.log("Seed complete: family+members+tasks+admins (Slice 01), calendar event+checklist+shopping list (Slice 02).");
  await ds.destroy();
}

seed().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
