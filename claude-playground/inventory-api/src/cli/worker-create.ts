// npm run worker:create -- --email <email> --name <name>
// Creates a worker. The password is read from a hidden prompt, never from
// arguments, so it does not appear on screen or in the shell history.

import { parseArgs } from "node:util";
import { loadConfig } from "../config/env.ts";
import { openDatabase } from "../db/client.ts";
import { createWorker } from "../workers/worker-accounts.ts";
import { normalizePassword } from "../workers/password.ts";
import { promptHidden } from "./hidden-prompt.ts";
import { reportFailure } from "./worker-cli.ts";

const usage =
  'Usage: npm run worker:create -- --email <email> --name "<name>"\n' +
  "The password is asked for in a hidden prompt.";

function readArguments(): { email: string; name: string } | null {
  try {
    const { values } = parseArgs({
      options: {
        email: { type: "string" },
        name: { type: "string" },
      },
      strict: true,
      allowPositionals: false,
    });
    if (values.email === undefined || values.name === undefined) return null;
    return { email: values.email, name: values.name };
  } catch {
    return null;
  }
}

async function main(): Promise<number> {
  const args = readArguments();
  if (args === null) {
    console.error(usage);
    return 2;
  }

  const password = await promptHidden("Password: ");
  const repeated = await promptHidden("Repeat password: ");
  if (normalizePassword(password) !== normalizePassword(repeated)) {
    console.error("Error: the passwords do not match. No worker was created.");
    return 1;
  }

  const db = openDatabase(loadConfig().DATABASE_URL);
  try {
    const worker = await createWorker(db, { ...args, password });
    console.log(
      `Created worker #${worker.id}: ${worker.name} <${worker.email}>`,
    );
    return 0;
  } finally {
    db.$client.close();
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  process.exitCode = reportFailure(error, "No worker was created.");
}
