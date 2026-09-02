const fs = require('fs');
const path = require('path');

const SCRIPT_DIR = __dirname;
const PROJECT_DIR = path.dirname(SCRIPT_DIR);
const ICONS_JSON = path.join(PROJECT_DIR, 'assets', 'icons.json');
const OUTPUT_FILE = path.join(PROJECT_DIR, 'assets', 'icons.json');

const BANNED_SOURCES = ["tabler", "lucide", "phosphor"];
const GENERIC_FILLERS = ["icon", "symbol", "image", "graphic"];

const CATEGORIES = [
    "people", "technology", "finance", "data-charts", "arrows-flow", 
    "documents", "communication", "logistics", "time", "security", 
    "ui-controls", "objects", "abstract"
];

const CATEGORY_MAP = {
    "user": "people", "person": "people", "group": "people", "profile": "people", "man": "people", "woman": "people", "face": "people",
    "device": "technology", "computer": "technology", "code": "technology", "server": "technology", "robot": "technology", "api": "technology", "tech": "technology",
    "money": "finance", "coin": "finance", "wallet": "finance", "bank": "finance", "cash": "finance", "dollar": "finance", "credit": "finance",
    "chart": "data-charts", "graph": "data-charts", "pie": "data-charts", "trend": "data-charts", "stat": "data-charts",
    "arrow": "arrows-flow", "direction": "arrows-flow", "flow": "arrows-flow", "chevron": "arrows-flow", "point": "arrows-flow",
    "file": "documents", "document": "documents", "folder": "documents", "note": "documents", "paper": "documents", "clipboard": "documents",
    "message": "communication", "chat": "communication", "mail": "communication", "phone": "communication", "send": "communication", "handshake": "communication",
    "truck": "logistics", "box": "logistics", "package": "logistics", "ship": "logistics", "delivery": "logistics", "cart": "logistics",
    "clock": "time", "calendar": "time", "timer": "time", "hour": "time", "watch": "time",
    "lock": "security", "shield": "security", "key": "security", "guard": "security", "protect": "security",
    "button": "ui-controls", "toggle": "ui-controls", "menu": "ui-controls", "slider": "ui-controls", "check": "ui-controls", "radio": "ui-controls", "setting": "ui-controls"
};

function assignCategory(label) {
    let lower = label.toLowerCase();
    for (let [key, cat] of Object.entries(CATEGORY_MAP)) {
        if (lower.includes(key)) return cat;
    }
    return "abstract";
}

async function getDatamuseTags(word) {
    try {
        const res = await fetch(`https://api.datamuse.com/words?ml=${word}&max=15`);
        if (!res.ok) return [];
        const data = await res.json();
        return data.map(d => d.word);
    } catch (e) {
        return [];
    }
}

function cleanTags(tags) {
    if (!Array.isArray(tags)) return [];
    return tags
        .map(t => t.toLowerCase().trim())
        .filter(t => t.length > 0)
        .filter(t => !BANNED_SOURCES.some(b => t.includes(b)))
        .filter(t => !GENERIC_FILLERS.includes(t))
        .filter(t => t.split(' ').length === 1); // singular words only
}

async function run() {
    let icons = JSON.parse(fs.readFileSync(ICONS_JSON, 'utf8'));
    console.log(`Loaded ${icons.length} icons. Fetching tags from Datamuse...`);

    const BATCH_SIZE = 50; // Datamuse allows up to 100,000 req/day
    
    for (let i = 0; i < icons.length; i += BATCH_SIZE) {
        const batch = icons.slice(i, i + BATCH_SIZE);
        
        await Promise.all(batch.map(async (icon) => {
            // Extract core words from label
            const words = icon.label.toLowerCase()
                .replace(/[^a-z\s]/g, '')
                .split(/\s+/)
                .filter(w => w.length > 2 && !GENERIC_FILLERS.includes(w));
            
            // Fetch related words for the most important word in the label
            const primaryWord = words[words.length - 1] || words[0] || "abstract";
            const apiTags = await getDatamuseTags(primaryWord);
            
            let newTags = cleanTags([...words, ...apiTags]);
            let oldTags = cleanTags(icon.tags);
            
            icon.tags = Array.from(new Set([...oldTags, ...newTags])).slice(0, 15);
            icon.category = assignCategory(icon.label);
        }));

        console.log(`Processed ${Math.min(i + BATCH_SIZE, icons.length)} / ${icons.length}`);
        
        // Save progress aggressively so it's ready
        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(icons, null, 2));
    }
    
    console.log("Datamuse static processing complete!");
}

run().catch(console.error);
