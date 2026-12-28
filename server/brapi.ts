const BRAPI_BASE_URL = "https://brapi.dev/api/v2";
const REQUEST_TIMEOUT_MS = 12_000;

export type MarketStock = {
  symbol: string;
  name: string;
  price: number | null;
  changePercent: number | null;
  volume: number | null;
  asOf: string | null;
  source: "brapi";
  quality: "observed" | "partial";
};

export type MarketOption = {
  symbol: string;
  underlying: string;
  side: "call" | "put";
  strike: number | null;
  expirationDate: string;
  close: number | null;
  bid: number | null;
  ask: number | null;
  volume: number | null;
  openInterest: number | null;
  asOf: string | null;
  source: "brapi";
  quality: "observed" | "partial";
};

export type MarketSnapshot = {
  status: "live" | "partial" | "unavailable";
  provider: "brapi";
  requestedAt: string;
  stocks: MarketStock[];
  macro: Record<string, number | null>;
  macroAsOf: Record<string, string | null>;
  warnings: string[];
};

export type OptionSnapshot = {
  status: "live" | "partial" | "unavailable";
  provider: "brapi";
  requestedAt: string;
  underlying: string;
  expirationDate: string | null;
  series: MarketOption[];
  warnings: string[];
};

function getApiKey() {
  return process.env.BRAPI_API_KEY?.trim() ?? "";
}

function buildUrl(path: string, params: Record<string, string | undefined>) {
  const url = new URL(`${BRAPI_BASE_URL}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, value);
  }
  return url;
}

async function brapiFetch<T>(path: string, params: Record<string, string | undefined>): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const apiKey = getApiKey();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const response = await fetch(buildUrl(path, params), {
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const retryAfter = response.headers.get("retry-after");
    const suffix = retryAfter ? `; tente novamente em ${retryAfter}s` : "";
    if (response.status === 401) throw new Error("BRAPI_AUTH_INVALID");
    if (response.status === 403) throw new Error("BRAPI_PLAN_RESTRICTED");
    if (response.status === 429) throw new Error(`BRAPI_RATE_LIMIT${suffix}`);
    throw new Error(`BRAPI_HTTP_${response.status}`);
  }

  return response.json() as Promise<T>;
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function errorMessage(error: unknown) {
  const code = error instanceof Error ? error.message : "BRAPI_UNKNOWN";
  const labels: Record<string, string> = {
    BRAPI_AUTH_INVALID: "chave BRAPI ausente ou inválida",
    BRAPI_PLAN_RESTRICTED: "recurso não incluído no plano BRAPI",
    BRAPI_RATE_LIMIT: "limite de requisições BRAPI atingido",
    BRAPI_UNKNOWN: "resposta inesperada da BRAPI",
  };
  return labels[code] ?? code;
}

type QuoteResponse = {
  requestedAt?: string;
  results?: Array<{ symbol?: string; data?: { shortName?: string; regularMarketPrice?: number; regularMarketChangePercent?: number; regularMarketVolume?: number; regularMarketTime?: string } }>;
};

type MacroResponse = {
  results?: Array<{ series?: { slug?: string }; observations?: Array<{ date?: string; value?: number }> }>;
};

type ExpirationResponse = { expirations?: string[] };
type ChainResponse = { date?: string; expirationDate?: string; series?: Array<Record<string, unknown>> };

const MARKET_CACHE_TTL_MS = 2 * 60_000;
const BRAPI_BATCH_SIZE = 2;
const BRAPI_BATCH_DELAY_MS = 1_150;

const marketCache = new Map<string, { expiresAt: number; data: MarketSnapshot }>();
const marketInFlight = new Map<string, Promise<MarketSnapshot>>();

export function clearBrapiCache() {
  marketCache.clear();
  marketInFlight.clear();
}

export async function getMarketSnapshot(symbols: string[]): Promise<MarketSnapshot> {
  const requestedAt = new Date().toISOString();
  const normalizedSymbols = [...new Set(symbols.map(symbol => symbol.trim().toUpperCase()).filter(Boolean))].slice(0, 20);
  if (normalizedSymbols.length === 0) throw new Error("SYMBOLS_REQUIRED");

  if (!getApiKey()) {
    return {
      status: "unavailable",
      provider: "brapi",
      requestedAt,
      stocks: [],
      macro: {},
      macroAsOf: {},
      warnings: ["Chave BRAPI não configurada; exibindo fallback demonstrativo local"],
    };
  }

  const cacheKey = normalizedSymbols.join(",");
  const cached = marketCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const existingFlight = marketInFlight.get(cacheKey);
  if (existingFlight) return existingFlight;

  const task = (async (): Promise<MarketSnapshot> => {
    const warnings: string[] = [];
    const stocks: MarketStock[] = [];
    const quoteErrors = new Set<string>();

    // Chunk requests to respect BRAPI per-request symbol limits and rate limits
    for (let i = 0; i < normalizedSymbols.length; i += BRAPI_BATCH_SIZE) {
      if (i > 0) {
        await new Promise(resolve => setTimeout(resolve, BRAPI_BATCH_DELAY_MS));
      }
      const chunk = normalizedSymbols.slice(i, i + BRAPI_BATCH_SIZE);
      try {
        const response = await brapiFetch<QuoteResponse>("/stocks/quote", { symbols: chunk.join(",") });
        for (const result of response.results ?? []) {
          const data = result.data ?? {};
          const symbol = result.symbol ?? "";
          if (!symbol) continue;
          stocks.push({
            symbol,
            name: data.shortName ?? symbol,
            price: isNumber(data.regularMarketPrice) ? data.regularMarketPrice : null,
            changePercent: isNumber(data.regularMarketChangePercent) ? data.regularMarketChangePercent : null,
            volume: isNumber(data.regularMarketVolume) ? data.regularMarketVolume : null,
            asOf: typeof data.regularMarketTime === "string" ? data.regularMarketTime : null,
            source: "brapi",
            quality: data.regularMarketPrice != null && data.regularMarketTime ? "observed" : "partial",
          });
        }
      } catch (error) {
        quoteErrors.add(`Cotações: ${errorMessage(error)}`);
      }
    }

    for (const err of quoteErrors) warnings.push(err);

    const macroValues: Record<string, number | null> = {};
    const macroAsOf: Record<string, string | null> = {};
    try {
      const macroResponse = await brapiFetch<MacroResponse>("/macro", { symbols: "selic,ipca12m,igpm", limit: "1" });
      for (const item of macroResponse.results ?? []) {
        const slug = item.series?.slug;
        const observation = item.observations?.[0];
        if (!slug) continue;
        macroValues[slug] = isNumber(observation?.value) ? observation.value : null;
        macroAsOf[slug] = observation?.date ?? null;
      }
    } catch (error) {
      warnings.push(`Macro: ${errorMessage(error)}`);
    }

    if (stocks.length === 0) {
      return {
        status: "unavailable",
        provider: "brapi",
        requestedAt,
        stocks: [],
        macro: macroValues,
        macroAsOf,
        warnings: warnings.length ? warnings : ["Nenhuma cotação retornada pela BRAPI"],
      };
    }

    const snapshot: MarketSnapshot = {
      status: warnings.length ? "partial" : "live",
      provider: "brapi",
      requestedAt,
      stocks,
      macro: macroValues,
      macroAsOf,
      warnings,
    };

    marketCache.set(cacheKey, { expiresAt: Date.now() + MARKET_CACHE_TTL_MS, data: snapshot });
    return snapshot;
  })();

  marketInFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    marketInFlight.delete(cacheKey);
  }
}

export async function getOptionSnapshot(underlying: string): Promise<OptionSnapshot> {
  const normalized = underlying.trim().toUpperCase();
  if (!normalized) throw new Error("UNDERLYING_REQUIRED");
  const requestedAt = new Date().toISOString();
  const warnings: string[] = [];

  if (!getApiKey()) {
    return {
      status: "unavailable",
      provider: "brapi",
      requestedAt,
      underlying: normalized,
      expirationDate: null,
      series: [],
      warnings: ["Chave BRAPI não configurada; exibindo fallback demonstrativo local"],
    };
  }

  let expirations: string[] = [];
  try {
    const response = await brapiFetch<ExpirationResponse>("/options/expirations", { underlying: normalized });
    expirations = response.expirations ?? [];
  } catch (error) {
    return { status: "partial", provider: "brapi", requestedAt, underlying: normalized, expirationDate: null, series: [], warnings: [`Opções: ${errorMessage(error)}`] };
  }

  const expirationDate = expirations[0] ?? null;
  if (!expirationDate) return { status: "partial", provider: "brapi", requestedAt, underlying: normalized, expirationDate: null, series: [], warnings: ["Nenhum vencimento futuro retornado pela BRAPI"] };

  let chain: ChainResponse;
  try {
    chain = await brapiFetch<ChainResponse>("/options/chain", { underlying: normalized, expirationDate });
  } catch (error) {
    return { status: "partial", provider: "brapi", requestedAt, underlying: normalized, expirationDate, series: [], warnings: [`Cadeia: ${errorMessage(error)}`] };
  }

  const series: MarketOption[] = (chain.series ?? []).map((item): MarketOption => {
    const side: "call" | "put" = item.side === "put" ? "put" : "call";
    const asOf = isNumber(item.date) ? new Date(item.date * 1000).toISOString() : null;
    const close = isNumber(item.close) ? item.close : null;
    const bid = isNumber(item.bid) ? item.bid : null;
    const ask = isNumber(item.ask) ? item.ask : null;
    return {
      symbol: String(item.symbol ?? ""),
      underlying: String(item.underlyingSymbol ?? normalized),
      side,
      strike: isNumber(item.strike) ? item.strike : null,
      expirationDate: String(item.expirationDate ?? expirationDate),
      close,
      bid,
      ask,
      volume: isNumber(item.volume) ? item.volume : null,
      openInterest: isNumber(item.openInterest) ? item.openInterest : null,
      asOf,
      source: "brapi",
      quality: close != null && asOf ? "observed" : "partial",
    };
  }).filter(item => item.symbol);

  if (series.length === 0) warnings.push("A BRAPI retornou o vencimento, mas nenhuma série com cotação");
  return { status: warnings.length ? "partial" : "live", provider: "brapi", requestedAt, underlying: normalized, expirationDate, series, warnings };
}
