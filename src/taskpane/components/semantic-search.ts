import { pipeline, env } from '@xenova/transformers';
import { IconData } from './types';

// Strict local-only setup for privacy/offline execution
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = './assets/models'; // Need to bundle model here
// Also tell transformers.js where to find the wasm files
env.backends.onnx.wasm.wasmPaths = './assets/';

let extractor: any = null;
let vectors: Float32Array | null = null;
const DIMENSIONS = 384;

export interface ScoredIcon {
    icon: IconData;
    score: number;
}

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

let initPromise: Promise<void> | null = null;

export async function initSemanticSearch() {
    if (extractor && vectors) return; // Already loaded

    if (!initPromise) {
        initPromise = (async () => {
            try {
                const fetchVec = fetch('assets/icon-vectors.bin').then(r => {
                    if (!r.ok) throw new Error("Failed to load icon vectors");
                    return r.arrayBuffer();
                });

                // Parallelize fetching vectors and loading model
                const [vecBuffer, ext] = await Promise.all([
                    fetchVec,
                    pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
                        quantized: true,
                    })
                ]);

                vectors = new Float32Array(vecBuffer);
                extractor = ext;
            } catch (e) {
                console.error("Failed to initialize semantic search:", e);
                initPromise = null;
                throw e;
            }
        })();
    }
    return initPromise;
}

export function isGibberishWord(word: string): boolean {
    if (word.length < 3) return false;
    if (word.length > 4 && !/[aeiouy]/i.test(word)) return true;
    if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(word)) return true;
    if (/([a-z])\1{3,}/i.test(word)) return true;
    if (/(asdf|qwer|zxcv|hjkl|qaz|wsx|edc|rfv|tgb|yhn)/i.test(word)) return true;
    const vowels = word.match(/[aeiouy]/gi);
    const vowelCount = vowels ? vowels.length : 0;
    if (word.length > 8 && vowelCount / word.length < 0.2) return true;
    return false;
}

/**
 * Execute semantic search and return scored matches filtered by minimum
 * cosine similarity so low-relevance tail icons do not pollute results.
 */
export async function executeScoredSemanticSearch(
    text: string,
    allIcons: IconData[],
    topN: number = 50,
    minScore: number = 0.28,
    relativeFactor: number = 0.45
): Promise<ScoredIcon[]> {
    await initSemanticSearch();
    if (!extractor || !vectors) {
        throw new Error("Semantic search not initialized");
    }

    if (!text || text.trim() === '') return [];

    // Filter out gibberish words from the query
    const cleanText = text.split(/\s+/).filter(w => !isGibberishWord(w)).join(' ').trim();
    if (cleanText === '') return [];

    const output = await extractor(cleanText, { pooling: 'mean', normalize: true });
    const queryVector = new Float32Array(output.data);

    const results: ScoredIcon[] = [];
    for (let i = 0; i < allIcons.length; i++) {
        const iconVector = vectors.subarray(i * DIMENSIONS, (i + 1) * DIMENSIONS);
        const score = cosineSimilarity(queryVector, iconVector);
        if (score >= minScore) {
            results.push({ icon: allIcons[i], score });
        }
    }

    results.sort((a, b) => b.score - a.score);
    if (results.length === 0) return [];

    // Dynamic relative cutoff keeps closest related matches while filtering low-similarity noise
    const dynamicCutoff = Math.max(minScore, results[0].score * relativeFactor);
    return results.filter(r => r.score >= dynamicCutoff).slice(0, topN);
}

export async function executeSemanticSearch(text: string, allIcons: IconData[], topN: number = 10): Promise<IconData[]> {
    const scored = await executeScoredSemanticSearch(text, allIcons, topN, 0.22);
    return scored.map(r => r.icon);
}
