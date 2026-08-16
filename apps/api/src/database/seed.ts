import "reflect-metadata";
import * as bcrypt from "bcrypt";
import { AppDataSource } from "./data-source";
import { User } from "./entities/user.entity";
import { Family } from "./entities/family.entity";
import { FamilyMember, FamilyRole } from "./entities/family-member.entity";
import { Task, TaskPriority, TaskStatus } from "./entities/task.entity";
import { AdminUser, AdminRole } from "./entities/admin-user.entity";

/**
 * Dev/staging seed data (IMPLEMENTATION_PLAN.md §35 Slice 01 deliverables):
 * a multi-member family with mixed OWNER/ADMIN/MEMBER roles, one task per
 * lifecycle state, and one admin user per platform role. All data below is
 * clearly synthetic local-dev content, never production data.
 */
async function seed() {
  const ds = await AppDataSource.initialize();

  const users = ds.getRepository(User);
  const families = ds.getRepository(Family);
  const members = ds.getRepository(FamilyMember);
  const tasks = ds.getRepository(Task);
  const adminUsers = ds.getRepository(AdminUser);

  const owner = await users.save(users.create({ phone: "+84900000001", displayName: "Minh (Owner)" }));
  const admin = await users.save(users.create({ phone: "+84900000002", displayName: "Linh (Admin)" }));
  const member = await users.save(users.create({ phone: "+84900000003", displayName: "Bin (Member)" }));

  const family = await families.save(families.create({ name: "Gia đình Minh", ownerId: owner.id }));
  await members.save([
    members.create({ familyId: family.id, userId: owner.id, role: FamilyRole.OWNER }),
    members.create({ familyId: family.id, userId: admin.id, role: FamilyRole.ADMIN }),
    members.create({ familyId: family.id, userId: member.id, role: FamilyRole.MEMBER }),
  ]);

  await tasks.save([
    tasks.create({ familyId: family.id, title: "Mua sữa", createdBy: owner.id, assigneeId: member.id, priority: TaskPriority.NORMAL, status: TaskStatus.TODO }),
    tasks.create({ familyId: family.id, title: "Dọn nhà", createdBy: owner.id, assigneeId: admin.id, priority: TaskPriority.HIGH, status: TaskStatus.IN_PROGRESS }),
    tasks.create({ familyId: family.id, title: "Đưa đón con", createdBy: owner.id, assigneeId: owner.id, priority: TaskPriority.URGENT, status: TaskStatus.COMPLETED, completedAt: new Date() }),
    tasks.create({ familyId: family.id, title: "Đặt bàn nhà hàng", createdBy: owner.id, priority: TaskPriority.LOW, status: TaskStatus.CANCELLED, cancelledAt: new Date() }),
  ]);

  const passwordHash = await bcrypt.hash("chonai-dev-password", 10);
  await adminUsers.save([
    adminUsers.create({ email: "viewer@chonai.dev", displayName: "Admin Viewer", passwordHash, role: AdminRole.PLATFORM_VIEWER }),
    adminUsers.create({ email: "support@chonai.dev", displayName: "Admin Support", passwordHash, role: AdminRole.PLATFORM_SUPPORT }),
    adminUsers.create({ email: "admin@chonai.dev", displayName: "Admin Platform", passwordHash, role: AdminRole.PLATFORM_ADMIN }),
  ]);

  // eslint-disable-next-line no-console
  console.log("Seed complete: 1 family (3 members), 4 tasks (one per lifecycle state), 3 admin users.");
  await ds.destroy();
}

seed().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
