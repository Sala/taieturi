import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { optimizeCuts, remainingAfterCut } from "../shared/optimizer";

describe("cutting math", () => {
  it("fits two 1000x1000 pieces on a 1000x2001 panel with a 1 mm blade", () => {
    const result = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 1000, heightMm: 2001, quantity: 1 }],
      pieces: [{ name: "Piesa", widthMm: 1000, heightMm: 1000, quantity: 2, canRotate: true }],
      bladeThicknessMm: 1,
      variantIndex: 0,
    });

    assert.equal(result.unplaced.length, 0);
    assert.equal(result.panelsUsed, 1);
    assert.equal(result.panels[0].placements.length, 2);

    const placed = [...result.panels[0].placements].sort((a, b) => a.yMm - b.yMm || a.xMm - b.xMm);
    const span =
      Math.max(...placed.map((piece) => piece.yMm + piece.heightMm)) -
      Math.min(...placed.map((piece) => piece.yMm));
    const spanX =
      Math.max(...placed.map((piece) => piece.xMm + piece.widthMm)) -
      Math.min(...placed.map((piece) => piece.xMm));

    assert.ok(span === 2001 || spanX === 2001);
    assert.equal(remainingAfterCut(2001, 1000, 1), 1000);
    assert.equal(remainingAfterCut(1000, 1000, 1), 0);
  });

  it("does not fit the same two pieces on a 1000x2000 panel with a 1 mm blade", () => {
    const result = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 1000, heightMm: 2000, quantity: 1 }],
      pieces: [{ name: "Piesa", widthMm: 1000, heightMm: 1000, quantity: 2, canRotate: true }],
      bladeThicknessMm: 1,
      variantIndex: 0,
    });

    assert.equal(result.panelsUsed, 1);
    assert.equal(result.panels[0].placements.length, 1);
    assert.equal(result.unplaced.length, 1);
  });

  it("keeps a rotation-locked piece in the entered orientation", () => {
    const lockedFits = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 800, heightMm: 400, quantity: 1 }],
      pieces: [{ name: "Raft", widthMm: 700, heightMm: 300, quantity: 1, canRotate: false }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });
    assert.equal(lockedFits.unplaced.length, 0);
    assert.equal(lockedFits.panels[0].placements[0].widthMm, 700);
    assert.equal(lockedFits.panels[0].placements[0].heightMm, 300);
    assert.equal(lockedFits.panels[0].placements[0].rotated, false);

    const lockedBlocked = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 800, heightMm: 400, quantity: 1 }],
      pieces: [{ name: "Raft", widthMm: 300, heightMm: 700, quantity: 1, canRotate: false }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });
    assert.equal(lockedBlocked.panelsUsed, 0);
    assert.equal(lockedBlocked.unplaced.length, 1);

    const rotatedFits = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 800, heightMm: 400, quantity: 1 }],
      pieces: [{ name: "Raft", widthMm: 300, heightMm: 700, quantity: 1, canRotate: true }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });
    assert.equal(rotatedFits.unplaced.length, 0);
    assert.equal(rotatedFits.panels[0].placements[0].rotated, true);
    assert.equal(rotatedFits.panels[0].placements[0].widthMm, 700);
    assert.equal(rotatedFits.panels[0].placements[0].heightMm, 300);
  });

  it("does not recut the outer panel edges when a piece matches the panel", () => {
    const result = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 1000, heightMm: 1000, quantity: 1 }],
      pieces: [{ name: "Plin", widthMm: 1000, heightMm: 1000, quantity: 1, canRotate: false }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });

    assert.equal(result.unplaced.length, 0);
    assert.equal(result.panels[0].placements[0].xMm, 0);
    assert.equal(result.panels[0].placements[0].yMm, 0);
    assert.equal(result.panels[0].leftovers.length, 0);
  });
});
