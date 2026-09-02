const fs = require('fs');
let code = fs.readFileSync('src/taskpane/components/semantic-search.ts', 'utf8');

code = code.replace(`export async function initSemanticSearch() {
    if (extractor && vectors) return; // Already loaded

    try {`, `let initPromise: Promise<void> | null = null;

export async function initSemanticSearch() {
    if (extractor && vectors) return; // Already loaded

    if (!initPromise) {
        initPromise = (async () => {
            try {`);

code = code.replace(`        vectors = new Float32Array(vecBuffer);
    } catch (err) {
        console.error("Semantic initialization failed", err);
        throw err;
    }
}`, `        vectors = new Float32Array(vecBuffer);
            } catch (err) {
                console.error("Semantic initialization failed", err);
                initPromise = null;
                throw err;
            }
        })();
    }
    return initPromise;
}`);

code = code.replace(`export async function executeSemanticSearch(text: string, allIcons: IconData[], topN: number = 10): Promise<IconData[]> {
    if (!extractor || !vectors) {
        throw new Error("Semantic search not initialized");
    }`, `export async function executeSemanticSearch(text: string, allIcons: IconData[], topN: number = 10): Promise<IconData[]> {
    await initSemanticSearch();
    if (!extractor || !vectors) {
        throw new Error("Semantic search not initialized");
    }`);

fs.writeFileSync('src/taskpane/components/semantic-search.ts', code);
console.log('semantic-search.ts patched');
