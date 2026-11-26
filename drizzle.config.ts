import { defineConfig } from "drizzle-kit";

// Load .env locally; on Vercel the variables are already in process.env.
try {
  process.loadEnvFile(".env");
} catch {}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Migrations should bypass the pooler on Neon.
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL!,
  },
});
