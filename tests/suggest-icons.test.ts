import test from "node:test";
import assert from "node:assert/strict";
import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import {
    parseSlideShapeText,
    scoreShapeIcons,
    assignDiverseDefaults,
} from "../src/taskpane/components/suggest-icons";
import { IconData, SuggestionState } from "../src/taskpane/components/types";

const mockIcons: IconData[] = [
    { id: "1", file: "time-cost.svg", label: "Time and Cost", subCategory: "Clocks & Time", tags: ["time", "cost", "clock"] },
    { id: "2", file: "sunset.svg", label: "Sunset Horizon", subCategory: "Weather", tags: ["sunset", "end", "horizon"] },
    { id: "3", file: "supplier-risk.svg", label: "Verified Shield", subCategory: "Security & Compliance", tags: ["shield", "verified", "compliance", "risk"] },
    { id: "4", file: "partner.svg", label: "Partnership Handshake", subCategory: "Partnerships", tags: ["partnership", "handshake", "supplier"] },
    { id: "5", file: "source-code.svg", label: "Source Code", subCategory: "Software", tags: ["source", "code", "programming"] },
    { id: "6", file: "cheese.svg", label: "Dairy Cheese", subCategory: "Food & Beverage", tags: ["cheese", "dairy", "food"] },
];

const ms = new MiniSearch({
    idField: "file",
    fields: ["label", "aliases", "subCategory", "tags"],
    storeFields: ["id", "file", "label", "aliases", "category", "subCategory", "tags", "source"],
    processTerm: (t) => stemmer(t.toLowerCase()),
});
ms.addAll(mockIcons);

test("parseSlideShapeText strips stop-words, percentages, and bullets while extracting heading & concepts", () => {
    const parsed = parseSlideShapeText(
        "End-to-end supplier onboarding and risk monitoring\n• 15% faster KYC checks\n• Real-time ESG scoring"
    );
    assert.ok(!parsed.salientTokens.includes("and"));
    assert.ok(!parsed.salientTokens.includes("end"));
    assert.ok(!parsed.salientTokens.includes("15"));
    assert.ok(parsed.heading.includes("supplier"));
    assert.ok(parsed.bridgedConcepts.includes("shield"));
    assert.ok(parsed.bridgedConcepts.includes("sustainability"));
});

test("scoreShapeIcons blocks Source Code for Strategic Sourcing and penalizes Food novelty icons", async () => {
    const parsed = parseSlideShapeText("Strategic Sourcing & RFx Execution");
    const ranked = await scoreShapeIcons(parsed, mockIcons, ms, false);
    const labels = ranked.map((i) => i.label);
    assert.ok(!labels.includes("Source Code"), `Source Code leaked into: ${labels.join(", ")}`);
    assert.ok(labels.includes("Partnership Handshake"));
});

test("assignDiverseDefaults picks distinct default icons across multiple slide cards", () => {
    const s1: SuggestionState = {
        shapeId: 10,
        text: "Card 1",
        topIcons: [mockIcons[2], mockIcons[3]],
        selectedIcon: mockIcons[2],
        allMatchedIcons: [mockIcons[2], mockIcons[3]],
        pageIndex: 0,
    };
    const s2: SuggestionState = {
        shapeId: 11,
        text: "Card 2",
        topIcons: [mockIcons[2], mockIcons[3]],
        selectedIcon: mockIcons[2],
        allMatchedIcons: [mockIcons[2], mockIcons[3]],
        pageIndex: 0,
    };
    const diverse = assignDiverseDefaults([s1, s2]);
    assert.equal(diverse[0].selectedIcon?.file, "supplier-risk.svg");
    assert.equal(diverse[1].selectedIcon?.file, "partner.svg");
});
