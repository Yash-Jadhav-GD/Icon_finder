const fs = require('fs');
const path = require('path');

// When run from IconFinder/scripts/
const ICONS_PATH = path.join(__dirname, '../assets/icons.json');

const BAD_WORDS = new Set([
  'tabler', 'lucide', 'phosphor', // sources
  'icon', 'symbol', 'image', 'graphic', 'vector' // generic filler
]);

function runPhase1() {
  console.log("Loading icons.json...");
  const rawData = fs.readFileSync(ICONS_PATH, 'utf8');
  let icons = JSON.parse(rawData);
  const totalIcons = icons.length;

  console.log(`Loaded ${totalIcons} icons.`);

  // Step 1: Clean basic bad tags and short tags, and compute frequencies
  let tagFrequencies = {};

  icons.forEach(icon => {
    if (!icon.tags) icon.tags = [];
    
    let cleanTags = new Set();
    
    icon.tags.forEach(tag => {
      let t = tag.toLowerCase().trim();
      
      // Remove tags under 2 characters
      if (t.length < 2) return;
      
      // Remove bad words
      if (BAD_WORDS.has(t)) return;

      cleanTags.add(t);
    });

    icon.tags = Array.from(cleanTags);

    // Count frequencies
    icon.tags.forEach(t => {
      tagFrequencies[t] = (tagFrequencies[t] || 0) + 1;
    });
  });

  // Step 2: Identify and remove tags appearing in >= 50% of icons
  const fiftyPercent = totalIcons * 0.5;
  const overlyGenericTags = new Set();
  
  for (const [tag, count] of Object.entries(tagFrequencies)) {
    if (count >= fiftyPercent) {
      overlyGenericTags.add(tag);
      console.log(`Flagged overly generic tag: "${tag}" (appears in ${count} icons)`);
    }
  }

  let flaggedForEnrichmentCount = 0;
  let totalTagsRemoved = 0;

  // Step 3: Remove overly generic tags and flag icons with < 4 tags
  icons.forEach(icon => {
    const startCount = icon.tags.length;
    icon.tags = icon.tags.filter(t => !overlyGenericTags.has(t));
    totalTagsRemoved += (startCount - icon.tags.length);

    if (icon.tags.length < 4) {
      icon._needsEnrichment = true;
      flaggedForEnrichmentCount++;
    } else {
      delete icon._needsEnrichment; // clean up if it previously had it
    }
  });

  console.log(`Removed ${overlyGenericTags.size} overly generic tag(s) across all icons.`);
  console.log(`Flagged ${flaggedForEnrichmentCount} icons with fewer than 4 tags for Phase 2.`);

  // Step 4: Save
  fs.writeFileSync(ICONS_PATH, JSON.stringify(icons, null, 2), 'utf8');
  console.log("Phase 1 Cleanup complete. Saved to assets/icons.json");
}

runPhase1();
