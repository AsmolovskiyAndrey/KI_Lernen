import { existsSync } from "node:fs";
import { createApp } from "./app.js";

// Node does not read .env on its own. Variables already set in the environment win.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const port = Number(process.env.PORT ?? 3000);

createApp().listen(port, () => {
  console.log(`Weather API listening on http://localhost:${port}`);
});
