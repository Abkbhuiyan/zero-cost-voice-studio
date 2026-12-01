# Zero-Cost Voice Studio (`English & বাংলা Academic Voice Studio`)

A **zero-cost, zero-backend** bilingual (**English + বাংলা + Banglish**) Text-to-Speech (TTS) and Speech-to-Text (STT) web studio.

- **Production Release:** [`index.html`](index.html) *(4,062 lines — recommended entry point, ready for GitHub Pages)*
- **Initial Unified Prototype:** [`voice-studio-unified.html`](voice-studio-unified.html) *(2,904 lines — earlier baseline)*

Designed to run with **zero API keys and zero server inference costs** by combining browser-cached WebAssembly neural voices (Piper VITS via OPFS), Microsoft Edge built-in neural voices, native OS TTS voice packs, and the Web Speech API.

---

## What's New in [`index.html`](index.html) (Production Release)

Compared to the earlier [`voice-studio-unified.html`](voice-studio-unified.html) baseline, [`index.html`](index.html) adds:

- **2-Clause Lookahead WASM Playback Engine**: Prefetches upcoming Piper VITS audio clauses (`wasmPrefetchCache`) for gapless playback, adds **Pause / Resume** across both WASM `<audio>` and `speechSynthesis`, a live **playback progress meter**, a clause stall watchdog with automatic local-voice failover, and clean WASM audio cancellation in `stopSpeaking()`.
- **Banglish ↔ বাংলা Phonetic Engine**:
  - Automatic detection (`isLikelyBanglishText`) and phonetic conversion (`convertBanglishToBangla`) so Romanized Bangla (e.g., *"Ami ajke physics er f=ma sutro niye alochona korbo"*) speaks naturally on Bangla voices.
  - Optional **Romanized Banglish STT output** (`banglaToRomanBanglish`) and one-click **Save `.txt`** transcript download.
  - Residual Latin word transliteration (`transliterateResidualLatinForBanglaWasm`) when only the Bangla WASM model is cached.
- **Natural Prosody Humanizer & Smart Chunk Planner**:
  - 3 naturalization modes (`balanced`, `expressive`, `off`) with question/exclamation/ellipsis/aside intonation contours, subtle wave drift, and Edge Neural pitch-to-rate/pause compensation.
  - Anti-stall chunk planner (`planOptimalChunks`) splitting long sentences at punctuation/conjunctions and merging short fragments (`< 26` chars).
- **Expanded Academic Normalization & Spoken Preview**:
  - Adds chemistry state tags `(s)/(l)/(g)/(aq)`, polyatomic parentheses (`Ca(OH)2`), stoichiometric coefficients (`2H2O`), geometry (`△ABC`, `∠ABC`), calculus (`dy/dx`, `d²y/dx²`), inverse trig (`sin⁻¹`), set/logic symbols (`∀`, `∃`, `⇒`, `ℝ`), Roman numerals (`Chapter IV` / `অধ্যায় IV`), numeric ranges (`পৃষ্ঠা 12-18`), ratios (`1:2`), leading-dot decimals (`.05`), and configurable Bangla decimal reading (`দশমিক` vs `পয়েন্ট`).
  - **Preview Spoken Output** panel (`phoneticPreviewBox`) + **7 Academic & Language Presets** (Physics, Chemistry, Math, Banglish, Pure English, Pure বাংলা, Classroom Dialogue).
- **Per-Persona Persistent Profiles & Storage Guardrails**:
  - Each of the 8 personas persists its own gender override, pitch, speed, volume, sentence pause, and humanization mode (`academic_voice_studio_release_v1`), with per-persona factory reset.
  - Checks `navigator.deviceMemory` and `navigator.storage.estimate()` / `persist()` before caching WASM models.

---

## Core Architecture

### 1. Three-Tier Zero-Cost TTS Fallback
The playback engine (`speakSmart`) routes each clause through three zero-cost tiers:

| Priority | Engine | How It Works | Cost / Offline Support |
| :--- | :--- | :--- | :--- |
| **Tier 1** | **Browser Neural WASM (OPFS)** | Downloads open-source **Piper VITS** models via `@diffusionstudio/vits-web` (`bn_BD-google-medium`, `en_US-hfc_female-medium`, `en_US-hfc_male-medium`) into Origin Private File System (OPFS). | **$0** • **100% Offline** after download |
| **Tier 2** | **Microsoft Edge Neural Voices** | Detects desktop Microsoft Edge and uses built-in `Online (Natural)` neural voices (e.g., *Pradeep* and *Nabanita* for Bangla) via `window.speechSynthesis`. Includes a `microsoft-edge:` launcher for other desktop browsers. | **$0** • Zero download |
| **Tier 3** | **Native OS Voice Packs** | Scans device voices across Windows, macOS, Linux (`speech-dispatcher` / `espeak-ng`), Android, and iOS/iPadOS—scoring neural/natural (`✨`) voices first—with OS settings deep links and auto-rescan on tab return. | **$0** • Offline OS voices |

### 2. Eight Voice Personas
- **Warm Mentor** (F) • **Serious Professor** (M) • **Energetic Host** (F) • **News Anchor** (M)
- **Soft Storyteller** (F) • **Wise Elder** (M) • **Curious Student** (F) • **Friendly Buddy** (M)
- Supports `[PersonaName]: ...` multi-speaker dialogue tags with English & Bangla aliases (`[Professor]:`, `[Student]:`, `[Mentor]:`, `[শিক্ষক]:`, `[স্যার]:`).

### 3. Bilingual Speech-to-Text (STT)
- Uses `SpeechRecognition` / `webkitSpeechRecognition` for **Mixed (বাংলা + English via `bn-BD`)**, `en-US`, `bn-BD`, and `bn-IN`.
- Continuous auto-restart with exponential backoff on `no-speech`/`aborted`, `1200 ms` duplicate final-segment filtering, **Screen Wake Lock** (`navigator.wakeLock`), automatic mic pause/resume around TTS playback, **Save `.txt`**, and one-click **Speak with Persona**.

---

## Quick Start

Browser Microphone / STT APIs require a **secure context** (`https://` or `http://localhost`). Serve the directory locally:

```bash
# Option 1: Python built-in server
python -m http.server 8080

# Option 2: Node.js
npx serve .
```

Then open `http://localhost:8080/` (loads [`index.html`](index.html) automatically) in Chrome, Microsoft Edge, or Safari.

### Keyboard Shortcuts
- `Ctrl` / `⌘` + `Enter` inside the TTS text box → Speak
- `Esc` → Stop listening / speaking
- `Alt` + `M` → Toggle microphone

---

## Remaining Production Hardening Roadmap

1. **Keyboard `Esc` Handler for WASM Playback**: In [`index.html`](index.html), the `Escape` key handler currently checks `if (synth && synth.speaking) stopSpeaking();`—updating that condition to also check `activePlaybackEngine` will let `Esc` stop Tier 1 WASM audio directly (the **Stop** button already stops both engines cleanly).
2. **True Offline & Cross-Browser STT**: Web Speech API (`SpeechRecognition`) is cloud-backed by browser vendors and unsupported on Firefox or iOS standalone PWAs. Adding a client-side WASM STT fallback (e.g., Whisper / Moonshine / Sherpa-ONNX) will make both TTS and STT 100% offline.
3. **Self-Hosted Dependencies & PWA App Shell**: `@diffusionstudio/vits-web` is loaded from `cdn.jsdelivr.net`. Bundling it locally with a `manifest.json` and Service Worker will allow completely offline initial app loads.
4. **Modularization & Unit Tests**: Extracting the Banglish phonetic converter, academic math/chemistry normalizer, and chunk planner into ES modules enables automated unit testing (e.g., with Vitest).

---

## Automated CI/CD & Netlify Deployment

Every push or pull request to `main` runs automated validation and build checks, and pushes to `main` trigger production deployment:

1. **GitHub Actions ([`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml))**:
   - **`ci` job**: Runs `npm test` ([`scripts/validate.mjs`](scripts/validate.mjs)) to check HTML integrity, required DOM IDs, and inline `<script>` JavaScript syntax, then runs `npm run build` ([`scripts/build.mjs`](scripts/build.mjs)) to produce `dist/` and uploads it as an artifact.
   - **`deploy-netlify` job** (on `push` to `main`): Supports direct Netlify CLI deploy if `NETLIFY_AUTH_TOKEN` + `NETLIFY_SITE_ID` secrets are configured, Netlify Build Hook trigger if `NETLIFY_BUILD_HOOK` is set, or seamlessly defers to Netlify's linked Git integration.
2. **Netlify Configuration ([`netlify.toml`](netlify.toml))**:
   - Runs `npm run ci` (`npm test && npm run build`) as the build gate and publishes `dist/`.
   - Sets production security headers (`Permissions-Policy: microphone=(self)` for STT, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) and `Cache-Control: public, max-age=0, must-revalidate` for `*.html`.

### Local CI Check

```bash
npm run ci
```

---

## Project Structure

```text
.
├── .github/workflows/ci-cd.yml # Automated CI/CD workflow on push/PR to main
├── scripts/
│   ├── validate.mjs            # HTML, DOM & JS syntax validation checks
│   └── build.mjs               # Builds clean publishable dist/ bundle
├── netlify.toml                # Netlify build gate, publish dir & security headers
├── package.json                # npm test / build / ci scripts (zero dependencies)
├── index.html                  # Production Release: Academic Bilingual Voice Studio
├── voice-studio-unified.html   # Earlier standalone prototype baseline
├── .gitignore
└── README.md
```

---

## License

Specify your preferred license (e.g., MIT or Apache-2.0) before public distribution.
