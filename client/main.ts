import type {
  LeftoverTexture,
  OptimizeResult,
  PackedPanel,
  PanelInput,
  PieceInput,
  Settings,
} from "../shared/types";

type HistoryItem = { id: string; createdAt: string; title: string };
type Me = { email: string; source: "access" | "local" };

const state = {
  me: null as Me | null,
  settings: {
    panelWidthMm: 2800,
    panelHeightMm: 2070,
    bladeThicknessMm: 4,
    leftoverTexture: "diagonal" as LeftoverTexture,
  },
  panels: [] as PanelInput[],
  pieces: [] as PieceInput[],
  result: null as OptimizeResult | null,
  variantIndex: 0,
  history: [] as HistoryItem[],
  error: "",
  busy: false,
};

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) {
  throw new Error("Lipsește rădăcina aplicației.");
}
const app: HTMLDivElement = root;

void boot();

async function boot(): Promise<void> {
  try {
    state.me = await api<Me>("/api/me");
    state.settings = await api<Settings>("/api/settings");
    state.history = await api<HistoryItem[]>("/api/history");
    state.panels = [
      {
        name: "PAL",
        widthMm: state.settings.panelWidthMm,
        heightMm: state.settings.panelHeightMm,
        quantity: 4,
      },
    ];
    state.pieces = [
      { name: "Laterală", widthMm: 800, heightMm: 400, quantity: 2, canRotate: true },
    ];
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Aplicația nu a putut porni.";
  }
  render();
}

function render(): void {
  app.innerHTML = `
    <header class="topbar">
      <div>
        <h1>Tăieturi PAL</h1>
        <p class="lede">Introdu panourile și piesele în milimetri. Optimizatorul caută cât mai puține panouri, apoi resturi compacte.</p>
      </div>
      <div class="meta">
        ${state.me ? `Conectat: ${escapeHtml(state.me.email)}` : "Neconectat"}
        ${state.me?.source === "local" ? "<br>Identitate locală de probă" : ""}
      </div>
    </header>
    ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
    <div class="layout">
      <div class="forms no-print">
        ${settingsForm()}
        ${panelsForm()}
        ${piecesForm()}
        ${historyCard()}
      </div>
      <section class="result-card">
        ${resultView()}
      </section>
    </div>
  `;
  bindEvents();
}

function settingsForm(): string {
  return `
    <form class="panel" id="settings-form">
      <h2>Setări</h2>
      <div class="stack">
        <label>Lățime panou implicit (mm)
          <input name="panelWidthMm" type="number" min="1" value="${state.settings.panelWidthMm}" />
        </label>
        <label>Înălțime panou implicit (mm)
          <input name="panelHeightMm" type="number" min="1" value="${state.settings.panelHeightMm}" />
        </label>
        <label>Grosime lamă (mm)
          <input name="bladeThicknessMm" type="number" min="0" step="0.1" value="${state.settings.bladeThicknessMm}" />
        </label>
        <label>Textură rest
          <select name="leftoverTexture">
            <option value="diagonal" ${state.settings.leftoverTexture === "diagonal" ? "selected" : ""}>Linii oblice</option>
            <option value="dots" ${state.settings.leftoverTexture === "dots" ? "selected" : ""}>Puncte</option>
          </select>
        </label>
        <button type="submit">Salvează setările</button>
      </div>
    </form>
  `;
}

function panelsForm(): string {
  return `
    <section class="panel">
      <h2>Panouri</h2>
      <p class="hint">Cantitățile sunt stocul disponibil. Dimensiunile sunt în milimetri.</p>
      <div class="stack" id="panel-list">
        ${state.panels.map((panel, index) => panelRow(panel, index)).join("")}
      </div>
      <div class="actions" style="margin-top:12px">
        <button type="button" class="secondary" id="add-panel">Adaugă panou</button>
      </div>
    </section>
  `;
}

function piecesForm(): string {
  return `
    <section class="panel">
      <h2>Piese</h2>
      <p class="hint">Piesele se taie la cota introdusă. Debifează rotirea când fibra trebuie păstrată.</p>
      <div class="stack" id="piece-list">
        ${state.pieces.map((piece, index) => pieceRow(piece, index)).join("")}
      </div>
      <div class="actions" style="margin-top:12px">
        <button type="button" class="secondary" id="add-piece">Adaugă piesă</button>
        <button type="button" id="optimize">Calculează tăierea</button>
      </div>
    </section>
  `;
}

function panelRow(panel: PanelInput, index: number): string {
  return `
    <div class="panel-row" data-panel="${index}">
      <label>Nume<input data-field="name" value="${escapeHtml(panel.name)}" /></label>
      <label>Lățime<input data-field="widthMm" type="number" min="1" value="${panel.widthMm}" /></label>
      <label>Înălțime<input data-field="heightMm" type="number" min="1" value="${panel.heightMm}" /></label>
      <label>Buc<input data-field="quantity" type="number" min="1" value="${panel.quantity}" /></label>
      <button type="button" class="ghost" data-remove-panel="${index}">Șterge</button>
    </div>
  `;
}

function pieceRow(piece: PieceInput, index: number): string {
  return `
    <div class="piece-row" data-piece="${index}">
      <label>Nume<input data-field="name" value="${escapeHtml(piece.name)}" /></label>
      <label>Lățime<input data-field="widthMm" type="number" min="1" value="${piece.widthMm}" /></label>
      <label>Înălțime<input data-field="heightMm" type="number" min="1" value="${piece.heightMm}" /></label>
      <label>Buc<input data-field="quantity" type="number" min="1" value="${piece.quantity}" /></label>
      <label>Rotire
        <input data-field="canRotate" type="checkbox" ${piece.canRotate ? "checked" : ""} />
      </label>
      <button type="button" class="ghost" data-remove-piece="${index}">Șterge</button>
    </div>
  `;
}

function historyCard(): string {
  return `
    <section class="history-card">
      <h2>Istoric</h2>
      <p class="hint">Se salvează doar varianta aleasă și tipărită.</p>
      <div class="history-list">
        ${
          state.history.length === 0
            ? "<p class='hint'>Nu există tăieri salvate.</p>"
            : state.history
                .map(
                  (item) => `
                    <div class="history-item">
                      <div>
                        <strong>${escapeHtml(item.title)}</strong>
                        <div class="meta">${formatDate(item.createdAt)}</div>
                      </div>
                      <button type="button" class="ghost" data-history="${item.id}">Deschide</button>
                    </div>
                  `,
                )
                .join("")
        }
      </div>
    </section>
  `;
}

function resultView(): string {
  if (!state.result) {
    return `
      <h2>Plan de tăiere</h2>
      <p class="hint">Completează panourile și piesele, apoi calculează. Piesele apar pline, restul folosește textura aleasă.</p>
    `;
  }

  const result = state.result;
  return `
    <div class="print-only">
      <h1>Tăieturi PAL</h1>
      <p>${escapeHtml(state.me?.email ?? "")} · ${formatDate(new Date().toISOString())}</p>
    </div>
    <div class="toolbar no-print">
      <button type="button" id="recalculate" class="secondary">Altă variantă</button>
      <button type="button" id="print">Tipărește varianta</button>
    </div>
    <h2>Plan de tăiere</h2>
    <p class="meta">
      Varianta ${result.variantIndex + 1} din ${result.variantCount}.
      Panouri folosite: ${result.panelsUsed}.
      Arie piese: ${result.pieceAreaM2} m².
      Arie panouri: ${result.panelAreaM2} m².
      Rest: ${result.leftoverAreaM2} m².
    </p>
    ${
      result.unplaced.length
        ? `<p class="error">Piese neplasate: ${result.unplaced
            .map((piece) => `${escapeHtml(piece.name)} ${piece.widthMm}×${piece.heightMm}`)
            .join(", ")}</p>`
        : ""
    }
    <div class="legend">
      <span><i class="swatch piece"></i>Piesă tăiată</span>
      <span>Rest: ${state.settings.leftoverTexture === "dots" ? "puncte" : "linii oblice"}</span>
    </div>
    <div class="cut-board">
      ${result.panels.map((panel, index) => panelSvg(panel, index)).join("")}
    </div>
  `;
}

function panelSvg(panel: PackedPanel, index: number): string {
  const pad = 16;
  const maxW = 720;
  const scale = Math.min(maxW / panel.widthMm, 420 / panel.heightMm);
  const width = panel.widthMm * scale + pad * 2;
  const height = panel.heightMm * scale + pad * 2;
  const patternId = `rest-${index}`;
  const texture = leftoverPattern(patternId, state.settings.leftoverTexture);

  const leftovers = panel.leftovers
    .map((rect) => {
      const x = pad + rect.xMm * scale;
      const y = pad + rect.yMm * scale;
      return `<rect x="${x}" y="${y}" width="${rect.widthMm * scale}" height="${rect.heightMm * scale}" fill="url(#${patternId})" stroke="#8a8170" />`;
    })
    .join("");

  const pieces = panel.placements
    .map((piece) => {
      const x = pad + piece.xMm * scale;
      const y = pad + piece.yMm * scale;
      const w = piece.widthMm * scale;
      const h = piece.heightMm * scale;
      const label = `${piece.name} ${piece.widthMm}×${piece.heightMm}`;
      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#d7e4c8" stroke="#2c3b28" />
        <text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" dominant-baseline="middle" font-size="${Math.max(10, Math.min(16, w / 8))}" fill="#1f241c">${escapeHtml(label)}</text>
      `;
    })
    .join("");

  return `
    <figure>
      <figcaption>Panou ${index + 1}: ${escapeHtml(panel.stockName)} · ${panel.widthMm}×${panel.heightMm} mm</figcaption>
      <svg class="board-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Panou ${index + 1}">
        <defs>${texture}</defs>
        <rect x="${pad}" y="${pad}" width="${panel.widthMm * scale}" height="${panel.heightMm * scale}" fill="#cfc6b4" stroke="#2c3b28" />
        ${leftovers}
        ${pieces}
      </svg>
    </figure>
  `;
}

function leftoverPattern(id: string, texture: LeftoverTexture): string {
  if (texture === "dots") {
    return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#6d675c" /></pattern>`;
  }
  return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#6d675c" stroke-width="1.4" /></pattern>`;
}

function bindEvents(): void {
  document.querySelector("#settings-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void saveSettings(event.currentTarget as HTMLFormElement);
  });
  document.querySelector("#add-panel")?.addEventListener("click", () => {
    readForms();
    state.panels.push({
      name: "PAL",
      widthMm: state.settings.panelWidthMm,
      heightMm: state.settings.panelHeightMm,
      quantity: 1,
    });
    render();
  });
  document.querySelector("#add-piece")?.addEventListener("click", () => {
    readForms();
    state.pieces.push({ name: "Piesă", widthMm: 400, heightMm: 300, quantity: 1, canRotate: true });
    render();
  });
  document.querySelector("#optimize")?.addEventListener("click", () => {
    void runOptimize(0);
  });
  document.querySelector("#recalculate")?.addEventListener("click", () => {
    void runOptimize(state.variantIndex + 1);
  });
  document.querySelector("#print")?.addEventListener("click", () => {
    void printChosen();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-remove-panel]").forEach((button) => {
    button.addEventListener("click", () => {
      readForms();
      state.panels.splice(Number(button.dataset.removePanel), 1);
      render();
    });
  });
  document.querySelectorAll<HTMLButtonElement>("[data-remove-piece]").forEach((button) => {
    button.addEventListener("click", () => {
      readForms();
      state.pieces.splice(Number(button.dataset.removePiece), 1);
      render();
    });
  });
  document.querySelectorAll<HTMLButtonElement>("[data-history]").forEach((button) => {
    button.addEventListener("click", () => {
      void openHistory(button.dataset.history ?? "");
    });
  });
}

async function saveSettings(form: HTMLFormElement): Promise<void> {
  const data = new FormData(form);
  const settings: Settings = {
    panelWidthMm: Number(data.get("panelWidthMm")),
    panelHeightMm: Number(data.get("panelHeightMm")),
    bladeThicknessMm: Number(data.get("bladeThicknessMm")),
    leftoverTexture: data.get("leftoverTexture") === "dots" ? "dots" : "diagonal",
  };
  try {
    state.settings = await api<Settings>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
    state.error = "";
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Setările nu au fost salvate.";
  }
  render();
}

async function runOptimize(variantIndex: number): Promise<void> {
  readForms();
  readSettingsForm();
  state.busy = true;
  try {
    state.result = await api<OptimizeResult>("/api/optimize", {
      method: "POST",
      body: JSON.stringify({
        panels: state.panels,
        pieces: state.pieces,
        bladeThicknessMm: state.settings.bladeThicknessMm,
        variantIndex,
      }),
    });
    state.variantIndex = state.result.variantIndex;
    state.error = "";
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Calculul a eșuat.";
  }
  render();
}

async function printChosen(): Promise<void> {
  if (!state.result) {
    return;
  }
  try {
    await api("/api/history", {
      method: "POST",
      body: JSON.stringify({
        title: `Tăiere ${state.result.panelsUsed} ${state.result.panelsUsed === 1 ? "panou" : "panouri"}`,
        payload: {
          settings: state.settings,
          panels: state.panels,
          pieces: state.pieces,
          result: state.result,
        },
      }),
    });
    state.history = await api<HistoryItem[]>("/api/history");
    state.error = "";
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Istoricul nu a putut fi salvat.";
    render();
    return;
  }
  render();
  window.print();
}

async function openHistory(id: string): Promise<void> {
  try {
    const item = await api<{
      payload: {
        settings: Settings;
        panels: PanelInput[];
        pieces: PieceInput[];
        result: OptimizeResult;
      };
    }>(`/api/history/${id}`);
    state.settings = item.payload.settings;
    state.panels = item.payload.panels;
    state.pieces = item.payload.pieces;
    state.result = item.payload.result;
    state.variantIndex = item.payload.result.variantIndex;
    state.error = "";
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Istoricul nu a putut fi deschis.";
  }
  render();
}

function readSettingsForm(): void {
  const form = document.querySelector<HTMLFormElement>("#settings-form");
  if (!form) {
    return;
  }
  const data = new FormData(form);
  state.settings = {
    panelWidthMm: Number(data.get("panelWidthMm")),
    panelHeightMm: Number(data.get("panelHeightMm")),
    bladeThicknessMm: Number(data.get("bladeThicknessMm")),
    leftoverTexture: data.get("leftoverTexture") === "dots" ? "dots" : "diagonal",
  };
}

function readForms(): void {
  document.querySelectorAll<HTMLElement>("[data-panel]").forEach((row) => {
    const index = Number(row.dataset.panel);
    state.panels[index] = {
      name: inputValue(row, "name"),
      widthMm: Number(inputValue(row, "widthMm")),
      heightMm: Number(inputValue(row, "heightMm")),
      quantity: Number(inputValue(row, "quantity")),
    };
  });
  document.querySelectorAll<HTMLElement>("[data-piece]").forEach((row) => {
    const index = Number(row.dataset.piece);
    const rotate = row.querySelector<HTMLInputElement>("[data-field=canRotate]");
    state.pieces[index] = {
      name: inputValue(row, "name"),
      widthMm: Number(inputValue(row, "widthMm")),
      heightMm: Number(inputValue(row, "heightMm")),
      quantity: Number(inputValue(row, "quantity")),
      canRotate: Boolean(rotate?.checked),
    };
  });
}

function inputValue(row: HTMLElement, field: string): string {
  return row.querySelector<HTMLInputElement>(`[data-field=${field}]`)?.value ?? "";
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || "Cererea a eșuat.");
  }
  return data;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ro-RO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Bucharest",
  }).format(new Date(value));
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
