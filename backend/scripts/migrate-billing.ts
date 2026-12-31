import { readFile } from "node:fs/promises";
import { pool } from "../src/auth/auth";

async function main() {
  const migrationUrl = new URL("../src/database/migrations/005_billing.sql", import.meta.url);
  const sql = await readFile(migrationUrl, "utf8");
  await pool.query(sql);
  console.log("Billing migration 005 applied successfully.");
}

main()
  .catch((error) => {
    console.error("Failed to apply billing migration:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
