const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// ── Config ──────────────────────────────────────────────────────────
const SCRIPT_DIR = __dirname;
const PROJECT_DIR = path.dirname(SCRIPT_DIR);
const ICONS_JSON = path.join(PROJECT_DIR, 'assets', 'icons.json');
const ICONS_DIR = path.join(PROJECT_DIR, 'assets', 'icons');
const PROGRESS_FILE = path.join(SCRIPT_DIR, 'retag_progress.json');
const OUTPUT_FILE = path.join(SCRIPT_DIR, 'icons_retagged.json');

const OLLAMA_URL = "http://localhost:11434/api/generate";
const MODEL_NAME = "qwen2.5vl:7b";

const CATEGORIES = [
    "arrows", "people", "tech", "finance", "communication", "security",
    "data", "nature", "transport", "medical", "shopping", "food",
    "weather", "education", "legal", "logistics", "manufacturing",
    "energy", "sustainability", "general"
];

const PROMPT_TEMPLATE = (label) => `You are an expert icon tagger for a corporate icon library.
Analyze this icon. Its current label is: "${label}"

Return a JSON object with exactly these fields:
{
  "tags": ["tag1", "tag2", ...],
  "category": "one_category"
}

Rules for tags:
- Generate 8-15 tags covering: literal objects, actions/functions, business domains, and abstract concepts.
- All tags must be lowercase, singular form (e.g., "document" not "documents")
- No duplicate tags.
- DO NOT just repeat the label. Add NEW meaning.

Rules for category:
- Pick exactly ONE from this list: ${CATEGORIES.join(", ")}

Return ONLY the valid JSON object, no markdown, no other text.`;

async function svgToBase64Png(svgPath, size = 256) {
    try {
        const buffer = await sharp(svgPath)
            .resize(size, size)
            .png()
            .toBuffer();
        return buffer.toString('base64');
    } catch (e) {
        console.warn(`  Warning: SVG render failed for ${path.basename(svgPath)}: ${e.message}`);
        return null;
    }
}

async function callOllama(model, label, imageB64) {
    const payload = {
        model: model,
        prompt: PROMPT_TEMPLATE(label),
        images: [imageB64],
        format: "json",
        stream: false,
        options: {
            temperature: 0.2
        }
    };

    try {
        const res = await fetch(OLLAMA_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!res.ok) {
            console.warn(`  Warning: Ollama API error ${res.status}: ${await res.text()}`);
            return null;
        }

        const data = await res.json();
        let text = data.response || "";

        text = text.trim();
        if (text.startsWith("```")) {
            text = text.replace(/^```(json)?\n?/, "").replace(/```$/, "").trim();
        }

        return JSON.parse(text);
    } catch (e) {
        console.warn(`  Warning: Request error: ${e.message}`);
        return null;
    }
}

function normalizeTags(tags) {
    const seen = new Set();
    const result = [];
    for (let tag of tags) {
        tag = tag.trim().toLowerCase();
        if (tag.endsWith("ies") && tag.length > 4) {
            tag = tag.slice(0, -3) + "y";
        } else if (tag.endsWith("ses") && tag.length > 4) {
            tag = tag.slice(0, -2);
        } else if (tag.endsWith("s") && !tag.endsWith("ss") && tag.length > 4) {
            tag = tag.slice(0, -1);
        }

        if (tag && !seen.has(tag)) {
            seen.add(tag);
            result.push(tag);
        }
    }
    return result;
}

async function main() {
    const args = process.argv.slice(2);
    const isDryRun = args.includes('--dry-run');
    let limit = isDryRun ? 5 : 0;
    const limitIndex = args.indexOf('--limit');
    if (limitIndex !== -1 && limitIndex + 1 < args.length && !isDryRun) {
        limit = parseInt(args[limitIndex + 1], 10);
    }
    const resume = args.includes('--resume');

    console.log(`Loading ${ICONS_JSON}...`);
    const icons = JSON.parse(fs.readFileSync(ICONS_JSON, 'utf-8'));
    console.log(`Found ${icons.length} icons`);

    let processIndices = icons.map((_, i) => i);
    
    if (limit > 0) {
        processIndices = processIndices.slice(0, limit);
        console.log(`Limiting to ${processIndices.length} icons`);
    }

    let completedIds = new Set();
    if (resume && fs.existsSync(PROGRESS_FILE)) {
        const progress = JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf-8'));
        completedIds = new Set(progress.completed_ids || []);
        console.log(`Resuming: ${completedIds.size} already done`);
    }

    const total = processIndices.length;
    let success = 0;
    let failed = 0;

    for (let i = 0; i < total; i++) {
        const iconIdx = processIndices[i];
        const icon = icons[iconIdx];
        const iconId = icon.id || icon.file;

        if (completedIds.has(iconId)) continue;

        const svgFile = path.join(ICONS_DIR, icon.file);
        if (!fs.existsSync(svgFile)) {
            console.log(`  [${i+1}/${total}] Missing: ${icon.file}`);
            failed++;
            continue;
        }

        process.stdout.write(`  [${i+1}/${total}] ${icon.label}... `);

        const pngB64 = await svgToBase64Png(svgFile);
        if (!pngB64) {
            console.log("Fail: PNG conversion failed");
            failed++;
            continue;
        }

        const result = await callOllama(MODEL_NAME, icon.label, pngB64);

        if (result && result.tags) {
            const existingTags = icon.tags || [];
            const merged = [...existingTags, ...result.tags, ...(icon.label.toLowerCase().split(' '))];
            icon.tags = normalizeTags(merged);
            icon.category = result.category || "general";
            success++;
            console.log(`Success: ${icon.tags.length} tags, cat=${icon.category}`);

            if (isDryRun) {
                console.log(`    Old tags: ${existingTags}`);
                console.log(`    New tags: ${icon.tags}`);
            }
        } else {
            failed++;
            console.log("Fail");
        }

        completedIds.add(iconId);

        if ((i + 1) % 50 === 0) {
            fs.writeFileSync(PROGRESS_FILE, JSON.stringify({ completed_ids: Array.from(completedIds) }));
            console.log(`  Saved: Progress saved (${completedIds.size} done)`);
        }
    }

    if (!isDryRun) {
        fs.writeFileSync(OUTPUT_FILE, JSON.stringify(icons, null, 4));
        console.log(`\nDone! ${success} tagged, ${failed} failed`);
        console.log(`Output: ${OUTPUT_FILE}`);
    } else {
        console.log(`\nDry run complete. ${success} tagged, ${failed} failed`);
    }

    fs.writeFileSync(PROGRESS_FILE, JSON.stringify({ completed_ids: Array.from(completedIds) }));
}

main().catch(console.error);
