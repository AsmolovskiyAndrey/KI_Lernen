import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema.ts";

export type Db = BetterSQLite3Database<typeof schema> & {
  $client: Database.Database;
};

const migrationsFolder = fileURLToPath(
  new URL("../../drizzle", import.meta.url),
);

/** Opens a SQLite database. Pass ":memory:" for a throwaway database. */
export function openDatabase(url: string): Db {
  if (url !== ":memory:") mkdirSync(dirname(url), { recursive: true });
  return drizzle(new Database(url), { schema });
}

export function applyMigrations(db: Db): void {
  migrate(db, { migrationsFolder });
}
