import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const HTML_FILES = ["index.html", "v2.html", "voice-studio-unified.html"];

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
    BigInt,
    BigInt64Array,
    Float32Array,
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

  const spokenUtterances = [];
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
        { name: "Microsoft নবনীতা Online (Natural) - Bangla (Bangladesh)", lang: "bn-BD", voiceURI: "bn-f-edge", localService: false },
        { name: "Microsoft প্রদ্বীপ Online (Natural) - Bangla (Bangladesh)", lang: "bn-BD", voiceURI: "bn-m-edge", localService: false },
        { name: "Microsoft তানিশা Online (Natural) - Bengali (India)", lang: "bn-IN", voiceURI: "bn-in-f", localService: false },
        { name: "Microsoft ভাস্কর Online (Natural) - Bengali (India)", lang: "bn-IN", voiceURI: "bn-in-m", localService: false },
        { name: "Google US English", lang: "en-US", voiceURI: "en-f", localService: true }
      ],
      speak(u) {
        spokenUtterances.push(u);
        if (u && typeof u.onend === "function") u.onend();
      },
      cancel() {},
      pause() {},
      resume() {}
    },
    SpeechRecognition: class {
      start() {
        sandbox._lastRecognition = this;
        if (typeof this.onstart === "function") this.onstart();
      }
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

  // Exercise persona buttons, preview, speak, pause, stop, reset, and keyboard shortcuts
  const personaGrid = elements.get("personaGrid");
  assert(personaGrid && personaGrid.children.length === 8, `${file} renders 8 persona buttons`);

  if (file === "index.html" || file === "v2.html") {
    const bnF = elements.get("bnFemaleSelect");
    const bnM = elements.get("bnMaleSelect");
    assert(String(bnF?.value) === "0", `${file} selects localized Edge Bangla female voice (নবনীতা)`);
    assert(String(bnM?.value) === "1", `${file} selects localized Edge Bangla male voice (প্রদ্বীপ)`);
  }

  if (personaGrid?.children?.[1]) {
    personaGrid.children[1].click(); // Serious Professor (Male)
  }

  const clickIds = ["toggleHubBodyBtn", "togglePreviewBtn", "recheckVoicesNowBtn", "quickTestPersonaBtn", "pauseResumeBtn", "speakBtn", "stopSpeakBtn", "reloadVoicesBtn", "clearBtn"];
  for (const id of clickIds) {
    const el = elements.get(id);
    if (el) el.click();
  }

  if (file === "index.html" || file === "v2.html") {
    const profSpeech = spokenUtterances.find(u => u && u.voice);
    assert(
      Boolean(profSpeech && profSpeech.voice.voiceURI === "bn-m-edge"),
      `${file} speaks Male persona with localized Edge Bangla male voice (প্রদ্বীপ)`
    );
  }

  // Trigger Escape & Alt+M shortcuts
  (docListeners.keydown || []).forEach(fn => fn({ key: "Escape", altKey: false, preventDefault() {} }));
  (docListeners.keydown || []).forEach(fn => fn({ key: "m", altKey: true, preventDefault() {} }));

  // Check if window.onerror captured anything
  const diag = elements.get("diagInfo");
  assert(!/JS Error/i.test(diag?.textContent || ""), `${file} triggered no window.onerror during runtime smoke test`);

  // Additional v2.0 audit regression tests
  if (file === "v2.html") {
    const ttsInput = elements.get("ttsInput");
    const ttsVoiceMode = elements.get("ttsVoiceMode");
    const previewBox = elements.get("phoneticPreviewBox");
    const previewText = elements.get("phoneticPreviewText");
    const chunkMeta = elements.get("ttsChunkMeta");
    const sttBanglishOutToggle = elements.get("sttBanglishOutToggle");
    const sttOutput = elements.get("sttOutput");
    const startListenBtn = elements.get("startListenBtn");

    previewBox.style.display = "block";

    // BUG-01: hyphenated words, parenthetical text, sentence-ending words preserved
    ttsVoiceMode.value = "en-only";
    ttsInput.value = "This is built-in (Math) and good.";
    ttsInput.dispatch("input");
    assert(
      previewText.textContent.includes("built-in") &&
      !previewText.textContent.includes("b u i l t") &&
      !previewText.textContent.includes("M a t h") &&
      !previewText.textContent.includes("g o o d"),
      "v2.html BUG-01: preserves built-in, (Math), and sentence-ending words"
    );

    // BUG-03: long unpunctuated sentence splits deterministically below 130 chars
    ttsVoiceMode.value = "en-only";
    ttsInput.value = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone twentytwo twentythree twentyfour twentyfive twentysix twentyseven twentyeight twentynine thirty thirtyone";
    ttsInput.dispatch("input");
    const chunkLines = previewText.textContent.split("\n").filter(Boolean);
    assert(chunkLines.length >= 2, `v2.html BUG-03: splits long unpunctuated sentence into multiple chunks (${chunkLines.length})`);

    // BUG-04: chemical subscripts + physical state + ionic charge
    ttsVoiceMode.value = "bn-only";
    ttsInput.value = "CaCO₃(s) → CaO(s) + CO₂(g) এবং Fe²⁺";
    ttsInput.dispatch("input");
    assert(
      previewText.textContent.includes("কঠিন") &&
      previewText.textContent.includes("গ্যাসীয়") &&
      previewText.textContent.includes("প্লাস আয়ন") &&
      !previewText.textContent.includes("CaCO 3"),
      "v2.html BUG-04: chemical formulas, physical states, and ionic charges normalize cleanly"
    );

    // BUG-06: duplicate 'kon' resolved ('kon' = কোন, 'koon' = কোণ)
    ttsVoiceMode.value = "banglish";
    ttsInput.value = "kon koon bhalo";
    ttsInput.dispatch("input");
    assert(
      previewText.textContent.includes("কোন কোণ ভালো"),
      "v2.html BUG-06: resolves kon -> কোন and koon -> কোণ"
    );

    // BUG-07: STEM-aware split mode keeps inline f=ma inside Bangla sentence
    ttsVoiceMode.value = "split";
    ttsInput.value = "নিউটনের সূত্র f=ma এবং ত্বরণ 9.8 ms⁻²।";
    ttsInput.dispatch("input");
    const splitLines = previewText.textContent.split("\n").filter(Boolean);
    assert(
      splitLines.length === 1 && splitLines[0].includes("• BN]"),
      "v2.html BUG-07: inline STEM formula stays inside Bangla clause without voice chopping"
    );

    // BUG-08: date protection & Bangla numeral conversion
    ttsVoiceMode.value = "bn-only";
    ttsInput.value = "15/08/2025 তারিখে 3.5 মান";
    ttsInput.dispatch("input");
    assert(
      previewText.textContent.includes("১৫/০৮/২০২৫") &&
      previewText.textContent.includes("৩ দশমিক ৫") &&
      !previewText.textContent.includes("ভাগ"),
      "v2.html BUG-08: protects dates and formats Bangla decimals with Bangla digits"
    );

    // BUG-10: non-destructive STT Romanized Banglish toggle
    startListenBtn.click();
    const rec = sandbox._lastRecognition;
    assert(Boolean(rec && typeof rec.onresult === "function"), "v2.html STT recognition instance initialized");
    if (rec && rec.onresult) {
      rec.onresult({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "আমি বাংলায় বলি" } }]
      });
      assert(sttOutput.value.includes("আমি বাংলায় বলি"), "v2.html BUG-10: captures raw Bangla STT transcript");
      sttBanglishOutToggle.checked = true;
      sttBanglishOutToggle.dispatch("change");
      assert(!/[\u0980-\u09FF]/.test(sttOutput.value) && sttOutput.value.length > 0, "v2.html BUG-10: toggles to Romanized Banglish output");
      sttBanglishOutToggle.checked = false;
      sttBanglishOutToggle.dispatch("change");
      assert(sttOutput.value.includes("আমি বাংলায় বলি"), "v2.html BUG-10: restores original Bangla transcript non-destructively");
    }
  }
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

for (const fileName of ["index.html", "v2.html"]) {
  const filePath = path.join(ROOT, fileName);
  if (fs.existsSync(filePath)) {
    const fileHtml = fs.readFileSync(filePath, "utf8");
    for (const id of REQUIRED_IDS_INDEX) {
      const idRegex = new RegExp(`id=["']${id}["']`);
      assert(idRegex.test(fileHtml), `${fileName} has required element #${id}`);
    }
    assert(
      fileHtml.includes("rhasspy/piper-voices") && fileHtml.includes("bn_BD-google-medium"),
      `${fileName} configures rhasspy/piper-voices catalog for bn_BD-google-medium`
    );
    assert(
      fileHtml.includes("numThreads = 1"),
      `${fileName} enforces single-threaded ORT WASM for static hosts without COOP/COEP`
    );
    assert(
      fileHtml.includes("bnWasmSpeakerId: 3") && fileHtml.includes("bnWasmSpeakerId: 0"),
      `${fileName} maps bn_BD-google-medium female and male speaker IDs per persona`
    );
  }
}

const v2Path = path.join(ROOT, "v2.html");
if (fs.existsSync(v2Path)) {
  const v2Html = fs.readFileSync(v2Path, "utf8");
  assert(
    v2Html.includes("piperSessionPromises") && v2Html.includes("enqueueWasmInference"),
    "v2.html BUG-02: serializes Piper WASM inference and deduplicates session loading"
  );
  assert(
    v2Html.includes("preservesPitch = false") && v2Html.includes("lengthScaleMult"),
    "v2.html BUG-09: enables independent pitch and rate control for Piper WASM"
  );
  assert(
    v2Html.includes("pausedBetweenClauses") && v2Html.includes("pausedSpeechClause"),
    "v2.html BUG-05: handles inter-clause and mobile SpeechSynthesis pause/resume"
  );
}

if (failures > 0) {
  console.error(`\nValidation failed with ${failures} error(s).`);
  process.exit(1);
}

console.log("\nAll validation checks passed.");
