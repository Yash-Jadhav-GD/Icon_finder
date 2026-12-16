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
    // Slide boilerplate verbs/adjectives & footer metadata that dilute icon matching
    "across", "driven", "based", "enable", "enabling", "enabled", "ensure", "ensuring",
    "key", "high", "low", "full", "fully", "end-to-end", "real-time", "day-to-day",
    "best", "better", "level", "levels", "total", "overall", "various", "multiple",
    "deliver", "delivering", "drive", "driving", "achieve", "achieving", "provide", "providing",
    "tbd", "confidential", "proprietary", "copyright", "page", "slide", "appendix",
    "draft", "placeholder", "lorem", "ipsum", "rights", "reserved", "internal",
]);

const SHORT_DOMAIN_ALLOWLIST = new Set([
    "ai", "po", "ap", "ar", "bi", "ml", "hr", "it", "qr", "ui", "ux", "ev", "id", "pr", "qa", "qc",
]);

const ENTERPRISE_CONCEPT_RULES: { pattern: RegExp; concepts: string[] }[] = [
    { pattern: /\b(tail spend|cost reduction|reduce spend|cost optimization|value leakage|savings|tco|total cost)\b/i, concepts: ["savings", "cost", "dollar", "budget", "tco"] },
    { pattern: /\b(spend|capex|opex|budget|pricing|roi|return on investment|profitability|margin)\b/i, concepts: ["dollar", "currency", "finance", "roi", "growth"] },
    { pattern: /\b(indirect|catalog|requisition|e-procurement|purchase orders?|\bpo\b|\bp2p\b|procure-to-pay|buying)\b/i, concepts: ["shopping", "cart", "procurement", "po", "order"] },
    { pattern: /\b(sourcing|rfx|rfq|rfp|s2p|source-to-pay|tender|bidding|auction|vendor selection|bid evaluation|quotation)\b/i, concepts: ["sourcing", "rfq", "quote", "negotiation", "partnership"] },
    { pattern: /\b(suppliers?|vendors?|srm|third-party|partners?|alliance|joint venture)\b/i, concepts: ["partnership", "handshake", "supplier", "srm"] },
    { pattern: /\b(kyc|due diligence|risk monitoring|risk management|compliance|governance|audit|regulatory|controls)\b/i, concepts: ["shield", "verified", "compliance", "kyc", "checklist"] },
    { pattern: /\b(contracts?|clm|lifecycle|clauses?|obligations?|nda|sla|legal|agreements?)\b/i, concepts: ["contract", "clm", "scroll", "agreement", "document"] },
    { pattern: /\b(accounts payable|\bap\b|invoices?|invoicing|3-way|matching|billing|payables?|receivables?|\bar\b)\b/i, concepts: ["invoice", "receipt", "billing", "ap", "document"] },
    { pattern: /\b(esg|csr|sustainability|sustainable|carbon|emissions|net-zero|net zero|decarbonization|renewable|circular|green)\b/i, concepts: ["sustainability", "esg", "leaf", "eco", "green"] },
    { pattern: /\b(logistics|tms|scm|freight|shipments?|shipping|supply chain|fleet|transport|distribution|on-time delivery)\b/i, concepts: ["shipping", "freight", "truck", "logistics", "delivery"] },
    { pattern: /\b(warehouses?|wms|inventory|fulfillment|stockroom|storage|parcel|packaging)\b/i, concepts: ["warehouse", "inventory", "wms", "package"] },
    { pattern: /\b(manufacturing|factory|plant|production|assembly|\bbom\b|bill of materials|mro|maintenance|machinery)\b/i, concepts: ["factory", "manufacturing", "maintenance", "mro", "gear"] },
    // Keep true AI/Bot rules separate from generic "automated" workflow adjectives
    { pattern: /\b(ai-driven|artificial intelligence|\bai\b|agents?|agentic|copilot|genai|llm|machine learning|\bml\b|bots?|robots?|robotic)\b/i, concepts: ["ai", "robot", "agent", "automation"] },
    { pattern: /\b(orchestration|automation|automated|workflow|streamline|streamlined)\b/i, concepts: ["workflow", "automation", "gear", "sync"] },
    { pattern: /\b(analytics|visibility|insights|dashboards?|kpis?|forecasting|reporting|scoring|metrics|intelligence|\bbi\b)\b/i, concepts: ["analytics", "chart", "dashboard", "report", "kpi"] },
    { pattern: /\b(cybersecurity|infosec|encryption|encrypted|firewall|zero[\s-]+trust|gdpr|ccpa|sso|authentication|data privacy|data protection|breach)\b/i, concepts: ["security", "shield", "lock", "privacy", "compliance"] },
    { pattern: /\b(cloud|saas|apis?|integrations?|erp|sap|oracle|data lake|architecture|platform|ecosystem|database)\b/i, concepts: ["cloud", "integration", "database", "erp", "network"] },
    { pattern: /\b(training|upskilling|learning|enablement|change management|adoption|workforce|talent|employees?|\bhr\b|leadership|stakeholders?|onboarding)\b/i, concepts: ["team", "people", "training", "collaboration", "user"] },
    { pattern: /\b(roadmap|milestones?|timeline|go-live|rollout|deployment|implementation|phases?|schedule|deadlines?|cycle time|faster)\b/i, concepts: ["roadmap", "calendar", "clock", "flag", "milestone"] },
    { pattern: /\b(customer experience|customer service|helpdesk|service desk|support|tickets?|satisfaction|feedback)\b/i, concepts: ["support", "headset", "message", "user", "star"] },
    { pattern: /\b(global|worldwide|international|cross-border|regional|geographies|market expansion)\b/i, concepts: ["global", "globe", "world", "location"] },
    { pattern: /\b(digital transformation|modernization|innovation|innovative|future state|strategy|strategic|vision|objectives?|goals?)\b/i, concepts: ["strategy", "target", "innovation", "lightbulb", "growth"] },
    { pattern: /\b(documentation|playbook|manual|policy|policies|guidelines|sop|templates?|knowledge base)\b/i, concepts: ["document", "book", "checklist", "folder"] },
];

const CURRENCY_SYMBOL_RE = /[$€£¥₹]\s*\d|\b(usd|eur|gbp|inr)\b/i;
const ROUND_THE_CLOCK_RE = /\b24\s*[/x]\s*7\b/i;
const PURE_FOOTER_BOILERPLATE_RE = /^(confidential\b.*|.*internal use only.*|.*do not distribute.*|draft|tbd|n\/a|na|page\s*\d+|slide\s*\d+|appendix\s*[a-z0-9]*|.*all rights reserved.*|source\s*:.*)$/i;

const NOVELTY_SUBCATS = new Set(["food & beverage", "sports & recreation"]);
const NOVELTY_LABEL_RE = /\b(cheese|dairy|burger|pizza|candy|cake|ice cream|beer|wine|cocktail|coffee|tea|apple|banana|carrot|fish|chicken|badminton|shuttlecock|ping pong|table tennis|football|basketball|baseball|golf|chess|tic tac toe|dice|casino|poker|controller|gamepad)\b/i;
const TECH_CODE_RE = /\b(code|coding|software|developer|programming|script|source code|git|api|json|html|css|sql|terminal)\b/i;
const UI_INTERACTION_CONTEXT_RE = /\b(click|cursor|mouse|pointer|tap|touch|gesture|swipe|button|menu|ui|ux|interface|screen|app|browser|select)\b/i;
const PURE_UI_CHROME_LABEL_RE = /\b(cursor click|mouse click|target click|touch press|touch tap|keypad touch|box selection|marquee select|hamburger menu|touch pan gesture)\b/i;
const FAILURE_LABEL_RE = /\b(failed|broken|damaged|rejected)\b/i;
const FAILURE_CONTEXT_RE = /\b(fail|failed|failure|error|broken|damaged|defect|reject|rejected|loss|decline|leakage|risk|warning|alert|breach|incident)\b/i;

export interface ParsedSlideText {
    raw: string;
    displayText: string;
    heading: string;
    headingRaw: string;
    cleanedFull: string;
    salientTokens: string[];
    headingConcepts: string[];
    bridgedConcepts: string[];
    hasCodingContext: boolean;
    hasUiContext: boolean;
    hasFailureContext: boolean;
}

function cleanLineToWords(text: string): string[] {
    const normalized = text
        .toLowerCase()
        .replace(/artificial intelligence/g, "ai")
        .replace(/\bend[\s-]+to[\s-]+end\b/g, " ")
        .replace(/\breal[\s-]+time\b/g, " ")
        .replace(/\b\d+[\s-]*way\b/g, " ")
        .replace(/\b\d+(?:\.\d+)?[x%+mkb]?\b/gi, " ")
        .replace(/[^a-z0-9\s-]/g, " ");

    const out: string[] = [];
    const seen = new Set<string>();
    for (const rawWord of normalized.split(/[\s-]+/)) {
        const w = rawWord.trim();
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

/**
 * Extract the primary heading words and raw heading clause from multi-line or delimited slide text:
 * - Skips pure KPI stat lines ("$4.2M", "99.8%", "3x") to find the first real title line.
 * - Splits single-line callouts on ": ", " — ", " – ", or " | " when the prefix has 1-6 salient words.
 */
function extractHeading(lines: string[]): { words: string[]; rawClause: string } {
    for (const line of lines) {
        const delimParts = line.split(/\s*(?::|—|–|\|)\s*/).filter(Boolean);
        if (delimParts.length >= 2) {
            const prefixWords = cleanLineToWords(delimParts[0]);
            if (prefixWords.length >= 1 && prefixWords.length <= 6) {
                return { words: prefixWords, rawClause: delimParts[0] };
            }
        }
        const words = cleanLineToWords(line);
        if (words.length > 0) {
            return { words, rawClause: line };
        }
    }
    return { words: [], rawClause: "" };
}

export function parseSlideShapeText(rawText: string): ParsedSlideText {
    const raw = (rawText || "").trim();
    const lines = raw
        .split(/\r?\n+/)
        .map((ln) => ln.replace(/^[\s•·▪▸►\-*–—|0-9.)]+/, "").trim())
        .filter((ln) => ln.length > 0 && !PURE_FOOTER_BOILERPLATE_RE.test(ln));

    const flatDisplay = lines.join(" ").trim();
    const displayText = flatDisplay.substring(0, 60) + (flatDisplay.length > 60 ? "..." : "");
    if (lines.length === 0) {
        return {
            raw,
            displayText: "",
            heading: "",
            headingRaw: "",
            cleanedFull: "",
            salientTokens: [],
            headingConcepts: [],
            bridgedConcepts: [],
            hasCodingContext: false,
            hasUiContext: false,
            hasFailureContext: false,
        };
    }

    const { words: headingWords, rawClause: headingRaw } = extractHeading(lines);
    const allWords = cleanLineToWords(flatDisplay);

    // Prioritize concepts triggered by the heading clause first so body adjectives don't hijack the card
    const headingConceptSet = new Set<string>();
    const bridgedSet = new Set<string>();

    if (CURRENCY_SYMBOL_RE.test(raw)) {
        headingConceptSet.add("dollar");
        headingConceptSet.add("currency");
        bridgedSet.add("dollar");
        bridgedSet.add("currency");
        bridgedSet.add("financial");
    }
    if (ROUND_THE_CLOCK_RE.test(raw)) {
        headingConceptSet.add("support");
        headingConceptSet.add("clock");
        bridgedSet.add("support");
        bridgedSet.add("clock");
    }

    for (const rule of ENTERPRISE_CONCEPT_RULES) {
        if (headingRaw && rule.pattern.test(headingRaw)) {
            for (const c of rule.concepts) {
                headingConceptSet.add(c);
                bridgedSet.add(c);
            }
        }
    }
    for (const rule of ENTERPRISE_CONCEPT_RULES) {
        if (rule.pattern.test(flatDisplay)) {
            for (const c of rule.concepts.slice(0, 3)) {
                if (bridgedSet.size < 22) bridgedSet.add(c);
            }
        }
    }

    return {
        raw,
        displayText,
        heading: headingWords.join(" "),
        headingRaw,
        cleanedFull: allWords.join(" "),
        salientTokens: allWords,
        headingConcepts: Array.from(headingConceptSet),
        bridgedConcepts: Array.from(bridgedSet),
        hasCodingContext: TECH_CODE_RE.test(flatDisplay),
        hasUiContext: UI_INTERACTION_CONTEXT_RE.test(flatDisplay),
        hasFailureContext: FAILURE_CONTEXT_RE.test(flatDisplay),
    };
}

function isNoveltyIcon(icon: IconData, salientSet: Set<string>): boolean {
    const subLow = (icon.subCategory || "").toLowerCase();
    const labelLow = (icon.label || "").toLowerCase();
    const hitNovelty = NOVELTY_SUBCATS.has(subLow) || NOVELTY_LABEL_RE.test(labelLow);
    if (!hitNovelty) return false;
    const labelWords = labelLow.split(/\s+/).filter((w) => w.length >= 3);
    return !labelWords.some((lw) => salientSet.has(lw));
}

function isSourceCodeFalseMatch(icon: IconData, parsed: ParsedSlideText): boolean {
    if (parsed.hasCodingContext) return false;
    const labelLow = (icon.label || "").toLowerCase();
    return /\b(source code|code file|code document|binary code|html|css|sql)\b/.test(labelLow);
}

function isUiChromeFalseMatch(icon: IconData, parsed: ParsedSlideText): boolean {
    if (parsed.hasUiContext) return false;
    return PURE_UI_CHROME_LABEL_RE.test(icon.label || "");
}

/**
 * Score GEP Minimal icons for a single parsed PowerPoint shape using:
 *   1. Heading-weighted semantic embedding (0.68 * Heading+HeadingConcepts + 0.32 * Full+Concepts)
 *   2. Heading-prioritized salient keyword & phrase/alias coverage
 *   3. Dual-engine consensus + reciprocal-rank bonus when keyword & semantic models agree
 *   4. Corporate novelty, UI-chrome, failure-variant & source-code collision guards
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
    const headingConceptStems = new Set(parsed.headingConcepts.map((t) => stemmer(t)));
    const conceptStems = new Set(parsed.bridgedConcepts.map((t) => stemmer(t)));

    // 1. Salient keyword search (OR across salient tokens + bridged concepts, weighted heavily toward heading)
    const kwScores = new Map<string, { icon: IconData; score: number; rank: number }>();
    if (miniSearch) {
        const queryTokens = Array.from(new Set([...parsed.salientTokens, ...parsed.bridgedConcepts])).filter(
            (t) => !(t === "sourcing" && !parsed.hasCodingContext)
        );
        if (queryTokens.length > 0) {
            try {
                const rawRes = miniSearch.search(queryTokens.join(" "), {
                    combineWith: "OR",
                    boost: { label: 6, aliases: 4, subCategory: 2.5, tags: 2 },
                    fuzzy: false,
                    prefix: (term: string) => term.length >= 4,
                    filter: (r: any) => !r.source || r.source !== "external",
                });
                let maxKw = 1;
                for (const r of rawRes) if (r.score > maxKw) maxKw = r.score;

                const prelim: { icon: IconData; score: number }[] = [];
                for (const r of rawRes) {
                    const icon: IconData = {
                        id: r.id,
                        file: r.file,
                        label: r.label,
                        tags: Array.isArray(r.tags) ? r.tags : [],
                        aliases: Array.isArray(r.aliases) ? r.aliases : undefined,
                        category: r.category,
                        subCategory: r.subCategory,
                        businessProcesses: Array.isArray(r.businessProcesses) ? r.businessProcesses : undefined,
                        source: r.source,
                    };
                    if (isSourceCodeFalseMatch(icon, parsed)) continue;

                    const labelWords = (icon.label || "").toLowerCase().split(/[\s-]+/).filter(Boolean);
                    const labelStems = labelWords.map((w) => stemmer(w));
                    const headingHits = labelStems.filter((ls) => headingStems.has(ls)).length;
                    const headingConceptHits = labelStems.filter((ls) => headingConceptStems.has(ls)).length;
                    const salientHits = labelStems.filter((ls) => salientStems.has(ls)).length;
                    const conceptHits = labelStems.filter((ls) => conceptStems.has(ls)).length;

                    // Multi-word compound match bonus on label or vision-audited aliases
                    let phraseBonus = 0;
                    if (headingHits >= 2) {
                        phraseBonus += 0.40;
                    } else if (headingHits >= 1 && headingConceptHits >= 1) {
                        phraseBonus += 0.25;
                    }
                    const aliases = icon.aliases || [];
                    for (const al of aliases) {
                        const alStems = al.toLowerCase().split(/[\s-]+/).filter(Boolean).map((w) => stemmer(w));
                        const alHeadingHits = alStems.filter((as) => headingStems.has(as)).length;
                        if (alHeadingHits >= 2) {
                            phraseBonus = Math.max(phraseBonus, 0.36);
                            break;
                        } else if (alHeadingHits === 1 && headingStems.size === 1) {
                            phraseBonus = Math.max(phraseBonus, 0.20);
                        }
                    }

                    let s =
                        (r.score / maxKw) * 0.65 +
                        headingHits * 0.34 +
                        headingConceptHits * 0.22 +
                        salientHits * 0.12 +
                        conceptHits * 0.08 +
                        phraseBonus;

                    if (isNoveltyIcon(icon, salientSet)) s -= 0.45;
                    if (isUiChromeFalseMatch(icon, parsed)) s -= 0.35;
                    if (!parsed.hasFailureContext && FAILURE_LABEL_RE.test(icon.label || "")) s -= 0.22;

                    if (s > 0.12) {
                        prelim.push({ icon, score: s });
                    }
                }
                prelim.sort((a, b) => b.score - a.score);
                prelim.forEach((entry, idx) => {
                    kwScores.set(entry.icon.file, { icon: entry.icon, score: entry.score, rank: idx });
                });
            } catch {
                // Ignore keyword error and rely on semantic
            }
        }
    }

    // 2. Heading-weighted semantic search
    let semMatches: ScoredIcon[] = [];
    if (semanticReady) {
        const headSuffix = (parsed.headingConcepts.length > 0 ? parsed.headingConcepts : parsed.bridgedConcepts)
            .slice(0, 5)
            .join(" ");
        const fullSuffix = parsed.bridgedConcepts.slice(0, 6).join(" ");
        const primarySeg = `${parsed.heading} ${headSuffix}`.trim();
        const fullSeg = `${parsed.cleanedFull} ${fullSuffix}`.trim();
        const segments =
            parsed.heading && parsed.heading !== parsed.cleanedFull
                ? [
                      { text: primarySeg, weight: 0.68 },
                      { text: fullSeg, weight: 0.32 },
                  ]
                : [{ text: fullSeg || primarySeg, weight: 1.0 }];

        semMatches = await executeWeightedSemanticSearch(segments, allIcons, 120, 0.20, 0.38, isGep);
    }

    // 3. Fuse scores with Dual-Engine Consensus & Reciprocal-Rank boost
    const fused = new Map<string, { icon: IconData; total: number }>();
    for (const [file, kw] of kwScores.entries()) {
        const kwRrf = 0.16 / (1 + kw.rank * 0.25);
        fused.set(file, { icon: kw.icon, total: kw.score + kwRrf });
    }

    semMatches.forEach((sem, semRank) => {
        if (isSourceCodeFalseMatch(sem.icon, parsed)) return;
        let semScore = sem.score * 1.18 + 0.16 / (1 + semRank * 0.25);
        if (isNoveltyIcon(sem.icon, salientSet)) semScore -= 0.35;
        if (isUiChromeFalseMatch(sem.icon, parsed)) semScore -= 0.30;
        if (!parsed.hasFailureContext && FAILURE_LABEL_RE.test(sem.icon.label || "")) semScore -= 0.20;

        const existing = fused.get(sem.icon.file);
        if (existing) {
            // Dual-engine consensus bonus when top keyword and top semantic candidates agree
            const kwEntry = kwScores.get(sem.icon.file);
            const consensusBonus = kwEntry && kwEntry.rank < 30 && semRank < 30 ? 0.22 : 0.10;
            existing.total += Math.max(0, semScore) + consensusBonus;
        } else if (semScore >= 0.22) {
            fused.set(sem.icon.file, { icon: sem.icon, total: semScore });
        }
    });

    // Deduplicate identical label+tag signatures while keeping highest total score
    const sorted = Array.from(fused.values())
        .filter((e) => e.total >= 0.20)
        .sort((a, b) => b.total - a.total);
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

function primaryMetaphorKey(icon: IconData): string {
    const words = (icon.label || "").toLowerCase().split(/\s+/).filter(Boolean);
    return words.length > 0 ? stemmer(words[words.length - 1]) : icon.file;
}

/**
 * Ensure multi-shape selections on the same slide receive distinct default `selectedIcon`
 * choices across file, full label, AND trailing visual-noun metaphor (e.g. avoiding two
 * different '... Shield' or '... Handshake' icons across adjacent cards when rich alternatives exist).
 */
export function assignDiverseDefaults(suggestions: SuggestionState[]): SuggestionState[] {
    const claimedFiles = new Set<string>();
    const claimedLabels = new Set<string>();
    const claimedMetaphors = new Set<string>();

    return suggestions.map((sugg) => {
        if (sugg.topIcons.length === 0) return sugg;
        // Look in top 5 for a distinct visual metaphor first, then fall back to distinct label / file
        const topWindow = sugg.topIcons.slice(0, 5);
        const distinctMetaphor = topWindow.find(
            (ic) =>
                !claimedFiles.has(ic.file) &&
                !claimedLabels.has((ic.label || "").toLowerCase()) &&
                !claimedMetaphors.has(primaryMetaphorKey(ic))
        );
        const distinctLabel = sugg.topIcons.find(
            (ic) => !claimedFiles.has(ic.file) && !claimedLabels.has((ic.label || "").toLowerCase())
        );
        const distinctFile = sugg.topIcons.find((ic) => !claimedFiles.has(ic.file));
        const pick = distinctMetaphor || distinctLabel || distinctFile || sugg.topIcons[0];

        claimedFiles.add(pick.file);
        if (pick.label) claimedLabels.add(pick.label.toLowerCase());
        claimedMetaphors.add(primaryMetaphorKey(pick));
        return {
            ...sugg,
            selectedIcon: pick,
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
        if (!parsed.displayText || (parsed.salientTokens.length === 0 && parsed.bridgedConcepts.length === 0)) {
            continue;
        }

        const matchedIcons = await scoreShapeIcons(parsed, allIcons, miniSearch, semanticReady);
        if (matchedIcons.length === 0) continue;

        rawSuggestions.push({
            shapeId: shape.shapeId,
            text: parsed.displayText,
            topIcons: matchedIcons.slice(0, 10),
            selectedIcon: matchedIcons[0],
            allMatchedIcons: matchedIcons,
            pageIndex: 0,
        });
    }

    return assignDiverseDefaults(rawSuggestions);
}
