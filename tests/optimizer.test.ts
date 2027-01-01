import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { optimizeCuts, remainingAfterCut } from "../shared/optimizer";
import type { OptimizeRequest, PieceInput } from "../shared/types";

type CutRect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

const mixedOnePanelJob: PieceInput[] = [
  { name: "A", widthMm: 478, heightMm: 203, quantity: 4, canRotate: true },
  { name: "B", widthMm: 1338, heightMm: 762, quantity: 3, canRotate: true },
  { name: "C", widthMm: 1381, heightMm: 715, quantity: 1, canRotate: false },
  { name: "D", widthMm: 939, heightMm: 190, quantity: 4, canRotate: true },
];

const mixedSecondJob: PieceInput[] = [
  { name: "A", widthMm: 1491, heightMm: 212, quantity: 3, canRotate: true },
  { name: "B", widthMm: 227, heightMm: 932, quantity: 5, canRotate: false },
  { name: "C", widthMm: 1509, heightMm: 374, quantity: 1, canRotate: true },
  { name: "D", widthMm: 1057, heightMm: 494, quantity: 4, canRotate: true },
];

const bestFitJob: PieceInput[] = [
  { name: "A", widthMm: 754, heightMm: 785, quantity: 5, canRotate: true },
  { name: "B", widthMm: 1228, heightMm: 467, quantity: 4, canRotate: true },
  { name: "C", widthMm: 949, heightMm: 689, quantity: 4, canRotate: true },
  { name: "D", widthMm: 398, heightMm: 978, quantity: 5, canRotate: false },
];

function requestFor(
  pieces: PieceInput[],
  panelQuantity: number,
  variantIndex = 0,
): OptimizeRequest {
  return {
    panels: [{ name: "PAL", widthMm: 2800, heightMm: 2070, quantity: panelQuantity }],
    pieces,
    bladeThicknessMm: 4,
    variantIndex,
  };
}

function splitByThroughCut(rects: CutRect[]): boolean {
  if (rects.length <= 1) {
    return true;
  }

  const xs = [...new Set(rects.flatMap((rect) => [rect.x, rect.x + rect.w]))].sort((a, b) => a - b);
  for (const cut of xs) {
    const left = rects.filter((rect) => rect.x + rect.w <= cut);
    const right = rects.filter((rect) => rect.x >= cut);
    if (left.length > 0 && right.length > 0 && left.length + right.length === rects.length) {
      if (splitByThroughCut(left) && splitByThroughCut(right)) {
        return true;
      }
    }
  }

  const ys = [...new Set(rects.flatMap((rect) => [rect.y, rect.y + rect.h]))].sort((a, b) => a - b);
  for (const cut of ys) {
    const below = rects.filter((rect) => rect.y + rect.h <= cut);
    const above = rects.filter((rect) => rect.y >= cut);
    if (below.length > 0 && above.length > 0 && below.length + above.length === rects.length) {
      if (splitByThroughCut(below) && splitByThroughCut(above)) {
        return true;
      }
    }
  }

  return false;
}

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

describe("cutting efficiency", () => {
  it("packs six 900x900 pieces on one 2800x2070 panel and seven on two", () => {
    const six = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 2800, heightMm: 2070, quantity: 1 }],
      pieces: [{ name: "Patrat", widthMm: 900, heightMm: 900, quantity: 6, canRotate: true }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });
    assert.equal(six.panelsUsed, 1);
    assert.equal(six.unplaced.length, 0);

    const seven = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 2800, heightMm: 2070, quantity: 2 }],
      pieces: [{ name: "Patrat", widthMm: 900, heightMm: 900, quantity: 7, canRotate: true }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });
    assert.equal(seven.panelsUsed, 2);
    assert.equal(seven.unplaced.length, 0);
  });

  it("packs the first mixed job on one 2800x2070 panel", () => {
    const result = optimizeCuts(requestFor(mixedOnePanelJob, 1));
    assert.equal(result.panelsUsed, 1);
    assert.equal(result.unplaced.length, 0);
  });

  it("packs the second mixed job on one 2800x2070 panel", () => {
    const result = optimizeCuts(requestFor(mixedSecondJob, 1));
    assert.equal(result.panelsUsed, 1);
    assert.equal(result.unplaced.length, 0);
  });

  it("packs the best-fit job on two 2800x2070 panels", () => {
    const result = optimizeCuts(requestFor(bestFitJob, 8));
    assert.equal(result.panelsUsed, 2);
    assert.equal(result.unplaced.length, 0);
  });

  it("fits two locked 1398x2070 pieces on one 2800-wide panel and rejects 1399", () => {
    const fits = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 2800, heightMm: 2070, quantity: 1 }],
      pieces: [{ name: "Lateral", widthMm: 1398, heightMm: 2070, quantity: 2, canRotate: false }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });
    assert.equal(fits.unplaced.length, 0);
    assert.equal(fits.panelsUsed, 1);
    assert.equal(fits.panels[0].placements.length, 2);

    const blocked = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 2800, heightMm: 2070, quantity: 1 }],
      pieces: [{ name: "Lateral", widthMm: 1399, heightMm: 2070, quantity: 2, canRotate: false }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });
    assert.equal(blocked.panels[0]?.placements.length ?? 0, 1);
    assert.equal(blocked.unplaced.length, 1);
  });

  it("fits two 1000x1000 pieces on a 1000x2000 panel when the blade is 0", () => {
    const result = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 1000, heightMm: 2000, quantity: 1 }],
      pieces: [{ name: "Piesa", widthMm: 1000, heightMm: 1000, quantity: 2, canRotate: true }],
      bladeThicknessMm: 0,
      variantIndex: 0,
    });
    assert.equal(result.unplaced.length, 0);
    assert.equal(result.panelsUsed, 1);
    assert.equal(result.panels[0].placements.length, 2);
  });

  it("keeps locked 700x500 pieces unrotated and uses rotation when allowed", () => {
    const locked = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 1200, heightMm: 800, quantity: 2 }],
      pieces: [{ name: "Raft", widthMm: 700, heightMm: 500, quantity: 2, canRotate: false }],
      bladeThicknessMm: 0,
      variantIndex: 0,
    });
    assert.equal(locked.panelsUsed, 2);
    assert.equal(locked.unplaced.length, 0);
    for (const panel of locked.panels) {
      for (const placement of panel.placements) {
        assert.equal(placement.rotated, false);
        assert.equal(placement.widthMm, 700);
        assert.equal(placement.heightMm, 500);
      }
    }

    const rotated = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 1200, heightMm: 800, quantity: 2 }],
      pieces: [{ name: "Raft", widthMm: 700, heightMm: 500, quantity: 2, canRotate: true }],
      bladeThicknessMm: 0,
      variantIndex: 0,
    });
    assert.equal(rotated.panelsUsed, 1);
    assert.equal(rotated.unplaced.length, 0);
  });

  it("keeps a leftover of at least 2196x2070 beside one 800x600 piece", () => {
    const result = optimizeCuts({
      panels: [{ name: "PAL", widthMm: 2800, heightMm: 2070, quantity: 1 }],
      pieces: [{ name: "Piesa", widthMm: 800, heightMm: 600, quantity: 1, canRotate: true }],
      bladeThicknessMm: 4,
      variantIndex: 0,
    });
    assert.equal(result.unplaced.length, 0);
    const largest = result.panels[0].leftovers.reduce(
      (max, rect) => Math.max(max, rect.widthMm * rect.heightMm),
      0,
    );
    assert.ok(largest >= 2196 * 2070);
  });

  it("keeps mixed-job panels cuttable by recursive through-cuts", () => {
    for (const pieces of [mixedOnePanelJob, mixedSecondJob, bestFitJob]) {
      const result = optimizeCuts(requestFor(pieces, 8));
      assert.equal(result.unplaced.length, 0);
      for (const panel of result.panels) {
        const rects = [
          ...panel.placements.map((piece) => ({
            x: piece.xMm,
            y: piece.yMm,
            w: piece.widthMm,
            h: piece.heightMm,
          })),
          ...panel.leftovers.map((rect) => ({
            x: rect.xMm,
            y: rect.yMm,
            w: rect.widthMm,
            h: rect.heightMm,
          })),
        ];
        assert.equal(splitByThroughCut(rects), true);
      }
    }
  });

  it("keeps variant 0 panel count at or below every later mixed-job variant", () => {
    for (const pieces of [mixedOnePanelJob, mixedSecondJob, bestFitJob]) {
      const first = optimizeCuts(requestFor(pieces, 8, 0));
      for (let index = 1; index < first.variantCount; index += 1) {
        const later = optimizeCuts(requestFor(pieces, 8, index));
        assert.ok(first.panelsUsed <= later.panelsUsed);
      }
    }
  });

  it("never swaps entered width and height on locked pieces", () => {
    for (const pieces of [mixedOnePanelJob, mixedSecondJob, bestFitJob]) {
      const first = optimizeCuts(requestFor(pieces, 8, 0));
      for (let index = 0; index < first.variantCount; index += 1) {
        const result = optimizeCuts(requestFor(pieces, 8, index));
        for (const panel of result.panels) {
          for (const placement of panel.placements) {
            const source = pieces.find((piece) => piece.name === placement.name);
            assert.ok(source);
            if (!source.canRotate) {
              assert.equal(placement.rotated, false);
              assert.equal(placement.widthMm, source.widthMm);
              assert.equal(placement.heightMm, source.heightMm);
            }
          }
        }
      }
    }
  });
});
