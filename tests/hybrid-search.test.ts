import test from "node:test";
import assert from "node:assert/strict";
import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import { executeHybridKeywordSearch, mergeHybridResults } from "../src/taskpane/components/hybrid-search";
import { IconData } from "../src/taskpane/components/types";

const sampleIcons: IconData[] = [
    { id: "1", file: "doc.svg", label: "Scan Document", tags: ["document", "scan", "file"] },
    { id: "2", file: "hs.svg", label: "Business Partnership", tags: ["partnership", "handshake"] },
    { id: "3", file: "ext-bulb.svg", label: "Bulb", tags: ["bulb", "light"], source: "external" },
    { id: "4", file: "ext-card.svg", label: "Play Card 10", tags: ["play", "card", "10"], source: "external" },
];

const ms = new MiniSearch({
    idField: "file",
    fields: ["label", "aliases", "tags"],
    storeFields: ["id", "file", "label", "aliases", "tags", "source"],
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
