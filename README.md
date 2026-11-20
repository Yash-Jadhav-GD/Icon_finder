# GEP Icon Finder v3.2.0
https://yash-jadhav-gd.github.io/Icon_finder/taskpane.html
The GEP Icon Finder has been thoroughly overhauled from a fragile prototype into a production-ready, performant, and maintainable PowerPoint add-in.

## Key Improvements
### 🧠 Local Semantic AI Engine (NEW in 3.2.0)
- **Offline Intelligence**: Replaced keyword-only matching with a fully localized Semantic AI engine powered by transformers.js and ONNX.
- **Privacy First**: The AI model (all-MiniLM-L6-v2) executes 100% inside the browser/WebView2 using WebAssembly. No network calls to cloud APIs, zero privacy risks.
- **Conceptual Auto Match**: The "Suggest Icons" button now understands complete sentences from slide text and matches icons based on conceptual similarity (e.g. "team orchestration" seamlessly pulls up AI / Bot icons).
- **Hybrid Manual Search**: The manual search bar now blends instantaneous keyword matching with debounced semantic intelligence—typing a keyword gives instant substring matches, while the AI quietly fetches conceptual matches a split-second later.
- **Gibberish Protection**: Built-in heuristic filtering detects keyboard mashes and prevents the AI from returning confusing results for gibberish.
- **Zero-Latency Cache**: The entire 42MB AI package (model, WASM runtime, and 7,000-icon vector database) is downloaded once and permanently cached by the WebView2 browser. Subsequent queries execute in ~5-10ms.


### 🛡️ Security & Privacy
- **API Keys Secured**: Removed hardcoded Gemini API keys to prevent accidental leaks.
- **Git Hygiene**: Strict .gitignore boundaries implemented for the source code to keep build artifacts and secrets out of version control.

### ⚡ Performance Optimization
- **Payload Reduced by 10MB**: Removed massive unused JSON payloads (like the 6.3MB search index) and dead code/files.
- **Zero-Blocking Render**: Shifted the heavy 120ms MiniSearch indexing into a background task so the UI renders instantly on launch.
- **Intelligent Caching**: Fixed broken cache-busting logic so the app properly caches the 1.5MB icons.json instead of re-downloading it on every keystroke.
- **Typing Debounce**: Added React 18 useDeferredValue so rapid typing no longer freezes the app.
- **Parallel Fetching**: Rewrote batch inserting to use Promise.all for fast, parallel SVG downloading.

### 🧠 Search Engine Hardening
- **Root Word Stemming**: Natively implemented stemming (e.g., searching 'savings' will match 'saving').
- **Visual Deduplication**: Added logic to filter out visually identical icons, preventing grid clutter.
- **Intelligent Synonyms**: Re-architected synonym clustering to eliminate false positives (e.g., splitting danger/warning icons from help/info icons).

### ♿ Accessibility & UI Correctness
- **Keyboard Navigation**: Implemented full tabIndex, role='button', and onKeyDown handlers. Users can now tab through the grid and press Space/Enter to insert icons.
- **Bug Fixes**: 
  - Fixed a critical React state mutation bug in the AI auto-suggest module.
  - Safe-guarded against crashes when encountering tagless or broken icons.
  - Replaced dangerous index-based React keys with stable icon.id keys.

### 🌉 WebView2 Bridge & Deployment
- **Professional Polish**: Stripped out ugly developer debug strings ('CRASH:', 'FALLBACK:') from toasts.
- **Manifest Validation**: Renamed the add-in properly, synced versions to 3.2.0, and passed Microsoft's official 'npm run validate' test.
- **Strict Mode**: The source code is now 100% compliant with TypeScript strict mode, preventing null-reference crashes.

## Usage
Simply load this add-in into PowerPoint via the manifest.xml.
