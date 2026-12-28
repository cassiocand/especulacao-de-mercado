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
  status: "live" | "partial";
  provider: "brapi";
  requestedAt: string;
  stocks: MarketStock[];
  macro: Record<string, number | null>;
  macroAsOf: Record<string, string | null>;
  warnings: string[];
};

export type OptionSnapshot = {
  status: "live" | "partial";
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

export async function getMarketSnapshot(symbols: string[]): Promise<MarketSnapshot> {
  const requestedAt = new Date().toISOString();
  const warnings: string[] = [];
  const normalizedSymbols = [...new Set(symbols.map(symbol => symbol.trim().toUpperCase()).filter(Boolean))].slice(0, 20);
  if (normalizedSymbols.length === 0) throw new Error("SYMBOLS_REQUIRED");

  const [quotes, macro] = await Promise.allSettled([
    brapiFetch<QuoteResponse>("/stocks/quote", { symbols: normalizedSymbols.join(",") }),
    brapiFetch<MacroResponse>("/macro", { symbols: "selic,ipca12m,igpm", limit: "1" }),
  ]);

  const stocks: MarketStock[] = [];
  if (quotes.status === "fulfilled") {
    for (const result of quotes.value.results ?? []) {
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
  } else {
    warnings.push(`Cotações: ${errorMessage(quotes.reason)}`);
  }

  const macroValues: Record<string, number | null> = {};
  const macroAsOf: Record<string, string | null> = {};
  if (macro.status === "fulfilled") {
    for (const item of macro.value.results ?? []) {
      const slug = item.series?.slug;
      const observation = item.observations?.[0];
      if (!slug) continue;
      macroValues[slug] = isNumber(observation?.value) ? observation.value : null;
      macroAsOf[slug] = observation?.date ?? null;
    }
  } else {
    warnings.push(`Macro: ${errorMessage(macro.reason)}`);
  }

  if (stocks.length === 0) throw new Error(warnings.join(" | ") || "BRAPI_NO_QUOTES");
  return { status: warnings.length ? "partial" : "live", provider: "brapi", requestedAt, stocks, macro: macroValues, macroAsOf, warnings };
}

export async function getOptionSnapshot(underlying: string): Promise<OptionSnapshot> {
  const normalized = underlying.trim().toUpperCase();
  if (!normalized) throw new Error("UNDERLYING_REQUIRED");
  const requestedAt = new Date().toISOString();
  const warnings: string[] = [];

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
