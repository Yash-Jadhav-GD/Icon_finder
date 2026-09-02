const fs = require('fs');
const path = require('path');

const ICONS_PATH = path.join(__dirname, '../assets/icons.json');
const VALID_CATEGORIES = new Set([
    "arrows", "people", "tech", "finance", "communication", "security",
    "data", "nature", "transport", "medical", "shopping", "food",
    "weather", "education", "legal", "logistics", "manufacturing",
    "energy", "sustainability", "general", "objects", "abstract", "ui-controls", "data-charts", "arrows-flow", "documents", "time"
]);

function generateAliases(icon) {
    const aliases = [];
    const tags = new Set(icon.tags || []);
    const labelLower = (icon.label || "").toLowerCase();
    
    // Some basic combinatorics for multi-word phrases
    if (tags.has("3d")) aliases.push(`3d ${labelLower}`);
    if (tags.has("virtual")) aliases.push(`virtual ${labelLower}`);
    if (tags.has("smart")) aliases.push(`smart ${labelLower}`);
    if (tags.has("cloud")) aliases.push(`cloud ${labelLower}`);
    
    if (tags.has("user") || tags.has("person")) {
        aliases.push(`${labelLower} user`, `user profile`);
    }
    
    if (tags.has("setting") || tags.has("gear")) {
        aliases.push(`${labelLower} settings`, `configure ${labelLower}`);
    }

    if (tags.has("chart") || tags.has("graph")) {
        aliases.push(`${labelLower} chart`, `data ${labelLower}`);
    }

    // Always add the category + label as a safety fallback phrase
    if (icon.category && icon.category !== "general") {
        aliases.push(`${icon.category} ${labelLower}`);
    }

    // Dedup and clean
    return Array.from(new Set(aliases.filter(a => a && a.trim().length > 0)));
}

function runPhase3() {
    console.log("Loading icons.json...");
    let icons = JSON.parse(fs.readFileSync(ICONS_PATH, 'utf8'));

    let miscategorizedCount = 0;
    const globalAliases = new Map();
    let lessThan6Count = 0;
    let greaterThan20Count = 0;
    let duplicateAliasWarnings = 0;

    for (let icon of icons) {
        // Validate Category
        if (!icon.category || !VALID_CATEGORIES.has(icon.category)) {
            icon.category = "general";
            miscategorizedCount++;
        }

        // Add Aliases
        icon.aliases = generateAliases(icon);

        // Validation: Count tags
        const tagCount = (icon.tags || []).length;
        if (tagCount < 6) lessThan6Count++;
        if (tagCount > 20) greaterThan20Count++;

        // Validation: Duplicate aliases across entire library
        for (let alias of icon.aliases) {
            if (globalAliases.has(alias)) {
                duplicateAliasWarnings++;
                // console.warn(`Duplicate Alias found: "${alias}" in [${icon.label}] and [${globalAliases.get(alias)}]`);
            } else {
                globalAliases.set(alias, icon.label);
            }
        }
    }

    fs.writeFileSync(ICONS_PATH, JSON.stringify(icons, null, 2), 'utf8');
    
    console.log("\n--- PHASE 3 REPORT ---");
    console.log(`Miscategorized icons fixed (set to 'general'): ${miscategorizedCount}`);
    console.log(`Icons with < 6 tags: ${lessThan6Count}`);
    console.log(`Icons with > 20 tags: ${greaterThan20Count}`);
    console.log(`Duplicate alias warnings across library: ${duplicateAliasWarnings}`);
    console.log("Phase 3 complete! Saved to assets/icons.json");
}

runPhase3();
