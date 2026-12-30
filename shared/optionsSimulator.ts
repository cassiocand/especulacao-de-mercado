export type OptionType = "CALL" | "PUT";
export type TradeSide = "COMPRA" | "VENDA";
export type PriceSourceType = "BID" | "ASK" | "MID" | "LAST" | "MANUAL";
export type DataStatus = "REAL" | "ATRASADO" | "ESTIMADO" | "STALE" | "STALE_RETIDO" | "INDISPONIVEL";
export type MetricQuality = "OBSERVADA" | "CALCULADA" | "ESTIMADA" | "INDISPONIVEL";
export type PositionStatus = "ABERTA" | "ENCERRADA" | "CANCELADA" | "EXPIRADA";
export type AlertSeverity = "info" | "warning" | "critical";

export type GreeksMetrics = {
  theoreticalPrice: number | null;
  delta: number | null;
  gamma: number | null;
  thetaCalendar: number | null;
  thetaTradingDay: number | null;
  vega: number | null;
  impliedVolatility: number | null;
  historicalVolatility: number | null;
  riskNeutralItmProb: number | null;
  riskFreeRate: number | null;
  quality: {
    greeks: MetricQuality;
    impliedVolatility: MetricQuality;
    historicalVolatility: MetricQuality;
    riskNeutralItmProb: MetricQuality;
  };
  disclaimer: string;
};

export type LiquidityBreakdown = {
  financialVolumeScore: number; // max 30
  tradesCountScore: number; // max 25
  openInterestScore: number; // max 15
  bidAskScore: number; // max 15
  spreadScore: number; // max 10
  freshnessScore: number; // max 5
  total: number; // 0-100
};

export type LiquidityTier =
  | "Alta liquidez"
  | "Liquidez aceitável"
  | "Atenção"
  | "Baixa liquidez";

export type NormalizedOptionQuote = {
  symbol: string;
  underlyingSymbol: string;
  optionType: OptionType;
  style: "Americana" | "Europeia" | null;
  moneyness: "ITM" | "ATM" | "OTM" | null;
  strike: number | null;
  expirationDate: string;
  dte: number | null;
  dteBusinessDays: number | null;
  spotPrice: number | null;
  distancePercent: number | null;
  bid: number | null;
  ask: number | null;
  last: number | null;
  mid: number | null;
  spreadValue: number | null;
  spreadPercent: number | null;
  volume: number | null;
  volumeStatus: MetricQuality;
  financialVolume: number | null;
  financialVolumeStatus: MetricQuality;
  tradesCount: number | null;
  tradesCountStatus: MetricQuality;
  openInterest: number | null;
  openInterestStatus: MetricQuality;
  timestamp: string | null;
  source: string;
  delayMinutes: number | null;
  dataStatus: DataStatus;
  isStale: boolean;
  isEstimated: boolean;
  greeks: GreeksMetrics;
  liquidityScore: number;
  liquidityBreakdown: LiquidityBreakdown;
  liquidityTier: LiquidityTier;
  opportunityScore: number | null;
  opportunityNote: string;
  sector?: string;
};

export type PaperOrderInput = {
  portfolioId?: string;
  symbol: string;
  underlyingSymbol: string;
  optionType: OptionType;
  strike: number;
  expirationDate: string;
  side: TradeSide;
  quantity: number;
  price: number;
  priceSource: PriceSourceType;
  simulatedAt?: string;
  brokerageFee?: number;
  slippagePercent?: number;
  thesis?: string;
  technicalStop?: number | null;
  priceTarget?: number | null;
  maxAcceptedLoss?: number | null;
  plannedHorizonDays?: number | null;
  safetyMargin?: number | null;
  simulationConfirmed: boolean;
  executionMode?: "PAPER_TRADING" | "LIVE";
  strategyGroupId?: string | null;
  actionType?: "ABRIR" | "AJUSTAR" | "ENCERRAR_PARCIAL" | "ENCERRAR_TOTAL";
};

export type OrderCostBreakdown = {
  grossValue: number;
  brokerageFee: number;
  exchangeEmoluments: number;
  settlementFees: number;
  slippageValue: number;
  totalCosts: number;
  netNotional: number;
  effectiveExecutionPrice: number;
};

export type PaperOrderRecord = {
  id: string;
  portfolioId: string;
  userId: string | null;
  symbol: string;
  underlyingSymbol: string;
  optionType: OptionType;
  strike: number;
  expirationDate: string;
  side: TradeSide;
  actionType: "ABRIR" | "AJUSTAR" | "ENCERRAR_PARCIAL" | "ENCERRAR_TOTAL";
  quantity: number;
  requestedPrice: number;
  effectivePrice: number;
  priceSource: PriceSourceType;
  costs: OrderCostBreakdown;
  thesis: string;
  technicalStop: number | null;
  priceTarget: number | null;
  maxAcceptedLoss: number | null;
  plannedHorizonDays: number | null;
  safetyMargin: number | null;
  strategyGroupId: string | null;
  quoteSource: string;
  quoteTimestamp: string | null;
  quoteStatus: DataStatus;
  simulatedAt: string;
  createdAt: string;
  mode: "PAPER_TRADING";
  status: "EXECUTADA_SIMULACAO" | "CANCELADA";
  warningsAtEntry: string[];
};

export type PaperPositionRecord = {
  id: string;
  portfolioId: string;
  userId: string | null;
  symbol: string;
  underlyingSymbol: string;
  sector: string;
  optionType: OptionType;
  strike: number;
  expirationDate: string;
  side: TradeSide;
  quantity: number;
  initialQuantity: number;
  averageEntryPrice: number;
  totalEntryCosts: number;
  totalSlippage: number;
  realizedPnl: number;
  thesis: string;
  technicalStop: number | null;
  priceTarget: number | null;
  maxAcceptedLoss: number | null;
  plannedHorizonDays: number | null;
  safetyMargin: number | null;
  openedAt: string;
  closedAt: string | null;
  status: PositionStatus;
  closeReason: string | null;
  exitPrice: number | null;
  exitPriceSource: PriceSourceType | null;
  lastQuoteSource: string;
  lastQuoteTimestamp: string | null;
  lastQuoteStatus: DataStatus;
};

export type EvaluatedPosition = PaperPositionRecord & {
  dte: number | null;
  spotPrice: number | null;
  currentPrice: number | null;
  currentBid: number | null;
  currentAsk: number | null;
  currentMid: number | null;
  currentLast: number | null;
  spreadPercent: number | null;
  investedCapital: number;
  currentMarketValue: number | null;
  conservativeExitPrice: number | null;
  conservativePriceBasis: "BID" | "ASK" | "LAST" | "INDISPONIVEL";
  grossPnl: number | null;
  netPnl: number | null;
  pnlPercent: number | null;
  pnlByBid: number | null;
  pnlByMid: number | null;
  pnlByLast: number | null;
  breakEven: number;
  dailyTheta: number | null;
  accumulatedTheta: number | null;
  distanceToStopPct: number | null;
  distanceToTargetPct: number | null;
  maxLoss: number | null;
  potentialGain: number | null;
  riskRewardRatio: number | null;
  durationHours: number;
  greeks: GreeksMetrics | null;
  isStale: boolean;
  lastTradesCount: number | null;
};

export type GuardrailCheck = {
  code: string;
  severity: "block" | "warning";
  message: string;
};

export type RiskAlert = {
  id: string;
  code: string;
  severity: AlertSeverity;
  symbol: string | null;
  underlyingSymbol: string | null;
  title: string;
  message: string;
  createdAt: string;
};

export type PortfolioRiskSummary = {
  evaluatedAt: string;
  initialCapital: number;
  cashBalance: number;
  equityConservative: number;
  equityByMid: number;
  equityByLast: number;
  totalExposure: number;
  exposurePercentOfCapital: number;
  realizedPnl: number;
  unrealizedPnlConservative: number;
  unrealizedPnlByBid: number;
  unrealizedPnlByMid: number;
  unrealizedPnlByLast: number;
  totalNetPnl: number;
  dailyPnl: number;
  weeklyPnl: number;
  estimatedMaxLoss: number;
  maxDrawdownPercent: number;
  exposureByUnderlying: Array<{ underlying: string; exposure: number; percent: number }>;
  exposureBySector: Array<{ sector: string; exposure: number; percent: number }>;
  exposureByExpiration: Array<{ expirationDate: string; exposure: number; count: number }>;
  exposureByType: { CALL: number; PUT: number };
  portfolioGreeks: {
    netDelta: number;
    netGamma: number;
    dailyTheta: number;
    netVega: number;
  };
  largestPosition: { symbol: string; underlyingSymbol: string; exposure: number; percent: number } | null;
  expiringSoonCount: number;
  illiquidPositionsCount: number;
  zeroBidPositionsCount: number;
  wideSpreadPositionsCount: number;
  alerts: RiskAlert[];
};

export type PaperAuditLogEntry = {
  id: string;
  timestamp: string;
  eventType:
    | "ORDER_SIMULATED"
    | "POSITION_CLOSED"
    | "POSITION_EXPIRED"
    | "LIVE_ORDER_BLOCKED"
    | "PORTFOLIO_RESET"
    | "PROVIDER_ERROR";
  actor: string;
  symbol: string | null;
  details: string;
  mode: "PAPER_TRADING";
};

export const B3_OPTION_EMOLUMENT_RATE = 0.000695; // 0.0695% B3 options trading fee
export const B3_OPTION_SETTLEMENT_RATE = 0.000275; // 0.0275% clearing/settlement fee
export const DEFAULT_BROKERAGE_FEE_BRL = 2.5;
export const DEFAULT_SLIPPAGE_PERCENT = 0.5;
export const MAX_RECOMMENDED_SPREAD_PCT = 8;
export const MIN_SAFE_DTE_DAYS = 7;

export const RISK_NEUTRAL_DISCLAIMER =
  "Probabilidade risk-neutral (N(d2)) é uma medida matemática sob medida neutra ao risco — NÃO representa probabilidade real de lucro.";

export const LIQUIDITY_NOT_PROFIT_NOTE =
  "Score de liquidez mede facilidade de negociação e qualidade de dados — NÃO indica oportunidade garantida de lucro.";

export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function resolveNow(now?: Date | string): Date {
  if (now instanceof Date) return now;
  if (typeof now === "string") {
    const parsed = new Date(now);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function computeDaysToExpiration(expirationDate: string, now?: Date | string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expirationDate)) return null;
  const ref = resolveNow(now);
  const exp = new Date(`${expirationDate}T21:00:00.000Z`); // ~18:00 BRT B3 close
  const diffMs = exp.getTime() - ref.getTime();
  return Math.ceil(diffMs / 86_400_000);
}

/** Standard normal PDF */
export function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26, error < 1.5e-7) */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * absX);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
  return 0.5 * (1 + sign * erf);
}

export function computeBlackScholesPrice(params: {
  optionType: OptionType;
  spot: number;
  strike: number;
  timeToExpiryYears: number;
  riskFreeRate: number;
  volatility: number;
}): number | null {
  const { optionType, spot, strike, timeToExpiryYears: T, riskFreeRate: r, volatility: sigma } = params;
  if (!(spot > 0 && strike > 0 && T > 0 && sigma > 0)) return null;
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(spot / strike) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const discount = Math.exp(-r * T);
  if (optionType === "CALL") {
    return spot * normalCdf(d1) - strike * discount * normalCdf(d2);
  }
  return strike * discount * normalCdf(-d2) - spot * normalCdf(-d1);
}

/**
 * Solves implied volatility from an observed option price using bounded bisection.
 * Returns null if market price is below intrinsic value or inputs are invalid.
 */
export function computeImpliedVolatility(params: {
  optionType: OptionType;
  marketPrice: number;
  spot: number;
  strike: number;
  timeToExpiryYears: number;
  riskFreeRate: number;
}): number | null {
  const { optionType, marketPrice, spot, strike, timeToExpiryYears: T, riskFreeRate: r } = params;
  if (!(marketPrice > 0 && spot > 0 && strike > 0 && T > 0)) return null;
  const discount = Math.exp(-r * T);
  const intrinsic =
    optionType === "CALL"
      ? Math.max(0, spot - strike * discount)
      : Math.max(0, strike * discount - spot);
  if (marketPrice <= intrinsic + 1e-4) return null;

  let low = 0.01;
  let high = 3.5;
  const pLow = computeBlackScholesPrice({ optionType, spot, strike, timeToExpiryYears: T, riskFreeRate: r, volatility: low });
  const pHigh = computeBlackScholesPrice({ optionType, spot, strike, timeToExpiryYears: T, riskFreeRate: r, volatility: high });
  if (pLow == null || pHigh == null || marketPrice < pLow || marketPrice > pHigh) return null;

  for (let i = 0; i < 45; i++) {
    const mid = (low + high) / 2;
    const pMid = computeBlackScholesPrice({ optionType, spot, strike, timeToExpiryYears: T, riskFreeRate: r, volatility: mid });
    if (pMid == null) return null;
    if (Math.abs(pMid - marketPrice) < 1e-5) return roundTo(mid * 100, 2);
    if (pMid < marketPrice) low = mid;
    else high = mid;
  }
  return roundTo(((low + high) / 2) * 100, 2);
}

export function computeBlackScholesMerton(params: {
  optionType: OptionType;
  spot: number | null;
  strike: number | null;
  dteCalendarDays: number | null;
  riskFreeRatePercent: number | null;
  observedIvPercent?: number | null;
  historicalVolatilityPercent?: number | null;
  marketPrice?: number | null;
}): GreeksMetrics {
  const {
    optionType,
    spot,
    strike,
    dteCalendarDays,
    riskFreeRatePercent,
    observedIvPercent = null,
    historicalVolatilityPercent = null,
    marketPrice = null,
  } = params;

  const empty: GreeksMetrics = {
    theoreticalPrice: null,
    delta: null,
    gamma: null,
    thetaCalendar: null,
    thetaTradingDay: null,
    vega: null,
    impliedVolatility: observedIvPercent,
    historicalVolatility: historicalVolatilityPercent,
    riskNeutralItmProb: null,
    riskFreeRate: riskFreeRatePercent,
    quality: {
      greeks: "INDISPONIVEL",
      impliedVolatility: observedIvPercent != null ? "OBSERVADA" : "INDISPONIVEL",
      historicalVolatility: historicalVolatilityPercent != null ? "CALCULADA" : "INDISPONIVEL",
      riskNeutralItmProb: "INDISPONIVEL",
    },
    disclaimer: RISK_NEUTRAL_DISCLAIMER,
  };

  if (spot == null || strike == null || dteCalendarDays == null || spot <= 0 || strike <= 0 || dteCalendarDays <= 0) {
    return empty;
  }

  const T = Math.max(dteCalendarDays, 1) / 365;
  const r = riskFreeRatePercent != null ? riskFreeRatePercent / 100 : 0.1375;

  // Derive implied volatility from observed market price only when observed IV is unavailable
  let ivPercent: number | null = observedIvPercent;
  let ivQuality: MetricQuality = observedIvPercent != null ? "OBSERVADA" : "INDISPONIVEL";
  if (ivPercent == null && marketPrice != null && marketPrice > 0) {
    const solved = computeImpliedVolatility({
      optionType,
      marketPrice,
      spot,
      strike,
      timeToExpiryYears: T,
      riskFreeRate: r,
    });
    if (solved != null) {
      ivPercent = solved;
      ivQuality = "CALCULADA";
    }
  }

  const sigmaPercent = ivPercent ?? historicalVolatilityPercent;
  if (sigmaPercent == null || sigmaPercent <= 0) {
    return {
      ...empty,
      impliedVolatility: ivPercent,
      quality: {
        ...empty.quality,
        impliedVolatility: ivQuality,
      },
    };
  }

  const sigma = sigmaPercent / 100;
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(spot / strike) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const pdfD1 = normalPdf(d1);
  const discount = Math.exp(-r * T);

  const theoreticalPrice =
    optionType === "CALL"
      ? spot * normalCdf(d1) - strike * discount * normalCdf(d2)
      : strike * discount * normalCdf(-d2) - spot * normalCdf(-d1);

  const delta = optionType === "CALL" ? normalCdf(d1) : normalCdf(d1) - 1;
  const gamma = pdfD1 / (spot * sigma * sqrtT);

  const annualTheta =
    optionType === "CALL"
      ? -(spot * pdfD1 * sigma) / (2 * sqrtT) - r * strike * discount * normalCdf(d2)
      : -(spot * pdfD1 * sigma) / (2 * sqrtT) + r * strike * discount * normalCdf(-d2);

  const thetaCalendar = annualTheta / 365;
  const thetaTradingDay = annualTheta / 252;
  const vega = (spot * pdfD1 * sqrtT) / 100; // per +1 percentage point vol move
  const riskNeutralItmProb = (optionType === "CALL" ? normalCdf(d2) : normalCdf(-d2)) * 100;

  return {
    theoreticalPrice: roundTo(theoreticalPrice, 4),
    delta: roundTo(delta, 4),
    gamma: roundTo(gamma, 4),
    thetaCalendar: roundTo(thetaCalendar, 4),
    thetaTradingDay: roundTo(thetaTradingDay, 4),
    vega: roundTo(vega, 4),
    impliedVolatility: ivPercent != null ? roundTo(ivPercent, 2) : null,
    historicalVolatility: historicalVolatilityPercent != null ? roundTo(historicalVolatilityPercent, 2) : null,
    riskNeutralItmProb: roundTo(riskNeutralItmProb, 2),
    riskFreeRate: roundTo(r * 100, 2),
    quality: {
      greeks: ivQuality === "OBSERVADA" ? "CALCULADA" : ivQuality === "CALCULADA" ? "CALCULADA" : "ESTIMADA",
      impliedVolatility: ivQuality,
      historicalVolatility: historicalVolatilityPercent != null ? "CALCULADA" : "INDISPONIVEL",
      riskNeutralItmProb: "CALCULADA",
    },
    disclaimer: RISK_NEUTRAL_DISCLAIMER,
  };
}

export function classifyLiquidityTier(score: number): LiquidityTier {
  if (score >= 80) return "Alta liquidez";
  if (score >= 60) return "Liquidez aceitável";
  if (score >= 40) return "Atenção";
  return "Baixa liquidez";
}

export function computeSpreadMetrics(bid: number | null, ask: number | null): {
  mid: number | null;
  spreadValue: number | null;
  spreadPercent: number | null;
} {
  if (bid == null || ask == null || bid < 0 || ask <= 0 || ask < bid) {
    return { mid: null, spreadValue: null, spreadPercent: null };
  }
  const mid = roundTo((bid + ask) / 2, 4);
  const spreadValue = roundTo(ask - bid, 4);
  const spreadPercent = mid > 0 ? roundTo((spreadValue / mid) * 100, 2) : null;
  return { mid, spreadValue, spreadPercent };
}

/**
 * Transparent 0-100 Liquidity Ranking Engine.
 * Only observed metrics earn full points — missing/unavailable metrics score 0 (never fabricated).
 */
export function scoreOptionLiquidity(input: {
  financialVolume: number | null;
  financialVolumeStatus: MetricQuality;
  tradesCount: number | null;
  tradesCountStatus: MetricQuality;
  openInterest: number | null;
  openInterestStatus: MetricQuality;
  bid: number | null;
  ask: number | null;
  spreadPercent: number | null;
  dataStatus: DataStatus;
  isStale: boolean;
}): { score: number; breakdown: LiquidityBreakdown; tier: LiquidityTier } {
  // 1. Observed financial volume (0-30 pts, log scale up to R$ 1M+)
  let financialVolumeScore = 0;
  if (input.financialVolumeStatus === "OBSERVADA" && input.financialVolume != null && input.financialVolume > 0) {
    const normalized = Math.min(1, Math.log10(input.financialVolume + 1) / 6);
    financialVolumeScore = Math.round(normalized * 30);
  }

  // 2. Observed trades count (0-25 pts, log scale up to 500+ trades)
  let tradesCountScore = 0;
  if (input.tradesCountStatus === "OBSERVADA" && input.tradesCount != null && input.tradesCount > 0) {
    const normalized = Math.min(1, Math.log10(input.tradesCount + 1) / Math.log10(501));
    tradesCountScore = Math.round(normalized * 25);
  }

  // 3. Observed open interest (0-15 pts, log scale up to 100k contracts)
  let openInterestScore = 0;
  if (input.openInterestStatus === "OBSERVADA" && input.openInterest != null && input.openInterest > 0) {
    const normalized = Math.min(1, Math.log10(input.openInterest + 1) / 5);
    openInterestScore = Math.round(normalized * 15);
  }

  // 4. Bid/Ask book availability (0-15 pts)
  let bidAskScore = 0;
  if (input.bid != null && input.bid > 0 && input.ask != null && input.ask > 0) {
    bidAskScore = 15;
  } else if (input.ask != null && input.ask > 0) {
    bidAskScore = 4;
  }

  // 5. Spread tightness (0-10 pts)
  let spreadScore = 0;
  if (input.spreadPercent != null) {
    if (input.spreadPercent <= 2) spreadScore = 10;
    else if (input.spreadPercent <= 5) spreadScore = 8;
    else if (input.spreadPercent <= 8) spreadScore = 5;
    else if (input.spreadPercent <= 15) spreadScore = 2;
    else spreadScore = 0;
  }

  // 6. Data freshness & quality (0-5 pts)
  let freshnessScore = 0;
  if (!input.isStale) {
    if (input.dataStatus === "REAL") freshnessScore = 5;
    else if (input.dataStatus === "ATRASADO") freshnessScore = 4;
    else if (input.dataStatus === "ESTIMADO") freshnessScore = 2;
  }

  const total = Math.min(
    100,
    financialVolumeScore + tradesCountScore + openInterestScore + bidAskScore + spreadScore + freshnessScore
  );

  return {
    score: total,
    breakdown: {
      financialVolumeScore,
      tradesCountScore,
      openInterestScore,
      bidAskScore,
      spreadScore,
      freshnessScore,
      total,
    },
    tier: classifyLiquidityTier(total),
  };
}

export function sortMostTradedOptions(options: NormalizedOptionQuote[]): NormalizedOptionQuote[] {
  return [...options].sort((a, b) => {
    const aObsVol = a.financialVolumeStatus === "OBSERVADA" ? (a.financialVolume ?? 0) : -1;
    const bObsVol = b.financialVolumeStatus === "OBSERVADA" ? (b.financialVolume ?? 0) : -1;
    if (aObsVol !== bObsVol) return bObsVol - aObsVol;

    const aTrades = a.tradesCountStatus === "OBSERVADA" ? (a.tradesCount ?? 0) : -1;
    const bTrades = b.tradesCountStatus === "OBSERVADA" ? (b.tradesCount ?? 0) : -1;
    if (aTrades !== bTrades) return bTrades - aTrades;

    const aOi = a.openInterestStatus === "OBSERVADA" ? (a.openInterest ?? 0) : -1;
    const bOi = b.openInterestStatus === "OBSERVADA" ? (b.openInterest ?? 0) : -1;
    if (aOi !== bOi) return bOi - aOi;

    if (a.liquidityScore !== b.liquidityScore) return b.liquidityScore - a.liquidityScore;

    const aSpread = a.spreadPercent ?? 999;
    const bSpread = b.spreadPercent ?? 999;
    return aSpread - bSpread;
  });
}

export function calculateOrderCosts(params: {
  side: TradeSide;
  quantity: number;
  price: number;
  brokerageFee?: number;
  slippagePercent?: number;
}): OrderCostBreakdown {
  const {
    side,
    quantity,
    price,
    brokerageFee = DEFAULT_BROKERAGE_FEE_BRL,
    slippagePercent = DEFAULT_SLIPPAGE_PERCENT,
  } = params;

  const grossValue = roundTo(quantity * price, 2);
  const exchangeEmoluments = roundTo(grossValue * B3_OPTION_EMOLUMENT_RATE, 2);
  const settlementFees = roundTo(grossValue * B3_OPTION_SETTLEMENT_RATE, 2);
  const slippageValue = roundTo(grossValue * (slippagePercent / 100), 2);
  const totalCosts = roundTo(brokerageFee + exchangeEmoluments + settlementFees + slippageValue, 2);

  // Slippage & fees increase effective cost on COMPRA and reduce effective proceeds on VENDA
  const slippagePerUnit = price * (slippagePercent / 100);
  const effectiveExecutionPrice = roundTo(
    side === "COMPRA" ? price + slippagePerUnit : Math.max(0.01, price - slippagePerUnit),
    4
  );
  const netNotional = roundTo(
    side === "COMPRA" ? grossValue + totalCosts : grossValue - totalCosts,
    2
  );

  return {
    grossValue,
    brokerageFee: roundTo(brokerageFee, 2),
    exchangeEmoluments,
    settlementFees,
    slippageValue,
    totalCosts,
    netNotional,
    effectiveExecutionPrice,
  };
}

export function evaluatePreTradeGuardrails(params: {
  input: PaperOrderInput;
  quote: NormalizedOptionQuote | null;
  currentTotalExposure: number;
  portfolioCapital: number;
  maxExposurePct: number;
  now?: Date | string;
}): GuardrailCheck[] {
  const { input, quote, currentTotalExposure, portfolioCapital, maxExposurePct, now } = params;
  const checks: GuardrailCheck[] = [];

  if (!input.simulationConfirmed) {
    checks.push({
      code: "CONFIRMATION_REQUIRED",
      severity: "block",
      message: "É obrigatório confirmar que esta operação é exclusivamente uma SIMULAÇÃO (PAPER TRADING).",
    });
  }

  if (input.quantity <= 0 || !Number.isInteger(input.quantity)) {
    checks.push({
      code: "INVALID_QUANTITY",
      severity: "block",
      message: "A quantidade deve ser um número inteiro positivo de opções.",
    });
  }

  if (!(input.price > 0)) {
    checks.push({
      code: "INVALID_PRICE",
      severity: "block",
      message: "O preço da simulação deve ser maior que zero.",
    });
  }

  if (!quote || quote.dataStatus === "INDISPONIVEL") {
    checks.push({
      code: "DATA_UNAVAILABLE",
      severity: input.priceSource === "MANUAL" ? "warning" : "block",
      message:
        input.priceSource === "MANUAL"
          ? "Dado de mercado indisponível para este contrato; operação utilizando preço manual informado."
          : "Cotação indisponível na fonte atual. Use preço manual apenas para estudo educacional explícito.",
    });
  }

  if (quote) {
    if (quote.bid === 0) {
      checks.push({
        code: "ZERO_BID",
        severity: "warning",
        message: "Bid igual a zero (R$ 0,00): risco severo de iliquidez ao tentar encerrar posição comprada.",
      });
    }
    if (quote.ask == null) {
      checks.push({
        code: "MISSING_ASK",
        severity: "warning",
        message: "Ask indisponível nesta fonte de dados (sem livro de ofertas em tempo real).",
      });
    }
    if (quote.spreadPercent != null && quote.spreadPercent > MAX_RECOMMENDED_SPREAD_PCT) {
      checks.push({
        code: "EXCESSIVE_SPREAD",
        severity: "warning",
        message: `Spread percentual elevado (${quote.spreadPercent}% > ${MAX_RECOMMENDED_SPREAD_PCT}%).`,
      });
    }
    if (quote.isStale || quote.dataStatus === "STALE" || quote.dataStatus === "STALE_RETIDO") {
      checks.push({
        code: "STALE_QUOTE",
        severity: "warning",
        message: "A cotação utilizada está defasada (STALE) ou retida de consulta anterior.",
      });
    }
  }

  const dte = computeDaysToExpiration(input.expirationDate, now);
  if (dte != null && dte <= 0) {
    checks.push({
      code: "EXPIRED_CONTRACT",
      severity: "block",
      message: "O contrato selecionado já atingiu ou ultrapassou a data de vencimento.",
    });
  } else if (dte != null && dte < MIN_SAFE_DTE_DAYS) {
    checks.push({
      code: "LOW_DTE",
      severity: "warning",
      message: `Vencimento muito próximo (DTE = ${dte} dias < ${MIN_SAFE_DTE_DAYS} dias): aceleração forte de Theta e risco de virar pó.`,
    });
  }

  const estimatedOrderValue = input.quantity * input.price;
  if (input.maxAcceptedLoss != null && input.maxAcceptedLoss > 0 && input.side === "COMPRA") {
    if (estimatedOrderValue > input.maxAcceptedLoss) {
      checks.push({
        code: "EXCEEDS_MAX_RISK",
        severity: "warning",
        message: `O valor exposto (R$ ${estimatedOrderValue.toFixed(2)}) excede a perda máxima definida (R$ ${input.maxAcceptedLoss.toFixed(2)}).`,
      });
    }
  }

  const maxAllowedExposure = (portfolioCapital * maxExposurePct) / 100;
  if (currentTotalExposure + estimatedOrderValue > maxAllowedExposure) {
    checks.push({
      code: "EXCEEDS_EXPOSURE_LIMIT",
      severity: "warning",
      message: `A exposição total projetada ultrapassa o limite definido de ${maxExposurePct}% do capital simulado.`,
    });
  }

  if (input.side === "VENDA" && input.actionType !== "ENCERRAR_PARCIAL" && input.actionType !== "ENCERRAR_TOTAL") {
    const hasMargin = input.safetyMargin != null && input.safetyMargin > 0;
    const hasStop = input.technicalStop != null && input.technicalStop > 0;
    if (!hasMargin) {
      checks.push({
        code: "UNCOVERED_SHORT_NO_MARGIN",
        severity: "block",
        message:
          "Venda descoberta em simulação exige definição explícita de margem de segurança (R$) — risco potencial ilimitado em CALL e elevado em PUT.",
      });
    } else if (!hasStop) {
      checks.push({
        code: "SHORT_WITHOUT_STOP",
        severity: "warning",
        message: "Venda de opção simulada sem stop técnico definido. Atenção ao risco assimétrico.",
      });
    }
  }

  return checks;
}

export function evaluatePositionMetrics(params: {
  position: PaperPositionRecord;
  quote: NormalizedOptionQuote | null;
  now?: Date | string;
}): EvaluatedPosition {
  const { position, quote, now } = params;
  const refNow = resolveNow(now);
  const openedDate = new Date(position.openedAt);
  const endDate = position.closedAt ? new Date(position.closedAt) : refNow;
  const durationHours = Math.max(0, roundTo((endDate.getTime() - openedDate.getTime()) / 3_600_000, 1));
  const dte = computeDaysToExpiration(position.expirationDate, refNow);

  const currentBid = quote?.bid ?? null;
  const currentAsk = quote?.ask ?? null;
  const currentMid = quote?.mid ?? null;
  const currentLast = quote?.last ?? null;

  // Conservative exit valuation:
  // LONG prefers Bid; SHORT prefers Ask; fallback to Last only if book unavailable (labeled explicitly).
  let conservativeExitPrice: number | null = null;
  let conservativePriceBasis: "BID" | "ASK" | "LAST" | "INDISPONIVEL" = "INDISPONIVEL";
  if (position.status !== "ABERTA" && position.exitPrice != null) {
    conservativeExitPrice = position.exitPrice;
    conservativePriceBasis = position.exitPriceSource === "BID" ? "BID" : position.exitPriceSource === "ASK" ? "ASK" : "LAST";
  } else if (position.side === "COMPRA") {
    if (currentBid != null && currentBid > 0) {
      conservativeExitPrice = currentBid;
      conservativePriceBasis = "BID";
    } else if (currentLast != null && currentLast > 0) {
      conservativeExitPrice = currentLast;
      conservativePriceBasis = "LAST";
    }
  } else {
    if (currentAsk != null && currentAsk > 0) {
      conservativeExitPrice = currentAsk;
      conservativePriceBasis = "ASK";
    } else if (currentLast != null && currentLast > 0) {
      conservativeExitPrice = currentLast;
      conservativePriceBasis = "LAST";
    }
  }

  const computeGrossAtPrice = (markPrice: number | null): number | null => {
    if (markPrice == null) return null;
    const diff =
      position.side === "COMPRA"
        ? markPrice - position.averageEntryPrice
        : position.averageEntryPrice - markPrice;
    return roundTo(diff * position.quantity, 2);
  };

  const investedCapital = roundTo(
    position.side === "COMPRA"
      ? position.averageEntryPrice * position.quantity + position.totalEntryCosts
      : Math.max(position.safetyMargin ?? 0, position.averageEntryPrice * position.quantity),
    2
  );

  const pnlByBid =
    position.status === "ABERTA"
      ? computeGrossAtPrice(currentBid)
      : position.exitPrice != null
        ? computeGrossAtPrice(position.exitPrice)
        : null;
  const pnlByMid =
    position.status === "ABERTA" ? computeGrossAtPrice(currentMid) : null;
  const pnlByLast =
    position.status === "ABERTA"
      ? computeGrossAtPrice(currentLast)
      : position.exitPrice != null
        ? computeGrossAtPrice(position.exitPrice)
        : null;

  const grossPnl =
    position.status === "ABERTA"
      ? computeGrossAtPrice(conservativeExitPrice)
      : roundTo(position.realizedPnl + position.totalEntryCosts, 2);

  const netPnl =
    position.status === "ABERTA"
      ? grossPnl != null
        ? roundTo(grossPnl - position.totalEntryCosts, 2)
        : null
      : roundTo(position.realizedPnl, 2);

  const pnlPercent =
    netPnl != null && investedCapital > 0 ? roundTo((netPnl / investedCapital) * 100, 2) : null;

  const currentMarketValue =
    conservativeExitPrice != null ? roundTo(conservativeExitPrice * position.quantity, 2) : null;

  const breakEven = roundTo(
    position.optionType === "CALL"
      ? position.strike + position.averageEntryPrice
      : Math.max(0, position.strike - position.averageEntryPrice),
    2
  );

  const dailyThetaUnit = quote?.greeks.thetaCalendar ?? null;
  const sign = position.side === "COMPRA" ? 1 : -1;
  const dailyTheta =
    dailyThetaUnit != null ? roundTo(dailyThetaUnit * position.quantity * sign, 2) : null;
  const elapsedDays = Math.max(0, durationHours / 24);
  const accumulatedTheta = dailyTheta != null ? roundTo(dailyTheta * elapsedDays, 2) : null;

  const referenceMark = conservativeExitPrice ?? currentLast;
  const distanceToStopPct =
    position.technicalStop != null && referenceMark != null && referenceMark > 0
      ? roundTo(((position.technicalStop - referenceMark) / referenceMark) * 100, 2)
      : null;

  const distanceToTargetPct =
    position.priceTarget != null && referenceMark != null && referenceMark > 0
      ? roundTo(((position.priceTarget - referenceMark) / referenceMark) * 100, 2)
      : null;

  // Max loss & potential gain
  const maxLoss =
    position.side === "COMPRA"
      ? roundTo(position.averageEntryPrice * position.quantity + position.totalEntryCosts, 2)
      : position.optionType === "PUT"
        ? roundTo(Math.max(0, position.strike - position.averageEntryPrice) * position.quantity, 2)
        : null; // Uncapped for naked short CALL

  const potentialGain =
    position.side === "VENDA"
      ? roundTo(position.averageEntryPrice * position.quantity - position.totalEntryCosts, 2)
      : position.priceTarget != null
        ? roundTo(
            Math.max(0, position.priceTarget - position.averageEntryPrice) * position.quantity -
              position.totalEntryCosts,
            2
          )
        : null;

  const riskAtStop =
    position.technicalStop != null && position.side === "COMPRA"
      ? Math.max(0.01, (position.averageEntryPrice - position.technicalStop) * position.quantity)
      : maxLoss;

  const riskRewardRatio =
    potentialGain != null && riskAtStop != null && riskAtStop > 0
      ? roundTo(potentialGain / riskAtStop, 2)
      : null;

  return {
    ...position,
    dte,
    spotPrice: quote?.spotPrice ?? null,
    currentPrice: conservativeExitPrice,
    currentBid,
    currentAsk,
    currentMid,
    currentLast,
    spreadPercent: quote?.spreadPercent ?? null,
    investedCapital,
    currentMarketValue,
    conservativeExitPrice,
    conservativePriceBasis,
    grossPnl,
    netPnl,
    pnlPercent,
    pnlByBid,
    pnlByMid,
    pnlByLast,
    breakEven,
    dailyTheta,
    accumulatedTheta,
    distanceToStopPct,
    distanceToTargetPct,
    maxLoss,
    potentialGain,
    riskRewardRatio,
    durationHours,
    greeks: quote?.greeks ?? null,
    isStale: quote?.isStale ?? true,
    lastTradesCount: quote?.tradesCount ?? null,
  };
}

export function expireMaturedPositions(params: {
  positions: PaperPositionRecord[];
  spotPricesByUnderlying: Record<string, number | null>;
  now?: Date | string;
}): { updated: PaperPositionRecord[]; expiredIds: string[] } {
  const refNow = resolveNow(params.now);
  const expiredIds: string[] = [];

  const updated = params.positions.map(pos => {
    if (pos.status !== "ABERTA") return pos;
    const dte = computeDaysToExpiration(pos.expirationDate, refNow);
    if (dte == null || dte > 0) return pos;

    const spot = params.spotPricesByUnderlying[pos.underlyingSymbol] ?? null;
    const intrinsic =
      spot != null
        ? pos.optionType === "CALL"
          ? Math.max(0, roundTo(spot - pos.strike, 4))
          : Math.max(0, roundTo(pos.strike - spot, 4))
        : 0;

    const pnlGross =
      pos.side === "COMPRA"
        ? (intrinsic - pos.averageEntryPrice) * pos.quantity
        : (pos.averageEntryPrice - intrinsic) * pos.quantity;
    const realized = roundTo(pos.realizedPnl + pnlGross - pos.totalEntryCosts, 2);

    expiredIds.push(pos.id);
    return {
      ...pos,
      status: "EXPIRADA" as const,
      closedAt: refNow.toISOString(),
      exitPrice: intrinsic,
      exitPriceSource: "LAST" as const,
      realizedPnl: realized,
      closeReason:
        intrinsic > 0
          ? `Expirada ITM (valor intrínseco R$ ${intrinsic.toFixed(2)})`
          : "Expirada OTM (virou pó — perda de 100% do prêmio na compra)",
    };
  });

  return { updated, expiredIds };
}

export function computePortfolioRiskAndAlerts(params: {
  evaluatedPositions: EvaluatedPosition[];
  initialCapital: number;
  maxExposurePct: number;
  now?: Date | string;
}): PortfolioRiskSummary {
  const { evaluatedPositions, initialCapital, maxExposurePct, now } = params;
  const refNow = resolveNow(now);
  const evaluatedAt = refNow.toISOString();

  const openPositions = evaluatedPositions.filter(p => p.status === "ABERTA");
  const closedPositions = evaluatedPositions.filter(p => p.status === "ENCERRADA" || p.status === "EXPIRADA");

  const realizedPnl = roundTo(
    evaluatedPositions.reduce((acc, p) => acc + p.realizedPnl, 0),
    2
  );

  const totalExposure = roundTo(
    openPositions.reduce((acc, p) => acc + p.investedCapital, 0),
    2
  );

  const unrealizedPnlConservative = roundTo(
    openPositions.reduce((acc, p) => acc + (p.netPnl ?? 0), 0),
    2
  );
  const unrealizedPnlByBid = roundTo(
    openPositions.reduce((acc, p) => acc + ((p.pnlByBid ?? 0) - (p.pnlByBid != null ? p.totalEntryCosts : 0)), 0),
    2
  );
  const unrealizedPnlByMid = roundTo(
    openPositions.reduce((acc, p) => acc + ((p.pnlByMid ?? 0) - (p.pnlByMid != null ? p.totalEntryCosts : 0)), 0),
    2
  );
  const unrealizedPnlByLast = roundTo(
    openPositions.reduce((acc, p) => acc + ((p.pnlByLast ?? 0) - (p.pnlByLast != null ? p.totalEntryCosts : 0)), 0),
    2
  );

  const cashBalance = roundTo(initialCapital + realizedPnl - totalExposure, 2);
  const equityConservative = roundTo(initialCapital + realizedPnl + unrealizedPnlConservative, 2);
  const equityByMid = roundTo(initialCapital + realizedPnl + unrealizedPnlByMid, 2);
  const equityByLast = roundTo(initialCapital + realizedPnl + unrealizedPnlByLast, 2);
  const totalNetPnl = roundTo(realizedPnl + unrealizedPnlConservative, 2);

  const oneDayAgo = refNow.getTime() - 86_400_000;
  const sevenDaysAgo = refNow.getTime() - 7 * 86_400_000;

  const dailyClosed = closedPositions
    .filter(p => p.closedAt && new Date(p.closedAt).getTime() >= oneDayAgo)
    .reduce((acc, p) => acc + p.realizedPnl, 0);
  const weeklyClosed = closedPositions
    .filter(p => p.closedAt && new Date(p.closedAt).getTime() >= sevenDaysAgo)
    .reduce((acc, p) => acc + p.realizedPnl, 0);

  const dailyPnl = roundTo(dailyClosed + unrealizedPnlConservative, 2);
  const weeklyPnl = roundTo(weeklyClosed + unrealizedPnlConservative, 2);

  const estimatedMaxLoss = roundTo(
    openPositions.reduce((acc, p) => acc + (p.maxLoss ?? p.investedCapital), 0),
    2
  );

  // Max drawdown from initial capital & realized progression
  let peak = initialCapital;
  let running = initialCapital;
  let maxDd = 0;
  const orderedClosed = [...closedPositions].sort(
    (a, b) => new Date(a.closedAt ?? a.openedAt).getTime() - new Date(b.closedAt ?? b.openedAt).getTime()
  );
  for (const pos of orderedClosed) {
    running += pos.realizedPnl;
    if (running > peak) peak = running;
    const dd = peak > 0 ? ((peak - running) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
  }
  const currentEquity = Math.max(0, equityConservative);
  if (currentEquity > peak) peak = currentEquity;
  const currentDd = peak > 0 ? ((peak - currentEquity) / peak) * 100 : 0;
  if (currentDd > maxDd) maxDd = currentDd;

  // Breakdowns
  const byUnderlyingMap = new Map<string, number>();
  const bySectorMap = new Map<string, number>();
  const byExpMap = new Map<string, { exposure: number; count: number }>();
  const exposureByType = { CALL: 0, PUT: 0 };

  let netDelta = 0;
  let netGamma = 0;
  let dailyTheta = 0;
  let netVega = 0;
  let expiringSoonCount = 0;
  let illiquidPositionsCount = 0;
  let zeroBidPositionsCount = 0;
  let wideSpreadPositionsCount = 0;
  let largestPosition: PortfolioRiskSummary["largestPosition"] = null;

  const alerts: RiskAlert[] = [];

  for (const pos of openPositions) {
    byUnderlyingMap.set(pos.underlyingSymbol, (byUnderlyingMap.get(pos.underlyingSymbol) ?? 0) + pos.investedCapital);
    bySectorMap.set(pos.sector || "Não classificado", (bySectorMap.get(pos.sector || "Não classificado") ?? 0) + pos.investedCapital);
    const expEntry = byExpMap.get(pos.expirationDate) ?? { exposure: 0, count: 0 };
    byExpMap.set(pos.expirationDate, { exposure: roundTo(expEntry.exposure + pos.investedCapital, 2), count: expEntry.count + 1 });
    exposureByType[pos.optionType] = roundTo(exposureByType[pos.optionType] + pos.investedCapital, 2);

    const sign = pos.side === "COMPRA" ? 1 : -1;
    if (pos.greeks?.delta != null) netDelta += pos.greeks.delta * pos.quantity * sign;
    if (pos.greeks?.gamma != null) netGamma += pos.greeks.gamma * pos.quantity * sign;
    if (pos.dailyTheta != null) dailyTheta += pos.dailyTheta;
    if (pos.greeks?.vega != null) netVega += pos.greeks.vega * pos.quantity * sign;

    if (!largestPosition || pos.investedCapital > largestPosition.exposure) {
      largestPosition = {
        symbol: pos.symbol,
        underlyingSymbol: pos.underlyingSymbol,
        exposure: pos.investedCapital,
        percent: initialCapital > 0 ? roundTo((pos.investedCapital / initialCapital) * 100, 2) : 0,
      };
    }

    if (pos.dte != null && pos.dte < MIN_SAFE_DTE_DAYS) {
      expiringSoonCount++;
      alerts.push({
        id: `dte-${pos.id}`,
        code: "LOW_DTE",
        severity: pos.dte <= 2 ? "critical" : "warning",
        symbol: pos.symbol,
        underlyingSymbol: pos.underlyingSymbol,
        title: `Vencimento próximo (${pos.dte}d)`,
        message: `${pos.symbol} vence em ${pos.dte} dia(s) (${pos.expirationDate}). Aceleração de perda por Theta.`,
        createdAt: evaluatedAt,
      });
    }

    if (pos.currentBid === 0) {
      zeroBidPositionsCount++;
      alerts.push({
        id: `bid0-${pos.id}`,
        code: "ZERO_BID",
        severity: "critical",
        symbol: pos.symbol,
        underlyingSymbol: pos.underlyingSymbol,
        title: "Bid igual a zero",
        message: `${pos.symbol} está sem comprador no book (Bid = R$ 0,00).`,
        createdAt: evaluatedAt,
      });
    }

    if (pos.spreadPercent != null && pos.spreadPercent > MAX_RECOMMENDED_SPREAD_PCT) {
      wideSpreadPositionsCount++;
      alerts.push({
        id: `spread-${pos.id}`,
        code: "WIDE_SPREAD",
        severity: "warning",
        symbol: pos.symbol,
        underlyingSymbol: pos.underlyingSymbol,
        title: `Spread elevado (${pos.spreadPercent}%)`,
        message: `${pos.symbol} apresenta spread de ${pos.spreadPercent}% (acima do limite de ${MAX_RECOMMENDED_SPREAD_PCT}%).`,
        createdAt: evaluatedAt,
      });
    }

    if (pos.lastTradesCount == null || pos.lastTradesCount < 3) {
      illiquidPositionsCount++;
      alerts.push({
        id: `illiquid-${pos.id}`,
        code: "NO_RECENT_TRADES",
        severity: "warning",
        symbol: pos.symbol,
        underlyingSymbol: pos.underlyingSymbol,
        title: "Baixa liquidez / poucos negócios",
        message: `${pos.symbol} apresenta poucos ou nenhum negócio recente observado.`,
        createdAt: evaluatedAt,
      });
    }

    if (pos.isStale) {
      alerts.push({
        id: `stale-${pos.id}`,
        code: "STALE_QUOTE",
        severity: "warning",
        symbol: pos.symbol,
        underlyingSymbol: pos.underlyingSymbol,
        title: "Cotação defasada (STALE)",
        message: `${pos.symbol} está marcada com cotação atrasada ou indisponível.`,
        createdAt: evaluatedAt,
      });
    }

    if (pos.pnlPercent != null) {
      if (pos.pnlPercent <= -65) {
        alerts.push({
          id: `loss65-${pos.id}`,
          code: "LOSS_65",
          severity: "critical",
          symbol: pos.symbol,
          underlyingSymbol: pos.underlyingSymbol,
          title: `Perda crítica (${pos.pnlPercent}%)`,
          message: `${pos.symbol} acumula perda superior a 65% do capital alocado.`,
          createdAt: evaluatedAt,
        });
      } else if (pos.pnlPercent <= -50) {
        alerts.push({
          id: `loss50-${pos.id}`,
          code: "LOSS_50",
          severity: "critical",
          symbol: pos.symbol,
          underlyingSymbol: pos.underlyingSymbol,
          title: `Perda acima de 50% (${pos.pnlPercent}%)`,
          message: `${pos.symbol} atingiu perda de ${pos.pnlPercent}%.`,
          createdAt: evaluatedAt,
        });
      } else if (pos.pnlPercent <= -35) {
        alerts.push({
          id: `loss35-${pos.id}`,
          code: "LOSS_35",
          severity: "warning",
          symbol: pos.symbol,
          underlyingSymbol: pos.underlyingSymbol,
          title: `Perda acima de 35% (${pos.pnlPercent}%)`,
          message: `${pos.symbol} acumula perda de ${pos.pnlPercent}%. Revise o plano de risco.`,
          createdAt: evaluatedAt,
        });
      }
    }

    if (pos.maxAcceptedLoss != null && pos.netPnl != null && -pos.netPnl > pos.maxAcceptedLoss) {
      alerts.push({
        id: `maxloss-${pos.id}`,
        code: "LOSS_ABOVE_LIMIT",
        severity: "critical",
        symbol: pos.symbol,
        underlyingSymbol: pos.underlyingSymbol,
        title: "Perda acima do limite definido",
        message: `${pos.symbol} superou a perda máxima planejada de R$ ${pos.maxAcceptedLoss.toFixed(2)}.`,
        createdAt: evaluatedAt,
      });
    }
  }

  const exposureByUnderlying = Array.from(byUnderlyingMap.entries())
    .map(([underlying, exposure]) => ({
      underlying,
      exposure: roundTo(exposure, 2),
      percent: totalExposure > 0 ? roundTo((exposure / totalExposure) * 100, 1) : 0,
    }))
    .sort((a, b) => b.exposure - a.exposure);

  const exposureBySector = Array.from(bySectorMap.entries())
    .map(([sector, exposure]) => ({
      sector,
      exposure: roundTo(exposure, 2),
      percent: totalExposure > 0 ? roundTo((exposure / totalExposure) * 100, 1) : 0,
    }))
    .sort((a, b) => b.exposure - a.exposure);

  const exposureByExpiration = Array.from(byExpMap.entries())
    .map(([expirationDate, entry]) => ({ expirationDate, ...entry }))
    .sort((a, b) => a.expirationDate.localeCompare(b.expirationDate));

  const exposurePercentOfCapital = initialCapital > 0 ? roundTo((totalExposure / initialCapital) * 100, 2) : 0;

  if (exposurePercentOfCapital > maxExposurePct) {
    alerts.push({
      id: "portfolio-exposure",
      code: "PORTFOLIO_EXPOSURE_LIMIT",
      severity: "critical",
      symbol: null,
      underlyingSymbol: null,
      title: `Exposição acima do limite (${exposurePercentOfCapital}%)`,
      message: `Exposição total em opções (${exposurePercentOfCapital}%) supera o teto configurado de ${maxExposurePct}%.`,
      createdAt: evaluatedAt,
    });
  }

  if (exposureByUnderlying.length > 1 && exposureByUnderlying[0].percent > 50) {
    alerts.push({
      id: `concentration-${exposureByUnderlying[0].underlying}`,
      code: "HIGH_CONCENTRATION",
      severity: "warning",
      symbol: null,
      underlyingSymbol: exposureByUnderlying[0].underlying,
      title: `Concentração elevada em ${exposureByUnderlying[0].underlying}`,
      message: `${exposureByUnderlying[0].percent}% da exposição está concentrada em ${exposureByUnderlying[0].underlying}.`,
      createdAt: evaluatedAt,
    });
  }

  if (dailyTheta < 0 && totalExposure > 0 && Math.abs(dailyTheta) / totalExposure > 0.03) {
    alerts.push({
      id: "excessive-theta",
      code: "EXCESSIVE_THETA",
      severity: "warning",
      symbol: null,
      underlyingSymbol: null,
      title: "Theta diário excessivo",
      message: `Decaimento diário estimado de R$ ${dailyTheta.toFixed(2)} (${roundTo((Math.abs(dailyTheta) / totalExposure) * 100, 1)}% da exposição/dia).`,
      createdAt: evaluatedAt,
    });
  }

  return {
    evaluatedAt,
    initialCapital,
    cashBalance,
    equityConservative,
    equityByMid,
    equityByLast,
    totalExposure,
    exposurePercentOfCapital,
    realizedPnl,
    unrealizedPnlConservative,
    unrealizedPnlByBid,
    unrealizedPnlByMid,
    unrealizedPnlByLast,
    totalNetPnl,
    dailyPnl,
    weeklyPnl,
    estimatedMaxLoss,
    maxDrawdownPercent: roundTo(maxDd, 2),
    exposureByUnderlying,
    exposureBySector,
    exposureByExpiration,
    exposureByType,
    portfolioGreeks: {
      netDelta: roundTo(netDelta, 2),
      netGamma: roundTo(netGamma, 4),
      dailyTheta: roundTo(dailyTheta, 2),
      netVega: roundTo(netVega, 2),
    },
    largestPosition,
    expiringSoonCount,
    illiquidPositionsCount,
    zeroBidPositionsCount,
    wideSpreadPositionsCount,
    alerts,
  };
}

export const FAVORABILITY_DISCLAIMER =
  "Sugestão baseada exclusivamente em critérios quantitativos transparentes (liquidez observada, Delta, DTE, IV vs HV20d e controle de Theta) independente do setor. Estudo educacional — NÃO constitui recomendação de investimento nem garantia de lucro.";

export type FavorabilityBreakdown = {
  liquidityPoints: number; // max 35
  deltaEfficiencyPoints: number; // max 25
  dteWindowPoints: number; // max 20
  volatilityThetaPoints: number; // max 15
  dataFreshnessPoints: number; // max 5
  total: number; // 0-100
};

export type FavorabilityEvaluation = {
  eligible: boolean;
  disqualificationReasons: string[];
  score: number;
  tier: "Muito favorável" | "Favorável" | "Moderada" | "Desfavorável";
  breakdown: FavorabilityBreakdown;
  highlights: string[];
  risks: string[];
  disclaimer: string;
};

export type FavorableOptionSuggestion = {
  rank: number;
  option: NormalizedOptionQuote;
  evaluation: FavorabilityEvaluation;
};

/**
 * Transparent cross-sector quantitative favorability ranker.
 * Uses ONLY observed market metrics + BSM-calculated Greeks — never invented data.
 */
export function scoreOptionFavorability(option: NormalizedOptionQuote): FavorabilityEvaluation {
  const disqualificationReasons: string[] = [];
  const highlights: string[] = [];
  const risks: string[] = [];

  if (option.last == null || !(option.last > 0)) {
    disqualificationReasons.push("Sem último preço observado.");
  }
  if (option.dataStatus === "INDISPONIVEL") {
    disqualificationReasons.push("Status da cotação INDISPONÍVEL.");
  }
  if (option.dte == null || option.dte < MIN_SAFE_DTE_DAYS) {
    disqualificationReasons.push(`DTE abaixo do mínimo seguro (${option.dte ?? "N/D"}d < ${MIN_SAFE_DTE_DAYS}d).`);
  }
  if (option.financialVolumeStatus !== "OBSERVADA" || (option.financialVolume ?? 0) <= 0) {
    disqualificationReasons.push("Sem volume financeiro observado.");
  }
  if (option.tradesCountStatus !== "OBSERVADA" || (option.tradesCount ?? 0) < 3) {
    disqualificationReasons.push("Menos de 3 negócios observados.");
  }

  // 1. Observed liquidity (0-35 pts)
  const liquidityPoints = Math.min(35, Math.round((option.liquidityScore / 100) * 35));
  if (option.financialVolume != null && option.tradesCount != null) {
    highlights.push(
      `Liquidez observada (${option.sector || "B3"}): R$ ${Math.round(option.financialVolume).toLocaleString("pt-BR")} em ${option.tradesCount} negócios`
    );
  }

  // 2. Directional efficiency via |Delta| & ATM proximity (0-25 pts)
  let deltaEfficiencyPoints = 0;
  const absDelta = option.greeks.delta != null ? Math.abs(option.greeks.delta) : null;
  if (absDelta != null) {
    if (absDelta >= 0.35 && absDelta <= 0.62) {
      deltaEfficiencyPoints = 25;
      highlights.push(`|Delta| ${absDelta.toFixed(2)} na faixa direcional eficiente (0,35–0,62)`);
    } else if ((absDelta >= 0.25 && absDelta < 0.35) || (absDelta > 0.62 && absDelta <= 0.75)) {
      deltaEfficiencyPoints = 17;
      highlights.push(`|Delta| ${absDelta.toFixed(2)} em zona intermediária`);
    } else if (absDelta >= 0.15 && absDelta <= 0.85) {
      deltaEfficiencyPoints = 9;
      risks.push(`|Delta| ${absDelta.toFixed(2)} mais distante do equilíbrio ATM`);
    } else {
      deltaEfficiencyPoints = 2;
      risks.push(`|Delta| extremo (${absDelta.toFixed(2)}): alta chance de virar pó ou custo elevado`);
    }
  } else if (option.distancePercent != null) {
    const absDist = Math.abs(option.distancePercent);
    deltaEfficiencyPoints = absDist <= 4 ? 16 : absDist <= 10 ? 10 : 4;
    risks.push("Delta BSM indisponível; pontuação baseada na distância ao strike.");
  }

  // 3. Healthy DTE window (0-20 pts)
  let dteWindowPoints = 0;
  if (option.dte != null) {
    if (option.dte >= 15 && option.dte <= 45) {
      dteWindowPoints = 20;
      highlights.push(`DTE de ${option.dte} dias na janela equilibrada (15–45d)`);
    } else if ((option.dte >= 10 && option.dte < 15) || (option.dte > 45 && option.dte <= 75)) {
      dteWindowPoints = 14;
      highlights.push(`DTE de ${option.dte} dias aceitável`);
    } else if (option.dte >= MIN_SAFE_DTE_DAYS) {
      dteWindowPoints = 8;
      risks.push(`DTE de ${option.dte} dias fora da janela ideal (15–45d)`);
    }
  }

  // 4. Volatility cost (IV vs HV20d) & daily Theta burn control (0-15 pts)
  let volPoints = 0;
  const iv = option.greeks.impliedVolatility;
  const hv = option.greeks.historicalVolatility;
  if (iv != null && hv != null && hv > 0) {
    const ratio = iv / hv;
    if (ratio <= 1.05) {
      volPoints = 10;
      highlights.push(`IV (${iv.toFixed(1)}%) competitiva frente à HV20d (${hv.toFixed(1)}%)`);
    } else if (ratio <= 1.25) {
      volPoints = 6;
      highlights.push(`IV (${iv.toFixed(1)}%) moderada frente à HV20d (${hv.toFixed(1)}%)`);
    } else {
      volPoints = 2;
      risks.push(`IV (${iv.toFixed(1)}%) cara frente à HV20d (${hv.toFixed(1)}%)`);
    }
  } else if (iv != null) {
    volPoints = 5;
  }

  let thetaPoints = 0;
  if (option.greeks.thetaCalendar != null && option.last != null && option.last > 0) {
    const dailyBurnPct = (Math.abs(option.greeks.thetaCalendar) / option.last) * 100;
    if (dailyBurnPct <= 1.5) {
      thetaPoints = 5;
      highlights.push(`Corrosão de Theta controlada (${dailyBurnPct.toFixed(2)}%/dia)`);
    } else if (dailyBurnPct <= 3.0) {
      thetaPoints = 3;
    } else {
      thetaPoints = 0;
      risks.push(`Theta elevado (${dailyBurnPct.toFixed(2)}% do prêmio por dia)`);
    }
  }
  const volatilityThetaPoints = volPoints + thetaPoints;

  // 5. Data freshness & book visibility (0-5 pts)
  let dataFreshnessPoints = 0;
  if (!option.isStale) {
    if (option.dataStatus === "REAL") dataFreshnessPoints = 5;
    else if (option.dataStatus === "ATRASADO") dataFreshnessPoints = 4;
    else if (option.dataStatus === "ESTIMADO") dataFreshnessPoints = 2;
  } else {
    risks.push("Cotação defasada (STALE).");
  }

  if (option.bid == null || option.ask == null) {
    risks.push("Bid/Ask indisponível na fonte pública — referência pelo último negócio.");
  } else if (option.bid === 0) {
    risks.push("Bid igual a zero: risco severo de iliquidez na saída.");
  } else if (option.spreadPercent != null && option.spreadPercent > MAX_RECOMMENDED_SPREAD_PCT) {
    risks.push(`Spread elevado (${option.spreadPercent.toFixed(1)}%).`);
  }

  const rawTotal = Math.min(
    100,
    liquidityPoints + deltaEfficiencyPoints + dteWindowPoints + volatilityThetaPoints + dataFreshnessPoints
  );
  const eligible = disqualificationReasons.length === 0;
  const total = eligible ? rawTotal : Math.min(35, rawTotal);

  const tier: FavorabilityEvaluation["tier"] =
    !eligible
      ? "Desfavorável"
      : total >= 75
        ? "Muito favorável"
        : total >= 58
          ? "Favorável"
          : total >= 42
            ? "Moderada"
            : "Desfavorável";

  return {
    eligible,
    disqualificationReasons,
    score: total,
    tier,
    breakdown: {
      liquidityPoints,
      deltaEfficiencyPoints,
      dteWindowPoints,
      volatilityThetaPoints,
      dataFreshnessPoints,
      total,
    },
    highlights,
    risks,
    disclaimer: FAVORABILITY_DISCLAIMER,
  };
}

export function rankMostFavorableOptions(
  options: NormalizedOptionQuote[],
  params?: { optionType?: "ALL" | OptionType; limit?: number }
): FavorableOptionSuggestion[] {
  const typeFilter = params?.optionType ?? "ALL";
  const limit = params?.limit ?? 10;

  const scored = options
    .filter(opt => (typeFilter === "ALL" ? true : opt.optionType === typeFilter))
    .map(opt => ({
      option: opt,
      evaluation: scoreOptionFavorability(opt),
    }))
    .filter(item => item.evaluation.eligible)
    .sort((a, b) => {
      if (b.evaluation.score !== a.evaluation.score) {
        return b.evaluation.score - a.evaluation.score;
      }
      if (b.option.liquidityScore !== a.option.liquidityScore) {
        return b.option.liquidityScore - a.option.liquidityScore;
      }
      return (b.option.financialVolume ?? 0) - (a.option.financialVolume ?? 0);
    });

  return scored.slice(0, limit).map((item, idx) => ({
    rank: idx + 1,
    option: item.option,
    evaluation: item.evaluation,
  }));
}

