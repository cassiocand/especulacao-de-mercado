import { describe, expect, it } from "vitest";
import {
  B3_OPTION_EMOLUMENT_RATE,
  B3_OPTION_SETTLEMENT_RATE,
  calculateOrderCosts,
  classifyLiquidityTier,
  computeBlackScholesMerton,
  computeBlackScholesPrice,
  computeImpliedVolatility,
  computePortfolioRiskAndAlerts,
  computeSpreadMetrics,
  evaluatePositionMetrics,
  evaluatePreTradeGuardrails,
  type NormalizedOptionQuote,
  rankMostFavorableOptions,
  scoreOptionFavorability,
  scoreOptionLiquidity,
  sortMostTradedOptions,
} from "@shared/optionsSimulator";
import {
  InMemoryPaperTradingRepository,
  PaperTradingError,
  PaperTradingService,
} from "./paperTradingStore";

const FIXED_NOW = new Date("2026-06-01T15:00:00.000Z");

function makeQuote(overrides: Partial<NormalizedOptionQuote> = {}): NormalizedOptionQuote {
  const bid = overrides.bid !== undefined ? overrides.bid : 1.5;
  const ask = overrides.ask !== undefined ? overrides.ask : 1.56;
  const spread = computeSpreadMetrics(bid, ask);
  const greeks = computeBlackScholesMerton({
    optionType: overrides.optionType ?? "CALL",
    spot: overrides.spotPrice ?? 40,
    strike: overrides.strike ?? 40,
    dteCalendarDays: overrides.dte ?? 30,
    riskFreeRatePercent: 13.75,
    marketPrice: overrides.last ?? 1.53,
    historicalVolatilityPercent: 32,
  });
  const liquidityResult = scoreOptionLiquidity({
    financialVolume: overrides.financialVolume !== undefined ? overrides.financialVolume : 1_200_000,
    financialVolumeStatus: overrides.financialVolumeStatus ?? "OBSERVADA",
    tradesCount: overrides.tradesCount !== undefined ? overrides.tradesCount : 180,
    tradesCountStatus: overrides.tradesCountStatus ?? "OBSERVADA",
    openInterest: overrides.openInterest !== undefined ? overrides.openInterest : 25_000,
    openInterestStatus: overrides.openInterestStatus ?? "OBSERVADA",
    bid,
    ask,
    spreadPercent: spread.spreadPercent,
    dataStatus: overrides.dataStatus ?? "ATRASADO",
    isStale: overrides.isStale ?? false,
  });

  return {
    symbol: "PETRF400",
    underlyingSymbol: "PETR4",
    optionType: "CALL",
    style: "Americana",
    moneyness: "ATM",
    strike: 40,
    expirationDate: "2026-07-01",
    dte: 30,
    dteBusinessDays: 21,
    spotPrice: 40,
    distancePercent: 0,
    bid,
    ask,
    last: 1.53,
    mid: spread.mid,
    spreadValue: spread.spreadValue,
    spreadPercent: spread.spreadPercent,
    volume: 800_000,
    volumeStatus: "OBSERVADA",
    financialVolume: 1_200_000,
    financialVolumeStatus: "OBSERVADA",
    tradesCount: 180,
    tradesCountStatus: "OBSERVADA",
    openInterest: 25_000,
    openInterestStatus: "OBSERVADA",
    timestamp: "2026-06-01T14:45:00.000Z",
    source: "opcoes.net.br (teste determinístico)",
    delayMinutes: 15,
    dataStatus: "ATRASADO",
    isStale: false,
    isEstimated: false,
    greeks,
    liquidityScore: liquidityResult.score,
    liquidityBreakdown: liquidityResult.breakdown,
    liquidityTier: liquidityResult.tier,
    opportunityScore: 68,
    opportunityNote: "Liquidez alta não implica oportunidade de lucro.",
    sector: "Petróleo",
    ...overrides,
  };
}

describe("Motor Quantitativo BSM, Liquidez e Guardrails (determinístico)", () => {
  it("calcula preço BSM, IV por bisseção e gregas coerentes para CALL e PUT", () => {
    const theoCall = computeBlackScholesPrice({
      optionType: "CALL",
      spot: 40,
      strike: 40,
      timeToExpiryYears: 30 / 365,
      riskFreeRate: 0.1375,
      volatility: 0.35,
    });
    expect(theoCall).not.toBeNull();
    expect(theoCall!).toBeGreaterThan(1.5);
    expect(theoCall!).toBeLessThan(2.5);

    const solvedIv = computeImpliedVolatility({
      optionType: "CALL",
      spot: 40,
      strike: 40,
      timeToExpiryYears: 30 / 365,
      riskFreeRate: 0.1375,
      marketPrice: theoCall!,
    });
    expect(solvedIv).not.toBeNull();
    expect(solvedIv!).toBeCloseTo(35, 1);

    const callMetrics = computeBlackScholesMerton({
      optionType: "CALL",
      spot: 40,
      strike: 40,
      dteCalendarDays: 30,
      riskFreeRatePercent: 13.75,
      marketPrice: theoCall!,
      historicalVolatilityPercent: 30,
    });
    expect(callMetrics.delta).toBeGreaterThan(0.45);
    expect(callMetrics.delta).toBeLessThan(0.65);
    expect(callMetrics.gamma).toBeGreaterThan(0);
    expect(callMetrics.thetaCalendar).toBeLessThan(0);
    expect(callMetrics.thetaTradingDay).toBeLessThan(callMetrics.thetaCalendar!);
    expect(callMetrics.vega).toBeGreaterThan(0);
    expect(callMetrics.quality.impliedVolatility).toBe("CALCULADA");
    expect(callMetrics.disclaimer).toContain("neutra ao risco");

    const putMetrics = computeBlackScholesMerton({
      optionType: "PUT",
      spot: 40,
      strike: 40,
      dteCalendarDays: 30,
      riskFreeRatePercent: 13.75,
      marketPrice: 1.4,
      historicalVolatilityPercent: 30,
    });
    expect(putMetrics.delta).toBeLessThan(0);
    expect(putMetrics.delta).toBeGreaterThan(-0.65);
    expect(putMetrics.gamma).toBeGreaterThan(0);
  });

  it("retorna INDISPONIVEL quando spot/strike/preço são insuficientes (sem fabricar números)", () => {
    const missing = computeBlackScholesMerton({
      optionType: "CALL",
      spot: null,
      strike: 40,
      dteCalendarDays: 30,
      riskFreeRatePercent: 13.75,
      marketPrice: 1.5,
      historicalVolatilityPercent: null,
    });
    expect(missing.delta).toBeNull();
    expect(missing.impliedVolatility).toBeNull();
    expect(missing.quality.greeks).toBe("INDISPONIVEL");
    expect(missing.quality.impliedVolatility).toBe("INDISPONIVEL");
  });

  it("calcula spread, custos B3, emolumentos, liquidação e slippage corretamente", () => {
    const spread = computeSpreadMetrics(1.0, 1.1);
    expect(spread.mid).toBe(1.05);
    expect(spread.spreadValue).toBe(0.1);
    expect(spread.spreadPercent).toBeCloseTo(9.52, 2);

    const buyCosts = calculateOrderCosts({
      side: "COMPRA",
      quantity: 1000,
      price: 2.0,
      brokerageFee: 4.5,
      slippagePercent: 1.0,
    });
    expect(buyCosts.grossValue).toBe(2000);
    expect(buyCosts.exchangeEmoluments).toBeCloseTo(2000 * B3_OPTION_EMOLUMENT_RATE, 2);
    expect(buyCosts.settlementFees).toBeCloseTo(2000 * B3_OPTION_SETTLEMENT_RATE, 2);
    expect(buyCosts.slippageValue).toBe(20);
    expect(buyCosts.effectiveExecutionPrice).toBe(2.02);
    expect(buyCosts.netNotional).toBeGreaterThan(2020);
  });

  it("ranqueia opções mais negociadas priorizando volume observado, negócios e liquidez, sem elevar dado indisponível", () => {
    const highLiq = makeQuote({
      symbol: "PETRF400",
      financialVolume: 2_500_000,
      tradesCount: 420,
      openInterest: 40_000,
    });
    const medLiq = makeQuote({
      symbol: "VALEF600",
      financialVolume: 180_000,
      tradesCount: 45,
      openInterest: null,
      openInterestStatus: "INDISPONIVEL",
      bid: null,
      ask: null,
    });
    const staleUnavailable = makeQuote({
      symbol: "MGLUF100",
      financialVolume: null,
      financialVolumeStatus: "INDISPONIVEL",
      tradesCount: null,
      tradesCountStatus: "INDISPONIVEL",
      openInterest: null,
      openInterestStatus: "INDISPONIVEL",
      bid: 0,
      ask: null,
      isStale: true,
      dataStatus: "STALE_RETIDO",
    });

    const ranked = sortMostTradedOptions([staleUnavailable, medLiq, highLiq]);
    expect(ranked.map(o => o.symbol)).toEqual(["PETRF400", "VALEF600", "MGLUF100"]);
    expect(highLiq.liquidityTier).toBe("Alta liquidez");
    expect(staleUnavailable.liquidityTier).toBe("Baixa liquidez");
    expect(staleUnavailable.liquidityScore).toBeLessThan(40);
  });

  it("aciona guardrails de Bid=0, Ask ausente, spread > 8%, DTE < 7d, venda sem margem e limite de exposição", () => {
    const riskyQuote = makeQuote({
      bid: 0,
      ask: null,
      expirationDate: "2026-06-05",
      dte: 4,
      isStale: true,
      dataStatus: "STALE",
    });

    const checks = evaluatePreTradeGuardrails({
      input: {
        symbol: "PETRF400",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 40,
        expirationDate: "2026-06-05",
        side: "VENDA",
        quantity: 20_000,
        price: 1.5,
        priceSource: "LAST",
        safetyMargin: null,
        maxAcceptedLoss: 500,
        simulationConfirmed: false,
      },
      quote: riskyQuote,
      portfolioCapital: 50_000,
      currentTotalExposure: 25_000,
      maxExposurePct: 40,
      now: FIXED_NOW,
    });

    const codes = checks.map(c => c.code);
    expect(codes).toContain("CONFIRMATION_REQUIRED");
    expect(codes).toContain("UNCOVERED_SHORT_NO_MARGIN");
    expect(codes).toContain("ZERO_BID");
    expect(codes).toContain("MISSING_ASK");
    expect(codes).toContain("LOW_DTE");
    expect(codes).toContain("STALE_QUOTE");
    expect(codes).toContain("EXCEEDS_EXPOSURE_LIMIT");

    const wideSpreadQuote = makeQuote({ bid: 1.0, ask: 1.25 });
    const spreadChecks = evaluatePreTradeGuardrails({
      input: {
        symbol: "PETRF400",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 40,
        expirationDate: "2026-07-01",
        side: "COMPRA",
        quantity: 100,
        price: 1.25,
        priceSource: "ASK",
        simulationConfirmed: true,
      },
      quote: wideSpreadQuote,
      portfolioCapital: 50_000,
      currentTotalExposure: 0,
      maxExposurePct: 50,
      now: FIXED_NOW,
    });
    expect(spreadChecks.map(c => c.code)).toContain("EXCESSIVE_SPREAD");
  });

  it("ranqueia a opção mais favorável independente do setor e desqualifica contratos sem liquidez ou com DTE < 7", () => {
    const energyOpt = makeQuote({
      symbol: "EQTLF350",
      underlyingSymbol: "EQTL3",
      sector: "Distribuição de energia",
      optionType: "CALL",
      strike: 35,
      spotPrice: 35,
      dte: 35,
      financialVolume: 2_800_000,
      tradesCount: 310,
      last: 1.65,
      bid: 1.62,
      ask: 1.68,
    });
    const bankPut = makeQuote({
      symbol: "ITUBR340",
      underlyingSymbol: "ITUB4",
      sector: "Bancos",
      optionType: "PUT",
      strike: 34,
      spotPrice: 34,
      dte: 28,
      financialVolume: 1_900_000,
      tradesCount: 220,
      last: 1.25,
      bid: 1.22,
      ask: 1.28,
    });
    const shortDteOpt = makeQuote({
      symbol: "PETRF400",
      underlyingSymbol: "PETR4",
      sector: "Petróleo",
      dte: 4,
      financialVolume: 5_000_000,
      tradesCount: 800,
    });
    const noVolumeOpt = makeQuote({
      symbol: "VALEF600",
      underlyingSymbol: "VALE3",
      sector: "Mineração",
      financialVolume: null,
      financialVolumeStatus: "INDISPONIVEL",
      tradesCount: 1,
    });

    const evalShortDte = scoreOptionFavorability(shortDteOpt);
    expect(evalShortDte.eligible).toBe(false);
    expect(evalShortDte.disqualificationReasons.join(" ")).toContain("7d");

    const evalNoVol = scoreOptionFavorability(noVolumeOpt);
    expect(evalNoVol.eligible).toBe(false);

    const rankedAll = rankMostFavorableOptions([shortDteOpt, noVolumeOpt, bankPut, energyOpt], {
      optionType: "ALL",
      limit: 5,
    });
    expect(rankedAll).toHaveLength(2);
    expect(rankedAll[0].option.symbol).toBe("EQTLF350");
    expect(rankedAll[0].option.sector).toBe("Distribuição de energia");
    expect(rankedAll[0].evaluation.score).toBeGreaterThan(50);

    const rankedPuts = rankMostFavorableOptions([shortDteOpt, bankPut, energyOpt], {
      optionType: "PUT",
      limit: 5,
    });
    expect(rankedPuts).toHaveLength(1);
    expect(rankedPuts[0].option.symbol).toBe("ITUBR340");
    expect(rankedPuts[0].option.sector).toBe("Bancos");
  });
});

describe("Motor de Paper Trading (compra, venda, preço médio, encerramento parcial/total, expiração e risco)", () => {
  it("bloqueia qualquer tentativa de ordem LIVE quando PAPER_TRADING_ONLY=true", () => {
    const service = new PaperTradingService(new InMemoryPaperTradingRepository(), () => true);
    const quote = makeQuote();

    expect(() =>
      service.simulateOrder({
        input: {
          symbol: "PETRF400",
          underlyingSymbol: "PETR4",
          optionType: "CALL",
          strike: 40,
          expirationDate: "2026-07-01",
          side: "COMPRA",
          quantity: 100,
          price: 1.56,
          priceSource: "ASK",
          simulationConfirmed: true,
          executionMode: "LIVE",
        },
        quote,
        now: FIXED_NOW,
      })
    ).toThrow(PaperTradingError);
  });

  it("simula compra, ajuste de preço médio, marcação Bid/Mid/Last, encerramento parcial e total", () => {
    const service = new PaperTradingService(new InMemoryPaperTradingRepository(), () => true);
    const quote1 = makeQuote({ bid: 1.5, ask: 1.56, last: 1.54 });

    // 1. Compra inicial de 1000 contratos @ R$ 1.56 (slippage 0%)
    const first = service.simulateOrder({
      input: {
        symbol: "PETRF400",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 40,
        expirationDate: "2026-07-01",
        side: "COMPRA",
        quantity: 1000,
        price: 1.56,
        priceSource: "ASK",
        brokerageFee: 2.5,
        slippagePercent: 0,
        technicalStop: 1.0,
        priceTarget: 2.4,
        maxAcceptedLoss: 2000,
        simulationConfirmed: true,
      },
      quote: quote1,
      now: FIXED_NOW,
    });
    expect(first.position.quantity).toBe(1000);
    expect(first.position.averageEntryPrice).toBe(1.56);

    // 2. Ajuste de posição (+1000 @ R$ 1.80) -> preço médio ponderado = 1.68
    const secondTime = new Date("2026-06-02T15:00:00.000Z");
    const quote2 = makeQuote({ bid: 1.76, ask: 1.80, last: 1.78 });
    const adjusted = service.simulateOrder({
      input: {
        symbol: "PETRF400",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 40,
        expirationDate: "2026-07-01",
        side: "COMPRA",
        quantity: 1000,
        price: 1.80,
        priceSource: "ASK",
        brokerageFee: 2.5,
        slippagePercent: 0,
        simulationConfirmed: true,
        actionType: "AJUSTAR",
      },
      quote: quote2,
      now: secondTime,
    });
    expect(adjusted.position.quantity).toBe(2000);
    expect(adjusted.position.averageEntryPrice).toBeCloseTo(1.68, 4);

    // 3. Atualização de cotação: Bid=2.00, Mid=2.05, Last=2.08 -> saída conservadora LONG usa BID
    const thirdTime = new Date("2026-06-05T15:00:00.000Z");
    const quoteUp = makeQuote({ bid: 2.0, ask: 2.1, last: 2.08 });
    const evaluated = evaluatePositionMetrics({
      position: adjusted.position,
      quote: quoteUp,
      now: thirdTime,
    });
    expect(evaluated.conservativePriceBasis).toBe("BID");
    expect(evaluated.conservativeExitPrice).toBe(2.0);
    expect(evaluated.pnlByBid!).toBeLessThan(evaluated.pnlByMid!);
    expect(evaluated.pnlByMid!).toBeLessThan(evaluated.pnlByLast!);
    expect(evaluated.breakEven).toBeCloseTo(41.68, 2);

    // 4. Encerramento parcial de 500 contratos @ R$ 2.00
    const partial = service.closePosition({
      positionId: adjusted.position.id,
      quantity: 500,
      exitPrice: 2.0,
      priceSource: "BID",
      brokerageFee: 2.5,
      slippagePercent: 0,
      reason: "Realização parcial no alvo intermediário",
      quote: quoteUp,
      now: thirdTime,
    });
    expect(partial.position.status).toBe("ABERTA");
    expect(partial.position.quantity).toBe(1500);
    expect(partial.realizedPnlDelta).toBeGreaterThan(150);

    // 5. Encerramento total dos 1500 restantes @ R$ 2.20
    const full = service.closePosition({
      positionId: adjusted.position.id,
      exitPrice: 2.2,
      priceSource: "BID",
      brokerageFee: 2.5,
      slippagePercent: 0,
      reason: "Encerramento total",
      quote: quoteUp,
      now: new Date("2026-06-06T15:00:00.000Z"),
    });
    expect(full.position.status).toBe("ENCERRADA");
    expect(full.position.quantity).toBe(0);
    expect(full.position.realizedPnl).toBeGreaterThan(partial.realizedPnlDelta);
  });

  it("simula venda de PUT com margem de segurança e marcação conservadora pelo ASK", () => {
    const service = new PaperTradingService(new InMemoryPaperTradingRepository(), () => true);
    const putQuote = makeQuote({
      symbol: "PETRR380",
      optionType: "PUT",
      strike: 38,
      bid: 1.1,
      ask: 1.2,
      last: 1.15,
    });

    const opened = service.simulateOrder({
      input: {
        symbol: "PETRR380",
        underlyingSymbol: "PETR4",
        optionType: "PUT",
        strike: 38,
        expirationDate: "2026-07-01",
        side: "VENDA",
        quantity: 500,
        price: 1.1,
        priceSource: "BID",
        safetyMargin: 19_000,
        slippagePercent: 0,
        simulationConfirmed: true,
      },
      quote: putQuote,
      now: FIXED_NOW,
    });

    const evalShort = evaluatePositionMetrics({
      position: opened.position,
      quote: makeQuote({
        symbol: "PETRR380",
        optionType: "PUT",
        strike: 38,
        bid: 0.7,
        ask: 0.8,
        last: 0.75,
      }),
      now: new Date("2026-06-05T15:00:00.000Z"),
    });

    expect(evalShort.conservativePriceBasis).toBe("ASK");
    expect(evalShort.conservativeExitPrice).toBe(0.8);
    expect(evalShort.netPnl!).toBeGreaterThan(100);
    expect(evalShort.breakEven).toBeCloseTo(36.9, 2);
  });

  it("liquida opções no vencimento (ITM e OTM) e dispara alertas de risco de queda e DTE curto", () => {
    const service = new PaperTradingService(new InMemoryPaperTradingRepository(), () => true);
    const callItmQuote = makeQuote({
      symbol: "PETRF390",
      strike: 39,
      expirationDate: "2026-06-19",
      dte: 18,
    });
    const callOtmQuote = makeQuote({
      symbol: "PETRF450",
      strike: 45,
      expirationDate: "2026-06-19",
      dte: 18,
    });

    const posItm = service.simulateOrder({
      input: {
        symbol: "PETRF390",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 39,
        expirationDate: "2026-06-19",
        side: "COMPRA",
        quantity: 1000,
        price: 1.5,
        priceSource: "ASK",
        slippagePercent: 0,
        simulationConfirmed: true,
      },
      quote: callItmQuote,
      now: FIXED_NOW,
    });

    const posOtm = service.simulateOrder({
      input: {
        symbol: "PETRF450",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 45,
        expirationDate: "2026-06-19",
        side: "COMPRA",
        quantity: 1000,
        price: 1.0,
        priceSource: "ASK",
        slippagePercent: 0,
        simulationConfirmed: true,
      },
      quote: callOtmQuote,
      now: FIXED_NOW,
    });

    // Verifica alertas antes do vencimento quando preço cai > 65% e DTE < 7d
    const nearExpiry = new Date("2026-06-15T15:00:00.000Z");
    const crashedQuote = makeQuote({
      symbol: "PETRF450",
      strike: 45,
      expirationDate: "2026-06-19",
      dte: 4,
      bid: 0,
      ask: 0.2,
      last: 0.2,
      isStale: true,
    });

    const evaluatedOtm = evaluatePositionMetrics({
      position: posOtm.position,
      quote: crashedQuote,
      now: nearExpiry,
    });
    const risk = computePortfolioRiskAndAlerts({
      evaluatedPositions: [evaluatedOtm],
      initialCapital: 50_000,
      maxExposurePct: 40,
      now: nearExpiry,
    });
    const alertCodes = risk.alerts.map(a => a.code);
    expect(alertCodes).toContain("LOSS_65");
    expect(alertCodes).toContain("LOW_DTE");
    expect(alertCodes).toContain("ZERO_BID");
    expect(alertCodes).toContain("STALE_QUOTE");

    // Liquida após o vencimento com PETR4 spot = R$ 42,00
    const afterExpiry = new Date("2026-06-20T12:00:00.000Z");
    const expired = service.expirePositions({
      spotPricesByUnderlying: { PETR4: 42 },
      now: afterExpiry,
    });
    expect(expired.expiredIds).toHaveLength(2);

    const state = service.getState();
    const settledItm = state.positions.find(p => p.id === posItm.position.id)!;
    const settledOtm = state.positions.find(p => p.id === posOtm.position.id)!;
    expect(settledItm.status).toBe("EXPIRADA");
    expect(settledItm.exitPrice).toBe(3); // intrinsic = 42 - 39
    expect(settledItm.realizedPnl).toBeGreaterThan(1400);

    expect(settledOtm.status).toBe("EXPIRADA");
    expect(settledOtm.exitPrice).toBe(0); // OTM expired worthless
    expect(settledOtm.realizedPnl).toBeLessThan(-1000);
  });
});
