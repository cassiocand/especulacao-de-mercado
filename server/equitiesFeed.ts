const YAHOO_CHART_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";
const BCB_SGS_BASE = "https://api.bcb.gov.br/dados/serie";
const REQUEST_TIMEOUT_MS = 10_000;
const CACHE_TTL_MS = 3 * 60_000;
const MACRO_CACHE_TTL_MS = 30 * 60_000;

const SYMBOL_REGEX = /^[\^A-Z0-9.-]{1,12}(\.SA|=X)?$/;

export type EquityQuote = {
  symbol: string;
  yahooSymbol: string;
  name: string;
  sector: string;
  market: "B3" | "ADR";
  exchange: string;
  currency: "BRL" | "USD";
  b3Equivalent: string | null;
  adrRatio: number | null;
  price: number | null;
  changePercent: number | null;
  volume: number | null;
  high52w: number | null;
  low52w: number | null;
  rsi14: number | null;
  volatility20d: number | null;
  brlParityPrice: number | null;
  asOf: string | null;
  source: "yahoo-finance";
  quality: "observed" | "partial";
};

export type BcbMacroSnapshot = {
  selic: number | null;
  ipca12m: number | null;
  igpm: number | null;
  usdBrl: number | null;
  ibovespa: number | null;
  ibovespaChangePercent: number | null;
  asOf: Record<string, string | null>;
  source: "bcb-sgs";
};

export type EquitiesOverviewSnapshot = {
  status: "live" | "partial" | "unavailable";
  provider: "yahoo-finance";
  requestedAt: string;
  usdBrl: number | null;
  ibovespa: number | null;
  ibovespaChangePercent: number | null;
  equities: EquityQuote[];
  adrs: EquityQuote[];
  macro: BcbMacroSnapshot;
  referenceLinks: {
    investingEquities: string;
    investingBrazilAdrs: string;
  };
  warnings: string[];
};

type AssetDefinition = {
  symbol: string;
  yahooSymbol: string;
  name: string;
  sector: string;
  market: "B3" | "ADR";
  exchange: string;
  currency: "BRL" | "USD";
  b3Equivalent: string | null;
  adrRatio: number | null;
};

export const BRAZIL_EQUITIES: AssetDefinition[] = [
  { symbol: "VALE3", yahooSymbol: "VALE3.SA", name: "Vale ON", sector: "Mineração", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "VALE3", adrRatio: null },
  { symbol: "PETR4", yahooSymbol: "PETR4.SA", name: "Petrobras PN", sector: "Petróleo", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "PETR4", adrRatio: null },
  { symbol: "B3SA3", yahooSymbol: "B3SA3.SA", name: "B3 ON", sector: "Financeiro", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "B3SA3", adrRatio: null },
  { symbol: "MGLU3", yahooSymbol: "MGLU3.SA", name: "Magazine Luiza ON", sector: "Varejo", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "MGLU3", adrRatio: null },
  { symbol: "ITUB4", yahooSymbol: "ITUB4.SA", name: "Itaú Unibanco PN", sector: "Bancos", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "ITUB4", adrRatio: null },
  { symbol: "SUZB3", yahooSymbol: "SUZB3.SA", name: "Suzano ON", sector: "Papel e celulose", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "SUZB3", adrRatio: null },
  { symbol: "BBAS3", yahooSymbol: "BBAS3.SA", name: "Banco do Brasil ON", sector: "Bancos", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "BBAS3", adrRatio: null },
  { symbol: "BBDC4", yahooSymbol: "BBDC4.SA", name: "Bradesco PN", sector: "Bancos", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "BBDC4", adrRatio: null },
  { symbol: "WEGE3", yahooSymbol: "WEGE3.SA", name: "WEG ON", sector: "Bens industriais", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "WEGE3", adrRatio: null },
  { symbol: "ABEV3", yahooSymbol: "ABEV3.SA", name: "Ambev ON", sector: "Bebidas", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "ABEV3", adrRatio: null },
  { symbol: "EMBJ3", yahooSymbol: "EMBJ3.SA", name: "Embraer ON", sector: "Aviação", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "EMBJ3", adrRatio: null },
  { symbol: "PRIO3", yahooSymbol: "PRIO3.SA", name: "PRIO ON", sector: "Petróleo", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "PRIO3", adrRatio: null },
  { symbol: "AXIA3", yahooSymbol: "AXIA3.SA", name: "Axia Energia", sector: "Geração e transmissão", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "AXIA3", adrRatio: null },
  { symbol: "EQTL3", yahooSymbol: "EQTL3.SA", name: "Equatorial", sector: "Distribuição de energia", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "EQTL3", adrRatio: null },
  { symbol: "CPLE3", yahooSymbol: "CPLE3.SA", name: "Copel", sector: "Energia elétrica", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "CPLE3", adrRatio: null },
  { symbol: "ENEV3", yahooSymbol: "ENEV3.SA", name: "Eneva", sector: "Geração de energia", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "ENEV3", adrRatio: null },
  { symbol: "EGIE3", yahooSymbol: "EGIE3.SA", name: "Engie Brasil", sector: "Geração e transmissão", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "EGIE3", adrRatio: null },
  { symbol: "ENGI11", yahooSymbol: "ENGI11.SA", name: "Energisa", sector: "Distribuição e geração", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "ENGI11", adrRatio: null },
  { symbol: "SBSP3", yahooSymbol: "SBSP3.SA", name: "Sabesp", sector: "Saneamento", market: "B3", exchange: "B3", currency: "BRL", b3Equivalent: "SBSP3", adrRatio: null },
];

export const BRAZIL_ADRS: AssetDefinition[] = [
  { symbol: "VALE", yahooSymbol: "VALE", name: "Vale S.A. ADR", sector: "Mineração", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "VALE3", adrRatio: 1 },
  { symbol: "PBR-A", yahooSymbol: "PBR-A", name: "Petrobras Pref ADR", sector: "Petróleo", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "PETR4", adrRatio: 2 },
  { symbol: "PBR", yahooSymbol: "PBR", name: "Petrobras ON ADR", sector: "Petróleo", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "PETR3", adrRatio: 2 },
  { symbol: "ITUB", yahooSymbol: "ITUB", name: "Itaú Unibanco ADR", sector: "Bancos", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "ITUB4", adrRatio: 1 },
  { symbol: "BBD", yahooSymbol: "BBD", name: "Banco Bradesco ADR", sector: "Bancos", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "BBDC4", adrRatio: 1 },
  { symbol: "ABEV", yahooSymbol: "ABEV", name: "Ambev ADR", sector: "Bebidas", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "ABEV3", adrRatio: 1 },
  { symbol: "SUZ", yahooSymbol: "SUZ", name: "Suzano ADR", sector: "Papel e celulose", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "SUZB3", adrRatio: 1 },
  { symbol: "EMBJ", yahooSymbol: "EMBJ", name: "Embraer ADR", sector: "Aviação", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "EMBJ3", adrRatio: 1 },
  { symbol: "GGB", yahooSymbol: "GGB", name: "Gerdau ADR", sector: "Siderurgia", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "GGBR4", adrRatio: 1 },
  { symbol: "AXIA", yahooSymbol: "AXIA", name: "Axia Energia ADR", sector: "Geração e transmissão", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "AXIA3", adrRatio: 1 },
  { symbol: "ELPC", yahooSymbol: "ELPC", name: "Copel ADR", sector: "Energia elétrica", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "CPLE3", adrRatio: 4 },
  { symbol: "EGIEY", yahooSymbol: "EGIEY", name: "Engie Brasil ADR", sector: "Geração e transmissão", market: "ADR", exchange: "OTC", currency: "USD", b3Equivalent: "EGIE3", adrRatio: 1 },
  { symbol: "SBS", yahooSymbol: "SBS", name: "Sabesp ADR", sector: "Saneamento", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "SBSP3", adrRatio: 1 },
  { symbol: "NU", yahooSymbol: "NU", name: "Nu Holdings (Nubank)", sector: "Fintech / Bancos", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: "ROXO34", adrRatio: null },
  { symbol: "XP", yahooSymbol: "XP", name: "XP Inc.", sector: "Financeiro", market: "ADR", exchange: "NASDAQ", currency: "USD", b3Equivalent: "XPBR31", adrRatio: null },
  { symbol: "STNE", yahooSymbol: "STNE", name: "StoneCo Ltd.", sector: "Pagamentos", market: "ADR", exchange: "NASDAQ", currency: "USD", b3Equivalent: null, adrRatio: null },
  { symbol: "PAGS", yahooSymbol: "PAGS", name: "PagSeguro Digital", sector: "Pagamentos", market: "ADR", exchange: "NYSE", currency: "USD", b3Equivalent: null, adrRatio: null },
];

type YahooChartResponse = {
  chart?: {
    result?: Array<{
      meta?: {
        regularMarketPrice?: unknown;
        regularMarketChangePercent?: unknown;
        chartPreviousClose?: unknown;
        previousClose?: unknown;
        regularMarketVolume?: unknown;
        regularMarketTime?: unknown;
        fiftyTwoWeekHigh?: unknown;
        fiftyTwoWeekLow?: unknown;
      };
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
  };
};

type BcbObservation = { data?: unknown; valor?: unknown };

let overviewCache: { expiresAt: number; data: EquitiesOverviewSnapshot } | null = null;
let overviewInFlight: Promise<EquitiesOverviewSnapshot> | null = null;
let macroCache: { expiresAt: number; data: BcbMacroSnapshot } | null = null;

export function clearEquitiesFeedCache() {
  overviewCache = null;
  overviewInFlight = null;
  macroCache = null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function computeRsi14(closes: number[]): number | null {
  if (closes.length < 15) return null;
  const period = 14;
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) avgGain += diff;
    else avgLoss += Math.abs(diff);
  }
  avgGain /= period;
  avgLoss /= period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  const rs = avgGain / avgLoss;
  return roundTo(100 - 100 / (1 + rs), 1);
}

export function computeAnnualizedVolatility(closes: number[]): number | null {
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) {
      returns.push(Math.log(closes[i] / closes[i - 1]));
    }
  }
  if (returns.length < 5) return null;
  const recent = returns.slice(-20);
  const mean = recent.reduce((acc, r) => acc + r, 0) / recent.length;
  const variance = recent.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (recent.length - 1);
  return roundTo(Math.sqrt(variance) * Math.sqrt(252) * 100, 1);
}

async function fetchYahooChart(yahooSymbol: string, range = "3mo"): Promise<YahooChartResponse | null> {
  if (!SYMBOL_REGEX.test(yahooSymbol)) {
    throw new Error("INVALID_YAHOO_SYMBOL");
  }
  const hosts = [YAHOO_CHART_BASE, "https://query2.finance.yahoo.com/v8/finance/chart"];
  for (const base of hosts) {
    const url = new URL(`${base}/${encodeURIComponent(yahooSymbol)}`);
    url.searchParams.set("interval", "1d");
    url.searchParams.set("range", range);

    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.ok) {
        return (await response.json()) as YahooChartResponse;
      }
      if (response.status !== 429) return null;
    } catch {
      return null;
    }
  }
  return null;
}

async function fetchBcbSeries(seriesId: 432 | 13522 | 189): Promise<{ value: number | null; date: string | null }> {
  const url = new URL(`${BCB_SGS_BASE}/bcdata.sgs.${seriesId}/dados/ultimos/1`);
  url.searchParams.set("formato", "json");
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return { value: null, date: null };
    const rows = (await response.json()) as BcbObservation[];
    const first = Array.isArray(rows) ? rows[0] : undefined;
    const rawVal = typeof first?.valor === "string" ? Number(first.valor.replace(",", ".")) : NaN;
    const date = typeof first?.data === "string" ? first.data.trim() : null;
    return { value: Number.isFinite(rawVal) ? roundTo(rawVal, 2) : null, date };
  } catch {
    return { value: null, date: null };
  }
}

async function fetchMacroSnapshot(): Promise<BcbMacroSnapshot> {
  if (macroCache && macroCache.expiresAt > Date.now()) {
    return macroCache.data;
  }

  const [selic, ipca, igpm, fx, ibov] = await Promise.all([
    fetchBcbSeries(432),
    fetchBcbSeries(13522),
    fetchBcbSeries(189),
    fetchYahooChart("USDBRL=X", "5d"),
    fetchYahooChart("^BVSP", "5d"),
  ]);

  const fxPrice = fx?.chart?.result?.[0]?.meta?.regularMarketPrice;
  const usdBrl = isFiniteNumber(fxPrice) ? roundTo(fxPrice, 4) : null;

  const ibovMeta = ibov?.chart?.result?.[0]?.meta;
  const ibovespa = isFiniteNumber(ibovMeta?.regularMarketPrice) ? roundTo(ibovMeta.regularMarketPrice, 2) : null;
  const ibovespaChangePercent = isFiniteNumber(ibovMeta?.regularMarketChangePercent)
    ? roundTo(ibovMeta.regularMarketChangePercent, 2)
    : null;
  const ibovAsOf = isFiniteNumber(ibovMeta?.regularMarketTime)
    ? new Date(ibovMeta.regularMarketTime * 1000).toISOString()
    : null;

  const data: BcbMacroSnapshot = {
    selic: selic.value,
    ipca12m: ipca.value,
    igpm: igpm.value,
    usdBrl,
    ibovespa,
    ibovespaChangePercent,
    asOf: {
      selic: selic.date,
      ipca12m: ipca.date,
      igpm: igpm.date,
      ibovespa: ibovAsOf,
    },
    source: "bcb-sgs",
  };

  if (data.selic != null || data.ipca12m != null || data.igpm != null || data.usdBrl != null || data.ibovespa != null) {
    macroCache = { expiresAt: Date.now() + MACRO_CACHE_TTL_MS, data };
  }
  return data;
}

async function fetchAssetsInBatches(definitions: AssetDefinition[], usdBrl: number | null): Promise<EquityQuote[]> {
  const results: EquityQuote[] = [];
  const batchSize = 3;

  for (let i = 0; i < definitions.length; i += batchSize) {
    if (i > 0) {
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    const batch = definitions.slice(i, i + batchSize);
    const batchQuotes = await Promise.all(
      batch.map(async (def): Promise<EquityQuote> => {
        const chart = await fetchYahooChart(def.yahooSymbol, "3mo");
        const entry = chart?.chart?.result?.[0];
        const meta = entry?.meta;
        const rawCloses = entry?.indicators?.quote?.[0]?.close ?? [];
        const closes = rawCloses.filter((v): v is number => isFiniteNumber(v) && v > 0);

        const price = isFiniteNumber(meta?.regularMarketPrice) ? roundTo(meta.regularMarketPrice, 2) : null;
        let changePercent: number | null = null;
        if (isFiniteNumber(meta?.regularMarketChangePercent)) {
          changePercent = roundTo(meta.regularMarketChangePercent, 2);
        } else if (price != null && closes.length >= 2) {
          const prev = closes[closes.length - 2];
          if (prev > 0) changePercent = roundTo(((price - prev) / prev) * 100, 2);
        }

        const volume = isFiniteNumber(meta?.regularMarketVolume) ? Math.round(meta.regularMarketVolume) : null;
        const high52w = isFiniteNumber(meta?.fiftyTwoWeekHigh) ? roundTo(meta.fiftyTwoWeekHigh, 2) : null;
        const low52w = isFiniteNumber(meta?.fiftyTwoWeekLow) ? roundTo(meta.fiftyTwoWeekLow, 2) : null;
        const asOf = isFiniteNumber(meta?.regularMarketTime)
          ? new Date(meta.regularMarketTime * 1000).toISOString()
          : null;

        const brlParityPrice =
          def.market === "ADR" && price != null && usdBrl != null && def.adrRatio != null && def.adrRatio > 0
            ? roundTo((price * usdBrl) / def.adrRatio, 2)
            : null;

        return {
          symbol: def.symbol,
          yahooSymbol: def.yahooSymbol,
          name: def.name,
          sector: def.sector,
          market: def.market,
          exchange: def.exchange,
          currency: def.currency,
          b3Equivalent: def.b3Equivalent,
          adrRatio: def.adrRatio,
          price,
          changePercent,
          volume,
          high52w,
          low52w,
          rsi14: computeRsi14(closes),
          volatility20d: computeAnnualizedVolatility(closes),
          brlParityPrice,
          asOf,
          source: "yahoo-finance",
          quality: price != null && asOf != null ? "observed" : "partial",
        };
      })
    );
    results.push(...batchQuotes);
  }

  return results;
}

export async function getEquitiesOverview(): Promise<EquitiesOverviewSnapshot> {
  if (overviewCache && overviewCache.expiresAt > Date.now()) {
    return overviewCache.data;
  }
  if (overviewInFlight) return overviewInFlight;

  const task = (async (): Promise<EquitiesOverviewSnapshot> => {
    const requestedAt = new Date().toISOString();
    const warnings: string[] = [
      "br.investing.com bloqueia consultas automáticas via Cloudflare (HTTP 403) e não aceita login de conta Google pelo servidor; ações B3 e ADRs brasileiras são alimentadas em tempo real via Yahoo Finance e macro via Banco Central (SGS).",
    ];

    try {
      const macro = await fetchMacroSnapshot();
      const equities = await fetchAssetsInBatches(BRAZIL_EQUITIES, macro.usdBrl);
      const adrs = await fetchAssetsInBatches(BRAZIL_ADRS, macro.usdBrl);

      const observedCount = [...equities, ...adrs].filter(item => item.price != null).length;
      const status: "live" | "partial" | "unavailable" =
        observedCount === equities.length + adrs.length
          ? "live"
          : observedCount > 0
            ? "partial"
            : "unavailable";

      const snapshot: EquitiesOverviewSnapshot = {
        status,
        provider: "yahoo-finance",
        requestedAt,
        usdBrl: macro.usdBrl,
        ibovespa: macro.ibovespa,
        ibovespaChangePercent: macro.ibovespaChangePercent,
        equities,
        adrs,
        macro,
        referenceLinks: {
          investingEquities: "https://br.investing.com/equities",
          investingBrazilAdrs: "https://br.investing.com/equities/brazil-adrs",
        },
        warnings,
      };

      if (observedCount > 0) {
        overviewCache = { expiresAt: Date.now() + CACHE_TTL_MS, data: snapshot };
      }
      return snapshot;
    } catch {
      if (overviewCache) {
        return {
          ...overviewCache.data,
          status: "partial",
          warnings: [...warnings, "Usando cache recente devido a falha temporária de rede."],
        };
      }
      return {
        status: "unavailable",
        provider: "yahoo-finance",
        requestedAt,
        usdBrl: null,
        ibovespa: null,
        ibovespaChangePercent: null,
        equities: [],
        adrs: [],
        macro: { selic: null, ipca12m: null, igpm: null, usdBrl: null, ibovespa: null, ibovespaChangePercent: null, asOf: {}, source: "bcb-sgs" },
        referenceLinks: {
          investingEquities: "https://br.investing.com/equities",
          investingBrazilAdrs: "https://br.investing.com/equities/brazil-adrs",
        },
        warnings: [...warnings, "Não foi possível carregar ações e ADRs no momento."],
      };
    }
  })();

  overviewInFlight = task;
  try {
    return await task;
  } finally {
    overviewInFlight = null;
  }
}
