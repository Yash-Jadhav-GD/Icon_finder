import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import { IconData, ShapeData, SuggestionState } from "./types";
import { executeWeightedSemanticSearch, isGibberishWord, ScoredIcon } from "./semantic-search";

export const SLIDE_STOP_WORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "both", "but", "by",
    "can", "could", "did", "do", "does", "done", "each", "end", "even", "every",
    "for", "from", "get", "got", "had", "has", "have", "having", "how", "if", "in",
    "into", "is", "it", "its", "just", "keep", "less", "let", "like", "make", "many",
    "may", "might", "more", "most", "much", "must", "need", "new", "next", "non",
    "not", "now", "of", "off", "on", "once", "one", "only", "onto", "or", "other",
    "our", "out", "over", "own", "per", "pre", "pro", "real", "same", "see", "set",
    "shall", "should", "since", "so", "some", "such", "than", "that", "the", "their",
    "them", "then", "there", "these", "they", "this", "those", "through", "throughout",
    "thus", "to", "too", "toward", "towards", "two", "three", "under", "until", "up",
    "upon", "use", "used", "using", "very", "via", "was", "way", "we", "well", "were",
    "what", "when", "where", "which", "while", "who", "whom", "why", "will", "with",
    "within", "without", "would", "year", "years", "yet", "you", "your",
    // Slide boilerplate verbs/adjectives that dilute icon matching
    "across", "driven", "based", "enable", "enabling", "enabled", "ensure", "ensuring",
    "key", "high", "low", "full", "fully", "end-to-end", "real-time", "day-to-day",
    "best", "better", "level", "levels", "total", "overall", "various", "multiple",
]);

const SHORT_DOMAIN_ALLOWLIST = new Set(["ai", "po", "hr", "it", "qr", "ui", "ux", "ev", "id", "pr"]);

const ENTERPRISE_CONCEPT_RULES: { pattern: RegExp; concepts: string[] }[] = [
    { pattern: /\b(tail spend|cost reduction|reduce spend|cost optimization|value leakage|savings)\b/i, concepts: ["savings", "cost", "dollar", "budget", "chart"] },
    { pattern: /\b(spend|capex|opex|budget|pricing)\b/i, concepts: ["dollar", "currency", "finance", "expense"] },
    { pattern: /\b(indirect|catalog|requisition|e-procurement|purchase order|\bpo\b|buying)\b/i, concepts: ["shopping", "cart", "procurement", "order", "checklist"] },
    { pattern: /\b(sourcing|rfx|rfq|rfp|tender|bidding|auction|vendor selection)\b/i, concepts: ["procurement", "partnership", "target", "search", "supplier"] },
    { pattern: /\b(supplier|vendor|onboarding|third-party|partner)\b/i, concepts: ["partnership", "handshake", "user", "verified"] },
    { pattern: /\b(kyc|due diligence|risk monitoring|compliance|governance|audit|regulatory)\b/i, concepts: ["shield", "verified", "security", "alert", "checklist"] },
    { pattern: /\b(contract|clm|lifecycle|clause|clauses|obligation|obligations|nda|sla|legal)\b/i, concepts: ["contract", "document", "scroll", "edit", "signature"] },
    { pattern: /\b(accounts payable|invoice|invoicing|3-way|matching|billing|payable|receivable)\b/i, concepts: ["invoice", "receipt", "financial", "document", "check"] },
    { pattern: /\b(esg|sustainability|carbon|emissions|net-zero|decarbonization|renewable|circular)\b/i, concepts: ["sustainability", "leaf", "earth", "eco", "green"] },
    { pattern: /\b(logistics|freight|shipment|shipping|supply chain|fleet|warehouse|inventory|fulfillment)\b/i, concepts: ["shipping", "freight", "truck", "warehouse", "box"] },
    { pattern: /\b(ai-driven|artificial intelligence|agent|agents|orchestration|copilot|genai|llm|automation|automated)\b/i, concepts: ["ai", "robot", "automation", "bot", "workflow"] },
    { pattern: /\b(analytics|visibility|insights|dashboard|kpi|kpis|forecasting|reporting|scoring)\b/i, concepts: ["analytics", "chart", "dashboard", "report", "search"] },
];

const NOVELTY_SUBCATS = new Set(["food & beverage", "sports & recreation"]);
const NOVELTY_LABEL_RE = /\b(cheese|dairy|burger|pizza|candy|cake|ice cream|beer|wine|cocktail|coffee|tea|apple|banana|carrot|fish|chicken|badminton|shuttlecock|ping pong|table tennis|football|basketball|baseball|golf|chess|tic tac toe|dice|casino|poker|controller|gamepad)\b/i;
const TECH_CODE_RE = /\b(code|coding|software|developer|programming|script|source code|git|api|json|html|css|sql|terminal)\b/i;

export interface ParsedSlideText {
    raw: string;
    displayText: string;
    heading: string;
    cleanedFull: string;
    salientTokens: string[];
    bridgedConcepts: string[];
    hasCodingContext: boolean;
}

function cleanLineToWords(text: string): string[] {
    const normalized = text
        .toLowerCase()
        .replace(/artificial intelligence/g, "ai")
        .replace(/\bend[\s-]+to[\s-]+end\b/g, " ")
        .replace(/\breal[\s-]+time\b/g, " ")
        .replace(/\b\d+[\s-]*way\b/g, " ")
        .replace(/\b\d+(?:\.\d+)?%?\b/g, " ")
        .replace(/[^a-z0-9\s-]/g, " ");

    const out: string[] = [];
    const seen = new Set<string>();
    for (const rawWord of normalized.split(/\s+/)) {
        const w = rawWord.replace(/^-+|-+$/g, "");
        if (!w) continue;
        if (SLIDE_STOP_WORDS.has(w)) continue;
        if (w.length < 3 && !SHORT_DOMAIN_ALLOWLIST.has(w)) continue;
        if (isGibberishWord(w)) continue;
        if (!seen.has(w)) {
            seen.add(w);
            out.push(w);
        }
    }
    return out;
}

export function parseSlideShapeText(rawText: string): ParsedSlideText {
    const raw = (rawText || "").trim();
    const lines = raw
        .split(/\r?\n+/)
        .map((ln) => ln.replace(/^[\s•·▪▸►\-*–—0-9.)]+/, "").trim())
        .filter((ln) => ln.length > 0);

    const flatDisplay = lines.join(" ").trim();
    const displayText = flatDisplay.substring(0, 60) + (flatDisplay.length > 60 ? "..." : "");
    if (lines.length === 0) {
        return {
            raw,
            displayText: "",
            heading: "",
            cleanedFull: "",
            salientTokens: [],
            bridgedConcepts: [],
            hasCodingContext: false,
        };
    }

    const headingLine = lines[0];
    const headingWords = cleanLineToWords(headingLine);
    const allWords = cleanLineToWords(flatDisplay);

    const bridgedSet = new Set<string>();
    for (const rule of ENTERPRISE_CONCEPT_RULES) {
        if (rule.pattern.test(flatDisplay)) {
            for (const c of rule.concepts) bridgedSet.add(c);
        }
    }

    return {
        raw,
        displayText,
        heading: headingWords.join(" "),
        cleanedFull: allWords.join(" "),
        salientTokens: allWords,
        bridgedConcepts: Array.from(bridgedSet),
        hasCodingContext: TECH_CODE_RE.test(flatDisplay),
    };
}

function isNoveltyIcon(icon: IconData, salientSet: Set<string>): boolean {
    const subLow = (icon.subCategory || "").toLowerCase();
    const labelLow = (icon.label || "").toLowerCase();
    const hitNovelty = NOVELTY_SUBCATS.has(subLow) || NOVELTY_LABEL_RE.test(labelLow);
    if (!hitNovelty) return false;
    // Allow novelty icon ONLY if one of its literal words actually appeared in the slide text
    const labelWords = labelLow.split(/\s+/).filter((w) => w.length >= 3);
    return !labelWords.some((lw) => salientSet.has(lw));
}

function isSourceCodeFalseMatch(icon: IconData, parsed: ParsedSlideText): boolean {
    if (parsed.hasCodingContext) return false;
    const labelLow = (icon.label || "").toLowerCase();
    return /\b(source code|code file|code document|binary code|html|css|sql)\b/.test(labelLow);
}

/**
 * Score GEP Minimal icons for a single parsed PowerPoint shape using:
 *   1. Heading-weighted semantic embedding (0.65 * Heading+Concepts + 0.35 * Full+Concepts)
 *   2. Salient token & enterprise-concept MiniSearch coverage (with stop-words removed)
 *   3. Corporate novelty & source-code collision guards
 */
export async function scoreShapeIcons(
    parsed: ParsedSlideText,
    allIcons: IconData[],
    miniSearch: MiniSearch | null,
    semanticReady: boolean
): Promise<IconData[]> {
    if (parsed.salientTokens.length === 0 && parsed.bridgedConcepts.length === 0) {
        return [];
    }

    const isGep = (ic: IconData) => !ic.source || ic.source !== "external";
    const salientSet = new Set(parsed.salientTokens);
    const salientStems = new Set(parsed.salientTokens.map((t) => stemmer(t)));
    const headingStems = new Set(parsed.heading.split(/\s+/).filter(Boolean).map((t) => stemmer(t)));

    // 1. Salient keyword search (OR across salient tokens + bridged concepts, weighted by coverage)
    const kwScores = new Map<string, { icon: IconData; score: number }>();
    if (miniSearch) {
        const queryTokens = Array.from(new Set([...parsed.salientTokens, ...parsed.bridgedConcepts])).filter(
            (t) => !(t === "sourcing" && !parsed.hasCodingContext)
        );
        if (queryTokens.length > 0) {
            try {
                const rawRes = miniSearch.search(queryTokens.join(" "), {
                    combineWith: "OR",
                    boost: { label: 6, aliases: 3.5, subCategory: 2.5, tags: 2 },
                    fuzzy: false,
                    prefix: (term: string) => term.length >= 4,
                    filter: (r: any) => !r.source || r.source !== "external",
                });
                let maxKw = 1;
                for (const r of rawRes) if (r.score > maxKw) maxKw = r.score;

                for (const r of rawRes) {
                    const icon: IconData = {
                        id: r.id,
                        file: r.file,
                        label: r.label,
                        tags: r.tags,
                        aliases: r.aliases,
                        category: r.category,
                        subCategory: r.subCategory,
                        source: r.source,
                    };
                    if (isSourceCodeFalseMatch(icon, parsed)) continue;

                    const labelWords = (icon.label || "").toLowerCase().split(/\s+/).filter(Boolean);
                    const labelStems = labelWords.map((w) => stemmer(w));
                    const headingHits = labelStems.filter((ls) => headingStems.has(ls)).length;
                    const salientHits = labelStems.filter((ls) => salientStems.has(ls)).length;

                    let s = (r.score / maxKw) * 0.75 + headingHits * 0.28 + salientHits * 0.14;
                    if (isNoveltyIcon(icon, salientSet)) s -= 0.35;
                    if (s > 0.05) {
                        kwScores.set(icon.file, { icon, score: s });
                    }
                }
            } catch {
                // Ignore keyword error and rely on semantic
            }
        }
    }

    // 2. Heading-weighted semantic search
    let semMatches: ScoredIcon[] = [];
    if (semanticReady) {
        const conceptSuffix = parsed.bridgedConcepts.slice(0, 6).join(" ");
        const primarySeg = `${parsed.heading} ${conceptSuffix}`.trim();
        const fullSeg = `${parsed.cleanedFull} ${conceptSuffix}`.trim();
        const segments =
            parsed.heading && parsed.heading !== parsed.cleanedFull
                ? [
                      { text: primarySeg, weight: 0.65 },
                      { text: fullSeg, weight: 0.35 },
                  ]
                : [{ text: fullSeg || primarySeg, weight: 1.0 }];

        semMatches = await executeWeightedSemanticSearch(segments, allIcons, 120, 0.16, 0.32, isGep);
    }

    // 3. Fuse scores & apply corporate guards
    const fused = new Map<string, { icon: IconData; total: number }>();
    for (const [file, kw] of kwScores.entries()) {
        fused.set(file, { icon: kw.icon, total: kw.score });
    }

    for (const sem of semMatches) {
        if (isSourceCodeFalseMatch(sem.icon, parsed)) continue;
        let semScore = sem.score * 1.15;
        if (isNoveltyIcon(sem.icon, salientSet)) {
            semScore -= 0.25;
        }
        const existing = fused.get(sem.icon.file);
        if (existing) {
            existing.total += Math.max(0, semScore);
        } else if (semScore >= 0.16) {
            fused.set(sem.icon.file, { icon: sem.icon, total: semScore });
        }
    }

    // Deduplicate identical label+tag signatures while keeping highest total score
    const sorted = Array.from(fused.values()).sort((a, b) => b.total - a.total);
    const seenSig = new Set<string>();
    const out: IconData[] = [];
    for (const entry of sorted) {
        const sig = `${entry.icon.label}||${(entry.icon.tags || []).slice(0, 5).join(",")}`;
        if (!seenSig.has(sig)) {
            seenSig.add(sig);
            out.push(entry.icon);
            if (out.length >= 100) break;
        }
    }
    return out;
}

/**
 * Ensure multi-shape selections on the same slide receive distinct default `selectedIcon`
 * choices when top candidates overlap across cards.
 */
export function assignDiverseDefaults(suggestions: SuggestionState[]): SuggestionState[] {
    const claimedFiles = new Set<string>();
    return suggestions.map((sugg) => {
        if (sugg.topIcons.length === 0) return sugg;
        const distinctPick = sugg.topIcons.find((ic) => !claimedFiles.has(ic.file)) || sugg.topIcons[0];
        claimedFiles.add(distinctPick.file);
        return {
            ...sugg,
            selectedIcon: distinctPick,
        };
    });
}

export async function recommendIconsForShapes(
    shapes: ShapeData[],
    allIcons: IconData[],
    miniSearch: MiniSearch | null,
    semanticReady: boolean
): Promise<SuggestionState[]> {
    const rawSuggestions: SuggestionState[] = [];

    for (const shape of shapes) {
        const parsed = parseSlideShapeText(shape?.text || "");
        if (!parsed.displayText) continue;

        const matchedIcons = await scoreShapeIcons(parsed, allIcons, miniSearch, semanticReady);
        rawSuggestions.push({
            shapeId: shape.shapeId,
            text: parsed.displayText,
            topIcons: matchedIcons.slice(0, 10),
            selectedIcon: matchedIcons.length > 0 ? matchedIcons[0] : null,
            allMatchedIcons: matchedIcons,
            pageIndex: 0,
        });
    }

    return assignDiverseDefaults(rawSuggestions);
}
