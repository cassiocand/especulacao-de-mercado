import fs from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";
import {
  calculateOrderCosts,
  computePortfolioRiskAndAlerts,
  evaluatePositionMetrics,
  evaluatePreTradeGuardrails,
  expireMaturedPositions,
  type EvaluatedPosition,
  type GuardrailCheck,
  type NormalizedOptionQuote,
  type PaperAuditLogEntry,
  type PaperOrderInput,
  type PaperOrderRecord,
  type PaperPositionRecord,
  type PortfolioRiskSummary,
  type PriceSourceType,
  resolveNow,
  roundTo,
} from "@shared/optionsSimulator";
import { ENV } from "./_core/env";

export type PaperPortfolioRecord = {
  id: string;
  name: string;
  initialCapital: number;
  maxExposurePct: number;
  mode: "PAPER_TRADING";
  createdAt: string;
  updatedAt: string;
};

export type EquitySnapshotPoint = {
  timestamp: string;
  equityConservative: number;
  equityByMid: number;
  equityByLast: number;
  realizedPnl: number;
  unrealizedPnl: number;
  drawdownPercent: number;
  label: string;
};

export type PaperTradingState = {
  portfolio: PaperPortfolioRecord;
  orders: PaperOrderRecord[];
  positions: PaperPositionRecord[];
  equityHistory: EquitySnapshotPoint[];
  auditLogs: PaperAuditLogEntry[];
};

export interface PaperTradingRepository {
  load(): PaperTradingState;
  save(state: PaperTradingState): void;
}

const DEFAULT_STORE_DIR = path.resolve(process.cwd(), ".data");
const DEFAULT_STORE_FILE = path.resolve(DEFAULT_STORE_DIR, "paper-trading-store.json");

function createInitialState(now?: Date | string, initialCapital = ENV.paperTradingInitialCapital): PaperTradingState {
  const iso = resolveNow(now).toISOString();
  return {
    portfolio: {
      id: "default-paper-portfolio",
      name: "Carteira Educacional — Opções B3",
      initialCapital,
      maxExposurePct: ENV.paperTradingMaxExposurePct,
      mode: "PAPER_TRADING",
      createdAt: iso,
      updatedAt: iso,
    },
    orders: [],
    positions: [],
    equityHistory: [
      {
        timestamp: iso,
        equityConservative: initialCapital,
        equityByMid: initialCapital,
        equityByLast: initialCapital,
        realizedPnl: 0,
        unrealizedPnl: 0,
        drawdownPercent: 0,
        label: "Início",
      },
    ],
    auditLogs: [],
  };
}

export class LocalFilePaperTradingRepository implements PaperTradingRepository {
  private readonly filePath: string;
  private readonly baseDir: string;

  constructor(filePath = DEFAULT_STORE_FILE) {
    const resolved = path.resolve(filePath);
    const baseDir = path.dirname(resolved);
    if (!resolved.startsWith(baseDir + path.sep)) {
      throw new Error("INVALID_STORE_PATH");
    }
    this.filePath = resolved;
    this.baseDir = baseDir;
  }

  load(): PaperTradingState {
    try {
      if (!fs.existsSync(this.filePath)) {
        const init = createInitialState();
        this.save(init);
        return init;
      }
      const raw = fs.readFileSync(this.filePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<PaperTradingState>;
      if (!parsed.portfolio || !Array.isArray(parsed.orders) || !Array.isArray(parsed.positions)) {
        return createInitialState();
      }
      return {
        portfolio: parsed.portfolio,
        orders: parsed.orders,
        positions: parsed.positions,
        equityHistory: Array.isArray(parsed.equityHistory) && parsed.equityHistory.length > 0
          ? parsed.equityHistory
          : createInitialState(parsed.portfolio.createdAt, parsed.portfolio.initialCapital).equityHistory,
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      };
    } catch {
      return createInitialState();
    }
  }

  save(state: PaperTradingState): void {
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf-8");
    fs.renameSync(tmpPath, this.filePath);
  }
}

export class InMemoryPaperTradingRepository implements PaperTradingRepository {
  private state: PaperTradingState;
  constructor(initialState?: PaperTradingState) {
    this.state = initialState ?? createInitialState();
  }
  load(): PaperTradingState {
    return structuredClone(this.state);
  }
  save(state: PaperTradingState): void {
    this.state = structuredClone(state);
  }
}

export class PaperTradingError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly guardrails?: GuardrailCheck[];

  constructor(code: string, message: string, statusCode = 400, guardrails?: GuardrailCheck[]) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.guardrails = guardrails;
  }
}

export class PaperTradingService {
  private readonly repo: PaperTradingRepository;
  private readonly getPaperOnlyFlag: () => boolean;

  constructor(repo?: PaperTradingRepository, getPaperOnlyFlag?: () => boolean) {
    this.repo = repo ?? new LocalFilePaperTradingRepository();
    this.getPaperOnlyFlag = getPaperOnlyFlag ?? (() => ENV.paperTradingOnly);
  }

  getState(): PaperTradingState {
    return this.repo.load();
  }

  private appendAudit(
    state: PaperTradingState,
    entry: Omit<PaperAuditLogEntry, "id" | "mode">
  ) {
    state.auditLogs.unshift({
      ...entry,
      id: `aud_${nanoid(10)}`,
      mode: "PAPER_TRADING",
    });
    if (state.auditLogs.length > 250) {
      state.auditLogs.length = 250;
    }
  }

  private appendEquitySnapshot(
    state: PaperTradingState,
    quotesBySymbol: Record<string, NormalizedOptionQuote | null>,
    label: string,
    now: Date
  ) {
    const evaluated = state.positions.map(pos =>
      evaluatePositionMetrics({
        position: pos,
        quote: quotesBySymbol[pos.symbol] ?? null,
        now,
      })
    );
    const risk = computePortfolioRiskAndAlerts({
      evaluatedPositions: evaluated,
      initialCapital: state.portfolio.initialCapital,
      maxExposurePct: state.portfolio.maxExposurePct,
      now,
    });
    state.equityHistory.push({
      timestamp: now.toISOString(),
      equityConservative: risk.equityConservative,
      equityByMid: risk.equityByMid,
      equityByLast: risk.equityByLast,
      realizedPnl: risk.realizedPnl,
      unrealizedPnl: risk.unrealizedPnlConservative,
      drawdownPercent: risk.maxDrawdownPercent,
      label,
    });
    if (state.equityHistory.length > 200) {
      state.equityHistory = state.equityHistory.slice(-200);
    }
  }

  simulateOrder(params: {
    input: PaperOrderInput;
    quote: NormalizedOptionQuote | null;
    actor?: string;
    userId?: string | null;
    sector?: string;
    now?: Date | string;
    quotesBySymbol?: Record<string, NormalizedOptionQuote | null>;
  }): {
    order: PaperOrderRecord;
    position: PaperPositionRecord;
    warnings: GuardrailCheck[];
  } {
    const { input, quote, actor = "usuario-educacional", userId = null, sector = "B3", now } = params;
    const refNow = resolveNow(now ?? input.simulatedAt);
    const state = this.repo.load();

    // Enforce PAPER_TRADING_ONLY=true strictly
    if (input.executionMode === "LIVE" || this.getPaperOnlyFlag() === false) {
      if (input.executionMode === "LIVE") {
        this.appendAudit(state, {
          timestamp: refNow.toISOString(),
          eventType: "LIVE_ORDER_BLOCKED",
          actor,
          symbol: input.symbol.toUpperCase(),
          details: "Tentativa de envio real bloqueada por PAPER_TRADING_ONLY=true.",
        });
        this.repo.save(state);
        throw new PaperTradingError(
          "PAPER_TRADING_ONLY_ENFORCED",
          "Envio de ordens reais está permanentemente bloqueado (PAPER_TRADING_ONLY=true). Apenas simulações educacionais são permitidas.",
          403
        );
      }
    }

    const currentExposure = state.positions
      .filter(p => p.status === "ABERTA")
      .reduce((acc, p) => acc + p.averageEntryPrice * p.quantity + p.totalEntryCosts, 0);

    const guardrails = evaluatePreTradeGuardrails({
      input,
      quote,
      currentTotalExposure: currentExposure,
      portfolioCapital: state.portfolio.initialCapital,
      maxExposurePct: state.portfolio.maxExposurePct,
      now: refNow,
    });

    const blockers = guardrails.filter(g => g.severity === "block");
    if (blockers.length > 0) {
      throw new PaperTradingError(
        blockers[0].code,
        blockers.map(b => b.message).join(" "),
        400,
        guardrails
      );
    }

    const warnings = guardrails.filter(g => g.severity === "warning");
    const costs = calculateOrderCosts({
      side: input.side,
      quantity: input.quantity,
      price: input.price,
      brokerageFee: input.brokerageFee,
      slippagePercent: input.slippagePercent,
    });

    const symbol = input.symbol.trim().toUpperCase();
    const underlyingSymbol = input.underlyingSymbol.trim().toUpperCase();

    // Check if an open position for the same symbol & same side exists -> average price adjustment
    const existingSameSide = state.positions.find(
      p => p.status === "ABERTA" && p.symbol === symbol && p.side === input.side
    );

    const actionType =
      input.actionType ?? (existingSameSide ? "AJUSTAR" : "ABRIR");

    const order: PaperOrderRecord = {
      id: `ord_${nanoid(10)}`,
      portfolioId: state.portfolio.id,
      userId,
      symbol,
      underlyingSymbol,
      optionType: input.optionType,
      strike: input.strike,
      expirationDate: input.expirationDate,
      side: input.side,
      actionType,
      quantity: input.quantity,
      requestedPrice: roundTo(input.price, 4),
      effectivePrice: costs.effectiveExecutionPrice,
      priceSource: input.priceSource,
      costs,
      thesis: (input.thesis ?? "").trim().slice(0, 600),
      technicalStop: input.technicalStop ?? null,
      priceTarget: input.priceTarget ?? null,
      maxAcceptedLoss: input.maxAcceptedLoss ?? null,
      plannedHorizonDays: input.plannedHorizonDays ?? null,
      safetyMargin: input.safetyMargin ?? null,
      strategyGroupId: input.strategyGroupId ?? null,
      quoteSource: quote?.source ?? "Preço manual informado",
      quoteTimestamp: quote?.timestamp ?? null,
      quoteStatus: quote?.dataStatus ?? (input.priceSource === "MANUAL" ? "ESTIMADO" : "INDISPONIVEL"),
      simulatedAt: refNow.toISOString(),
      createdAt: refNow.toISOString(),
      mode: "PAPER_TRADING",
      status: "EXECUTADA_SIMULACAO",
      warningsAtEntry: warnings.map(w => w.message),
    };

    let resultingPosition: PaperPositionRecord;
    if (existingSameSide) {
      // Weighted average price adjustment
      const totalQty = existingSameSide.quantity + input.quantity;
      const weightedPrice =
        (existingSameSide.averageEntryPrice * existingSameSide.quantity +
          costs.effectiveExecutionPrice * input.quantity) /
        totalQty;
      existingSameSide.quantity = totalQty;
      existingSameSide.initialQuantity += input.quantity;
      existingSameSide.averageEntryPrice = roundTo(weightedPrice, 4);
      existingSameSide.totalEntryCosts = roundTo(existingSameSide.totalEntryCosts + costs.totalCosts, 2);
      existingSameSide.totalSlippage = roundTo(existingSameSide.totalSlippage + costs.slippageValue, 2);
      if (input.technicalStop != null) existingSameSide.technicalStop = input.technicalStop;
      if (input.priceTarget != null) existingSameSide.priceTarget = input.priceTarget;
      if (input.maxAcceptedLoss != null) existingSameSide.maxAcceptedLoss = input.maxAcceptedLoss;
      if (input.safetyMargin != null) {
        existingSameSide.safetyMargin = roundTo((existingSameSide.safetyMargin ?? 0) + input.safetyMargin, 2);
      }
      if (input.thesis?.trim()) {
        existingSameSide.thesis = input.thesis.trim().slice(0, 600);
      }
      existingSameSide.lastQuoteSource = order.quoteSource;
      existingSameSide.lastQuoteTimestamp = order.quoteTimestamp;
      existingSameSide.lastQuoteStatus = order.quoteStatus;
      resultingPosition = existingSameSide;
    } else {
      resultingPosition = {
        id: `pos_${nanoid(10)}`,
        portfolioId: state.portfolio.id,
        userId,
        symbol,
        underlyingSymbol,
        sector: quote?.sector ?? sector,
        optionType: input.optionType,
        strike: input.strike,
        expirationDate: input.expirationDate,
        side: input.side,
        quantity: input.quantity,
        initialQuantity: input.quantity,
        averageEntryPrice: costs.effectiveExecutionPrice,
        totalEntryCosts: costs.totalCosts,
        totalSlippage: costs.slippageValue,
        realizedPnl: 0,
        thesis: order.thesis,
        technicalStop: order.technicalStop,
        priceTarget: order.priceTarget,
        maxAcceptedLoss: order.maxAcceptedLoss,
        plannedHorizonDays: order.plannedHorizonDays,
        safetyMargin: order.safetyMargin,
        openedAt: refNow.toISOString(),
        closedAt: null,
        status: "ABERTA",
        closeReason: null,
        exitPrice: null,
        exitPriceSource: null,
        lastQuoteSource: order.quoteSource,
        lastQuoteTimestamp: order.quoteTimestamp,
        lastQuoteStatus: order.quoteStatus,
      };
      state.positions.unshift(resultingPosition);
    }

    state.orders.unshift(order);
    state.portfolio.updatedAt = refNow.toISOString();

    this.appendAudit(state, {
      timestamp: refNow.toISOString(),
      eventType: "ORDER_SIMULATED",
      actor,
      symbol,
      details: `${actionType} ${input.side} ${input.quantity}x ${symbol} @ R$ ${costs.effectiveExecutionPrice.toFixed(2)} (${input.priceSource}) · Custos R$ ${costs.totalCosts.toFixed(2)}`,
    });

    const quoteMap: Record<string, NormalizedOptionQuote | null> = {
      ...(params.quotesBySymbol ?? {}),
      [symbol]: quote,
    };
    this.appendEquitySnapshot(state, quoteMap, `${input.side} ${symbol}`, refNow);
    this.repo.save(state);

    return { order, position: resultingPosition, warnings };
  }

  closePosition(params: {
    positionId: string;
    quantity?: number;
    exitPrice: number;
    priceSource: PriceSourceType;
    brokerageFee?: number;
    slippagePercent?: number;
    reason?: string;
    actor?: string;
    quote?: NormalizedOptionQuote | null;
    now?: Date | string;
    quotesBySymbol?: Record<string, NormalizedOptionQuote | null>;
  }): {
    order: PaperOrderRecord;
    position: PaperPositionRecord;
    realizedPnlDelta: number;
  } {
    const {
      positionId,
      exitPrice,
      priceSource,
      brokerageFee,
      slippagePercent,
      reason = "Encerramento manual em simulação",
      actor = "usuario-educacional",
      quote = null,
      now,
    } = params;

    const refNow = resolveNow(now);
    const state = this.repo.load();
    const pos = state.positions.find(p => p.id === positionId);
    if (!pos) {
      throw new PaperTradingError("POSITION_NOT_FOUND", "Posição simulada não encontrada.", 404);
    }
    if (pos.status !== "ABERTA") {
      throw new PaperTradingError("POSITION_NOT_OPEN", "A posição já está encerrada ou expirada.", 400);
    }

    const closeQty = params.quantity ?? pos.quantity;
    if (!Number.isInteger(closeQty) || closeQty <= 0 || closeQty > pos.quantity) {
      throw new PaperTradingError(
        "INVALID_CLOSE_QUANTITY",
        `Quantidade de encerramento inválida (disponível: ${pos.quantity}).`,
        400
      );
    }
    if (!(exitPrice >= 0)) {
      throw new PaperTradingError("INVALID_EXIT_PRICE", "Preço de saída deve ser maior ou igual a zero.", 400);
    }

    const closingSide = pos.side === "COMPRA" ? "VENDA" : "COMPRA";
    const exitCosts = calculateOrderCosts({
      side: closingSide,
      quantity: closeQty,
      price: exitPrice,
      brokerageFee,
      slippagePercent,
    });

    const proportionalEntryCosts = roundTo((pos.totalEntryCosts * closeQty) / pos.quantity, 2);
    const grossDelta =
      pos.side === "COMPRA"
        ? (exitCosts.effectiveExecutionPrice - pos.averageEntryPrice) * closeQty
        : (pos.averageEntryPrice - exitCosts.effectiveExecutionPrice) * closeQty;
    const realizedPnlDelta = roundTo(grossDelta - proportionalEntryCosts - exitCosts.totalCosts, 2);

    const isFullClose = closeQty === pos.quantity;
    pos.realizedPnl = roundTo(pos.realizedPnl + realizedPnlDelta, 2);
    pos.totalEntryCosts = isFullClose ? 0 : roundTo(pos.totalEntryCosts - proportionalEntryCosts, 2);
    pos.quantity = pos.quantity - closeQty;
    pos.exitPrice = exitCosts.effectiveExecutionPrice;
    pos.exitPriceSource = priceSource;

    if (isFullClose) {
      pos.status = "ENCERRADA";
      pos.closedAt = refNow.toISOString();
      pos.closeReason = reason.trim().slice(0, 300);
    } else {
      pos.closeReason = `Encerramento parcial (${closeQty} un.): ${reason.trim().slice(0, 220)}`;
    }

    const closeOrder: PaperOrderRecord = {
      id: `ord_${nanoid(10)}`,
      portfolioId: pos.portfolioId,
      userId: pos.userId,
      symbol: pos.symbol,
      underlyingSymbol: pos.underlyingSymbol,
      optionType: pos.optionType,
      strike: pos.strike,
      expirationDate: pos.expirationDate,
      side: closingSide,
      actionType: isFullClose ? "ENCERRAR_TOTAL" : "ENCERRAR_PARCIAL",
      quantity: closeQty,
      requestedPrice: roundTo(exitPrice, 4),
      effectivePrice: exitCosts.effectiveExecutionPrice,
      priceSource,
      costs: exitCosts,
      thesis: reason.trim().slice(0, 600),
      technicalStop: null,
      priceTarget: null,
      maxAcceptedLoss: null,
      plannedHorizonDays: null,
      safetyMargin: null,
      strategyGroupId: null,
      quoteSource: quote?.source ?? "Preço de encerramento simulado",
      quoteTimestamp: quote?.timestamp ?? refNow.toISOString(),
      quoteStatus: quote?.dataStatus ?? (priceSource === "MANUAL" ? "ESTIMADO" : "ATRASADO"),
      simulatedAt: refNow.toISOString(),
      createdAt: refNow.toISOString(),
      mode: "PAPER_TRADING",
      status: "EXECUTADA_SIMULACAO",
      warningsAtEntry: [],
    };

    state.orders.unshift(closeOrder);
    state.portfolio.updatedAt = refNow.toISOString();

    this.appendAudit(state, {
      timestamp: refNow.toISOString(),
      eventType: "POSITION_CLOSED",
      actor,
      symbol: pos.symbol,
      details: `${isFullClose ? "Encerramento total" : "Encerramento parcial"} (${closeQty}x) de ${pos.symbol} @ R$ ${exitCosts.effectiveExecutionPrice.toFixed(2)} · P&L realizado: R$ ${realizedPnlDelta.toFixed(2)}`,
    });

    const quoteMap: Record<string, NormalizedOptionQuote | null> = {
      ...(params.quotesBySymbol ?? {}),
      [pos.symbol]: quote,
    };
    this.appendEquitySnapshot(state, quoteMap, `Saída ${pos.symbol}`, refNow);
    this.repo.save(state);

    return { order: closeOrder, position: pos, realizedPnlDelta };
  }

  expirePositions(params: {
    spotPricesByUnderlying: Record<string, number | null>;
    actor?: string;
    now?: Date | string;
  }): { expiredIds: string[] } {
    const refNow = resolveNow(params.now);
    const state = this.repo.load();
    const { updated, expiredIds } = expireMaturedPositions({
      positions: state.positions,
      spotPricesByUnderlying: params.spotPricesByUnderlying,
      now: refNow,
    });

    if (expiredIds.length > 0) {
      state.positions = updated;
      state.portfolio.updatedAt = refNow.toISOString();
      for (const id of expiredIds) {
        const p = updated.find(item => item.id === id);
        if (p) {
          this.appendAudit(state, {
            timestamp: refNow.toISOString(),
            eventType: "POSITION_EXPIRED",
            actor: params.actor ?? "sistema-vencimento",
            symbol: p.symbol,
            details: `${p.symbol} expirada (${p.closeReason}) · P&L realizado R$ ${p.realizedPnl.toFixed(2)}`,
          });
        }
      }
      this.appendEquitySnapshot(state, {}, `Expiração (${expiredIds.length})`, refNow);
      this.repo.save(state);
    }

    return { expiredIds };
  }

  evaluatePortfolio(params: {
    quotesBySymbol: Record<string, NormalizedOptionQuote | null>;
    now?: Date | string;
  }): {
    portfolio: PaperPortfolioRecord;
    positions: EvaluatedPosition[];
    orders: PaperOrderRecord[];
    risk: PortfolioRiskSummary;
    equityHistory: EquitySnapshotPoint[];
    auditLogs: PaperAuditLogEntry[];
  } {
    const refNow = resolveNow(params.now);
    const state = this.repo.load();

    const evaluatedPositions = state.positions.map(pos =>
      evaluatePositionMetrics({
        position: pos,
        quote: params.quotesBySymbol[pos.symbol] ?? null,
        now: refNow,
      })
    );

    const risk = computePortfolioRiskAndAlerts({
      evaluatedPositions,
      initialCapital: state.portfolio.initialCapital,
      maxExposurePct: state.portfolio.maxExposurePct,
      now: refNow,
    });

    return {
      portfolio: state.portfolio,
      positions: evaluatedPositions,
      orders: state.orders,
      risk,
      equityHistory: state.equityHistory,
      auditLogs: state.auditLogs,
    };
  }
}

export const defaultPaperTradingService = new PaperTradingService();
