import test from "node:test";
import assert from "node:assert/strict";
import { cosineSimilarityAt, isGibberishWord } from "../src/taskpane/components/semantic-search";

test("cosineSimilarityAt computes exact cosine similarity by offset", () => {
    const q = new Float32Array(384);
    const all = new Float32Array(384 * 2);
    q[0] = 1;
    all[0] = 1; // icon 0 identical to q
    all[384 + 1] = 1; // icon 1 orthogonal to q
    assert.ok(Math.abs(cosineSimilarityAt(q, 1, all, 0, 1) - 1.0) < 1e-6);
    assert.ok(Math.abs(cosineSimilarityAt(q, 1, all, 384, 1) - 0.0) < 1e-6);
    assert.equal(cosineSimilarityAt(q, 0, all, 0, 1), 0);
});

test("isGibberishWord detects keyboard mashes and preserves normal words", () => {
    assert.equal(isGibberishWord("asdfqwer"), true);
    assert.equal(isGibberishWord("bcdfgh"), true);
    assert.equal(isGibberishWord("document"), false);
    assert.equal(isGibberishWord("ai"), false);
});
