import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

export default async function globalTeardown() {
  if (process.env.KEEP_E2E_DATA || process.argv.includes("--project=unit")) return;
  const { adminClient, cleanupE2E } = await import("../../scripts/lib/e2e");
  await cleanupE2E(adminClient());
}
