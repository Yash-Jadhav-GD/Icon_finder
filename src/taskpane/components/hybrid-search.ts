import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import SYNONYM_CLUSTERS from "../synonyms.json";
import { IconData } from "./types";
import { ScoredIcon, isGibberishWord } from "./semantic-search";
import { passesSourceFilter } from "../utils/iconFilter";

export interface KeywordMatch {
    icon: IconData;
    score: number;
    isDirectMatch: boolean;
    isLabelSynonym?: boolean;
}

// Pre-stem synonym clusters once so singular/plural queries ("Document" vs "Documents")
// match and expand identically.
const STEMMED_CLUSTERS: { raw: string[]; stems: Set<string> }[] = SYNONYM_CLUSTERS.map(cluster => ({
    raw: cluster,
    stems: new Set(cluster.map(term => stemmer(term.toLowerCase()))),
}));

function toIconData(res: any): IconData {
    return {
        id: res.id,
        file: res.file,
        label: res.label,
        tags: res.tags,
        aliases: res.aliases,
        source: res.source,
    };
}

function normalizeQueryTokens(rawQuery: string): string[] {
    const cleaned = rawQuery
        .toLowerCase()
        .trim()
        .replace(/artificial intelligence/g, "ai")
        .replace(/[^a-z0-9\s-]/g, " ");
    return cleaned
        .split(/\s+/)
        .filter(t => t.length > 0 && !isGibberishWord(t));
}

function maxScore(results: any[]): number {
    let m = 1;
    if (results.length === 0) return m;
    m = results[0].score;
    for (let i = 1; i < results.length; i++) {
        if (results[i].score > m) m = results[i].score;
    }
    return m || 1;
}

/**
 * Two-pass keyword search:
 *   Pass 1 (Direct/Stemmed Literal): exact/stemmed user terms with high precision.
 *   Pass 2 (Controlled Synonym Expansion): tight synonym clusters with a 0.40x penalty,
 *   ensuring synonym matches never outrank icons literally matching the user's query.
 */
export function executeHybridKeywordSearch(
    rawQuery: string,
    miniSearch: MiniSearch | null,
    sourceFilter: string = "both",
    customFilter?: (result: any) => boolean
): KeywordMatch[] {
    if (!miniSearch) return [];
    const searchTerms = normalizeQueryTokens(rawQuery);
    if (searchTerms.length === 0) return [];

    const filterFn = customFilter || ((result: any) => passesSourceFilter(result, sourceFilter));

    // Pass 1: Strict stemmed/prefix match (no fuzzy noise)
    let directResults: any[] = [];
    let usedFuzzyFallback = false;
    try {
        directResults = miniSearch.search(searchTerms.join(" "), {
            combineWith: "AND",
            boost: { label: 6, aliases: 3.5, subCategory: 2.5, tags: 2 },
            fuzzy: false,
            prefix: (term: string) => term.length >= 3,
            filter: filterFn,
        });
        // Only fall back to fuzzy matching when strict matching finds nothing
        if (directResults.length === 0) {
            directResults = miniSearch.search(searchTerms.join(" "), {
                combineWith: "AND",
                boost: { label: 6, aliases: 3.5, subCategory: 2.5, tags: 2 },
                fuzzy: (term: string) => (term.length >= 6 ? 0.15 : false),
                prefix: (term: string) => term.length >= 3,
                filter: filterFn,
            });
            usedFuzzyFallback = directResults.length > 0;
        }
    } catch {
        directResults = [];
    }

    // Pass 2: Controlled synonym expansion using stemmed terms (so "document" == "documents")
    let synonymResults: any[] = [];
    try {
        const queryObjects = searchTerms.map(term => {
            const termStem = stemmer(term);
            let expandedTerms = [term];

            if (term === "ai") {
                expandedTerms = ["ai", "robot", "bot", "chatbot", "assistant", "automation"];
            } else {
                for (const cluster of STEMMED_CLUSTERS) {
                    if (cluster.stems.has(termStem) || cluster.raw.includes(term)) {
                        expandedTerms = Array.from(new Set(expandedTerms.concat(cluster.raw)));
                    }
                }
            }
            return {
                combineWith: "OR",
                queries: expandedTerms,
            };
        });

        // Only run Pass 2 if any term actually expanded
        if (queryObjects.some(q => q.queries.length > 1)) {
            synonymResults = miniSearch.search({
                combineWith: "AND",
                queries: queryObjects as any,
                boost: { label: 4, aliases: 2.5, tags: 1.5 },
                fuzzy: false,
                prefix: (term: string) => term.length >= 4,
                filter: filterFn,
            });
        }
    } catch {
        synonymResults = [];
    }

    // Pass 3: For multi-word queries, include partial OR matches in Tier 2 ("closest")
    let partialResults: any[] = [];
    if (searchTerms.length >= 2) {
        try {
            partialResults = miniSearch.search(searchTerms.join(" "), {
                combineWith: "OR",
                boost: { label: 4, aliases: 2.5, tags: 1.5 },
                fuzzy: false,
                prefix: (term: string) => term.length >= 3,
                filter: filterFn,
            });
        } catch {
            partialResults = [];
        }
    }

    const maxDirect = maxScore(directResults);
    const maxSyn = maxScore(synonymResults);
    const maxPart = maxScore(partialResults);

    const merged = new Map<string, KeywordMatch>();
    const stemmedQuery = searchTerms.map(t => stemmer(t));

    const normalizedPhrase = searchTerms.join(" ");
    for (const res of directResults) {
        let normScore = (res.score / maxDirect) * (usedFuzzyFallback ? 0.65 : 1.0);
        const labelLow = (res.label || "").toLowerCase();
        const labelStems = labelLow
            .split(/\s+/)
            .map((w: string) => stemmer(w));
        const allInLabel = stemmedQuery.every(qs => labelStems.some((ls: string) => ls === qs || ls.startsWith(qs)));
        if (allInLabel) {
            normScore += 0.55;
        }
        if (normalizedPhrase.length >= 4 && labelLow.includes(normalizedPhrase)) {
            normScore += 0.35;
        }
        merged.set(res.file, {
            icon: toIconData(res),
            score: normScore,
            isDirectMatch: true,
        });
    }

    // Build set of expanded synonym stems so we know if a Pass 2 hit matched the icon's label directly
    const expandedSynStems = new Set<string>();
    for (const term of searchTerms) {
        const ts = stemmer(term);
        for (const cluster of STEMMED_CLUSTERS) {
            if (cluster.stems.has(ts) || cluster.raw.includes(term)) {
                cluster.stems.forEach(s => expandedSynStems.add(s));
            }
        }
    }

    for (const res of synonymResults) {
        const synScore = (res.score / maxSyn) * 0.55;
        const labelStems = (res.label || "")
            .toLowerCase()
            .split(/\s+/)
            .map((w: string) => stemmer(w));
        const labelHitSyn = labelStems.some((ls: string) => expandedSynStems.has(ls));
        const existing = merged.get(res.file);
        if (existing) {
            existing.score += synScore * 0.15;
        } else {
            merged.set(res.file, {
                icon: toIconData(res),
                score: labelHitSyn ? Math.max(synScore, 0.45) : synScore,
                isDirectMatch: false,
                isLabelSynonym: labelHitSyn,
            });
        }
    }

    for (const res of partialResults) {
        const partScore = (res.score / maxPart) * 0.45;
        const existing = merged.get(res.file);
        if (existing && !existing.isDirectMatch) {
            existing.score = Math.max(existing.score, partScore);
        } else if (!existing) {
            merged.set(res.file, {
                icon: toIconData(res),
                score: partScore,
                isDirectMatch: false,
            });
        }
    }

    const sorted = Array.from(merged.values()).sort((a, b) => b.score - a.score);

    // Deduplicate identical label+tag signatures while keeping highest-scoring icon
    const seenSig = new Set<string>();
    const deduped: KeywordMatch[] = [];
    for (const item of sorted) {
        const sig = `${item.icon.label}||${(item.icon.tags || []).join(",")}`;
        if (!seenSig.has(sig)) {
            seenSig.add(sig);
            deduped.push(item);
        }
    }
    return deduped;
}

/**
 * Fuse keyword matches and semantic matches in two strict relevance tiers:
 *   Tier 1 (Most Relevant): Direct literal/stemmed keyword matches (+ semantic boost).
 *   Tier 2 (Closest Related): Synonym, partial multi-word, and semantic neighbors,
 *   seamlessly placed immediately after Tier 1 in the same grid.
 */
export function mergeHybridResults(
    keywordMatches: KeywordMatch[],
    semanticMatches: ScoredIcon[],
    sourceFilter: string = "both"
): IconData[] {
    const fused = new Map<string, { icon: IconData; totalScore: number }>();

    // Determine top external semantic score so weak 3rd-party semantic noise is strictly filtered out
    const extSemScores = semanticMatches.filter(s => s.icon.source === "external").map(s => s.score);
    const topExtSem = extSemScores.length > 0 ? Math.max(...extSemScores) : 0;
    const extSemFloor = Math.max(0.36, topExtSem * 0.72);

    for (const kw of keywordMatches) {
        if (!passesSourceFilter(kw.icon, sourceFilter)) continue;
        const isExt = kw.icon.source === "external";
        // For 3rd-party icons, allow direct matches OR tight synonyms matching the icon's label (e.g. "idea" -> "Bulb")
        if (isExt && !kw.isDirectMatch && !kw.isLabelSynonym) continue;

        const gepBoost = !isExt ? 0.05 : 0;
        // Tier 1 (Most Relevant) gets +2.0 floor so it always precedes Tier 2 (Closest)
        const totalScore = kw.isDirectMatch ? 2.0 + kw.score + gepBoost : kw.score + gepBoost;
        fused.set(kw.icon.file, {
            icon: kw.icon,
            totalScore,
        });
    }

    for (const sem of semanticMatches) {
        if (!passesSourceFilter(sem.icon, sourceFilter)) continue;
        const isExt = sem.icon.source === "external";
        const gepBoost = !isExt ? 0.05 : 0;
        const existing = fused.get(sem.icon.file);
        if (existing) {
            existing.totalScore += sem.score * 0.75;
        } else {
            // For 3rd-party icons, only add high-confidence relevant semantic matches
            if (isExt && sem.score < extSemFloor) continue;
            // Tier 2 (Closest Related via semantic similarity)
            fused.set(sem.icon.file, {
                icon: sem.icon,
                totalScore: sem.score * 0.90 + gepBoost,
            });
        }
    }

    return Array.from(fused.values())
        .sort((a, b) => b.totalScore - a.totalScore)
        .map(entry => entry.icon);
}
