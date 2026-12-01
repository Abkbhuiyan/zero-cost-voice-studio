import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const HTML_FILES = ["index.html", "voice-studio-unified.html"];

const REQUIRED_IDS_INDEX = [
  "smartVoiceHub",
  "wasmAudioPlayer",
  "personaGrid",
  "ttsInput",
  "speakBtn",
  "pauseResumeBtn",
  "stopSpeakBtn",
  "startListenBtn",
  "stopListenBtn",
  "sttOutput",
  "ttsStatus",
  "sttStatus",
  "diagInfo"
];

let failures = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`FAIL: ${message}`);
    failures++;
  } else {
    console.log(`PASS: ${message}`);
  }
}

function extractInlineScripts(html) {
  const scripts = [];
  const regex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    scripts.push(match[1]);
  }
  return scripts;
}

for (const file of HTML_FILES) {
  const fullPath = path.join(ROOT, file);
  assert(fs.existsSync(fullPath), `${file} exists`);
  if (!fs.existsSync(fullPath)) continue;

  const html = fs.readFileSync(fullPath, "utf8");
  assert(html.length > 1000, `${file} is non-empty (${html.length} bytes)`);
  assert(/<!DOCTYPE html>/i.test(html), `${file} declares <!DOCTYPE html>`);
  assert(/<meta[^>]+charset=["']?utf-8["']?/i.test(html), `${file} declares UTF-8 charset`);
  assert(/<meta[^>]+name=["']viewport["']/i.test(html), `${file} declares responsive viewport`);
  assert(/<\/html>\s*$/i.test(html), `${file} closes </html> cleanly`);

  const scripts = extractInlineScripts(html);
  assert(scripts.length > 0, `${file} contains inline <script> (${scripts.length})`);

  scripts.forEach((code, idx) => {
    try {
      new vm.Script(code, { filename: `${file}#script-${idx + 1}` });
      console.log(`PASS: ${file} script #${idx + 1} JS syntax valid`);
    } catch (err) {
      console.error(`FAIL: ${file} script #${idx + 1} JS syntax error: ${err.message}`);
      failures++;
    }
  });
}

const indexPath = path.join(ROOT, "index.html");
if (fs.existsSync(indexPath)) {
  const indexHtml = fs.readFileSync(indexPath, "utf8");
  for (const id of REQUIRED_IDS_INDEX) {
    const idRegex = new RegExp(`id=["']${id}["']`);
    assert(idRegex.test(indexHtml), `index.html has required element #${id}`);
  }
}

if (failures > 0) {
  console.error(`\nValidation failed with ${failures} error(s).`);
  process.exit(1);
}

console.log("\nAll validation checks passed.");
