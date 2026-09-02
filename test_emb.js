const { pipeline } = require('@xenova/transformers');
const fs = require('fs');

async function run() {
    console.log("Loading model...");
    const start = Date.now();
    
    // We will download it to local cache so we can measure size
    const extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        quantized: true,
    });
    
    const loadTime = Date.now() - start;
    console.log("Model loaded in", loadTime, "ms");
    
    const embedStart = Date.now();
    const result = await extractor('agent orchestration', { pooling: 'mean', normalize: true });
    console.log("Embedded in", Date.now() - embedStart, "ms. Dimension:", result.data.length);
}
run();
