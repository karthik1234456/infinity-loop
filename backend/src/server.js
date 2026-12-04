import { createApp } from "./app.js";
import { config } from "./config/index.js";
import { getDb } from "./db/database.js";
import { ensureSeeded } from "./db/seed.js";

const db = getDb();
ensureSeeded(db);

const app = createApp();
app.listen(config.port, config.host, () => {
  console.log(
    `ConsortiumIQ API listening on http://${config.host}:${config.port}/api/v1`
  );
});
