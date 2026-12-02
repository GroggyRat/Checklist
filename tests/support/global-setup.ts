import { config } from "dotenv";
import type { FullConfig } from "@playwright/test";

config({ path: ".env.local", quiet: true });

export default async function globalSetup(cfg: FullConfig) {
  const onlyUnit = cfg.projects.every((p) => p.name === "unit") || process.argv.includes("--project=unit");
  if (onlyUnit) return;
  const { adminClient, cleanupE2E, seedE2E } = await import("../../scripts/lib/e2e");
  const admin = adminClient();
  await cleanupE2E(admin); // start from a clean slate every run
  await seedE2E(admin);
}
