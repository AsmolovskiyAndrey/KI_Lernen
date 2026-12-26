// npm run worker:deactivate -- --email <email>
// Deactivates a worker and ends all their sessions, so they lose access at
// once. The record stays, so stock movements keep their author (ADR 0004).

import { loadConfig } from "../config/env.ts";
import { openDatabase } from "../db/client.ts";
import { deactivateWorker } from "../workers/worker-accounts.ts";
import { readEmailArgument, reportFailure } from "./worker-cli.ts";

const usage = "Usage: npm run worker:deactivate -- --email <email>";

const nothingChanged = "No worker was deactivated.";

function main(): number {
  const email = readEmailArgument();
  if (email === null) {
    console.error(usage);
    return 2;
  }

  const db = openDatabase(loadConfig().DATABASE_URL);
  try {
    const worker = deactivateWorker(db, email);
    console.log(
      `Deactivated worker #${worker.id}: ${worker.name} <${worker.email}>. ` +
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
