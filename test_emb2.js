const { pipeline } = require('@xenova/transformers');

async function run() {
    console.log("Loading L3 model...");
    const start = Date.now();
    
    const extractor = await pipeline('feature-extraction', 'Xenova/paraphrase-MiniLM-L3-v2', {
        quantized: true,
    });
    
    console.log("Model loaded in", Date.now() - start, "ms");
}
run();
