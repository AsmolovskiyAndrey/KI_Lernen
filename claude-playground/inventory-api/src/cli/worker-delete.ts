// npm run worker:delete -- --email <email>
// Deletes a worker and all their sessions, so they lose access at once.

import { loadConfig } from "../config/env.ts";
import { openDatabase } from "../db/client.ts";
import { deleteWorker } from "../workers/worker-accounts.ts";
import { readEmailArgument, reportFailure } from "./worker-cli.ts";

const usage = "Usage: npm run worker:delete -- --email <email>";

const nothingChanged = "No worker was deleted.";

function main(): number {
  const email = readEmailArgument();
  if (email === null) {
    console.error(usage);
    return 2;
  }

  const db = openDatabase(loadConfig().DATABASE_URL);
  try {
    const worker = deleteWorker(db, email);
    console.log(
      `Deleted worker #${worker.id}: ${worker.name} <${worker.email}>. ` +
        "All their sessions have ended.",
    );
    return 0;
  } finally {
    db.$client.close();
  }
}

try {
  process.exitCode = main();
} catch (error) {
  process.exitCode = reportFailure(error, nothingChanged);
}
