/**
 * Zero-install local PostgreSQL for development (uses the `embedded-postgres` binaries).
 * Not needed if you point DATABASE_URL at Supabase / Neon / your own Postgres.
 *
 *   npm run db:local        # starts Postgres on :54329, data in ./.pgdata  (keep this terminal open)
 *   npm run db:push && npm run db:seed
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const PORT = Number(process.env.PGPORT ?? 54329);
const dir = path.resolve(process.cwd(), ".pgdata");

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    user: "postgres",
    password: "postgres",
    port: PORT,
    persistent: true,
    // Force UTF-8 (the Windows default WIN1252 cannot store "→", "€", etc.)
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
  });
  const fresh = !existsSync(path.join(dir, "PG_VERSION"));
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) await pg.createDatabase("portline");
  console.log(`\n✔ Local Postgres ready: postgresql://postgres:postgres@localhost:${PORT}/portline`);
  console.log("  Press Ctrl+C to stop.\n");

  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  setInterval(() => {}, 1 << 30);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
