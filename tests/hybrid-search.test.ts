import test from "node:test";
import assert from "node:assert/strict";
import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import {
    executeHybridKeywordSearch,
    mergeHybridResults,
    expandQueryForSemantic,
} from "../src/taskpane/components/hybrid-search";
import { IconData } from "../src/taskpane/components/types";

const sampleIcons: IconData[] = [
    { id: "1", file: "doc.svg", label: "Scan Document", subCategory: "Document Management", aliases: ["file scan"], tags: ["document", "scan", "file"] },
    { id: "2", file: "hs.svg", label: "Business Partnership", subCategory: "Partnerships", tags: ["partnership", "handshake"] },
    { id: "3", file: "ext-bulb.svg", label: "Bulb", tags: ["bulb", "light"], source: "external" },
    { id: "4", file: "ext-card.svg", label: "Play Card 10", tags: ["play", "card", "10"], source: "external" },
    { id: "5", file: "ext-contract.svg", label: "Contract", tags: ["contract", "legal"], source: "external" },
    { id: "6", file: "ext-contrast.svg", label: "Contrast", tags: ["contrast", "display"], source: "external" },
    { id: "7", file: "ext-lock.svg", label: "Lock", tags: ["lock", "security"], source: "external" },
    { id: "8", file: "ext-lock-off.svg", label: "Lock Off", tags: ["lock", "off"], source: "external" },
    { id: "9", file: "bom.svg", label: "Modular Assembly", subCategory: "Manufacturing", tags: ["bom", "bill", "materials", "components"] },
    { id: "10", file: "tag-only.svg", label: "Panorama View", subCategory: "Viewport", tags: ["view", "partnership"] },
    { id: "11", file: "ext-arrow-lg.svg", label: "Arrow Right Lg", tags: ["arrow", "right"], source: "external" },
    { id: "12", file: "ext-arrow-sm.svg", label: "Arrow Right Sm", tags: ["arrow", "right"], source: "external" },
    { id: "13", file: "ext-brand-copilot.svg", label: "Brand Github Copilot", tags: ["brand", "github", "copilot", "logo"], source: "external" },
    { id: "14", file: "ext-copy.svg", label: "Copy", tags: ["copy", "duplicate"], source: "external" },
];

const ms = new MiniSearch({
    idField: "file",
    fields: ["label", "aliases", "subCategory", "tags"],
    storeFields: ["id", "file", "label", "aliases", "subCategory", "businessProcesses", "tags", "source"],
    processTerm: (t) => stemmer(t.toLowerCase()),
});
ms.addAll(sampleIcons);

test("singular and plural Document queries match identically", () => {
    const r1 = executeHybridKeywordSearch("Document", ms, "gep").map((m) => m.icon.file);
    const r2 = executeHybridKeywordSearch("Documents", ms, "gep").map((m) => m.icon.file);
    assert.deepEqual(r1, ["doc.svg"]);
    assert.deepEqual(r2, ["doc.svg"]);
});

test("gibberish returns 0 results", () => {
    assert.equal(executeHybridKeywordSearch("asdfqwer zxcvbn", ms, "both").length, 0);
});

test("3rd-party label synonym matches Bulb for idea and filters low semantic noise", () => {
    const kw = executeHybridKeywordSearch("idea", ms, "external");
    const merged = mergeHybridResults(kw, [{ icon: sampleIcons[3], score: 0.25 }], "external");
    assert.deepEqual(merged.map((i) => i.file), ["ext-bulb.svg"]);
});

test("Contract does not fuzzy-match Contrast when Contract exists, while Documnt typo recovers", () => {
    const contractRes = executeHybridKeywordSearch("Contract", ms, "external").map((m) => m.icon.label);
    assert.deepEqual(contractRes, ["Contract"]);

    const typoRes = executeHybridKeywordSearch("Documnt", ms, "gep").map((m) => m.icon.file);
    assert.deepEqual(typoRes, ["doc.svg"]);
});

test("subCategory field is indexed and searchable", () => {
    const res = executeHybridKeywordSearch("Management", ms, "gep").map((m) => m.icon.file);
    assert.deepEqual(res, ["doc.svg"]);
});

test("multi-word queries with prepositions strip stop-words and match Pass 1 directly", () => {
    const res = executeHybridKeywordSearch("bill of materials", ms, "gep");
    assert.equal(res[0]?.icon.file, "bom.svg");
    assert.equal(res[0]?.isDirectMatch, true);
});

test("3-tier field ranking places primary label identity (Tier 1A) ahead of back-tag match (Tier 1B)", () => {
    const kw = executeHybridKeywordSearch("Partnership", ms, "gep");
    assert.equal(kw[0]?.icon.file, "hs.svg");
    assert.equal(kw[0]?.matchTier, "identity");
    const tagHit = kw.find((m) => m.icon.file === "tag-only.svg");
    assert.equal(tagHit?.matchTier, "tag");
    const fused = mergeHybridResults(kw, [], "gep");
    assert.equal(fused[0]?.file, "hs.svg");
});

test("canonical positive icon ranks above negated Off icon, collapses Lg/Sm duplicates, and blocks Brand prefix collisions", () => {
    const lockRes = executeHybridKeywordSearch("lock", ms, "external").map((m) => m.icon.label);
    assert.equal(lockRes[0], "Lock");

    const arrowRes = executeHybridKeywordSearch("arrow right", ms, "external");
    assert.equal(arrowRes.length, 1);

    const copyRes = executeHybridKeywordSearch("copy", ms, "external").map((m) => m.icon.file);
    assert.deepEqual(copyRes, ["ext-copy.svg"]);
});

test("expandQueryForSemantic expands enterprise acronyms for MiniLM", () => {
    const exp = expandQueryForSemantic("RFQ");
    assert.ok(exp.includes("sourcing"));
    assert.ok(exp.includes("quotation"));
});
