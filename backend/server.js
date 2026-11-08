import { createDb, migrate } from "./src/db.js";
import { createApp } from "./src/app.js";
import { seedBase } from "./src/seed.js";
import { seedDemo } from "./src/seed-demo.js";
import { todayISO } from "./src/lib/dates.js";

const db = createDb(process.env.DATABASE_FILE || undefined);
migrate(db);
seedBase(db, { today: todayISO() });
if (process.env.SEED_DEMO !== "0") seedDemo(db);

const app = createApp(db);
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, () => {
  console.log(`Your Digital Lift running at http://localhost:${port}`);
  console.log(`Demo login: admin@ydl.local / ${process.env.DEMO_PASSWORD || "admin123"}`);
});

function shutdown() {
  server.close(() => {
    try {
      db.close();
    } catch {}
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
