import { Client } from "pg";
import { due, claimJob, insertJob } from "../lib/jobs";
import { demo, series, add } from "../lib/domain";
async function run() {
  if (!process.env.DATABASE_URL) throw Error("DATABASE_URL");
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  const owner = "simulation";
  await db.connect();
  try {
    for (const j of due(new Date()))
      await db.query(insertJob, [owner, j.routine, j.day, j.slot]);
    while (true) {
      await db.query("begin");
      const job = (await db.query(claimJob, [owner])).rows[0];
      if (!job) {
        await db.query("commit");
        break;
      }
      const day = (
        await db.query("select local_day::text as day from jobs where id=$1", [
          job.id,
        ])
      ).rows[0].day;
      const data = demo(day);
      const result =
        job.routine === "financeiro"
          ? {
              mode: "simulation",
              minimum: Math.min(
                ...series(data, data.primary, day, add(day, 30)).points.map(
                  (p) => p.value,
                ),
              ),
            }
          : { mode: "simulation", status: "adapter_pending" };
      await db.query(
        "update jobs set completed_at=now(), result=$1 where id=$2",
        [result, job.id],
      );
      await db.query("commit");
    }
  } finally {
    await db.end();
  }
}
async function tick() {
  try {
    await run();
  } catch {
    console.error("Worker indisponível. Verifique a base e as migrações.");
    if (process.argv.includes("--once")) process.exitCode = 1;
  }
  if (!process.argv.includes("--once")) setTimeout(tick, 60000);
}
tick();
