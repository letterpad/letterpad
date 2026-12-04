import { PrismaClient } from "@prisma/client";

// Run after prisma migrate deploy. The migration captures the legacy account
// cohort by giving each legacy publication its owner's ID.
const prisma = new PrismaClient();

async function backfillPublications() {
  const quote = process.env.DATABASE_URL?.startsWith("mysql:") ? "`" : '"';
  const table = (name: string) => quote + name + quote;
  const publications = table("Publication");
  const members = table("PublicationMember");

  await prisma.$transaction(async (transaction) => {
    await transaction.$executeRawUnsafe(`
      INSERT INTO ${members} (publication_id, author_id, role)
      SELECT p.id, p.owner_id, 'owner'
      FROM ${publications} p
      WHERE p.id = p.owner_id
        AND NOT EXISTS (
          SELECT 1 FROM ${members} m
          WHERE m.publication_id = p.id AND m.author_id = p.owner_id
        )
    `);

    for (const resource of [
      "Post",
      "Setting",
      "Domain",
      "Upload",
      "Subscriber",
    ]) {
      const qualified = table(resource);
      await transaction.$executeRawUnsafe(`
        UPDATE ${qualified}
        SET publication_id = author_id
        WHERE publication_id IS NULL
          AND author_id IN (SELECT p.owner_id FROM ${publications} p WHERE p.id = p.owner_id)
      `);
    }
  });
}

backfillPublications()
  .then(() => console.log("Publication backfill complete."))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
