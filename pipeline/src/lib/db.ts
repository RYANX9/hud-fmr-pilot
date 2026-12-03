import pg from "pg";
export async function withDb<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_URL_DIRECT;
  if (!url) throw new Error("DATABASE_URL_DIRECT not set");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
export async function logRun(c: pg.Client, job: string, status: string, stats: unknown) {
  await c.query("insert into ingest_run(job,status,stats,finished_at) values ($1,$2,$3,now())", [job, status, JSON.stringify(stats)]);
}
