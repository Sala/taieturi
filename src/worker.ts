import { optimizeCuts } from "../shared/optimizer";
import type {
  LeftoverTexture,
  LengthUnit,
  OptimizeRequest,
  PanelInput,
  PieceInput,
  Settings,
} from "../shared/types";
import { resolveIdentity } from "./identity";

const DEFAULT_SETTINGS: Settings = {
  panelWidthMm: 2800,
  panelHeightMm: 2070,
  bladeThicknessMm: 4,
  leftoverTexture: "diagonal",
  lengthUnit: "mm",
  showPieceNames: false,
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    try {
      const identity = await resolveIdentity(request, env);
      if (!identity) {
        return json(
          {
            error:
              "Autentificarea Cloudflare Access lipsește. Configurează Access și variabilele TEAM_DOMAIN și POLICY_AUD.",
          },
          401,
        );
      }

      if (url.pathname === "/api/me" && request.method === "GET") {
        return json({
          email: identity.email,
          source: identity.source,
          name: identity.name,
          pictureUrl: identity.pictureUrl,
          logoutUrl: identity.logoutUrl,
        });
      }

      if (url.pathname === "/api/settings" && request.method === "GET") {
        return json(await readSettings(env.DB, identity.email));
      }

      if (url.pathname === "/api/settings" && request.method === "PUT") {
        const body = await request.json();
        const settings = parseSettings(body);
        if (!settings) {
          return json({ error: "Setările trimise nu sunt valide." }, 400);
        }
        await writeSettings(env.DB, identity.email, settings);
        return json(settings);
      }

      if (url.pathname === "/api/optimize" && request.method === "POST") {
        const body = await request.json();
        const parsed = parseOptimizeRequest(body);
        if (!parsed) {
          return json({ error: "Datele pentru optimizare nu sunt valide." }, 400);
        }
        return json(optimizeCuts(parsed));
      }

      if (url.pathname === "/api/history" && request.method === "GET") {
        return json(await listHistory(env.DB, identity.email));
      }

      if (url.pathname === "/api/history" && request.method === "POST") {
        const body = (await request.json()) as { title?: unknown; payload?: unknown };
        if (typeof body.title !== "string" || body.payload === undefined) {
          return json({ error: "Istoricul cere un titlu și varianta aleasă." }, 400);
        }
        const saved = await saveHistory(env.DB, identity.email, body.title, body.payload);
        return json(saved, 201);
      }

      const historyMatch = url.pathname.match(/^\/api\/history\/([^/]+)$/);
      if (historyMatch && request.method === "GET") {
        const item = await readHistoryItem(env.DB, identity.email, historyMatch[1]);
        if (!item) {
          return json({ error: "Varianta cerută nu există în istoricul tău." }, 404);
        }
        return json(item);
      }

      return json({ error: "Ruta cerută nu există." }, 404);
    } catch (error) {
      console.error(
        JSON.stringify({
          message: "request failed",
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return json({ error: "Cererea nu a putut fi procesată." }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function readSettings(db: D1Database, email: string): Promise<Settings> {
  const row = await db
    .prepare(
      `SELECT panel_width_mm, panel_height_mm, blade_thickness_mm, leftover_texture, length_unit, show_piece_names
       FROM settings WHERE email = ?`,
    )
    .bind(email)
    .first<{
      panel_width_mm: number;
      panel_height_mm: number;
      blade_thickness_mm: number;
      leftover_texture: LeftoverTexture;
      length_unit: LengthUnit;
      show_piece_names: number;
    }>();

  if (!row) {
    return DEFAULT_SETTINGS;
  }

  return {
    panelWidthMm: row.panel_width_mm,
    panelHeightMm: row.panel_height_mm,
    bladeThicknessMm: row.blade_thickness_mm,
    leftoverTexture: row.leftover_texture,
    lengthUnit: row.length_unit === "cm" || row.length_unit === "m" ? row.length_unit : "mm",
    showPieceNames: row.show_piece_names === 1,
  };
}

async function writeSettings(db: D1Database, email: string, settings: Settings): Promise<void> {
  await db
    .prepare(
      `INSERT INTO settings (
         email, panel_width_mm, panel_height_mm, blade_thickness_mm, leftover_texture, length_unit, show_piece_names, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         panel_width_mm = excluded.panel_width_mm,
         panel_height_mm = excluded.panel_height_mm,
         blade_thickness_mm = excluded.blade_thickness_mm,
         leftover_texture = excluded.leftover_texture,
         length_unit = excluded.length_unit,
         show_piece_names = excluded.show_piece_names,
         updated_at = excluded.updated_at`,
    )
    .bind(
      email,
      settings.panelWidthMm,
      settings.panelHeightMm,
      settings.bladeThicknessMm,
      settings.leftoverTexture,
      settings.lengthUnit,
      settings.showPieceNames ? 1 : 0,
      new Date().toISOString(),
    )
    .run();
}

async function listHistory(db: D1Database, email: string) {
  const result = await db
    .prepare(
      `SELECT id, created_at, title FROM cut_history
       WHERE email = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .bind(email)
    .all<{ id: string; created_at: string; title: string }>();

  return (result.results ?? []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    title: row.title,
  }));
}

async function saveHistory(
  db: D1Database,
  email: string,
  title: string,
  payload: unknown,
) {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO cut_history (id, email, created_at, title, payload)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(id, email, createdAt, title.slice(0, 120), JSON.stringify(payload))
    .run();
  return { id, createdAt, title: title.slice(0, 120) };
}

async function readHistoryItem(db: D1Database, email: string, id: string) {
  const row = await db
    .prepare(
      `SELECT id, created_at, title, payload FROM cut_history
       WHERE email = ? AND id = ?`,
    )
    .bind(email, id)
    .first<{ id: string; created_at: string; title: string; payload: string }>();

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    createdAt: row.created_at,
    title: row.title,
    payload: JSON.parse(row.payload) as unknown,
  };
}

function parseSettings(body: unknown): Settings | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const value = body as Record<string, unknown>;
  const panelWidthMm = asPositiveInt(value.panelWidthMm);
  const panelHeightMm = asPositiveInt(value.panelHeightMm);
  const bladeThicknessMm = asNonNegativeNumber(value.bladeThicknessMm);
  const leftoverTexture = value.leftoverTexture;
  const lengthUnit =
    value.lengthUnit === undefined || value.lengthUnit === "mm"
      ? "mm"
      : value.lengthUnit === "cm" || value.lengthUnit === "m"
        ? value.lengthUnit
        : null;
  const showPieceNames =
    value.showPieceNames === undefined || value.showPieceNames === false
      ? false
      : value.showPieceNames === true
        ? true
        : null;
  if (
    panelWidthMm === null ||
    panelHeightMm === null ||
    bladeThicknessMm === null ||
    (leftoverTexture !== "diagonal" && leftoverTexture !== "dots") ||
    lengthUnit === null ||
    showPieceNames === null
  ) {
    return null;
  }
  return { panelWidthMm, panelHeightMm, bladeThicknessMm, leftoverTexture, lengthUnit, showPieceNames };
}

function parseOptimizeRequest(body: unknown): OptimizeRequest | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const value = body as Record<string, unknown>;
  const bladeThicknessMm = asNonNegativeNumber(value.bladeThicknessMm);
  const variantIndex = typeof value.variantIndex === "number" ? value.variantIndex : 0;
  if (bladeThicknessMm === null || !Array.isArray(value.panels) || !Array.isArray(value.pieces)) {
    return null;
  }

  const panels: PanelInput[] = [];
  for (const item of value.panels) {
    const panel = parsePanel(item);
    if (!panel) {
      return null;
    }
    panels.push(panel);
  }

  const pieces: PieceInput[] = [];
  for (const item of value.pieces) {
    const piece = parsePiece(item);
    if (!piece) {
      return null;
    }
    pieces.push(piece);
  }

  return { panels, pieces, bladeThicknessMm, variantIndex };
}

function parsePanel(item: unknown): PanelInput | null {
  if (!item || typeof item !== "object") {
    return null;
  }
  const value = item as Record<string, unknown>;
  const widthMm = asPositiveInt(value.widthMm);
  const heightMm = asPositiveInt(value.heightMm);
  const quantity = asPositiveInt(value.quantity);
  if (widthMm === null || heightMm === null || quantity === null) {
    return null;
  }
  return {
    name: typeof value.name === "string" ? value.name.slice(0, 80) : "",
    widthMm,
    heightMm,
    quantity,
  };
}

function parsePiece(item: unknown): PieceInput | null {
  if (!item || typeof item !== "object") {
    return null;
  }
  const value = item as Record<string, unknown>;
  const widthMm = asPositiveInt(value.widthMm);
  const heightMm = asPositiveInt(value.heightMm);
  const quantity = asPositiveInt(value.quantity);
  if (widthMm === null || heightMm === null || quantity === null) {
    return null;
  }
  return {
    name: typeof value.name === "string" ? value.name.trim().slice(0, 80) : "",
    widthMm,
    heightMm,
    quantity,
    canRotate: value.canRotate !== false,
  };
}

function asPositiveInt(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  const rounded = Math.round(value);
  return rounded > 0 ? rounded : null;
}

function asNonNegativeNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}
