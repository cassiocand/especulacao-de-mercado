const OPCOES_NET_BASE_URL = "https://opcoes.net.br/listaopcoes/completa";
const OPCOES_NET_PAGE_BASE = "https://opcoes.net.br/opcoes/bovespa";
const REQUEST_TIMEOUT_MS = 12_000;
const CACHE_TTL_MS = 5 * 60_000;
const MIN_REQUEST_INTERVAL_MS = 650;

const TICKER_REGEX = /^[A-Z]{4}[0-9]{1,2}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export type OpcoesNetExpiration = {
  date: string;
  label: string;
  businessDays: number | null;
  weeklyCode: string | null;
  selected: boolean;
};

export type OpcoesNetOption = {
  symbol: string;
  underlying: string;
  side: "call" | "put";
  style: "Americana" | "Europeia" | null;
  moneyness: "ITM" | "ATM" | "OTM" | null;
  marketMaker: boolean;
  strike: number | null;
  distancePercent: number | null;
  premiumPercent: number | null;
  close: number | null;
  trades: number | null;
  volume: number | null;
  asOf: string | null;
  iv: number | null;
  delta: number | null;
  gamma: number | null;
  theta: number | null;
  vega: number | null;
  expirationDate: string;
  source: "opcoes.net.br";
  quality: "observed" | "partial";
};

export type OpcoesNetSnapshot = {
  status: "live" | "partial" | "unavailable";
  provider: "opcoes.net.br";
  sourceUrl: string;
  requestedAt: string;
  underlying: string;
  spotPrice: number | null;
  expirationDate: string | null;
  expirations: OpcoesNetExpiration[];
  series: OpcoesNetOption[];
  totalContracts: number;
  tradedContracts: number;
  warnings: string[];
};

type RawExpiration = {
  value?: unknown;
  text?: unknown;
  selected?: unknown;
  disabled?: unknown;
  dataAttributes?: { du?: unknown; m?: unknown; w?: unknown };
};

type RawOpcoesNetResponse = {
  success?: unknown;
  data?: {
    vencimentos?: RawExpiration[];
    cotacoesOpcoes?: unknown[][];
  };
};

type CacheEntry = {
  expiresAt: number;
  data: OpcoesNetSnapshot;
};

const snapshotCache = new Map<string, CacheEntry>();
const expirationsCache = new Map<string, { expiresAt: number; items: OpcoesNetExpiration[] }>();
const inFlightRequests = new Map<string, Promise<OpcoesNetSnapshot>>();

let lastRequestAt = 0;
let paceQueue: Promise<void> = Promise.resolve();

export function clearOpcoesNetCache() {
  snapshotCache.clear();
  expirationsCache.clear();
  inFlightRequests.clear();
  lastRequestAt = 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parseNumericCell(value: unknown): number | null {
  // Never accept HTML strings (e.g. blurred <img> tags from opcoes.net.br)
  if (isFiniteNumber(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed.includes("<") || trimmed.includes(">")) return null;
    const parsed = Number(trimmed.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function cleanSymbol(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const base = raw.split("_")[0]?.trim().toUpperCase() ?? "";
  return /^[A-Z0-9]{4,14}$/.test(base) ? base : "";
}

function cleanDateText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("<") || trimmed.includes(">") || trimmed.length > 32) return null;
  return trimmed;
}

function parseExpirations(rawList: RawExpiration[] | undefined): OpcoesNetExpiration[] {
  if (!Array.isArray(rawList)) return [];
  const items: OpcoesNetExpiration[] = [];
  for (const item of rawList) {
    if (item?.disabled === true) continue;
    const date = typeof item?.value === "string" ? item.value.trim() : "";
    if (!ISO_DATE_REGEX.test(date)) continue;
    const label = typeof item?.text === "string" && item.text.trim() ? item.text.trim() : date;
    const rawDu = item?.dataAttributes?.du;
    const duNum = typeof rawDu === "string" || typeof rawDu === "number" ? Number(rawDu) : NaN;
    const rawW = typeof item?.dataAttributes?.w === "string" ? item.dataAttributes.w.trim() : "";
    items.push({
      date,
      label,
      businessDays: Number.isFinite(duNum) ? duNum : null,
      weeklyCode: rawW ? rawW : null,
      selected: item?.selected === true,
    });
  }
  return items;
}

function inferSpotPrice(rows: OpcoesNetOption[]): number | null {
  const candidates = rows.filter(
    item => item.strike != null && item.distancePercent != null && item.distancePercent > -95 && item.strike > 0
  );
  if (candidates.length === 0) return null;

  // Prefer ATM contracts with trades for lowest rounding distortion
  const preferred =
    candidates.find(item => item.moneyness === "ATM" && (item.trades ?? 0) > 0) ??
    candidates.find(item => item.moneyness === "ATM") ??
    candidates.sort((a, b) => Math.abs(a.distancePercent ?? 999) - Math.abs(b.distancePercent ?? 999))[0];

  if (!preferred || preferred.strike == null || preferred.distancePercent == null) return null;
  const denom = 1 + preferred.distancePercent / 100;
  if (denom <= 0) return null;
  return roundTo(preferred.strike / denom, 2);
}

async function schedulePacedRequest(): Promise<void> {
  const prev = paceQueue;
  let release!: () => void;
  paceQueue = new Promise<void>(resolve => {
    release = resolve;
  });
  await prev;
  const elapsed = Date.now() - lastRequestAt;
  if (lastRequestAt > 0 && elapsed < MIN_REQUEST_INTERVAL_MS) {
    await new Promise(resolve => setTimeout(resolve, MIN_REQUEST_INTERVAL_MS - elapsed));
  }
  lastRequestAt = Date.now();
  release();
}

async function fetchOpcoesNetJson(
  underlying: string,
  expirationDate?: string
): Promise<RawOpcoesNetResponse> {
  await schedulePacedRequest();

  const url = new URL(OPCOES_NET_BASE_URL);
  url.searchParams.set("au", "False");
  url.searchParams.set("uinhc", "0");
  url.searchParams.set("idLista", "ML");
  url.searchParams.set("idAcao", underlying);
  url.searchParams.set("cotacoes", "true");

  if (expirationDate) {
    url.searchParams.set("listarVencimentos", "false");
    url.searchParams.set("vencimentos", expirationDate);
  } else {
    url.searchParams.set("listarVencimentos", "true");
  }

  const response = await fetch(url, {
    headers: {
      Accept: "application/json, text/javascript, */*; q=0.01",
      "Accept-Language": "pt-BR,pt;q=0.9",
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Referer: `${OPCOES_NET_PAGE_BASE}/${underlying}`,
      "X-Requested-With": "XMLHttpRequest",
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const text = await response.text();
  if (!response.ok) {
    if (response.status === 429) throw new Error("OPCOES_NET_RATE_LIMIT");
    throw new Error(`OPCOES_NET_HTTP_${response.status}`);
  }

  let parsed: RawOpcoesNetResponse;
  try {
    parsed = JSON.parse(text) as RawOpcoesNetResponse;
  } catch {
    if (text.toLowerCase().includes("too many requests") || text.toLowerCase().includes("not allowed")) {
      throw new Error("OPCOES_NET_RATE_LIMIT");
    }
    throw new Error("OPCOES_NET_INVALID_JSON");
  }

  if (parsed.success !== true || !parsed.data) {
    throw new Error("OPCOES_NET_EMPTY_RESPONSE");
  }

  return parsed;
}

function formatOpcoesNetError(error: unknown): string {
  const code = error instanceof Error ? error.message : "OPCOES_NET_UNKNOWN";
  const labels: Record<string, string> = {
    OPCOES_NET_RATE_LIMIT: "limite temporário de requisições no opcoes.net.br; aguarde alguns segundos",
    OPCOES_NET_INVALID_JSON: "resposta inesperada do opcoes.net.br",
    OPCOES_NET_EMPTY_RESPONSE: "nenhuma série retornada pelo opcoes.net.br para este ativo",
    OPCOES_NET_UNKNOWN: "falha ao consultar opcoes.net.br",
  };
  return labels[code] ?? code;
}

export function normalizeB3Ticker(raw: string): string {
  const normalized = raw.trim().toUpperCase();
  if (!TICKER_REGEX.test(normalized)) {
    throw new Error("INVALID_TICKER");
  }
  return normalized;
}

export async function getOpcoesNetSnapshot(
  underlyingInput: string,
  expirationDateInput?: string
): Promise<OpcoesNetSnapshot> {
  const underlying = normalizeB3Ticker(underlyingInput);
  const expirationDate = expirationDateInput?.trim() || undefined;
  if (expirationDate && !ISO_DATE_REGEX.test(expirationDate)) {
    throw new Error("INVALID_EXPIRATION_DATE");
  }

  const cacheKey = `${underlying}:${expirationDate ?? "default"}`;
  const cached = snapshotCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const existingFlight = inFlightRequests.get(cacheKey);
  if (existingFlight) return existingFlight;

  const task = (async (): Promise<OpcoesNetSnapshot> => {
    const requestedAt = new Date().toISOString();
    const sourceUrl = `${OPCOES_NET_PAGE_BASE}/${underlying}`;

    try {
      const payload = await fetchOpcoesNetJson(underlying, expirationDate);
      let expirations = parseExpirations(payload.data?.vencimentos);

      if (expirations.length > 0) {
        expirationsCache.set(underlying, { expiresAt: Date.now() + CACHE_TTL_MS, items: expirations });
      } else {
        const cachedExps = expirationsCache.get(underlying);
        if (cachedExps && cachedExps.expiresAt > Date.now()) {
          expirations = cachedExps.items.map(exp => ({
            ...exp,
            selected: expirationDate ? exp.date === expirationDate : exp.selected,
          }));
        }
      }

      const resolvedExpiration =
        expirationDate ??
        expirations.find(exp => exp.selected)?.date ??
        expirations[0]?.date ??
        null;

      const rawRows = Array.isArray(payload.data?.cotacoesOpcoes) ? payload.data.cotacoesOpcoes : [];
      const series: OpcoesNetOption[] = [];

      for (const row of rawRows) {
        if (!Array.isArray(row)) continue;
        const symbol = cleanSymbol(row[0]);
        if (!symbol) continue;

        const rawSide = typeof row[2] === "string" ? row[2].trim().toUpperCase() : "";
        const side: "call" | "put" = rawSide === "PUT" ? "put" : "call";
        const rawStyle = typeof row[3] === "string" ? row[3].trim().toUpperCase() : "";
        const style = rawStyle === "A" ? "Americana" : rawStyle === "E" ? "Europeia" : null;
        const rawMoneyness = typeof row[4] === "string" ? row[4].trim().toUpperCase() : "";
        const moneyness =
          rawMoneyness === "ITM" || rawMoneyness === "ATM" || rawMoneyness === "OTM"
            ? rawMoneyness
            : null;
        const fmText = typeof row[1] === "string" ? row[1].trim() : "";

        const strike = parseNumericCell(row[5]);
        const rawDistance = parseNumericCell(row[6]);
        const rawPremiumPct = parseNumericCell(row[7]);
        const close = parseNumericCell(row[8]);
        const trades = parseNumericCell(row[9]);
        const volume = parseNumericCell(row[10]);
        const asOf = cleanDateText(row[11]);
        const iv = parseNumericCell(row[12]);
        const delta = parseNumericCell(row[13]);
        const gamma = parseNumericCell(row[14]);
        const theta = parseNumericCell(row[15]);
        const vega = parseNumericCell(row[16]);
        const rowUnderlying = cleanSymbol(row[17]) || underlying;

        series.push({
          symbol,
          underlying: rowUnderlying,
          side,
          style,
          moneyness,
          marketMaker: Boolean(fmText),
          strike,
          distancePercent: rawDistance != null ? roundTo(rawDistance * 100, 2) : null,
          premiumPercent: rawPremiumPct != null ? roundTo(rawPremiumPct * 100, 2) : null,
          close,
          trades: trades != null ? Math.round(trades) : null,
          volume: volume != null ? roundTo(volume, 2) : null,
          asOf,
          iv,
          delta,
          gamma,
          theta,
          vega,
          expirationDate: resolvedExpiration ?? "",
          source: "opcoes.net.br",
          quality: close != null && asOf != null ? "observed" : "partial",
        });
      }

      // Sort with most actively traded & liquid contracts first, then by proximity to ATM
      series.sort((a, b) => {
        const aTraded = a.close != null && (a.trades ?? 0) > 0 ? 1 : 0;
        const bTraded = b.close != null && (b.trades ?? 0) > 0 ? 1 : 0;
        if (aTraded !== bTraded) return bTraded - aTraded;
        const volDiff = (b.volume ?? 0) - (a.volume ?? 0);
        if (volDiff !== 0) return volDiff;
        const tradesDiff = (b.trades ?? 0) - (a.trades ?? 0);
        if (tradesDiff !== 0) return tradesDiff;
        return Math.abs(a.distancePercent ?? 999) - Math.abs(b.distancePercent ?? 999);
      });

      const tradedContracts = series.filter(item => item.close != null && (item.trades ?? 0) > 0).length;
      const warnings: string[] = [];
      const hasAnyGreeks = series.some(item => item.iv != null || item.delta != null);
      if (series.length > 0 && !hasAnyGreeks) {
        warnings.push("IV e gregas são restritas no acesso público do opcoes.net.br e permanecem como NÃO DISP.");
      }

      const snapshot: OpcoesNetSnapshot = {
        status: series.length > 0 ? "live" : "partial",
        provider: "opcoes.net.br",
        sourceUrl,
        requestedAt,
        underlying,
        spotPrice: inferSpotPrice(series),
        expirationDate: resolvedExpiration,
        expirations,
        series,
        totalContracts: series.length,
        tradedContracts,
        warnings,
      };

      snapshotCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: snapshot });
      return snapshot;
    } catch (error) {
      // Return stale cache if available during transient rate limits
      if (cached) {
        return {
          ...cached.data,
          status: "partial",
          warnings: [...cached.data.warnings, `Usando cache recente (${formatOpcoesNetError(error)})`],
        };
      }

      return {
        status: "unavailable",
        provider: "opcoes.net.br",
        sourceUrl,
        requestedAt,
        underlying,
        spotPrice: null,
        expirationDate: expirationDate ?? null,
        expirations: expirationsCache.get(underlying)?.items ?? [],
        series: [],
        totalContracts: 0,
        tradedContracts: 0,
        warnings: [`opcoes.net.br: ${formatOpcoesNetError(error)}`],
      };
    }
  })();

  inFlightRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}
