// npm run worker:reset-password -- --email <email>
// Gives a worker a new password and ends all their sessions. The password is
// read from a hidden prompt, never from arguments, so it does not appear on
// screen or in the shell history.

import { loadConfig } from "../config/env.ts";
import { openDatabase } from "../db/client.ts";
import { resetPassword } from "../workers/worker-accounts.ts";
import { normalizePassword } from "../workers/password.ts";
import { promptHidden } from "./hidden-prompt.ts";
import { readEmailArgument, reportFailure } from "./worker-cli.ts";

const usage =
  "Usage: npm run worker:reset-password -- --email <email>\n" +
  "The new password is asked for in a hidden prompt.";

const nothingChanged = "The password was not changed.";

async function main(): Promise<number> {
  const email = readEmailArgument();
  if (email === null) {
    console.error(usage);
    return 2;
  }

  const password = await promptHidden("New password: ");
  const repeated = await promptHidden("Repeat new password: ");
  if (normalizePassword(password) !== normalizePassword(repeated)) {
    console.error(`Error: the passwords do not match. ${nothingChanged}`);
    return 1;
  }

  const db = openDatabase(loadConfig().DATABASE_URL);
  try {
    const worker = await resetPassword(db, email, password);
    console.log(
      `Reset the password of worker #${worker.id}: ${worker.name} <${worker.email}>. ` +
        "All their sessions have ended.",
    );
    return 0;
  } finally {
    db.$client.close();
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  process.exitCode = reportFailure(error, nothingChanged);
}
