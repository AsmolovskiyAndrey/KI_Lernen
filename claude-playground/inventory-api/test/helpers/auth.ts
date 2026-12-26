import request from "supertest";
import { createApp } from "../../src/app.ts";
import type { Db } from "../../src/db/client.ts";
import {
  createWorker,
  type Worker,
} from "../../src/workers/worker-accounts.ts";

export const annaPassword = "correct horse battery";

/** Creates the test worker Anna Schmidt. */
export function createAnna(db: Db): Promise<Worker> {
  return createWorker(db, {
    email: "anna@example.com",
    name: "Anna Schmidt",
    password: annaPassword,
  });
}

/** The `session` cookie of a response: its value and its attributes. */
export function sessionCookie(res: request.Response) {
  const header = res.headers["set-cookie"] as unknown as string[] | undefined;
  const line = header?.find((c) => c.startsWith("session="));
  if (line === undefined) throw new Error("No session cookie in the response");
  const [pair, ...attributes] = line.split("; ");
  return { value: pair!.slice("session=".length), attributes };
}

/**
 * Logs a worker in through `createApp` and returns the `Cookie` header
 * value for the new session, for example `session=abc...`.
 */
export async function loginAs(
  db: Db,
  email: string,
  password: string,
): Promise<string> {
  const res = await request(createApp(db, { cookieSecure: true }))
    .post("/auth/login")
    .send({ email, password });
  return `session=${sessionCookie(res).value}`;
}

/** Logs Anna in; see `loginAs`. */
export function loginAsAnna(db: Db): Promise<string> {
  return loginAs(db, "anna@example.com", annaPassword);
}
