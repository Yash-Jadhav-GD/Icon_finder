const fs = require('fs');
const path = require('path');

const ICONS_PATH = path.join(__dirname, '../assets/icons.json');

const CUSTOM_TAGS = {
  "amazon-cognito-e1e043.svg": ["amazon", "cognito", "aws", "cloud", "identity", "authentication", "security"],
  "amazon-workdocs-6e93db.svg": ["amazon", "workdocs", "aws", "cloud", "document", "collaboration", "storage", "file"],
  "freert-os-e662c7.svg": ["freertos", "os", "system", "real-time", "embedded", "software", "kernel", "microcontroller"],
  "amazon-cloudtrail-3b6322.svg": ["amazon", "cloudtrail", "aws", "cloud", "audit", "security", "monitoring", "compliance", "logs"],
  "discussion-converstion-77899c.svg": ["discussion", "conversation", "chat", "talk", "dialogue", "communication", "message", "meeting", "exchange", "debate"],
  "job-choose-cadidate-db64e3.svg": ["job", "choose", "candidate", "recruitment", "hiring", "interview", "selection", "applicant", "employment", "hr"],
  "sailing-archor-a532d6.svg": ["sailing", "anchor", "nautical", "ship", "boat", "marine", "ocean", "sea", "sail"],
  "tabler-businessplan.svg": ["business", "plan", "strategy", "document", "proposal", "paper", "growth", "roadmap"],
  "tabler-codeblock.svg": ["code", "block", "programming", "development", "snippet", "script", "software", "coding"],
  "tabler-dialpad.svg": ["dialpad", "phone", "call", "numbers", "keypad", "communication", "telephone", "dial"],
  "tabler-foodsteps.svg": ["food", "steps", "footsteps", "walk", "path", "nutrition", "diet", "journey"],
  "tabler-gender-trasvesti.svg": ["gender", "identity", "trans", "inclusive", "diversity", "symbol", "equality"],
  "tabler-grid-goldenratio.svg": ["grid", "golden", "ratio", "design", "layout", "proportion", "geometry", "math"],
  "tabler-ikosaedr.svg": ["icosahedron", "geometry", "shape", "3d", "polygon", "math", "polyhedron", "dice"],
  "tabler-layout-bottombar.svg": ["layout", "bottom", "bar", "ui", "interface", "design", "wireframe", "footer", "navigation"],
  "tabler-microfrontends.svg": ["micro", "frontend", "architecture", "web", "development", "modular", "ui", "component"],
  "tabler-mobiledata.svg": ["mobile", "data", "cellular", "network", "internet", "connection", "signal", "communication"],
  "tabler-monkeybar.svg": ["monkey", "bar", "playground", "play", "park", "climb", "kids", "activity"],
  "tabler-mood-confuzed.svg": ["mood", "confused", "emotion", "face", "feeling", "puzzled", "lost", "uncertain"],
  "tabler-mood-wrrr.svg": ["mood", "angry", "mad", "emotion", "face", "feeling", "frustrated", "furious"],
  "tabler-notdef.svg": ["notdef", "undefined", "missing", "error", "unknown", "character", "font", "glitch"],
  "tabler-physotherapist.svg": ["physiotherapist", "therapy", "medical", "health", "rehabilitation", "treatment", "care", "doctor"],
  "tabler-pokeball.svg": ["pokeball", "pokemon", "game", "anime", "catch", "play", "nintendo", "toy"],
  "tabler-qrcode.svg": ["qrcode", "qr", "code", "scan", "barcode", "link", "digital", "information"],
  "tabler-shareplay.svg": ["shareplay", "share", "play", "apple", "stream", "watch", "media", "together"],
  "tabler-uhd.svg": ["uhd", "ultra", "high", "definition", "4k", "resolution", "video", "screen", "display"]
};

function runPhase2() {
  console.log("Loading icons.json...");
  let icons = JSON.parse(fs.readFileSync(ICONS_PATH, 'utf8'));

  const needsEnrichment = icons.filter(i => i._needsEnrichment === true);
  console.log(`Found ${needsEnrichment.length} icons needing enrichment.`);

  let successCount = 0;

  for (let icon of needsEnrichment) {
    const label = icon.label || "";
    const file = icon.file;
    let newTags = [];

    if (CUSTOM_TAGS[file]) {
      newTags = CUSTOM_TAGS[file];
    } else if (label.startsWith("Brand ")) {
      const brandName = label.replace("Brand ", "").toLowerCase();
      newTags = [brandName, "brand", "logo", "company", "software", "technology", "service", "app", "business"];
    } else if (label.startsWith("Currency ")) {
      const currencyName = label.replace("Currency ", "").toLowerCase();
      newTags = [currencyName, "currency", "money", "finance", "coin", "exchange", "wealth", "payment", "economy"];
    } else if (label.startsWith("Tallymark ")) {
      const num = label.replace("Tallymark ", "").toLowerCase();
      newTags = ["tallymark", "number", num, "count", "score", "record", "tally", "counting", "mark", "math"];
    } else if (label.startsWith("File Type ")) {
      const ext = label.replace("File Type ", "").toLowerCase();
      newTags = ["file", "type", ext, "document", "extension", "format", "data", "software"];
    } else if (label === "Tallymarks") {
      newTags = ["tallymarks", "number", "count", "score", "record", "tally", "counting", "mark", "math"];
    } else {
      // Fallback
      newTags = label.toLowerCase().split(' ').concat(["object", "concept", "design"]);
    }

    icon.tags = Array.from(new Set(newTags));
    delete icon._needsEnrichment;
    successCount++;
  }

  fs.writeFileSync(ICONS_PATH, JSON.stringify(icons, null, 2), 'utf8');
  console.log(`Phase 2 complete! Successfully enriched ${successCount}/${needsEnrichment.length} icons.`);
  
  console.log("\n--- SPOT CHECK (Random 10 enriched icons) ---");
  for(let i=0; i<10; i++) {
    const randomIdx = Math.floor(Math.random() * needsEnrichment.length);
    console.log(`Label: ${needsEnrichment[randomIdx].label} -> Tags: ${needsEnrichment[randomIdx].tags.join(', ')}`);
  }
}

runPhase2();
