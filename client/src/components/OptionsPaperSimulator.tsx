import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileClock,
  Flame,
  Gauge,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  calculateOrderCosts,
  DEFAULT_BROKERAGE_FEE_BRL,
  DEFAULT_SLIPPAGE_PERCENT,
  evaluatePreTradeGuardrails,
  FAVORABILITY_DISCLAIMER,
  type EvaluatedPosition,
  type FavorableOptionSuggestion,
  LIQUIDITY_NOT_PROFIT_NOTE,
  type NormalizedOptionQuote,
  type OptionType,
  type PaperAuditLogEntry,
  type PaperOrderRecord,
  type PortfolioRiskSummary,
  type PriceSourceType,
  rankMostFavorableOptions,
  RISK_NEUTRAL_DISCLAIMER,
  type TradeSide,
} from "@shared/optionsSimulator";
import {
  EquityAndDrawdownCharts,
  type EquityPoint,
  MostTradedVolumeChart,
  type OperationPnlItem,
  PnlBreakdownCharts,
  RiskAndThetaCharts,
} from "./PaperTradingCharts";

export type SimulatorSection =
  | "Visão Geral"
  | "Opções Mais Negociadas"
  | "Criar Simulação"
  | "Posições Abertas"
  | "Ordens Simuladas"
  | "Histórico"
  | "Gestão de Risco"
  | "Auditoria dos Dados";

const SIMULATOR_SECTIONS: ReadonlyArray<{
  id: SimulatorSection;
  shortLabel: string;
  Icon: typeof Gauge;
}> = [
  { id: "Visão Geral", shortLabel: "Resumo", Icon: Gauge },
  { id: "Opções Mais Negociadas", shortLabel: "Top Opções", Icon: Flame },
  { id: "Criar Simulação", shortLabel: "Simular", Icon: PlusCircle },
  { id: "Posições Abertas", shortLabel: "Posições", Icon: Briefcase },
  { id: "Ordens Simuladas", shortLabel: "Ordens", Icon: FileClock },
  { id: "Histórico", shortLabel: "Histórico", Icon: BarChart3 },
  { id: "Gestão de Risco", shortLabel: "Risco", Icon: ShieldAlert },
  { id: "Auditoria dos Dados", shortLabel: "Auditoria", Icon: ClipboardCheck },
];

type MostTradedResponse = {
  fetchedAt: string;
  underlyingsQueried: string[];
  options: NormalizedOptionQuote[];
  topFavorable?: FavorableOptionSuggestion[];
  bestCall?: FavorableOptionSuggestion | null;
  bestPut?: FavorableOptionSuggestion | null;
  totalAvailable: number;
  sourceSummary: string;
  dataStatus: string;
  warnings: string[];
  limitationNotice: string;
};

type PositionsResponse = {
  paperTradingOnly: boolean;
  portfolio: {
    id: string;
    name: string;
    initialCapital: number;
    maxExposurePct: number;
  };
  positions: EvaluatedPosition[];
  riskSummary: PortfolioRiskSummary;
};

type PerformanceResponse = {
  summary: {
    equityConservative: number;
    equityByMid: number;
    equityByLast: number;
    realizedPnl: number;
    unrealizedPnlConservative: number;
    unrealizedPnlByBid: number;
    unrealizedPnlByMid: number;
    unrealizedPnlByLast: number;
    totalNetPnl: number;
    maxDrawdownPercent: number;
    openPositionsCount: number;
    closedPositionsCount: number;
    winRateClosedPercent: number | null;
  };
  equityHistory: EquityPoint[];
  pnlByOperation: OperationPnlItem[];
  pnlByAsset: Array<{ underlying: string; pnl: number }>;
  pnlByType: Array<{ type: string; pnl: number }>;
  thetaProjection: Array<{ day: string; cumulativeTheta: number; dailyTheta: number }>;
};

type DataQualityResponse = {
  paperTradingOnly: boolean;
  limitationNotice: string;
  licensedProvidersNeededForRealOrderBookAndOI: string[];
  report: {
    auditedAt: string;
    summary: {
      activeSources: number;
      totalSources: number;
      equitiesLive: number;
      equitiesTotal: number;
      adrsLive: number;
      adrsTotal: number;
      optionsLiveContracts: number;
    };
    sources: Array<{
      id: string;
      name: string;
      scope: string;
      status: string;
      responding: boolean;
      latencyMs: number;
      effectiveAsOf: string | null;
      dataClassification: string;
      authorizationStatus: string;
      coverageSummary: string;
      populatedFields: string[];
      missingFields: string[];
    }>;
  };
  telemetry: {
    circuitBreakers: Array<{
      provider: string;
      state: string;
      consecutiveFailures: number;
      lastError: string | null;
      lastSuccessAt: string | null;
    }>;
    recentErrors: Array<{
      timestamp: string;
      provider: string;
      operation: string;
      message: string;
    }>;
    retainedChainsCount: number;
  };
  recentAuditLogs: PaperAuditLogEntry[];
};

function fmtBRL(value: number | null | undefined, digits = 2) {
  if (value == null || !Number.isFinite(value)) return "N/D";
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtNum(value: number | null | undefined, suffix = "", digits = 2) {
  if (value == null || !Number.isFinite(value)) return "N/D";
  return `${value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}`;
}

function fmtSignedBRL(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "N/D";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${fmtBRL(value)}`;
}

function fmtSignedPct(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "N/D";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${fmtNum(value, "%", 2)}`;
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "N/D";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function fmtDateShort(isoDate: string | null | undefined) {
  if (!isoDate) return "N/D";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const lines = [headers.map(escapeCsvCell).join(";"), ...rows.map(r => r.map(escapeCsvCell).join(";"))];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function statusTone(status: string): "up" | "down" | "cyan" | "neutral" {
  if (status === "REAL" || status === "operacional") return "up";
  if (status === "ATRASADO" || status === "ESTIMADO" || status === "parcial") return "cyan";
  if (status === "STALE" || status === "STALE_RETIDO" || status === "INDISPONIVEL" || status === "bloqueado") return "down";
  return "neutral";
}

function liquidityTone(score: number): "up" | "cyan" | "neutral" | "down" {
  if (score >= 80) return "up";
  if (score >= 60) return "cyan";
  if (score >= 40) return "neutral";
  return "down";
}

function StatusLabel({ text, tone = "neutral" }: { text: string; tone?: "up" | "down" | "cyan" | "neutral" }) {
  const cls =
    tone === "up"
      ? "text-emerald-400"
      : tone === "down"
        ? "text-rose-400"
        : tone === "cyan"
          ? "text-teal-300"
          : "text-slate-400";
  return <span className={`font-mono text-[11px] font-medium ${cls}`}>{text}</span>;
}

export interface OptionsPaperSimulatorProps {
  initialMonitorSeeds?: NormalizedOptionQuote[];
  onConsumeInitialMonitorSeeds?: () => void;
}

export function OptionsPaperSimulator({
  initialMonitorSeeds,
  onConsumeInitialMonitorSeeds,
}: OptionsPaperSimulatorProps = {}) {
  const [section, setSection] = useState<SimulatorSection>("Visão Geral");
  const [mostTraded, setMostTraded] = useState<MostTradedResponse | null>(null);
  const [positionsData, setPositionsData] = useState<PositionsResponse | null>(null);
  const [orders, setOrders] = useState<PaperOrderRecord[]>([]);
  const [performance, setPerformance] = useState<PerformanceResponse | null>(null);
  const [dataQuality, setDataQuality] = useState<DataQualityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Filters for Most Traded table
  const [mtSearch, setMtSearch] = useState("");
  const [mtUnderlying, setMtUnderlying] = useState("Todos");
  const [mtType, setMtType] = useState<"Todos" | OptionType>("Todos");
  const [mtQuality, setMtQuality] = useState<"Todos" | "ATRASADO" | "STALE" | "INDISPONIVEL">("Todos");
  const [mtMinLiquidity, setMtMinLiquidity] = useState<number>(0);
  const [mtMaxDte, setMtMaxDte] = useState<string>("");
  const [mtSort, setMtSort] = useState<
    | "opportunityScore"
    | "financialVolume"
    | "tradesCount"
    | "liquidityScore"
    | "openInterest"
    | "spreadPercent"
    | "dte"
    | "strike"
    | "distancePercent"
    | "delta"
    | "iv"
  >("financialVolume");

  // Cross-sector favorable filter & Monitor-as-Buy (1 or multiple options) state
  const [favTypeFilter, setFavTypeFilter] = useState<"ALL" | OptionType>("ALL");
  const [selectedForMonitor, setSelectedForMonitor] = useState<Record<string, NormalizedOptionQuote>>({});
  const [monitorPanelOpen, setMonitorPanelOpen] = useState(false);
  const [monitorQty, setMonitorQty] = useState("100");
  const [monitorStopPct, setMonitorStopPct] = useState("30");
  const [monitorTargetPct, setMonitorTargetPct] = useState("50");
  const [monitorSlippage, setMonitorSlippage] = useState(String(DEFAULT_SLIPPAGE_PERCENT));
  const [monitorBrokerage, setMonitorBrokerage] = useState(String(DEFAULT_BROKERAGE_FEE_BRL));
  const [monitorConfirmed, setMonitorConfirmed] = useState(false);
  const [monitorBusy, setMonitorBusy] = useState(false);

  // Order simulation form state
  const [selectedQuote, setSelectedQuote] = useState<NormalizedOptionQuote | null>(null);
  const [formSymbol, setFormSymbol] = useState("");
  const [formUnderlying, setFormUnderlying] = useState("VALE3");
  const [formOptionType, setFormOptionType] = useState<OptionType>("CALL");
  const [formStrike, setFormStrike] = useState("65.00");
  const [formExpiry, setFormExpiry] = useState("2027-01-15");
  const [formSide, setFormSide] = useState<TradeSide>("COMPRA");
  const [formActionType, setFormActionType] = useState<"ABRIR" | "AJUSTAR">("ABRIR");
  const [formQuantity, setFormQuantity] = useState("100");
  const [formPriceSource, setFormPriceSource] = useState<PriceSourceType>("LAST");
  const [formPrice, setFormPrice] = useState("");
  const [formBrokerage, setFormBrokerage] = useState(String(DEFAULT_BROKERAGE_FEE_BRL));
  const [formSlippage, setFormSlippage] = useState(String(DEFAULT_SLIPPAGE_PERCENT));
  const [formThesis, setFormThesis] = useState("");
  const [formStop, setFormStop] = useState("");
  const [formTarget, setFormTarget] = useState("");
  const [formMaxLoss, setFormMaxLoss] = useState("");
  const [formHorizon, setFormHorizon] = useState("10");
  const [formSafetyMargin, setFormSafetyMargin] = useState("");
  const [formConfirmed, setFormConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Close position inline state
  const [closingPosId, setClosingPosId] = useState<string | null>(null);
  const [closeQty, setCloseQty] = useState("");
  const [closePrice, setClosePrice] = useState("");
  const [closePriceSource, setClosePriceSource] = useState<PriceSourceType>("LAST");
  const [closeReason, setCloseReason] = useState("Realização / gestão de risco em simulação");
  const [closingBusy, setClosingBusy] = useState(false);

  const loadAllData = useCallback(async (forceRefresh = false) => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const qs = forceRefresh ? "?forceRefresh=true" : "";
      const [mtRes, posRes, ordRes, perfRes] = await Promise.all([
        fetch(`/api/options/most-traded${qs}`).then(r => (r.ok ? r.json() : Promise.reject(new Error("Falha ao obter opções mais negociadas")))),
        fetch("/api/paper-trading/positions").then(r => (r.ok ? r.json() : Promise.reject(new Error("Falha ao obter posições")))),
        fetch("/api/paper-trading/orders").then(r => (r.ok ? r.json() : Promise.reject(new Error("Falha ao obter ordens")))),
        fetch("/api/paper-trading/performance").then(r => (r.ok ? r.json() : Promise.reject(new Error("Falha ao obter performance")))),
      ]);

      setMostTraded(mtRes as MostTradedResponse);
      setPositionsData(posRes as PositionsResponse);
      setOrders((ordRes as { orders: PaperOrderRecord[] }).orders ?? []);
      setPerformance(perfRes as PerformanceResponse);

      // Pre-select the most liquid option if the form has no ticker yet
      const firstOpt = (mtRes as MostTradedResponse).options?.[0];
      if (firstOpt && !formSymbol) {
        setSelectedQuote(firstOpt);
        setFormSymbol(firstOpt.symbol);
        setFormUnderlying(firstOpt.underlyingSymbol);
        setFormOptionType(firstOpt.optionType);
        setFormStrike(firstOpt.strike != null ? firstOpt.strike.toFixed(2) : "");
        setFormExpiry(firstOpt.expirationDate || "");
        setFormPrice(firstOpt.last != null ? firstOpt.last.toFixed(2) : "");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao carregar dados do simulador.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [formSymbol]);

  const loadDataQuality = useCallback(async () => {
    try {
      const res = await fetch("/api/data-quality");
      if (res.ok) {
        setDataQuality((await res.json()) as DataQualityResponse);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    void loadAllData(false);
  }, [loadAllData]);

  useEffect(() => {
    if (section === "Auditoria dos Dados" && !dataQuality) {
      void loadDataQuality();
    }
  }, [section, dataQuality, loadDataQuality]);

  const openSimulateForOption = (option: NormalizedOptionQuote, side: TradeSide = "COMPRA", action: "ABRIR" | "AJUSTAR" = "ABRIR") => {
    setSelectedQuote(option);
    setFormSymbol(option.symbol);
    setFormUnderlying(option.underlyingSymbol);
    setFormOptionType(option.optionType);
    setFormStrike(option.strike != null ? option.strike.toFixed(2) : "");
    setFormExpiry(option.expirationDate || "");
    setFormSide(side);
    setFormActionType(action);
    const defaultPrice =
      side === "COMPRA"
        ? (option.ask ?? option.last ?? option.mid)
        : (option.bid ?? option.last ?? option.mid);
    const defaultSrc: PriceSourceType =
      side === "COMPRA" && option.ask != null
        ? "ASK"
        : side === "VENDA" && option.bid != null
          ? "BID"
          : option.last != null
            ? "LAST"
            : "MANUAL";
    setFormPriceSource(defaultSrc);
    setFormPrice(defaultPrice != null ? defaultPrice.toFixed(2) : "");
    setFormConfirmed(false);
    setFeedbackBanner(null);
    setSection("Criar Simulação");
  };

  const openAdjustPosition = (pos: EvaluatedPosition) => {
    const matchedQuote = mostTraded?.options.find(o => o.symbol === pos.symbol) ?? null;
    setSelectedQuote(matchedQuote);
    setFormSymbol(pos.symbol);
    setFormUnderlying(pos.underlyingSymbol);
    setFormOptionType(pos.optionType);
    setFormStrike(pos.strike.toFixed(2));
    setFormExpiry(pos.expirationDate);
    setFormSide(pos.side);
    setFormActionType("AJUSTAR");
    const mark = pos.currentLast ?? pos.averageEntryPrice;
    setFormPrice(mark.toFixed(2));
    setFormPriceSource(pos.currentLast != null ? "LAST" : "MANUAL");
    setFormThesis(pos.thesis || `Ajuste de preço médio em ${pos.symbol}`);
    setFormConfirmed(false);
    setSection("Criar Simulação");
  };

  // Filtered and sorted Most Traded options
  const filteredMostTraded = useMemo(() => {
    const list = mostTraded?.options ?? [];
    const q = mtSearch.trim().toLowerCase();
    const maxDteNum = mtMaxDte.trim() ? Number(mtMaxDte) : null;

    const filtered = list.filter(item => {
      if (mtUnderlying !== "Todos" && item.underlyingSymbol !== mtUnderlying) return false;
      if (mtType !== "Todos" && item.optionType !== mtType) return false;
      if (mtQuality !== "Todos" && item.dataStatus !== mtQuality) return false;
      if (item.liquidityScore < mtMinLiquidity) return false;
      if (maxDteNum != null && Number.isFinite(maxDteNum) && (item.dte == null || item.dte > maxDteNum)) return false;
      if (q && !`${item.symbol} ${item.underlyingSymbol} ${item.strike ?? ""} ${item.expirationDate}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (mtSort) {
        case "opportunityScore":
          return (b.opportunityScore ?? -1) - (a.opportunityScore ?? -1);
        case "financialVolume":
          return (b.financialVolume ?? -1) - (a.financialVolume ?? -1);
        case "tradesCount":
          return (b.tradesCount ?? -1) - (a.tradesCount ?? -1);
        case "liquidityScore":
          return b.liquidityScore - a.liquidityScore;
        case "openInterest":
          return (b.openInterest ?? -1) - (a.openInterest ?? -1);
        case "spreadPercent":
          return (a.spreadPercent ?? 999) - (b.spreadPercent ?? 999);
        case "dte":
          return (a.dte ?? 999) - (b.dte ?? 999);
        case "strike":
          return (a.strike ?? 0) - (b.strike ?? 0);
        case "distancePercent":
          return Math.abs(a.distancePercent ?? 999) - Math.abs(b.distancePercent ?? 999);
        case "delta":
          return Math.abs(b.greeks.delta ?? -1) - Math.abs(a.greeks.delta ?? -1);
        case "iv":
          return (b.greeks.impliedVolatility ?? -1) - (a.greeks.impliedVolatility ?? -1);
        default:
          return 0;
      }
    });
  }, [mostTraded, mtSearch, mtUnderlying, mtType, mtQuality, mtMinLiquidity, mtMaxDte, mtSort]);

  const favorableSuggestions = useMemo(() => {
    const list = mostTraded?.options ?? [];
    if (list.length === 0) return [];
    return rankMostFavorableOptions(list, { optionType: favTypeFilter, limit: 6 });
  }, [mostTraded, favTypeFilter]);

  const monitoredItemsList = useMemo(
    () => Object.values(selectedForMonitor),
    [selectedForMonitor]
  );

  const toggleSelectForMonitor = (opt: NormalizedOptionQuote) => {
    setSelectedForMonitor(prev => {
      const next = { ...prev };
      if (next[opt.symbol]) {
        delete next[opt.symbol];
      } else {
        next[opt.symbol] = opt;
      }
      return next;
    });
  };

  const startMonitorSingleOption = (opt: NormalizedOptionQuote) => {
    setSelectedForMonitor(prev => ({ ...prev, [opt.symbol]: opt }));
    setMonitorConfirmed(false);
    setMonitorPanelOpen(true);
    setFeedbackBanner(null);
  };

  useEffect(() => {
    if (!initialMonitorSeeds || initialMonitorSeeds.length === 0) return;
    setSelectedForMonitor(prev => {
      const next = { ...prev };
      for (const seed of initialMonitorSeeds) {
        next[seed.symbol] = seed;
      }
      return next;
    });
    setMonitorConfirmed(false);
    setMonitorPanelOpen(true);
    setFeedbackBanner(null);
    onConsumeInitialMonitorSeeds?.();
  }, [initialMonitorSeeds, onConsumeInitialMonitorSeeds]);

  const handleConfirmMonitorAsBuy = async () => {
    if (monitoredItemsList.length === 0) return;
    setMonitorBusy(true);
    setFeedbackBanner(null);
    try {
      const qty = Math.max(1, Math.floor(Number(monitorQty) || 100));
      const stopPct = monitorStopPct.trim() ? Number(monitorStopPct.replace(",", ".")) : null;
      const targetPct = monitorTargetPct.trim() ? Number(monitorTargetPct.replace(",", ".")) : null;
      const slippage = Number(monitorSlippage.replace(",", ".")) || DEFAULT_SLIPPAGE_PERCENT;
      const brokerage = Number(monitorBrokerage.replace(",", ".")) || DEFAULT_BROKERAGE_FEE_BRL;

      const items = monitoredItemsList
        .filter(o => o.strike != null && o.strike > 0 && o.expirationDate)
        .map(o => ({
          symbol: o.symbol,
          underlyingSymbol: o.underlyingSymbol,
          optionType: o.optionType,
          strike: o.strike!,
          expirationDate: o.expirationDate,
          quantity: qty,
          price: o.ask ?? o.last ?? o.mid ?? undefined,
          priceSource: (o.ask != null ? "ASK" : o.last != null ? "LAST" : o.mid != null ? "MID" : "MANUAL") as PriceSourceType,
          thesis: `Monitoramento ativo gravado como compra simulada (${o.sector ?? "B3"} · Score ${o.opportunityScore ?? "N/D"}/100)`,
        }));

      const response = await fetch("/api/paper-trading/monitor-buy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items,
          defaultQuantity: qty,
          brokerageFee: brokerage,
          slippagePercent: slippage,
          stopLossPct: stopPct && Number.isFinite(stopPct) && stopPct > 0 ? stopPct : null,
          takeProfitPct: targetPct && Number.isFinite(targetPct) && targetPct > 0 ? targetPct : null,
          simulationConfirmed: monitorConfirmed,
          executionMode: "PAPER_TRADING",
        }),
      });
      const body = (await response.json()) as {
        message?: string;
        disclaimer?: string;
        registeredCount?: number;
        skippedCount?: number;
        registered?: Array<{ symbol: string; quantity: number; effectivePrice: number }>;
      };

      if (!response.ok) {
        setFeedbackBanner({
          type: "err",
          text: body.message ?? "Não foi possível gravar o monitoramento como compra simulada.",
        });
        return;
      }

      const tickersSummary = (body.registered ?? []).map(r => `${r.symbol} (${r.quantity}x @ ${fmtBRL(r.effectivePrice)})`).join(", ");
      setFeedbackBanner({
        type: "ok",
        text: `${body.registeredCount ?? 0} opção(ões) gravada(s) como COMPRA SIMULADA: ${tickersSummary}. ${body.skippedCount ? `(${body.skippedCount} ignorada(s) por falta de cotação). ` : ""}${body.disclaimer ?? ""}`,
      });
      setSelectedForMonitor({});
      setMonitorConfirmed(false);
      setMonitorPanelOpen(false);
      await loadAllData(false);
      setSection("Posições Abertas");
    } catch (err) {
      setFeedbackBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Erro de rede ao gravar monitoramento.",
      });
    } finally {
      setMonitorBusy(false);
    }
  };

  const underlyingsList = useMemo(() => {
    const set = new Set<string>(mostTraded?.underlyingsQueried ?? []);
    for (const o of mostTraded?.options ?? []) set.add(o.underlyingSymbol);
    return ["Todos", ...Array.from(set)];
  }, [mostTraded]);

  // Live financial preview & guardrails in Criar Simulação
  const parsedQty = Math.max(0, Math.floor(Number(formQuantity) || 0));
  const parsedPrice = Number(formPrice.replace(",", ".")) || 0;
  const parsedStrike = Number(formStrike.replace(",", ".")) || 0;
  const parsedBrokerage = Number(formBrokerage.replace(",", ".")) || 0;
  const parsedSlippage = Number(formSlippage.replace(",", ".")) || 0;

  const orderPreview = useMemo(() => {
    if (!(parsedQty > 0 && parsedPrice > 0)) return null;
    return calculateOrderCosts({
      side: formSide,
      quantity: parsedQty,
      price: parsedPrice,
      brokerageFee: parsedBrokerage,
      slippagePercent: parsedSlippage,
    });
  }, [formSide, parsedQty, parsedPrice, parsedBrokerage, parsedSlippage]);

  const preTradeGuardrails = useMemo(() => {
    return evaluatePreTradeGuardrails({
      input: {
        symbol: formSymbol || "OPTION",
        underlyingSymbol: formUnderlying || "VALE3",
        optionType: formOptionType,
        strike: parsedStrike || 1,
        expirationDate: formExpiry || "2027-01-15",
        side: formSide,
        quantity: parsedQty,
        price: parsedPrice,
        priceSource: formPriceSource,
        maxAcceptedLoss: formMaxLoss ? Number(formMaxLoss) : null,
        technicalStop: formStop ? Number(formStop) : null,
        safetyMargin: formSafetyMargin ? Number(formSafetyMargin) : null,
        simulationConfirmed: formConfirmed,
        actionType: formActionType,
      },
      quote: selectedQuote,
      currentTotalExposure: positionsData?.riskSummary.totalExposure ?? 0,
      portfolioCapital: positionsData?.portfolio.initialCapital ?? 100_000,
      maxExposurePct: positionsData?.portfolio.maxExposurePct ?? 35,
    });
  }, [
    formSymbol,
    formUnderlying,
    formOptionType,
    parsedStrike,
    formExpiry,
    formSide,
    parsedQty,
    parsedPrice,
    formPriceSource,
    formMaxLoss,
    formStop,
    formSafetyMargin,
    formConfirmed,
    formActionType,
    selectedQuote,
    positionsData,
  ]);

  const handlePriceSourceSelect = (src: PriceSourceType) => {
    setFormPriceSource(src);
    if (!selectedQuote) return;
    if (src === "BID" && selectedQuote.bid != null) setFormPrice(selectedQuote.bid.toFixed(2));
    else if (src === "ASK" && selectedQuote.ask != null) setFormPrice(selectedQuote.ask.toFixed(2));
    else if (src === "MID" && selectedQuote.mid != null) setFormPrice(selectedQuote.mid.toFixed(2));
    else if (src === "LAST" && selectedQuote.last != null) setFormPrice(selectedQuote.last.toFixed(2));
  };

  const handleSubmitOrder = async (event: FormEvent) => {
    event.preventDefault();
    setFeedbackBanner(null);
    setSubmitting(true);
    try {
      const payload = {
        symbol: formSymbol.trim().toUpperCase(),
        underlyingSymbol: formUnderlying.trim().toUpperCase(),
        optionType: formOptionType,
        strike: parsedStrike,
        expirationDate: formExpiry.trim(),
        side: formSide,
        actionType: formActionType,
        quantity: parsedQty,
        price: parsedPrice,
        priceSource: formPriceSource,
        brokerageFee: parsedBrokerage,
        slippagePercent: parsedSlippage,
        thesis: formThesis.trim(),
        technicalStop: formStop ? Number(formStop.replace(",", ".")) : null,
        priceTarget: formTarget ? Number(formTarget.replace(",", ".")) : null,
        maxAcceptedLoss: formMaxLoss ? Number(formMaxLoss.replace(",", ".")) : null,
        plannedHorizonDays: formHorizon ? Math.floor(Number(formHorizon)) : null,
        safetyMargin: formSafetyMargin ? Number(formSafetyMargin.replace(",", ".")) : null,
        simulationConfirmed: formConfirmed,
        executionMode: "PAPER_TRADING" as const,
      };

      const response = await fetch("/api/paper-trading/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as {
        message?: string;
        disclaimer?: string;
        order?: PaperOrderRecord;
      };
      if (!response.ok) {
        setFeedbackBanner({ type: "err", text: body.message ?? "Não foi possível registrar a simulação." });
        return;
      }

      setFeedbackBanner({
        type: "ok",
        text: `Simulação registrada (${body.order?.side} ${body.order?.quantity}x ${body.order?.symbol}). ${body.disclaimer ?? ""}`,
      });
      setFormConfirmed(false);
      await loadAllData(false);
      setSection("Posições Abertas");
    } catch (err) {
      setFeedbackBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Erro de rede ao registrar simulação.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClosePosition = async (pos: EvaluatedPosition) => {
    setClosingBusy(true);
    setFeedbackBanner(null);
    try {
      const qtyNum = closeQty.trim() ? Math.floor(Number(closeQty)) : pos.quantity;
      const priceNum = Number(closePrice.replace(",", "."));
      const response = await fetch(`/api/paper-trading/positions/${encodeURIComponent(pos.id)}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: qtyNum,
          exitPrice: priceNum,
          priceSource: closePriceSource,
          reason: closeReason,
        }),
      });
      const body = (await response.json()) as { message?: string; realizedPnlDelta?: number };
      if (!response.ok) {
        setFeedbackBanner({ type: "err", text: body.message ?? "Falha ao encerrar posição." });
        return;
      }
      setClosingPosId(null);
      setFeedbackBanner({
        type: "ok",
        text: `Posição ${pos.symbol} encerrada em simulação. P&L realizado: ${fmtSignedBRL(body.realizedPnlDelta)}.`,
      });
      await loadAllData(false);
    } catch (err) {
      setFeedbackBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Erro de rede ao encerrar posição.",
      });
    } finally {
      setClosingBusy(false);
    }
  };

  const openPositions = useMemo(
    () => (positionsData?.positions ?? []).filter(p => p.status === "ABERTA"),
    [positionsData]
  );
  const closedPositions = useMemo(
    () => (positionsData?.positions ?? []).filter(p => p.status !== "ABERTA"),
    [positionsData]
  );
  const risk = positionsData?.riskSummary ?? null;
  const activeAlerts = risk?.alerts ?? [];

  return (
    <div className="sim-root">
      {/* Educational & Paper-Trading Banner */}
      <div className="sim-safety-bar">
        <ShieldCheck size={16} className="shrink-0 text-teal-300" />
        <div className="min-w-0 flex-1">
          <strong className="text-slate-100 text-xs">PAPER TRADING · MODO EXCLUSIVAMENTE EDUCACIONAL (PAPER_TRADING_ONLY=true)</strong>
          <p className="text-[11px] text-slate-400 m-0 mt-0.5">
            Nenhuma ordem real é enviada a corretoras. Dados sem retorno real exibem <span className="font-mono text-amber-300">N/D</span> ou <span className="font-mono text-amber-300">INDISPONÍVEL</span>.
          </p>
        </div>
        <button
          type="button"
          className="outline-button whitespace-nowrap shrink-0"
          onClick={() => void loadAllData(true)}
          disabled={refreshing}
        >
          <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          {refreshing ? "Atualizando" : "Atualizar cotações"}
        </button>
      </div>

      {/* Sub-navigation tabs (horizontal scroll on mobile/tablet) */}
      <div className="sim-subnav" role="tablist" aria-label="Seções do Simulador de Operações">
        {SIMULATOR_SECTIONS.map(({ id, Icon }) => {
          const badge =
            id === "Posições Abertas" && openPositions.length > 0
              ? openPositions.length
              : id === "Gestão de Risco" && activeAlerts.length > 0
                ? activeAlerts.length
                : null;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={section === id}
              className={`sim-tab ${section === id ? "active" : ""}`}
              onClick={() => setSection(id)}
            >
              <Icon size={15} />
              <span>{id}</span>
              {badge != null && <span className="sim-tab-count">{badge}</span>}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="sim-alert-box critical">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedbackBanner && (
        <div className={`sim-alert-box ${feedbackBanner.type === "ok" ? "ok" : "critical"}`}>
          {feedbackBanner.type === "ok" ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
          <span>{feedbackBanner.text}</span>
        </div>
      )}

      {/* Monitor-as-Real-Buy Confirmation Drawer / Panel (1 or multiple options) */}
      {(monitorPanelOpen || monitoredItemsList.length > 0) && (
        <section className="panel p-4 border border-teal-500/40 bg-[#08202c]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <span className="eyebrow text-teal-300">
                MONITORAMENTO EM MODO COMPRA REALISTA (PAPER TRADING)
              </span>
              <h3 className="text-sm font-semibold text-slate-100 mt-0.5">
                {monitoredItemsList.length} opção(ões) pronta(s) para gravar como compra simulada e acompanhar P&amp;L ao vivo
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {!monitorPanelOpen && (
                <button
                  type="button"
                  className="sim-primary-btn"
                  onClick={() => setMonitorPanelOpen(true)}
                >
                  <Eye size={14} /> Configurar &amp; Gravar ({monitoredItemsList.length})
                </button>
              )}
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  setSelectedForMonitor({});
                  setMonitorPanelOpen(false);
                  setMonitorConfirmed(false);
                }}
              >
                Limpar seleção
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mb-3">
            {monitoredItemsList.map(opt => (
              <span
                key={opt.symbol}
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded border border-[#24515e] bg-[#0c2936] text-xs font-mono text-slate-100"
              >
                <span className={opt.optionType === "CALL" ? "text-emerald-300" : "text-rose-300"}>
                  {opt.optionType}
                </span>
                <strong>{opt.symbol}</strong>
                <span className="text-slate-400">
                  {opt.underlyingSymbol} ({opt.sector ?? "B3"}) · {fmtBRL(opt.ask ?? opt.last ?? opt.mid)}
                </span>
                <button
                  type="button"
                  className="text-slate-400 hover:text-rose-300 bg-transparent border-0 p-0 ml-1"
                  onClick={() => toggleSelectForMonitor(opt)}
                  aria-label={`Remover ${opt.symbol}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          {monitorPanelOpen && (
            <div className="space-y-3 pt-2 border-t border-[#183846]">
              <div className="sim-form-grid">
                <label className="sim-field">
                  <span>Quantidade por opção (lote)</span>
                  <input
                    type="number"
                    min={1}
                    step={100}
                    className="select-field"
                    value={monitorQty}
                    onChange={e => setMonitorQty(e.target.value)}
                  />
                </label>
                <label className="sim-field">
                  <span>Stop automático (% queda)</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    className="select-field"
                    value={monitorStopPct}
                    onChange={e => setMonitorStopPct(e.target.value)}
                    placeholder="Ex.: 30"
                  />
                </label>
                <label className="sim-field">
                  <span>Alvo automático (% alta)</span>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    className="select-field"
                    value={monitorTargetPct}
                    onChange={e => setMonitorTargetPct(e.target.value)}
                    placeholder="Ex.: 50"
                  />
                </label>
                <label className="sim-field">
                  <span>Slippage estimado (%)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    className="select-field"
                    value={monitorSlippage}
                    onChange={e => setMonitorSlippage(e.target.value)}
                  />
                </label>
                <label className="sim-field">
                  <span>Corretagem estimada (R$)</span>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    className="select-field"
                    value={monitorBrokerage}
                    onChange={e => setMonitorBrokerage(e.target.value)}
                  />
                </label>
                <div className="sim-field">
                  <span>Investimento bruto estimado</span>
                  <div className="select-field font-mono text-teal-300 flex items-center">
                    {fmtBRL(
                      monitoredItemsList.reduce(
                        (acc, o) => acc + (o.ask ?? o.last ?? o.mid ?? 0) * Math.max(1, Math.floor(Number(monitorQty) || 100)),
                        0
                      )
                    )}
                  </div>
                </div>
              </div>

              <label className="sim-confirm-box">
                <input
                  type="checkbox"
                  checked={monitorConfirmed}
                  onChange={e => setMonitorConfirmed(e.target.checked)}
                />
                <span>
                  <strong>Confirmação obrigatória:</strong> Esta operação será registrada somente como <strong>SIMULAÇÃO</strong> (gravando a compra com taxas B3 e slippage para acompanhamento realista). Nenhuma ordem será enviada à corretora.
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="sim-primary-btn"
                  disabled={!monitorConfirmed || monitorBusy || monitoredItemsList.length === 0}
                  onClick={() => void handleConfirmMonitorAsBuy()}
                >
                  <CheckCircle2 size={15} />
                  {monitorBusy
                    ? "Gravando monitoramento..."
                    : `Gravar compra simulada (${monitoredItemsList.length} ${monitoredItemsList.length === 1 ? "opção" : "opções"})`}
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => setMonitorPanelOpen(false)}
                >
                  Minimizar
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          1. VISÃO GERAL
         ===================================================================== */}
      {section === "Visão Geral" && (
        <>
          {/* Cross-sector Most Favorable Option Radar */}
          <section className="panel options-panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow text-teal-300">
                  <Sparkles size={12} className="inline mr-1" />
                  SUGESTÃO QUANTITATIVA MULTI-SETOR · INDEPENDENTE DO SETOR ({mostTraded?.underlyingsQueried.length ?? 0} ATIVOS ANALISADOS)
                </span>
                <h2>Opção mais favorável agora (ranking transparente 0–100)</h2>
              </div>
              <div className="panel-tools">
                <div className="segmented">
                  {(["ALL", "CALL", "PUT"] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      className={favTypeFilter === t ? "selected" : ""}
                      onClick={() => setFavTypeFilter(t)}
                    >
                      {t === "ALL" ? "Todas" : `Melhor ${t}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {loading && favorableSuggestions.length === 0 ? (
              <div className="empty-cell">Analisando opções de todos os setores (Petróleo, Mineração, Bancos, Energia, Saneamento, ETFs, Indústria)...</div>
            ) : favorableSuggestions.length === 0 ? (
              <div className="empty-cell">
                Nenhuma opção elegível encontrada com preço observado, liquidez mínima e DTE ≥ 7 dias no momento.
              </div>
            ) : (
              <div className="p-4 space-y-4">
                {(() => {
                  const top = favorableSuggestions[0];
                  const o = top.option;
                  const ev = top.evaluation;
                  const isChecked = Boolean(selectedForMonitor[o.symbol]);
                  return (
                    <div className="border border-teal-500/40 rounded-lg bg-[#081f2b] p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="pill pill-cyan">TOP #1 MULTI-SETOR</span>
                            <span className={`option-type ${o.optionType === "CALL" ? "call" : "put"}`}>
                              {o.optionType}
                            </span>
                            <strong className="font-mono text-lg text-slate-100">{o.symbol}</strong>
                            <span className="font-mono text-xs text-slate-300">
                              {o.underlyingSymbol} · Setor: <strong className="text-teal-300">{o.sector ?? "B3"}</strong>
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 m-0 mt-1">
                            Strike {fmtBRL(o.strike)} ({fmtSignedPct(o.distancePercent)} do spot {fmtBRL(o.spotPrice)}) · Venc. {fmtDateShort(o.expirationDate)} ({o.dte}d) · Fonte {o.source} ({o.dataStatus})
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="px-3 py-1.5 rounded bg-[#0e3640] border border-teal-500/40 text-right">
                            <div className="text-[10px] font-mono text-slate-400">SCORE FAVORABILIDADE</div>
                            <div className="font-mono text-base font-semibold text-teal-300">
                              {ev.score}/100 · {ev.tier}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="sim-primary-btn"
                            onClick={() => startMonitorSingleOption(o)}
                          >
                            <Eye size={15} /> {isChecked ? "Selecionada · Gravar Compra" : "Monitorar como Compra"}
                          </button>
                          <button
                            type="button"
                            className="outline-button"
                            onClick={() => openSimulateForOption(o, "COMPRA")}
                          >
                            Boleta completa
                          </button>
                        </div>
                      </div>

                      <div className="sim-pos-metrics">
                        <div>
                          <span>Último Prêmio</span>
                          <strong className="tabular-nums">{fmtBRL(o.last)}</strong>
                          <small>Bid/Ask: {o.bid != null ? fmtBRL(o.bid) : "N/D"} / {o.ask != null ? fmtBRL(o.ask) : "N/D"}</small>
                        </div>
                        <div>
                          <span>Vol. Fin. (Obs.)</span>
                          <strong className="tabular-nums">{o.financialVolume != null ? fmtBRL(o.financialVolume, 0) : "N/D"}</strong>
                          <small>{o.tradesCount ?? "N/D"} negócios</small>
                        </div>
                        <div>
                          <span>Delta / Gamma</span>
                          <strong className="tabular-nums">{fmtNum(o.greeks.delta, "", 3)}</strong>
                          <small>Γ {fmtNum(o.greeks.gamma, "", 4)}</small>
                        </div>
                        <div>
                          <span>Theta / IV vs HV20</span>
                          <strong className="tabular-nums">{fmtNum(o.greeks.thetaCalendar, "", 4)}/d</strong>
                          <small>IV {fmtNum(o.greeks.impliedVolatility, "%", 1)} · HV {fmtNum(o.greeks.historicalVolatility, "%", 1)}</small>
                        </div>
                        <div>
                          <span>Decomposição Score</span>
                          <strong className="tabular-nums">Liq {ev.breakdown.liquidityPoints}/35 · Δ {ev.breakdown.deltaEfficiencyPoints}/25</strong>
                          <small>DTE {ev.breakdown.dteWindowPoints}/20 · Vol/Θ {ev.breakdown.volatilityThetaPoints}/15</small>
                        </div>
                        <div>
                          <span>Liquidez B3</span>
                          <strong className="tabular-nums">{o.liquidityScore}/100</strong>
                          <small>{o.liquidityTier}</small>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                        <div className="bg-[#091a24] border border-[#173644] rounded p-2.5">
                          <strong className="text-emerald-300 block mb-1">Por que está no topo agora:</strong>
                          <ul className="m-0 pl-4 space-y-0.5 text-slate-300">
                            {ev.highlights.map((h, i) => (
                              <li key={i}>{h}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="bg-[#091a24] border border-[#3d311f] rounded p-2.5">
                          <strong className="text-amber-300 block mb-1">Riscos e limitações observadas:</strong>
                          <ul className="m-0 pl-4 space-y-0.5 text-slate-300">
                            {ev.risks.length > 0 ? (
                              ev.risks.map((r, i) => <li key={i}>{r}</li>)
                            ) : (
                              <li>Sem alertas adicionais nos critérios observados.</li>
                            )}
                          </ul>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {favorableSuggestions.length > 1 && (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Sel.</th>
                          <th>#</th>
                          <th>Opção / Setor</th>
                          <th>Tipo</th>
                          <th>Strike / DTE</th>
                          <th>Último</th>
                          <th>Vol. Fin. (Obs.)</th>
                          <th>Δ / IV</th>
                          <th>Score</th>
                          <th>Ação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {favorableSuggestions.map(item => {
                          const opt = item.option;
                          const checked = Boolean(selectedForMonitor[opt.symbol]);
                          return (
                            <tr key={`fav-${opt.symbol}`}>
                              <td>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSelectForMonitor(opt)}
                                  aria-label={`Selecionar ${opt.symbol} para monitorar`}
                                />
                              </td>
                              <td className="mono font-semibold text-teal-300">#{item.rank}</td>
                              <td>
                                <div className="asset">
                                  <b>{opt.symbol}</b>
                                  <span>{opt.underlyingSymbol} · {opt.sector ?? "B3"}</span>
                                </div>
                              </td>
                              <td>
                                <span className={`option-type ${opt.optionType === "CALL" ? "call" : "put"}`}>
                                  {opt.optionType}
                                </span>
                              </td>
                              <td className="mono tabular-nums">
                                {fmtBRL(opt.strike)}
                                <small>{opt.dte ?? "N/D"}d</small>
                              </td>
                              <td className="mono tabular-nums font-medium text-slate-100">{fmtBRL(opt.last)}</td>
                              <td className="mono tabular-nums">
                                {opt.financialVolume != null ? fmtBRL(opt.financialVolume, 0) : "N/D"}
                                <small>{opt.tradesCount ?? "N/D"} neg.</small>
                              </td>
                              <td className="mono tabular-nums">
                                Δ {fmtNum(opt.greeks.delta, "", 2)}
                                <small>IV {fmtNum(opt.greeks.impliedVolatility, "%", 1)}</small>
                              </td>
                              <td className="mono tabular-nums">
                                <StatusLabel text={`${item.evaluation.score}/100`} tone={item.evaluation.score >= 70 ? "up" : "cyan"} />
                                <small>{item.evaluation.tier}</small>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="sim-action-btn"
                                  onClick={() => startMonitorSingleOption(opt)}
                                >
                                  <Eye size={13} /> Monitorar (Compra)
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="text-[11px] text-slate-400">
                  <strong className="text-amber-300">Nota educacional:</strong> {FAVORABILITY_DISCLAIMER}
                </div>
              </div>
            )}
          </section>

          <section className="kpi-grid">
            <div className="kpi-card">
              <span>Patrimônio simulado (Conservador)</span>
              <strong className="tabular-nums">{fmtBRL(risk?.equityConservative ?? 100_000)}</strong>
              <small>
                Capital inicial {fmtBRL(risk?.initialCapital ?? 100_000)} · Caixa {fmtBRL(risk?.cashBalance ?? 100_000)}
              </small>
            </div>
            <div className="kpi-card">
              <span>P&L Líquido Total (Real. + Aberto)</span>
              <strong className={`tabular-nums ${(risk?.totalNetPnl ?? 0) >= 0 ? "text-up" : "text-down"}`}>
                {fmtSignedBRL(risk?.totalNetPnl ?? 0)}
              </strong>
              <small>
                Realizado {fmtSignedBRL(risk?.realizedPnl ?? 0)} · Não real. {fmtSignedBRL(risk?.unrealizedPnlConservative ?? 0)}
              </small>
            </div>
            <div className="kpi-card">
              <span>Comparativo Bid / Mid / Last (Aberto)</span>
              <strong className="tabular-nums text-sm leading-tight mt-2">
                Last: {fmtSignedBRL(risk?.unrealizedPnlByLast ?? 0)}
              </strong>
              <small className="amber">
                Bid: {fmtSignedBRL(risk?.unrealizedPnlByBid ?? 0)} · Mid: {fmtSignedBRL(risk?.unrealizedPnlByMid ?? 0)}
              </small>
            </div>
            <div className="kpi-card">
              <span>Exposição & Alertas Ativos</span>
              <strong className="tabular-nums">
                {fmtNum(risk?.exposurePercentOfCapital ?? 0, "%", 1)} ({openPositions.length} ab.)
              </strong>
              <small className={activeAlerts.length > 0 ? "red" : ""}>
                {activeAlerts.length > 0
                  ? `${activeAlerts.length} alerta(s) de risco/dados`
                  : "Dentro dos limites configurados"}
              </small>
            </div>
          </section>

          {mostTraded?.limitationNotice && (
            <div className="sim-alert-box warn">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{mostTraded.limitationNotice}</span>
            </div>
          )}

          {performance && <EquityAndDrawdownCharts history={performance.equityHistory} />}

          {performance && (
            <PnlBreakdownCharts
              pnlByOperation={performance.pnlByOperation}
              pnlByAsset={performance.pnlByAsset}
              pnlByType={performance.pnlByType}
            />
          )}

          {mostTraded && <MostTradedVolumeChart options={mostTraded.options} />}
        </>
      )}

      {/* =====================================================================
          2. OPÇÕES MAIS NEGOCIADAS
         ===================================================================== */}
      {section === "Opções Mais Negociadas" && (
        <section className="panel options-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">
                OPÇÕES MAIS NEGOCIADAS DA B3 · RANKING TRANSPARENTE DE LIQUIDEZ (0–100)
              </span>
              <h2>
                {filteredMostTraded.length} contratos exibidos · Fonte: {mostTraded?.sourceSummary ?? "Carregando..."}
              </h2>
            </div>
            <div className="panel-tools">
              <button
                type="button"
                className="outline-button"
                onClick={() =>
                  downloadCsv(
                    `opcoes_mais_negociadas_${new Date().toISOString().slice(0, 10)}.csv`,
                    [
                      "Ticker", "Ativo", "Tipo", "Strike", "Vencimento", "DTE", "Ultimo", "Bid", "Ask", "Mid",
                      "Spread %", "Vol. Financeiro", "Status Vol.", "Negocios", "Open Interest", "Status OI",
                      "Delta", "Gamma", "Theta Cal.", "Vega", "IV %", "Score Liquidez", "Tier Liquidez", "Status Dado", "Atualizado Em",
                    ],
                    filteredMostTraded.map(o => [
                      o.symbol, o.underlyingSymbol, o.optionType, o.strike ?? "N/D", o.expirationDate, o.dte ?? "N/D",
                      o.last ?? "N/D", o.bid ?? "N/D", o.ask ?? "N/D", o.mid ?? "N/D", o.spreadPercent ?? "N/D",
                      o.financialVolume ?? "N/D", o.financialVolumeStatus, o.tradesCount ?? "N/D",
                      o.openInterest ?? "N/D", o.openInterestStatus, o.greeks.delta ?? "N/D", o.greeks.gamma ?? "N/D",
                      o.greeks.thetaCalendar ?? "N/D", o.greeks.vega ?? "N/D", o.greeks.impliedVolatility ?? "N/D",
                      o.liquidityScore, o.liquidityTier, o.dataStatus, o.timestamp ?? "N/D",
                    ])
                  )
                }
              >
                <Download size={14} /> CSV
              </button>
            </div>
          </div>

          <div className="options-controls">
            <div className="action-group">
              <div className="search-box">
                <Search size={14} />
                <input
                  placeholder="Ticker, ativo ou strike"
                  value={mtSearch}
                  onChange={e => setMtSearch(e.target.value)}
                />
              </div>

              <select
                className="select-field"
                value={mtUnderlying}
                onChange={e => setMtUnderlying(e.target.value)}
                aria-label="Filtrar por ativo-objeto"
              >
                {underlyingsList.map(u => (
                  <option key={u} value={u}>
                    {u === "Todos" ? "Todos os ativos" : u}
                  </option>
                ))}
              </select>

              <div className="segmented">
                {(["Todos", "CALL", "PUT"] as const).map(t => (
                  <button
                    key={t}
                    type="button"
                    className={mtType === t ? "selected" : ""}
                    onClick={() => setMtType(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <select
                className="select-field"
                value={mtSort}
                onChange={e => setMtSort(e.target.value as typeof mtSort)}
                aria-label="Ordenar opções"
              >
                <option value="opportunityScore">Ordenar: Mais favorável (Multi-Setor)</option>
                <option value="financialVolume">Ordenar: Volume financeiro</option>
                <option value="tradesCount">Ordenar: Nº de negócios</option>
                <option value="liquidityScore">Ordenar: Score liquidez</option>
                <option value="openInterest">Ordenar: Open interest</option>
                <option value="spreadPercent">Ordenar: Menor spread</option>
                <option value="dte">Ordenar: Menor DTE</option>
                <option value="strike">Ordenar: Strike</option>
                <option value="distancePercent">Ordenar: Distância ATM</option>
                <option value="delta">Ordenar: Maior |Delta|</option>
                <option value="iv">Ordenar: Maior IV</option>
              </select>

              <select
                className="select-field"
                value={mtQuality}
                onChange={e => setMtQuality(e.target.value as typeof mtQuality)}
                aria-label="Filtrar por qualidade do dado"
              >
                <option value="Todos">Qualidade: Todas</option>
                <option value="ATRASADO">Atrasado (observado)</option>
                <option value="STALE">Stale</option>
                <option value="INDISPONIVEL">Indisponível</option>
              </select>

              <input
                type="number"
                className="select-field w-24"
                placeholder="DTE máx."
                value={mtMaxDte}
                onChange={e => setMtMaxDte(e.target.value)}
                min={1}
                aria-label="DTE máximo"
              />

              <select
                className="select-field"
                value={mtMinLiquidity}
                onChange={e => setMtMinLiquidity(Number(e.target.value))}
                aria-label="Score mínimo de liquidez"
              >
                <option value={0}>Liquidez: Todas</option>
                <option value={40}>Score ≥ 40 (Atenção+)</option>
                <option value={60}>Score ≥ 60 (Aceitável+)</option>
                <option value={80}>Score ≥ 80 (Alta)</option>
              </select>
            </div>
          </div>

          <div className="px-4 py-2.5 border-b border-[#17313e] bg-[#081722] text-[11px] text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
            <span>{LIQUIDITY_NOT_PROFIT_NOTE}</span>
            <span>·</span>
            <span>Volume financeiro & Negócios: <strong className="text-teal-300">OBSERVADOS</strong></span>
            <span>·</span>
            <span>Bid / Ask / Open Interest: <strong className="text-amber-300">INDISPONÍVEIS nesta fonte pública (N/D)</strong></span>
            <span>·</span>
            <span>Gregas BSM: <strong className="text-slate-200">CALCULADAS</strong></span>
          </div>

          {/* Desktop Table */}
          <div className="table-wrap sim-desktop-only">
            <table>
              <thead>
                <tr>
                  <th>Sel.</th>
                  <th>Opção / Setor</th>
                  <th>Tipo</th>
                  <th>Strike / Dist.</th>
                  <th>Venc. / DTE</th>
                  <th>Último</th>
                  <th>Bid / Ask / Mid</th>
                  <th>Spread</th>
                  <th>Vol. Fin. (Obs.)</th>
                  <th>Negócios</th>
                  <th>Open Int.</th>
                  <th>Delta / Gamma</th>
                  <th>Theta / Vega</th>
                  <th>IV (Calc.)</th>
                  <th>Liquidez / Favor.</th>
                  <th>Status / Hora</th>
                  <th>Monitorar / Simular</th>
                </tr>
              </thead>
              <tbody>
                {loading && filteredMostTraded.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="empty-cell">Carregando opções mais negociadas da B3...</td>
                  </tr>
                ) : filteredMostTraded.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="empty-cell">Nenhuma opção encontrada para os filtros selecionados.</td>
                  </tr>
                ) : (
                  filteredMostTraded.slice(0, 80).map(opt => {
                    const checked = Boolean(selectedForMonitor[opt.symbol]);
                    return (
                      <tr key={`${opt.symbol}-${opt.expirationDate}`} className={checked ? "selected-row" : ""}>
                        <td>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectForMonitor(opt)}
                            aria-label={`Selecionar ${opt.symbol} para monitorar`}
                          />
                        </td>
                        <td>
                          <div className="asset">
                            <b>{opt.symbol}</b>
                            <span>{opt.underlyingSymbol} · {opt.sector ?? "B3"} · {opt.moneyness ?? "N/D"}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`option-type ${opt.optionType === "CALL" ? "call" : "put"}`}>
                            {opt.optionType}
                          </span>
                        </td>
                        <td className="mono tabular-nums">
                          {fmtBRL(opt.strike)}
                          <small>{fmtSignedPct(opt.distancePercent)}</small>
                        </td>
                        <td className="mono tabular-nums">
                          {fmtDateShort(opt.expirationDate)}
                          <small className={opt.dte != null && opt.dte < 7 ? "text-down" : ""}>
                            {opt.dte != null ? `${opt.dte}d` : "N/D"}
                          </small>
                        </td>
                        <td className="mono tabular-nums font-medium text-slate-100">{fmtBRL(opt.last)}</td>
                        <td className="mono tabular-nums">
                          {opt.bid != null ? fmtBRL(opt.bid) : "N/D"} / {opt.ask != null ? fmtBRL(opt.ask) : "N/D"}
                          <small>Mid: {opt.mid != null ? fmtBRL(opt.mid) : "N/D"}</small>
                        </td>
                        <td className="mono tabular-nums">
                          {opt.spreadPercent != null ? fmtNum(opt.spreadPercent, "%", 1) : "N/D"}
                          <small>{opt.spreadValue != null ? fmtBRL(opt.spreadValue) : "Indisp."}</small>
                        </td>
                        <td className="mono tabular-nums">
                          {opt.financialVolume != null ? fmtBRL(opt.financialVolume, 0) : "N/D"}
                          <small>{opt.financialVolumeStatus}</small>
                        </td>
                        <td className="mono tabular-nums">
                          {opt.tradesCount != null ? opt.tradesCount.toLocaleString("pt-BR") : "N/D"}
                          <small>{opt.tradesCountStatus}</small>
                        </td>
                        <td className="mono tabular-nums">
                          {opt.openInterest != null ? opt.openInterest.toLocaleString("pt-BR") : "N/D"}
                          <small>{opt.openInterestStatus}</small>
                        </td>
                        <td className="mono tabular-nums">
                          Δ {fmtNum(opt.greeks.delta, "", 3)}
                          <small>Γ {fmtNum(opt.greeks.gamma, "", 4)}</small>
                        </td>
                        <td className="mono tabular-nums">
                          Θ {fmtNum(opt.greeks.thetaCalendar, "", 4)}
                          <small>ν {fmtNum(opt.greeks.vega, "", 3)}</small>
                        </td>
                        <td className="mono tabular-nums">
                          {opt.greeks.impliedVolatility != null ? fmtNum(opt.greeks.impliedVolatility, "%", 1) : "N/D"}
                          <small>{opt.greeks.quality.impliedVolatility}</small>
                        </td>
                        <td className="mono tabular-nums" title={`Vol:${opt.liquidityBreakdown.financialVolumeScore}/30 · Neg:${opt.liquidityBreakdown.tradesCountScore}/25 · OI:${opt.liquidityBreakdown.openInterestScore}/15 · Book:${opt.liquidityBreakdown.bidAskScore}/15 · Spread:${opt.liquidityBreakdown.spreadScore}/10 · Fresh:${opt.liquidityBreakdown.freshnessScore}/5`}>
                          <StatusLabel text={`Liq ${opt.liquidityScore}`} tone={liquidityTone(opt.liquidityScore)} />
                          <small>Fav: {opt.opportunityScore != null ? `${opt.opportunityScore}/100` : "N/D"}</small>
                        </td>
                        <td className="mono">
                          <StatusLabel text={opt.dataStatus} tone={statusTone(opt.dataStatus)} />
                          <small>{fmtDate(opt.timestamp)}</small>
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              className="sim-action-btn"
                              onClick={() => startMonitorSingleOption(opt)}
                              title="Gravar como compra simulada realista e acompanhar P&L"
                            >
                              <Eye size={13} /> Monitorar
                            </button>
                            <button
                              type="button"
                              className="outline-button py-1 px-2 text-[11px]"
                              onClick={() => openSimulateForOption(opt, "COMPRA")}
                            >
                              Boleta
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="sim-mobile-only sim-card-list">
            {loading && filteredMostTraded.length === 0 ? (
              <div className="empty-cell">Carregando opções mais negociadas...</div>
            ) : (
              filteredMostTraded.slice(0, 40).map(opt => {
                const checked = Boolean(selectedForMonitor[opt.symbol]);
                return (
                  <article key={`m-${opt.symbol}-${opt.expirationDate}`} className="sim-mobile-card">
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-1 w-4 h-4 accent-teal-400"
                          checked={checked}
                          onChange={() => toggleSelectForMonitor(opt)}
                        />
                        <div>
                          <strong className="font-mono text-sm text-slate-100">{opt.symbol}</strong>
                          <div className="text-[11px] text-slate-400">
                            {opt.underlyingSymbol} ({opt.sector ?? "B3"}) · {opt.optionType} · Strike {fmtBRL(opt.strike)} · {opt.dte ?? "N/D"}d
                          </div>
                        </div>
                      </label>
                      <StatusLabel text={opt.dataStatus} tone={statusTone(opt.dataStatus)} />
                    </div>
                    <div className="sim-mobile-metrics">
                      <div><span>Último</span><strong className="tabular-nums">{fmtBRL(opt.last)}</strong></div>
                      <div><span>Favorab.</span><strong className="tabular-nums text-teal-300">{opt.opportunityScore != null ? `${opt.opportunityScore}/100` : "N/D"}</strong></div>
                      <div><span>Vol. Fin. (Obs.)</span><strong className="tabular-nums">{opt.financialVolume != null ? fmtBRL(opt.financialVolume, 0) : "N/D"}</strong></div>
                      <div><span>Negócios / OI</span><strong className="tabular-nums">{opt.tradesCount ?? "N/D"} / N/D</strong></div>
                      <div><span>Liquidez</span><strong className="tabular-nums">{opt.liquidityScore}/100</strong></div>
                      <div><span>Δ / Θ / IV</span><strong className="tabular-nums">{fmtNum(opt.greeks.delta, "", 2)} / {fmtNum(opt.greeks.thetaCalendar, "", 3)} / {fmtNum(opt.greeks.impliedVolatility, "%", 1)}</strong></div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2.5">
                      <button
                        type="button"
                        className="sim-primary-btn min-h-[44px] text-xs"
                        onClick={() => startMonitorSingleOption(opt)}
                      >
                        <Eye size={14} /> Monitorar (Compra)
                      </button>
                      <button
                        type="button"
                        className="sim-action-btn min-h-[44px] justify-center"
                        onClick={() => openSimulateForOption(opt, "COMPRA")}
                      >
                        Boleta completa
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* =====================================================================
          3. CRIAR SIMULAÇÃO
         ===================================================================== */}
      {section === "Criar Simulação" && (
        <div className="module-grid">
          <form className="panel p-5 space-y-4" onSubmit={handleSubmitOrder}>
            <div>
              <span className="eyebrow">BOLETA DE PAPER TRADING · COMPRA, VENDA E AJUSTE DE POSIÇÃO</span>
              <h2 className="text-base font-semibold text-slate-100 mt-1">
                {formActionType === "AJUSTAR" ? `Ajustar preço médio — ${formSymbol}` : "Registrar operação simulada"}
              </h2>
            </div>

            {formSide === "VENDA" && (
              <div className="sim-alert-box critical">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <span>
                  <strong>AVISO DE RISCO — VENDA DE OPÇÃO EM SIMULAÇÃO:</strong> A venda descoberta de CALL possui risco teoricamente ilimitado e a venda de PUT exige margem equivalente ao strike. Informe obrigatoriamente uma margem de segurança (R$) abaixo.
                </span>
              </div>
            )}

            <div className="sim-form-grid">
              <label className="sim-field">
                <span>Ticker da opção</span>
                <input
                  value={formSymbol}
                  onChange={e => setFormSymbol(e.target.value.toUpperCase())}
                  placeholder="Ex.: VALEA562"
                  required
                />
              </label>

              <label className="sim-field">
                <span>Ativo-objeto (B3)</span>
                <input
                  value={formUnderlying}
                  onChange={e => setFormUnderlying(e.target.value.toUpperCase())}
                  placeholder="Ex.: VALE3"
                  required
                />
              </label>

              <label className="sim-field">
                <span>Tipo da opção</span>
                <select value={formOptionType} onChange={e => setFormOptionType(e.target.value as OptionType)}>
                  <option value="CALL">CALL (Opção de Compra)</option>
                  <option value="PUT">PUT (Opção de Venda)</option>
                </select>
              </label>

              <label className="sim-field">
                <span>Operação</span>
                <select value={formSide} onChange={e => setFormSide(e.target.value as TradeSide)}>
                  <option value="COMPRA">COMPRA (Long)</option>
                  <option value="VENDA">VENDA (Short — requer margem)</option>
                </select>
              </label>

              <label className="sim-field">
                <span>Strike (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  value={formStrike}
                  onChange={e => setFormStrike(e.target.value)}
                  required
                />
              </label>

              <label className="sim-field">
                <span>Vencimento</span>
                <input
                  type="date"
                  value={formExpiry}
                  onChange={e => setFormExpiry(e.target.value)}
                  required
                />
              </label>

              <label className="sim-field">
                <span>Quantidade (múltiplos lotes)</span>
                <input
                  type="number"
                  min={1}
                  step={100}
                  value={formQuantity}
                  onChange={e => setFormQuantity(e.target.value)}
                  required
                />
              </label>

              <label className="sim-field">
                <span>Fonte do preço</span>
                <select
                  value={formPriceSource}
                  onChange={e => handlePriceSourceSelect(e.target.value as PriceSourceType)}
                >
                  <option value="LAST">Last (Último negócio observado)</option>
                  <option value="BID">Bid (Compra no book)</option>
                  <option value="ASK">Ask (Venda no book)</option>
                  <option value="MID">Mid (Ponto médio Bid/Ask)</option>
                  <option value="MANUAL">Preço manual (estudo)</option>
                </select>
              </label>

              <label className="sim-field">
                <span>Preço da opção (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={formPrice}
                  onChange={e => setFormPrice(e.target.value)}
                  required
                />
              </label>

              <label className="sim-field">
                <span>Corretagem estimada (R$)</span>
                <input
                  type="number"
                  step="0.50"
                  min="0"
                  value={formBrokerage}
                  onChange={e => setFormBrokerage(e.target.value)}
                />
              </label>

              <label className="sim-field">
                <span>Slippage estimado (%)</span>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="50"
                  value={formSlippage}
                  onChange={e => setFormSlippage(e.target.value)}
                />
              </label>

              <label className="sim-field">
                <span>Stop técnico (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Opcional"
                  value={formStop}
                  onChange={e => setFormStop(e.target.value)}
                />
              </label>

              <label className="sim-field">
                <span>Alvo de preço (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="Opcional"
                  value={formTarget}
                  onChange={e => setFormTarget(e.target.value)}
                />
              </label>

              <label className="sim-field">
                <span>Perda máxima aceita (R$)</span>
                <input
                  type="number"
                  step="10"
                  min="1"
                  placeholder="Ex.: 500"
                  value={formMaxLoss}
                  onChange={e => setFormMaxLoss(e.target.value)}
                />
              </label>

              <label className="sim-field">
                <span>Prazo planejado (dias)</span>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={formHorizon}
                  onChange={e => setFormHorizon(e.target.value)}
                />
              </label>

              {formSide === "VENDA" && (
                <label className="sim-field">
                  <span>Margem de segurança (R$) *</span>
                  <input
                    type="number"
                    step="100"
                    min="1"
                    placeholder="Obrigatório para VENDA"
                    value={formSafetyMargin}
                    onChange={e => setFormSafetyMargin(e.target.value)}
                    required
                  />
                </label>
              )}
            </div>

            <label className="sim-field">
              <span>Tese / Observação educacional da operação</span>
              <textarea
                rows={2}
                value={formThesis}
                onChange={e => setFormThesis(e.target.value)}
                placeholder="Descreva o cenário técnico/volatilidade, motivo da entrada e critério de saída..."
              />
            </label>

            {/* Pre-trade guardrails */}
            {preTradeGuardrails.length > 0 && (
              <div className="space-y-2">
                {preTradeGuardrails.map(g => (
                  <div key={g.code} className={`sim-alert-box ${g.severity === "block" ? "critical" : "warn"}`}>
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    <span>{g.message}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Mandatory Paper Trading Confirmation */}
            <label className="sim-confirm-box">
              <input
                type="checkbox"
                checked={formConfirmed}
                onChange={e => setFormConfirmed(e.target.checked)}
              />
              <span>
                <strong>Esta operação será registrada somente como SIMULAÇÃO. Nenhuma ordem será enviada à corretora.</strong>
              </span>
            </label>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={submitting || !formConfirmed}
                className="sim-primary-btn min-h-[44px]"
              >
                {submitting ? "Registrando..." : `Registrar ${formSide} Simulada (${formSymbol || "Opção"})`}
              </button>
              <button
                type="button"
                className="outline-button min-h-[44px]"
                onClick={() => setSection("Opções Mais Negociadas")}
              >
                Escolher outra opção
              </button>
            </div>
          </form>

          {/* Right column: Real-time Cost & Greeks Preview */}
          <div className="space-y-4">
            <div className="panel p-4">
              <span className="eyebrow">CÁLCULO FINANCEIRO ESTIMADO</span>
              <h3 className="text-sm font-semibold text-slate-100 mt-1 mb-3">Custos B3, Slippage e Exposição</h3>
              {orderPreview ? (
                <dl className="sim-kv-list">
                  <div><dt>Valor bruto</dt><dd className="tabular-nums">{fmtBRL(orderPreview.grossValue)}</dd></div>
                  <div><dt>Corretagem estimada</dt><dd className="tabular-nums">{fmtBRL(orderPreview.brokerageFee)}</dd></div>
                  <div><dt>Emolumentos B3 (0,0695%)</dt><dd className="tabular-nums">{fmtBRL(orderPreview.exchangeEmoluments)}</dd></div>
                  <div><dt>Taxa liquidação (0,0275%)</dt><dd className="tabular-nums">{fmtBRL(orderPreview.settlementFees)}</dd></div>
                  <div><dt>Slippage estimado</dt><dd className="tabular-nums">{fmtBRL(orderPreview.slippageValue)}</dd></div>
                  <div><dt>Custos totais</dt><dd className="tabular-nums text-amber-300">{fmtBRL(orderPreview.totalCosts)}</dd></div>
                  <div><dt>Preço efetivo</dt><dd className="tabular-nums text-teal-300">{fmtBRL(orderPreview.effectiveExecutionPrice, 4)}</dd></div>
                  <div><dt>Investimento / Financeiro líquido</dt><dd className="tabular-nums font-semibold text-slate-100">{fmtBRL(orderPreview.netNotional)}</dd></div>
                  <div>
                    <dt>Break-even no vencimento</dt>
                    <dd className="tabular-nums">
                      {fmtBRL(
                        formOptionType === "CALL"
                          ? parsedStrike + orderPreview.effectiveExecutionPrice
                          : Math.max(0, parsedStrike - orderPreview.effectiveExecutionPrice)
                      )}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-xs text-slate-400">Informe quantidade e preço válidos para calcular custos e break-even.</p>
              )}
            </div>

            <div className="panel p-4">
              <span className="eyebrow">GREGAS & MODELO BLACK-SCHOLES-MERTON</span>
              <h3 className="text-sm font-semibold text-slate-100 mt-1 mb-3">
                {selectedQuote ? `${selectedQuote.symbol} · Qualidade: ${selectedQuote.greeks.quality.greeks}` : "Selecione uma opção"}
              </h3>
              {selectedQuote ? (
                <>
                  <dl className="sim-kv-list">
                    <div><dt>Delta (Δ)</dt><dd className="tabular-nums">{fmtNum(selectedQuote.greeks.delta, "", 4)}</dd></div>
                    <div><dt>Gamma (Γ)</dt><dd className="tabular-nums">{fmtNum(selectedQuote.greeks.gamma, "", 4)}</dd></div>
                    <div><dt>Theta calendário (/365)</dt><dd className="tabular-nums">{fmtNum(selectedQuote.greeks.thetaCalendar, "", 4)}</dd></div>
                    <div><dt>Theta por pregão (/252)</dt><dd className="tabular-nums">{fmtNum(selectedQuote.greeks.thetaTradingDay, "", 4)}</dd></div>
                    <div><dt>Vega (por +1% vol)</dt><dd className="tabular-nums">{fmtNum(selectedQuote.greeks.vega, "", 4)}</dd></div>
                    <div><dt>IV ({selectedQuote.greeks.quality.impliedVolatility})</dt><dd className="tabular-nums">{fmtNum(selectedQuote.greeks.impliedVolatility, "%", 2)}</dd></div>
                    <div><dt>HV 20d ({selectedQuote.greeks.quality.historicalVolatility})</dt><dd className="tabular-nums">{fmtNum(selectedQuote.greeks.historicalVolatility, "%", 2)}</dd></div>
                    <div><dt>Prob. Risk-Neutral ITM *</dt><dd className="tabular-nums">{fmtNum(selectedQuote.greeks.riskNeutralItmProb, "%", 2)}</dd></div>
                  </dl>
                  <p className="text-[11px] text-amber-300 mt-3 mb-0">{RISK_NEUTRAL_DISCLAIMER}</p>
                </>
              ) : (
                <p className="text-xs text-slate-400">Escolha uma opção na aba &ldquo;Opções Mais Negociadas&rdquo; para carregar gregas e cotações.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          4. POSIÇÕES ABERTAS
         ===================================================================== */}
      {section === "Posições Abertas" && (
        <section className="panel options-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">CARTEIRA DE PAPER TRADING · MARCAÇÃO BID / MID / LAST</span>
              <h2>Posições abertas ({openPositions.length})</h2>
            </div>
            <div className="panel-tools">
              <button type="button" className="sim-action-btn" onClick={() => setSection("Criar Simulação")}>
                + Nova simulação
              </button>
            </div>
          </div>

          {openPositions.length === 0 ? (
            <div className="empty-cell">
              Nenhuma posição aberta em simulação. Acesse <strong>Opções Mais Negociadas</strong> ou <strong>Criar Simulação</strong> para registrar sua primeira operação de paper trading.
            </div>
          ) : (
            <div className="p-4 space-y-4">
              {openPositions.map(pos => {
                const isClosing = closingPosId === pos.id;
                return (
                  <article key={pos.id} className="sim-position-card">
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#17313d]">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="font-mono text-base text-slate-100">{pos.symbol}</strong>
                          <span className={`option-type ${pos.optionType === "CALL" ? "call" : "put"}`}>{pos.optionType}</span>
                          <StatusLabel text={pos.side} tone={pos.side === "COMPRA" ? "cyan" : "down"} />
                          <span className="text-xs text-slate-400 font-mono">
                            {pos.underlyingSymbol} · Strike {fmtBRL(pos.strike)} · Venc. {fmtDateShort(pos.expirationDate)} ({pos.dte ?? "N/D"}d)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 m-0 mt-1">
                          Aberta em {fmtDate(pos.openedAt)} ({pos.durationHours}h) · Fonte: {pos.lastQuoteSource} · Status:{" "}
                          <StatusLabel text={pos.lastQuoteStatus} tone={statusTone(pos.lastQuoteStatus)} />
                          {pos.thesis ? ` · Tese: ${pos.thesis}` : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        <div className={`font-mono text-base font-semibold tabular-nums ${(pos.netPnl ?? 0) >= 0 ? "text-up" : "text-down"}`}>
                          {fmtSignedBRL(pos.netPnl)} ({fmtSignedPct(pos.pnlPercent)})
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          Base conservadora: {pos.conservativePriceBasis} ({fmtBRL(pos.conservativeExitPrice)})
                        </div>
                      </div>
                    </div>

                    <div className="sim-pos-metrics">
                      <div><span>Qtd. / PM Entrada</span><strong className="tabular-nums">{pos.quantity}x @ {fmtBRL(pos.averageEntryPrice, 4)}</strong></div>
                      <div><span>Capital Alocado</span><strong className="tabular-nums">{fmtBRL(pos.investedCapital)}</strong></div>
                      <div><span>Valor Atual</span><strong className="tabular-nums">{fmtBRL(pos.currentMarketValue)}</strong></div>
                      <div><span>Break-even</span><strong className="tabular-nums">{fmtBRL(pos.breakEven)}</strong></div>
                      <div><span>P&L pelo Bid</span><strong className="tabular-nums">{fmtSignedBRL(pos.pnlByBid)}</strong></div>
                      <div><span>P&L pelo Mid</span><strong className="tabular-nums">{fmtSignedBRL(pos.pnlByMid)}</strong></div>
                      <div><span>P&L pelo Last</span><strong className="tabular-nums">{fmtSignedBRL(pos.pnlByLast)}</strong></div>
                      <div><span>Theta diário / acum.</span><strong className="tabular-nums">{fmtSignedBRL(pos.dailyTheta)} / {fmtSignedBRL(pos.accumulatedTheta)}</strong></div>
                      <div><span>Dist. Stop / Alvo</span><strong className="tabular-nums">{fmtSignedPct(pos.distanceToStopPct)} / {fmtSignedPct(pos.distanceToTargetPct)}</strong></div>
                      <div><span>Perda máx. / R:R</span><strong className="tabular-nums">{pos.maxLoss != null ? fmtBRL(pos.maxLoss) : "Ilimitada"} / {pos.riskRewardRatio != null ? `${pos.riskRewardRatio}x` : "N/D"}</strong></div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-3 border-t border-[#17313d]">
                      <button
                        type="button"
                        className="outline-button min-h-[40px]"
                        onClick={() => openAdjustPosition(pos)}
                      >
                        Ajustar preço médio / + lote
                      </button>
                      <button
                        type="button"
                        className="sim-action-btn min-h-[40px]"
                        onClick={() => {
                          if (isClosing) {
                            setClosingPosId(null);
                          } else {
                            setClosingPosId(pos.id);
                            setCloseQty(String(pos.quantity));
                            const suggested = pos.conservativeExitPrice ?? pos.currentLast ?? pos.averageEntryPrice;
                            setClosePrice(suggested.toFixed(2));
                            setClosePriceSource(
                              pos.conservativePriceBasis === "BID"
                                ? "BID"
                                : pos.conservativePriceBasis === "ASK"
                                  ? "ASK"
                                  : pos.currentLast != null
                                    ? "LAST"
                                    : "MANUAL"
                            );
                          }
                        }}
                      >
                        {isClosing ? "Cancelar encerramento" : "Encerrar total ou parcial"}
                      </button>
                    </div>

                    {isClosing && (
                      <div className="mt-3 p-3 rounded border border-[#244c59] bg-[#081722] space-y-3">
                        <div className="text-xs text-teal-300 font-medium">
                          Encerramento em SIMULAÇÃO ({pos.symbol}) — informe quantidade parcial ou total ({pos.quantity} disponíveis)
                        </div>
                        <div className="sim-form-grid">
                          <label className="sim-field">
                            <span>Quantidade a encerrar</span>
                            <input
                              type="number"
                              min={1}
                              max={pos.quantity}
                              value={closeQty}
                              onChange={e => setCloseQty(e.target.value)}
                            />
                          </label>
                          <label className="sim-field">
                            <span>Preço de saída (R$)</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={closePrice}
                              onChange={e => setClosePrice(e.target.value)}
                            />
                          </label>
                          <label className="sim-field">
                            <span>Fonte do preço</span>
                            <select
                              value={closePriceSource}
                              onChange={e => setClosePriceSource(e.target.value as PriceSourceType)}
                            >
                              <option value="BID">Bid</option>
                              <option value="ASK">Ask</option>
                              <option value="MID">Mid</option>
                              <option value="LAST">Last</option>
                              <option value="MANUAL">Manual</option>
                            </select>
                          </label>
                          <label className="sim-field">
                            <span>Motivo do encerramento</span>
                            <input value={closeReason} onChange={e => setCloseReason(e.target.value)} />
                          </label>
                        </div>
                        <button
                          type="button"
                          disabled={closingBusy}
                          className="sim-primary-btn min-h-[42px]"
                          onClick={() => void handleClosePosition(pos)}
                        >
                          {closingBusy ? "Encerrando..." : "Confirmar encerramento (SIMULAÇÃO)"}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          5. ORDENS SIMULADAS
         ===================================================================== */}
      {section === "Ordens Simuladas" && (
        <section className="panel options-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">BLOTTER DE ORDENS · PAPER TRADING</span>
              <h2>Ordens simuladas registradas ({orders.length})</h2>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Data/Hora</th>
                  <th>Contrato</th>
                  <th>Ação / Lado</th>
                  <th>Qtd.</th>
                  <th>Preço Solic. / Efetivo</th>
                  <th>Fonte Preço</th>
                  <th>Custos + Slippage</th>
                  <th>Status Cotação</th>
                  <th>Modo</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="empty-cell">Nenhuma ordem simulada registrada ainda.</td>
                  </tr>
                ) : (
                  orders.map(ord => (
                    <tr key={ord.id}>
                      <td className="mono">{fmtDate(ord.simulatedAt)}</td>
                      <td>
                        <div className="asset">
                          <b>{ord.symbol}</b>
                          <span>{ord.underlyingSymbol} · {ord.optionType}</span>
                        </div>
                      </td>
                      <td className="mono">
                        <StatusLabel text={`${ord.actionType} · ${ord.side}`} tone={ord.side === "COMPRA" ? "cyan" : "down"} />
                      </td>
                      <td className="mono tabular-nums">{ord.quantity}</td>
                      <td className="mono tabular-nums">
                        {fmtBRL(ord.requestedPrice, 4)} / {fmtBRL(ord.effectivePrice, 4)}
                      </td>
                      <td className="mono">{ord.priceSource}</td>
                      <td className="mono tabular-nums">
                        {fmtBRL(ord.costs.totalCosts)}
                        <small>Slip: {fmtBRL(ord.costs.slippageValue)}</small>
                      </td>
                      <td className="mono">
                        <StatusLabel text={ord.quoteStatus} tone={statusTone(ord.quoteStatus)} />
                      </td>
                      <td className="mono text-teal-300">PAPER TRADING</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* =====================================================================
          6. HISTÓRICO
         ===================================================================== */}
      {section === "Histórico" && (
        <>
          {performance && (
            <PnlBreakdownCharts
              pnlByOperation={performance.pnlByOperation}
              pnlByAsset={performance.pnlByAsset}
              pnlByType={performance.pnlByType}
            />
          )}

          <section className="panel options-panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow">HISTÓRICO DE OPERAÇÕES ENCERRADAS E EXPIRADAS</span>
                <h2>
                  Operações finalizadas ({closedPositions.length}) · P&L Realizado: {fmtSignedBRL(risk?.realizedPnl ?? 0)}
                </h2>
              </div>
              <button
                type="button"
                className="outline-button"
                disabled={closedPositions.length === 0}
                onClick={() =>
                  downloadCsv(
                    `historico_paper_trading_${new Date().toISOString().slice(0, 10)}.csv`,
                    ["ID", "Contrato", "Ativo", "Tipo", "Lado", "Qtd Inicial", "PM Entrada", "Preço Saída", "P&L Realizado", "Status", "Abertura", "Encerramento", "Motivo"],
                    closedPositions.map(p => [
                      p.id, p.symbol, p.underlyingSymbol, p.optionType, p.side, p.initialQuantity,
                      p.averageEntryPrice, p.exitPrice ?? "N/D", p.realizedPnl, p.status, p.openedAt, p.closedAt ?? "N/D", p.closeReason ?? "",
                    ])
                  )
                }
              >
                <Download size={14} /> Exportar CSV
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Contrato</th>
                    <th>Tipo / Lado</th>
                    <th>Qtd. Inicial</th>
                    <th>PM Entrada</th>
                    <th>Saída</th>
                    <th>P&L Realizado</th>
                    <th>Status</th>
                    <th>Duração</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {closedPositions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="empty-cell">
                        Nenhuma operação encerrada ou expirada ainda. Encerre uma posição em &ldquo;Posições Abertas&rdquo; para compor o histórico.
                      </td>
                    </tr>
                  ) : (
                    closedPositions.map(p => (
                      <tr key={p.id}>
                        <td>
                          <div className="asset">
                            <b>{p.symbol}</b>
                            <span>{p.underlyingSymbol} · Venc. {fmtDateShort(p.expirationDate)}</span>
                          </div>
                        </td>
                        <td className="mono">{p.optionType} · {p.side}</td>
                        <td className="mono tabular-nums">{p.initialQuantity}</td>
                        <td className="mono tabular-nums">{fmtBRL(p.averageEntryPrice, 4)}</td>
                        <td className="mono tabular-nums">{fmtBRL(p.exitPrice, 4)}</td>
                        <td className={`mono tabular-nums font-medium ${p.realizedPnl >= 0 ? "text-up" : "text-down"}`}>
                          {fmtSignedBRL(p.realizedPnl)}
                        </td>
                        <td className="mono">{p.status}</td>
                        <td className="mono tabular-nums">{p.durationHours}h</td>
                        <td className="whitespace-normal text-xs">{p.closeReason ?? "N/D"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* =====================================================================
          7. GESTÃO DE RISCO
         ===================================================================== */}
      {section === "Gestão de Risco" && risk && (
        <>
          <section className="kpi-grid">
            <div className="kpi-card">
              <span>Exposição Total / Perda Máx. Est.</span>
              <strong className="tabular-nums">{fmtBRL(risk.totalExposure)}</strong>
              <small>
                {fmtNum(risk.exposurePercentOfCapital, "%", 1)} do capital · Máx. est. {fmtBRL(risk.estimatedMaxLoss)}
              </small>
            </div>
            <div className="kpi-card">
              <span>Gregas Líquidas da Carteira</span>
              <strong className="tabular-nums text-base mt-2">
                Δ {fmtNum(risk.portfolioGreeks.netDelta, "", 1)} · Θ {fmtSignedBRL(risk.portfolioGreeks.dailyTheta)}/dia
              </strong>
              <small>
                Γ {fmtNum(risk.portfolioGreeks.netGamma, "", 4)} · ν {fmtNum(risk.portfolioGreeks.netVega, "", 2)}
              </small>
            </div>
            <div className="kpi-card">
              <span>Resultado Diário / Semanal / Drawdown</span>
              <strong className={`tabular-nums ${risk.dailyPnl >= 0 ? "text-up" : "text-down"}`}>
                {fmtSignedBRL(risk.dailyPnl)}
              </strong>
              <small className="amber">
                Semanal: {fmtSignedBRL(risk.weeklyPnl)} · Max DD: {fmtNum(risk.maxDrawdownPercent, "%", 2)}
              </small>
            </div>
            <div className="kpi-card">
              <span>Diagnóstico de Fragilidades</span>
              <strong className="tabular-nums text-base mt-2">
                DTE&lt;7d: {risk.expiringSoonCount} · Iliq.: {risk.illiquidPositionsCount}
              </strong>
              <small className="red">
                Bid=0: {risk.zeroBidPositionsCount} · Spread&gt;8%: {risk.wideSpreadPositionsCount}
              </small>
            </div>
          </section>

          <section className="panel options-panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow">ALERTAS DE RISCO E DETERIORAÇÃO DE POSIÇÃO</span>
                <h2>Monitoramento ativo ({risk.alerts.length} alerta(s))</h2>
              </div>
            </div>
            <div className="p-4 space-y-2">
              {risk.alerts.length === 0 ? (
                <div className="sim-alert-box ok">
                  <CheckCircle2 size={15} />
                  <span>Nenhum alerta crítico ou de deterioração ativo no momento.</span>
                </div>
              ) : (
                risk.alerts.map(alert => (
                  <div
                    key={alert.id}
                    className={`sim-alert-box ${alert.severity === "critical" ? "critical" : "warn"}`}
                  >
                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    <div>
                      <strong>{alert.title}{alert.symbol ? ` · ${alert.symbol}` : ""}</strong>
                      <div className="text-xs opacity-90">{alert.message}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="panel options-panel p-4">
            <span className="eyebrow">EXPOSIÇÃO POR TIPO, SETOR E VENCIMENTO</span>
            <div className="sim-pos-metrics mt-3">
              <div><span>Exposição CALL</span><strong className="tabular-nums">{fmtBRL(risk.exposureByType.CALL)}</strong></div>
              <div><span>Exposição PUT</span><strong className="tabular-nums">{fmtBRL(risk.exposureByType.PUT)}</strong></div>
              <div>
                <span>Maior posição</span>
                <strong className="tabular-nums">
                  {risk.largestPosition ? `${risk.largestPosition.symbol} (${risk.largestPosition.percent}%)` : "Nenhuma"}
                </strong>
              </div>
              <div>
                <span>Setores alocados</span>
                <strong className="tabular-nums">
                  {risk.exposureBySector.length > 0
                    ? risk.exposureBySector.map(s => `${s.sector} (${s.percent}%)`).join(" · ")
                    : "Nenhum"}
                </strong>
              </div>
            </div>
          </section>

          {performance && (
            <RiskAndThetaCharts
              exposureByUnderlying={risk.exposureByUnderlying}
              thetaProjection={performance.thetaProjection}
              selectedOption={selectedQuote}
            />
          )}
        </>
      )}

      {/* =====================================================================
          8. AUDITORIA DOS DADOS
         ===================================================================== */}
      {section === "Auditoria dos Dados" && (
        <>
          <section className="panel options-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="eyebrow">TRANSPARÊNCIA DE DADOS E PROVEDORES</span>
                <h2 className="text-base font-semibold text-slate-100 mt-1">
                  O que é observado, atrasado, calculado ou indisponível
                </h2>
              </div>
              <button type="button" className="outline-button" onClick={() => void loadDataQuality()}>
                <RefreshCw size={14} /> Atualizar auditoria
              </button>
            </div>

            <div className="sim-alert-box warn">
              <BookOpen size={15} className="shrink-0 mt-0.5" />
              <span>
                {dataQuality?.limitationNotice ??
                  "Dados da cadeia de opções não disponíveis em tempo real nesta fonte pública. Configure uma fonte autorizada ou contratada para obter livro de ofertas (Bid/Ask), volume de contratos e open interest reais."}
              </span>
            </div>

            {dataQuality && (
              <>
                <div className="source-cards mt-3">
                  {dataQuality.report.sources.map(src => (
                    <div key={src.id} className="source-card">
                      <div className="source-card-head">
                        <div>
                          <h3>{src.name}</h3>
                          <span className="eyebrow">{src.scope}</span>
                        </div>
                        <StatusLabel text={`${src.status.toUpperCase()} · ${src.latencyMs}ms`} tone={statusTone(src.status)} />
                      </div>
                      <p>{src.coverageSummary}</p>
                      <dl className="audit-meta-grid">
                        <div><dt>Classificação</dt><dd>{src.dataClassification}</dd></div>
                        <div><dt>Data/Hora efetiva</dt><dd className="mono">{src.effectiveAsOf ? fmtDate(src.effectiveAsOf) : "N/D"}</dd></div>
                        <div><dt>Autorização</dt><dd>{src.authorizationStatus}</dd></div>
                      </dl>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#17313d]">
                  <span className="eyebrow">FONTES NECESSÁRIAS PARA VOLUME, NEGÓCIOS, BID/ASK E OPEN INTEREST REAIS</span>
                  <ul className="audit-list mt-2">
                    {dataQuality.licensedProvidersNeededForRealOrderBookAndOI.map(item => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-[#17313d]">
                  <span className="eyebrow">LOG DE AUDITORIA DAS SIMULAÇÕES ({dataQuality.recentAuditLogs.length})</span>
                  <div className="table-wrap mt-2">
                    <table>
                      <thead>
                        <tr>
                          <th>Timestamp</th>
                          <th>Evento</th>
                          <th>Ator</th>
                          <th>Contrato</th>
                          <th>Detalhes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dataQuality.recentAuditLogs.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="empty-cell">Nenhum evento de simulação registrado ainda.</td>
                          </tr>
                        ) : (
                          dataQuality.recentAuditLogs.map(log => (
                            <tr key={log.id}>
                              <td className="mono">{fmtDate(log.timestamp)}</td>
                              <td className="mono text-teal-300">{log.eventType}</td>
                              <td className="mono">{log.actor}</td>
                              <td className="mono">{log.symbol ?? "—"}</td>
                              <td className="whitespace-normal text-xs">{log.details}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}

      {/* Compact Mobile Bottom Navigation Bar (thumb-zone, <= 15% mobile viewport) */}
      <nav className="sim-mobile-bottom-nav" aria-label="Navegação rápida do simulador">
        {(["Visão Geral", "Opções Mais Negociadas", "Criar Simulação", "Posições Abertas", "Gestão de Risco"] as SimulatorSection[]).map(id => {
          const item = SIMULATOR_SECTIONS.find(s => s.id === id)!;
          const Icon = item.Icon;
          return (
            <button
              key={`mob-${id}`}
              type="button"
              className={section === id ? "active" : ""}
              onClick={() => setSection(id)}
            >
              <Icon size={18} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
