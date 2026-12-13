import "dotenv/config";
import { PrismaClient, type Prisma } from "@prisma/client";

/*
  One-off, and safe to run again.

  Restaurant leads saved before the statuses changed would no longer load:
  Prisma rejects a stored value that is not in the enum any more. This moves
  them to the current statuses,

    new, followup  ->  pending
    converted      ->  open      (and converted_at becomes opened_at)

  and fills in the work fields added at the same time. Run it once, after
  `npm run db:push`:

    npm run db:migrate-lead-statuses
*/

const prisma = new PrismaClient();

const RENAMES: Array<[from: string, to: string]> = [
  ["new", "pending"],
  ["followup", "pending"],
  ["converted", "open"],
];

async function update(collection: string, updates: Prisma.InputJsonObject[]): Promise<number> {
  const result = (await prisma.$runCommandRaw({ update: collection, updates })) as {
    nModified?: number;
  };
  return result.nModified ?? 0;
}

async function main() {
  for (const [from, to] of RENAMES) {
    const leads = await update("restaurant_leads", [
      { q: { status: from }, u: { $set: { status: to } }, multi: true },
    ]);
    const history = await update("restaurant_lead_activities", [
      { q: { outcome: from }, u: { $set: { outcome: to } }, multi: true },
    ]);
    console.log(`${from} -> ${to}: ${leads} leads, ${history} history entries`);
  }

  const renamed = await update("restaurant_leads", [
    {
      q: { converted_at: { $exists: true } },
      u: { $rename: { converted_at: "opened_at" } },
      multi: true,
    },
  ]);
  const filled = await update("restaurant_leads", [
    { q: { work_progress: { $exists: false } }, u: { $set: { work_progress: 0 } }, multi: true },
    { q: { deposit_total: { $exists: false } }, u: { $set: { deposit_total: 0 } }, multi: true },
    { q: { documents: { $exists: false } }, u: { $set: { documents: [] } }, multi: true },
  ]);

  console.log(`converted_at -> opened_at: ${renamed} leads`);
  console.log(`work fields filled in: ${filled} changes`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
