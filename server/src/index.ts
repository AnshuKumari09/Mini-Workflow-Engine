import { createApp } from "./app";
import { openDb } from "./db/connection";
import { seed } from "./seed";

const db = openDb();
const { app, service } = createApp(db);

// Seed synthetic data on first run. Set SEED=false to skip.
const isEmpty = (db.prepare("SELECT COUNT(*) AS n FROM tasks").get() as { n: number }).n === 0;
if (isEmpty && process.env.SEED !== "false") {
  console.log(`Seeded ${seed(service)} synthetic tasks`);
}

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
