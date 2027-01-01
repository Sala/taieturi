export type LeftoverTexture = "diagonal" | "dots";
export type LengthUnit = "mm" | "cm" | "m";

export type Settings = {
  panelWidthMm: number;
  panelHeightMm: number;
  bladeThicknessMm: number;
  leftoverTexture: LeftoverTexture;
  lengthUnit: LengthUnit;
  showPieceNames: boolean;
};

export type PanelInput = {
  name: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
};

export type PieceInput = {
  name: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  canRotate: boolean;
};

export type OptimizeRequest = {
  panels: PanelInput[];
  pieces: PieceInput[];
  bladeThicknessMm: number;
  variantIndex: number;
};

export type Placement = {
  name: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotated: boolean;
};

export type LeftoverRect = {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
};

export type PackedPanel = {
  stockName: string;
  widthMm: number;
  heightMm: number;
  placements: Placement[];
  leftovers: LeftoverRect[];
};

export type UnplacedPiece = {
  name: string;
  widthMm: number;
  heightMm: number;
};

export type OptimizeResult = {
  variantIndex: number;
  variantCount: number;
  panels: PackedPanel[];
  unplaced: UnplacedPiece[];
  panelsUsed: number;
  pieceAreaM2: number;
  panelAreaM2: number;
  leftoverAreaM2: number;
};
