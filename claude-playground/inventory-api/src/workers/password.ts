// Password rules follow NIST SP 800-63B Rev. 4, §3.1.1.2 (ADR 0003).
// The NFC normalization is fixed: changing it breaks every stored hash.

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 128;

export type PasswordValidation =
  { ok: true; password: string } | { ok: false; error: string };

/** NFC, so "ü" (U+00FC) and "u" + U+0308 are the same password. */
export function normalizePassword(raw: string): string {
  return raw.normalize("NFC");
}

/** Unicode code points, so an emoji or a non-BMP letter counts as one. */
function codePointLength(text: string): number {
  return [...text].length;
}

/**
 * Checks a new password and returns it normalized to NFC.
 * Length is counted in code points after normalization.
 * No trimming, no case change, no truncation, no composition rules.
 */
export function validateNewPassword(raw: string): PasswordValidation {
  const password = normalizePassword(raw);
  const length = codePointLength(password);
  if (length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
    };
  }
  if (length > MAX_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Password must be at most ${MAX_PASSWORD_LENGTH} characters`,
    };
  }
  if (/\p{Cc}/u.test(password)) {
    return { ok: false, error: "Password must not contain control characters" };
  }
  return { ok: true, password };
}

/**
 * Checks a password typed at login and returns it normalized to NFC.
 * Only empty and over-long passwords fail here; the 15-character minimum
 * applies to new passwords, not to login.
 */
export function validateLoginPassword(raw: string): PasswordValidation {
  const password = normalizePassword(raw);
  if (password === "") {
    return { ok: false, error: "Password must not be empty" };
  }
  if (codePointLength(password) > MAX_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Password must be at most ${MAX_PASSWORD_LENGTH} characters`,
    };
  }
  return { ok: true, password };
}

// scrypt cost: OWASP Password Storage Cheat Sheet minimum (N=2^17, r=8, p=1).
// Each hash needs 128 * N * r bytes = 128 MiB of memory.
const SCRYPT_N = 2 ** 17;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

type ScryptParams = { N: number; r: number; p: number };

function deriveKey(
  password: string,
  salt: Buffer,
  keyLength: number,
  { N, r, p }: ScryptParams,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const maxmem = 2 * 128 * N * r;
    scrypt(password, salt, keyLength, { N, r, p, maxmem }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

/**
 * Hashes a password that `validateNewPassword` returned.
 * Format: `scrypt$N$r$p$<salt base64>$<key base64>`, so the hash carries
 * its own salt and parameters.
 */
export async function hashPassword(password: string): Promise<string> {
  const params = { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P };
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt, KEY_BYTES, params);
  return [
    "scrypt",
    params.N,
    params.r,
    params.p,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

function parseHash(hash: string) {
  const [scheme, N, r, p, salt, key, ...rest] = hash.split("$");
  if (
    scheme !== "scrypt" ||
    rest.length > 0 ||
    salt === undefined ||
    key === undefined
  ) {
    throw new Error("Unsupported password hash format");
  }
  return {
    params: { N: Number(N), r: Number(r), p: Number(p) },
    salt: Buffer.from(salt, "base64"),
    key: Buffer.from(key, "base64"),
  };
}

/**
 * Checks a typed password against a stored hash. The password is normalized
 * to NFC first, so "ü" (U+00FC) and "u" + U+0308 are the same password.
 */
export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  const stored = parseHash(hash);
  const key = await deriveKey(
    normalizePassword(password),
    stored.salt,
    stored.key.length,
    stored.params,
  );
  return timingSafeEqual(key, stored.key);
}
