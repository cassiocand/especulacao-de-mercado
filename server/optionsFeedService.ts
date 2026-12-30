import {
  computeBlackScholesMerton,
  computeDaysToExpiration,
  computeSpreadMetrics,
  type DataStatus,
  type FavorableOptionSuggestion,
  LIQUIDITY_NOT_PROFIT_NOTE,
  type NormalizedOptionQuote,
  rankMostFavorableOptions,
  resolveNow,
  roundTo,
  scoreOptionFavorability,
  scoreOptionLiquidity,
  sortMostTradedOptions,
} from "@shared/optionsSimulator";
import { BRAZIL_EQUITIES, getEquitiesOverview } from "./equitiesFeed";
import { getOpcoesNetSnapshot, type OpcoesNetExpiration, type OpcoesNetSnapshot } from "./opcoesNet";

export const DEFAULT_MOST_TRADED_UNDERLYINGS = [
  "VALE3",
  "PETR4",
  "BOVA11",
  "ITUB4",
  "BBAS3",
  "B3SA3",
  "WEGE3",
  "PRIO3",
  "ABEV3",
  "EQTL3",
  "SBSP3",
  "EMBJ3",
] as const;

const UNDERLYING_PREFIX_MAP: Record<string, string> = {
  VALE: "VALE3",
  PETR: "PETR4",
  BOVA: "BOVA11",
  ITUB: "ITUB4",
  BBAS: "BBAS3",
  B3SA: "B3SA3",
  MGLU: "MGLU3",
  SUZB: "SUZB3",
  BBDC: "BBDC4",
  WEGE: "WEGE3",
  ABEV: "ABEV3",
  EMBJ: "EMBJ3",
  PRIO: "PRIO3",
  AXIA: "AXIA3",
  EQTL: "EQTL3",
  CPLE: "CPLE3",
  ENEV: "ENEV3",
  EGIE: "EGIE3",
  ENGI: "ENGI11",
  SBSP: "SBSP3",
};

export const PUBLIC_OPTIONS_LIMITATION_NOTICE =
  "Dados da cadeia de opções (Bid/Ask em tempo real e Open Interest) não disponíveis nesta fonte pública. Configure uma fonte autorizada ou contratada para obter livro de ofertas, volume de contratos e open interest reais.";

type CircuitBreakerRecord = {
  provider: string;
  state: "CLOSED" | "OPEN";
  consecutiveFailures: number;
  openedUntil: number | null;
  lastError: string | null;
  lastErrorAt: string | null;
  lastSuccessAt: string | null;
};

export type ProviderErrorLog = {
  timestamp: string;
  provider: string;
  operation: string;
  message: string;
};

export type NormalizedChainResult = {
  underlying: string;
  spotPrice: number | null;
  sector: string;
  historicalVolatility20d: number | null;
  riskFreeRate: number | null;
  expirationDate: string | null;
  expirations: OpcoesNetExpiration[];
  options: NormalizedOptionQuote[];
  source: string;
  dataStatus: DataStatus;
  fetchedAt: string;
  warnings: string[];
  limitationNotice: string;
};

export type MostTradedResult = {
  fetchedAt: string;
  underlyingsQueried: string[];
  options: NormalizedOptionQuote[];
  topFavorable?: FavorableOptionSuggestion[];
  bestCall?: FavorableOptionSuggestion | null;
  bestPut?: FavorableOptionSuggestion | null;
  totalAvailable: number;
  sourceSummary: string;
  dataStatus: DataStatus;
  warnings: string[];
  limitationNotice: string;
};

const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 45_000;
const CHAIN_CACHE_TTL_MS = 3 * 60_000;
const MOST_TRADED_CACHE_TTL_MS = 4 * 60_000;

const circuitBreakers = new Map<string, CircuitBreakerRecord>();
const providerErrors: ProviderErrorLog[] = [];
const retainedChains = new Map<string, { expiresAt: number; data: NormalizedChainResult }>();
const inFlightChains = new Map<string, Promise<NormalizedChainResult>>();
let retainedMostTraded: { expiresAt: number; key: string; data: MostTradedResult } | null = null;
let inFlightMostTraded: Promise<MostTradedResult> | null = null;

export function clearOptionsFeedServiceCache() {
  circuitBreakers.clear();
  providerErrors.length = 0;
  retainedChains.clear();
  inFlightChains.clear();
  retainedMostTraded = null;
  inFlightMostTraded = null;
}

function getBreaker(provider: string): CircuitBreakerRecord {
  let rec = circuitBreakers.get(provider);
  if (!rec) {
    rec = {
      provider,
      state: "CLOSED",
      consecutiveFailures: 0,
      openedUntil: null,
      lastError: null,
      lastErrorAt: null,
      lastSuccessAt: null,
    };
    circuitBreakers.set(provider, rec);
  }
  if (rec.state === "OPEN" && rec.openedUntil != null && Date.now() >= rec.openedUntil) {
    rec.state = "CLOSED";
    rec.consecutiveFailures = 0;
    rec.openedUntil = null;
  }
  return rec;
}

function recordProviderSuccess(provider: string, now: Date) {
  const rec = getBreaker(provider);
  rec.state = "CLOSED";
  rec.consecutiveFailures = 0;
  rec.openedUntil = null;
  rec.lastSuccessAt = now.toISOString();
}

function recordProviderError(provider: string, operation: string, message: string, now: Date) {
  const rec = getBreaker(provider);
  rec.consecutiveFailures += 1;
  rec.lastError = message;
  rec.lastErrorAt = now.toISOString();
  if (rec.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    rec.state = "OPEN";
    rec.openedUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
  }
  providerErrors.unshift({
    timestamp: now.toISOString(),
    provider,
    operation,
    message,
  });
  if (providerErrors.length > 50) {
    providerErrors.length = 50;
  }
}

export function getProviderTelemetry() {
  return {
    circuitBreakers: Array.from(circuitBreakers.values()),
    recentErrors: [...providerErrors],
    retainedChainsCount: retainedChains.size,
  };
}

function parseQuoteTimestamp(rawAsOf: string | null): string | null {
  if (!rawAsOf) return null;
  const trimmed = rawAsOf.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T20:00:00.000Z`;
  }
  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}T20:00:00.000Z`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function isQuoteStale(timestampIso: string | null, now: Date, staleDaysThreshold = 5): boolean {
  if (!timestampIso) return true;
  const ts = new Date(timestampIso).getTime();
  if (Number.isNaN(ts)) return true;
  return now.getTime() - ts > staleDaysThreshold * 86_400_000;
}

export function normalizeOpcoesNetSnapshot(params: {
  snapshot: OpcoesNetSnapshot;
  spotPrice: number | null;
  sector: string;
  historicalVolatility20d: number | null;
  riskFreeRate: number | null;
  isRetainedStale?: boolean;
  now?: Date | string;
}): NormalizedChainResult {
  const {
    snapshot,
    spotPrice,
    sector,
    historicalVolatility20d,
    riskFreeRate,
    isRetainedStale = false,
    now,
  } = params;

  const refNow = resolveNow(now);
  const resolvedSpot = spotPrice ?? snapshot.spotPrice;
  const expByDate = new Map(snapshot.expirations.map(e => [e.date, e]));

  const options: NormalizedOptionQuote[] = snapshot.series.map(item => {
    const optionType = item.side === "put" ? "PUT" : "CALL";
    const dte = computeDaysToExpiration(item.expirationDate, refNow);
    const expMeta = expByDate.get(item.expirationDate);
    const timestamp = parseQuoteTimestamp(item.asOf);
    const stale = isRetainedStale || isQuoteStale(timestamp, refNow);

    // Public opcoes.net.br does not provide real-time order-book Bid/Ask or Open Interest.
    // We NEVER fabricate Bid, Ask, or Open Interest.
    const bid: number | null = null;
    const ask: number | null = null;
    const { mid, spreadValue, spreadPercent } = computeSpreadMetrics(bid, ask);
    const last = item.close;

    const financialVolume = item.volume;
    const financialVolumeStatus = financialVolume != null ? "OBSERVADA" : "INDISPONIVEL";
    const tradesCount = item.trades;
    const tradesCountStatus = tradesCount != null ? "OBSERVADA" : "INDISPONIVEL";
    const openInterest: number | null = null;
    const openInterestStatus = "INDISPONIVEL";
    const volume: number | null = null;
    const volumeStatus = "INDISPONIVEL";

    const dataStatus: DataStatus = isRetainedStale
      ? "STALE_RETIDO"
      : last == null
        ? "INDISPONIVEL"
        : stale
          ? "STALE"
          : "ATRASADO";

    const greeks = computeBlackScholesMerton({
      optionType,
      spot: resolvedSpot,
      strike: item.strike,
      dteCalendarDays: dte,
      riskFreeRatePercent: riskFreeRate,
      observedIvPercent: item.iv,
      historicalVolatilityPercent: historicalVolatility20d,
      marketPrice: last,
    });

    const liquidity = scoreOptionLiquidity({
      financialVolume,
      financialVolumeStatus,
      tradesCount,
      tradesCountStatus,
      openInterest,
      openInterestStatus,
      bid,
      ask,
      spreadPercent,
      dataStatus,
      isStale: stale,
    });

    const distancePercent =
      item.distancePercent != null
        ? item.distancePercent
        : resolvedSpot != null && item.strike != null && resolvedSpot > 0
          ? roundTo(((item.strike - resolvedSpot) / resolvedSpot) * 100, 2)
          : null;

    const baseQuote: NormalizedOptionQuote = {
      symbol: item.symbol,
      underlyingSymbol: item.underlying,
      optionType,
      style: item.style,
      moneyness: item.moneyness,
      strike: item.strike,
      expirationDate: item.expirationDate,
      dte,
      dteBusinessDays: expMeta?.businessDays ?? null,
      spotPrice: resolvedSpot,
      distancePercent,
      bid,
      ask,
      last,
      mid,
      spreadValue,
      spreadPercent,
      volume,
      volumeStatus,
      financialVolume,
      financialVolumeStatus,
      tradesCount,
      tradesCountStatus,
      openInterest,
      openInterestStatus,
      timestamp,
      source: "opcoes.net.br",
      delayMinutes: dataStatus === "INDISPONIVEL" ? null : 15,
      dataStatus,
      isStale: stale,
      isEstimated: false,
      greeks,
      liquidityScore: liquidity.score,
      liquidityBreakdown: liquidity.breakdown,
      liquidityTier: liquidity.tier,
      opportunityScore: null,
      opportunityNote: LIQUIDITY_NOT_PROFIT_NOTE,
      sector,
    };

    const fav = scoreOptionFavorability(baseQuote);
    baseQuote.opportunityScore = fav.eligible ? fav.score : null;
    baseQuote.opportunityNote = fav.eligible
      ? `Score favorabilidade ${fav.score}/100 (${fav.tier}) · ${LIQUIDITY_NOT_PROFIT_NOTE}`
      : `${fav.disqualificationReasons[0] ?? "Inelegível"} · ${LIQUIDITY_NOT_PROFIT_NOTE}`;

    return baseQuote;
  });

  const sorted = sortMostTradedOptions(options);
  const overallStatus: DataStatus = isRetainedStale
    ? "STALE_RETIDO"
    : sorted.length === 0
      ? "INDISPONIVEL"
      : sorted.some(o => o.dataStatus === "ATRASADO" || o.dataStatus === "REAL")
        ? "ATRASADO"
        : "STALE";

  return {
    underlying: snapshot.underlying,
    spotPrice: resolvedSpot,
    sector,
    historicalVolatility20d,
    riskFreeRate,
    expirationDate: snapshot.expirationDate,
    expirations: snapshot.expirations,
    options: sorted,
    source: "opcoes.net.br + Yahoo Finance (HV20d/Spot) + BCB SGS (Selic)",
    dataStatus: overallStatus,
    fetchedAt: refNow.toISOString(),
    warnings: snapshot.warnings,
    limitationNotice: PUBLIC_OPTIONS_LIMITATION_NOTICE,
  };
}

export async function getNormalizedOptionChain(
  underlyingInput: string,
  expirationDate?: string,
  options?: { forceRefresh?: boolean; now?: Date | string }
): Promise<NormalizedChainResult> {
  const underlying = underlyingInput.trim().toUpperCase();
  const refNow = resolveNow(options?.now);
  const cacheKey = `${underlying}:${expirationDate ?? "default"}`;
  const cached = retainedChains.get(cacheKey);

  if (!options?.forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const existingFlight = inFlightChains.get(cacheKey);
  if (existingFlight) return existingFlight;

  const task = (async (): Promise<NormalizedChainResult> => {
    const breaker = getBreaker("opcoes.net.br");
    if (breaker.state === "OPEN") {
      if (cached) {
        return {
          ...cached.data,
          dataStatus: "STALE_RETIDO",
          options: cached.data.options.map(o => ({ ...o, dataStatus: "STALE_RETIDO", isStale: true })),
          warnings: [...cached.data.warnings, "Circuit breaker ativo no provedor opcoes.net.br; exibindo último dado retido (STALE_RETIDO)."],
        };
      }
      return {
        underlying,
        spotPrice: null,
        sector: BRAZIL_EQUITIES.find(e => e.symbol === underlying)?.sector ?? "B3",
        historicalVolatility20d: null,
        riskFreeRate: null,
        expirationDate: expirationDate ?? null,
        expirations: [],
        options: [],
        source: "opcoes.net.br",
        dataStatus: "INDISPONIVEL",
        fetchedAt: refNow.toISOString(),
        warnings: ["Provedor opcoes.net.br temporariamente em proteção (circuit breaker). Tente novamente em instantes."],
        limitationNotice: PUBLIC_OPTIONS_LIMITATION_NOTICE,
      };
    }

    try {
      const [snapshot, overview] = await Promise.all([
        getOpcoesNetSnapshot(underlying, expirationDate),
        getEquitiesOverview().catch(() => null),
      ]);

      const eqMatch = overview?.equities.find(e => e.symbol === underlying);
      const staticDef = BRAZIL_EQUITIES.find(e => e.symbol === underlying);
      const spotPrice = eqMatch?.price ?? snapshot.spotPrice;
      const hv20 = eqMatch?.volatility20d ?? null;
      const selic = overview?.macro.selic ?? null;
      const sector = eqMatch?.sector ?? staticDef?.sector ?? "B3";

      if (snapshot.status === "unavailable" || snapshot.series.length === 0) {
        recordProviderError("opcoes.net.br", `chain:${underlying}`, snapshot.warnings[0] ?? "Cadeia vazia ou indisponível", refNow);
        if (cached) {
          return {
            ...cached.data,
            dataStatus: "STALE_RETIDO",
            options: cached.data.options.map(o => ({ ...o, dataStatus: "STALE_RETIDO", isStale: true })),
            warnings: [...cached.data.warnings, "Fonte indisponível nesta tentativa; mantendo último dado real como STALE_RETIDO."],
          };
        }
      } else {
        recordProviderSuccess("opcoes.net.br", refNow);
      }

      const normalized = normalizeOpcoesNetSnapshot({
        snapshot,
        spotPrice,
        sector,
        historicalVolatility20d: hv20,
        riskFreeRate: selic,
        now: refNow,
      });

      if (normalized.options.length > 0) {
        retainedChains.set(cacheKey, { expiresAt: Date.now() + CHAIN_CACHE_TTL_MS, data: normalized });
      }
      return normalized;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao consultar cadeia de opções";
      recordProviderError("opcoes.net.br", `chain:${underlying}`, message, refNow);
      if (cached) {
        return {
          ...cached.data,
          dataStatus: "STALE_RETIDO",
          options: cached.data.options.map(o => ({ ...o, dataStatus: "STALE_RETIDO", isStale: true })),
          warnings: [...cached.data.warnings, `Falha na atualização (${message}); mantendo último dado real como STALE_RETIDO.`],
        };
      }
      return {
        underlying,
        spotPrice: null,
        sector: BRAZIL_EQUITIES.find(e => e.symbol === underlying)?.sector ?? "B3",
        historicalVolatility20d: null,
        riskFreeRate: null,
        expirationDate: expirationDate ?? null,
        expirations: [],
        options: [],
        source: "opcoes.net.br",
        dataStatus: "INDISPONIVEL",
        fetchedAt: refNow.toISOString(),
        warnings: [message],
        limitationNotice: PUBLIC_OPTIONS_LIMITATION_NOTICE,
      };
    }
  })();

  inFlightChains.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightChains.delete(cacheKey);
  }
}

export async function getMostTradedOptions(params?: {
  underlyings?: string[];
  forceRefresh?: boolean;
  limit?: number;
  now?: Date | string;
}): Promise<MostTradedResult> {
  const underlyings = (params?.underlyings?.length ? params.underlyings : [...DEFAULT_MOST_TRADED_UNDERLYINGS])
    .map(s => s.trim().toUpperCase())
    .filter(s => /^[A-Z]{4}[0-9]{1,2}$/.test(s))
    .slice(0, 14);

  const key = underlyings.join(",");
  const refNow = resolveNow(params?.now);
  const limit = params?.limit ?? 150;

  if (!params?.forceRefresh && retainedMostTraded && retainedMostTraded.key === key && retainedMostTraded.expiresAt > Date.now()) {
    return {
      ...retainedMostTraded.data,
      options: retainedMostTraded.data.options.slice(0, limit),
    };
  }

  if (inFlightMostTraded && !params?.forceRefresh) {
    const res = await inFlightMostTraded;
    return { ...res, options: res.options.slice(0, limit) };
  }

  const task = (async (): Promise<MostTradedResult> => {
    const combined: NormalizedOptionQuote[] = [];
    const warnings: string[] = [];

    // Fetch in small concurrent batches of 4 to stay fast while respecting upstream pacing
    const batchSize = 4;
    for (let i = 0; i < underlyings.length; i += batchSize) {
      const batch = underlyings.slice(i, i + batchSize);
      const chains = await Promise.all(
        batch.map(underlying =>
          getNormalizedOptionChain(underlying, undefined, {
            forceRefresh: params?.forceRefresh,
            now: refNow,
          })
        )
      );
      for (const chain of chains) {
        const traded = chain.options.filter(o => o.last != null && (o.tradesCount ?? 0) > 0);
        combined.push(...(traded.length > 0 ? traded.slice(0, 30) : chain.options.slice(0, 8)));
        if (chain.dataStatus === "INDISPONIVEL" && chain.warnings[0]) {
          warnings.push(`${chain.underlying}: ${chain.warnings[0]}`);
        }
      }
    }

    const sorted = sortMostTradedOptions(combined);
    const topFavorable = rankMostFavorableOptions(sorted, { optionType: "ALL", limit: 8 });
    const bestCall = rankMostFavorableOptions(sorted, { optionType: "CALL", limit: 1 })[0] ?? null;
    const bestPut = rankMostFavorableOptions(sorted, { optionType: "PUT", limit: 1 })[0] ?? null;

    const dataStatus: DataStatus =
      sorted.length === 0
        ? "INDISPONIVEL"
        : sorted.some(o => o.dataStatus === "ATRASADO" || o.dataStatus === "REAL")
          ? "ATRASADO"
          : sorted.some(o => o.dataStatus === "STALE_RETIDO")
            ? "STALE_RETIDO"
            : "STALE";

    const result: MostTradedResult = {
      fetchedAt: refNow.toISOString(),
      underlyingsQueried: underlyings,
      options: sorted,
      topFavorable,
      bestCall,
      bestPut,
      totalAvailable: sorted.length,
      sourceSummary: "opcoes.net.br (fechamento/atrasado) + Yahoo Finance (Spot/HV20d) + BCB SGS (Selic)",
      dataStatus,
      warnings: Array.from(new Set(warnings)),
      limitationNotice: PUBLIC_OPTIONS_LIMITATION_NOTICE,
    };

    if (sorted.length > 0) {
      retainedMostTraded = { expiresAt: Date.now() + MOST_TRADED_CACHE_TTL_MS, key, data: result };
    }
    return result;
  })();

  inFlightMostTraded = task;
  try {
    const res = await task;
    return { ...res, options: res.options.slice(0, limit) };
  } finally {
    inFlightMostTraded = null;
  }
}

export function inferUnderlyingFromOptionSymbol(symbol: string): string | null {
  const cleaned = symbol.trim().toUpperCase();
  const prefix = cleaned.slice(0, 4);
  return UNDERLYING_PREFIX_MAP[prefix] ?? null;
}

export async function findNormalizedOptionBySymbol(
  symbolInput: string,
  options?: { underlyingHint?: string; expirationDate?: string; now?: Date | string }
): Promise<NormalizedOptionQuote | null> {
  const symbol = symbolInput.trim().toUpperCase();
  if (!/^[A-Z0-9]{5,14}$/.test(symbol)) return null;

  // Check retained chains first (zero network overhead)
  for (const entry of Array.from(retainedChains.values())) {
    const match = entry.data.options.find(o => o.symbol === symbol);
    if (match) return match;
  }

  const underlying = options?.underlyingHint?.trim().toUpperCase() || inferUnderlyingFromOptionSymbol(symbol);
  if (!underlying) return null;

  const chain = await getNormalizedOptionChain(underlying, options?.expirationDate, { now: options?.now });
  return chain.options.find(o => o.symbol === symbol) ?? null;
}
