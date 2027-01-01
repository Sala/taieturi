import type {
  OptimizeRequest,
  OptimizeResult,
  PackedPanel,
  PanelInput,
  PieceInput,
  Placement,
} from "./types";

type FreeRect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

type ExpandedPiece = {
  name: string;
  width: number;
  height: number;
  canRotate: boolean;
};

type StockPanel = {
  name: string;
  width: number;
  height: number;
};

type Heuristic = "bssf" | "baf" | "blsf";
type SplitPolicy = "auto" | "horizontal" | "vertical";

type CandidateLayout = {
  result: OptimizeResult;
  score: number[];
  signature: string;
};

const MAX_EXPANDED_PIECES = 250;
const MAX_STOCK_PANELS = 80;
const USABLE_LEFTOVER_MIN_MM = 80;

export function optimizeCuts(request: OptimizeRequest): OptimizeResult {
  const blade = request.bladeThicknessMm;
  const pieces = expandPieces(request.pieces);
  const stock = expandStock(request.panels);

  if (pieces.length === 0) {
    return emptyResult(request.variantIndex);
  }

  const layouts = searchLayouts(stock, pieces, blade);
  if (layouts.length === 0) {
    return {
      ...emptyResult(request.variantIndex),
      unplaced: pieces.map((piece) => ({
        name: piece.name,
        widthMm: piece.width,
        heightMm: piece.height,
      })),
    };
  }

  const index = ((request.variantIndex % layouts.length) + layouts.length) % layouts.length;
  const chosen = layouts[index];
  return {
    ...chosen.result,
    variantIndex: index,
    variantCount: layouts.length,
  };
}

function emptyResult(variantIndex: number): OptimizeResult {
  return {
    variantIndex,
    variantCount: 1,
    panels: [],
    unplaced: [],
    panelsUsed: 0,
    pieceAreaM2: 0,
    panelAreaM2: 0,
    leftoverAreaM2: 0,
  };
}

function expandPieces(pieces: PieceInput[]): ExpandedPiece[] {
  const expanded: ExpandedPiece[] = [];
  for (const piece of pieces) {
    const quantity = Math.max(0, Math.floor(piece.quantity));
    for (let i = 0; i < quantity; i += 1) {
      if (expanded.length >= MAX_EXPANDED_PIECES) {
        return expanded;
      }
      expanded.push({
        name: piece.name,
        width: piece.widthMm,
        height: piece.heightMm,
        canRotate: piece.canRotate,
      });
    }
  }
  return expanded;
}

function expandStock(panels: PanelInput[]): StockPanel[] {
  const stock: StockPanel[] = [];
  for (const panel of panels) {
    const quantity = Math.max(0, Math.floor(panel.quantity));
    for (let i = 0; i < quantity; i += 1) {
      if (stock.length >= MAX_STOCK_PANELS) {
        return stock;
      }
      stock.push({
        name: panel.name || `${panel.widthMm}×${panel.heightMm}`,
        width: panel.widthMm,
        height: panel.heightMm,
      });
    }
  }
  return stock;
}

function searchLayouts(
  stock: StockPanel[],
  pieces: ExpandedPiece[],
  blade: number,
): CandidateLayout[] {
  const layouts: CandidateLayout[] = [];
  const seen = new Set<string>();
  const sorts: Array<(a: ExpandedPiece, b: ExpandedPiece) => number> = [
    (a, b) => b.width * b.height - a.width * a.height,
    (a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height),
    (a, b) => b.width + b.height - (a.width + a.height),
    (a, b) => b.width - a.width || b.height - a.height,
    (a, b) => b.height - a.height || b.width - a.width,
  ];
  const heuristics: Heuristic[] = ["bssf", "baf", "blsf"];
  const splits: SplitPolicy[] = ["auto", "horizontal", "vertical"];
  const stockOrders: StockPanel[][] = [
    stock,
    [...stock].sort((a, b) => b.width * b.height - a.width * a.height),
    [...stock].sort((a, b) => a.width * a.height - b.width * b.height),
  ];

  for (const bestFit of [false, true]) {
    for (const stockOrder of stockOrders) {
      for (const sort of sorts) {
        const ordered = [...pieces].sort(sort);
        for (const heuristic of heuristics) {
          for (const split of splits) {
            rememberLayout(
              layouts,
              seen,
              packAll(stockOrder, ordered, blade, heuristic, split, bestFit),
            );
          }
        }
      }
    }
  }

  for (let seed = 1; seed <= 18; seed += 1) {
    const shuffled = shufflePieces(pieces, seed);
    const stockOrder = seed % 2 === 0 ? stockOrders[1] : stock;
    rememberLayout(
      layouts,
      seen,
      packAll(stockOrder, shuffled, blade, heuristics[seed % 3], splits[seed % 3], false),
    );
  }

  layouts.sort(compareLayouts);
  return layouts.slice(0, 12);
}

function rememberLayout(
  layouts: CandidateLayout[],
  seen: Set<string>,
  result: OptimizeResult,
): void {
  const signature = layoutSignature(result);
  if (seen.has(signature)) {
    return;
  }
  seen.add(signature);
  layouts.push({
    result,
    score: scoreLayout(result),
    signature,
  });
}

function packAll(
  stock: StockPanel[],
  pieces: ExpandedPiece[],
  blade: number,
  heuristic: Heuristic,
  split: SplitPolicy,
  bestFit: boolean,
): OptimizeResult {
  const remaining = [...pieces];
  const packed: PackedPanel[] = [];

  for (const panel of stock) {
    if (remaining.length === 0) {
      break;
    }
    const packedPanel = packPanel(panel, remaining, blade, heuristic, split, bestFit);
    if (packedPanel.placements.length === 0) {
      continue;
    }
    packed.push(packedPanel.panel);
    remaining.splice(0, remaining.length, ...packedPanel.unplaced);
  }

  return summarize(packed, remaining);
}

function packPanel(
  stock: StockPanel,
  pieces: ExpandedPiece[],
  blade: number,
  heuristic: Heuristic,
  split: SplitPolicy,
  bestFit: boolean,
): { panel: PackedPanel; placements: Placement[]; unplaced: ExpandedPiece[] } {
  const free: FreeRect[] = [{ x: 0, y: 0, w: stock.width, h: stock.height }];
  const placements: Placement[] = [];
  const remaining = [...pieces];
  const unplaced: ExpandedPiece[] = [];

  while (remaining.length > 0) {
    let chosenIndex = -1;
    let choice: {
      rect: FreeRect;
      width: number;
      height: number;
      rotated: boolean;
      score: number;
    } | null = null;

    if (bestFit) {
      for (let i = 0; i < remaining.length; i += 1) {
        const candidate = findPlacement(free, remaining[i], blade, heuristic);
        if (!candidate) {
          continue;
        }
        if (
          !choice ||
          candidate.score < choice.score ||
          (candidate.score === choice.score && candidate.rect.y < choice.rect.y)
        ) {
          chosenIndex = i;
          choice = candidate;
        }
      }
      if (!choice || chosenIndex < 0) {
        unplaced.push(...remaining);
        break;
      }
    } else {
      choice = findPlacement(free, remaining[0], blade, heuristic);
      chosenIndex = 0;
      if (!choice) {
        unplaced.push(remaining[0]);
        remaining.splice(0, 1);
        continue;
      }
    }

    const piece = remaining[chosenIndex];
    remaining.splice(chosenIndex, 1);
    placements.push({
      name: piece.name,
      xMm: choice.rect.x,
      yMm: choice.rect.y,
      widthMm: choice.width,
      heightMm: choice.height,
      rotated: choice.rotated,
    });
    splitFreeRect(free, choice.rect, choice.width, choice.height, blade, split);
  }

  const leftovers = free
    .filter((rect) => rect.w > 0 && rect.h > 0)
    .map((rect) => ({
      xMm: rect.x,
      yMm: rect.y,
      widthMm: rect.w,
      heightMm: rect.h,
    }));

  return {
    placements,
    unplaced,
    panel: {
      stockName: stock.name,
      widthMm: stock.width,
      heightMm: stock.height,
      placements,
      leftovers,
    },
  };
}

function findPlacement(
  free: FreeRect[],
  piece: ExpandedPiece,
  blade: number,
  heuristic: Heuristic,
): { rect: FreeRect; width: number; height: number; rotated: boolean; score: number } | null {
  const orientations: Array<{ width: number; height: number; rotated: boolean }> = [
    { width: piece.width, height: piece.height, rotated: false },
  ];
  if (piece.canRotate && piece.width !== piece.height) {
    orientations.push({ width: piece.height, height: piece.width, rotated: true });
  }

  let best: {
    rect: FreeRect;
    width: number;
    height: number;
    rotated: boolean;
    score: number;
  } | null = null;

  for (const rect of free) {
    for (const orientation of orientations) {
      if (
        remainingAfterCut(rect.w, orientation.width, blade) === null ||
        remainingAfterCut(rect.h, orientation.height, blade) === null
      ) {
        continue;
      }
      const leftoverW = rect.w - orientation.width;
      const leftoverH = rect.h - orientation.height;
      const shortSide = Math.min(leftoverW, leftoverH);
      const longSide = Math.max(leftoverW, leftoverH);
      const area = rect.w * rect.h - orientation.width * orientation.height;
      const score =
        heuristic === "bssf" ? shortSide : heuristic === "blsf" ? longSide : area;
      if (!best || score < best.score || (score === best.score && rect.y < best.rect.y)) {
        best = { rect, ...orientation, score };
      }
    }
  }

  return best;
}

function splitFreeRect(
  free: FreeRect[],
  used: FreeRect,
  pieceW: number,
  pieceH: number,
  blade: number,
  policy: SplitPolicy,
): void {
  const index = free.indexOf(used);
  if (index >= 0) {
    free.splice(index, 1);
  }

  const remainW = remainingAfterCut(used.w, pieceW, blade) ?? 0;
  const remainH = remainingAfterCut(used.h, pieceH, blade) ?? 0;
  const rightX = used.x + pieceW + (remainW > 0 || used.w !== pieceW ? blade : 0);
  const bottomY = used.y + pieceH + (remainH > 0 || used.h !== pieceH ? blade : 0);

  const horizontalFirst = chooseHorizontalSplit(used, remainW, remainH, policy);

  if (horizontalFirst) {
    if (remainH > 0) {
      free.push({ x: used.x, y: bottomY, w: used.w, h: remainH });
    }
    if (remainW > 0) {
      free.push({ x: rightX, y: used.y, w: remainW, h: pieceH });
    }
  } else {
    if (remainW > 0) {
      free.push({ x: rightX, y: used.y, w: remainW, h: used.h });
    }
    if (remainH > 0) {
      free.push({ x: used.x, y: bottomY, w: pieceW, h: remainH });
    }
  }
}

function chooseHorizontalSplit(
  used: FreeRect,
  remainW: number,
  remainH: number,
  policy: SplitPolicy,
): boolean {
  if (policy === "horizontal") {
    return true;
  }
  if (policy === "vertical") {
    return false;
  }
  if (remainW === 0) {
    return true;
  }
  if (remainH === 0) {
    return false;
  }
  const horizontalShort = Math.min(used.w, remainH);
  const verticalShort = Math.min(remainW, used.h);
  if (horizontalShort !== verticalShort) {
    return horizontalShort > verticalShort;
  }
  return remainW <= remainH;
}

export function remainingAfterCut(
  freeSize: number,
  pieceSize: number,
  blade: number,
): number | null {
  if (pieceSize > freeSize) {
    return null;
  }
  if (pieceSize === freeSize) {
    return 0;
  }
  if (pieceSize + blade > freeSize) {
    return null;
  }
  return freeSize - pieceSize - blade;
}

function summarize(panels: PackedPanel[], unplaced: ExpandedPiece[]): OptimizeResult {
  const pieceAreaMm2 = panels.reduce(
    (sum, panel) =>
      sum + panel.placements.reduce((inner, piece) => inner + piece.widthMm * piece.heightMm, 0),
    0,
  );
  const panelAreaMm2 = panels.reduce((sum, panel) => sum + panel.widthMm * panel.heightMm, 0);
  const leftoverAreaMm2 = panels.reduce(
    (sum, panel) =>
      sum + panel.leftovers.reduce((inner, rect) => inner + rect.widthMm * rect.heightMm, 0),
    0,
  );

  return {
    variantIndex: 0,
    variantCount: 1,
    panels,
    unplaced: unplaced.map((piece) => ({
      name: piece.name,
      widthMm: piece.width,
      heightMm: piece.height,
    })),
    panelsUsed: panels.length,
    pieceAreaM2: mm2ToM2(pieceAreaMm2),
    panelAreaM2: mm2ToM2(panelAreaMm2),
    leftoverAreaM2: mm2ToM2(leftoverAreaMm2),
  };
}

function scoreLayout(result: OptimizeResult): number[] {
  const leftovers = result.panels.flatMap((panel) => panel.leftovers);
  const usableRects = leftovers.filter(
    (rect) => Math.min(rect.widthMm, rect.heightMm) >= USABLE_LEFTOVER_MIN_MM,
  );
  const largestUsable = usableRects.reduce(
    (max, rect) => Math.max(max, rect.widthMm * rect.heightMm),
    0,
  );
  const largest = leftovers.reduce(
    (max, rect) => Math.max(max, rect.widthMm * rect.heightMm),
    0,
  );
  const usable = usableRects.reduce((sum, rect) => sum + rect.widthMm * rect.heightMm, 0);
  return [
    result.unplaced.length,
    result.panelsUsed,
    -largestUsable,
    -largest,
    -usable,
    leftovers.length,
  ];
}

function compareLayouts(a: CandidateLayout, b: CandidateLayout): number {
  for (let i = 0; i < a.score.length; i += 1) {
    if (a.score[i] !== b.score[i]) {
      return a.score[i] - b.score[i];
    }
  }
  return 0;
}

function layoutSignature(result: OptimizeResult): string {
  return result.panels
    .map((panel) => {
      const pieces = panel.placements
        .map(
          (piece) =>
            `${piece.name}:${piece.xMm},${piece.yMm},${piece.widthMm}x${piece.heightMm}`,
        )
        .sort()
        .join("|");
      return `${panel.widthMm}x${panel.heightMm}:${pieces}`;
    })
    .join(";");
}

function shufflePieces(pieces: ExpandedPiece[], seed: number): ExpandedPiece[] {
  const copy = [...pieces];
  let state = seed * 9973 + 17;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    state = (state * 48271) % 2147483647;
    const j = state % (i + 1);
    const current = copy[i];
    copy[i] = copy[j];
    copy[j] = current;
  }
  return copy;
}

function mm2ToM2(areaMm2: number): number {
  return Math.round((areaMm2 / 1_000_000) * 1000) / 1000;
}
