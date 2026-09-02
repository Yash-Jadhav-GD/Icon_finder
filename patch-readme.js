const fs = require('fs');
let readme = fs.readFileSync('README.md', 'utf8');

const aiSection = `
### 🧠 Local Semantic AI Engine (NEW in 3.2.0)
- **Offline Intelligence**: Replaced keyword-only matching with a fully localized Semantic AI engine powered by transformers.js and ONNX.
- **Privacy First**: The AI model (all-MiniLM-L6-v2) executes 100% inside the browser/WebView2 using WebAssembly. No network calls to cloud APIs, zero privacy risks.
- **Conceptual Auto Match**: The "Suggest Icons" button now understands complete sentences from slide text and matches icons based on conceptual similarity (e.g. "team orchestration" seamlessly pulls up AI / Bot icons).
- **Hybrid Manual Search**: The manual search bar now blends instantaneous keyword matching with debounced semantic intelligence—typing a keyword gives instant substring matches, while the AI quietly fetches conceptual matches a split-second later.
- **Gibberish Protection**: Built-in heuristic filtering detects keyboard mashes and prevents the AI from returning confusing results for gibberish.
- **Zero-Latency Cache**: The entire 42MB AI package (model, WASM runtime, and 7,000-icon vector database) is downloaded once and permanently cached by the WebView2 browser. Subsequent queries execute in ~5-10ms.
`;

// Insert after '## Key Improvements'
readme = readme.replace('## Key Improvements', '## Key Improvements' + aiSection);

fs.writeFileSync('README.md', readme);
console.log('README updated');
