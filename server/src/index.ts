import "dotenv/config";
import { app } from "./app.js";
import { pool } from "./database.js";

const port = Number(process.env.PORT ?? 4000);

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be a valid TCP port.");
}

const server = app.listen(port, "127.0.0.1", () => {
  console.log(`Analytics API listening at http://127.0.0.1:${port}`);
});

const shutdown = () => {
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
