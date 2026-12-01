# English & বাংলা Unified Persona Voice Studio

A **zero-cost, zero-backend** bilingual (**English + Bangla / বাংলা**) Text-to-Speech (TTS) and Speech-to-Text (STT) studio built in a single standalone HTML file ([`voice-studio-unified.html`](voice-studio-unified.html)).

Designed to run with **zero API keys and zero server inference costs** by combining browser-cached WebAssembly neural voices (Piper VITS via OPFS), Microsoft Edge built-in neural voices, native OS TTS voice packs, and the Web Speech API.

---

## Key Features

### 1. Three-Tier Zero-Cost TTS Architecture
The playback engine (`speakSmart`) automatically routes synthesis across three fallback tiers:

| Priority | Engine | How It Works | Cost / Offline Support |
| :--- | :--- | :--- | :--- |
| **Tier 1** | **Browser Neural WASM (OPFS)** | Downloads open-source **Piper VITS** models via `@diffusionstudio/vits-web` (`bn_BD-google-medium`, `en_US-hfc_female-medium`, `en_US-hfc_male-medium`) into the browser's Origin Private File System (OPFS). | **$0** • **100% Offline** after first model download |
| **Tier 2** | **Microsoft Edge Neural Voices** | Detects desktop Microsoft Edge and uses built-in `Online (Natural)` neural voices (e.g., *Pradeep* and *Nabanita* for Bangla) via `window.speechSynthesis`. Includes a `microsoft-edge:` quick-launch button from other desktop browsers. | **$0** • Zero download |
| **Tier 3** | **Native OS Voice Packs** | Scans device voices across Windows, macOS, Linux (`speech-dispatcher` / `espeak-ng`), Android (Google/Samsung TTS), and iOS/iPadOS with OS-specific settings deep links (`ms-settings:speech`, Android TTS intent) and automatic re-scan on tab return (`visibilitychange` / `focus`). | **$0** • Offline OS voices |

### 2. Eight Voice Personas & Live Prosody Tuner
Even with a single female and male base voice, distinct character delivery is created by shaping **pitch**, **rate**, **volume**, and **clause pause (`pauseMs`)** with `localStorage` persistence (`persona_voice_studio_v5`):
- **Warm Mentor** (F) • **Serious Professor** (M) • **Energetic Host** (F) • **News Anchor** (M)
- **Soft Storyteller** (F) • **Wise Elder** (M) • **Curious Student** (F) • **Friendly Buddy** (M)
- Supports base gender override (`preset`, `female`, `male`) and 4 language routing modes:
  - `smart-single` (best for mixed EN + বাংলা)
  - `force-bn` (always Bangla base voice)
  - `force-en` (always English base voice)
  - `split` (auto-switches EN & বাংলা segments via `splitTextByLanguage`)

### 3. Multi-Persona Dialogue Mode
Supports inline speaker tags (`[PersonaName]: ...`) with English and Bangla aliases (e.g., `[Professor]:`, `[Student]:`, `[Mentor]:`, `[শিক্ষক]:`, `[স্যার]:`), automatically switching speaker gender, prosody, and inter-turn pauses.

### 4. Bilingual Math, Chemistry & Science Normalizer
`normalizeMathAndScience()` converts symbolic expressions into natural spoken English or Bangla before synthesis:
- **Subscripts & Chemical Formulas**: `H₂O`, `CO₂`, `H2SO4`, `NaCl`, `CaCO3`, etc.
- **Compound SI/CGS Units**: `m/s`, `ms⁻¹`, `m/s²`, `ms⁻²`, `kg·m/s²`, `N/m²`, `J/s`, `rad/s²`, `mol/L`, `°C`, `°F`, `ms` in three modes (`smart`, `expanded`, `symbolic`).
- **Algebra & Functions**: `f(x)`, coefficients like `2x`, `4ac`, `½at²`, trig/log functions (`sin`, `cos`, `tan`, `log`, `ln`), positive/negative exponents (`10⁻³`, `x²`), Unicode fractions (`½`, `⅓`, `⅔`, `¼`, `¾`), Greek letters (`π`, `θ`, `α`, `Δ`, `Ω`), and math operators.

### 5. Cross-Platform Speech-to-Text (STT)
- Uses `SpeechRecognition` / `webkitSpeechRecognition` with modes for **Mixed (বাংলা + English via `bn-BD`)**, `en-US`, `bn-BD`, and `bn-IN`.
- Continuous auto-restart loop (automatically disabled by default on iOS Safari), duplicate final segment filtering (`1200 ms` window), and **Screen Wake Lock** (`navigator.wakeLock`) while actively listening.
- Automatically pauses mic input during TTS playback and resumes afterward (on supported platforms), plus one-click **"Speak Recognized Text with Active Persona"**.

### 6. Cross-OS Diagnostics & Shortcuts
- Detects OS (`Windows`, `macOS`, `Linux`, `ChromeOS`, `Android`, `iOS`, `iPadOS`), form factor, browser (`Edge`, `Chrome`, `Safari`, `Firefox`), in-app browsers, standalone PWA mode, and `window.isSecureContext`.
- Includes an interactive microphone permission tester (`getUserMedia`).
- **Keyboard shortcuts**:
  - `Ctrl` / `⌘` + `Enter` inside the TTS text area → Speak
  - `Esc` → Stop speaking / listening
  - `Alt` + `M` → Toggle microphone

---

## Quick Start

Because browser Microphone / STT APIs require a **secure context** (`https://` or `http://localhost`), serve the project locally rather than opening via `file://` when testing STT:

```bash
# Option 1: Python built-in server
python -m http.server 8080

# Option 2: Node.js
npx serve .
```

Then open `http://localhost:8080/voice-studio-unified.html` in Chrome, Microsoft Edge, or Safari.

> **Note:** Opening `voice-studio-unified.html` directly via `file://` still works for local TTS on desktop, while hosting on GitHub Pages, Cloudflare Pages, or Netlify provides HTTPS for mobile/tablet microphone access.

---

## Codebase Analysis & Production Readiness Roadmap

An analysis of [`voice-studio-unified.html`](voice-studio-unified.html) (2,904 lines) highlights both what is already working well and the key items to address on the path to production:

### Current Strengths
- Zero external backend dependencies; all UI, prosody state, dialogue parsing, math normalization, and WASM voice caching run client-side.
- Gesture-safe iOS/Safari `<audio id="wasmAudioPlayer" playsinline>` playback pattern and `speechSynthesis` keep-alive interval for desktop Chromium long-utterance stalls.
- Thoughtful platform guardrails (in-app browser detection, iOS standalone PWA warning, HTTPS enforcement check for mobile STT).

### Known Gaps & Next Steps for Production
1. **WASM Audio Stop Bug (`stopSpeaking`)**: `stopSpeaking()` cancels `window.speechSynthesis` and clears timers, but does not pause/reset `wasmAudioPlayer`. Calling `wasmAudioPlayer.pause()` and `wasmAudioPlayer.currentTime = 0` inside `stopSpeaking()` (and revoking/clearing pending playback promises) will ensure Tier 1 WASM playback stops immediately on `Stop` or `Esc`.
2. **Duplicate Reset in `speakSmart`**: `wasmAudioPlayer.pause(); wasmAudioPlayer.currentTime = 0;` currently appears twice in a row at the start of `speakSmart()`.
3. **True Offline & Browser-Independent STT**: Web Speech API (`SpeechRecognition`) relies on vendor cloud services, requires internet connectivity, and is unsupported on Firefox and restricted in iOS PWAs/in-app browsers. Adding a client-side WASM STT fallback (e.g., Whisper / Moonshine / Sherpa-ONNX via WebAssembly + WebGPU/AudioWorklet) will make both TTS **and** STT 100% offline and cross-browser.
4. **Local Asset Bundling & Service Worker (PWA)**: `@diffusionstudio/vits-web` is currently imported from `cdn.jsdelivr.net`. Bundling dependencies locally, adding a `manifest.json` + Service Worker, and modularizing JS/CSS out of the single HTML file will enable true offline app-shell loading and version pinning.
5. **WASM Voice Variety & Pitch Shifting**: Currently `wasmBnModelSelect` lists one Bangla model (`bn_BD-google-medium`), and WASM persona pitch is approximated via `playbackRate` + `preservesPitch`. Integrating distinct male/female Bangla VITS checkpoints or Web Audio API formant/pitch processing will improve multi-persona dialogue separation in offline WASM mode.
6. **Automated Testing**: Extracting the math/science normalizer, clause splitter, and dialogue parser into ES modules allows unit testing with Vitest/Jest across edge cases.

---

## Project Structure

```text
.
├── voice-studio-unified.html   # Standalone bilingual (EN/বাংলা) TTS + STT studio
├── .gitignore
└── README.md
```

---

## License

Specify your preferred license (e.g., MIT or Apache-2.0) before public distribution.
