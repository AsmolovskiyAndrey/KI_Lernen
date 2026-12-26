import { applyMigrations, openDatabase, type Db } from "../../src/db/client.ts";

/** A fresh in-memory database with all migrations applied. */
export function createTestDb(): Db {
  const db = openDatabase(":memory:");
  applyMigrations(db);
  return db;
}

export function closeTestDb(db: Db): void {
  if (db.$client.open) db.$client.close();
}
