/**
 * npm run seed            → creates/repairs the first admin from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD
 * npm run seed -- --e2e   → also creates the e2e- test fixtures (sites, items, cleaners, assignments)
 * npm run seed -- --e2e-cleanup → deletes all e2e- data
 *
 * Idempotent: safe to run repeatedly. Reads .env.local.
 */
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

async function main() {
  const { adminClient, cleanupE2E, ensureAdmin, env, seedE2E } = await import("./lib/e2e");
  const args = new Set(process.argv.slice(2));
  const admin = adminClient();

  if (args.has("--e2e-cleanup")) {
    await cleanupE2E(admin);
    console.log("Removed e2e- data.");
    return;
  }

  const email = env("SEED_ADMIN_EMAIL").trim().toLowerCase();
  const password = env("SEED_ADMIN_PASSWORD");
  if (password.length < 8) throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters");
  await ensureAdmin(admin, { email, password, name: process.env.SEED_ADMIN_NAME || "Administrator" });
  console.log(`Admin ready: ${email}`);

  if (args.has("--e2e")) {
    const seeded = await seedE2E(admin);
    console.log(
      `e2e fixtures ready: ${Object.keys(seeded.siteIds).length} sites, ${Object.keys(seeded.cleanerIds).length} cleaners.`,
    );
  }
}

main().catch((err) => {
  console.error(`Seed failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
