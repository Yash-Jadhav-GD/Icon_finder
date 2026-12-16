import * as fs from 'fs';
import * as path from 'path';
import { pipeline, env } from '@xenova/transformers';

const ICONS_PATH = path.join(__dirname, '../assets/icons.json');
const VECTORS_PATH = path.join(__dirname, '../assets/icon-vectors.bin');
const MODEL_NAME = 'Xenova/all-MiniLM-L6-v2';
const DIMENSIONS = 384;

// Cache the model locally for offline bundling
env.cacheDir = path.join(__dirname, '../assets/models');

async function main() {
    console.log(`Loading icons from ${ICONS_PATH}...`);
    const icons = JSON.parse(fs.readFileSync(ICONS_PATH, 'utf8'));
    
    console.log(`Loading feature extraction pipeline for ${MODEL_NAME}...`);
    const extractor = await pipeline('feature-extraction', MODEL_NAME, {
        quantized: true
    });
    
    console.log(`Starting embedding for ${icons.length} icons...`);
    const totalFloats = icons.length * DIMENSIONS;
    const vectors = new Float32Array(totalFloats);
    
    let processed = 0;
    const startTime = Date.now();
    
    const BATCH_SIZE = 32;
    for (let i = 0; i < icons.length; i += BATCH_SIZE) {
        const batch = icons.slice(i, i + BATCH_SIZE);
        const texts = batch.map((icon: any) => {
            const label = (icon.label || "").trim();
            const subCat = (icon.subCategory || "").trim();
            const aliases = (icon.aliases || []).filter(Boolean).join(", ");
            const bps = (icon.businessProcesses || []).filter(Boolean).join(", ");
            const tags = (icon.tags || []).filter(Boolean).join(", ");

            const parts: string[] = [];
            if (label) parts.push(aliases ? `${label} (${aliases})` : label);
            if (subCat && bps) {
                parts.push(`${subCat} — ${bps}`);
            } else if (subCat) {
                parts.push(subCat);
            }
            if (tags) parts.push(tags);
            return parts.join(". ");
        });
        
        const output = await extractor(texts, { pooling: 'mean', normalize: true });
        
        for (let j = 0; j < batch.length; j++) {
            const iconIndex = i + j;
            const vectorStart = iconIndex * DIMENSIONS;
            const outStart = j * DIMENSIONS;
            vectors.set((output as any).data.subarray(outStart, outStart + DIMENSIONS), vectorStart);
        }
        
        processed += batch.length;
        if (processed % 640 === 0 || processed === icons.length) {
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            console.log(`Processed ${processed}/${icons.length} (${Math.round((processed/icons.length)*100)}%) in ${elapsed}s`);
        }
    }
    
    console.log(`Saving vectors to ${VECTORS_PATH}...`);
    fs.writeFileSync(VECTORS_PATH, Buffer.from(vectors.buffer));
    
    const stats = fs.statSync(VECTORS_PATH);
    console.log(`Successfully saved icon vectors. File size: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
}

main().catch(err => {
    console.error("Embedding generation failed:", err);
    process.exit(1);
});
