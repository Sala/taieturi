import type { LengthUnit } from "../shared/types";

const MM_PER_UNIT: Record<LengthUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
};

const AREA_FROM_M2: Record<LengthUnit, number> = {
  mm: 1_000_000,
  cm: 10_000,
  m: 1,
};

export function parseLengthUnit(value: unknown): LengthUnit {
  return value === "cm" || value === "m" ? value : "mm";
}

export function unitName(unit: LengthUnit): string {
  if (unit === "cm") {
    return "centimetri";
  }
  if (unit === "m") {
    return "metri";
  }
  return "milimetri";
}

export function mmToUnit(mm: number, unit: LengthUnit): number {
  return mm / MM_PER_UNIT[unit];
}

export function unitToMm(value: number, unit: LengthUnit): number {
  return value * MM_PER_UNIT[unit];
}

export function formatLength(mm: number, unit: LengthUnit): string {
  return formatMeasure(mmToUnit(mm, unit));
}

export function formatAreaFromMm2(areaMm2: number, unit: LengthUnit): string {
  return `${formatMeasure((areaMm2 / 1_000_000) * AREA_FROM_M2[unit])} ${unit}²`;
}

export function lengthInputStep(unit: LengthUnit): string {
  if (unit === "cm") {
    return "0.1";
  }
  if (unit === "m") {
    return "0.001";
  }
  return "1";
}

export function bladeInputStep(unit: LengthUnit): string {
  if (unit === "cm") {
    return "0.01";
  }
  if (unit === "m") {
    return "0.0001";
  }
  return "0.1";
}

export function lengthInputMin(unit: LengthUnit, allowZero: boolean): string {
  if (allowZero) {
    return "0";
  }
  return lengthInputStep(unit);
}

export function readLengthMm(raw: string, unit: LengthUnit): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || raw.trim() === "") {
    return 0;
  }
  return Math.round(unitToMm(value, unit));
}

export function readBladeMm(raw: string, unit: LengthUnit): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return Number.NaN;
  }
  return Math.round(unitToMm(value, unit) * 10) / 10;
}

function formatMeasure(value: number): string {
  if (!Number.isFinite(value)) {
    return "";
  }
  const rounded = Math.round(value * 1_000_000) / 1_000_000;
  return String(rounded);
}
