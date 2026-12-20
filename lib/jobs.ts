import { zone, localDay } from "./domain";
export function due(now: Date) {
  const day = localDay(now),
    hour = Number(
      new Intl.DateTimeFormat("pt-BR", {
        timeZone: zone,
        hourCycle: "h23",
        hour: "2-digit",
      }).format(now),
    );
  const slots: [string, number][] = [
    ["financeiro", 8],
    ["tributos", 9],
    ["financeiro", 20],
    ["assinaturas", 20],
  ];
  if (new Date(day + "T12:00Z").getUTCDay() === 1) slots.push(["seguros", 9]);
  if (day === "2027-11-20") slots.push(["revisao-contratual", 9]);
  return slots
    .filter(([, h]) => h <= hour)
    .map(([routine, slot]) => ({ routine, slot, day }));
}
export const insertJob =
  "insert into jobs(owner_id,routine,local_day,slot) values ($1,$2,$3,$4) on conflict do nothing";
export const claimJob =
  "select * from jobs where completed_at is null and owner_id=$1 order by id limit 1 for update skip locked";
