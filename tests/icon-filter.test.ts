import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeIconPath, isValidShapeData, passesSourceFilter } from "../src/taskpane/utils/iconFilter";

test("sanitizeIconPath blocks traversal, schemes, and backslashes", () => {
    assert.equal(sanitizeIconPath("document-scan-123.svg"), "document-scan-123.svg");
    assert.equal(sanitizeIconPath("  cog.svg  "), "cog.svg");
    assert.equal(sanitizeIconPath("../secret.svg"), null);
    assert.equal(sanitizeIconPath("/etc/passwd"), null);
    assert.equal(sanitizeIconPath("folder\\icon.svg"), null);
    assert.equal(sanitizeIconPath("javascript:alert(1)"), null);
    assert.equal(sanitizeIconPath("https://evil.com/x.svg"), null);
    assert.equal(sanitizeIconPath(""), null);
    assert.equal(sanitizeIconPath(null), null);
});

test("isValidShapeData validates WebView2 shape payloads", () => {
    assert.equal(isValidShapeData({ shapeId: 1, text: "Supply Chain" }), true);
    assert.equal(isValidShapeData({ shapeId: NaN, text: "x" }), false);
    assert.equal(isValidShapeData({ shapeId: "1", text: "x" }), false);
    assert.equal(isValidShapeData({ shapeId: 1 }), false);
    assert.equal(isValidShapeData(null), false);
});

test("passesSourceFilter filters gep, external, and both", () => {
    const gep = { source: undefined };
    const ext = { source: "external" };
    assert.equal(passesSourceFilter(gep, "gep"), true);
    assert.equal(passesSourceFilter(ext, "gep"), false);
    assert.equal(passesSourceFilter(gep, "external"), false);
    assert.equal(passesSourceFilter(ext, "external"), true);
    assert.equal(passesSourceFilter(gep, "both"), true);
    assert.equal(passesSourceFilter(ext, "both"), true);
});
