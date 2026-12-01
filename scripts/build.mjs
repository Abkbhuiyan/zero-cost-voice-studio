import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const PUBLIC_FILES = [
  "index.html",
  "v2.html",
  "voice-studio-unified.html"
];

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const file of PUBLIC_FILES) {
  const src = path.join(ROOT, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required build asset: ${file}`);
  }
  const dest = path.join(DIST, file);
  fs.copyFileSync(src, dest);
  console.log(`Copied ${file} -> dist/${file}`);
}

console.log("Build completed successfully -> dist/");
