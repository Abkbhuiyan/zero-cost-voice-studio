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

function extractDefaultControls(html) {
  const defaults = new Map();
  const selectRegex = /<select[^>]*id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/select>/gi;
  let sm;
  while ((sm = selectRegex.exec(html)) !== null) {
    const firstOpt = sm[2].match(/<option[^>]*value=["']([^"']*)["']/i);
    if (firstOpt) defaults.set(sm[1], firstOpt[1]);
  }
  const taRegex = /<textarea[^>]*id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/textarea>/gi;
  let tm;
  while ((tm = taRegex.exec(html)) !== null) {
    defaults.set(tm[1], tm[2]);
  }
  return defaults;
}

function runRuntimeSmokeTest(file, html, scripts) {
  const ids = [...html.matchAll(/id=["']([^"']+)["']/g)].map(x => x[1]);
  const defaults = extractDefaultControls(html);
  const elements = new Map();

  function makeEl(id = "") {
    const listeners = {};
    const children = [];
    const el = {
      id,
      value: defaults.get(id) ?? "",
      checked: /id=["'][^"']+["'][^>]*checked|checked[^>]*id=["'][^"']+["']/.test(
        html.match(new RegExp(`<input[^>]*id=["']${id}["'][^>]*>`, "i"))?.[0] || ""
      ),
      disabled: false,
      textContent: "",
      innerHTML: "",
      scrollTop: 0,
      scrollHeight: 0,
      currentTime: 0,
      playbackRate: 1,
      volume: 1,
      preservesPitch: true,
      style: {},
      dataset: {},
      className: "",
      classList: { add() {}, remove() {}, toggle() {} },
      selectedOptions: [{ dataset: {} }],
      options: [],
      children,
      appendChild(c) {
        children.push(c);
        return c;
      },
      remove() {},
      focus() {},
      select() {},
      querySelector() { return makeEl("q"); },
      addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
      removeEventListener() {},
      dispatch(ev, eventObj = {}) {
        (listeners[ev] || []).forEach(fn => fn(eventObj));
      },
      click() {
        (listeners.click || []).forEach(fn => fn({ preventDefault() {} }));
      },
      pause() {},
      play() { return Promise.resolve(); },
      _listeners: listeners
    };
    return el;
  }

  ids.forEach(id => elements.set(id, makeEl(id)));

  const docListeners = {};
  const winListeners = {};
  const scheduledTimers = [];

  const sandbox = {
    console,
    Promise,
    Set,
    Map,
    RegExp,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Error,
    setTimeout(fn) {
      scheduledTimers.push(fn);
      return scheduledTimers.length;
    },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    URL: { createObjectURL: () => "blob:test", revokeObjectURL() {} },
    Blob: class {},
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    localStorage: {
      _store: new Map(),
      getItem(k) { return this._store.get(k) ?? null; },
      setItem(k, v) { this._store.set(k, String(v)); },
      removeItem(k) { this._store.delete(k); }
    },
    navigator: {
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0",
      platform: "Win32",
      maxTouchPoints: 0,
      clipboard: { writeText: () => Promise.resolve() },
      mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [] }) }
    },
    document: {
      visibilityState: "visible",
      createElement: (tag) => makeEl(tag),
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, makeEl(id));
        return elements.get(id);
      },
      execCommand: () => true,
      addEventListener(ev, fn) { (docListeners[ev] ||= []).push(fn); },
      removeEventListener() {},
      body: makeEl("body")
    },
    window: null
  };

  sandbox.window = {
    isSecureContext: true,
    innerWidth: 1280,
    innerHeight: 800,
    location: { protocol: "https:", href: "https://example.com/" },
    matchMedia: () => ({ matches: false }),
    navigator: sandbox.navigator,
    speechSynthesis: {
      speaking: false,
      paused: false,
      getVoices: () => [
        { name: "Microsoft Nabanita Online (Natural) - Bengali (Bangladesh)", lang: "bn-BD", voiceURI: "bn-f", localService: false },
        { name: "Microsoft Pradeep Online (Natural) - Bengali (Bangladesh)", lang: "bn-BD", voiceURI: "bn-m", localService: false },
        { name: "Google US English", lang: "en-US", voiceURI: "en-f", localService: true }
      ],
      speak(u) { if (u && typeof u.onend === "function") u.onend(); },
      cancel() {},
      pause() {},
      resume() {}
    },
    SpeechRecognition: class {
      start() {}
      stop() {}
    },
    addEventListener(ev, fn) { (winListeners[ev] ||= []).push(fn); },
    removeEventListener() {}
  };
  Object.assign(sandbox, sandbox.window);

  for (let i = 0; i < scripts.length; i++) {
    vm.runInNewContext(scripts[i], sandbox, { filename: `${file}#script-${i + 1}` });
  }

  (docListeners.DOMContentLoaded || []).forEach(fn => fn());

  // Exercise persona buttons, preview, speak, stop, reset, and keyboard shortcuts
  const personaGrid = elements.get("personaGrid");
  assert(personaGrid && personaGrid.children.length === 8, `${file} renders 8 persona buttons`);
  if (personaGrid?.children?.[1]) {
    personaGrid.children[1].click();
  }

  const clickIds = ["toggleHubBodyBtn", "togglePreviewBtn", "recheckVoicesNowBtn", "speakBtn", "stopSpeakBtn", "reloadVoicesBtn", "clearBtn"];
  for (const id of clickIds) {
    const el = elements.get(id);
    if (el) el.click();
  }

  // Trigger Escape & Alt+M shortcuts
  (docListeners.keydown || []).forEach(fn => fn({ key: "Escape", altKey: false, preventDefault() {} }));
  (docListeners.keydown || []).forEach(fn => fn({ key: "m", altKey: true, preventDefault() {} }));

  // Check if window.onerror captured anything
  const diag = elements.get("diagInfo");
  assert(!/JS Error/i.test(diag?.textContent || ""), `${file} triggered no window.onerror during runtime smoke test`);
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

  let syntaxOk = true;
  scripts.forEach((code, idx) => {
    try {
      new vm.Script(code, { filename: `${file}#script-${idx + 1}` });
      console.log(`PASS: ${file} script #${idx + 1} JS syntax valid`);
    } catch (err) {
      syntaxOk = false;
      console.error(`FAIL: ${file} script #${idx + 1} JS syntax error: ${err.message}`);
      failures++;
    }
  });

  if (syntaxOk) {
    try {
      runRuntimeSmokeTest(file, html, scripts);
      console.log(`PASS: ${file} runtime DOMContentLoaded & UI smoke test passed`);
    } catch (err) {
      console.error(`FAIL: ${file} runtime smoke test threw: ${err.stack || err.message}`);
      failures++;
    }
  }
}

const indexPath = path.join(ROOT, "index.html");
if (fs.existsSync(indexPath)) {
  const indexHtml = fs.readFileSync(indexPath, "utf8");
  for (const id of REQUIRED_IDS_INDEX) {
    const idRegex = new RegExp(`id=["']${id}["']`);
    assert(idRegex.test(indexHtml), `index.html has required element #${id}`);
  }
  assert(
    indexHtml.includes("rhasspy/piper-voices") && indexHtml.includes("bn_BD-google-medium"),
    "index.html configures rhasspy/piper-voices catalog for bn_BD-google-medium"
  );
  assert(
    indexHtml.includes("numThreads = 1"),
    "index.html enforces single-threaded ORT WASM for static hosts without COOP/COEP"
  );
}

if (failures > 0) {
  console.error(`\nValidation failed with ${failures} error(s).`);
  process.exit(1);
}

console.log("\nAll validation checks passed.");
