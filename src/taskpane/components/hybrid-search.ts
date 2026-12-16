import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import SYNONYM_CLUSTERS from "../synonyms.json";
import { IconData } from "./types";
import { ScoredIcon, isGibberishWord } from "./semantic-search";
import { passesSourceFilter } from "../utils/iconFilter";

export type MatchTier = "identity" | "tag" | "related";

export interface KeywordMatch {
    icon: IconData;
    score: number;
    isDirectMatch: boolean;
    matchTier?: MatchTier;
    isLabelSynonym?: boolean;
}

// Conversational & prepositional stop-words stripped from multi-word manual search queries
// so phrases like "bill of materials", "return on investment", or "icon for supplier risk"
// don't fail strict Pass-1 AND matching.
const MANUAL_QUERY_STOP_WORDS = new Set([
    "a", "an", "and", "at", "by", "for", "from", "in", "into",
    "of", "on", "or", "the", "to", "with", "icon", "icons",
]);

// Multi-word enterprise phrase -> canonical acronym bridge for synonym expansion & semantic queries
const PHRASE_ACRONYM_BRIDGES: [RegExp, string][] = [
    [/\bartificial intelligence\b/g, "ai"],
    [/\bpurchase orders?\b/g, "purchase order po"],
    [/\bprocure[\s-]+to[\s-]+pay\b/g, "procure pay p2p"],
    [/\bsource[\s-]+to[\s-]+pay\b/g, "source pay s2p"],
    [/\brequests? for quot(?:e|ation)s?\b/g, "quotation sourcing rfq"],
    [/\brequests? for proposals?\b/g, "proposal sourcing rfp"],
    [/\bcontract lifecycle(?: management)?\b/g, "contract lifecycle clm"],
    [/\baccounts? payable\b/g, "accounts payable ap invoice"],
    [/\baccounts? receivable\b/g, "accounts receivable ar"],
    [/\bbills? of materials?\b/g, "bill materials bom components"],
    [/\breturn on investments?\b/g, "return investment roi"],
    [/\btotal cost of ownership\b/g, "cost ownership tco savings"],
    [/\bsupplier relationship(?: management)?\b/g, "supplier relationship srm"],
    [/\bsupply chain(?: management)?\b/g, "supply chain scm"],
    [/\bwarehouse management\b/g, "warehouse wms"],
    [/\btransportation management\b/g, "transportation freight tms"],
    [/\bknow your (?:customer|vendor|supplier)\b/g, "compliance verification kyc"],
];

// Bare acronym -> natural-language semantic expansion so all-MiniLM-L6-v2 understands domain codes
const SEMANTIC_ACRONYM_EXPANSIONS: Record<string, string> = {
    po: "purchase order procurement requisition shopping cart",
    p2p: "procure to pay purchase order procurement",
    rfq: "request for quotation price quote strategic sourcing tender bidding",
    rfp: "request for proposal strategic sourcing tender",
    rfx: "strategic sourcing tender bidding quotation",
    s2p: "source to pay strategic sourcing procurement",
    clm: "contract lifecycle management legal agreement scroll",
    nda: "non disclosure agreement legal contract confidentiality",
    sla: "service level agreement contract performance",
    ap: "accounts payable invoice billing receipt payment",
    ar: "accounts receivable payment deposit revenue",
    esg: "environmental social governance sustainability eco green carbon",
    csr: "corporate social responsibility sustainability eco community",
    kyc: "know your customer identity verification compliance due diligence",
    srm: "supplier relationship management vendor partnership handshake",
    scm: "supply chain management logistics freight distribution",
    wms: "warehouse management inventory storage fulfillment",
    tms: "transportation management freight shipping truck logistics",
    bom: "bill of materials product components modular assembly structure",
    roi: "return on investment financial growth cost savings profit",
    tco: "total cost of ownership spend optimization cost reduction",
    mro: "maintenance repair operations industrial tools equipment",
    erp: "enterprise resource planning system integration platform database",
    kpi: "key performance indicators analytics metrics dashboard chart",
    bi: "business intelligence analytics dashboard data chart",
};

const NEGATED_OR_MODIFIER_LABEL_RE = /\b(off|slash|disabled)\b|^(letter|number|brand|zodiac)\s/i;
const FAILURE_VARIANT_LABEL_RE = /\b(failed|broken|damaged)\b/i;
const FAILURE_QUERY_TERMS = new Set(["fail", "failed", "failure", "error", "broken", "damaged", "defect", "warning", "alert", "issue"]);
const TRAILING_SIZE_VARIANT_RE = /\s+(lg|md|sm|xs|xl)$/i;
const MODIFIER_QUERY_TERMS = new Set([
    "off", "slash", "disabled", "disable", "no", "mute", "muted", "hide", "hidden",
    "disconnect", "disconnected", "letter", "alphabet", "number", "digit", "brand", "logo", "zodiac",
]);
const SIZE_QUERY_TERMS = new Set(["lg", "md", "sm", "xs", "xl", "large", "medium", "small"]);

function tokenizeWords(text: string): string[] {
    return (text || "")
        .toLowerCase()
        .split(/[\s\-_/]+/)
        .map((w) => w.replace(/[^a-z0-9]/g, ""))
        .filter(Boolean);
}

// Pre-stem synonym clusters once so singular/plural queries ("Document" vs "Documents")
// match and expand identically.
const STEMMED_CLUSTERS: { raw: string[]; stems: Set<string> }[] = SYNONYM_CLUSTERS.map((cluster) => {
    const stems = new Set<string>();
    for (const term of cluster) {
        for (const w of tokenizeWords(term)) {
            stems.add(stemmer(w));
        }
    }
    return { raw: cluster, stems };
});

/**
 * Expand domain acronyms into natural-language phrases before feeding manual search queries
 * into the local MiniLM semantic model.
 */
export function expandQueryForSemantic(rawQuery: string): string {
    const tokens = tokenizeWords(rawQuery).filter((t) => !isGibberishWord(t));
    if (tokens.length === 0) return "";
    const expanded = tokens.map((t) => SEMANTIC_ACRONYM_EXPANSIONS[t] || t);
    return expanded.join(" ");
}

function toArray(val: any): string[] | undefined {
    if (Array.isArray(val)) return val;
    if (typeof val === "string" && val.trim()) return val.split(",").map((s) => s.trim());
    return undefined;
}

function toIconData(res: any): IconData {
    return {
        id: res.id,
        file: res.file,
        label: res.label,
        tags: toArray(res.tags) || [],
        aliases: toArray(res.aliases),
        category: res.category,
        subCategory: res.subCategory,
        businessProcesses: toArray(res.businessProcesses),
        source: res.source,
    };
}

export function normalizeQueryTokens(rawQuery: string): string[] {
    const cleaned = rawQuery
        .toLowerCase()
        .trim()
        .replace(/artificial intelligence/g, "ai");

    const rawTokens = tokenizeWords(cleaned).filter((t) => !isGibberishWord(t));
    if (rawTokens.length <= 1) return rawTokens;

    const meaningful = rawTokens.filter((t) => !MANUAL_QUERY_STOP_WORDS.has(t));
    return meaningful.length > 0 ? meaningful : rawTokens;
}

function extractPhraseBridgeTerms(rawQuery: string): string[] {
    let text = rawQuery.toLowerCase().trim();
    const extra: string[] = [];
    for (const [pattern, replacement] of PHRASE_ACRONYM_BRIDGES) {
        if (pattern.test(text)) {
            extra.push(...tokenizeWords(replacement));
            text = text.replace(pattern, replacement);
        }
    }
    return extra;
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

function hasUnrequestedModifier(labelLow: string, queryTermSet: Set<string>): boolean {
    if (!NEGATED_OR_MODIFIER_LABEL_RE.test(labelLow)) return false;
    for (const qt of queryTermSet) {
        if (MODIFIER_QUERY_TERMS.has(qt)) return false;
    }
    return true;
}

function stemMatchesToken(queryStem: string, targetStem: string): boolean {
    return targetStem === queryStem || (queryStem.length >= 3 && targetStem.startsWith(queryStem));
}

/**
 * Multi-pass keyword search with 3-Tier Field Precision:
 *   Pass 1 (Direct/Stemmed Literal):
 *     - Tier 1A ("identity"): matches primary `label` or `aliases`
 *     - Tier 1B ("tag"): matches `subCategory` or `tags`
 *   Pass 2 (Controlled Synonym & Phrase Acronym Expansion): Tier 2 ("related")
 *   Pass 3 (Multi-word Partial OR): Tier 2 ("related")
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

    const queryTermSet = new Set(searchTerms);
    const requestedSize = searchTerms.some((t) => SIZE_QUERY_TERMS.has(t));
    const phraseBridgeTerms = extractPhraseBridgeTerms(rawQuery);
    const filterFn = customFilter || ((result: any) => passesSourceFilter(result, sourceFilter));
    const fieldBoosts = { label: 6, aliases: 4, subCategory: 2.5, tags: 2 };

    // Pass 1: Strict stemmed/prefix match (no fuzzy noise)
    let directResults: any[] = [];
    let usedFuzzyFallback = false;
    try {
        directResults = miniSearch.search(searchTerms.join(" "), {
            combineWith: "AND",
            boost: fieldBoosts,
            fuzzy: false,
            prefix: (term: string) => term.length >= 3,
            filter: filterFn,
        });
        // Only fall back to fuzzy matching when strict matching finds nothing
        if (directResults.length === 0) {
            directResults = miniSearch.search(searchTerms.join(" "), {
                combineWith: "AND",
                boost: fieldBoosts,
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
        const queryObjects = searchTerms.map((term) => {
            const termStem = stemmer(term);
            let expandedTerms = [term, ...phraseBridgeTerms];

            if (term === "ai") {
                expandedTerms = expandedTerms.concat(["ai", "robot", "bot", "chatbot", "assistant", "automation", "genai"]);
            } else {
                for (const cluster of STEMMED_CLUSTERS) {
                    if (cluster.stems.has(termStem) || cluster.raw.includes(term)) {
                        expandedTerms = expandedTerms.concat(cluster.raw);
                    }
                }
            }
            expandedTerms = Array.from(new Set(expandedTerms));
            return {
                combineWith: "OR",
                queries: expandedTerms,
            };
        });

        // Only run Pass 2 if any term actually expanded
        if (queryObjects.some((q) => q.queries.length > 1)) {
            synonymResults = miniSearch.search({
                combineWith: "AND",
                queries: queryObjects as any,
                boost: { label: 4, aliases: 2.8, subCategory: 1.8, tags: 1.5 },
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
            const partQuery = Array.from(new Set([...searchTerms, ...phraseBridgeTerms])).join(" ");
            partialResults = miniSearch.search(partQuery, {
                combineWith: "OR",
                boost: { label: 4, aliases: 2.5, subCategory: 1.5, tags: 1.5 },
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
    const stemmedQuery = searchTerms.map((t) => stemmer(t));
    const normalizedPhrase = searchTerms.join(" ");

    for (const res of directResults) {
        let normScore = (res.score / maxDirect) * (usedFuzzyFallback ? 0.65 : 1.0);
        const labelLow = (res.label || "").toLowerCase();
        const labelStems = tokenizeWords(labelLow).map((w) => stemmer(w));

        const allInLabel = stemmedQuery.every((qs) => labelStems.some((ls) => stemMatchesToken(qs, ls)));
        if (allInLabel) {
            normScore += 0.55;
            // Exact full-label identity bonus (e.g. "Lock" or "Shopping Cart" ranks #1 ahead of compounds)
            if (labelStems.length === stemmedQuery.length) {
                normScore += 0.75;
            }
        }
        if (normalizedPhrase.length >= 4 && tokenizeWords(labelLow).join(" ").includes(normalizedPhrase)) {
            normScore += 0.35;
        }

        // Alias coverage check for vision-audited alternative names
        const aliases = toArray(res.aliases) || [];
        const allIdentityStems = [...labelStems];
        let hitFullAlias = false;
        for (const al of aliases) {
            const alStems = tokenizeWords(al).map((w) => stemmer(w));
            allIdentityStems.push(...alStems);
            if (!hitFullAlias && stemmedQuery.every((qs) => alStems.some((as) => stemMatchesToken(qs, as)))) {
                hitFullAlias = true;
            }
        }
        if (hitFullAlias) {
            normScore += 0.30;
        }

        // Tie-breaker bonus when businessProcesses aligns with query
        const bps = toArray(res.businessProcesses) || [];
        if (bps.length > 0) {
            const bpStems = bps.flatMap((bp) => tokenizeWords(bp).map((w) => stemmer(w)));
            if (stemmedQuery.some((qs) => bpStems.includes(qs))) {
                normScore += 0.08;
            }
        }

        // Distinguish Tier 1A ("identity": matched in label/aliases) vs Tier 1B ("tag": matched in subCategory/tags)
        const isPrimaryIdentity =
            !usedFuzzyFallback &&
            stemmedQuery.every((qs) => allIdentityStems.some((is) => stemMatchesToken(qs, is)));
        const matchTier: MatchTier = isPrimaryIdentity ? "identity" : "tag";

        // Block prefix-only collisions on 3rd-Party Brand/Letter/Number/Zodiac icons (e.g. "copy" -> "copi*" matching "Brand Github Copilot")
        if (res.source === "external" && /^(brand|letter|number|zodiac)\s/i.test(labelLow)) {
            const rawLabelTokens = new Set(tokenizeWords(labelLow));
            if (!searchTerms.some((st) => rawLabelTokens.has(st))) {
                continue;
            }
        }

        // Demote "... Off" / "Brand ..." / "Letter ..." or unrequested "Failed/Broken" variants
        if (hasUnrequestedModifier(labelLow, queryTermSet)) {
            normScore -= 0.40;
        }
        if (FAILURE_VARIANT_LABEL_RE.test(labelLow) && !searchTerms.some((st) => FAILURE_QUERY_TERMS.has(st))) {
            normScore -= 0.22;
        }
        if (!requestedSize && res.source === "external" && TRAILING_SIZE_VARIANT_RE.test(labelLow)) {
            normScore -= 0.15;
        }

        merged.set(res.file, {
            icon: toIconData(res),
            score: Math.max(0.05, normScore),
            isDirectMatch: true,
            matchTier,
        });
    }

    // Build set of expanded synonym stems so we know if a Pass 2 hit matched the icon's label directly
    const expandedSynStems = new Set<string>();
    for (const term of [...searchTerms, ...phraseBridgeTerms]) {
        const ts = stemmer(term);
        for (const cluster of STEMMED_CLUSTERS) {
            if (cluster.stems.has(ts) || cluster.raw.includes(term)) {
                cluster.stems.forEach((s) => expandedSynStems.add(s));
            }
        }
    }

    for (const res of synonymResults) {
        let synScore = (res.score / maxSyn) * 0.55;
        const labelLow = (res.label || "").toLowerCase();
        const labelStems = tokenizeWords(labelLow).map((w) => stemmer(w));
        const hasMod = hasUnrequestedModifier(labelLow, queryTermSet);
        if (hasMod) synScore -= 0.25;

        const labelHitSyn = !hasMod && labelStems.some((ls) => expandedSynStems.has(ls));
        const existing = merged.get(res.file);
        if (existing) {
            existing.score += Math.max(0, synScore) * 0.15;
        } else if (synScore > 0.05) {
            merged.set(res.file, {
                icon: toIconData(res),
                score: labelHitSyn ? Math.max(synScore, 0.45) : synScore,
                isDirectMatch: false,
                matchTier: "related",
                isLabelSynonym: labelHitSyn,
            });
        }
    }

    for (const res of partialResults) {
        let partScore = (res.score / maxPart) * 0.45;
        const labelLow = (res.label || "").toLowerCase();
        if (hasUnrequestedModifier(labelLow, queryTermSet)) {
            partScore -= 0.20;
        }
        const existing = merged.get(res.file);
        if (existing && !existing.isDirectMatch) {
            existing.score = Math.max(existing.score, partScore);
        } else if (!existing && partScore > 0.05) {
            merged.set(res.file, {
                icon: toIconData(res),
                score: partScore,
                isDirectMatch: false,
                matchTier: "related",
            });
        }
    }

    const sorted = Array.from(merged.values()).sort((a, b) => {
        const tierOrder = (m: KeywordMatch) => (m.matchTier === "identity" ? 2 : m.matchTier === "tag" ? 1 : 0);
        const td = tierOrder(b) - tierOrder(a);
        if (td !== 0) return td;
        return b.score - a.score;
    });

    // Deduplicate identical label+tag signatures (and collapse External Lg/Md/Sm size duplicates when unrequested)
    const seenSig = new Set<string>();
    const deduped: KeywordMatch[] = [];
    for (const item of sorted) {
        const rawLabel = item.icon.label || "";
        const normLabel =
            !requestedSize && item.icon.source === "external"
                ? rawLabel.replace(TRAILING_SIZE_VARIANT_RE, "").trim().toLowerCase()
                : rawLabel.toLowerCase();
        const sig =
            item.icon.source === "external" && !requestedSize && TRAILING_SIZE_VARIANT_RE.test(rawLabel)
                ? `extsize::${normLabel}`
                : `${normLabel}||${(item.icon.tags || []).join(",")}`;

        if (!seenSig.has(sig)) {
            seenSig.add(sig);
            if (item.icon.source === "external" && !requestedSize) {
                seenSig.add(`extsize::${normLabel}`);
            }
            deduped.push(item);
        }
    }
    return deduped;
}

/**
 * Fuse keyword matches and semantic matches across three strict relevance tiers:
 *   Tier 1A (Primary Identity — label/aliases): +2.4 floor
 *   Tier 1B (Direct Taxonomy/Tag — subCategory/tags): +1.6 floor
 *   Tier 2  (Closest Related — synonyms, partial multi-word, semantic neighbors): 0.0 - 1.3
 */
export function mergeHybridResults(
    keywordMatches: KeywordMatch[],
    semanticMatches: ScoredIcon[],
    sourceFilter: string = "both"
): IconData[] {
    const fused = new Map<string, { icon: IconData; totalScore: number }>();

    // Determine top external semantic score so weak 3rd-party semantic noise is strictly filtered out
    const extSemScores = semanticMatches.filter((s) => s.icon.source === "external").map((s) => s.score);
    const topExtSem = extSemScores.length > 0 ? Math.max(...extSemScores) : 0;
    const extSemFloor = Math.max(0.42, topExtSem * 0.78);

    for (const kw of keywordMatches) {
        if (!passesSourceFilter(kw.icon, sourceFilter)) continue;
        const isExt = kw.icon.source === "external";
        // For 3rd-party icons, allow direct matches OR tight synonyms matching the icon's label (e.g. "idea" -> "Bulb")
        if (isExt && !kw.isDirectMatch && !kw.isLabelSynonym) continue;

        const gepBoost = !isExt ? 0.05 : 0;
        let tierFloor = 0;
        if (kw.isDirectMatch) {
            tierFloor = kw.matchTier === "tag" ? 1.6 : 2.4;
        }
        const totalScore = tierFloor + kw.score + gepBoost;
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
            existing.totalScore += sem.score * 0.65;
        } else {
            // For 3rd-party icons, only add high-confidence relevant semantic matches (and skip negated "... Off" noise)
            if (isExt) {
                if (sem.score < extSemFloor) continue;
                if (NEGATED_OR_MODIFIER_LABEL_RE.test(sem.icon.label || "")) continue;
            }
            // Tier 2 (Closest Related via semantic similarity)
            fused.set(sem.icon.file, {
                icon: sem.icon,
                totalScore: sem.score * 0.90 + gepBoost,
            });
        }
    }

    return Array.from(fused.values())
        .sort((a, b) => b.totalScore - a.totalScore)
        .map((entry) => entry.icon);
}
