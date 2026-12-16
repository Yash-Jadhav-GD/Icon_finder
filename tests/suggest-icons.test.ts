import test from "node:test";
import assert from "node:assert/strict";
import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import {
    parseSlideShapeText,
    scoreShapeIcons,
    assignDiverseDefaults,
    recommendIconsForShapes,
} from "../src/taskpane/components/suggest-icons";
import { IconData, SuggestionState } from "../src/taskpane/components/types";

const mockIcons: IconData[] = [
    { id: "1", file: "time-cost.svg", label: "Time and Cost", subCategory: "Clocks & Time", tags: ["time", "cost", "clock"] },
    { id: "2", file: "sunset.svg", label: "Sunset Horizon", subCategory: "Weather", tags: ["sunset", "end", "horizon"] },
    { id: "3", file: "supplier-risk.svg", label: "Verified Shield", subCategory: "Security & Compliance", tags: ["shield", "verified", "compliance", "risk"] },
    { id: "4", file: "compliance-shield.svg", label: "Compliance Shield", subCategory: "Security & Compliance", tags: ["shield", "compliance", "security"] },
    { id: "5", file: "partner.svg", label: "Partnership Handshake", subCategory: "Partnerships", tags: ["partnership", "handshake", "supplier"] },
    { id: "6", file: "source-code.svg", label: "Source Code", subCategory: "Software", tags: ["source", "code", "programming"] },
    { id: "7", file: "cheese.svg", label: "Dairy Cheese", subCategory: "Food & Beverage", tags: ["cheese", "dairy", "food"] },
    { id: "8", file: "cursor.svg", label: "Cursor Click", subCategory: "UI Controls", tags: ["cursor", "click", "target", "select"] },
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

test("parseSlideShapeText recovers heading from KPI stat cards, splits numbered pipe/dash callouts, and filters footer boilerplate", () => {
    const kpi = parseSlideShapeText("$4.2M\nAnnual Cost Savings");
    assert.equal(kpi.heading, "annual cost savings");
    assert.ok(kpi.bridgedConcepts.includes("dollar"));
    assert.ok(kpi.bridgedConcepts.includes("savings"));

    const callout = parseSlideShapeText("01 | Strategic Sourcing — Automated RFx creation and bid evaluation");
    assert.equal(callout.heading, "strategic sourcing");
    assert.ok(callout.headingConcepts.includes("sourcing"));
    assert.ok(!callout.headingConcepts.includes("robot"));

    const footer = parseSlideShapeText("Confidential — Internal Use Only");
    assert.equal(footer.salientTokens.length, 0);
});

test("scoreShapeIcons blocks Source Code for Strategic Sourcing and penalizes Food/UI-chrome false matches", async () => {
    const parsed = parseSlideShapeText("Strategic Sourcing & Vendor Selection");
    const ranked = await scoreShapeIcons(parsed, mockIcons, ms, false);
    const labels = ranked.map((i) => i.label);
    assert.ok(!labels.includes("Source Code"), `Source Code leaked into: ${labels.join(", ")}`);
    assert.equal(labels[0], "Partnership Handshake");
});

test("recommendIconsForShapes skips pure footer boilerplate shapes", async () => {
    const res = await recommendIconsForShapes(
        [
            { shapeId: 1, text: "Confidential — Internal Use Only", left: 0, top: 0, width: 100, height: 30 },
            { shapeId: 2, text: "Page 14", left: 0, top: 0, width: 100, height: 30 },
            { shapeId: 3, text: "TBD", left: 0, top: 0, width: 100, height: 30 },
        ],
        mockIcons,
        ms,
        false
    );
    assert.equal(res.length, 0);
});

test("assignDiverseDefaults avoids duplicate visual-noun metaphors (two Shields) across adjacent slide cards", () => {
    const s1: SuggestionState = {
        shapeId: 10,
        text: "Card 1",
        topIcons: [mockIcons[2], mockIcons[3], mockIcons[4]],
        selectedIcon: mockIcons[2],
        allMatchedIcons: [mockIcons[2], mockIcons[3], mockIcons[4]],
        pageIndex: 0,
    };
    const s2: SuggestionState = {
        shapeId: 11,
        text: "Card 2",
        topIcons: [mockIcons[2], mockIcons[3], mockIcons[4]],
        selectedIcon: mockIcons[2],
        allMatchedIcons: [mockIcons[2], mockIcons[3], mockIcons[4]],
        pageIndex: 0,
    };
    const diverse = assignDiverseDefaults([s1, s2]);
    assert.equal(diverse[0].selectedIcon?.file, "supplier-risk.svg");
    // Skips compliance-shield.svg (also a '... Shield') in favor of distinct metaphor 'partner.svg'
    assert.equal(diverse[1].selectedIcon?.file, "partner.svg");
});
