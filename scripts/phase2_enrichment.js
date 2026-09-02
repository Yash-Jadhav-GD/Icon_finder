const fs = require('fs');
const path = require('path');

const ICONS_PATH = path.join(__dirname, '../assets/icons.json');
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
    console.error("ERROR: GEMINI_API_KEY environment variable is not set. Aborting.");
    process.exit(1);
}
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function callGemini(label, category) {
    const prompt = `You are an expert icon tagger for a corporate icon library.
Analyze this icon. Its filename/label is: "${label}" and its category is "${category}".

Return a JSON array of 8-15 meaningful tags for this icon.
Rules:
- Read the label as a whole phrase, not individual words.
- Key instruction: "Would someone searching this word want THIS icon?" If no, don't add it.
- Remove bad or overly specific synonym expansions.
- All tags must be lowercase, singular form (e.g., "document" not "documents").
- No generic filler like "icon", "vector", "symbol".
- Return ONLY a raw JSON array of strings, nothing else.`;

    const payload = {
        contents: [{
            parts: [{ text: prompt }]
        }],
        generationConfig: {
            temperature: 0.1
        }
    };

    try {
        const response = await fetch(GEMINI_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            console.error(`Gemini API Error: ${response.status} ${response.statusText}`);
            return null;
        }

        const data = await response.json();
        const text = data.candidates[0].content.parts[0].text;
        
        // Clean markdown block if present
        let cleanText = text.replace(/```json/gi, '').replace(/```/g, '').trim();
        
        return JSON.parse(cleanText);
    } catch (e) {
        console.error(`Failed to generate tags for ${label}:`, e.message);
        return null;
    }
}

async function runPhase2() {
    console.log("Loading icons.json...");
    let icons = JSON.parse(fs.readFileSync(ICONS_PATH, 'utf8'));

    const needsEnrichment = icons.filter(i => i._needsEnrichment === true);
    console.log(`Found ${needsEnrichment.length} icons needing enrichment.`);

    let successCount = 0;

    for (let i = 0; i < needsEnrichment.length; i++) {
        const icon = needsEnrichment[i];
        const label = icon.label || icon.file.replace('.svg', '').replace(/-/g, ' ');
        
        console.log(`[${i+1}/${needsEnrichment.length}] Enriching: ${label}`);
        
        const newTags = await callGemini(label, icon.category || "general");
        
        if (newTags && Array.isArray(newTags)) {
            icon.tags = newTags;
            delete icon._needsEnrichment; // clean up flag
            successCount++;
        }
        
        // Save progress periodically
        if (i % 10 === 0) {
            fs.writeFileSync(ICONS_PATH, JSON.stringify(icons, null, 2), 'utf8');
        }

        // Small delay to avoid rate limiting
        await delay(1000);
    }

    fs.writeFileSync(ICONS_PATH, JSON.stringify(icons, null, 2), 'utf8');
    console.log(`Phase 2 complete! Successfully enriched ${successCount}/${needsEnrichment.length} icons.`);
    
    // Spot check 5
    console.log("\n--- SPOT CHECK (First 5 enriched icons) ---");
    const checkSet = needsEnrichment.slice(0, 5);
    checkSet.forEach(icon => {
        console.log(`\nLabel: ${icon.label}`);
        console.log(`Tags:  ${icon.tags.join(', ')}`);
    });
}

runPhase2();
