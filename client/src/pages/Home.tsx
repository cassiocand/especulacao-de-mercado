import { type CSSProperties, type FormEvent, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Bell, BookOpen, CircleHelp,
  Clock3, Database, Download, ExternalLink, FileText, Gauge, Globe, Layers3, Menu, Printer,
  RefreshCw, Search, ShieldCheck, SlidersHorizontal, TrendingDown, TrendingUp, X,
} from "lucide-react";

const baseStocks = [
  { ticker: "VALE3", name: "Vale ON", sector: "Mineração", direction: "Alta", price: "R$ 67,89", change: "+2,84%", rsi: 61, vol: "34,8%", score: 82, tone: "up" },
  { ticker: "PETR4", name: "Petrobras PN", sector: "Petróleo", direction: "Alta", price: "R$ 38,42", change: "+1,92%", rsi: 57, vol: "29,1%", score: 76, tone: "up" },
  { ticker: "B3SA3", name: "B3 ON", sector: "Financeiro", direction: "Baixa", price: "R$ 12,18", change: "-2,17%", rsi: 42, vol: "25,6%", score: 71, tone: "down" },
  { ticker: "MGLU3", name: "Magazine Luiza", sector: "Varejo", direction: "Baixa", price: "R$ 8,06", change: "-3,48%", rsi: 36, vol: "58,2%", score: 68, tone: "down" },
  { ticker: "ITUB4", name: "Itaú Unibanco", sector: "Bancos", direction: "Alta", price: "R$ 31,55", change: "+0,74%", rsi: 54, vol: "21,4%", score: 64, tone: "up" },
  { ticker: "SUZB3", name: "Suzano", sector: "Papel e celulose", direction: "Alta", price: "R$ 56,20", change: "+0,38%", rsi: 51, vol: "31,6%", score: 59, tone: "up" },
] as const;

const quickUnderlyings = [
  "VALE3", "PETR4", "B3SA3", "MGLU3", "ITUB4", "SUZB3", "BBAS3", "BOVA11",
  "AXIA3", "EQTL3", "CPLE3", "ENEV3", "EGIE3", "ENGI11", "SBSP3",
] as const;

const INVESTING_EQUITIES_URL = "https://br.investing.com/equities";
const INVESTING_ADRS_URL = "https://br.investing.com/equities/brazil-adrs";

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
  volume: string;
  range52w: string;
  tone: "up" | "down";
  sourceLabel: string;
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
  change: string;
  tone: "up" | "down";
  direction: "Alta" | "Baixa";
  brlParity: string;
  rsi: number | null;
  vol: string;
  volume: string;
  range52w: string;
  asOf: string;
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

const fallbackOptions: OptionRow[] = [
  { code: "VALEA690", asset: "VALE3", type: "CALL", style: "A", moneyness: "OTM", strike: "67,89", strikeRaw: 67.89, distance: "+0,00%", expiry: "15/01/27", premium: "0,24", premiumRaw: 0.24, premiumPct: "0,35%", trades: 42, volume: "R$ 8.500", volumeRaw: 8500, asOf: "NÃO DISP.", iv: "31,6%", delta: "0,48", liquidity: "Alta", isLive: false },
  { code: "PETRM390", asset: "PETR4", type: "CALL", style: "A", moneyness: "OTM", strike: "39,00", strikeRaw: 39.0, distance: "+1,51%", expiry: "19/02/27", premium: "0,86", premiumRaw: 0.86, premiumPct: "2,24%", trades: 28, volume: "R$ 5.240", volumeRaw: 5240, asOf: "NÃO DISP.", iv: "28,4%", delta: "0,42", liquidity: "Média", isLive: false },
  { code: "B3SAX120", asset: "B3SA3", type: "PUT", style: "E", moneyness: "OTM", strike: "12,00", strikeRaw: 12.0, distance: "-1,48%", expiry: "16/01/27", premium: "0,31", premiumRaw: 0.31, premiumPct: "2,55%", trades: 15, volume: "R$ 3.180", volumeRaw: 3180, asOf: "NÃO DISP.", iv: "26,9%", delta: "-0,39", liquidity: "Média", isLive: false },
  { code: "MGLUX805", asset: "MGLU3", type: "PUT", style: "E", moneyness: "OTM", strike: "8,00", strikeRaw: 8.0, distance: "-0,74%", expiry: "20/02/27", premium: "0,44", premiumRaw: 0.44, premiumPct: "5,46%", trades: 6, volume: "R$ 920", volumeRaw: 920, asOf: "NÃO DISP.", iv: "61,2%", delta: "-0,34", liquidity: "Baixa", isLive: false },
];

const nav = [
  ["Dashboard", Gauge],
  ["Scanner de ações", Activity],
  ["ADRs Brasileiras", Globe],
  ["Scanner de opções", Layers3],
  ["Análise CALL", TrendingUp],
  ["Análise PUT", TrendingDown],
  ["Volatilidade", BarChart3],
  ["Ranking", ArrowUpRight],
  ["Posições simuladas", FileText],
  ["Alertas", Bell],
  ["Fontes", Database],
] as const;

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
      row.iv, row.delta, row.liquidity, row.isLive ? "opcoes.net.br" : "Fallback demonstrativo",
    ])
  );
}

function exportAdrsCsv(rows: AdrRow[]) {
  downloadCsv(
    `adrs_brasileiras_${new Date().toISOString().slice(0, 10)}.csv`,
    ["ADR", "Empresa", "Setor", "Bolsa", "Preço (USD)", "Variação", "Equiv. B3", "Paridade BRL", "RSI 14", "Vol 20d", "Volume", "Faixa 52s"],
    rows.map(r => [
      r.symbol, r.name, r.sector, r.exchange, r.priceUsd, r.change,
      r.b3Equivalent ?? "NÃO DISP.", r.brlParity, r.rsi ?? "NÃO DISP.", r.vol, r.volume, r.range52w,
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

export default function Home() {
  const [active, setActive] = useState("Dashboard");
  const [selectedUnderlying, setSelectedUnderlying] = useState("VALE3");
  const [customTicker, setCustomTicker] = useState("");
  const [tickerError, setTickerError] = useState("");
  const [selectedExpiration, setSelectedExpiration] = useState("");
  const [filter, setFilter] = useState<"Todos" | "CALL" | "PUT">("Todos");
  const [moneynessFilter, setMoneynessFilter] = useState<"Todos" | "ITM" | "ATM" | "OTM">("Todos");
  const [onlyTraded, setOnlyTraded] = useState(true);
  const [query, setQuery] = useState("");
  const [stockQuery, setStockQuery] = useState("");
  const [adrQuery, setAdrQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNotice, setShowNotice] = useState(true);
  const [showDisclaimer, setShowDisclaimer] = useState(true);

  const marketQuery = trpc.market.snapshot.useQuery(
    { symbols: baseStocks.map(stock => stock.ticker) },
    { retry: false, staleTime: 120_000 }
  );

  const overviewQuery = trpc.market.equitiesOverview.useQuery(undefined, {
    retry: false,
    staleTime: 180_000,
  });

  const opcoesNetQuery = trpc.market.opcoesNet.useQuery(
    { underlying: selectedUnderlying, expirationDate: selectedExpiration || undefined },
    { retry: false, staleTime: 300_000 }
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

  const handleNavChange = (label: string) => {
    setActive(label);
    setSidebarOpen(false);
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
        const isUp = (changeNum ?? 0) >= 0;
        const range52w =
          eq.low52w != null && eq.high52w != null
            ? `${formatNumber(eq.low52w, "", 2, 2)} – ${formatNumber(eq.high52w, "", 2, 2)}`
            : "NÃO DISP.";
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
          vol: eq.volatility20d != null ? formatNumber(eq.volatility20d, "%", 1, 1) : "NÃO DISP.",
          volume: formatCompactVolume(brapiMatch?.volume ?? eq.volume),
          range52w,
          tone: isUp ? "up" : "down",
          sourceLabel: brapiMatch ? "BRAPI + Yahoo" : "Yahoo B3",
          isLive: priceNum != null,
        };
      });
    }

    return baseStocks.map(stock => {
      const live = marketQuery.data?.stocks.find(item => item.symbol === stock.ticker);
      if (!live) {
        return {
          ticker: stock.ticker,
          name: stock.name,
          sector: stock.sector,
          direction: stock.direction,
          price: stock.price,
          priceRaw: null,
          change: stock.change,
          changeRaw: null,
          rsi: stock.rsi,
          vol: stock.vol,
          volume: "NÃO DISP.",
          range52w: "NÃO DISP.",
          tone: stock.tone,
          sourceLabel: "Fallback",
          isLive: false,
        };
      }
      const change = live.changePercent ?? 0;
      return {
        ticker: stock.ticker,
        name: live.name || stock.name,
        sector: stock.sector,
        direction: change >= 0 ? "Alta" : "Baixa",
        price: formatBRL(live.price),
        priceRaw: live.price,
        change: formatSignedPercent(change),
        changeRaw: change,
        rsi: null,
        vol: "NÃO DISP.",
        volume: formatCompactVolume(live.volume),
        range52w: "NÃO DISP.",
        tone: change >= 0 ? "up" : "down",
        sourceLabel: "BRAPI",
        isLive: true,
      };
    });
  }, [overviewQuery.data, marketQuery.data]);

  const displayedAdrs = useMemo<AdrRow[]>(() => {
    const adrs = overviewQuery.data?.adrs ?? [];
    return adrs.map(adr => {
      const isUp = (adr.changePercent ?? 0) >= 0;
      const range52w =
        adr.low52w != null && adr.high52w != null
          ? `$${formatNumber(adr.low52w, "", 2, 2)} – $${formatNumber(adr.high52w, "", 2, 2)}`
          : "NÃO DISP.";
      return {
        symbol: adr.symbol,
        name: adr.name,
        sector: adr.sector,
        exchange: adr.exchange,
        b3Equivalent: adr.b3Equivalent,
        adrRatio: adr.adrRatio,
        priceUsd: formatUSD(adr.price),
        change: formatSignedPercent(adr.changePercent),
        tone: isUp ? "up" : "down",
        direction: isUp ? "Alta" : "Baixa",
        brlParity: formatBRL(adr.brlParityPrice),
        rsi: adr.rsi14,
        vol: adr.volatility20d != null ? formatNumber(adr.volatility20d, "%", 1, 1) : "NÃO DISP.",
        volume: formatCompactVolume(adr.volume),
        range52w,
        asOf: formatDate(adr.asOf),
      };
    });
  }, [overviewQuery.data]);

  const filteredAdrs = useMemo(() => {
    const q = adrQuery.trim().toLowerCase();
    if (!q) return displayedAdrs;
    return displayedAdrs.filter(adr =>
      `${adr.symbol} ${adr.name} ${adr.sector} ${adr.b3Equivalent ?? ""}`.toLowerCase().includes(q)
    );
  }, [displayedAdrs, adrQuery]);

  const displayedOptions = useMemo<OptionRow[]>(() => {
    const liveSeries = opcoesNetQuery.data?.series ?? [];
    if (liveSeries.length === 0) return fallbackOptions;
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

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return displayedOptions.filter(option => {
      if (filter !== "Todos" && option.type !== filter) return false;
      if (moneynessFilter !== "Todos" && option.moneyness !== moneynessFilter) return false;
      if (onlyTraded && option.isLive && (option.premiumRaw == null || (option.trades ?? 0) <= 0)) return false;
      if (q && !`${option.code} ${option.asset} ${option.strike}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [displayedOptions, filter, moneynessFilter, onlyTraded, query]);

  const visibleDashboardOptions = useMemo(() => filteredOptions.slice(0, 40), [filteredOptions]);

  const filteredStocks = useMemo(() => {
    const q = stockQuery.trim().toLowerCase();
    if (!q) return displayedStocks;
    return displayedStocks.filter(stock =>
      `${stock.ticker} ${stock.name} ${stock.sector}`.toLowerCase().includes(q)
    );
  }, [displayedStocks, stockQuery]);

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

  const renderAdrsPanel = (maxRows?: number) => {
    const rows = maxRows ? filteredAdrs.slice(0, maxRows) : filteredAdrs;
    const isLoading = overviewQuery.isLoading || overviewQuery.isFetching;
    return (
      <section className="panel options-panel">
        <div className="print-only-header">
          <h2>ADRs Brasileiras (NYSE / NASDAQ) — USD/BRL {formatBRL(usdBrlVal)}</h2>
          <p>Gerado em: {new Date().toLocaleString("pt-BR")} · Fonte: Yahoo Finance (referência: br.investing.com/equities/brazil-adrs)</p>
        </div>

        <div className="panel-head">
          <div>
            <span className="eyebrow">
              ADRS BRASILEIRAS · NYSE & NASDAQ · REF. INVESTING.COM
            </span>
            <h2>
              Recibos de ações brasileiras no exterior
              {usdBrlVal != null ? ` · Câmbio USD/BRL ${formatBRL(usdBrlVal)}` : ""}
            </h2>
          </div>
          <div className="panel-tools">
            <div className="search-box">
              <Search size={15} />
              <input
                placeholder="Buscar ADR ou B3 (ex.: VALE)"
                value={adrQuery}
                onChange={e => setAdrQuery(e.target.value)}
              />
            </div>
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
                <th>Direção</th>
                <th>Preço (USD)</th>
                <th>Paridade BRL</th>
                <th>Equiv. B3</th>
                <th>RSI 14</th>
                <th>Vol. 20d</th>
                <th>Volume</th>
                <th>Faixa 52s</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="empty-cell">
                    Carregando cotações reais das ADRs brasileiras (NYSE / NASDAQ)...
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
                        if (active === "ADRs Brasileiras") handleNavChange("Scanner de opções");
                      }
                    }}
                    title={adr.b3Equivalent ? `Clique para carregar opções de ${adr.b3Equivalent} no opcoes.net.br` : adr.name}
                  >
                    <td>
                      <div className="asset">
                        <b>{adr.symbol}</b>
                        <span>{adr.name}</span>
                      </div>
                    </td>
                    <td className="mono">{adr.exchange}</td>
                    <td>
                      <Pill tone={adr.tone === "up" ? "up" : "down"}>
                        {adr.tone === "up" ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />} {adr.direction}
                      </Pill>
                    </td>
                    <td className="mono">
                      {adr.priceUsd}
                      <small className={adr.tone === "up" ? "text-up" : "text-down"}>{adr.change}</small>
                    </td>
                    <td className="mono">
                      {adr.brlParity}
                      {adr.adrRatio != null && <small>{`razão 1:${adr.adrRatio}`}</small>}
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
                    <td className="mono">{adr.range52w}</td>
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
              ? `${rows.length} de ${displayedAdrs.length} ADRs brasileiras carregadas · clique na linha com B3 equivalente para abrir as opções`
              : "Aguardando cotações de ADRs"}
          </span>
          <span className="source-tag">Fonte: Yahoo Finance (espelho de cobertura Investing.com Brazil ADRs)</span>
        </div>
      </section>
    );
  };

  const renderOptionsPanel = (maxRows?: number) => {
    const rows = maxRows ? filteredOptions.slice(0, maxRows) : filteredOptions;
    const isLoading = opcoesNetQuery.isLoading || opcoesNetQuery.isFetching;
    return (
      <section className="panel options-panel">
        <div className="print-only-header">
          <h2>Relatório de Opções B3 — {selectedUnderlying} (Fonte: {hasLiveOpcoesNet ? "opcoes.net.br" : "Fallback demonstrativo"})</h2>
          <p>
            Vencimento: {formatDateShort(activeExpiration)} · Spot implícito: {formatBRL(opcoesNetQuery.data?.spotPrice)} · Gerado em: {new Date().toLocaleString("pt-BR")} · Exibindo {rows.length} de {filteredOptions.length} contratos filtrados.
          </p>
        </div>

        <div className="panel-head">
          <div>
            <span className="eyebrow">
              OPÇÕES A SECO · {hasLiveOpcoesNet ? "OPCOES.NET.BR (DADOS REAIS)" : isLoading ? "CARREGANDO OPCOES.NET.BR..." : "FALLBACK LOCAL"}
            </span>
            <h2>
              Cadeia de opções de {selectedUnderlying}
              {opcoesNetQuery.data?.spotPrice != null ? ` · Spot ref. ${formatBRL(opcoesNetQuery.data.spotPrice)}` : ""}
            </h2>
          </div>
          <div className="panel-tools">
            <div className="search-box">
              <Search size={15} />
              <input placeholder="Buscar código ou strike" value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            <div className="segmented">
              {(["Todos", "CALL", "PUT"] as const).map(item => (
                <button key={item} className={filter === item ? "selected" : ""} onClick={() => setFilter(item)}>
                  {item}
                </button>
              ))}
            </div>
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

            <button
              type="button"
              className="outline-button"
              onClick={() => opcoesNetQuery.refetch()}
              disabled={isLoading}
            >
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

            <button
              type="button"
              className="outline-button"
              onClick={() => window.print()}
            >
              <Printer size={14} /> Imprimir
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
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
              </tr>
            </thead>
            <tbody>
              {isLoading && !hasLiveOpcoesNet ? (
                <tr>
                  <td colSpan={15} className="empty-cell">
                    Carregando cadeia real de opções de {selectedUnderlying} em opcoes.net.br...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="empty-cell">
                    Nenhum contrato corresponde aos filtros atuais. Tente desmarcar &ldquo;Com negócios&rdquo; ou trocar o vencimento.
                  </td>
                </tr>
              ) : (
                rows.map(option => (
                  <tr key={`${option.code}-${option.expiry}`}>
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
              : "Fallback demonstrativo local"}
          </span>
          <span className="warning-text">
            {opcoesNetQuery.data?.warnings[0] ?? "IV e gregas ficam NÃO DISP. quando restritas pela fonte."}
          </span>
        </div>
      </section>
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
          <button className="sidebar-close" onClick={() => setSidebarOpen(false)}>
            <X size={17} />
          </button>
        </div>

        <div className="workspace-label">NAVEGAÇÃO</div>
        <nav>
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              className={active === label ? "nav-item active" : "nav-item"}
              onClick={() => handleNavChange(label)}
            >
              <Icon size={17} />
              <span>{label}</span>
              {label === "Alertas" && <em>3</em>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="source-mini">
            <span className={`status-dot ${hasLiveOpcoesNet || hasLiveMarket ? "connected" : ""}`} />{" "}
            {hasLiveOpcoesNet && hasLiveAdrs ? "Fontes ao vivo" : hasLiveOpcoesNet ? "opcoes.net.br ativo" : "Carregando fontes"}
            <div>
              B3 + ADRs + BCB + opcoes.net.br
            </div>
          </div>
          <button className="nav-item" onClick={() => handleNavChange("Fontes")}>
            <SlidersHorizontal size={17} />
            <span>Fontes & Status</span>
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setSidebarOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="breadcrumb">
            <span>Research Desk</span>
            <b>/</b>
            <strong>{active}</strong>
          </div>
          <div className="top-actions">
            <div className="market-state">
              <span className={`status-dot ${hasLiveOpcoesNet || hasLiveMarket ? "connected" : ""}`} />{" "}
              B3 · ADRs · opcoes.net.br <small>{timestamp}</small>
            </div>
            <button className="icon-button" onClick={() => handleNavChange("Alertas")} aria-label="Abrir alertas">
              <Bell size={18} />
              <i>3</i>
            </button>
            <div className="avatar">MC</div>
          </div>
        </header>

        <div className="content">
          {active !== "Dashboard" && (
            <div className="section-heading">
              <div>
                <div className="eyebrow">MÓDULO EM VISÃO CONSOLIDADA</div>
                <h1>{active}</h1>
                <p>Filtre, imprima, exporte em CSV e documente cenários sem executar ordens.</p>
              </div>
              <button className="outline-button" onClick={() => handleNavChange("Fontes")}>
                <CircleHelp size={16} /> Ver fontes
              </button>
            </div>
          )}

          {active === "Dashboard" ? (
            <>
              <section className="hero-row">
                <div>
                  <div className="eyebrow">
                    <span className="live-dot" /> VISÃO DE MERCADO · SOMENTE LEITURA
                  </div>
                  <p className="hero-sub mt-2">
                    Radar multiativo de ações B3, ADRs brasileiras na NYSE/NASDAQ, macro oficial (BCB) e cadeia real de opções via opcoes.net.br.
                  </p>
                </div>
                <div className="hero-meta">
                  <span>Última atualização</span>
                  <strong>{timestamp}</strong>
                  <small>
                    B3 + ADRs (Yahoo/BRAPI) · Macro (BCB) · Opções (opcoes.net.br)
                  </small>
                </div>
              </section>

              {showNotice && (
                <div className="notice">
                  <ShieldCheck size={17} />
                  <div>
                    <strong>Dados reais integrados (B3, ADRs, BCB e opcoes.net.br)</strong>
                    <span>
                      Ações B3 ({displayedStocks.filter(s => s.isLive).length}), ADRs brasileiras ({displayedAdrs.length}), indicadores macro do Banco Central e cadeia de {selectedUnderlying} ({opcoesNetQuery.data?.tradedContracts ?? 0} séries negociadas) carregados em modo somente leitura.
                    </span>
                  </div>
                  <button onClick={() => setShowNotice(false)}>Entendi</button>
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
                  <strong>{displayedStocks.filter(s => s.isLive).length || displayedStocks.length}</strong>
                  <small>
                    <ArrowUpRight size={13} /> RSI 14 e Vol. 20d calculados
                  </small>
                  <MiniLine values={[10, 15, 12, 18, 17, 23, 24]} />
                </div>
                <div className="kpi-card">
                  <span>ADRs Brasileiras</span>
                  <strong>{hasLiveAdrs ? displayedAdrs.length : "NÃO DISP."}</strong>
                  <small className="amber">
                    <Globe size={13} /> NYSE & NASDAQ com paridade BRL
                  </small>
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
                  <span>Opções após filtros</span>
                  <strong>{filteredOptions.length}</strong>
                  <small className="red">
                    <AlertTriangle size={13} /> {filter} · {moneynessFilter}
                  </small>
                  <MiniLine values={[8, 7, 10, 8, 12, 11, 15]} tone="red" />
                </div>
              </section>

              <section className="dashboard-grid">
                <div className="panel ranking-panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">AÇÕES BRASIL (B3) · CLIQUE PARA VER OPÇÕES</span>
                      <h2>Ativos que pedem atenção</h2>
                    </div>
                    <div className="action-group">
                      <div className="search-box">
                        <Search size={14} />
                        <input
                          placeholder="Filtrar ação ou setor"
                          value={stockQuery}
                          onChange={e => setStockQuery(e.target.value)}
                        />
                      </div>
                      <a href={INVESTING_EQUITIES_URL} target="_blank" rel="noopener noreferrer" className="text-button no-underline">
                        Investing.com <ExternalLink size={13} />
                      </a>
                      <button className="text-button" onClick={() => handleNavChange("Scanner de ações")}>
                        Ver todas ({displayedStocks.length}) <ArrowUpRight size={15} />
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
                        {filteredStocks.map(stock => (
                          <tr
                            key={stock.ticker}
                            className={`clickable-row ${selectedUnderlying === stock.ticker ? "selected-row" : ""}`}
                            onClick={() => handleSelectUnderlying(stock.ticker)}
                            title={`Carregar opções de ${stock.ticker} via opcoes.net.br`}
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
                    <span>
                      <Clock3 size={13} /> RSI 14 e Volatilidade 20d calculados sobre fechamentos reais observados
                    </span>
                    <span className="source-tag">Fontes: Yahoo Finance B3 + BRAPI</span>
                  </div>
                </div>

                <div className="panel catalyst-panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">RADAR DE CENÁRIOS</span>
                      <h2>Sinais e cobertura</h2>
                    </div>
                    <button className="icon-button" onClick={() => handleNavChange("Fontes")} aria-label="Ver diagnóstico de fontes">
                      <SlidersHorizontal size={16} />
                    </button>
                  </div>
                  <div className="signal-list">
                    <div className="signal">
                      <div className="signal-icon up">
                        <Globe size={16} />
                      </div>
                      <div>
                        <strong>ADRs Brasileiras (NYSE / NASDAQ)</strong>
                        <p>
                          {hasLiveAdrs
                            ? `${displayedAdrs.length} ADRs brasileiras monitoradas em USD com paridade automática em BRL via câmbio ${formatBRL(usdBrlVal)}.`
                            : "Carregando cotações das ADRs brasileiras no exterior."}
                        </p>
                        <small>clique em qualquer ADR com B3 equivalente para ver opções</small>
                      </div>
                    </div>
                    <div className="signal">
                      <div className="signal-icon up">
                        <TrendingUp size={16} />
                      </div>
                      <div>
                        <strong>Cadeia real via opcoes.net.br</strong>
                        <p>
                          {hasLiveOpcoesNet
                            ? `${selectedUnderlying} carregado com ${opcoesNetQuery.data?.tradedContracts} contratos negociados e ${expirations.length} vencimentos.`
                            : "Consultando dados públicos do opcoes.net.br para o ativo selecionado."}
                        </p>
                        <small>{hasLiveOpcoesNet ? `venc. ${formatDateShort(activeExpiration)} · dados observados` : "aguardando resposta"}</small>
                      </div>
                    </div>
                    <div className="signal">
                      <div className="signal-icon amber">
                        <AlertTriangle size={16} />
                      </div>
                      <div>
                        <strong>Referência Investing.com</strong>
                        <p>O portal br.investing.com bloqueia leitura automatizada por Cloudflare e não aceita login Google via servidor; usamos feeds abertos equivalentes e atalhos diretos.</p>
                        <small>veja detalhes completos em Fontes</small>
                      </div>
                    </div>
                  </div>
                  <button className="full-link" onClick={() => handleNavChange("ADRs Brasileiras")}>
                    Abrir painel completo de ADRs <ArrowUpRight size={15} />
                  </button>
                </div>
              </section>

              {renderAdrsPanel()}
              {renderOptionsPanel(visibleDashboardOptions.length > 0 ? 40 : undefined)}
            </>
          ) : active === "ADRs Brasileiras" ? (
            <>
              <div className="module-summary">
                <div className="summary-icon">
                  <Globe size={22} />
                </div>
                <div>
                  <strong>ADRs Brasileiras na NYSE & NASDAQ — Paridade com a B3</strong>
                  <p>
                    Cotações reais em USD, conversão automática pela paridade cambial (USD/BRL {formatBRL(usdBrlVal)}), RSI 14 e volatilidade 20d.
                  </p>
                </div>
                <Pill tone="cyan">{displayedAdrs.length} ADRs</Pill>
              </div>
              {renderAdrsPanel()}
            </>
          ) : active === "Fontes" ? (
            <SourcesView
              selectedUnderlying={selectedUnderlying}
              marketData={marketQuery.data}
              opcoesData={opcoesNetQuery.data}
              overviewData={overviewQuery.data}
              onRefreshOpcoes={() => opcoesNetQuery.refetch()}
              onRefreshMarket={() => marketQuery.refetch()}
              onRefreshOverview={() => overviewQuery.refetch()}
            />
          ) : active === "Scanner de opções" || active === "Análise CALL" || active === "Análise PUT" || active === "Volatilidade" ? (
            <>
              <div className="module-summary">
                <div className="summary-icon">
                  <Layers3 size={22} />
                </div>
                <div>
                  <strong>{active} — Alimentado por opcoes.net.br</strong>
                  <p>
                    Alterne entre ativos e vencimentos abaixo ou clique em Imprimir / CSV para salvar a tabela completa de contratos observados.
                  </p>
                </div>
                <Pill tone="cyan">{hasLiveOpcoesNet ? "opcoes.net.br" : "Fallback"}</Pill>
              </div>
              {renderOptionsPanel()}
            </>
          ) : (
            <ModuleView
              active={active}
              stocks={filteredStocks}
              stockQuery={stockQuery}
              onStockQueryChange={setStockQuery}
              selectedUnderlying={selectedUnderlying}
              onSelectStock={ticker => {
                handleSelectUnderlying(ticker);
                handleNavChange("Scanner de opções");
              }}
            />
          )}

          {showDisclaimer && active === "Dashboard" && (
            <div className="bottom-disclaimer">
              <BookOpen size={16} />
              <span>
                Este sistema é uma ferramenta de análise e educação financeira, não é consultor financeiro. Cenários e estatísticas não representam garantia de resultado. Opções a seco podem resultar na perda integral do prêmio pago.
              </span>
              <button onClick={() => setShowDisclaimer(false)}>×</button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function SourcesView({
  selectedUnderlying,
  marketData,
  opcoesData,
  overviewData,
  onRefreshOpcoes,
  onRefreshMarket,
  onRefreshOverview,
}: {
  selectedUnderlying: string;
  marketData: { status: string; requestedAt: string; stocks: unknown[]; warnings: string[] } | undefined;
  opcoesData:
    | {
        status: string;
        sourceUrl: string;
        requestedAt: string;
        spotPrice: number | null;
        expirationDate: string | null;
        expirations: unknown[];
        totalContracts: number;
        tradedContracts: number;
        warnings: string[];
      }
    | undefined;
  overviewData:
    | {
        status: string;
        requestedAt: string;
        usdBrl: number | null;
        equities: unknown[];
        adrs: unknown[];
        warnings: string[];
      }
    | undefined;
  onRefreshOpcoes: () => void;
  onRefreshMarket: () => void;
  onRefreshOverview: () => void;
}) {
  return (
    <>
      <div className="source-cards">
        <div className="source-card">
          <div className="source-card-head">
            <h3>opcoes.net.br (Opções B3)</h3>
            <Pill tone={opcoesData?.status === "live" ? "up" : "neutral"}>{opcoesData?.status ?? "carregando"}</Pill>
          </div>
          <p>
            Ativo atual: <strong className="mono">{selectedUnderlying}</strong> · Spot ref.:{" "}
            <strong className="mono">{formatBRL(opcoesData?.spotPrice)}</strong>
          </p>
          <p>
            Contratos carregados: <strong className="mono">{opcoesData?.totalContracts ?? 0}</strong> ({opcoesData?.tradedContracts ?? 0} com negócios) · Vencimentos:{" "}
            <strong className="mono">{opcoesData?.expirations.length ?? 0}</strong>
          </p>
          <p>Última consulta: {formatDate(opcoesData?.requestedAt)}</p>
          <div className="action-group mt-3">
            <button type="button" className="outline-button" onClick={onRefreshOpcoes}>
              <RefreshCw size={14} /> Recarregar opcoes.net.br
            </button>
            {opcoesData?.sourceUrl && opcoesData.sourceUrl.startsWith("https://opcoes.net.br/") && (
              <a href={opcoesData.sourceUrl} target="_blank" rel="noopener noreferrer" className="outline-button no-underline">
                <ExternalLink size={14} /> Abrir página oficial
              </a>
            )}
          </div>
          {opcoesData?.warnings.length ? (
            <ul>
              {opcoesData.warnings.map(warning => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="source-card">
          <div className="source-card-head">
            <h3>Ações B3, ADRs & Macro (Yahoo Finance + BCB SGS)</h3>
            <Pill tone={overviewData?.status === "live" || overviewData?.status === "partial" ? "up" : "neutral"}>
              {overviewData?.status ?? "carregando"}
            </Pill>
          </div>
          <p>
            Ações B3: <strong className="mono">{overviewData?.equities.length ?? 0}</strong> · ADRs Brasileiras:{" "}
            <strong className="mono">{overviewData?.adrs.length ?? 0}</strong> · USD/BRL:{" "}
            <strong className="mono">{formatBRL(overviewData?.usdBrl)}</strong>
          </p>
          <p>Última consulta: {formatDate(overviewData?.requestedAt)}</p>
          <div className="action-group mt-3">
            <button type="button" className="outline-button" onClick={onRefreshOverview}>
              <RefreshCw size={14} /> Recarregar B3 & ADRs
            </button>
          </div>
          {overviewData?.warnings.length ? (
            <ul>
              {overviewData.warnings.map(warning => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="source-card">
          <div className="source-card-head">
            <h3>Investing.com (Referência externa)</h3>
            <Pill tone="neutral">Acesso via navegador</Pill>
          </div>
          <p>
            O servidor não realiza login com contas pessoais do Google nem contorna bloqueios Cloudflare (HTTP 403) do Investing.com. Os mesmos grupos de ativos (Ações Brasil e ADRs Brasileiras) são alimentados automaticamente acima por fontes abertas e você pode abrir o Investing.com diretamente na sua sessão:
          </p>
          <div className="action-group mt-3">
            <a href={INVESTING_ADRS_URL} target="_blank" rel="noopener noreferrer" className="outline-button no-underline">
              <ExternalLink size={14} /> Brazil ADRs (Investing.com)
            </a>
            <a href={INVESTING_EQUITIES_URL} target="_blank" rel="noopener noreferrer" className="outline-button no-underline">
              <ExternalLink size={14} /> Ações Brasil (Investing.com)
            </a>
          </div>
        </div>

        <div className="source-card">
          <div className="source-card-head">
            <h3>BRAPI (Ações B3)</h3>
            <Pill tone={marketData?.stocks.length ? "up" : "neutral"}>{marketData?.status ?? "carregando"}</Pill>
          </div>
          <p>
            Ações observadas carregadas: <strong className="mono">{marketData?.stocks.length ?? 0}</strong>
          </p>
          <p>Última consulta: {formatDate(marketData?.requestedAt)}</p>
          <div className="action-group mt-3">
            <button type="button" className="outline-button" onClick={onRefreshMarket}>
              <RefreshCw size={14} /> Recarregar BRAPI
            </button>
          </div>
          {marketData?.warnings.length ? (
            <ul>
              {marketData.warnings.map(warning => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      <div className="panel notes-panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">REGRAS DE TRANSPARÊNCIA</span>
            <h2>Como os dados são tratados</h2>
          </div>
        </div>
        <div className="method">
          <span>01</span>
          <p><strong>Cobertura multi-fonte</strong> — Ações B3 e ADRs brasileiras (NYSE/NASDAQ) com RSI 14 e volatilidade 20d via Yahoo Finance + BRAPI; macro (Selic, IPCA 12m, IGP-M) via Banco Central do Brasil (SGS); opções via opcoes.net.br.</p>
        </div>
        <div className="method">
          <span>02</span>
          <p><strong>Segurança de conta</strong> — o sistema nunca solicita nem armazena credenciais pessoais do Google para acessar portais de terceiros como o Investing.com.</p>
        </div>
        <div className="method">
          <span>03</span>
          <p><strong>Dados ausentes explícitos</strong> — IV e gregas ofuscadas na fonte pública de opções permanecem marcados como NÃO DISP.</p>
        </div>
      </div>
    </>
  );
}

function ModuleView({
  active,
  stocks,
  stockQuery,
  onStockQueryChange,
  selectedUnderlying,
  onSelectStock,
}: {
  active: string;
  stocks: Stock[];
  stockQuery: string;
  onStockQueryChange: (value: string) => void;
  selectedUnderlying: string;
  onSelectStock: (ticker: string) => void;
}) {
  return (
    <>
      <div className="module-summary">
        <div className="summary-icon">
          <Activity size={22} />
        </div>
        <div>
          <strong>{active} — Leitura multiativo (B3)</strong>
          <p>Clique em qualquer ativo abaixo para abrir sua cadeia real de opções no opcoes.net.br.</p>
        </div>
        <Pill tone="cyan">{stocks.length} ativos B3</Pill>
      </div>
      <section className="module-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">AÇÕES BRASIL (B3) · REF. INVESTING.COM / YAHOO / BRAPI</span>
              <h2>Universo de ativos B3</h2>
            </div>
            <div className="action-group">
              <div className="search-box">
                <Search size={14} />
                <input
                  placeholder="Buscar ativo ou setor"
                  value={stockQuery}
                  onChange={e => onStockQueryChange(e.target.value)}
                />
              </div>
              <a href={INVESTING_EQUITIES_URL} target="_blank" rel="noopener noreferrer" className="outline-button no-underline">
                <ExternalLink size={14} /> Investing.com
              </a>
              <button className="outline-button" onClick={() => window.print()}>
                <Printer size={15} /> Imprimir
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
                  <th>Faixa 52s</th>
                  <th>Origem</th>
                </tr>
              </thead>
              <tbody>
                {stocks.map(item => (
                  <tr
                    key={item.ticker}
                    className={`clickable-row ${selectedUnderlying === item.ticker ? "selected-row" : ""}`}
                    onClick={() => onSelectStock(item.ticker)}
                  >
                    <td>
                      <div className="asset">
                        <b>{item.ticker}</b>
                        <span>{item.sector}</span>
                      </div>
                    </td>
                    <td>
                      <Pill tone={item.tone === "up" ? "up" : "down"}>{item.direction}</Pill>
                    </td>
                    <td className="mono">
                      {item.price}
                      <small className={item.tone === "up" ? "text-up" : "text-down"}>{item.change}</small>
                    </td>
                    <td>
                      {item.rsi != null ? (
                        <div className="rsi">
                          <span style={{ "--rsi": `${item.rsi}%` } as CSSProperties} />
                          <b>{item.rsi}</b>
                        </div>
                      ) : (
                        <span className="mono">NÃO DISP.</span>
                      )}
                    </td>
                    <td className="mono">{item.vol}</td>
                    <td className="mono">{item.volume}</td>
                    <td className="mono">{item.range52w}</td>
                    <td className="mono">{item.sourceLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="panel notes-panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">METODOLOGIA</span>
              <h2>Como interpretar</h2>
            </div>
          </div>
          <div className="method">
            <span>01</span>
            <p><strong>Fato</strong> — cotação, volume, variação e faixa de 52 semanas observados na fonte.</p>
          </div>
          <div className="method">
            <span>02</span>
            <p><strong>Leitura técnica</strong> — RSI(14) e volatilidade anualizada (20 pregões) calculados sobre fechamentos reais.</p>
          </div>
          <div className="method">
            <span>03</span>
            <p><strong>Paridade externa</strong> — compare cada ação B3 com sua ADR na aba ADRs Brasileiras.</p>
          </div>
          <div className="method">
            <span>04</span>
            <p><strong>Risco</strong> — liquidez, spread, theta e perda total do prêmio em opções a seco.</p>
          </div>
        </div>
      </section>
    </>
  );
}
