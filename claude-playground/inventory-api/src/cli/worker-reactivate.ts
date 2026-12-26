// npm run worker:reactivate -- --email <email>
// Gives a deactivated worker access back. Their password stays the same.

import { loadConfig } from "../config/env.ts";
import { openDatabase } from "../db/client.ts";
import { reactivateWorker } from "../workers/worker-accounts.ts";
import { readEmailArgument, reportFailure } from "./worker-cli.ts";

const usage = "Usage: npm run worker:reactivate -- --email <email>";

const nothingChanged = "No worker was reactivated.";

function main(): number {
  const email = readEmailArgument();
  if (email === null) {
    console.error(usage);
    return 2;
  }

  const db = openDatabase(loadConfig().DATABASE_URL);
  try {
    const worker = reactivateWorker(db, email);
    console.log(
      `Reactivated worker #${worker.id}: ${worker.name} <${worker.email}>. ` +
        "They can sign in with their current password.",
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
