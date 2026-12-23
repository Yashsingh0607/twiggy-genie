// Neon when DATABASE_URL is set; otherwise an embedded Postgres (tests, local demo).
let run: (sql: string, params?: any[]) => Promise<{ rows: any[] }>;
if (process.env.DATABASE_URL) {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  pool.on("error", e => console.error("db", e.message));
  run = (s, p) => pool.query(s, p);
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  const lite = new PGlite();
  run = (s, p) => lite.query(s, p) as any;
}
for (const sql of [
  `create table if not exists users (id text primary key, email text unique, pass text, profile jsonb not null, address text not null, cart jsonb not null default '[]')`,
  `create table if not exists tokens (hash text primary key, user_id text not null references users(id))`,
  `create table if not exists orders (id text primary key, user_id text not null references users(id), items jsonb not null, total int not null, created bigint not null, cancelled boolean not null default false)`,
]) await run(sql);
export const q = async (sql: string, params: any[] = []) => (await run(sql, params)).rows;
