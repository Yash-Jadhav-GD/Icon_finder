const fs = require('fs');
const path = require('path');

const SCRIPT_DIR = __dirname;
const PROJECT_DIR = path.dirname(SCRIPT_DIR);
const ICONS_JSON = path.join(PROJECT_DIR, 'assets', 'icons.json');
const OUTPUT_FILE = path.join(PROJECT_DIR, 'assets', 'icons.json'); 
const BACKUP_FILE = path.join(PROJECT_DIR, 'assets', 'icons_backup.json');
const REVIEW_FILE = path.join(SCRIPT_DIR, 'review.json');
const PROGRESS_FILE = path.join(SCRIPT_DIR, 'text_retag_progress.json');

// API Config
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
    console.error("ERROR: GEMINI_API_KEY environment variable is not set. Aborting.");
    process.exit(1);
}
const MODEL_NAME = "gemini-1.5-flash";

const CATEGORIES = [
    "people", "technology", "finance", "data-charts", "arrows-flow", 
    "documents", "communication", "logistics", "time", "security", 
    "ui-controls", "objects", "abstract"
];

const BANNED_SOURCES = ["tabler", "lucide", "phosphor"];
const GENERIC_FILLERS = ["icon", "symbol", "image", "graphic"];
const BATCH_SIZE = 20;

const PROMPT_TEMPLATE = (iconsBatch) => `You are an expert icon tagger for a corporate icon library.
Analyze this list of icons based ONLY on their text metadata.

Input Icons:
${JSON.stringify(iconsBatch.map(i => ({id: i.file, label: i.label, existing_tags: i.tags})), null, 2)}

Return a JSON object containing an array called "results". Each object in the array MUST have:
{
  "id": "exact_file_name_from_input",
  "tags": ["tag1", "tag2", ...],
  "category": "one_category"
}

Rules for tags:
1. Generate 8-15 total tags per icon by adding:
   - SYNONYMS: common alternatives users would type (e.g., "off" -> "disabled", "inactive")
   - ACTIONS: what the icon implies (e.g., "trash" -> "delete")
   - CONCEPTS: abstract meanings (e.g., "handshake" -> "agreement")
   - DOMAIN TERMS: business/procurement context where relevant
2. All tags must be lowercase, singular form.
3. Remove library source names from tags (tabler, lucide, phosphor).
4. Do NOT add generic filler: icon, symbol, image, graphic.
5. Keep all existing meaningful tags - only add, never remove real words.

Rules for category:
Pick exactly ONE from this list for each icon: ${CATEGORIES.join(", ")}

IMPORTANT: Return ONLY valid JSON matching this schema: { "results": [ ... ] }`;

async function callGemini(iconsBatch, retries = 3) {
    const payload = {
        contents: [{
            parts: [{ text: PROMPT_TEMPLATE(iconsBatch) }]
        }],
        generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1
        }
    };

    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent?key=${GEMINI_API_KEY}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            
            if (!res.ok) {
                const errBody = await res.text();
                throw new Error(`Gemini HTTP error! status: ${res.status} body: ${errBody}`);
            }
            
            const data = await res.json();
            let textContent = data.candidates[0].content.parts[0].text;
            
            if (textContent.startsWith("```")) {
                textContent = textContent.replace(/^```(?:json)?\n/, "").replace(/\n```$/, "");
            }
            
            return JSON.parse(textContent);
        } catch (e) {
            console.error(`Gemini Error for batch (Attempt ${attempt}/${retries}): ${e.message}`);
            if (attempt === retries) return null;
            // Wait 5 seconds before retrying
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }
}

function cleanTags(tags) {
    if (!Array.isArray(tags)) return [];
    return tags
        .map(t => t.toLowerCase().trim())
        .filter(t => t.length > 0)
        .filter(t => !BANNED_SOURCES.some(b => t.includes(b)))
        .filter(t => !GENERIC_FILLERS.includes(t));
}

async function run() {
    let icons = JSON.parse(fs.readFileSync(ICONS_JSON, 'utf8'));
    
    if (!fs.existsSync(BACKUP_FILE)) {
        fs.copyFileSync(ICONS_JSON, BACKUP_FILE);
        console.log("Created backup of icons.json");
    }

    let progress = 0;
    if (fs.existsSync(PROGRESS_FILE)) {
        progress = JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8')).last_processed_index;
        console.log(`Resuming from index ${progress}`);
    }

    let reviewItems = [];
    if (fs.existsSync(REVIEW_FILE)) {
        reviewItems = JSON.parse(fs.readFileSync(REVIEW_FILE, 'utf8'));
    }

    for (let i = progress; i < icons.length; i += BATCH_SIZE) {
        const batch = icons.slice(i, i + BATCH_SIZE);
        console.log(`[${Math.min(i + BATCH_SIZE, icons.length)}/${icons.length}] Processing batch of ${batch.length} icons...`);
        
        const result = await callGemini(batch);
        
        if (result && result.results && Array.isArray(result.results)) {
            for (const item of batch) {
                const llmOutput = result.results.find(r => r.id === item.file);
                if (llmOutput) {
                    let newTags = cleanTags(llmOutput.tags);
                    let oldTags = cleanTags(item.tags);
                    
                    item.tags = Array.from(new Set([...oldTags, ...newTags]));
                    
                    if (CATEGORIES.includes(llmOutput.category)) {
                        item.category = llmOutput.category;
                    } else {
                        item.category = "abstract";
                        reviewItems.push({ icon: item.file, reason: "Invalid category: " + llmOutput.category });
                    }
                } else {
                    reviewItems.push({ icon: item.file, reason: "Missing in LLM batch output" });
                }
            }
        } else {
            console.warn("Failed to parse batch, skipping these icons and logging to review.json");
            batch.forEach(item => reviewItems.push({ icon: item.file, reason: "Failed batch parsing" }));
        }

        // Save progress aggressively
        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(icons, null, 2));
        fs.writeFileSync(PROGRESS_FILE, JSON.stringify({ last_processed_index: Math.min(i + BATCH_SIZE, icons.length) }));
        fs.writeFileSync(REVIEW_FILE, JSON.stringify(reviewItems, null, 2));
    }
    
    console.log("Finished processing all icons!");
}

run().catch(console.error);
