import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  DEFAULT_BROKERAGE_FEE_BRL,
  DEFAULT_SLIPPAGE_PERCENT,
  FAVORABILITY_DISCLAIMER,
  type NormalizedOptionQuote,
  rankMostFavorableOptions,
  roundTo,
} from "@shared/optionsSimulator";
import { ENV } from "./_core/env";
import { sdk } from "./_core/sdk";
import { getEquitiesOverview } from "./equitiesFeed";
import {
  findNormalizedOptionBySymbol,
  getMostTradedOptions,
  getNormalizedOptionChain,
  getProviderTelemetry,
  PUBLIC_OPTIONS_LIMITATION_NOTICE,
} from "./optionsFeedService";
import {
  defaultPaperTradingService,
  PaperTradingError,
  type PaperTradingService,
} from "./paperTradingStore";
import { runQualityAudit } from "./qualityAudit";

const B3_UNDERLYING_REGEX = /^[A-Za-z]{4}[0-9]{1,2}$/;
const B3_OPTION_SYMBOL_REGEX = /^[A-Za-z0-9]{5,14}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const createOrderSchema = z.object({
  portfolioId: z.string().trim().max(64).optional(),
  symbol: z.string().trim().regex(B3_OPTION_SYMBOL_REGEX, "Ticker da opção inválido"),
  underlyingSymbol: z.string().trim().regex(B3_UNDERLYING_REGEX, "Ativo-objeto B3 inválido"),
  optionType: z.enum(["CALL", "PUT"]),
  strike: z.number().positive("Strike deve ser positivo").max(100_000),
  expirationDate: z.string().trim().regex(ISO_DATE_REGEX, "Data de vencimento inválida (YYYY-MM-DD)"),
  side: z.enum(["COMPRA", "VENDA"]),
  quantity: z.number().int("Quantidade deve ser inteira").min(1).max(1_000_000),
  price: z.number().positive("Preço deve ser positivo").max(100_000),
  priceSource: z.enum(["BID", "ASK", "MID", "LAST", "MANUAL"]),
  simulatedAt: z.string().datetime().optional(),
  brokerageFee: z.number().min(0).max(5_000).optional(),
  slippagePercent: z.number().min(0).max(50).optional(),
  thesis: z.string().trim().max(600).optional(),
  technicalStop: z.number().min(0).max(100_000).nullable().optional(),
  priceTarget: z.number().positive().max(100_000).nullable().optional(),
  maxAcceptedLoss: z.number().positive().max(10_000_000).nullable().optional(),
  plannedHorizonDays: z.number().int().min(1).max(730).nullable().optional(),
  safetyMargin: z.number().min(0).max(10_000_000).nullable().optional(),
  simulationConfirmed: z.boolean(),
  executionMode: z.enum(["PAPER_TRADING", "LIVE"]).optional(),
  strategyGroupId: z.string().trim().max(64).nullable().optional(),
  actionType: z.enum(["ABRIR", "AJUSTAR", "ENCERRAR_PARCIAL", "ENCERRAR_TOTAL"]).optional(),
});

const closePositionSchema = z.object({
  quantity: z.number().int().positive().max(1_000_000).optional(),
  exitPrice: z.number().min(0).max(100_000),
  priceSource: z.enum(["BID", "ASK", "MID", "LAST", "MANUAL"]),
  brokerageFee: z.number().min(0).max(5_000).optional(),
  slippagePercent: z.number().min(0).max(50).optional(),
  reason: z.string().trim().max(300).optional(),
});

const monitorBuyItemSchema = z.object({
  symbol: z.string().trim().regex(B3_OPTION_SYMBOL_REGEX, "Ticker da opção inválido"),
  underlyingSymbol: z.string().trim().regex(B3_UNDERLYING_REGEX, "Ativo-objeto B3 inválido"),
  optionType: z.enum(["CALL", "PUT"]),
  strike: z.number().positive("Strike deve ser positivo").max(100_000),
  expirationDate: z.string().trim().regex(ISO_DATE_REGEX, "Data de vencimento inválida (YYYY-MM-DD)"),
  quantity: z.number().int().min(1).max(1_000_000).optional(),
  price: z.number().positive().max(100_000).optional(),
  priceSource: z.enum(["BID", "ASK", "MID", "LAST", "MANUAL"]).optional(),
  thesis: z.string().trim().max(600).optional(),
});

const monitorBuyBatchSchema = z.object({
  items: z.array(monitorBuyItemSchema).min(1, "Selecione ao menos 1 opção para monitorar").max(25, "Limite máximo de 25 opções por lote"),
  defaultQuantity: z.number().int().min(1).max(1_000_000).default(100),
  brokerageFee: z.number().min(0).max(5_000).default(DEFAULT_BROKERAGE_FEE_BRL),
  slippagePercent: z.number().min(0).max(50).default(DEFAULT_SLIPPAGE_PERCENT),
  stopLossPct: z.number().min(1).max(99).nullable().optional(),
  takeProfitPct: z.number().min(1).max(1000).nullable().optional(),
  simulationConfirmed: z.boolean(),
  executionMode: z.enum(["PAPER_TRADING", "LIVE"]).optional(),
});

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateLimitBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (typeof req.headers["x-forwarded-for"] === "string"
        ? req.headers["x-forwarded-for"].split(",")[0]?.trim()
        : null) ||
      req.socket.remoteAddress ||
      "unknown";
    const now = Date.now();
    const existing = buckets.get(ip);

    if (!existing || now >= existing.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > maxRequests) {
      res.setHeader("Retry-After", String(Math.ceil((existing.resetAt - now) / 1000)));
      return res.status(429).json({
        error: "RATE_LIMIT_EXCEEDED",
        message: "Muitas requisições em curto intervalo. Aguarde alguns segundos.",
      });
    }
    return next();
  };
}

export type PaperTradingRoutesDeps = {
  paperService?: PaperTradingService;
  getMostTraded?: typeof getMostTradedOptions;
  getChain?: typeof getNormalizedOptionChain;
  findOption?: typeof findNormalizedOptionBySymbol;
  getOverview?: typeof getEquitiesOverview;
  runAudit?: typeof runQualityAudit;
  now?: () => Date;
  disableRateLimit?: boolean;
};

async function resolveActor(req: Request): Promise<{ actor: string; userId: string | null }> {
  try {
    if (!ENV.oAuthServerUrl) {
      return { actor: "usuario-local-educacional", userId: null };
    }
    const user = await sdk.authenticateRequest(req);
    return {
      actor: user.email || user.name || `user:${user.id}`,
      userId: String(user.id),
    };
  } catch {
    return { actor: "usuario-local-educacional", userId: null };
  }
}

export function createPaperTradingRouter(deps: PaperTradingRoutesDeps = {}) {
  const router = express.Router();
  const paperService = deps.paperService ?? defaultPaperTradingService;
  const fetchMostTraded = deps.getMostTraded ?? getMostTradedOptions;
  const fetchChain = deps.getChain ?? getNormalizedOptionChain;
  const lookupOption = deps.findOption ?? findNormalizedOptionBySymbol;
  const fetchOverview = deps.getOverview ?? getEquitiesOverview;
  const auditRunner = deps.runAudit ?? runQualityAudit;
  const getNow = deps.now ?? (() => new Date());

  if (!deps.disableRateLimit) {
    router.use(createRateLimiter(120, 60_000));
  }

  // Helper to hydrate live quotes for all open positions without duplicate upstream requests
  async function loadQuotesForOpenPositions(now: Date): Promise<{
    quotesBySymbol: Record<string, NormalizedOptionQuote | null>;
    spotByUnderlying: Record<string, number | null>;
  }> {
    const state = paperService.getState();
    const openPositions = state.positions.filter(p => p.status === "ABERTA");
    const quotesBySymbol: Record<string, NormalizedOptionQuote | null> = {};
    const spotByUnderlying: Record<string, number | null> = {};

    const uniqueKeys = new Set<string>();
    for (const pos of openPositions) {
      uniqueKeys.add(`${pos.underlyingSymbol}::${pos.expirationDate}`);
    }

    for (const key of Array.from(uniqueKeys)) {
      const [underlying, expirationDate] = key.split("::");
      try {
        const chain = await fetchChain(underlying, expirationDate, { now });
        spotByUnderlying[underlying] = chain.spotPrice;
        for (const opt of chain.options) {
          quotesBySymbol[opt.symbol] = opt;
        }
      } catch {
        // Keep null -> evaluated safely as INDISPONIVEL / STALE
      }
    }

    return { quotesBySymbol, spotByUnderlying };
  }

  // 1. GET /api/options/most-traded
  router.get("/options/most-traded", async (req, res) => {
    try {
      const rawUnderlyings = typeof req.query.underlyings === "string" ? req.query.underlyings : "";
      const underlyings = rawUnderlyings
        ? rawUnderlyings
            .split(",")
            .map(s => s.trim().toUpperCase())
            .filter(s => B3_UNDERLYING_REGEX.test(s))
        : undefined;
      const rawLimit = typeof req.query.limit === "string" ? Number(req.query.limit) : 120;
      const limit = Number.isInteger(rawLimit) && rawLimit > 0 && rawLimit <= 300 ? rawLimit : 120;
      const forceRefresh = req.query.forceRefresh === "true";

      const result = await fetchMostTraded({
        underlyings,
        limit,
        forceRefresh,
        now: getNow(),
      });

      res.json({
        mode: "PAPER_TRADING_ONLY",
        ...result,
      });
    } catch (error) {
      res.status(500).json({
        error: "OPTIONS_MOST_TRADED_ERROR",
        message: error instanceof Error ? error.message : "Erro ao carregar opções mais negociadas.",
      });
    }
  });

  // 1b. GET /api/options/most-favorable (Cross-sector quantitative suggestion)
  router.get("/options/most-favorable", async (req, res) => {
    try {
      const rawUnderlyings = typeof req.query.underlyings === "string" ? req.query.underlyings : "";
      const underlyings = rawUnderlyings
        ? rawUnderlyings
            .split(",")
            .map(s => s.trim().toUpperCase())
            .filter(s => B3_UNDERLYING_REGEX.test(s))
        : undefined;
      const rawType = typeof req.query.type === "string" ? req.query.type.toUpperCase() : "ALL";
      const optionType = rawType === "CALL" || rawType === "PUT" ? rawType : "ALL";
      const rawLimit = typeof req.query.limit === "string" ? Number(req.query.limit) : 8;
      const limit = Number.isInteger(rawLimit) && rawLimit > 0 && rawLimit <= 30 ? rawLimit : 8;
      const forceRefresh = req.query.forceRefresh === "true";

      const mostTraded = await fetchMostTraded({
        underlyings,
        limit: 250,
        forceRefresh,
        now: getNow(),
      });

      const ranked = rankMostFavorableOptions(mostTraded.options, { optionType, limit });
      const bestCall = rankMostFavorableOptions(mostTraded.options, { optionType: "CALL", limit: 1 })[0] ?? null;
      const bestPut = rankMostFavorableOptions(mostTraded.options, { optionType: "PUT", limit: 1 })[0] ?? null;

      return res.json({
        mode: "PAPER_TRADING_ONLY",
        fetchedAt: mostTraded.fetchedAt,
        underlyingsQueried: mostTraded.underlyingsQueried,
        dataStatus: mostTraded.dataStatus,
        sourceSummary: mostTraded.sourceSummary,
        limitationNotice: mostTraded.limitationNotice,
        disclaimer: FAVORABILITY_DISCLAIMER,
        bestOverall: ranked[0] ?? null,
        bestCall,
        bestPut,
        suggestions: ranked,
      });
    } catch (error) {
      return res.status(500).json({
        error: "MOST_FAVORABLE_ERROR",
        message: error instanceof Error ? error.message : "Erro ao calcular opção mais favorável.",
      });
    }
  });

  // 2. GET /api/options/chain/:underlying
  router.get("/options/chain/:underlying", async (req, res) => {
    const underlying = req.params.underlying?.trim().toUpperCase() ?? "";
    if (!B3_UNDERLYING_REGEX.test(underlying)) {
      return res.status(400).json({
        error: "INVALID_UNDERLYING",
        message: "Ativo-objeto inválido. Use um ticker B3 como VALE3, PETR4 ou BOVA11.",
      });
    }
    const expirationDate =
      typeof req.query.expirationDate === "string" && req.query.expirationDate.trim()
        ? req.query.expirationDate.trim()
        : undefined;
    if (expirationDate && !ISO_DATE_REGEX.test(expirationDate)) {
      return res.status(400).json({
        error: "INVALID_EXPIRATION_DATE",
        message: "Data de vencimento deve seguir o formato YYYY-MM-DD.",
      });
    }

    try {
      const result = await fetchChain(underlying, expirationDate, {
        forceRefresh: req.query.forceRefresh === "true",
        now: getNow(),
      });
      return res.json(result);
    } catch (error) {
      return res.status(500).json({
        error: "OPTIONS_CHAIN_ERROR",
        message: error instanceof Error ? error.message : "Falha ao obter cadeia de opções.",
      });
    }
  });

  // 3. GET /api/options/:symbol
  router.get("/options/:symbol", async (req, res) => {
    const symbol = req.params.symbol?.trim().toUpperCase() ?? "";
    if (!B3_OPTION_SYMBOL_REGEX.test(symbol)) {
      return res.status(400).json({
        error: "INVALID_OPTION_SYMBOL",
        message: "Código de opção inválido.",
      });
    }
    const underlyingHint =
      typeof req.query.underlying === "string" && B3_UNDERLYING_REGEX.test(req.query.underlying.trim())
        ? req.query.underlying.trim().toUpperCase()
        : undefined;
    const expirationDate =
      typeof req.query.expirationDate === "string" && ISO_DATE_REGEX.test(req.query.expirationDate.trim())
        ? req.query.expirationDate.trim()
        : undefined;

    try {
      const option = await lookupOption(symbol, {
        underlyingHint,
        expirationDate,
        now: getNow(),
      });
      if (!option) {
        return res.status(404).json({
          error: "OPTION_NOT_FOUND",
          message: `Contrato ${symbol} não encontrado nas cadeias disponíveis.`,
          limitationNotice: PUBLIC_OPTIONS_LIMITATION_NOTICE,
        });
      }
      return res.json({ option, limitationNotice: PUBLIC_OPTIONS_LIMITATION_NOTICE });
    } catch (error) {
      return res.status(500).json({
        error: "OPTION_LOOKUP_ERROR",
        message: error instanceof Error ? error.message : "Erro ao consultar opção.",
      });
    }
  });

  // 4. GET /api/market/quotes
  router.get("/market/quotes", async (req, res) => {
    try {
      const overview = await fetchOverview();
      const rawSymbols = typeof req.query.symbols === "string" ? req.query.symbols : "";
      const filterSet = rawSymbols
        ? new Set(
            rawSymbols
              .split(",")
              .map(s => s.trim().toUpperCase())
              .filter(Boolean)
          )
        : null;

      const equities = filterSet
        ? overview.equities.filter(e => filterSet.has(e.symbol))
        : overview.equities;
      const adrs = filterSet
        ? overview.adrs.filter(a => filterSet.has(a.symbol))
        : overview.adrs;

      return res.json({
        status: overview.status,
        provider: overview.provider,
        requestedAt: overview.requestedAt,
        ibovespa: overview.ibovespa,
        ibovespaChangePercent: overview.ibovespaChangePercent,
        usdBrl: overview.usdBrl,
        macro: overview.macro,
        equities,
        adrs,
      });
    } catch (error) {
      return res.status(500).json({
        error: "MARKET_QUOTES_ERROR",
        message: error instanceof Error ? error.message : "Erro ao consultar cotações.",
      });
    }
  });

  // 5. POST /api/paper-trading/orders
  router.post("/paper-trading/orders", async (req, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.issues.map(i => i.message).join("; "),
        issues: parsed.error.issues,
      });
    }

    const input = parsed.data;
    const now = getNow();
    const { actor, userId } = await resolveActor(req);

    // Block live execution immediately at API boundary as well
    if (ENV.paperTradingOnly && input.executionMode === "LIVE") {
      try {
        paperService.simulateOrder({ input, quote: null, actor, userId, now });
      } catch (err) {
        if (err instanceof PaperTradingError) {
          return res.status(err.statusCode).json({ error: err.code, message: err.message });
        }
      }
      return res.status(403).json({
        error: "PAPER_TRADING_ONLY_ENFORCED",
        message: "Envio de ordens reais desativado (PAPER_TRADING_ONLY=true).",
      });
    }

    try {
      const quote = await lookupOption(input.symbol, {
        underlyingHint: input.underlyingSymbol,
        expirationDate: input.expirationDate,
        now,
      }).catch(() => null);

      const { quotesBySymbol } = await loadQuotesForOpenPositions(now);

      const result = paperService.simulateOrder({
        input,
        quote,
        actor,
        userId,
        sector: quote?.sector ?? "B3",
        now,
        quotesBySymbol,
      });

      return res.status(201).json({
        mode: "PAPER_TRADING",
        disclaimer: "Esta operação foi registrada somente como SIMULAÇÃO. Nenhuma ordem foi enviada à corretora.",
        ...result,
      });
    } catch (error) {
      if (error instanceof PaperTradingError) {
        return res.status(error.statusCode).json({
          error: error.code,
          message: error.message,
          guardrails: error.guardrails ?? [],
        });
      }
      return res.status(500).json({
        error: "SIMULATION_ERROR",
        message: error instanceof Error ? error.message : "Erro ao registrar simulação.",
      });
    }
  });

  // 5b. POST /api/paper-trading/monitor-buy (Monitor 1 or multiple options recorded as realistic simulated BUY)
  router.post("/paper-trading/monitor-buy", async (req, res) => {
    const parsed = monitorBuyBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.issues.map(i => i.message).join("; "),
        issues: parsed.error.issues,
      });
    }

    const batch = parsed.data;
    const now = getNow();
    const { actor, userId } = await resolveActor(req);

    if (ENV.paperTradingOnly && batch.executionMode === "LIVE") {
      return res.status(403).json({
        error: "PAPER_TRADING_ONLY_ENFORCED",
        message: "Envio de ordens reais desativado (PAPER_TRADING_ONLY=true). O monitoramento grava exclusivamente em modo SIMULAÇÃO.",
      });
    }

    if (!batch.simulationConfirmed) {
      return res.status(400).json({
        error: "CONFIRMATION_REQUIRED",
        message: "Confirme que o monitoramento será registrado somente como SIMULAÇÃO (nenhuma ordem real será enviada à corretora).",
      });
    }

    const { quotesBySymbol } = await loadQuotesForOpenPositions(now);
    const registered: Array<{
      symbol: string;
      orderId: string;
      positionId: string;
      quantity: number;
      effectivePrice: number;
      warnings: string[];
    }> = [];
    const skipped: Array<{ symbol: string; reason: string }> = [];

    for (const item of batch.items) {
      const symbol = item.symbol.toUpperCase();
      const underlyingSymbol = item.underlyingSymbol.toUpperCase();

      const quote = await lookupOption(symbol, {
        underlyingHint: underlyingSymbol,
        expirationDate: item.expirationDate,
        now,
      }).catch(() => null);

      const resolvedPrice = item.price ?? quote?.ask ?? quote?.last ?? quote?.mid ?? null;
      if (resolvedPrice == null || !(resolvedPrice > 0)) {
        skipped.push({
          symbol,
          reason: "Sem cotação observada válida (> R$ 0,00) para gravar a compra simulada.",
        });
        continue;
      }

      const resolvedSource =
        item.priceSource ??
        (quote?.ask != null ? "ASK" : quote?.last != null ? "LAST" : quote?.mid != null ? "MID" : "MANUAL");
      const qty = item.quantity ?? batch.defaultQuantity;
      const technicalStop =
        batch.stopLossPct != null ? roundTo(Math.max(0.01, resolvedPrice * (1 - batch.stopLossPct / 100)), 2) : null;
      const priceTarget =
        batch.takeProfitPct != null ? roundTo(resolvedPrice * (1 + batch.takeProfitPct / 100), 2) : null;

      try {
        const result = paperService.simulateOrder({
          input: {
            symbol,
            underlyingSymbol,
            optionType: item.optionType,
            strike: item.strike,
            expirationDate: item.expirationDate,
            side: "COMPRA",
            actionType: "ABRIR",
            quantity: qty,
            price: resolvedPrice,
            priceSource: resolvedSource,
            brokerageFee: batch.brokerageFee,
            slippagePercent: batch.slippagePercent,
            thesis:
              item.thesis?.trim() ||
              `Monitoramento gravado como compra simulada realista (${quote?.sector ?? "B3"})`,
            technicalStop,
            priceTarget,
            maxAcceptedLoss: roundTo(qty * resolvedPrice, 2),
            simulationConfirmed: true,
            executionMode: "PAPER_TRADING",
          },
          quote,
          actor,
          userId,
          sector: quote?.sector ?? "B3",
          now,
          quotesBySymbol,
        });
        quotesBySymbol[symbol] = quote;
        registered.push({
          symbol,
          orderId: result.order.id,
          positionId: result.position.id,
          quantity: qty,
          effectivePrice: result.order.effectivePrice,
          warnings: result.warnings.map(w => w.message),
        });
      } catch (error) {
        skipped.push({
          symbol,
          reason: error instanceof Error ? error.message : "Não foi possível gravar a compra simulada.",
        });
      }
    }

    if (registered.length === 0) {
      return res.status(400).json({
        error: "MONITOR_BUY_NONE_REGISTERED",
        message: skipped[0]?.reason ?? "Nenhuma opção pôde ser gravada em simulação.",
        skipped,
      });
    }

    const evaluated = paperService.evaluatePortfolio({ quotesBySymbol, now });
    return res.status(201).json({
      mode: "PAPER_TRADING",
      disclaimer:
        "Monitoramento gravado exclusivamente como COMPRA SIMULADA (Paper Trading). Nenhuma ordem real foi enviada à corretora.",
      registeredCount: registered.length,
      skippedCount: skipped.length,
      registered,
      skipped,
      riskSummary: evaluated.risk,
    });
  });

  // 6. GET /api/paper-trading/orders
  router.get("/paper-trading/orders", (_req, res) => {
    const state = paperService.getState();
    return res.json({
      mode: "PAPER_TRADING",
      paperTradingOnly: ENV.paperTradingOnly,
      orders: state.orders,
      total: state.orders.length,
    });
  });

  // 7. GET /api/paper-trading/positions
  router.get("/paper-trading/positions", async (req, res) => {
    try {
      const now = getNow();
      const { quotesBySymbol, spotByUnderlying } = await loadQuotesForOpenPositions(now);
      paperService.expirePositions({ spotPricesByUnderlying: spotByUnderlying, now });

      const evaluated = paperService.evaluatePortfolio({ quotesBySymbol, now });
      const statusFilter = typeof req.query.status === "string" ? req.query.status.toUpperCase() : null;
      const positions = statusFilter
        ? evaluated.positions.filter(p => p.status === statusFilter)
        : evaluated.positions;

      return res.json({
        mode: "PAPER_TRADING",
        paperTradingOnly: ENV.paperTradingOnly,
        portfolio: evaluated.portfolio,
        positions,
        riskSummary: evaluated.risk,
      });
    } catch (error) {
      return res.status(500).json({
        error: "POSITIONS_ERROR",
        message: error instanceof Error ? error.message : "Erro ao avaliar posições.",
      });
    }
  });

  // 8. POST /api/paper-trading/positions/:id/close
  router.post("/paper-trading/positions/:id/close", async (req, res) => {
    const positionId = req.params.id?.trim() ?? "";
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(positionId)) {
      return res.status(400).json({ error: "INVALID_POSITION_ID", message: "ID de posição inválido." });
    }

    const parsed = closePositionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.issues.map(i => i.message).join("; "),
      });
    }

    try {
      const now = getNow();
      const { actor } = await resolveActor(req);
      const state = paperService.getState();
      const targetPos = state.positions.find(p => p.id === positionId);
      const quote = targetPos
        ? await lookupOption(targetPos.symbol, {
            underlyingHint: targetPos.underlyingSymbol,
            expirationDate: targetPos.expirationDate,
            now,
          }).catch(() => null)
        : null;
      const { quotesBySymbol } = await loadQuotesForOpenPositions(now);

      const result = paperService.closePosition({
        positionId,
        ...parsed.data,
        actor,
        quote,
        now,
        quotesBySymbol,
      });

      return res.json({
        mode: "PAPER_TRADING",
        disclaimer: "Encerramento registrado somente como SIMULAÇÃO.",
        ...result,
      });
    } catch (error) {
      if (error instanceof PaperTradingError) {
        return res.status(error.statusCode).json({ error: error.code, message: error.message });
      }
      return res.status(500).json({
        error: "CLOSE_POSITION_ERROR",
        message: error instanceof Error ? error.message : "Erro ao encerrar posição.",
      });
    }
  });

  // 9. POST /api/paper-trading/positions/expire
  router.post("/paper-trading/positions/expire", async (req, res) => {
    try {
      const now = getNow();
      const { actor } = await resolveActor(req);
      const { spotByUnderlying } = await loadQuotesForOpenPositions(now);
      const resExpire = paperService.expirePositions({ spotPricesByUnderlying: spotByUnderlying, actor, now });
      return res.json({ mode: "PAPER_TRADING", ...resExpire });
    } catch (error) {
      return res.status(500).json({
        error: "EXPIRE_POSITIONS_ERROR",
        message: error instanceof Error ? error.message : "Erro ao verificar vencimentos.",
      });
    }
  });

  // 10. GET /api/paper-trading/performance
  router.get("/paper-trading/performance", async (_req, res) => {
    try {
      const now = getNow();
      const { quotesBySymbol } = await loadQuotesForOpenPositions(now);
      const evaluated = paperService.evaluatePortfolio({ quotesBySymbol, now });

      const pnlByOperation = evaluated.positions.map(p => ({
        id: p.id,
        symbol: p.symbol,
        underlyingSymbol: p.underlyingSymbol,
        optionType: p.optionType,
        side: p.side,
        status: p.status,
        netPnl: p.status === "ABERTA" ? (p.netPnl ?? 0) : p.realizedPnl,
        pnlByBid: p.pnlByBid,
        pnlByMid: p.pnlByMid,
        pnlByLast: p.pnlByLast,
        pnlPercent: p.pnlPercent,
        accumulatedTheta: p.accumulatedTheta,
        openedAt: p.openedAt,
        closedAt: p.closedAt,
      }));

      const pnlByAssetMap = new Map<string, number>();
      const pnlByType = { CALL: 0, PUT: 0 };
      for (const item of pnlByOperation) {
        pnlByAssetMap.set(item.underlyingSymbol, roundTo((pnlByAssetMap.get(item.underlyingSymbol) ?? 0) + item.netPnl, 2));
        pnlByType[item.optionType] = roundTo(pnlByType[item.optionType] + item.netPnl, 2);
      }

      const pnlByAsset = Array.from(pnlByAssetMap.entries()).map(([underlying, pnl]) => ({
        underlying,
        pnl,
      }));

      // Build deterministic 10-day projected theta decay curve for open positions (pure BSM theta, zero randomness)
      const openPositions = evaluated.positions.filter(p => p.status === "ABERTA");
      const totalDailyTheta = evaluated.risk.portfolioGreeks.dailyTheta;
      const thetaProjection = Array.from({ length: 10 }, (_, idx) => ({
        day: `D+${idx}`,
        cumulativeTheta: roundTo(totalDailyTheta * idx, 2),
        dailyTheta: totalDailyTheta,
      }));

      const closedCount = evaluated.positions.filter(p => p.status === "ENCERRADA" || p.status === "EXPIRADA").length;
      const winningClosed = evaluated.positions.filter(
        p => (p.status === "ENCERRADA" || p.status === "EXPIRADA") && p.realizedPnl > 0
      ).length;

      return res.json({
        mode: "PAPER_TRADING",
        portfolio: evaluated.portfolio,
        summary: {
          equityConservative: evaluated.risk.equityConservative,
          equityByMid: evaluated.risk.equityByMid,
          equityByLast: evaluated.risk.equityByLast,
          realizedPnl: evaluated.risk.realizedPnl,
          unrealizedPnlConservative: evaluated.risk.unrealizedPnlConservative,
          unrealizedPnlByBid: evaluated.risk.unrealizedPnlByBid,
          unrealizedPnlByMid: evaluated.risk.unrealizedPnlByMid,
          unrealizedPnlByLast: evaluated.risk.unrealizedPnlByLast,
          totalNetPnl: evaluated.risk.totalNetPnl,
          maxDrawdownPercent: evaluated.risk.maxDrawdownPercent,
          openPositionsCount: openPositions.length,
          closedPositionsCount: closedCount,
          winRateClosedPercent: closedCount > 0 ? roundTo((winningClosed / closedCount) * 100, 1) : null,
        },
        equityHistory: evaluated.equityHistory,
        pnlByOperation,
        pnlByAsset,
        pnlByType: [
          { type: "CALL", pnl: pnlByType.CALL },
          { type: "PUT", pnl: pnlByType.PUT },
        ],
        thetaProjection,
      });
    } catch (error) {
      return res.status(500).json({
        error: "PERFORMANCE_ERROR",
        message: error instanceof Error ? error.message : "Erro ao calcular performance.",
      });
    }
  });

  // 11. GET /api/paper-trading/risk
  router.get("/paper-trading/risk", async (_req, res) => {
    try {
      const now = getNow();
      const { quotesBySymbol } = await loadQuotesForOpenPositions(now);
      const evaluated = paperService.evaluatePortfolio({ quotesBySymbol, now });
      return res.json({
        mode: "PAPER_TRADING",
        paperTradingOnly: ENV.paperTradingOnly,
        risk: evaluated.risk,
      });
    } catch (error) {
      return res.status(500).json({
        error: "RISK_ERROR",
        message: error instanceof Error ? error.message : "Erro ao calcular quadro de risco.",
      });
    }
  });

  // 12. GET /api/data-quality
  router.get("/data-quality", async (req, res) => {
    try {
      const underlying =
        typeof req.query.underlying === "string" && B3_UNDERLYING_REGEX.test(req.query.underlying.trim())
          ? req.query.underlying.trim().toUpperCase()
          : "VALE3";
      const report = await auditRunner(underlying);
      const telemetry = getProviderTelemetry();
      const state = paperService.getState();

      return res.json({
        paperTradingOnly: ENV.paperTradingOnly,
        limitationNotice: PUBLIC_OPTIONS_LIMITATION_NOTICE,
        licensedProvidersNeededForRealOrderBookAndOI: [
          "B3 Market Data (UMDF / PUMA) — livro de ofertas (Bid/Ask) em tempo real e Open Interest oficial",
          "Cedro Technologies / Crystal Data Feed — cotações B3 em tempo real, Bid/Ask, volume de contratos e negócios",
          "Nelogica / Profit / InvestFlex / TradeMap Institucional — cadeia completa de opções com IV e Open Interest",
          "Refinitiv / Bloomberg / FactSet — histórico institucional de opções e superfícies de volatilidade",
        ],
        report,
        telemetry,
        recentAuditLogs: state.auditLogs.slice(0, 30),
      });
    } catch (error) {
      return res.status(500).json({
        error: "DATA_QUALITY_ERROR",
        message: error instanceof Error ? error.message : "Erro ao auditar qualidade dos dados.",
      });
    }
  });

  // 13. GET /api/alerts
  router.get("/alerts", async (_req, res) => {
    try {
      const now = getNow();
      const { quotesBySymbol } = await loadQuotesForOpenPositions(now);
      const evaluated = paperService.evaluatePortfolio({ quotesBySymbol, now });
      const telemetry = getProviderTelemetry();

      const dataAlerts = telemetry.circuitBreakers
        .filter(cb => cb.state === "OPEN")
        .map(cb => ({
          id: `cb-${cb.provider}`,
          code: "PROVIDER_CIRCUIT_OPEN",
          severity: "critical" as const,
          symbol: null,
          underlyingSymbol: null,
          title: `Provedor ${cb.provider} em proteção`,
          message: `Falhas consecutivas (${cb.consecutiveFailures}): ${cb.lastError ?? "erro de rede"}. Dados retidos podem estar defasados.`,
          createdAt: now.toISOString(),
        }));

      const alerts = [...evaluated.risk.alerts, ...dataAlerts];
      return res.json({
        mode: "PAPER_TRADING",
        evaluatedAt: now.toISOString(),
        total: alerts.length,
        criticalCount: alerts.filter(a => a.severity === "critical").length,
        warningCount: alerts.filter(a => a.severity === "warning").length,
        alerts,
      });
    } catch (error) {
      return res.status(500).json({
        error: "ALERTS_ERROR",
        message: error instanceof Error ? error.message : "Erro ao consultar alertas.",
      });
    }
  });

  return router;
}
