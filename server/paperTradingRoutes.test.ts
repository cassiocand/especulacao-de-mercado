import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  classifyLiquidityTier,
  computeBlackScholesMerton,
  computeSpreadMetrics,
  type NormalizedOptionQuote,
  scoreOptionLiquidity,
} from "@shared/optionsSimulator";
import { createPaperTradingRouter } from "./paperTradingRoutes";
import { InMemoryPaperTradingRepository, PaperTradingService } from "./paperTradingStore";

const FIXED_NOW = new Date("2026-06-01T15:00:00.000Z");

function sampleOption(overrides: Partial<NormalizedOptionQuote> = {}): NormalizedOptionQuote {
  const bid = overrides.bid !== undefined ? overrides.bid : 1.4;
  const ask = overrides.ask !== undefined ? overrides.ask : 1.48;
  const spread = computeSpreadMetrics(bid, ask);
  const greeks = computeBlackScholesMerton({
    optionType: "CALL",
    spot: 40,
    strike: 40,
    dteCalendarDays: 30,
    riskFreeRatePercent: 13.75,
    marketPrice: 1.44,
    historicalVolatilityPercent: 30,
  });
  const liq = scoreOptionLiquidity({
    financialVolume: 900_000,
    financialVolumeStatus: "OBSERVADA",
    tradesCount: 140,
    tradesCountStatus: "OBSERVADA",
    openInterest: null,
    openInterestStatus: "INDISPONIVEL",
    bid,
    ask,
    spreadPercent: spread.spreadPercent,
    dataStatus: "ATRASADO",
    isStale: false,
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
    last: 1.44,
    mid: spread.mid,
    spreadValue: spread.spreadValue,
    spreadPercent: spread.spreadPercent,
    volume: null,
    volumeStatus: "INDISPONIVEL",
    financialVolume: 900_000,
    financialVolumeStatus: "OBSERVADA",
    tradesCount: 140,
    tradesCountStatus: "OBSERVADA",
    openInterest: null,
    openInterestStatus: "INDISPONIVEL",
    timestamp: "2026-06-01T14:45:00.000Z",
    source: "opcoes.net.br",
    delayMinutes: 15,
    dataStatus: "ATRASADO",
    isStale: false,
    isEstimated: false,
    greeks,
    liquidityScore: liq.score,
    liquidityBreakdown: liq.breakdown,
    liquidityTier: liq.tier,
    opportunityScore: 60,
    opportunityNote: "Liquidez ≠ oportunidade de lucro.",
    sector: "Petróleo",
    ...overrides,
  };
}

describe("REST API do Simulador de Operações em Opções B3", () => {
  let server: http.Server;
  let baseUrl: string;
  let feedAvailable = true;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    const paperService = new PaperTradingService(new InMemoryPaperTradingRepository(), () => true);

    app.use(
      "/api",
      createPaperTradingRouter({
        paperService,
        now: () => FIXED_NOW,
        disableRateLimit: true,
        getMostTraded: async () => {
          if (!feedAvailable) {
            return {
              fetchedAt: FIXED_NOW.toISOString(),
              underlyingsQueried: ["PETR4"],
              options: [],
              totalAvailable: 0,
              sourceSummary: "opcoes.net.br",
              dataStatus: "INDISPONIVEL",
              warnings: ["Fonte real indisponível no momento."],
              limitationNotice: "Nenhuma cotação inventada.",
            };
          }
          const opt = sampleOption();
          return {
            fetchedAt: FIXED_NOW.toISOString(),
            underlyingsQueried: ["PETR4"],
            options: [opt],
            totalAvailable: 1,
            sourceSummary: "opcoes.net.br",
            dataStatus: "ATRASADO",
            warnings: [],
            limitationNotice: "Bid/Ask e Open Interest não fornecidos pela fonte pública.",
          };
        },
        getChain: async underlying => ({
          underlying,
          spotPrice: 40,
          spotSource: "Yahoo Finance",
          spotTimestamp: FIXED_NOW.toISOString(),
          historicalVolatility20d: 0.3,
          riskFreeRate: 0.1375,
          expirationDate: "2026-07-01",
          availableExpirations: ["2026-07-01"],
          options: feedAvailable ? [sampleOption()] : [],
          dataStatus: feedAvailable ? "ATRASADO" : "INDISPONIVEL",
          isStale: !feedAvailable,
          source: "opcoes.net.br",
          limitationNotice: "Somente simulação.",
          warnings: [],
        }),
        findOption: async symbol => (feedAvailable && symbol === "PETRF400" ? sampleOption() : null),
        getOverview: async () => ({
          fetchedAt: FIXED_NOW.toISOString(),
          usdBrl: 5.5,
          ibovespa: {
            symbol: "^BVSP",
            name: "Ibovespa",
            price: 128000,
            changePercent: 0.85,
            volume: null,
            asOf: FIXED_NOW.toISOString(),
            source: "Yahoo Finance",
            status: "ok",
          },
          brazilStocks: [],
          brazilAdrs: [],
          sources: [],
        }),
        runAudit: async () => ({
          auditedAt: FIXED_NOW.toISOString(),
          conclusion: "Auditoria de teste determinística",
          summary: {
            totalSources: 1,
            activeSources: 1,
            partialSources: 0,
            offlineSources: 0,
            modulesTotal: 8,
            modulesWithoutFixedData: 8,
          },
          sources: [],
          modules: [],
        }),
      })
    );

    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it("retorna opções mais negociadas e sinaliza claramente quando a fonte está indisponível", async () => {
    feedAvailable = true;
    const okRes = await fetch(`${baseUrl}/api/options/most-traded`);
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.mode).toBe("PAPER_TRADING_ONLY");
    expect(okBody.options).toHaveLength(1);
    expect(okBody.options[0].symbol).toBe("PETRF400");
    expect(okBody.options[0].openInterestStatus).toBe("INDISPONIVEL");

    feedAvailable = false;
    const unavailRes = await fetch(`${baseUrl}/api/options/most-traded`);
    expect(unavailRes.status).toBe(200);
    const unavailBody = await unavailRes.json();
    expect(unavailBody.dataStatus).toBe("INDISPONIVEL");
    expect(unavailBody.options).toHaveLength(0);
    feedAvailable = true;
  });

  it("valida ticker inválido com HTTP 400 na cadeia de opções", async () => {
    const res = await fetch(`${baseUrl}/api/options/chain/INVALID$$$`);
    expect(res.status).toBe(400);
  });

  it("bloqueia ordem LIVE (403) e ordem sem confirmação educacional (400)", async () => {
    const liveRes = await fetch(`${baseUrl}/api/paper-trading/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        symbol: "PETRF400",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 40,
        expirationDate: "2026-07-01",
        side: "COMPRA",
        quantity: 100,
        price: 1.48,
        priceSource: "ASK",
        simulationConfirmed: true,
        executionMode: "LIVE",
      }),
    });
    expect(liveRes.status).toBe(403);

    const noConfirmRes = await fetch(`${baseUrl}/api/paper-trading/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        symbol: "PETRF400",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 40,
        expirationDate: "2026-07-01",
        side: "COMPRA",
        quantity: 100,
        price: 1.48,
        priceSource: "ASK",
        simulationConfirmed: false,
      }),
    });
    expect(noConfirmRes.status).toBe(400);
  });

  it("executa ciclo completo via REST: criar simulação, listar posições, performance, risco, encerrar parcial/total e auditar", async () => {
    const createRes = await fetch(`${baseUrl}/api/paper-trading/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        symbol: "PETRF400",
        underlyingSymbol: "PETR4",
        optionType: "CALL",
        strike: 40,
        expirationDate: "2026-07-01",
        side: "COMPRA",
        quantity: 200,
        price: 1.48,
        priceSource: "ASK",
        brokerageFee: 2.5,
        slippagePercent: 0.5,
        thesis: "Teste API paper trading",
        simulationConfirmed: true,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.mode).toBe("PAPER_TRADING");
    expect(created.position.quantity).toBe(200);
    const posId = created.position.id as string;

    const posRes = await fetch(`${baseUrl}/api/paper-trading/positions`);
    expect(posRes.status).toBe(200);
    const posBody = await posRes.json();
    expect(posBody.positions).toHaveLength(1);
    expect(posBody.positions[0].conservativePriceBasis).toBe("BID");

    const closeRes = await fetch(`${baseUrl}/api/paper-trading/positions/${posId}/close`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quantity: 100,
        exitPrice: 1.7,
        priceSource: "BID",
        reason: "Saída parcial API",
      }),
    });
    expect(closeRes.status).toBe(200);
    const closedBody = await closeRes.json();
    expect(closedBody.position.quantity).toBe(100);
    expect(closedBody.position.status).toBe("ABERTA");

    const perfRes = await fetch(`${baseUrl}/api/paper-trading/performance`);
    expect(perfRes.status).toBe(200);
    const perfBody = await perfRes.json();
    expect(perfBody.summary.openPositionsCount).toBe(1);
    expect(perfBody.equityHistory.length).toBeGreaterThanOrEqual(2);

    const riskRes = await fetch(`${baseUrl}/api/paper-trading/risk`);
    expect(riskRes.status).toBe(200);
    const riskBody = await riskRes.json();
    expect(riskBody.risk.totalExposure).toBeGreaterThan(0);

    const alertsRes = await fetch(`${baseUrl}/api/alerts`);
    expect(alertsRes.status).toBe(200);
    const alertsBody = await alertsRes.json();
    expect(Array.isArray(alertsBody.alerts)).toBe(true);

    const qualityRes = await fetch(`${baseUrl}/api/data-quality`);
    expect(qualityRes.status).toBe(200);
    const qualityBody = await qualityRes.json();
    expect(qualityBody.paperTradingOnly).toBe(true);
    expect(Array.isArray(qualityBody.recentAuditLogs)).toBe(true);
    expect(qualityBody.recentAuditLogs.length).toBeGreaterThanOrEqual(2);
  });
});
