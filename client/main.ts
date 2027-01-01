import "@picocss/pico/css/pico.min.css";
import {
  Calculator,
  ChevronDown,
  ChevronUp,
  createIcons,
  FolderOpen,
  History,
  LogIn,
  LogOut,
  Maximize2,
  Plus,
  Printer,
  RefreshCw,
  RotateCw,
  Save,
  Settings as SettingsIcon,
  Slash,
  Trash2,
  X,
} from "lucide";
import "./styles.css";
import type {
  LeftoverTexture,
  LengthUnit,
  OptimizeResult,
  PackedPanel,
  PanelInput,
  PieceInput,
  Settings,
} from "../shared/types";
import {
  bladeInputStep,
  formatAreaFromMm2,
  formatLength,
  lengthInputMin,
  lengthInputStep,
  parseLengthUnit,
  readBladeMm,
  readLengthMm,
  unitName,
  unitToMm,
} from "./units";

type HistoryItem = { id: string; createdAt: string; title: string };
type Me = {
  email: string;
  source: "access" | "local";
  name: string | null;
  pictureUrl: string | null;
  logoutUrl: string | null;
};

const state = {
  me: null as Me | null,
  settings: {
    panelWidthMm: 2800,
    panelHeightMm: 2070,
    bladeThicknessMm: 4,
    leftoverTexture: "diagonal" as LeftoverTexture,
    lengthUnit: "mm" as LengthUnit,
    showPieceNames: false,
  },
  panels: [] as PanelInput[],
  pieces: [] as PieceInput[],
  result: null as OptimizeResult | null,
  variantIndex: 0,
  history: [] as HistoryItem[],
  error: "",
  menuOpen: false,
  signedOut: false,
  panelsOpen: true,
  piecesOpen: true,
  maximizedPanel: null as number | null,
  pictureFailed: false,
};

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) {
  throw new Error("Lipsește rădăcina aplicației.");
}
const app: HTMLDivElement = root;

document.addEventListener("click", closeMenuOnOutsideClick);
void boot();

async function boot(): Promise<void> {
  try {
    state.me = await api<Me>("/api/me");
    state.pictureFailed = false;
    if (!state.me.pictureUrl) {
      const accessPicture = await pictureFromAccessIdentity();
      if (accessPicture) {
        state.me = { ...state.me, pictureUrl: accessPicture };
      }
    }
    state.settings = normalizeSettings(await api<Settings>("/api/settings"));
    state.history = await api<HistoryItem[]>("/api/history");
    state.panels = [
      {
        name: "PAL",
        widthMm: state.settings.panelWidthMm,
        heightMm: state.settings.panelHeightMm,
        quantity: 4,
      },
    ];
    state.pieces = [{ name: "", widthMm: 0, heightMm: 0, quantity: 0, canRotate: true }];
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Aplicația nu a putut porni.";
  }
  render();
}

function render(): void {
  if (state.signedOut) {
    app.innerHTML = `
      <section class="signed-out">
        <h1>Ai ieșit</h1>
        <p>Sesiunea locală de probă s-a încheiat. Autentificarea reală rămâne la Cloudflare Access.</p>
        <button type="button" id="resume-local"><i data-lucide="log-in"></i>Revino în aplicație</button>
      </section>
    `;
    document.querySelector("#resume-local")?.addEventListener("click", () => {
      window.location.reload();
    });
    paintIcons();
    return;
  }

  app.innerHTML = `
    <header class="app-header no-print">
      <a class="brand" href="/" aria-label="Tăieturi PAL">
        ${logoSvg()}
        <span class="brand-copy">
          <strong>Tăieturi PAL</strong>
          <span>Panouri și piese în ${unitName(state.settings.lengthUnit)}</span>
        </span>
      </a>
      <div class="account">
        <button type="button" class="avatar-button" id="account-button" aria-haspopup="menu" aria-expanded="${state.menuOpen}" aria-label="Meniu utilizator">
          ${avatarMarkup()}
        </button>
        ${state.menuOpen ? accountMenu() : ""}
      </div>
    </header>
    ${state.error ? `<p class="error no-print">${escapeHtml(state.error)}</p>` : ""}
    <div class="workspace">
      <div class="stack no-print">
        ${panelsForm()}
        ${piecesForm()}
      </div>
      ${state.result ? `<section class="result-card">${resultView()}</section>` : ""}
    </div>
    ${settingsDialog()}
    ${historyDialog()}
    ${panelDialog()}
  `;
  paintIcons();
  bindEvents();
  document.querySelector<HTMLImageElement>(".avatar-photo")?.addEventListener("error", () => {
    state.pictureFailed = true;
    render();
  });
  if (state.maximizedPanel !== null) {
    document.querySelector<HTMLDialogElement>("#panel-dialog")?.showModal();
  }
}

function paintIcons(): void {
  createIcons({
    icons: {
      Calculator,
      ChevronDown,
      ChevronUp,
      FolderOpen,
      History,
      LogIn,
      LogOut,
      Maximize2,
      Plus,
      Printer,
      RefreshCw,
      RotateCw,
      Save,
      Settings: SettingsIcon,
      Slash,
      Trash2,
      X,
    },
  });
}

function logoSvg(): string {
  return `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <rect x="4" y="8" width="40" height="32" rx="3" fill="#d7e4c8" stroke="#2c3b28" stroke-width="2"/>
      <path d="M24 8v32" stroke="#2f5d3a" stroke-width="2"/>
      <path d="M8 28h12" stroke="#2c3b28" stroke-width="2"/>
    </svg>
  `;
}

function avatarMarkup(): string {
  if (state.me?.pictureUrl && !state.pictureFailed) {
    return `<img class="avatar-photo" src="${escapeHtml(state.me.pictureUrl)}" alt="" referrerpolicy="no-referrer" />`;
  }
  return `
    <span class="avatar-placeholder" title="Fotografie indisponibilă">
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
        <circle cx="12" cy="8" r="3.4" fill="currentColor"/>
        <path d="M5 19.2c1.4-3.2 3.8-4.8 7-4.8s5.6 1.6 7 4.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      </svg>
    </span>
  `;
}

async function pictureFromAccessIdentity(): Promise<string | null> {
  try {
    const response = await fetch("/cdn-cgi/access/get-identity", { credentials: "include" });
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.includes("application/json")) {
      return null;
    }
    const identity = (await response.json()) as Record<string, unknown>;
    return pictureUrlFromIdentity(identity);
  } catch {
    return null;
  }
}

function pictureUrlFromIdentity(identity: Record<string, unknown>): string | null {
  const oidc = identity.oidc_fields;
  const custom = identity.custom;
  const candidates = [
    identity.picture,
    identity.picture_url,
    oidc && typeof oidc === "object" ? (oidc as Record<string, unknown>).picture : null,
    oidc && typeof oidc === "object" ? (oidc as Record<string, unknown>).avatar : null,
    custom && typeof custom === "object" ? (custom as Record<string, unknown>).picture : null,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && /^https:\/\//.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

function accountMenu(): string {
  const label = state.me?.name || state.me?.email || "Utilizator";
  return `
    <div class="account-menu" role="menu">
      <p>${escapeHtml(label)}</p>
      <button type="button" role="menuitem" id="open-history"><i data-lucide="history"></i>Istoric</button>
      <button type="button" role="menuitem" id="open-settings"><i data-lucide="settings"></i>Setări</button>
      <button type="button" role="menuitem" id="logout"><i data-lucide="log-out"></i>Ieșire</button>
    </div>
  `;
}

function settingsDialog(): string {
  return `
    <dialog id="settings-dialog">
      <article>
        <button type="button" class="icon-button dialog-close" id="close-settings" aria-label="Închide setările">
          <i data-lucide="x"></i>
        </button>
        <header>
          <h2>Setări</h2>
        </header>
        <form id="settings-form" class="stack" data-unit="${state.settings.lengthUnit}">
          <label>Unitate de măsură
            <select name="lengthUnit" id="length-unit">
              <option value="mm" ${state.settings.lengthUnit === "mm" ? "selected" : ""}>Milimetri (mm)</option>
              <option value="cm" ${state.settings.lengthUnit === "cm" ? "selected" : ""}>Centimetri (cm)</option>
              <option value="m" ${state.settings.lengthUnit === "m" ? "selected" : ""}>Metri (m)</option>
            </select>
          </label>
          <label data-caption="Lățime panou implicit">Lățime panou implicit (${state.settings.lengthUnit})
            <input name="panelWidthMm" type="number" min="${lengthInputMin(state.settings.lengthUnit, false)}" step="${lengthInputStep(state.settings.lengthUnit)}" value="${formatLength(state.settings.panelWidthMm, state.settings.lengthUnit)}" />
          </label>
          <label data-caption="Înălțime panou implicit">Înălțime panou implicit (${state.settings.lengthUnit})
            <input name="panelHeightMm" type="number" min="${lengthInputMin(state.settings.lengthUnit, false)}" step="${lengthInputStep(state.settings.lengthUnit)}" value="${formatLength(state.settings.panelHeightMm, state.settings.lengthUnit)}" />
          </label>
          <label data-caption="Grosime lamă">Grosime lamă (${state.settings.lengthUnit})
            <input name="bladeThicknessMm" type="number" min="${lengthInputMin(state.settings.lengthUnit, true)}" step="${bladeInputStep(state.settings.lengthUnit)}" value="${formatLength(state.settings.bladeThicknessMm, state.settings.lengthUnit)}" />
          </label>
          <label>Textură rest
            <select name="leftoverTexture">
              <option value="diagonal" ${state.settings.leftoverTexture === "diagonal" ? "selected" : ""}>Linii oblice</option>
              <option value="dots" ${state.settings.leftoverTexture === "dots" ? "selected" : ""}>Puncte</option>
            </select>
          </label>
          <label>Afișează numele
            <select name="showPieceNames">
              <option value="off" ${state.settings.showPieceNames ? "" : "selected"}>Ascunse</option>
              <option value="on" ${state.settings.showPieceNames ? "selected" : ""}>Afișate</option>
            </select>
          </label>
          <div class="actions">
            <button type="submit"><i data-lucide="save"></i>Salvează setările</button>
          </div>
        </form>
      </article>
    </dialog>
  `;
}

function historyDialog(): string {
  return `
    <dialog id="history-dialog">
      <article>
        <button type="button" class="icon-button dialog-close" id="close-history" aria-label="Închide istoricul">
          <i data-lucide="x"></i>
        </button>
        <header>
          <h2>Istoric</h2>
        </header>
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
                        <button type="button" class="secondary" data-history="${item.id}"><i data-lucide="folder-open"></i>Deschide</button>
                      </div>
                    `,
                  )
                  .join("")
          }
        </div>
      </article>
    </dialog>
  `;
}

function panelsForm(): string {
  return `
    <section class="panel">
      <div class="section-head">
        <h2>Panouri</h2>
        <button type="button" class="icon-button" id="toggle-panels" aria-expanded="${state.panelsOpen}" aria-controls="panels-body" aria-label="${state.panelsOpen ? "Restrânge panourile" : "Extinde panourile"}">
          <i data-lucide="${state.panelsOpen ? "chevron-up" : "chevron-down"}"></i>
        </button>
      </div>
      <div class="section-body" id="panels-body" ${state.panelsOpen ? "" : "hidden"}>
        <p class="hint">Cantitățile sunt stocul disponibil. Dimensiunile sunt în ${unitName(state.settings.lengthUnit)}.</p>
        <div class="stack" id="panel-list">
          ${state.panels.map((panel, index) => panelRow(panel, index)).join("")}
        </div>
        <div class="actions">
          <button type="button" class="secondary" id="add-panel"><i data-lucide="plus"></i>Adaugă panou</button>
        </div>
      </div>
    </section>
  `;
}

function piecesForm(): string {
  return `
    <section class="panel">
      <div class="section-head">
        <h2>Piese</h2>
        <button type="button" class="icon-button" id="toggle-pieces" aria-expanded="${state.piecesOpen}" aria-controls="pieces-body" aria-label="${state.piecesOpen ? "Restrânge piesele" : "Extinde piesele"}">
          <i data-lucide="${state.piecesOpen ? "chevron-up" : "chevron-down"}"></i>
        </button>
      </div>
      <div class="section-body" id="pieces-body" ${state.piecesOpen ? "" : "hidden"}>
        <p class="hint">Piesele se taie la cota introdusă, în ${unitName(state.settings.lengthUnit)}. Apasă iconița de rotire când fibra trebuie păstrată.</p>
        <div class="stack" id="piece-list">
          ${state.pieces.map((piece, index) => pieceRow(piece, index)).join("")}
        </div>
        <div class="actions">
          <button type="button" class="secondary" id="add-piece"><i data-lucide="plus"></i>Adaugă piesă</button>
          <button type="button" id="optimize"><i data-lucide="calculator"></i>Calculează tăierea</button>
        </div>
      </div>
    </section>
  `;
}

function panelRow(panel: PanelInput, index: number): string {
  return `
    <div class="panel-row" data-panel="${index}">
      <label class="field-size">Lățime (${state.settings.lengthUnit})<input data-field="widthMm" type="number" min="${lengthInputMin(state.settings.lengthUnit, false)}" step="${lengthInputStep(state.settings.lengthUnit)}" value="${formatLength(panel.widthMm, state.settings.lengthUnit)}" /></label>
      <label class="field-size">Înălțime (${state.settings.lengthUnit})<input data-field="heightMm" type="number" min="${lengthInputMin(state.settings.lengthUnit, false)}" step="${lengthInputStep(state.settings.lengthUnit)}" value="${formatLength(panel.heightMm, state.settings.lengthUnit)}" /></label>
      <label class="field-qty">Buc<input data-field="quantity" type="number" min="1" value="${panel.quantity}" /></label>
      ${
        state.settings.showPieceNames
          ? `<label class="field-name">Nume<input data-field="name" value="${escapeHtml(panel.name)}" /></label>`
          : ""
      }
      <div class="row-icons">
        <button type="button" class="icon-button" data-remove-panel="${index}" aria-label="Șterge panoul"><i data-lucide="trash-2"></i></button>
      </div>
    </div>
  `;
}

function pieceRow(piece: PieceInput, index: number): string {
  return `
    <div class="piece-row" data-piece="${index}">
      <label class="field-size">Lățime (${state.settings.lengthUnit})<input data-field="widthMm" type="number" min="${lengthInputMin(state.settings.lengthUnit, false)}" step="${lengthInputStep(state.settings.lengthUnit)}" value="${piece.widthMm > 0 ? formatLength(piece.widthMm, state.settings.lengthUnit) : ""}" /></label>
      <label class="field-size">Înălțime (${state.settings.lengthUnit})<input data-field="heightMm" type="number" min="${lengthInputMin(state.settings.lengthUnit, false)}" step="${lengthInputStep(state.settings.lengthUnit)}" value="${piece.heightMm > 0 ? formatLength(piece.heightMm, state.settings.lengthUnit) : ""}" /></label>
      <label class="field-qty">Buc<input data-field="quantity" type="number" min="1" value="${piece.quantity > 0 ? piece.quantity : ""}" /></label>
      ${
        state.settings.showPieceNames
          ? `<label class="field-name">Nume<input data-field="name" value="${escapeHtml(piece.name)}" /></label>`
          : ""
      }
      <div class="row-icons">
        <button type="button" class="icon-button rotate-button" data-rotate="${index}" data-can-rotate="${piece.canRotate ? "true" : "false"}" aria-pressed="${piece.canRotate}" aria-label="${piece.canRotate ? "Rotire permisă" : "Rotire blocată"}">
          <span class="rotate-icon">
            <i data-lucide="rotate-cw"></i>
            ${piece.canRotate ? "" : `<i data-lucide="slash" class="rotate-slash"></i>`}
          </span>
        </button>
        <button type="button" class="icon-button" data-remove-piece="${index}" aria-label="Șterge piesa"><i data-lucide="trash-2"></i></button>
      </div>
    </div>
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
  const unit = state.settings.lengthUnit;
  const areas = packedAreasMm2(result.panels);
  return `
    <div class="toolbar no-print">
      <button type="button" id="recalculate" class="secondary"><i data-lucide="refresh-cw"></i>Altă variantă</button>
      <button type="button" id="print"><i data-lucide="printer"></i>Tipărește varianta</button>
    </div>
    <h2 class="no-print">Plan de tăiere</h2>
    <p class="meta no-print">
      Varianta ${result.variantIndex + 1} din ${result.variantCount}.
      Panouri folosite: ${result.panelsUsed}.
      Arie piese: ${formatAreaFromMm2(areas.pieceAreaMm2, unit)}.
      Arie panouri: ${formatAreaFromMm2(areas.panelAreaMm2, unit)}.
      Rest: ${formatAreaFromMm2(areas.leftoverAreaMm2, unit)}.
    </p>
    ${
      result.unplaced.length
        ? `<p class="error">Piese neplasate: ${result.unplaced
            .map((piece) => {
              const size = `${formatLength(piece.widthMm, unit)}×${formatLength(piece.heightMm, unit)} ${unit}`;
              const name = state.settings.showPieceNames ? piece.name.trim() : "";
              return `${escapeHtml(name || size)}${name ? ` ${size}` : ""}`;
            })
            .join(", ")}</p>`
        : ""
    }
    <div class="legend no-print">
      <span><i class="swatch piece"></i>Piesă tăiată</span>
      <span>Rest: ${state.settings.leftoverTexture === "dots" ? "puncte" : "linii oblice"}</span>
    </div>
    <div class="cut-board">
      ${result.panels.map((panel, index) => panelSvg(panel, index, `plan-${index}`)).join("")}
    </div>
  `;
}

function panelDialog(): string {
  if (state.maximizedPanel === null || !state.result) {
    return "";
  }
  const panel = state.result.panels[state.maximizedPanel];
  if (!panel) {
    return "";
  }
  return `
    <dialog id="panel-dialog" class="panel-dialog">
      <button type="button" class="icon-button dialog-close" id="close-panel" aria-label="Închide panoul">
        <i data-lucide="x"></i>
      </button>
      ${panelSvg(panel, state.maximizedPanel, `max-${state.maximizedPanel}`, true)}
    </dialog>
  `;
}

function panelSvg(panel: PackedPanel, index: number, patternKey: string, maximized = false): string {
  const pad = 16;
  const maxW = maximized ? 1400 : 720;
  const maxH = maximized ? 900 : 420;
  const scale = Math.min(maxW / panel.widthMm, maxH / panel.heightMm);
  const width = panel.widthMm * scale + pad * 2;
  const height = panel.heightMm * scale + pad * 2;
  const patternId = `rest-${patternKey}`;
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
      const fontSize = Math.max(maximized ? 14 : 10, Math.min(maximized ? 28 : 16, w / 8));
      const label = pieceLabel(
        state.settings.showPieceNames ? piece.name : "",
        formatLength(piece.widthMm, state.settings.lengthUnit),
        formatLength(piece.heightMm, state.settings.lengthUnit),
        w,
        h,
        fontSize,
      );
      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#d7e4c8" stroke="#2c3b28" />
        ${
          label
            ? `<text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" dominant-baseline="middle" font-size="${fontSize}" fill="#1f241c">${escapeHtml(label)}</text>`
            : ""
        }
      `;
    })
    .join("");

  return `
    <figure class="${maximized ? "panel-figure-max" : "panel-figure"}">
      <figcaption>
        <span class="no-print">Panou ${index + 1}: ${
          state.settings.showPieceNames
            ? `${escapeHtml(panel.stockName)} · `
            : ""
        }${formatLength(panel.widthMm, state.settings.lengthUnit)}×${formatLength(panel.heightMm, state.settings.lengthUnit)} ${state.settings.lengthUnit}</span>
        ${
          maximized
            ? ""
            : `<span class="print-only">Panou ${index + 1}: ${formatLength(panel.widthMm, state.settings.lengthUnit)}×${formatLength(panel.heightMm, state.settings.lengthUnit)} ${state.settings.lengthUnit}</span>
        <button type="button" class="icon-button no-print" data-maximize="${index}" aria-label="Mărește panoul ${index + 1}"><i data-lucide="maximize-2"></i></button>`
        }
      </figcaption>
      <svg class="board-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Panou ${index + 1}">
        <defs>${texture}</defs>
        <rect x="${pad}" y="${pad}" width="${panel.widthMm * scale}" height="${panel.heightMm * scale}" fill="#cfc6b4" stroke="#2c3b28" />
        ${leftovers}
        ${pieces}
      </svg>
    </figure>
  `;
}

function pieceLabel(
  name: string,
  widthLabel: string,
  heightLabel: string,
  widthPx: number,
  heightPx: number,
  fontSize: number,
): string {
  const size = `${widthLabel}×${heightLabel}`;
  const trimmed = name.trim();
  if (trimmed) {
    return `${trimmed} ${size}`;
  }
  const estimatedWidth = size.length * fontSize * 0.58;
  if (estimatedWidth <= widthPx - 8 && fontSize + 6 <= heightPx) {
    return size;
  }
  return "";
}

function leftoverPattern(id: string, texture: LeftoverTexture): string {
  if (texture === "dots") {
    return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#6d675c" /></pattern>`;
  }
  return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#6d675c" stroke-width="1.4" /></pattern>`;
}

function bindEvents(): void {
  document.querySelector("#account-button")?.addEventListener("click", (event) => {
    event.stopPropagation();
    readForms();
    state.menuOpen = !state.menuOpen;
    render();
  });
  document.querySelector("#open-settings")?.addEventListener("click", () => {
    readForms();
    state.menuOpen = false;
    render();
    document.querySelector<HTMLDialogElement>("#settings-dialog")?.showModal();
  });
  document.querySelector("#open-history")?.addEventListener("click", () => {
    void openHistoryDialog();
  });
  document.querySelector("#logout")?.addEventListener("click", () => {
    logout();
  });
  document.querySelector("#close-settings")?.addEventListener("click", () => {
    document.querySelector<HTMLDialogElement>("#settings-dialog")?.close();
  });
  document.querySelector("#close-history")?.addEventListener("click", () => {
    document.querySelector<HTMLDialogElement>("#history-dialog")?.close();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-maximize]").forEach((button) => {
    button.addEventListener("click", () => {
      readForms();
      state.maximizedPanel = Number(button.dataset.maximize);
      render();
    });
  });
  document.querySelector("#close-panel")?.addEventListener("click", () => {
    state.maximizedPanel = null;
    render();
  });
  document.querySelector<HTMLDialogElement>("#panel-dialog")?.addEventListener("close", () => {
    if (state.maximizedPanel === null) {
      return;
    }
    state.maximizedPanel = null;
    render();
  });
  document.querySelector("#settings-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void saveSettings(event.currentTarget as HTMLFormElement);
  });
  document.querySelector<HTMLSelectElement>("#length-unit")?.addEventListener("change", (event) => {
    convertSettingsUnit(event.currentTarget as HTMLSelectElement);
  });
  document.querySelector("#toggle-panels")?.addEventListener("click", () => {
    readForms();
    state.panelsOpen = !state.panelsOpen;
    render();
  });
  document.querySelector("#toggle-pieces")?.addEventListener("click", () => {
    readForms();
    state.piecesOpen = !state.piecesOpen;
    render();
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
    state.pieces.push({ name: "", widthMm: 0, heightMm: 0, quantity: 0, canRotate: true });
    render();
  });
  document.querySelectorAll<HTMLInputElement>(".panel-row input, .piece-row input").forEach((input) => {
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) {
        return;
      }
      event.preventDefault();
      const row = input.closest<HTMLElement>(".panel-row, .piece-row");
      if (!row) {
        return;
      }
      readForms();
      if (row.classList.contains("panel-row")) {
        state.panels.push({
          name: "PAL",
          widthMm: state.settings.panelWidthMm,
          heightMm: state.settings.panelHeightMm,
          quantity: 1,
        });
        render();
        document
          .querySelector<HTMLInputElement>(`[data-panel="${state.panels.length - 1}"] input`)
          ?.focus();
        return;
      }
      state.pieces.push({ name: "", widthMm: 0, heightMm: 0, quantity: 0, canRotate: true });
      render();
      document
        .querySelector<HTMLInputElement>(`[data-piece="${state.pieces.length - 1}"] input`)
        ?.focus();
    });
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
  document.querySelectorAll<HTMLButtonElement>("[data-rotate]").forEach((button) => {
    button.addEventListener("click", () => {
      readForms();
      const index = Number(button.dataset.rotate);
      const piece = state.pieces[index];
      if (!piece) {
        return;
      }
      piece.canRotate = !piece.canRotate;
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

function closeMenuOnOutsideClick(event: MouseEvent): void {
  if (!state.menuOpen) {
    return;
  }
  const target = event.target as Node | null;
  if (target && document.querySelector(".account")?.contains(target)) {
    return;
  }
  state.menuOpen = false;
  render();
}

async function openHistoryDialog(): Promise<void> {
  try {
    state.history = await api<HistoryItem[]>("/api/history");
    state.error = "";
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Istoricul nu a putut fi citit.";
  }
  state.menuOpen = false;
  render();
  document.querySelector<HTMLDialogElement>("#history-dialog")?.showModal();
}

function logout(): void {
  if (state.me?.logoutUrl) {
    window.location.assign(state.me.logoutUrl);
    return;
  }
  state.signedOut = true;
  state.menuOpen = false;
  render();
}

async function saveSettings(form: HTMLFormElement): Promise<void> {
  readForms();
  const data = new FormData(form);
  const lengthUnit = parseLengthUnit(data.get("lengthUnit"));
  const settings: Settings = {
    panelWidthMm: readLengthMm(String(data.get("panelWidthMm") ?? ""), lengthUnit),
    panelHeightMm: readLengthMm(String(data.get("panelHeightMm") ?? ""), lengthUnit),
    bladeThicknessMm: readBladeMm(String(data.get("bladeThicknessMm") ?? ""), lengthUnit),
    leftoverTexture: data.get("leftoverTexture") === "dots" ? "dots" : "diagonal",
    lengthUnit,
    showPieceNames: data.get("showPieceNames") === "on",
  };
  try {
    state.settings = normalizeSettings(
      await api<Settings>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      }),
    );
    state.error = "";
  } catch (error) {
    state.error = error instanceof Error ? error.message : "Setările nu au fost salvate.";
  }
  render();
}

async function runOptimize(variantIndex: number): Promise<void> {
  readForms();
  readSettingsForm();
  state.menuOpen = false;
  const pieces = state.pieces.filter(
    (piece) => piece.widthMm > 0 && piece.heightMm > 0 && piece.quantity > 0,
  );
  if (pieces.length === 0) {
    state.error = "Completează lățimea, înălțimea și numărul de bucăți pentru cel puțin o piesă.";
    render();
    return;
  }
  try {
    state.result = await api<OptimizeResult>("/api/optimize", {
      method: "POST",
      body: JSON.stringify({
        panels: state.panels,
        pieces,
        bladeThicknessMm: state.settings.bladeThicknessMm,
        variantIndex,
      }),
    });
    state.variantIndex = state.result.variantIndex;
    state.maximizedPanel = null;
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
    state.settings = normalizeSettings(item.payload.settings);
    state.panels = item.payload.panels;
    state.pieces = item.payload.pieces;
    state.result = item.payload.result;
    state.variantIndex = item.payload.result.variantIndex;
    state.maximizedPanel = null;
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
  const lengthUnit = parseLengthUnit(
    (form.dataset.unit as string | undefined) ?? data.get("lengthUnit"),
  );
  const panelWidthMm = readLengthMm(String(data.get("panelWidthMm") ?? ""), lengthUnit);
  const panelHeightMm = readLengthMm(String(data.get("panelHeightMm") ?? ""), lengthUnit);
  const bladeThicknessMm = readBladeMm(String(data.get("bladeThicknessMm") ?? ""), lengthUnit);
  if (!Number.isFinite(panelWidthMm) || !Number.isFinite(panelHeightMm) || !Number.isFinite(bladeThicknessMm)) {
    return;
  }
  state.settings = {
    panelWidthMm,
    panelHeightMm,
    bladeThicknessMm,
    leftoverTexture: data.get("leftoverTexture") === "dots" ? "dots" : "diagonal",
    lengthUnit: parseLengthUnit(data.get("lengthUnit")),
    showPieceNames: data.get("showPieceNames") === "on",
  };
}

function readForms(): void {
  document.querySelectorAll<HTMLElement>("[data-panel]").forEach((row) => {
    const index = Number(row.dataset.panel);
    state.panels[index] = {
      name: state.settings.showPieceNames ? inputValue(row, "name") : (state.panels[index]?.name ?? ""),
      widthMm: readLengthMm(inputValue(row, "widthMm"), state.settings.lengthUnit),
      heightMm: readLengthMm(inputValue(row, "heightMm"), state.settings.lengthUnit),
      quantity: Number(inputValue(row, "quantity")),
    };
  });
  document.querySelectorAll<HTMLElement>("[data-piece]").forEach((row) => {
    const index = Number(row.dataset.piece);
    const rotate = row.querySelector<HTMLButtonElement>("[data-rotate]");
    state.pieces[index] = {
      name: state.settings.showPieceNames ? inputValue(row, "name") : (state.pieces[index]?.name ?? ""),
      widthMm: readLengthMm(inputValue(row, "widthMm"), state.settings.lengthUnit),
      heightMm: readLengthMm(inputValue(row, "heightMm"), state.settings.lengthUnit),
      quantity: Number(inputValue(row, "quantity")),
      canRotate: rotate?.dataset.canRotate !== "false",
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

function convertSettingsUnit(select: HTMLSelectElement): void {
  const form = select.form;
  if (!form) {
    return;
  }
  const previous = parseLengthUnit(form.dataset.unit);
  const next = parseLengthUnit(select.value);
  if (previous === next) {
    return;
  }

  const lengthInputs = [
    form.elements.namedItem("panelWidthMm"),
    form.elements.namedItem("panelHeightMm"),
  ];
  for (const field of lengthInputs) {
    if (!(field instanceof HTMLInputElement) || field.value.trim() === "") {
      continue;
    }
    const mm = unitToMm(Number(field.value), previous);
    field.value = formatLength(mm, next);
    field.min = lengthInputMin(next, false);
    field.step = lengthInputStep(next);
  }

  const blade = form.elements.namedItem("bladeThicknessMm");
  if (blade instanceof HTMLInputElement && blade.value.trim() !== "") {
    const mm = unitToMm(Number(blade.value), previous);
    blade.value = formatLength(mm, next);
    blade.min = lengthInputMin(next, true);
    blade.step = bladeInputStep(next);
  }

  form.querySelectorAll<HTMLLabelElement>("label[data-caption]").forEach((label) => {
    const caption = label.dataset.caption ?? "";
    const input = label.querySelector("input");
    label.textContent = `${caption} (${next})`;
    if (input) {
      label.append(input);
    }
  });
  form.dataset.unit = next;
}

function packedAreasMm2(panels: PackedPanel[]): {
  pieceAreaMm2: number;
  panelAreaMm2: number;
  leftoverAreaMm2: number;
} {
  return {
    pieceAreaMm2: panels.reduce(
      (sum, panel) =>
        sum + panel.placements.reduce((inner, piece) => inner + piece.widthMm * piece.heightMm, 0),
      0,
    ),
    panelAreaMm2: panels.reduce((sum, panel) => sum + panel.widthMm * panel.heightMm, 0),
    leftoverAreaMm2: panels.reduce(
      (sum, panel) =>
        sum + panel.leftovers.reduce((inner, rect) => inner + rect.widthMm * rect.heightMm, 0),
      0,
    ),
  };
}

function normalizeSettings(settings: Settings): Settings {
  return {
    panelWidthMm: settings.panelWidthMm,
    panelHeightMm: settings.panelHeightMm,
    bladeThicknessMm: settings.bladeThicknessMm,
    leftoverTexture: settings.leftoverTexture === "dots" ? "dots" : "diagonal",
    lengthUnit: parseLengthUnit(settings.lengthUnit),
    showPieceNames: settings.showPieceNames === true,
  };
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
