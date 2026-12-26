import { createApp } from "./app.ts";
import { loadConfig } from "./config/env.ts";
import { openDatabase } from "./db/client.ts";
import { warmUpLogin } from "./workers/worker-accounts.ts";

const config = loadConfig();

// Before listening, so the first login has the same timing as the later ones.
await warmUpLogin();

const db = openDatabase(config.DATABASE_URL);
const app = createApp(db, { cookieSecure: config.COOKIE_SECURE });

const server = app.listen(config.PORT, (error) => {
  if (error) throw error;
  console.log(`inventory-api listening on http://localhost:${config.PORT}`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    db.$client.close();
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
