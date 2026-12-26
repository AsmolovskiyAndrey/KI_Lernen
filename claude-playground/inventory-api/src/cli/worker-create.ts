// npm run worker:create -- --email <email> --name <name>
// Creates a worker. The password is read from a hidden prompt, never from
// arguments, so it does not appear on screen or in the shell history.

import { parseArgs } from "node:util";
import { loadConfig } from "../config/env.ts";
import { openDatabase } from "../db/client.ts";
import {
  createWorker,
  WorkerAccountError,
} from "../workers/worker-accounts.ts";
import { normalizePassword } from "../workers/password.ts";
import { PromptAbortedError, promptHidden } from "./hidden-prompt.ts";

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
  if (error instanceof PromptAbortedError) {
    console.error("Aborted. No worker was created.");
    process.exitCode = 130;
  } else if (error instanceof WorkerAccountError) {
    console.error(`Error: ${error.message}. No worker was created.`);
    process.exitCode = 1;
  } else {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}. No worker was created.`);
    if (message.includes("no such table")) {
      console.error('Run "npm run db:migrate" first.');
    }
    process.exitCode = 1;
  }
}
