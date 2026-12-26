// Shared parts of the worker CLI commands.

import { parseArgs } from "node:util";
import { WorkerAccountError } from "../workers/worker-accounts.ts";
import { PromptAbortedError } from "./hidden-prompt.ts";

/** Reads `--email <email>`, the only argument. `null` on a usage error. */
export function readEmailArgument(): string | null {
  try {
    const { values } = parseArgs({
      options: { email: { type: "string" } },
      strict: true,
      allowPositionals: false,
    });
    return values.email ?? null;
  } catch {
    return null;
  }
}

/**
 * Prints why a command failed, followed by `nothingChanged`, for example
 * "No worker was created.", and returns the exit code.
 */
export function reportFailure(error: unknown, nothingChanged: string): number {
  if (error instanceof PromptAbortedError) {
    console.error(`Aborted. ${nothingChanged}`);
    return 130;
  }
  if (error instanceof WorkerAccountError) {
    console.error(`Error: ${error.message}. ${nothingChanged}`);
    return 1;
  }
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Error: ${message}. ${nothingChanged}`);
  if (message.includes("no such table")) {
    console.error('Run "npm run db:migrate" first.');
  }
  return 1;
}
