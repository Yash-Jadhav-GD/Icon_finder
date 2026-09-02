import * as fs from 'fs';
import * as path from 'path';
import { pipeline, env } from '@xenova/transformers';

const ICONS_PATH = path.join(__dirname, '../assets/icons.json');
const VECTORS_PATH = path.join(__dirname, '../assets/icon-vectors.bin');
const MODEL_NAME = 'Xenova/all-MiniLM-L6-v2';
const DIMENSIONS = 384;

env.cacheDir = path.join(__dirname, '../assets/models');

function cosineSimilarity(vecA: Float32Array, vecB: Float32Array) {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function testQuery(queryText: string) {
    const icons = JSON.parse(fs.readFileSync(ICONS_PATH, 'utf8'));
    const vectorsBuffer = fs.readFileSync(VECTORS_PATH);
    const vectors = new Float32Array(vectorsBuffer.buffer, vectorsBuffer.byteOffset, vectorsBuffer.byteLength / 4);
    
    console.log(`Testing query: "${queryText}"`);
    
    const extractor = await pipeline('feature-extraction', MODEL_NAME, {
        quantized: true
    });
    const output = await extractor(queryText, { pooling: 'mean', normalize: true });
    const queryVector = new Float32Array((output as any).data);
    
    const results = [];
    for (let i = 0; i < icons.length; i++) {
        const iconVector = vectors.subarray(i * DIMENSIONS, (i + 1) * DIMENSIONS);
        const score = cosineSimilarity(queryVector, iconVector);
        results.push({ icon: icons[i], score });
    }
    
    results.sort((a, b) => b.score - a.score);
    console.log("Top 5 results:");
    for (let i = 0; i < 5; i++) {
        console.log(`${i+1}. [${results[i].score.toFixed(3)}] ${results[i].icon.label} (tags: ${results[i].icon.tags.slice(0, 5).join(', ')})`);
    }
}

(async () => {
    await testQuery('agent orchestration');
    console.log('---');
    await testQuery('data flowing into a database');
})();
