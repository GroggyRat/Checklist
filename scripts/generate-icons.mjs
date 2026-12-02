// Renders the placeholder PWA icons (navy square, blue tick) to public/icons.
// Usage: node scripts/generate-icons.mjs   (re-run after changing brand colours)
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const NAVY = process.env.ICON_NAVY ?? "#0B1F3A";
const BLUE = process.env.ICON_BLUE ?? "#1E6FD9";

const svg = (size, padding) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="${NAVY}"/>
  <g transform="translate(${padding} ${padding}) scale(${(64 - 2 * padding) / 64})">
    <path d="M15 33l11 11 23-25" fill="none" stroke="${BLUE}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const targets = [
  { file: "icon-192.png", size: 192, padding: 0 },
  { file: "icon-512.png", size: 512, padding: 0 },
  { file: "icon-maskable-512.png", size: 512, padding: 9 },
  { file: "apple-touch-icon.png", size: 180, padding: 4 },
];

mkdirSync("public/icons", { recursive: true });
const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(`<html><body style="margin:0">${svg(t.size, t.padding)}</body></html>`);
  await page.locator("svg").screenshot({ path: `public/icons/${t.file}`, omitBackground: false });
  console.log("wrote", t.file);
}
await browser.close();
