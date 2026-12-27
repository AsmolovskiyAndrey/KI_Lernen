// PostToolUse hook for Edit|Write: formats the changed file with Prettier.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const file = resolve(
  root,
  JSON.parse(readFileSync(0, "utf8")).tool_input.file_path,
);

// Leave files outside the project alone.
const path = relative(root, file);
if (path.startsWith("..") || isAbsolute(path)) process.exit(0);

const prettier = join(root, "node_modules/prettier/bin/prettier.cjs");
const result = spawnSync(
  process.execPath,
  [prettier, "--write", "--ignore-unknown", "--log-level", "warn", file],
  { cwd: root, encoding: "utf8" },
);
if (result.status !== 0) {
  // Exit code 2 shows stderr to Claude, for example a syntax error.
  console.error(
    `Prettier failed for ${path}:\n${result.stderr || result.error}`,
  );
  process.exit(2);
}
