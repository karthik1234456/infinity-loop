import { getDb } from "./database.js";
import { reseedFresh } from "./seed.js";

const db = getDb();
const seeded = reseedFresh(db);
console.log("ConsortiumIQ database freshly seeded:", {
  organizations: Object.values(seeded.orgIds).length,
  users: Object.values(seeded.userIds).length,
  datasets: Object.values(seeded.datasetIds).length,
});
