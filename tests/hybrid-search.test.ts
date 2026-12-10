import test from "node:test";
import assert from "node:assert/strict";
import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import { executeHybridKeywordSearch, mergeHybridResults } from "../src/taskpane/components/hybrid-search";
import { IconData } from "../src/taskpane/components/types";

const sampleIcons: IconData[] = [
    { id: "1", file: "doc.svg", label: "Scan Document", subCategory: "Document Management", tags: ["document", "scan", "file"] },
    { id: "2", file: "hs.svg", label: "Business Partnership", subCategory: "Partnerships", tags: ["partnership", "handshake"] },
    { id: "3", file: "ext-bulb.svg", label: "Bulb", tags: ["bulb", "light"], source: "external" },
    { id: "4", file: "ext-card.svg", label: "Play Card 10", tags: ["play", "card", "10"], source: "external" },
    { id: "5", file: "ext-contract.svg", label: "Contract", tags: ["contract", "legal"], source: "external" },
    { id: "6", file: "ext-contrast.svg", label: "Contrast", tags: ["contrast", "display"], source: "external" },
];

const ms = new MiniSearch({
    idField: "file",
    fields: ["label", "aliases", "subCategory", "tags"],
    storeFields: ["id", "file", "label", "aliases", "subCategory", "tags", "source"],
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
