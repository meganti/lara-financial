import { readFileSync } from "node:fs";
import { Client } from "pg";
async function migrate() {
  if (!process.env.DATABASE_URL)
    throw Error("Defina DATABASE_URL para a base local.");
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query("begin");
    await db.query(readFileSync("migrations/001_core.sql", "utf8"));
    await db.query("commit");
  } catch (e) {
    await db.query("rollback");
    throw e;
  } finally {
    await db.end();
  }
}
migrate().catch(() => {
  console.error(
    "Migração indisponível. Confira sua base local e DATABASE_URL.",
  );
  process.exitCode = 1;
});
