import * as fs from "fs";
import * as path from "path";
import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import { pipeline, env } from "@xenova/transformers";
import {
    executeHybridKeywordSearch,
    mergeHybridResults,
    expandQueryForSemantic,
} from "../src/taskpane/components/hybrid-search";
import { parseSlideShapeText, scoreShapeIcons } from "../src/taskpane/components/suggest-icons";
import { isGibberishWord, ScoredIcon } from "../src/taskpane/components/semantic-search";
import { IconData } from "../src/taskpane/components/types";

const ICONS_PATH = path.join(__dirname, "../assets/icons.json");
const VECTORS_PATH = path.join(__dirname, "../assets/icon-vectors.bin");
const MODEL_NAME = "Xenova/all-MiniLM-L6-v2";
const DIMENSIONS = 384;

env.cacheDir = path.join(__dirname, "../assets/models");

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    return na === 0 || nb === 0 ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
}

async function main() {
    const allIcons: IconData[] = JSON.parse(fs.readFileSync(ICONS_PATH, "utf8"));
    const gepIcons = allIcons.filter(i => !i.source || i.source !== "external");
    const vecBuf = fs.readFileSync(VECTORS_PATH);
    const vectors = new Float32Array(vecBuf.buffer, vecBuf.byteOffset, vecBuf.byteLength / 4);

    const searcher = new MiniSearch({
        idField: "file",
        fields: ["label", "aliases", "subCategory", "tags"],
        storeFields: ["id", "file", "label", "aliases", "category", "subCategory", "businessProcesses", "tags", "source"],
        processTerm: (term) => stemmer(term.toLowerCase()),
        searchOptions: {
            boost: { label: 6, aliases: 4, subCategory: 2.5, tags: 2 },
            weights: { fuzzy: 0.4, prefix: 0.85 },
            fuzzy: false,
            prefix: (term: string) => term.length >= 3,
            processTerm: (term) => stemmer(term.toLowerCase()),
        },
    });
    searcher.addAll(allIcons);

    const extractor = await pipeline("feature-extraction", MODEL_NAME, { quantized: true });

    async function runQuery(q: string, sourceFilter = "gep"): Promise<IconData[]> {
        const kw = executeHybridKeywordSearch(q, searcher, sourceFilter);
        const cleanText = expandQueryForSemantic(q);
        let sem: ScoredIcon[] = [];
        if (cleanText) {
            const out = await extractor(cleanText, { pooling: "mean", normalize: true });
            const qVec = new Float32Array((out as any).data);
            for (let i = 0; i < allIcons.length; i++) {
                const iconVec = vectors.subarray(i * DIMENSIONS, (i + 1) * DIMENSIONS);
                const score = cosineSimilarity(qVec, iconVec);
                if (score >= 0.22) sem.push({ icon: allIcons[i], score });
            }
            sem.sort((a, b) => b.score - a.score);
            if (sem.length > 0) {
                const cutoff = Math.max(0.22, sem[0].score * 0.45);
                sem = sem.filter(r => r.score >= cutoff).slice(0, 150);
            }
        }
        return mergeHybridResults(kw, sem, sourceFilter);
    }

    const pairs: [string, string][] = [
        ["Document", "Documents"],
        ["Invoice", "Invoices"],
        ["Supplier", "Suppliers"],
        ["Report", "Reports"],
    ];

    console.log("=== SINGULAR vs PLURAL PARITY (GEP Minimal) ===");
    for (const [sing, plur] of pairs) {
        const r1 = (await runQuery(sing)).slice(0, 8).map(i => i.label);
        const r2 = (await runQuery(plur)).slice(0, 8).map(i => i.label);
        console.log(`\n"${sing}":`, r1);
        console.log(`"${plur}":`, r2);
        const overlap = r1.filter(x => r2.includes(x)).length;
        if (overlap < 6) {
            throw new Error(`Parity failed for ${sing}/${plur}: overlap=${overlap}/8`);
        }
    }

    console.log("\n=== DOMAIN & NEGATIVE CHECKS (GEP Minimal) ===");
    const docTop = (await runQuery("Document")).slice(0, 10).map(i => i.label);
    if (docTop.some(l => /handshake|partnership|puzzle/i.test(l))) {
        throw new Error(`Document top 10 polluted by handshake/puzzle: ${docTop.join(", ")}`);
    }

    const partTop = (await runQuery("Partnership")).slice(0, 6).map(i => i.label);
    console.log('"Partnership":', partTop);
    if (!partTop.some(l => /partnership|handshake/i.test(l))) {
        throw new Error(`Partnership missing handshake/partnership: ${partTop.join(", ")}`);
    }

    const agentTop = (await runQuery("Agent orchestration")).slice(0, 6).map(i => i.label);
    console.log('"Agent orchestration":', agentTop);

    const gib = await runQuery("asdfqwer zxcvbn");
    console.log('"asdfqwer zxcvbn" count:', gib.length);
    if (gib.length !== 0) {
        throw new Error(`Gibberish returned ${gib.length} results`);
    }

    console.log("\n=== 3RD-PARTY RELEVANCE CHECKS ===");
    for (const q of ["Document", "Contract", "Report", "Partnership", "idea", "rupee", "lock", "arrow right", "copy"]) {
        const extRes = (await runQuery(q, "external")).slice(0, 12).map(i => i.label);
        console.log(`External "${q}" (${extRes.length}):`, extRes);
        if (q === "Report" && extRes.includes("Toilet Paper")) {
            throw new Error("Toilet Paper polluted External Report!");
        }
        if (q === "Contract" && (extRes.includes("Shrink") || extRes.includes("Stop Sign") || extRes.some(l => /contrast/i.test(l)))) {
            throw new Error(`Irrelevant icon polluted External Contract: ${extRes.join(", ")}`);
        }
        if (q === "idea" && (extRes.some(l => /play card|fish|trash|creative commons/i.test(l)) || !extRes.some(l => /bulb/i.test(l)))) {
            throw new Error(`External 'idea' bad results: ${extRes.join(", ")}`);
        }
        if (q === "rupee" && extRes.some(l => /dollar/i.test(l))) {
            throw new Error(`Dollar icons leaked into External 'rupee': ${extRes.join(", ")}`);
        }
        if (q === "lock" && extRes[0] && /\boff\b/i.test(extRes[0])) {
            throw new Error(`Negated Lock Off outranked Lock: ${extRes.join(", ")}`);
        }
    }

    console.log("\n=== ENTERPRISE ACRONYM & CLEAN TAG CHECKS (GEP Minimal) ===");
    for (const q of ["PO", "RFQ", "CLM", "ESG", "KYC", "AP", "BOM", "bill of materials", "return on investment", "e-procurement", "net-zero", "icon for supplier risk", "shopping cart"]) {
        const res = (await runQuery(q, "gep")).slice(0, 6).map(i => i.label);
        console.log(`GEP "${q}":`, res);
        if (res.length === 0) {
            throw new Error(`Zero results for enterprise query "${q}"!`);
        }
        if (q === "shopping cart" && res.some(l => /hard hat|helmet/i.test(l))) {
            throw new Error(`Hard hat leaked into shopping cart: ${res.join(", ")}`);
        }
    }

    console.log("\n=== SLIDE RECOMMENDATION ENGINE CHECKS ===");
    for (const slideText of [
        "$4.2M\nAnnual Cost Savings",
        "Cybersecurity: Zero-trust encryption and GDPR compliance",
        "Strategic Sourcing & RFx Execution\n• Automated bid evaluation\n• Supplier onboarding",
    ]) {
        const parsed = parseSlideShapeText(slideText);
        const sugg = (await scoreShapeIcons(parsed, allIcons, searcher, false)).slice(0, 5).map(i => i.label);
        console.log(`Slide "${parsed.displayText}" ->`, sugg);
        if (sugg.length === 0) {
            throw new Error(`Zero suggestions for slide text: ${slideText}`);
        }
    }

    console.log(`\nALL SEARCH & RECOMMENDATION BENCHMARKS PASSED (${gepIcons.length} GEP Minimal icons)!`);
}

main().catch(err => {
    console.error("Benchmark failed:", err);
    process.exit(1);
});
