import { z } from "zod";

const emailSchema = z.email();

/**
 * Trims and lowercases an email address and checks it with `z.email()`.
 * Returns the normalized address, or `null` when it is invalid.
 * Addresses with non-ASCII characters are invalid (ADR 0003).
 */
export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return emailSchema.safeParse(email).success ? email : null;
}
