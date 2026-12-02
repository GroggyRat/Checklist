// SPEC §10: the service role key must never reach the browser bundle.
// Run after `npm run build`: node scripts/check-bundle.mjs
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const root = ".next/static";
if (!existsSync(root)) {
  console.error("No .next/static — run `npm run build` first.");
  process.exit(2);
}
const needles = ["SUPABASE_SERVICE_ROLE_KEY", "service_role"];
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (key) needles.push(key);

const hits = [];
let files = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else {
      files++;
      const text = readFileSync(p, "utf8");
      needles.forEach((n, i) => {
        if (text.includes(n)) hits.push(`${p}: ${i === 2 ? "<service role key value>" : n}`);
      });
    }
  }
};
walk(root);
if (hits.length) {
  console.error("FAIL: secret material found in client bundle:\n" + hits.join("\n"));
  process.exit(1);
}
console.log(`OK: scanned ${files} client files; no service role key name or value found${key ? "" : " (value not checked: key not set)"}.`);
