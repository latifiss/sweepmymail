import { env } from "./config/env";
import { createApp } from "./app";
import { checkDatabaseConnection, pool } from "./auth/auth";
import { startDailySummaryScheduler } from "./services/dailySummaryService";
import { startScheduledEmailScheduler } from "./services/scheduledEmailService";
import { startAutomationScheduler } from "./services/automationService";

const app = createApp();
const PORT = parseInt(env.PORT, 10);
if (isNaN(PORT) || PORT < 0 || PORT > 65535) {
  console.error(`Invalid PORT: ${env.PORT}.`);
  process.exit(1);
}

async function startServer() {
  const database = await checkDatabaseConnection();
  if (database.ok) {
    console.log("✅ PostgreSQL connection verified.");
  } else {
    console.error("❌ PostgreSQL connection failed.");
    console.error(`   Reason: ${database.error.message}`);
    console.error(`   Code: ${database.error.code}`);
    console.error(`   Next step: ${database.error.detail}`);
    console.error("   The API will start, but sign-in and database-backed endpoints will return a clear 503 until this is fixed.");
  }

  const schedulerTimers: NodeJS.Timeout[] = [];
  let shuttingDown = false;

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running in ${env.NODE_ENV} mode`);
    console.log(`Listening on port ${PORT}`);
    console.log(database.ok ? "✅ Supabase/PostgreSQL is reachable." : "⚠️ Supabase/PostgreSQL is currently unreachable.");

    void (async () => {
      schedulerTimers.push(startDailySummaryScheduler());
      schedulerTimers.push(await startScheduledEmailScheduler());
      schedulerTimers.push(await startAutomationScheduler());
      console.log("✅ Daily summary, scheduled email, and inbox automation schedulers started");
    })().catch((error) => {
      console.error("Background scheduler startup failed:", error);
    });
  });

  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; starting graceful shutdown.`);

    for (const timer of schedulerTimers) clearInterval(timer);

    const forceCloseTimer = setTimeout(() => {
      console.warn("Graceful shutdown timed out; closing remaining HTTP connections.");
      server.closeAllConnections();
    }, 10_000);
    forceCloseTimer.unref();

    server.close(async (error) => {
      clearTimeout(forceCloseTimer);
      if (error) console.error("HTTP server shutdown failed:", error);
      try {
        await pool.end();
        console.log("PostgreSQL connection pool closed.");
      } catch (poolError) {
        console.error("PostgreSQL pool shutdown failed:", poolError);
        process.exitCode = 1;
      }
    });
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((error) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
