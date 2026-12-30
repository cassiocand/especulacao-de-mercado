import { type CSSProperties, type FormEvent, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, BookOpen, Briefcase, CheckCircle2,
  ClipboardCheck, Database, Download, ExternalLink, Eye, Gauge, Globe, Layers3, Menu, Printer,
  RefreshCw, Search, ShieldCheck, TrendingDown, TrendingUp, X,
} from "lucide-react";
import { OptionsPaperSimulator } from "@/components/OptionsPaperSimulator";
import { ConnectionStatusBadge, OfflineIndicator, PWAInstallButton } from "@/components/PWAControls";
import type { NormalizedOptionQuote } from "@shared/optionsSimulator";

const baseStocks = [
  { ticker: "VALE3", name: "Vale ON", sector: "Mineração" },
  { ticker: "PETR4", name: "Petrobras PN", sector: "Petróleo" },
  { ticker: "B3SA3", name: "B3 ON", sector: "Financeiro" },
  { ticker: "MGLU3", name: "Magazine Luiza", sector: "Varejo" },
  { ticker: "ITUB4", name: "Itaú Unibanco", sector: "Bancos" },
  { ticker: "SUZB3", name: "Suzano", sector: "Papel e celulose" },
] as const;

const quickUnderlyings = [
  "VALE3", "PETR4", "B3SA3", "MGLU3", "ITUB4", "SUZB3", "BBAS3", "BOVA11",
  "EMBJ3", "AXIA3", "EQTL3", "CPLE3", "ENEV3", "EGIE3", "ENGI11", "SBSP3",
] as const;

const INVESTING_EQUITIES_URL = "https://br.investing.com/equities";
const INVESTING_ADRS_URL = "https://br.investing.com/equities/brazil-adrs";

type ModuleId =
  | "Dashboard"
  | "Scanner de ações"
  | "ADRs brasileiras"
  | "Scanner de opções"
  | "Análise CALL"
  | "Análise PUT"
  | "Volatilidade"
  | "Ranking"
  | "Simulação de Operações"
  | "Auditoria & Fontes";

const EIGHT_MODULES: ReadonlyArray<{
  id: Exclude<ModuleId, "Auditoria & Fontes" | "Simulação de Operações">;
  label: string;
  subtitle: string;
  Icon: typeof Gauge;
}> = [
  { id: "Dashboard", label: "Dashboard", subtitle: "Resumo de indicadores, fontes e atualização.", Icon: Gauge },
  { id: "Scanner de ações", label: "Scanner de ações", subtitle: "Histórico, tendências e indicadores técnicos.", Icon: Activity },
  { id: "ADRs brasileiras", label: "ADRs brasileiras", subtitle: "Preços históricos, paridade cambial e comparação.", Icon: Globe },
  { id: "Scanner de opções", label: "Scanner de opções", subtitle: "Cadastro e consulta histórica de contratos.", Icon: Layers3 },
  { id: "Análise CALL", label: "Análise CALL", subtitle: "Estudo histórico de contratos CALL.", Icon: TrendingUp },
  { id: "Análise PUT", label: "Análise PUT", subtitle: "Estudo histórico de contratos PUT.", Icon: TrendingDown },
  { id: "Volatilidade", label: "Volatilidade", subtitle: "Volatilidade histórica e comparação entre ativos.", Icon: BarChart3 },
  { id: "Ranking", label: "Ranking", subtitle: "Classificação estatística, com metodologia transparente.", Icon: ArrowUpRight },
];

type Stock = {
  ticker: string;
  name: string;
  sector: string;
  direction: "Alta" | "Baixa";
  price: string;
  priceRaw: number | null;
  change: string;
  changeRaw: number | null;
  rsi: number | null;
  vol: string;
  volRaw: number | null;
  volume: string;
  volumeRaw: number | null;
  low52w: number | null;
  high52w: number | null;
  position52w: number | null;
  range52w: string;
  tone: "up" | "down";
  sourceLabel: string;
  asOf: string;
  isLive: boolean;
};

type AdrRow = {
  symbol: string;
  name: string;
  sector: string;
  exchange: string;
  b3Equivalent: string | null;
  adrRatio: number | null;
  priceUsd: string;
  priceUsdRaw: number | null;
  change: string;
  changeRaw: number | null;
  tone: "up" | "down";
  direction: "Alta" | "Baixa";
  brlParity: string;
  brlParityRaw: number | null;
  b3ObservedPrice: string;
  b3ObservedPriceRaw: number | null;
  spreadPct: string;
  spreadPctRaw: number | null;
  rsi: number | null;
  vol: string;
  volRaw: number | null;
  volume: string;
  volumeRaw: number | null;
  range52w: string;
  asOf: string;
  isLive: boolean;
};

type OptionRow = {
  code: string;
  asset: string;
  type: "CALL" | "PUT";
  style: string;
  moneyness: "ITM" | "ATM" | "OTM" | null;
  strike: string;
  strikeRaw: number | null;
  distance: string;
  expiry: string;
  expirationIso: string;
  premium: string;
  premiumRaw: number | null;
  premiumPct: string;
  trades: number | null;
  volume: string;
  volumeRaw: number | null;
  asOf: string;
  iv: string;
  delta: string;
  liquidity: "Alta" | "Média" | "Baixa";
  isLive: boolean;
};

type RankedStock = Stock & {
  momentumScore: number;
  rsiScore: number;
  rangeScore: number;
  volumeScore: number;
  compositeScore: number;
};

function formatBRL(value: number | null | undefined, maximumFractionDigits = 2) {
  return value == null
    ? "NÃO DISP."
    : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits });
}

function formatUSD(value: number | null | undefined, maximumFractionDigits = 2) {
  return value == null
    ? "NÃO DISP."
    : value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits });
}

function formatCompactVolume(value: number | null | undefined) {
  if (value == null) return "NÃO DISP.";
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}M`;
  if (value >= 1_000) return `${(value / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
  return value.toLocaleString("pt-BR");
}

function formatNumber(value: number | null | undefined, suffix = "", minDecimals = 0, maxDecimals = 2) {
  return value == null
    ? "NÃO DISP."
    : `${value.toLocaleString("pt-BR", { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals })}${suffix}`;
}

function formatSignedPercent(value: number | null | undefined) {
  if (value == null) return "NÃO DISP.";
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value, "%", 2, 2)}`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "NÃO DISP.";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function formatDateShort(value: string | null | undefined) {
  if (!value) return "NÃO DISP.";
  const parts = value.split("-");
  if (parts.length !== 3) return value;
  const [year, month, day] = parts;
  return `${day}/${month}/${year.slice(2)}`;
}

function classifyLiquidity(trades: number | null, volume: number | null): "Alta" | "Média" | "Baixa" {
  if ((trades != null && trades >= 50) || (volume != null && volume >= 100_000)) return "Alta";
  if ((trades != null && trades >= 5) || (volume != null && volume >= 5_000)) return "Média";
  return "Baixa";
}

function classifyVolatility(vol: number | null): { label: string; tone: "up" | "down" | "neutral" | "cyan"; cls: string } {
  if (vol == null) return { label: "NÃO DISP.", tone: "neutral", cls: "" };
  if (vol < 25) return { label: "Baixa (<25%)", tone: "up", cls: "low" };
  if (vol <= 40) return { label: "Moderada", tone: "cyan", cls: "" };
  return { label: "Elevada (>40%)", tone: "down", cls: "high" };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const lines = [headers.map(escapeCsvCell).join(";"), ...rows.map(row => row.map(escapeCsvCell).join(";"))];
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

function exportStocksCsv(rows: Stock[]) {
  downloadCsv(
    `acoes_b3_${new Date().toISOString().slice(0, 10)}.csv`,
    ["Ticker", "Empresa", "Setor", "Preço", "Variação", "RSI 14", "Vol 20d", "Volume", "Faixa 52s", "Posição 52s (%)", "Fonte", "Data/Hora"],
    rows.map(r => [
      r.ticker, r.name, r.sector, r.price, r.change, r.rsi ?? "NÃO DISP.", r.vol, r.volume,
      r.range52w, r.position52w != null ? `${r.position52w}%` : "NÃO DISP.", r.sourceLabel, r.asOf,
    ])
  );
}

function exportAdrsCsv(rows: AdrRow[]) {
  downloadCsv(
    `adrs_brasileiras_${new Date().toISOString().slice(0, 10)}.csv`,
    ["ADR", "Empresa", "Setor", "Bolsa", "Preço (USD)", "Variação", "Equiv. B3", "Paridade BRL", "Preço B3 Obs.", "Spread ADR vs B3", "RSI 14", "Vol 20d", "Volume", "Faixa 52s"],
    rows.map(r => [
      r.symbol, r.name, r.sector, r.exchange, r.priceUsd, r.change,
      r.b3Equivalent ?? "NÃO DISP.", r.brlParity, r.b3ObservedPrice, r.spreadPct,
      r.rsi ?? "NÃO DISP.", r.vol, r.volume, r.range52w,
    ])
  );
}

function exportOptionsCsv(rows: OptionRow[], underlying: string, expiration: string) {
  downloadCsv(
    `opcoes_${underlying}_${expiration || "atual"}.csv`,
    [
      "Contrato", "Ativo", "Tipo", "Modelo", "Moneyness", "Strike (R$)", "Distância %", "Vencimento",
      "Último Prêmio (R$)", "Prêmio %", "Negócios", "Volume (R$)", "Data/Hora", "IV", "Delta", "Liquidez", "Fonte",
    ],
    rows.map(row => [
      row.code, row.asset, row.type, row.style, row.moneyness ?? "NÃO DISP.", row.strike, row.distance,
      row.expiry, row.premium, row.premiumPct, row.trades ?? "NÃO DISP.", row.volume, row.asOf,
      row.iv, row.delta, row.liquidity, row.isLive ? "opcoes.net.br" : "NÃO DISP.",
    ])
  );
}

function exportRankingCsv(rows: RankedStock[]) {
  downloadCsv(
    `ranking_estatistico_b3_${new Date().toISOString().slice(0, 10)}.csv`,
    ["Posição", "Ticker", "Empresa", "Setor", "Preço", "Variação", "RSI 14", "Posição 52s (%)", "Vol 20d", "Volume", "Score Estatístico (0-100)", "Nota"],
    rows.map((r, idx) => [
      idx + 1, r.ticker, r.name, r.sector, r.price, r.change, r.rsi ?? "NÃO DISP.",
      r.position52w != null ? `${r.position52w}%` : "NÃO DISP.", r.vol, r.volume, r.compositeScore,
      "Classificação estatística educacional — não representa probabilidade de lucro",
    ])
  );
}

function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "up" | "down" | "neutral" | "cyan" }) {
  const styles = { up: "pill-up", down: "pill-down", neutral: "pill-neutral", cyan: "pill-cyan" };
  return <span className={`pill ${styles[tone]}`}>{children}</span>;
}

function MiniLine({ values, tone = "cyan" }: { values: number[]; tone?: "cyan" | "green" | "red" }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${38 - ((v - min) / (max - min || 1)) * 30}`).join(" ");
  return <svg viewBox="0 0 100 42" preserveAspectRatio="none" className={`mini-line ${tone}`}><polyline fill="none" stroke="currentColor" strokeWidth="2.2" points={points} /></svg>;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default function Home() {
  const [active, setActive] = useState<ModuleId>("Dashboard");
  const [selectedUnderlying, setSelectedUnderlying] = useState("VALE3");
  const [customTicker, setCustomTicker] = useState("");
  const [tickerError, setTickerError] = useState("");
  const [selectedExpiration, setSelectedExpiration] = useState("");
  const [filter, setFilter] = useState<"Todos" | "CALL" | "PUT">("Todos");
  const [moneynessFilter, setMoneynessFilter] = useState<"Todos" | "ITM" | "ATM" | "OTM">("Todos");
  const [onlyTraded, setOnlyTraded] = useState(true);
  const [query, setQuery] = useState("");
  const [stockQuery, setStockQuery] = useState("");
  const [stockTrendFilter, setStockTrendFilter] = useState<"Todos" | "Alta" | "Baixa" | "RSI>=70" | "RSI<=30">("Todos");
  const [stockSort, setStockSort] = useState<"changeDesc" | "rsiDesc" | "volDesc" | "volumeDesc" | "tickerAsc">("changeDesc");
  const [adrQuery, setAdrQuery] = useState("");
  const [adrSort, setAdrSort] = useState<"spreadDesc" | "changeDesc" | "volDesc" | "volumeDesc">("spreadDesc");
  const [volScope, setVolScope] = useState<"B3" | "ADRs" | "Todos">("B3");
  const [volQuery, setVolQuery] = useState("");
  const [volOrder, setVolOrder] = useState<"desc" | "asc">("desc");
  const [rankingCriterion, setRankingCriterion] = useState<"score" | "changeDesc" | "changeAsc" | "rsiAsc" | "volDesc" | "volumeDesc">("score");
  const [selectedStudyCode, setSelectedStudyCode] = useState("");
  const [scannerSelectedOptions, setScannerSelectedOptions] = useState<Record<string, OptionRow>>({});
  const [pendingMonitorSeeds, setPendingMonitorSeeds] = useState<NormalizedOptionQuote[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNotice, setShowNotice] = useState(true);
  const [showDisclaimer, setShowDisclaimer] = useState(true);

  const marketQuery = trpc.market.snapshot.useQuery(
    { symbols: baseStocks.map(stock => stock.ticker) },
    { retry: 2, retryDelay: 1200, refetchOnWindowFocus: false, staleTime: 120_000 }
  );

  const overviewQuery = trpc.market.equitiesOverview.useQuery(undefined, {
    retry: 2,
    retryDelay: 1200,
    refetchOnWindowFocus: false,
    staleTime: 180_000,
  });

  const opcoesNetQuery = trpc.market.opcoesNet.useQuery(
    { underlying: selectedUnderlying, expirationDate: selectedExpiration || undefined },
    { retry: 2, retryDelay: 1200, refetchOnWindowFocus: false, staleTime: 300_000 }
  );

  const auditQuery = trpc.market.qualityAudit.useQuery(
    { underlying: selectedUnderlying },
    { retry: 2, retryDelay: 1200, refetchOnWindowFocus: false, staleTime: 180_000 }
  );

  const hasLiveOverview = Boolean(overviewQuery.data?.equities.some(e => e.price != null));
  const hasLiveAdrs = Boolean(overviewQuery.data?.adrs.some(a => a.price != null));
  const hasLiveMarket = Boolean(marketQuery.data?.stocks.length) || hasLiveOverview;
  const hasLiveOpcoesNet = Boolean(opcoesNetQuery.data?.series.length);
  const activeExpiration = opcoesNetQuery.data?.expirationDate ?? selectedExpiration;
  const expirations = opcoesNetQuery.data?.expirations ?? [];

  const handleSelectUnderlying = (ticker: string) => {
    setSelectedUnderlying(ticker);
    setSelectedExpiration("");
    setSelectedStudyCode("");
    setTickerError("");
  };

  const handleCustomTickerSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = customTicker.trim().toUpperCase();
    if (!/^[A-Z]{4}[0-9]{1,2}$/.test(cleaned)) {
      setTickerError("Use um ticker B3 válido (ex.: BBAS3, WEGE3, BOVA11).");
      return;
    }
    setTickerError("");
    setCustomTicker("");
    handleSelectUnderlying(cleaned);
  };

  const handleNavChange = (label: ModuleId) => {
    setActive(label);
    setSidebarOpen(false);
    setSelectedStudyCode("");
    if (label === "Análise CALL") setFilter("CALL");
    else if (label === "Análise PUT") setFilter("PUT");
    else if (label === "Scanner de opções" || label === "Dashboard") setFilter("Todos");
  };

  const displayedStocks = useMemo<Stock[]>(() => {
    const overviewEquities = overviewQuery.data?.equities ?? [];
    if (overviewEquities.length > 0 && overviewEquities.some(item => item.price != null)) {
      return overviewEquities.map(eq => {
        const brapiMatch = marketQuery.data?.stocks.find(s => s.symbol === eq.symbol);
        const priceNum = brapiMatch?.price ?? eq.price;
        const changeNum = brapiMatch?.changePercent ?? eq.changePercent;
        const volRaw = eq.volatility20d;
        const volumeRaw = brapiMatch?.volume ?? eq.volume;
        const isUp = (changeNum ?? 0) >= 0;
        const range52w =
          eq.low52w != null && eq.high52w != null
            ? `${formatNumber(eq.low52w, "", 2, 2)} – ${formatNumber(eq.high52w, "", 2, 2)}`
            : "NÃO DISP.";
        const position52w =
          priceNum != null && eq.low52w != null && eq.high52w != null && eq.high52w > eq.low52w
            ? Math.round(clamp(((priceNum - eq.low52w) / (eq.high52w - eq.low52w)) * 100, 0, 100))
            : null;
        return {
          ticker: eq.symbol,
          name: eq.name,
          sector: eq.sector,
          direction: isUp ? "Alta" : "Baixa",
          price: formatBRL(priceNum),
          priceRaw: priceNum,
          change: formatSignedPercent(changeNum),
          changeRaw: changeNum,
          rsi: eq.rsi14,
          vol: volRaw != null ? formatNumber(volRaw, "%", 1, 1) : "NÃO DISP.",
          volRaw,
          volume: formatCompactVolume(volumeRaw),
          volumeRaw,
          low52w: eq.low52w,
          high52w: eq.high52w,
          position52w,
          range52w,
          tone: isUp ? "up" : "down",
          sourceLabel: brapiMatch ? "BRAPI + Yahoo" : "Yahoo B3",
          asOf: formatDate(brapiMatch?.asOf ?? eq.asOf),
          isLive: priceNum != null,
        };
      });
    }

    return baseStocks.map(stock => {
      const live = marketQuery.data?.stocks.find(item => item.symbol === stock.ticker);
      const change = live?.changePercent ?? null;
      return {
        ticker: stock.ticker,
        name: live?.name || stock.name,
        sector: stock.sector,
        direction: (change ?? 0) >= 0 ? "Alta" : "Baixa",
        price: formatBRL(live?.price ?? null),
        priceRaw: live?.price ?? null,
        change: formatSignedPercent(change),
        changeRaw: change,
        rsi: null,
        vol: "NÃO DISP.",
        volRaw: null,
        volume: formatCompactVolume(live?.volume ?? null),
        volumeRaw: live?.volume ?? null,
        low52w: null,
        high52w: null,
        position52w: null,
        range52w: "NÃO DISP.",
        tone: (change ?? 0) >= 0 ? "up" : "down",
        sourceLabel: live ? "BRAPI" : "NÃO DISP.",
        asOf: formatDate(live?.asOf ?? null),
        isLive: Boolean(live),
      };
    });
  }, [overviewQuery.data, marketQuery.data]);

  const b3PriceBySymbol = useMemo(() => {
    const map = new Map<string, number>();
    for (const stock of displayedStocks) {
      if (stock.priceRaw != null) map.set(stock.ticker, stock.priceRaw);
    }
    return map;
  }, [displayedStocks]);

  const displayedAdrs = useMemo<AdrRow[]>(() => {
    const adrs = overviewQuery.data?.adrs ?? [];
    return adrs.map(adr => {
      const isUp = (adr.changePercent ?? 0) >= 0;
      const range52w =
        adr.low52w != null && adr.high52w != null
          ? `$${formatNumber(adr.low52w, "", 2, 2)} – $${formatNumber(adr.high52w, "", 2, 2)}`
          : "NÃO DISP.";
      const b3Observed = adr.b3Equivalent ? b3PriceBySymbol.get(adr.b3Equivalent) ?? null : null;
      const spreadPctRaw =
        adr.brlParityPrice != null && b3Observed != null && b3Observed > 0
          ? Number((((adr.brlParityPrice - b3Observed) / b3Observed) * 100).toFixed(2))
          : null;
      return {
        symbol: adr.symbol,
        name: adr.name,
        sector: adr.sector,
        exchange: adr.exchange,
        b3Equivalent: adr.b3Equivalent,
        adrRatio: adr.adrRatio,
        priceUsd: formatUSD(adr.price),
        priceUsdRaw: adr.price,
        change: formatSignedPercent(adr.changePercent),
        changeRaw: adr.changePercent,
        tone: isUp ? "up" : "down",
        direction: isUp ? "Alta" : "Baixa",
        brlParity: formatBRL(adr.brlParityPrice),
        brlParityRaw: adr.brlParityPrice,
        b3ObservedPrice: formatBRL(b3Observed),
        b3ObservedPriceRaw: b3Observed,
        spreadPct: formatSignedPercent(spreadPctRaw),
        spreadPctRaw,
        rsi: adr.rsi14,
        vol: adr.volatility20d != null ? formatNumber(adr.volatility20d, "%", 1, 1) : "NÃO DISP.",
        volRaw: adr.volatility20d,
        volume: formatCompactVolume(adr.volume),
        volumeRaw: adr.volume,
        range52w,
        asOf: formatDate(adr.asOf),
        isLive: adr.price != null,
      };
    });
  }, [overviewQuery.data, b3PriceBySymbol]);

  const filteredStocks = useMemo(() => {
    const q = stockQuery.trim().toLowerCase();
    const list = displayedStocks.filter(stock => {
      if (q && !`${stock.ticker} ${stock.name} ${stock.sector}`.toLowerCase().includes(q)) return false;
      if (stockTrendFilter === "Alta" && (stock.changeRaw ?? 0) < 0) return false;
      if (stockTrendFilter === "Baixa" && (stock.changeRaw ?? 0) >= 0) return false;
      if (stockTrendFilter === "RSI>=70" && (stock.rsi == null || stock.rsi < 70)) return false;
      if (stockTrendFilter === "RSI<=30" && (stock.rsi == null || stock.rsi > 30)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (stockSort === "changeDesc") return (b.changeRaw ?? -999) - (a.changeRaw ?? -999);
      if (stockSort === "rsiDesc") return (b.rsi ?? -1) - (a.rsi ?? -1);
      if (stockSort === "volDesc") return (b.volRaw ?? -1) - (a.volRaw ?? -1);
      if (stockSort === "volumeDesc") return (b.volumeRaw ?? -1) - (a.volumeRaw ?? -1);
      return a.ticker.localeCompare(b.ticker);
    });
  }, [displayedStocks, stockQuery, stockTrendFilter, stockSort]);

  const filteredAdrs = useMemo(() => {
    const q = adrQuery.trim().toLowerCase();
    const list = q
      ? displayedAdrs.filter(adr => `${adr.symbol} ${adr.name} ${adr.sector} ${adr.b3Equivalent ?? ""}`.toLowerCase().includes(q))
      : displayedAdrs;
    return [...list].sort((a, b) => {
      if (adrSort === "spreadDesc") return Math.abs(b.spreadPctRaw ?? -1) - Math.abs(a.spreadPctRaw ?? -1);
      if (adrSort === "changeDesc") return (b.changeRaw ?? -999) - (a.changeRaw ?? -999);
      if (adrSort === "volDesc") return (b.volRaw ?? -1) - (a.volRaw ?? -1);
      return (b.volumeRaw ?? -1) - (a.volumeRaw ?? -1);
    });
  }, [displayedAdrs, adrQuery, adrSort]);

  const displayedOptions = useMemo<OptionRow[]>(() => {
    const liveSeries = opcoesNetQuery.data?.series ?? [];
    return liveSeries.map(item => ({
      code: item.symbol,
      asset: item.underlying,
      type: item.side === "put" ? "PUT" : "CALL",
      style: item.style === "Americana" ? "A" : item.style === "Europeia" ? "E" : "n/d",
      moneyness: item.moneyness,
      strike: formatNumber(item.strike, "", 2, 2),
      strikeRaw: item.strike,
      distance: formatSignedPercent(item.distancePercent),
      expiry: formatDateShort(item.expirationDate),
      expirationIso: item.expirationDate,
      premium: formatNumber(item.close, "", 2, 2),
      premiumRaw: item.close,
      premiumPct: formatNumber(item.premiumPercent, "%", 2, 2),
      trades: item.trades,
      volume: item.volume != null ? formatBRL(item.volume, 0) : "NÃO DISP.",
      volumeRaw: item.volume,
      asOf: item.asOf ? formatDateShort(item.asOf) : "NÃO DISP.",
      iv: item.iv != null ? formatNumber(item.iv, "%", 1, 1) : "NÃO DISP.",
      delta: item.delta != null ? formatNumber(item.delta, "", 2, 2) : "NÃO DISP.",
      liquidity: classifyLiquidity(item.trades, item.volume),
      isLive: true,
    }));
  }, [opcoesNetQuery.data]);

  const toMonitorSeed = (option: OptionRow): NormalizedOptionQuote => {
    const spotPrice = opcoesNetQuery.data?.spotPrice ?? null;
    const dteMs = option.expirationIso ? Date.parse(`${option.expirationIso}T18:00:00Z`) - Date.now() : NaN;
    const dte = Number.isFinite(dteMs) ? Math.max(0, Math.ceil(dteMs / 86_400_000)) : null;
    const stockSector =
      overviewQuery.data?.equities.find(e => e.symbol === option.asset)?.sector ??
      baseStocks.find(s => s.ticker === option.asset)?.sector ??
      null;
    return {
      symbol: option.code,
      underlyingSymbol: option.asset,
      optionType: option.type,
      style: option.style === "A" ? "Americana" : option.style === "E" ? "Europeia" : null,
      moneyness: option.moneyness,
      strike: option.strikeRaw,
      expirationDate: option.expirationIso,
      dte,
      dteBusinessDays: dte != null ? Math.max(0, Math.round((dte * 5) / 7)) : null,
      spotPrice,
      distancePercent:
        spotPrice != null && spotPrice > 0 && option.strikeRaw != null
          ? Number((((option.strikeRaw - spotPrice) / spotPrice) * 100).toFixed(2))
          : null,
      bid: null,
      ask: null,
      last: option.premiumRaw,
      mid: null,
      spreadValue: null,
      spreadPercent: null,
      volume: null,
      volumeStatus: "INDISPONIVEL",
      financialVolume: option.volumeRaw,
      financialVolumeStatus: option.volumeRaw != null ? "OBSERVADA" : "INDISPONIVEL",
      tradesCount: option.trades,
      tradesCountStatus: option.trades != null ? "OBSERVADA" : "INDISPONIVEL",
      openInterest: null,
      openInterestStatus: "INDISPONIVEL",
      timestamp: null,
      source: "opcoes.net.br",
      delayMinutes: 15,
      dataStatus: option.premiumRaw != null ? "ATRASADO" : "INDISPONIVEL",
      isStale: false,
      isEstimated: false,
      greeks: {
        theoreticalPrice: null,
        delta: null,
        gamma: null,
        thetaCalendar: null,
        thetaTradingDay: null,
        vega: null,
        impliedVolatility: null,
        historicalVolatility: null,
        riskNeutralItmProb: null,
        riskFreeRate: null,
        quality: {
          greeks: "INDISPONIVEL",
          impliedVolatility: "INDISPONIVEL",
          historicalVolatility: "INDISPONIVEL",
          riskNeutralItmProb: "INDISPONIVEL",
        },
        disclaimer: "Calculado no motor do simulador.",
      },
      liquidityScore: option.liquidity === "Alta" ? 80 : option.liquidity === "Média" ? 60 : 30,
      liquidityBreakdown: {
        financialVolumeScore: 0,
        tradesCountScore: 0,
        openInterestScore: 0,
        bidAskScore: 0,
        spreadScore: 0,
        freshnessScore: 0,
        total: option.liquidity === "Alta" ? 80 : option.liquidity === "Média" ? 60 : 30,
      },
      liquidityTier:
        option.liquidity === "Alta" ? "Alta liquidez" : option.liquidity === "Média" ? "Liquidez aceitável" : "Baixa liquidez",
      opportunityScore: null,
      opportunityNote: "Liquidez não implica oportunidade de lucro.",
      sector: stockSector ?? undefined,
    };
  };

  const launchMonitorAsBuy = (rowsToMonitor: OptionRow[]) => {
    const valid = rowsToMonitor.filter(r => r.strikeRaw != null && r.expirationIso);
    if (valid.length === 0) return;
    setPendingMonitorSeeds(valid.map(toMonitorSeed));
    setScannerSelectedOptions({});
    handleNavChange("Simulação de Operações");
  };

  const toggleScannerMonitorSelection = (option: OptionRow) => {
    setScannerSelectedOptions(prev => {
      const next = { ...prev };
      if (next[option.code]) {
        delete next[option.code];
      } else {
        next[option.code] = option;
      }
      return next;
    });
  };

  const effectiveOptionSide: "Todos" | "CALL" | "PUT" =
    active === "Análise CALL" ? "CALL" : active === "Análise PUT" ? "PUT" : filter;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return displayedOptions.filter(option => {
      if (effectiveOptionSide !== "Todos" && option.type !== effectiveOptionSide) return false;
      if (moneynessFilter !== "Todos" && option.moneyness !== moneynessFilter) return false;
      if (onlyTraded && (option.premiumRaw == null || (option.trades ?? 0) <= 0)) return false;
      if (q && !`${option.code} ${option.asset} ${option.strike}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [displayedOptions, effectiveOptionSide, moneynessFilter, onlyTraded, query]);

  const volatilityItems = useMemo(() => {
    const b3Items = displayedStocks.map(s => ({
      id: `B3-${s.ticker}`,
      symbol: s.ticker,
      name: s.name,
      sector: s.sector,
      market: "B3",
      price: s.price,
      change: s.change,
      tone: s.tone,
      rsi: s.rsi,
      volRaw: s.volRaw,
      vol: s.vol,
      range52w: s.range52w,
      source: s.sourceLabel,
      b3Ticker: s.ticker,
    }));
    const adrItems = displayedAdrs.map(a => ({
      id: `ADR-${a.symbol}`,
      symbol: a.symbol,
      name: a.name,
      sector: a.sector,
      market: a.exchange,
      price: a.priceUsd,
      change: a.change,
      tone: a.tone,
      rsi: a.rsi,
      volRaw: a.volRaw,
      vol: a.vol,
      range52w: a.range52w,
      source: "Yahoo ADR",
      b3Ticker: a.b3Equivalent,
    }));
    const combined = volScope === "B3" ? b3Items : volScope === "ADRs" ? adrItems : [...b3Items, ...adrItems];
    const q = volQuery.trim().toLowerCase();
    const filtered = q
      ? combined.filter(item => `${item.symbol} ${item.name} ${item.sector} ${item.market}`.toLowerCase().includes(q))
      : combined;
    return [...filtered].sort((a, b) => {
      const va = a.volRaw ?? -1;
      const vb = b.volRaw ?? -1;
      return volOrder === "desc" ? vb - va : va - vb;
    });
  }, [displayedStocks, displayedAdrs, volScope, volQuery, volOrder]);

  const rankedStocks = useMemo<RankedStock[]>(() => {
    const liveVolumes = displayedStocks.map(s => s.volumeRaw ?? 0).filter(v => v > 0);
    const maxLogVol = liveVolumes.length > 0 ? Math.max(...liveVolumes.map(v => Math.log10(v + 1))) : 1;
    const minLogVol = liveVolumes.length > 0 ? Math.min(...liveVolumes.map(v => Math.log10(v + 1))) : 0;

    const scored = displayedStocks.map(stock => {
      const momentumScore =
        stock.changeRaw != null ? Math.round(clamp(((stock.changeRaw + 5) / 10) * 100, 0, 100)) : 50;
      const rsiScore =
        stock.rsi != null ? Math.round(clamp(100 - Math.abs(stock.rsi - 55) * 2.2, 10, 100)) : 50;
      const rangeScore = stock.position52w ?? 50;
      const logVol = stock.volumeRaw && stock.volumeRaw > 0 ? Math.log10(stock.volumeRaw + 1) : minLogVol;
      const volumeScore =
        maxLogVol > minLogVol ? Math.round(clamp(((logVol - minLogVol) / (maxLogVol - minLogVol)) * 100, 0, 100)) : 50;
      const compositeScore = Math.round(
        momentumScore * 0.35 + rsiScore * 0.30 + rangeScore * 0.20 + volumeScore * 0.15
      );
      return { ...stock, momentumScore, rsiScore, rangeScore, volumeScore, compositeScore };
    });

    return [...scored].sort((a, b) => {
      if (rankingCriterion === "score") return b.compositeScore - a.compositeScore;
      if (rankingCriterion === "changeDesc") return (b.changeRaw ?? -999) - (a.changeRaw ?? -999);
      if (rankingCriterion === "changeAsc") return (a.changeRaw ?? 999) - (b.changeRaw ?? 999);
      if (rankingCriterion === "rsiAsc") return (a.rsi ?? 999) - (b.rsi ?? 999);
      if (rankingCriterion === "volDesc") return (b.volRaw ?? -1) - (a.volRaw ?? -1);
      return (b.volumeRaw ?? -1) - (a.volumeRaw ?? -1);
    });
  }, [displayedStocks, rankingCriterion]);

  const selicVal = marketQuery.data?.macro?.selic ?? overviewQuery.data?.macro?.selic ?? null;
  const ipcaVal = marketQuery.data?.macro?.ipca12m ?? overviewQuery.data?.macro?.ipca12m ?? null;
  const igpmVal = marketQuery.data?.macro?.igpm ?? overviewQuery.data?.macro?.igpm ?? null;
  const usdBrlVal = overviewQuery.data?.usdBrl ?? null;
  const ibovVal = overviewQuery.data?.ibovespa ?? overviewQuery.data?.macro?.ibovespa ?? null;
  const ibovChange = overviewQuery.data?.ibovespaChangePercent ?? overviewQuery.data?.macro?.ibovespaChangePercent ?? null;
  const macroSourceTag = marketQuery.data?.macro?.selic != null ? "BRAPI" : overviewQuery.data?.macro?.selic != null ? "BCB SGS" : "NÃO DISP.";

  const latestStockAsOf =
    overviewQuery.data?.equities.find(e => e.asOf)?.asOf ??
    marketQuery.data?.stocks[0]?.asOf ??
    opcoesNetQuery.data?.requestedAt ??
    null;
  const timestamp = latestStockAsOf ? formatDate(latestStockAsOf) : "NÃO DISP.";

  const activeModuleMeta = EIGHT_MODULES.find(m => m.id === active);

  const renderOptionsPanel = (options: { maxRows?: number; lockedSide?: "CALL" | "PUT" } = {}) => {
    const { maxRows, lockedSide } = options;
    const rows = maxRows ? filteredOptions.slice(0, maxRows) : filteredOptions;
    const isLoading = opcoesNetQuery.isLoading || opcoesNetQuery.isFetching;
    return (
      <section className="panel options-panel">
        <div className="print-only-header">
          <h2>
            {lockedSide ? `Análise ${lockedSide}` : "Scanner de opções"} — {selectedUnderlying} (Fonte: opcoes.net.br)
          </h2>
          <p>
            Vencimento: {formatDateShort(activeExpiration)} · Spot ref.: {formatBRL(opcoesNetQuery.data?.spotPrice)} · Gerado em:{" "}
            {new Date().toLocaleString("pt-BR")} · Exibindo {rows.length} de {filteredOptions.length} contratos.
          </p>
        </div>

        <div className="panel-head">
          <div>
            <span className="eyebrow">
              {lockedSide ? `CONTRATOS ${lockedSide} · OPCOES.NET.BR` : "OPÇÕES B3 · OPCOES.NET.BR"}
            </span>
            <h2>
              Cadeia {lockedSide ? `${lockedSide} ` : ""}de {selectedUnderlying}
              {opcoesNetQuery.data?.spotPrice != null ? ` · Spot ref. ${formatBRL(opcoesNetQuery.data.spotPrice)}` : ""}
            </h2>
          </div>
          <div className="panel-tools">
            <div className="search-box">
              <Search size={15} />
              <input placeholder="Buscar código ou strike" value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            {!lockedSide && (
              <div className="segmented">
                {(["Todos", "CALL", "PUT"] as const).map(item => (
                  <button key={item} type="button" className={filter === item ? "selected" : ""} onClick={() => setFilter(item)}>
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="options-controls">
          <div className="ticker-bar">
            {quickUnderlyings.map(ticker => (
              <button
                key={ticker}
                type="button"
                className={`ticker-chip ${selectedUnderlying === ticker ? "selected" : ""}`}
                onClick={() => handleSelectUnderlying(ticker)}
              >
                {ticker}
              </button>
            ))}
            <form className="ticker-form" onSubmit={handleCustomTickerSubmit}>
              <input
                value={customTicker}
                onChange={e => setCustomTicker(e.target.value)}
                placeholder="Outro ticker"
                maxLength={6}
                aria-label="Buscar outro ativo na B3"
              />
              <button type="submit">Ir</button>
            </form>
            {tickerError && <span className="warning-text mono">{tickerError}</span>}
          </div>

          <div className="action-group">
            {expirations.length > 0 && (
              <select
                className="select-field"
                value={activeExpiration}
                onChange={e => setSelectedExpiration(e.target.value)}
                aria-label="Selecionar vencimento"
              >
                {expirations.map(exp => (
                  <option key={exp.date} value={exp.date}>
                    Venc. {exp.label}{exp.weeklyCode ? ` · ${exp.weeklyCode}` : ""}{exp.businessDays != null ? ` (${exp.businessDays} DU)` : ""}
                  </option>
                ))}
              </select>
            )}

            <div className="segmented">
              {(["Todos", "ITM", "ATM", "OTM"] as const).map(m => (
                <button key={m} type="button" className={moneynessFilter === m ? "selected" : ""} onClick={() => setMoneynessFilter(m)}>
                  {m}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`toggle-pill ${onlyTraded ? "selected" : ""}`}
              onClick={() => setOnlyTraded(prev => !prev)}
            >
              {onlyTraded ? "Com negócios" : "Todas as séries"}
            </button>

            <button type="button" className="outline-button" onClick={() => opcoesNetQuery.refetch()} disabled={isLoading}>
              <RefreshCw size={14} /> {isLoading ? "Atualizando" : "Atualizar"}
            </button>

            <button
              type="button"
              className="outline-button"
              onClick={() => exportOptionsCsv(filteredOptions, selectedUnderlying, activeExpiration)}
              disabled={filteredOptions.length === 0}
            >
              <Download size={14} /> CSV
            </button>

            <button type="button" className="outline-button" onClick={() => window.print()}>
              <Printer size={14} /> Imprimir
            </button>

            {Object.keys(scannerSelectedOptions).length > 0 && (
              <button
                type="button"
                className="outline-button"
                style={{ borderColor: "rgba(16,185,129,0.5)", color: "#6ee7b7" }}
                onClick={() => launchMonitorAsBuy(Object.values(scannerSelectedOptions))}
              >
                <Eye size={14} /> Monitorar {Object.keys(scannerSelectedOptions).length} como Compra
              </button>
            )}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: 32 }}>Sel.</th>
                <th>Contrato</th>
                <th>Tipo</th>
                <th>Mod.</th>
                <th>Moneyness</th>
                <th>Strike</th>
                <th>Dist. %</th>
                <th>Vencimento</th>
                <th>Último (R$)</th>
                <th>Prêmio %</th>
                <th>Negócios</th>
                <th>Volume</th>
                <th>Data</th>
                <th>IV</th>
                <th>Delta</th>
                <th>Liquidez</th>
                <th>Monitorar</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !hasLiveOpcoesNet ? (
                <tr>
                  <td colSpan={17} className="empty-cell">
                    Carregando cadeia real de opções de {selectedUnderlying} em opcoes.net.br...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={17} className="empty-cell">
                    Nenhum contrato corresponde aos filtros atuais. Tente desmarcar &ldquo;Com negócios&rdquo; ou trocar o vencimento/ativo.
                  </td>
                </tr>
              ) : (
                rows.map(option => (
                  <tr
                    key={`${option.code}-${option.expiry}`}
                    className={lockedSide && option.premiumRaw != null && option.strikeRaw != null ? "clickable-row" : ""}
                    onClick={() => {
                      if (lockedSide && option.premiumRaw != null && option.strikeRaw != null) {
                        setSelectedStudyCode(option.code);
                      }
                    }}
                  >
                    <td onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={Boolean(scannerSelectedOptions[option.code])}
                        onChange={() => toggleScannerMonitorSelection(option)}
                        aria-label={`Selecionar ${option.code} para monitorar como compra`}
                      />
                    </td>
                    <td>
                      <div className="asset">
                        <b>{option.code}</b>
                        <span>{option.asset}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`option-type ${option.type === "CALL" ? "call" : "put"}`}>{option.type}</span>
                    </td>
                    <td className="mono">{option.style}</td>
                    <td>
                      <span className={`moneyness-tag ${option.moneyness ? option.moneyness.toLowerCase() : ""}`}>
                        {option.moneyness ?? "n/d"}
                      </span>
                    </td>
                    <td className="mono">R$ {option.strike}</td>
                    <td className="mono">{option.distance}</td>
                    <td className="mono">{option.expiry}</td>
                    <td className="mono">{option.premium === "NÃO DISP." ? "NÃO DISP." : `R$ ${option.premium}`}</td>
                    <td className="mono">{option.premiumPct}</td>
                    <td className="mono">{option.trades != null ? option.trades.toLocaleString("pt-BR") : "NÃO DISP."}</td>
                    <td className="mono">{option.volume}</td>
                    <td className="mono">{option.asOf}</td>
                    <td className="mono">{option.iv}</td>
                    <td className="mono">{option.delta}</td>
                    <td>
                      <Pill tone={option.liquidity === "Alta" ? "up" : option.liquidity === "Baixa" ? "down" : "neutral"}>
                        {option.liquidity}
                      </Pill>
                    </td>
                    <td onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        className="outline-button"
                        style={{ padding: "4px 8px", fontSize: "11px" }}
                        disabled={option.premiumRaw == null || option.strikeRaw == null}
                        title={
                          option.premiumRaw == null
                            ? "Sem cotação observada para monitorar como compra"
                            : "Começar a monitorar esta opção gravando como compra simulada realista"
                        }
                        onClick={() => launchMonitorAsBuy([option])}
                      >
                        <Eye size={12} /> Monitorar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="panel-foot">
          <span>
            <Database size={13} />{" "}
            {hasLiveOpcoesNet
              ? `opcoes.net.br · exibindo ${rows.length} de ${filteredOptions.length} filtradas (${opcoesNetQuery.data?.tradedContracts ?? 0} negociadas / ${opcoesNetQuery.data?.totalContracts ?? 0} totais)`
              : "Sem dados carregados da fonte no momento"}
          </span>
          <span className="warning-text">
            {opcoesNetQuery.data?.warnings[0] ?? "IV e gregas permanecem NÃO DISP. no acesso público do opcoes.net.br."}
          </span>
        </div>
      </section>
    );
  };

  const renderCallOrPutStudy = (side: "CALL" | "PUT") => {
    const sideContracts = displayedOptions.filter(o => o.type === side);
    const tradedContracts = sideContracts.filter(o => o.premiumRaw != null && o.strikeRaw != null && (o.trades ?? 0) > 0);
    const sortedByVolume = [...tradedContracts].sort((a, b) => (b.volumeRaw ?? 0) - (a.volumeRaw ?? 0));
    const totalVolume = tradedContracts.reduce((sum, item) => sum + (item.volumeRaw ?? 0), 0);
    const totalTrades = tradedContracts.reduce((sum, item) => sum + (item.trades ?? 0), 0);
    const topContract = sortedByVolume[0] ?? null;

    const studied =
      sortedByVolume.find(c => c.code === selectedStudyCode) ??
      topContract;

    const spotRef =
      opcoesNetQuery.data?.spotPrice ??
      b3PriceBySymbol.get(selectedUnderlying) ??
      studied?.strikeRaw ??
      null;

    const breakEven =
      studied?.strikeRaw != null && studied.premiumRaw != null
        ? side === "CALL"
          ? studied.strikeRaw + studied.premiumRaw
          : Math.max(0, studied.strikeRaw - studied.premiumRaw)
        : null;

    const breakEvenDistPct =
      breakEven != null && spotRef != null && spotRef > 0
        ? ((breakEven - spotRef) / spotRef) * 100
        : null;

    const scenarios = [-15, -10, -5, 0, 5, 10, 15].map(movePct => {
      if (spotRef == null || studied?.strikeRaw == null || studied.premiumRaw == null) {
        return { movePct, simulatedSpot: null, intrinsic: null, netPnl: null, returnPct: null };
      }
      const simulatedSpot = spotRef * (1 + movePct / 100);
      const intrinsic =
        side === "CALL"
          ? Math.max(0, simulatedSpot - studied.strikeRaw)
          : Math.max(0, studied.strikeRaw - simulatedSpot);
      const netPnl = intrinsic - studied.premiumRaw;
      const returnPct = studied.premiumRaw > 0 ? (netPnl / studied.premiumRaw) * 100 : null;
      return { movePct, simulatedSpot, intrinsic, netPnl, returnPct };
    });

    return (
      <>
        <section className="kpi-grid">
          <div className="kpi-card">
            <span>Contratos {side} negociados ({selectedUnderlying})</span>
            <strong>{tradedContracts.length}</strong>
            <small>
              {side === "CALL" ? <TrendingUp size={13} /> : <TrendingDown size={13} />} de {sideContracts.length} séries {side} no vencimento
            </small>
          </div>
          <div className="kpi-card">
            <span>Volume financeiro {side}</span>
            <strong>{totalVolume > 0 ? formatBRL(totalVolume, 0) : "NÃO DISP."}</strong>
            <small>
              <Database size={13} /> {totalTrades.toLocaleString("pt-BR")} negócios registrados
            </small>
          </div>
          <div className="kpi-card">
            <span>{side} mais líquida</span>
            <strong>{topContract ? topContract.code : "NÃO DISP."}</strong>
            <small className="amber">
              {topContract ? `Strike R$ ${topContract.strike} · Prêmio R$ ${topContract.premium}` : "Selecione outro ativo/vencimento"}
            </small>
          </div>
          <div className="kpi-card">
            <span>Spot de referência ({selectedUnderlying})</span>
            <strong>{formatBRL(spotRef)}</strong>
            <small>
              <ShieldCheck size={13} /> Venc. {formatDateShort(activeExpiration)}
            </small>
          </div>
        </section>

        <section className="panel options-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">SIMULADOR EDUCACIONAL DE PAYOFF NO VENCIMENTO · COMPRA A SECO ({side})</span>
              <h2>
                {studied
                  ? `${studied.code} (${side}) · Strike R$ ${studied.strike} · Prêmio observado R$ ${studied.premium}`
                  : `Selecione um contrato ${side} com último negócio observado`}
              </h2>
            </div>
            {sortedByVolume.length > 0 && (
              <div className="action-group">
                <select
                  className="select-field"
                  value={studied?.code ?? ""}
                  onChange={e => setSelectedStudyCode(e.target.value)}
                  aria-label={`Selecionar contrato ${side} para estudo`}
                >
                  {sortedByVolume.slice(0, 30).map(item => (
                    <option key={item.code} value={item.code}>
                      {item.code} · Strike R$ {item.strike} · Últ. R$ {item.premium} ({item.trades ?? 0} neg.)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="payoff-grid">
            <div className="payoff-metric">
              <span>Strike observado</span>
              <strong>{studied ? `R$ ${studied.strike}` : "NÃO DISP."}</strong>
              <small>{studied ? `${studied.moneyness ?? "n/d"} · Modelo ${studied.style}` : "Sem contrato"}</small>
            </div>
            <div className="payoff-metric">
              <span>Último prêmio pago (custo)</span>
              <strong>{studied ? `R$ ${studied.premium}` : "NÃO DISP."}</strong>
              <small>{studied ? `${studied.premiumPct} do spot · ${studied.asOf}` : "opcoes.net.br"}</small>
            </div>
            <div className="payoff-metric">
              <span>Ponto de equilíbrio (Break-even)</span>
              <strong>{formatBRL(breakEven)}</strong>
              <small>
                {breakEvenDistPct != null
                  ? `${formatSignedPercent(breakEvenDistPct)} em relação ao spot`
                  : side === "CALL"
                    ? "Strike + Prêmio"
                    : "Strike − Prêmio"}
              </small>
            </div>
            <div className="payoff-metric">
              <span>Perda máxima na compra a seco</span>
              <strong className="text-down">{studied?.premiumRaw != null ? `-${formatBRL(studied.premiumRaw)} (-100%)` : "NÃO DISP."}</strong>
              <small>Comprar opções a seco pode perder 100% do prêmio</small>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Cenário do ativo no vencimento</th>
                  <th>Spot simulado</th>
                  <th>Valor intrínseco ({side})</th>
                  <th>Resultado líquido / opção</th>
                  <th>Retorno sobre o prêmio</th>
                </tr>
              </thead>
              <tbody>
                {studied ? (
                  scenarios.map(s => (
                    <tr key={s.movePct}>
                      <td className="mono">{s.movePct === 0 ? "0% (estável)" : `${s.movePct > 0 ? "+" : ""}${s.movePct}%`}</td>
                      <td className="mono">{formatBRL(s.simulatedSpot)}</td>
                      <td className="mono">{formatBRL(s.intrinsic)}</td>
                      <td className={`mono ${(s.netPnl ?? 0) >= 0 ? "text-up" : "text-down"}`}>
                        {s.netPnl != null ? `${s.netPnl >= 0 ? "+" : ""}${formatBRL(s.netPnl)}` : "NÃO DISP."}
                      </td>
                      <td>
                        <Pill tone={s.returnPct == null ? "neutral" : s.returnPct >= 0 ? "up" : "down"}>
                          {formatSignedPercent(s.returnPct)}
                        </Pill>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="empty-cell">
                      Nenhum contrato {side} com preço negociado para {selectedUnderlying} neste vencimento.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="panel-foot">
            <span>
              <BookOpen size={13} /> Estudo teórico no vencimento (desconsidera corretagem, emolumentos, IR e valor extrínseco antes do vencimento). Clique em qualquer linha abaixo para carregar no simulador.
            </span>
            <span className="warning-text">Ambiente exclusivamente educacional — sem execução de ordens.</span>
          </div>
        </section>

        {renderOptionsPanel({ lockedSide: side })}
      </>
    );
  };

  const renderAdrsPanel = (maxRows?: number) => {
    const rows = maxRows ? filteredAdrs.slice(0, maxRows) : filteredAdrs;
    const isLoading = overviewQuery.isLoading || overviewQuery.isFetching;
    return (
      <section className="panel options-panel">
        <div className="print-only-header">
          <h2>ADRs Brasileiras (NYSE / NASDAQ / OTC) — USD/BRL {formatBRL(usdBrlVal)}</h2>
          <p>Gerado em: {new Date().toLocaleString("pt-BR")} · Fonte: Yahoo Finance (referência: br.investing.com/equities/brazil-adrs)</p>
        </div>

        <div className="panel-head">
          <div>
            <span className="eyebrow">ADRS BRASILEIRAS · PARIDADE CAMBIAL E COMPARAÇÃO COM A B3</span>
            <h2>
              Recibos de ações brasileiras no exterior
              {usdBrlVal != null ? ` · Câmbio USD/BRL ${formatBRL(usdBrlVal)}` : ""}
            </h2>
          </div>
          <div className="panel-tools">
            <div className="search-box">
              <Search size={15} />
              <input placeholder="Buscar ADR ou B3" value={adrQuery} onChange={e => setAdrQuery(e.target.value)} />
            </div>
            {!maxRows && (
              <select
                className="select-field"
                value={adrSort}
                onChange={e => setAdrSort(e.target.value as typeof adrSort)}
                aria-label="Ordenar ADRs"
              >
                <option value="spreadDesc">Maior spread |%|</option>
                <option value="changeDesc">Maior alta %</option>
                <option value="volDesc">Maior Vol. 20d</option>
                <option value="volumeDesc">Maior volume</option>
              </select>
            )}
            <button type="button" className="outline-button" onClick={() => exportAdrsCsv(filteredAdrs)} disabled={filteredAdrs.length === 0}>
              <Download size={14} /> CSV
            </button>
            <button type="button" className="outline-button" onClick={() => window.print()}>
              <Printer size={14} /> Imprimir
            </button>
            <a href={INVESTING_ADRS_URL} target="_blank" rel="noopener noreferrer" className="outline-button no-underline">
              <ExternalLink size={14} /> Investing.com
            </a>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ADR</th>
                <th>Bolsa</th>
                <th>Preço (USD)</th>
                <th>Paridade BRL</th>
                <th>Preço B3 Obs.</th>
                <th>Spread vs B3</th>
                <th>Equiv. B3</th>
                <th>RSI 14</th>
                <th>Vol. 20d</th>
                <th>Volume</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="empty-cell">
                    Carregando cotações reais das ADRs brasileiras...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="empty-cell">
                    Nenhuma ADR encontrada para o filtro informado.
                  </td>
                </tr>
              ) : (
                rows.map(adr => (
                  <tr
                    key={adr.symbol}
                    className={adr.b3Equivalent && /^[A-Z]{4}[0-9]{1,2}$/.test(adr.b3Equivalent) ? "clickable-row" : ""}
                    onClick={() => {
                      if (adr.b3Equivalent && /^[A-Z]{4}[0-9]{1,2}$/.test(adr.b3Equivalent)) {
                        handleSelectUnderlying(adr.b3Equivalent);
                        if (active === "ADRs brasileiras") handleNavChange("Scanner de opções");
                      }
                    }}
                    title={adr.b3Equivalent ? `Clique para carregar opções de ${adr.b3Equivalent}` : adr.name}
                  >
                    <td>
                      <div className="asset">
                        <b>{adr.symbol}</b>
                        <span>{adr.name}</span>
                      </div>
                    </td>
                    <td className="mono">{adr.exchange}</td>
                    <td className="mono">
                      {adr.priceUsd}
                      <small className={adr.tone === "up" ? "text-up" : "text-down"}>{adr.change}</small>
                    </td>
                    <td className="mono">
                      {adr.brlParity}
                      {adr.adrRatio != null && <small>{`razão 1:${adr.adrRatio}`}</small>}
                    </td>
                    <td className="mono">{adr.b3ObservedPrice}</td>
                    <td>
                      <Pill tone={adr.spreadPctRaw == null ? "neutral" : adr.spreadPctRaw >= 0 ? "up" : "down"}>
                        {adr.spreadPct}
                      </Pill>
                    </td>
                    <td className="mono">{adr.b3Equivalent ?? "NÃO DISP."}</td>
                    <td>
                      {adr.rsi != null ? (
                        <div className="rsi">
                          <span style={{ "--rsi": `${adr.rsi}%` } as CSSProperties} />
                          <b>{adr.rsi}</b>
                        </div>
                      ) : (
                        <span className="mono">NÃO DISP.</span>
                      )}
                    </td>
                    <td className="mono">{adr.vol}</td>
                    <td className="mono">{adr.volume}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="panel-foot">
          <span>
            <Globe size={13} />{" "}
            {hasLiveAdrs
              ? `${rows.length} de ${displayedAdrs.length} ADRs carregadas · Paridade = (Preço USD × USD/BRL) ÷ razão ADR`
              : "Aguardando cotações de ADRs"}
          </span>
          {maxRows ? (
            <button type="button" className="text-button" onClick={() => handleNavChange("ADRs brasileiras")}>
              Ver todas as {displayedAdrs.length} ADRs <ArrowUpRight size={14} />
            </button>
          ) : (
            <span className="source-tag">Fonte: Yahoo Finance (NYSE/NASDAQ/OTC) + USD/BRL</span>
          )}
        </div>
      </section>
    );
  };

  const renderVolatilityModule = () => {
    const validVols = volatilityItems.map(i => i.volRaw).filter((v): v is number => v != null);
    const avgVol = validVols.length ? validVols.reduce((a, b) => a + b, 0) / validVols.length : null;
    const sortedVols = [...validVols].sort((a, b) => a - b);
    const medianVol = sortedVols.length
      ? sortedVols.length % 2 === 1
        ? sortedVols[Math.floor(sortedVols.length / 2)]
        : (sortedVols[sortedVols.length / 2 - 1] + sortedVols[sortedVols.length / 2]) / 2
      : null;
    const highest = [...volatilityItems].filter(i => i.volRaw != null).sort((a, b) => (b.volRaw ?? 0) - (a.volRaw ?? 0))[0];
    const lowest = [...volatilityItems].filter(i => i.volRaw != null).sort((a, b) => (a.volRaw ?? 999) - (b.volRaw ?? 999))[0];
    const maxVolScale = Math.max(...validVols, 60);

    return (
      <>
        <section className="kpi-grid">
          <div className="kpi-card">
            <span>Volatilidade média (20d anual.)</span>
            <strong>{avgVol != null ? formatNumber(avgVol, "%", 1, 1) : "NÃO DISP."}</strong>
            <small><BarChart3 size={13} /> Base: {validVols.length} ativos ({volScope})</small>
          </div>
          <div className="kpi-card">
            <span>Mediana do grupo</span>
            <strong>{medianVol != null ? formatNumber(medianVol, "%", 1, 1) : "NÃO DISP."}</strong>
            <small><Activity size={13} /> Desvio-padrão logarítmico × √252</small>
          </div>
          <div className="kpi-card">
            <span>Maior volatilidade histórica</span>
            <strong>{highest ? `${highest.symbol} · ${highest.vol}` : "NÃO DISP."}</strong>
            <small className="red"><AlertTriangle size={13} /> {highest?.sector ?? "NÃO DISP."}</small>
          </div>
          <div className="kpi-card">
            <span>Menor volatilidade histórica</span>
            <strong>{lowest ? `${lowest.symbol} · ${lowest.vol}` : "NÃO DISP."}</strong>
            <small><ShieldCheck size={13} /> {lowest?.sector ?? "NÃO DISP."}</small>
          </div>
        </section>

        <section className="panel options-panel">
          <div className="print-only-header">
            <h2>Volatilidade Histórica Anualizada (20 pregões) — Escopo: {volScope}</h2>
            <p>Gerado em: {new Date().toLocaleString("pt-BR")} · Fonte: Fechamentos históricos Yahoo Finance (IV de opções permanece NÃO DISP.)</p>
          </div>

          <div className="panel-head">
            <div>
              <span className="eyebrow">VOLATILIDADE HISTÓRICA (HV 20D ANUALIZADA) · COMPARAÇÃO ENTRE ATIVOS</span>
              <h2>Dispersão de risco histórico em Ações B3 e ADRs</h2>
            </div>
            <div className="panel-tools">
              <div className="search-box">
                <Search size={15} />
                <input placeholder="Filtrar ativo ou setor" value={volQuery} onChange={e => setVolQuery(e.target.value)} />
              </div>
              <div className="segmented">
                {(["B3", "ADRs", "Todos"] as const).map(scope => (
                  <button key={scope} type="button" className={volScope === scope ? "selected" : ""} onClick={() => setVolScope(scope)}>
                    {scope}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="outline-button"
                onClick={() => setVolOrder(prev => (prev === "desc" ? "asc" : "desc"))}
              >
                {volOrder === "desc" ? "Maior → Menor" : "Menor → Maior"}
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={() =>
                  downloadCsv(
                    `volatilidade_historica_${volScope.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`,
                    ["Ativo", "Empresa", "Setor", "Mercado", "Preço", "Variação", "Vol. 20d Anualizada", "Regime", "RSI 14", "Faixa 52s"],
                    volatilityItems.map(i => [
                      i.symbol, i.name, i.sector, i.market, i.price, i.change, i.vol,
                      classifyVolatility(i.volRaw).label, i.rsi ?? "NÃO DISP.", i.range52w,
                    ])
                  )
                }
              >
                <Download size={14} /> CSV
              </button>
              <button type="button" className="outline-button" onClick={() => window.print()}>
                <Printer size={14} /> Imprimir
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ativo</th>
                  <th>Mercado</th>
                  <th>Preço</th>
                  <th>Vol. Histórica 20d</th>
                  <th>Regime</th>
                  <th>RSI 14</th>
                  <th>Faixa 52s</th>
                  <th>IV Opções</th>
                </tr>
              </thead>
              <tbody>
                {volatilityItems.map(item => {
                  const regime = classifyVolatility(item.volRaw);
                  const pctWidth = item.volRaw != null ? Math.min(100, Math.round((item.volRaw / maxVolScale) * 100)) : 0;
                  return (
                    <tr
                      key={item.id}
                      className={item.b3Ticker ? "clickable-row" : ""}
                      onClick={() => {
                        if (item.b3Ticker && /^[A-Z]{4}[0-9]{1,2}$/.test(item.b3Ticker)) {
                          handleSelectUnderlying(item.b3Ticker);
                          handleNavChange("Scanner de opções");
                        }
                      }}
                    >
                      <td>
                        <div className="asset">
                          <b>{item.symbol}</b>
                          <span>{item.name} · {item.sector}</span>
                        </div>
                      </td>
                      <td className="mono">{item.market}</td>
                      <td className="mono">
                        {item.price}
                        <small className={item.tone === "up" ? "text-up" : "text-down"}>{item.change}</small>
                      </td>
                      <td>
                        <div className={`vol-bar ${regime.cls}`}>
                          <span><i style={{ "--vol": `${pctWidth}%` } as CSSProperties} /></span>
                          <b>{item.vol}</b>
                        </div>
                      </td>
                      <td><Pill tone={regime.tone}>{regime.label}</Pill></td>
                      <td className="mono">{item.rsi ?? "NÃO DISP."}</td>
                      <td className="mono">{item.range52w}</td>
                      <td className="mono warning-text">NÃO DISP.</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="panel-foot">
            <span>
              <BarChart3 size={13} /> HV 20d calculada em tempo real sobre os últimos 20 retornos logarítmicos diários (× √252).
            </span>
            <span className="warning-text">
              Volatilidade Implícita (IV) de opções é ofuscada no acesso público do opcoes.net.br e permanece explicitamente NÃO DISP.
            </span>
          </div>
        </section>
      </>
    );
  };

  const renderRankingModule = () => (
    <>
      <div className="module-summary">
        <ShieldCheck size={20} className="summary-icon" />
        <div>
          <strong>Metodologia 100% aberta e baseada em dados históricos observados</strong>
          <p>
            Esta classificação organiza os 19 ativos da B3 por fórmula estatística determinística — não utiliza notas fixas e <b>não representa probabilidade de lucro nem recomendação de compra ou venda</b>.
          </p>
        </div>
        <Pill tone="cyan">Fórmula auditável</Pill>
      </div>

      <section className="panel options-panel">
        <div className="print-only-header">
          <h2>Ranking Estatístico Transparente (Ações B3)</h2>
          <p>Gerado em: {new Date().toLocaleString("pt-BR")} · Critério: {rankingCriterion} · Uso exclusivamente educacional (não representa probabilidade de lucro).</p>
        </div>

        <div className="panel-head">
          <div>
            <span className="eyebrow">RANKING ESTATÍSTICO · CLASSIFICAÇÃO COM PESOS EXPLÍCITOS</span>
            <h2>Classificação estatística das ações B3 ({rankedStocks.length} ativos)</h2>
          </div>
          <div className="panel-tools">
            <select
              className="select-field"
              value={rankingCriterion}
              onChange={e => setRankingCriterion(e.target.value as typeof rankingCriterion)}
              aria-label="Critério de ordenação do ranking"
            >
              <option value="score">Score Estatístico (fórmula aberta)</option>
              <option value="changeDesc">Maior alta diária (%)</option>
              <option value="changeAsc">Maior queda diária (%)</option>
              <option value="rsiAsc">Menor RSI 14 (mais sobrevendido)</option>
              <option value="volDesc">Maior Volatilidade 20d</option>
              <option value="volumeDesc">Maior Volume negociado</option>
            </select>
            <button type="button" className="outline-button" onClick={() => exportRankingCsv(rankedStocks)}>
              <Download size={14} /> CSV
            </button>
            <button type="button" className="outline-button" onClick={() => window.print()}>
              <Printer size={14} /> Imprimir
            </button>
          </div>
        </div>

        <div className="formula-grid">
          <div className="formula-card">
            <span>35% · MOMENTO (M)</span>
            <strong>Variação diária</strong>
            <p>Normaliza a variação observada entre -5% (0) e +5% (100).</p>
          </div>
          <div className="formula-card">
            <span>30% · EQUILÍBRIO RSI (R)</span>
            <strong>RSI(14) construtivo</strong>
            <p>Pontua maior proximidade da região central (55) e penaliza extremos.</p>
          </div>
          <div className="formula-card">
            <span>20% · POSIÇÃO 52S (52s)</span>
            <strong>Faixa de 52 semanas</strong>
            <p>Posição relativa entre a mínima (0) e a máxima (100) das últimas 52 semanas.</p>
          </div>
          <div className="formula-card">
            <span>15% · LIQUIDEZ (V)</span>
            <strong>Volume logarítmico</strong>
            <p>Escala logarítmica do volume diário em relação ao grupo observado.</p>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Ativo</th>
                <th>Preço</th>
                <th>RSI 14</th>
                <th>Posição 52s</th>
                <th>Vol. 20d</th>
                <th>Volume</th>
                <th>Sub-índices (M · R · 52s · V)</th>
                <th>Score Estatístico</th>
              </tr>
            </thead>
            <tbody>
              {rankedStocks.map((stock, idx) => (
                <tr
                  key={stock.ticker}
                  className="clickable-row"
                  onClick={() => {
                    handleSelectUnderlying(stock.ticker);
                    handleNavChange("Scanner de opções");
                  }}
                >
                  <td className="mono">#{idx + 1}</td>
                  <td>
                    <div className="asset">
                      <b>{stock.ticker}</b>
                      <span>{stock.name} · {stock.sector}</span>
                    </div>
                  </td>
                  <td className="mono">
                    {stock.price}
                    <small className={stock.tone === "up" ? "text-up" : "text-down"}>{stock.change}</small>
                  </td>
                  <td className="mono">{stock.rsi ?? "NÃO DISP."}</td>
                  <td className="mono">{stock.position52w != null ? `${stock.position52w}%` : "NÃO DISP."}</td>
                  <td className="mono">{stock.vol}</td>
                  <td className="mono">{stock.volume}</td>
                  <td className="mono">
                    {stock.momentumScore} · {stock.rsiScore} · {stock.rangeScore} · {stock.volumeScore}
                  </td>
                  <td>
                    <div className="score">
                      <strong>{stock.compositeScore}</strong>
                      <span>
                        <i style={{ "--score": `${stock.compositeScore}%` } as CSSProperties} />
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel-foot">
          <span><BookOpen size={13} /> Clique em qualquer ativo para consultar sua cadeia de opções no Scanner de opções.</span>
          <span className="warning-text">Classificação estatística educacional — não representa probabilidade de lucro.</span>
        </div>
      </section>
    </>
  );

  const renderQualityAuditModule = () => {
    const report = auditQuery.data;
    const isAuditing = auditQuery.isLoading || auditQuery.isFetching;
    return (
      <>
        <div className="module-summary">
          <ClipboardCheck size={20} className="summary-icon" />
          <div>
            <strong>Ponto 6 — Auditoria de qualidade das integrações existentes (sem novas APIs)</strong>
            <p>
              Verificação ao vivo de qual fonte realmente responde, quais campos vêm preenchidos, data/hora efetiva, natureza do dado (histórico/atrasado/bloqueado), autorização de uso e dependência de dados fixos nos 8 módulos.
            </p>
          </div>
          <div className="action-group">
            <button type="button" className="outline-button" onClick={() => auditQuery.refetch()} disabled={isAuditing}>
              <RefreshCw size={14} /> {isAuditing ? "Auditando..." : "Reexecutar auditoria"}
            </button>
            <button type="button" className="outline-button" onClick={() => window.print()}>
              <Printer size={14} /> Imprimir relatório
            </button>
          </div>
        </div>

        {report ? (
          <>
            <section className="kpi-grid">
              <div className="kpi-card">
                <span>Fontes respondendo ao vivo</span>
                <strong>{report.summary.activeSources}/{report.summary.totalSources}</strong>
                <small><CheckCircle2 size={13} /> Auditado em {formatDate(report.auditedAt)}</small>
              </div>
              <div className="kpi-card">
                <span>Cobertura B3 ao vivo</span>
                <strong>{report.summary.equitiesLive}/{report.summary.equitiesTotal}</strong>
                <small><Activity size={13} /> Ações com preço, RSI e Vol. 20d</small>
              </div>
              <div className="kpi-card">
                <span>Cobertura ADRs ao vivo</span>
                <strong>{report.summary.adrsLive}/{report.summary.adrsTotal}</strong>
                <small><Globe size={13} /> NYSE / NASDAQ / OTC + paridade BRL</small>
              </div>
              <div className="kpi-card">
                <span>Módulos 100% dinâmicos</span>
                <strong>{report.summary.modulesWithoutFixedData}/{report.summary.totalModules}</strong>
                <small className="amber"><ShieldCheck size={13} /> Restantes exibem NÃO DISP. onde restrito</small>
              </div>
            </section>

            <section className="source-cards">
              {report.sources.map(src => (
                <div key={src.id} className="source-card">
                  <div className="source-card-head">
                    <div>
                      <h3>{src.name}</h3>
                      <span className="eyebrow">{src.scope}</span>
                    </div>
                    <Pill
                      tone={
                        src.status === "operacional"
                          ? "up"
                          : src.status === "parcial"
                            ? "cyan"
                            : "down"
                      }
                    >
                      {src.status.toUpperCase()} {src.latencyMs > 0 ? `· ${src.latencyMs}ms` : ""}
                    </Pill>
                  </div>

                  <p>{src.coverageSummary}</p>

                  <dl className="audit-meta-grid">
                    <div>
                      <dt>Responde?</dt>
                      <dd>{src.responding ? "Sim — resposta ativa verificada" : "Não — indisponível ou bloqueada"}</dd>
                    </div>
                    <div>
                      <dt>Data/hora efetiva</dt>
                      <dd className="mono">{src.effectiveAsOf ? formatDate(src.effectiveAsOf) : "NÃO DISP."}</dd>
                    </div>
                    <div>
                      <dt>Natureza do dado</dt>
                      <dd>{src.dataClassification}</dd>
                    </div>
                    <div>
                      <dt>Autorização de uso</dt>
                      <dd>{src.authorizationStatus}</dd>
                    </div>
                  </dl>

                  {src.populatedFields.length > 0 && (
                    <>
                      <div className="eyebrow mt-3">CAMPOS PREENCHIDOS</div>
                      <ul className="audit-list">
                        {src.populatedFields.map(field => <li key={field}>{field}</li>)}
                      </ul>
                    </>
                  )}

                  {src.missingFields.length > 0 && (
                    <>
                      <div className="eyebrow mt-3">CAMPOS AUSENTES / RESTRITOS</div>
                      <ul className="audit-list missing">
                        {src.missingFields.map(field => <li key={field}>{field}</li>)}
                      </ul>
                    </>
                  )}
                </div>
              ))}
            </section>

            <section className="panel options-panel">
              <div className="print-only-header">
                <h2>Auditoria dos 8 Módulos — Dependência de Dados Fixos (Ponto 6)</h2>
                <p>Auditado em: {formatDate(report.auditedAt)}</p>
              </div>
              <div className="panel-head">
                <div>
                  <span className="eyebrow">CRITÉRIO 6 · DEPENDÊNCIA DE DADOS FIXOS POR MÓDULO</span>
                  <h2>Situação real dos 8 módulos de Especulação de Mercado</h2>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Módulo</th>
                      <th>Objetivo</th>
                      <th>Fontes primárias</th>
                      <th>Dependência de dados fixos</th>
                      <th>Observação técnica</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.modules.map(mod => (
                      <tr key={mod.moduleName}>
                        <td className="mono"><b>{mod.moduleName}</b></td>
                        <td>{mod.purpose}</td>
                        <td className="mono">{mod.primarySources.join(" · ")}</td>
                        <td>
                          <Pill tone={mod.fixedDataDependency === "Nenhuma (100% dinâmico)" ? "up" : "cyan"}>
                            {mod.fixedDataDependency}
                          </Pill>
                        </td>
                        <td className="whitespace-normal">{mod.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="panel-foot">
                <span><CheckCircle2 size={13} /> Todos os 8 módulos operam com fontes reais ou marcam explicitamente NÃO DISP.</span>
                <span className="source-tag">Nenhuma nova API adicionada nesta etapa (conforme Ponto 6)</span>
              </div>
            </section>
          </>
        ) : (
          <section className="panel">
            <div className="empty-cell">Executando auditoria ao vivo nas 5 fontes de dados...</div>
          </section>
        )}
      </>
    );
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">EM</div>
          <div>
            <strong>Especulação de Mercado</strong>
            <span>RESEARCH DESK</span>
          </div>
          <button type="button" className="sidebar-close" onClick={() => setSidebarOpen(false)}>
            <X size={17} />
          </button>
        </div>

        <div className="workspace-label">8 MÓDULOS DE PESQUISA</div>
        <nav>
          {EIGHT_MODULES.map(({ id, label, Icon }, index) => (
            <button
              key={id}
              type="button"
              className={active === id ? "nav-item active" : "nav-item"}
              onClick={() => handleNavChange(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
              <span className="module-badge">0{index + 1}</span>
            </button>
          ))}
        </nav>

        <div className="workspace-label">PAPER TRADING · B3</div>
        <nav>
          <button
            type="button"
            className={active === "Simulação de Operações" ? "nav-item active" : "nav-item"}
            onClick={() => handleNavChange("Simulação de Operações")}
          >
            <Briefcase size={17} />
            <span>Simulação de Operações</span>
            <span className="module-badge">SIM</span>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="source-mini">
            <span className={`status-dot ${hasLiveOpcoesNet || hasLiveMarket ? "connected" : ""}`} />{" "}
            {auditQuery.data
              ? `${auditQuery.data.summary.activeSources}/${auditQuery.data.summary.totalSources} fontes ativas`
              : hasLiveOpcoesNet && hasLiveAdrs
                ? "Fontes ao vivo"
                : "Verificando fontes"}
            <div>B3 · ADRs · BCB · opcoes.net.br</div>
          </div>
          <button
            type="button"
            className={active === "Auditoria & Fontes" ? "nav-item active" : "nav-item"}
            onClick={() => handleNavChange("Auditoria & Fontes")}
          >
            <ClipboardCheck size={17} />
            <span>Auditoria & Fontes</span>
          </button>
        </div>
      </aside>

      <main className="main-area">
        <OfflineIndicator />
        <header className="topbar">
          <button type="button" className="mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
            <Menu size={20} />
          </button>
          <div className="breadcrumb">
            <span>Especulação de Mercado</span>
            <b>/</b>
            <strong>{active}</strong>
          </div>
          <div className="top-actions">
            <ConnectionStatusBadge />
            <div className="market-state">
              <span className={`status-dot ${hasLiveOpcoesNet || hasLiveMarket ? "connected" : ""}`} />{" "}
              B3 · ADRs · opcoes.net.br <small>{timestamp}</small>
            </div>
            <PWAInstallButton />
            {active !== "Simulação de Operações" && (
              <button
                type="button"
                className="outline-button"
                onClick={() => handleNavChange("Simulação de Operações")}
              >
                <Briefcase size={14} /> Simulador B3
              </button>
            )}
            <button
              type="button"
              className="outline-button"
              onClick={() => handleNavChange("Auditoria & Fontes")}
            >
              <ClipboardCheck size={14} /> Auditoria (Ponto 6)
            </button>
          </div>
        </header>

        <div className="content">
          {active !== "Dashboard" && (
            <div className="section-heading">
              <div>
                <div className="eyebrow">
                  {active === "Simulação de Operações"
                    ? "SIMULADOR DE OPERAÇÕES EM OPÇÕES B3 · PAPER TRADING EDUCACIONAL"
                    : activeModuleMeta
                      ? `MÓDULO DE PESQUISA · SOMENTE LEITURA`
                      : "AUDITORIA DE INTEGRAÇÕES · PONTO 6"}
                </div>
                <h1>{active === "Simulação de Operações" ? "Simulador de Operações em Opções B3" : active}</h1>
                <p>
                  {active === "Simulação de Operações"
                    ? "Paper trading educacional com cotações reais/atrasadas, gregas Black-Scholes-Merton, custos B3, gestão de risco e auditoria completa. Nenhuma ordem é enviada à corretora."
                    : activeModuleMeta
                      ? activeModuleMeta.subtitle
                      : "Diagnóstico real das fontes integradas, timestamps efetivos, autorizações e dependência de dados fixos."}
                </p>
              </div>
              {active !== "Auditoria & Fontes" && (
                <button type="button" className="outline-button" onClick={() => handleNavChange("Auditoria & Fontes")}>
                  <ClipboardCheck size={15} /> Ver auditoria das fontes
                </button>
              )}
            </div>
          )}

          {active === "Dashboard" && (
            <>
              <section className="hero-row">
                <div>
                  <div className="eyebrow">
                    <span className="live-dot" /> MÓDULO 01 · RESUMO DE INDICADORES, FONTES E ATUALIZAÇÃO
                  </div>
                  <p className="hero-sub mt-2">
                    Radar multiativo de ações B3, ADRs brasileiras na NYSE/NASDAQ, macro oficial (BCB) e cadeia real de opções via opcoes.net.br.
                  </p>
                </div>
                <div className="hero-meta">
                  <span>Última atualização efetiva</span>
                  <strong>{timestamp}</strong>
                  <small>B3 + ADRs (Yahoo/BRAPI) · Macro (BCB) · Opções (opcoes.net.br)</small>
                </div>
              </section>

              {showNotice && (
                <div className="notice">
                  <ShieldCheck size={17} />
                  <div>
                    <strong>8 módulos organizados e auditoria do Ponto 6 ativa</strong>
                    <span>
                      Ações B3 ({displayedStocks.filter(s => s.isLive).length}/{displayedStocks.length}), ADRs brasileiras ({displayedAdrs.filter(a => a.isLive).length}/{displayedAdrs.length}), macro do Banco Central e opções de {selectedUnderlying} ({opcoesNetQuery.data?.tradedContracts ?? 0} séries negociadas) em modo somente leitura.
                    </span>
                  </div>
                  <button type="button" onClick={() => setShowNotice(false)}>Entendi</button>
                </div>
              )}

              <section className="macro-strip">
                <div className="macro-title">
                  <span className="eyebrow">PAINEL MACRO · {macroSourceTag}</span>
                  <strong>Contexto que move o prêmio</strong>
                </div>
                <div className="macro-item">
                  <span>Ibovespa</span>
                  <strong>{ibovVal != null ? `${formatNumber(ibovVal, " pts", 0, 0)}` : "NÃO DISP."}</strong>
                  <Pill tone={ibovChange == null ? "cyan" : ibovChange >= 0 ? "up" : "down"}>
                    {ibovChange != null ? formatSignedPercent(ibovChange) : "IBOV"}
                  </Pill>
                </div>
                <div className="macro-item">
                  <span>Selic</span>
                  <strong>{formatNumber(selicVal, "% a.a.", 2, 2)}</strong>
                  <Pill tone="cyan">{macroSourceTag}</Pill>
                </div>
                <div className="macro-item">
                  <span>IPCA 12m</span>
                  <strong>{formatNumber(ipcaVal, "%", 2, 2)}</strong>
                  <Pill tone="cyan">{macroSourceTag}</Pill>
                </div>
                <div className="macro-item">
                  <span>IGP-M mês</span>
                  <strong>{formatNumber(igpmVal, "%", 2, 2)}</strong>
                  <Pill tone="cyan">{macroSourceTag}</Pill>
                </div>
                <div className="macro-item">
                  <span>Dólar (USD/BRL)</span>
                  <strong>{formatBRL(usdBrlVal)}</strong>
                  <Pill tone="cyan">Paridade ADR</Pill>
                </div>
              </section>

              <section className="kpi-grid">
                <div className="kpi-card">
                  <span>Ações B3 observadas</span>
                  <strong>{displayedStocks.filter(s => s.isLive).length}/{displayedStocks.length}</strong>
                  <small><ArrowUpRight size={13} /> RSI 14 e Vol. 20d calculados</small>
                  <MiniLine values={[10, 15, 12, 18, 17, 23, 24]} />
                </div>
                <div className="kpi-card">
                  <span>ADRs brasileiras</span>
                  <strong>{hasLiveAdrs ? `${displayedAdrs.filter(a => a.isLive).length}/${displayedAdrs.length}` : "NÃO DISP."}</strong>
                  <small className="amber"><Globe size={13} /> Paridade BRL + spread vs B3</small>
                  <MiniLine values={[22, 24, 23, 28, 27, 31, 33]} tone="green" />
                </div>
                <div className="kpi-card">
                  <span>Opções negociadas ({selectedUnderlying})</span>
                  <strong>{hasLiveOpcoesNet ? opcoesNetQuery.data?.tradedContracts : "NÃO DISP."}</strong>
                  <small>
                    <Database size={13} />{" "}
                    {hasLiveOpcoesNet ? `venc. ${formatDateShort(activeExpiration)} (${expirations.length} vencs.)` : "opcoes.net.br"}
                  </small>
                  <MiniLine values={[18, 21, 19, 22, 20, 28, 27]} />
                </div>
                <div className="kpi-card">
                  <span>Auditoria de fontes (Ponto 6)</span>
                  <strong>
                    {auditQuery.data
                      ? `${auditQuery.data.summary.activeSources}/${auditQuery.data.summary.totalSources} ativas`
                      : "..."}
                  </strong>
                  <small>
                    <ClipboardCheck size={13} />{" "}
                    {auditQuery.data
                      ? `${auditQuery.data.summary.modulesWithoutFixedData}/8 módulos 100% dinâmicos`
                      : "Auditando fontes..."}
                  </small>
                  <MiniLine values={[8, 11, 10, 14, 15, 17, 19]} tone="green" />
                </div>
              </section>

              <section className="dashboard-grid">
                <div className="panel ranking-panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">AÇÕES BRASIL (B3) · CLIQUE PARA VER OPÇÕES</span>
                      <h2>Resumo de ações monitoradas</h2>
                    </div>
                    <div className="action-group">
                      <div className="search-box">
                        <Search size={14} />
                        <input placeholder="Filtrar ação ou setor" value={stockQuery} onChange={e => setStockQuery(e.target.value)} />
                      </div>
                      <button type="button" className="text-button" onClick={() => handleNavChange("Scanner de ações")}>
                        Abrir Scanner <ArrowUpRight size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Ativo</th>
                          <th>Direção</th>
                          <th>Preço</th>
                          <th>RSI 14</th>
                          <th>Vol. 20d</th>
                          <th>Volume</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStocks.slice(0, 10).map(stock => (
                          <tr
                            key={stock.ticker}
                            className={`clickable-row ${selectedUnderlying === stock.ticker ? "selected-row" : ""}`}
                            onClick={() => handleSelectUnderlying(stock.ticker)}
                            title={`Carregar opções de ${stock.ticker}`}
                          >
                            <td>
                              <div className="asset">
                                <b>{stock.ticker}</b>
                                <span>{stock.sector}</span>
                              </div>
                            </td>
                            <td>
                              <Pill tone={stock.tone === "up" ? "up" : "down"}>
                                {stock.tone === "up" ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />} {stock.direction}
                              </Pill>
                            </td>
                            <td className="mono">
                              {stock.price}
                              <small className={stock.tone === "up" ? "text-up" : "text-down"}>{stock.change}</small>
                            </td>
                            <td>
                              {stock.rsi != null ? (
                                <div className="rsi">
                                  <span style={{ "--rsi": `${stock.rsi}%` } as CSSProperties} />
                                  <b>{stock.rsi}</b>
                                </div>
                              ) : (
                                <span className="mono">NÃO DISP.</span>
                              )}
                            </td>
                            <td className="mono">{stock.vol}</td>
                            <td className="mono">{stock.volume}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="panel-foot">
                    <span><Activity size={13} /> Exibindo 10 de {displayedStocks.length} ações B3</span>
                    <button type="button" className="text-button" onClick={() => handleNavChange("Scanner de ações")}>
                      Ver todas as {displayedStocks.length} ações <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>

                <div className="panel catalyst-panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">AUDITORIA INICIAL · PONTO 6</span>
                      <h2>Status real das fontes integradas</h2>
                    </div>
                  </div>
                  <div className="signal-list">
                    {auditQuery.data ? (
                      auditQuery.data.sources.map(src => (
                        <div key={src.id} className="signal">
                          <span className={`signal-icon ${src.status === "operacional" ? "up" : src.status === "parcial" ? "amber" : "down"}`}>
                            {src.status === "operacional" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                          </span>
                          <div>
                            <strong>{src.name}</strong>
                            <p>{src.coverageSummary}</p>
                            <small>{src.dataClassification} · {src.effectiveAsOf ? formatDate(src.effectiveAsOf) : "NÃO DISP."}</small>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="empty-cell">Auditando fontes ao vivo...</div>
                    )}
                  </div>
                  <button type="button" className="full-link" onClick={() => handleNavChange("Auditoria & Fontes")}>
                    Abrir relatório completo (Ponto 6) <ArrowUpRight size={15} />
                  </button>
                </div>
              </section>

              {renderAdrsPanel(8)}
              {renderOptionsPanel({ maxRows: 20 })}
            </>
          )}

          {active === "Scanner de ações" && (
            <section className="panel options-panel">
              <div className="print-only-header">
                <h2>Scanner de Ações B3 ({filteredStocks.length} ativos)</h2>
                <p>Gerado em: {new Date().toLocaleString("pt-BR")} · Fontes: Yahoo Finance + BRAPI</p>
              </div>

              <div className="panel-head">
                <div>
                  <span className="eyebrow">AÇÕES B3 · HISTÓRICO, TENDÊNCIAS E INDICADORES TÉCNICOS</span>
                  <h2>{filteredStocks.length} de {displayedStocks.length} ações monitoradas</h2>
                </div>
                <div className="panel-tools">
                  <div className="search-box">
                    <Search size={15} />
                    <input placeholder="Buscar ticker, empresa ou setor" value={stockQuery} onChange={e => setStockQuery(e.target.value)} />
                  </div>
                  <select
                    className="select-field"
                    value={stockSort}
                    onChange={e => setStockSort(e.target.value as typeof stockSort)}
                    aria-label="Ordenar ações"
                  >
                    <option value="changeDesc">Maior variação %</option>
                    <option value="rsiDesc">Maior RSI 14</option>
                    <option value="volDesc">Maior Vol. 20d</option>
                    <option value="volumeDesc">Maior Volume</option>
                    <option value="tickerAsc">Ticker (A–Z)</option>
                  </select>
                  <button type="button" className="outline-button" onClick={() => exportStocksCsv(filteredStocks)}>
                    <Download size={14} /> CSV
                  </button>
                  <button type="button" className="outline-button" onClick={() => window.print()}>
                    <Printer size={14} /> Imprimir
                  </button>
                  <a href={INVESTING_EQUITIES_URL} target="_blank" rel="noopener noreferrer" className="outline-button no-underline">
                    <ExternalLink size={14} /> Investing.com
                  </a>
                </div>
              </div>

              <div className="options-controls">
                <div className="segmented">
                  {(["Todos", "Alta", "Baixa", "RSI>=70", "RSI<=30"] as const).map(f => (
                    <button key={f} type="button" className={stockTrendFilter === f ? "selected" : ""} onClick={() => setStockTrendFilter(f)}>
                      {f === "RSI>=70" ? "RSI ≥ 70" : f === "RSI<=30" ? "RSI ≤ 30" : f}
                    </button>
                  ))}
                </div>
                <span className="eyebrow">CLIQUE EM QUALQUER PAPEL PARA ABRIR SUAS OPÇÕES</span>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ativo</th>
                      <th>Direção</th>
                      <th>Preço</th>
                      <th>RSI 14</th>
                      <th>Vol. 20d</th>
                      <th>Volume</th>
                      <th>Faixa 52s</th>
                      <th>Posição 52s</th>
                      <th>Fonte</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStocks.map(stock => (
                      <tr
                        key={stock.ticker}
                        className="clickable-row"
                        onClick={() => {
                          handleSelectUnderlying(stock.ticker);
                          handleNavChange("Scanner de opções");
                        }}
                      >
                        <td>
                          <div className="asset">
                            <b>{stock.ticker}</b>
                            <span>{stock.name} · {stock.sector}</span>
                          </div>
                        </td>
                        <td>
                          <Pill tone={stock.tone === "up" ? "up" : "down"}>
                            {stock.tone === "up" ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />} {stock.direction}
                          </Pill>
                        </td>
                        <td className="mono">
                          {stock.price}
                          <small className={stock.tone === "up" ? "text-up" : "text-down"}>{stock.change}</small>
                        </td>
                        <td>
                          {stock.rsi != null ? (
                            <div className="rsi">
                              <span style={{ "--rsi": `${stock.rsi}%` } as CSSProperties} />
                              <b>{stock.rsi}</b>
                            </div>
                          ) : (
                            <span className="mono">NÃO DISP.</span>
                          )}
                        </td>
                        <td className="mono">{stock.vol}</td>
                        <td className="mono">{stock.volume}</td>
                        <td className="mono">{stock.range52w}</td>
                        <td className="mono">{stock.position52w != null ? `${stock.position52w}%` : "NÃO DISP."}</td>
                        <td className="mono">{stock.sourceLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="panel-foot">
                <span><Activity size={13} /> RSI(14) e Volatilidade 20d calculados sobre fechamentos reais dos últimos 3 meses.</span>
                <span className="source-tag">Atualização efetiva: {timestamp}</span>
              </div>
            </section>
          )}

          {active === "ADRs brasileiras" && renderAdrsPanel()}
          {active === "Scanner de opções" && renderOptionsPanel()}
          {active === "Análise CALL" && renderCallOrPutStudy("CALL")}
          {active === "Análise PUT" && renderCallOrPutStudy("PUT")}
          {active === "Volatilidade" && renderVolatilityModule()}
          {active === "Ranking" && renderRankingModule()}
          {active === "Simulação de Operações" && (
            <OptionsPaperSimulator
              initialMonitorSeeds={pendingMonitorSeeds}
              onConsumeInitialMonitorSeeds={() => setPendingMonitorSeeds([])}
            />
          )}
          {active === "Auditoria & Fontes" && renderQualityAuditModule()}
        </div>

        {showDisclaimer && (
          <div className="bottom-disclaimer">
            <BookOpen size={15} />
            <span>
              Pesquisa educacional de mercado em modo somente leitura. Sem execução de ordens nem recomendação de investimento. Comprar opções a seco pode resultar em perda de 100% do prêmio pago.
            </span>
            <button type="button" onClick={() => setShowDisclaimer(false)} aria-label="Fechar aviso">×</button>
          </div>
        )}
      </main>
    </div>
  );
}
