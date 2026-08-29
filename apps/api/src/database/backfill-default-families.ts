import "reflect-metadata";
import { AppDataSource } from "./data-source";
import { User } from "./entities/user.entity";
import { Family } from "./entities/family.entity";
import { FamilyMember, FamilyRole } from "./entities/family-member.entity";

/**
 * One-off backfill (2026-08-23, Owner-approved): before AuthService's
 * createUserWithDefaultFamily existed, register()/verifyOtp() created a
 * bare User row with no Family at all. This retroactively gives every
 * pre-existing family-less user the exact same default Family + OWNER
 * membership a new registration gets today — same shape, same transaction
 * discipline, just run once against existing rows instead of at
 * registration time. Idempotent: only touches users with zero
 * family_members rows, so re-running this is a safe no-op.
 */
async function backfill() {
  const ds = await AppDataSource.initialize();
  const users = ds.getRepository(User);
  const members = ds.getRepository(FamilyMember);

  const allUsers = await users.find();
  let created = 0;
  for (const user of allUsers) {
    const existing = await members.findOne({ where: { userId: user.id } });
    if (existing) continue;

    await ds.transaction(async (manager) => {
      const family = await manager.save(Family, manager.create(Family, { name: "Gia đình của tôi", ownerId: user.id }));
      await manager.save(FamilyMember, manager.create(FamilyMember, { familyId: family.id, userId: user.id, role: FamilyRole.OWNER }));
    });
    created += 1;
    // eslint-disable-next-line no-console
    console.log(`Created default Family for ${user.email ?? user.phone} (${user.id})`);
  }

  // eslint-disable-next-line no-console
  console.log(`Backfill complete: ${created} Family created, ${allUsers.length - created} users already had one.`);
  await ds.destroy();
}

backfill().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
