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
let iconNorms: Float32Array | null = null;
const DIMENSIONS = 384;

export interface ScoredIcon {
    icon: IconData;
    score: number;
}

export function cosineSimilarityAt(
    queryVec: Float32Array,
    queryNorm: number,
    allVectors: Float32Array,
    offset: number,
    iconNorm: number
): number {
    if (queryNorm === 0 || iconNorm === 0) return 0;
    let dotProduct = 0;
    for (let i = 0; i < DIMENSIONS; i++) {
        dotProduct += queryVec[i] * allVectors[offset + i];
    }
    return dotProduct / (queryNorm * iconNorm);
}

function computeNorm(vec: Float32Array, offset: number = 0, len: number = vec.length): number {
    let sum = 0;
    for (let i = 0; i < len; i++) {
        const v = vec[offset + i];
        sum += v * v;
    }
    return Math.sqrt(sum);
}

let initPromise: Promise<void> | null = null;

export async function initSemanticSearch() {
    if (extractor && vectors && iconNorms) return; // Already loaded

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

                const loadedVectors = new Float32Array(vecBuffer);
                const count = Math.floor(loadedVectors.length / DIMENSIONS);
                const norms = new Float32Array(count);
                for (let i = 0; i < count; i++) {
                    norms[i] = computeNorm(loadedVectors, i * DIMENSIONS, DIMENSIONS);
                }

                vectors = loadedVectors;
                iconNorms = norms;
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

const QUERY_CACHE_MAX = 64;
const queryVecCache = new Map<string, { vector: Float32Array; norm: number }>();

async function embedCleanQuery(cleanText: string): Promise<{ vector: Float32Array; norm: number }> {
    const cached = queryVecCache.get(cleanText);
    if (cached) {
        // Refresh LRU order
        queryVecCache.delete(cleanText);
        queryVecCache.set(cleanText, cached);
        return cached;
    }
    const output = await extractor(cleanText, { pooling: "mean", normalize: true });
    const vector = new Float32Array(output.data);
    const norm = computeNorm(vector, 0, DIMENSIONS);
    const entry = { vector, norm };
    if (queryVecCache.size >= QUERY_CACHE_MAX) {
        const oldestKey = queryVecCache.keys().next().value;
        if (oldestKey !== undefined) queryVecCache.delete(oldestKey);
    }
    queryVecCache.set(cleanText, entry);
    return entry;
}

/**
 * Score icons against one or more weighted text segments (e.g. 0.65 * Heading + 0.35 * Body)
 * by blending their embeddings into a single normalized query vector before scanning allIcons.
 */
export async function executeWeightedSemanticSearch(
    segments: { text: string; weight: number }[],
    allIcons: IconData[],
    topN: number = 100,
    minScore: number = 0.16,
    relativeFactor: number = 0.32,
    filterFn?: (icon: IconData) => boolean
): Promise<ScoredIcon[]> {
    await initSemanticSearch();
    if (!extractor || !vectors || !iconNorms) {
        throw new Error("Semantic search not initialized");
    }

    const blended = new Float32Array(DIMENSIONS);
    let hasValidSegment = false;

    for (const seg of segments) {
        if (!seg.text || seg.weight <= 0) continue;
        const clean = seg.text
            .split(/\s+/)
            .filter((w) => !isGibberishWord(w))
            .join(" ")
            .trim();
        if (!clean) continue;
        const { vector } = await embedCleanQuery(clean);
        for (let k = 0; k < DIMENSIONS; k++) {
            blended[k] += vector[k] * seg.weight;
        }
        hasValidSegment = true;
    }

    if (!hasValidSegment) return [];

    const queryNorm = computeNorm(blended, 0, DIMENSIONS);
    if (queryNorm === 0) return [];

    const maxCount = Math.min(allIcons.length, iconNorms.length);
    const results: ScoredIcon[] = [];
    for (let i = 0; i < maxCount; i++) {
        const icon = allIcons[i];
        if (filterFn && !filterFn(icon)) continue;
        const score = cosineSimilarityAt(blended, queryNorm, vectors, i * DIMENSIONS, iconNorms[i]);
        if (score >= minScore) {
            results.push({ icon, score });
        }
    }

    results.sort((a, b) => b.score - a.score);
    if (results.length === 0) return [];

    const dynamicCutoff = Math.max(minScore, results[0].score * relativeFactor);
    return results.filter((r) => r.score >= dynamicCutoff).slice(0, topN);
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
    relativeFactor: number = 0.45,
    filterFn?: (icon: IconData) => boolean
): Promise<ScoredIcon[]> {
    if (!text || text.trim() === "") return [];
    return executeWeightedSemanticSearch([{ text, weight: 1.0 }], allIcons, topN, minScore, relativeFactor, filterFn);
}

export async function executeSemanticSearch(text: string, allIcons: IconData[], topN: number = 10): Promise<IconData[]> {
    const scored = await executeScoredSemanticSearch(text, allIcons, topN, 0.22);
    return scored.map(r => r.icon);
}
