import { type CSSProperties, type FormEvent, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Bell, BookOpen, CircleHelp,
  Clock3, Database, Download, ExternalLink, FileText, Gauge, Layers3, Menu, Printer, RefreshCw,
  Search, ShieldCheck, SlidersHorizontal, TrendingDown, TrendingUp, X,
} from "lucide-react";

const baseStocks = [
  { ticker: "VALE3", name: "Vale ON", sector: "Mineração", direction: "Alta", price: "R$ 67,89", change: "+2,84%", rsi: 61, vol: "34,8%", score: 82, tone: "up" },
  { ticker: "PETR4", name: "Petrobras PN", sector: "Petróleo", direction: "Alta", price: "R$ 38,42", change: "+1,92%", rsi: 57, vol: "29,1%", score: 76, tone: "up" },
  { ticker: "B3SA3", name: "B3 ON", sector: "Financeiro", direction: "Baixa", price: "R$ 12,18", change: "-2,17%", rsi: 42, vol: "25,6%", score: 71, tone: "down" },
  { ticker: "MGLU3", name: "Magazine Luiza", sector: "Varejo", direction: "Baixa", price: "R$ 8,06", change: "-3,48%", rsi: 36, vol: "58,2%", score: 68, tone: "down" },
  { ticker: "ITUB4", name: "Itaú Unibanco", sector: "Bancos", direction: "Alta", price: "R$ 31,55", change: "+0,74%", rsi: 54, vol: "21,4%", score: 64, tone: "up" },
  { ticker: "SUZB3", name: "Suzano", sector: "Papel e celulose", direction: "Alta", price: "R$ 56,20", change: "+0,38%", rsi: 51, vol: "31,6%", score: 59, tone: "up" },
] as const;

const quickUnderlyings = ["VALE3", "PETR4", "B3SA3", "MGLU3", "ITUB4", "SUZB3", "BBAS3", "BOVA11"] as const;

type Stock = {
  ticker: string;
  name: string;
  sector: string;
  direction: "Alta" | "Baixa";
  price: string;
  change: string;
  rsi: number | null;
  vol: string;
  score: number | null;
  tone: "up" | "down";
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
  // Prevent CSV formula injection when opened in spreadsheet tools
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportOptionsCsv(rows: OptionRow[], underlying: string, expiration: string) {
  const headers = [
    "Contrato",
    "Ativo",
    "Tipo",
    "Modelo",
    "Moneyness",
    "Strike (R$)",
    "Distância %",
    "Vencimento",
    "Último Prêmio (R$)",
    "Prêmio %",
    "Negócios",
    "Volume (R$)",
    "Data/Hora",
    "IV",
    "Delta",
    "Liquidez",
    "Fonte",
  ];

  const lines = [
    headers.map(escapeCsvCell).join(";"),
    ...rows.map(row =>
      [
        row.code,
        row.asset,
        row.type,
        row.style,
        row.moneyness ?? "NÃO DISP.",
        row.strike,
        row.distance,
        row.expiry,
        row.premium,
        row.premiumPct,
        row.trades ?? "NÃO DISP.",
        row.volume,
        row.asOf,
        row.iv,
        row.delta,
        row.liquidity,
        row.isLive ? "opcoes.net.br" : "Fallback demonstrativo",
      ]
        .map(escapeCsvCell)
        .join(";")
    ),
  ];

  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `opcoes_${underlying}_${expiration || "atual"}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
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
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNotice, setShowNotice] = useState(true);
  const [showDisclaimer, setShowDisclaimer] = useState(true);

  const marketQuery = trpc.market.snapshot.useQuery(
    { symbols: baseStocks.map(stock => stock.ticker) },
    { retry: false, staleTime: 120_000 }
  );

  const opcoesNetQuery = trpc.market.opcoesNet.useQuery(
    { underlying: selectedUnderlying, expirationDate: selectedExpiration || undefined },
    { retry: false, staleTime: 300_000 }
  );

  const hasLiveMarket = Boolean(marketQuery.data?.stocks.length);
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

  const displayedStocks = useMemo<Stock[]>(
    () =>
      baseStocks.map(stock => {
        const live = marketQuery.data?.stocks.find(item => item.symbol === stock.ticker);
        if (!live) {
          return {
            ...stock,
            isLive: false,
          };
        }
        const change = live.changePercent ?? 0;
        return {
          ...stock,
          name: live.name || stock.name,
          price: formatBRL(live.price),
          change: `${change >= 0 ? "+" : ""}${formatNumber(change, "%", 2, 2)}`,
          direction: change >= 0 ? "Alta" : "Baixa",
          tone: change >= 0 ? "up" : "down",
          rsi: null,
          vol: "NÃO DISP.",
          score: null,
          isLive: true,
        };
      }),
    [marketQuery.data]
  );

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
  const marketTimestamp = marketQuery.data?.stocks[0]?.asOf ? formatDate(marketQuery.data.stocks[0].asOf) : null;
  const opcoesTimestamp = opcoesNetQuery.data?.requestedAt ? formatDate(opcoesNetQuery.data.requestedAt) : null;
  const timestamp = marketTimestamp ?? opcoesTimestamp ?? "NÃO DISP.";
  const macro = marketQuery.data?.macro;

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
            {hasLiveOpcoesNet ? "opcoes.net.br ativo" : hasLiveMarket ? "BRAPI conectada" : "Ambiente demonstrativo"}
            <div>
              {hasLiveOpcoesNet && hasLiveMarket
                ? "Ações BRAPI + Opções opcoes.net.br"
                : hasLiveOpcoesNet
                  ? `${opcoesNetQuery.data?.tradedContracts ?? 0} opções negociadas (${selectedUnderlying})`
                  : hasLiveMarket
                    ? "Cotações de ações carregadas"
                    : "Aguardando fonte de mercado"}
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
              {hasLiveOpcoesNet && hasLiveMarket
                ? "BRAPI + opcoes.net.br"
                : hasLiveOpcoesNet
                  ? "opcoes.net.br"
                  : hasLiveMarket
                    ? "BRAPI"
                    : "Modo demonstrativo"}{" "}
              <small>{timestamp}</small>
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
                    Radar multiativo para estudar tendência, volatilidade e liquidez em opções brasileiras com cadeia real do opcoes.net.br.
                  </p>
                </div>
                <div className="hero-meta">
                  <span>Última atualização</span>
                  <strong>{timestamp}</strong>
                  <small>
                    Fontes: {hasLiveMarket ? "BRAPI (ações)" : "ações fallback"} ·{" "}
                    {hasLiveOpcoesNet ? "opcoes.net.br (opções)" : "opções fallback"}
                  </small>
                </div>
              </section>

              {showNotice && (
                <div className="notice">
                  <ShieldCheck size={17} />
                  <div>
                    <strong>
                      {hasLiveOpcoesNet
                        ? `opcoes.net.br conectado (${selectedUnderlying})`
                        : hasLiveMarket
                          ? "BRAPI conectada"
                          : "Ambiente educacional"}
                    </strong>
                    <span>
                      {hasLiveOpcoesNet
                        ? `Cadeia real de ${selectedUnderlying} carregada do opcoes.net.br (${opcoesNetQuery.data?.tradedContracts ?? 0} séries com negócios no vencimento ${formatDateShort(activeExpiration)}). Campos restritos (IV e gregas) permanecem explicitamente como NÃO DISP.`
                        : "Os números em fallback são demonstrativos e não representam cotações em tempo real. Nenhuma ordem pode ser enviada por este sistema."}
                    </span>
                  </div>
                  <button onClick={() => setShowNotice(false)}>Entendi</button>
                </div>
              )}

              <section className="macro-strip">
                <div className="macro-title">
                  <span className="eyebrow">PAINEL MACRO · BRAPI</span>
                  <strong>Contexto que move o prêmio</strong>
                </div>
                <div className="macro-item">
                  <span>Selic</span>
                  <strong>{formatNumber(macro?.selic, "% a.a.")}</strong>
                  <Pill tone="cyan">BRAPI</Pill>
                </div>
                <div className="macro-item">
                  <span>IPCA 12m</span>
                  <strong>{formatNumber(macro?.ipca12m, "%")}</strong>
                  <Pill tone="cyan">BRAPI</Pill>
                </div>
                <div className="macro-item">
                  <span>IGP-M</span>
                  <strong>{formatNumber(macro?.igpm, "%")}</strong>
                  <Pill tone="cyan">BRAPI</Pill>
                </div>
                <div className="macro-item">
                  <span>Spot {selectedUnderlying}</span>
                  <strong>{formatBRL(opcoesNetQuery.data?.spotPrice)}</strong>
                  <Pill tone="cyan">opcoes.net.br</Pill>
                </div>
              </section>

              <section className="kpi-grid">
                <div className="kpi-card">
                  <span>Ativos em radar</span>
                  <strong>{hasLiveMarket ? marketQuery.data?.stocks.length : baseStocks.length}</strong>
                  <small>
                    <ArrowUpRight size={13} /> {hasLiveMarket ? "preços observados BRAPI" : "amostra demonstrativa"}
                  </small>
                  <MiniLine values={[10, 15, 12, 18, 17, 23, 24]} />
                </div>
                <div className="kpi-card">
                  <span>Opções negociadas ({selectedUnderlying})</span>
                  <strong>{hasLiveOpcoesNet ? opcoesNetQuery.data?.tradedContracts : "NÃO DISP."}</strong>
                  <small className={hasLiveOpcoesNet ? "" : "amber"}>
                    <Activity size={13} />{" "}
                    {hasLiveOpcoesNet ? `de ${opcoesNetQuery.data?.totalContracts} séries totais` : "aguardando opcoes.net.br"}
                  </small>
                  <MiniLine values={[22, 24, 23, 28, 27, 31, 33]} tone="green" />
                </div>
                <div className="kpi-card">
                  <span>Vencimentos disponíveis</span>
                  <strong>{hasLiveOpcoesNet ? expirations.length : "NÃO DISP."}</strong>
                  <small>
                    <Database size={13} />{" "}
                    {hasLiveOpcoesNet ? `ativo: ${formatDateShort(activeExpiration)}` : "opcoes.net.br"}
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
                      <span className="eyebrow">SCANNER MULTIATIVO · CLIQUE PARA VER OPÇÕES</span>
                      <h2>Ativos que pedem atenção</h2>
                    </div>
                    <button className="text-button" onClick={() => handleNavChange("Scanner de ações")}>
                      Ver scanner <ArrowUpRight size={15} />
                    </button>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Ativo</th>
                          <th>Direção</th>
                          <th>Preço</th>
                          <th>RSI</th>
                          <th>Vol. hist.</th>
                          <th>Score</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedStocks.map(stock => (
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
                            <td>
                              {stock.score != null ? (
                                <div className="score">
                                  <strong>{stock.score}</strong>
                                  <span>
                                    <i style={{ width: `${stock.score}%` }} />
                                  </span>
                                </div>
                              ) : (
                                <span className="mono">n/d</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="panel-foot">
                    <span>
                      <Clock3 size={13} /> {hasLiveMarket ? "Atualização BRAPI (clique no ativo para carregar opções)" : "Fallback local (clique no ativo para carregar opções)"}
                    </span>
                    <span className="source-tag">{hasLiveMarket ? "Fonte: BRAPI" : "Fonte ações: fallback"}</span>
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
                      <div className="signal-icon down">
                        <TrendingDown size={16} />
                      </div>
                      <div>
                        <strong>Ações via BRAPI</strong>
                        <p>
                          {hasLiveMarket
                            ? `${marketQuery.data?.stocks.length} ativos carregados em lotes compatíveis com o plano BRAPI.`
                            : "Sem resposta de ações da BRAPI; mantendo referência local."}
                        </p>
                        <small>{hasLiveMarket ? "qualidade observada" : "fallback local"}</small>
                      </div>
                    </div>
                    <div className="signal">
                      <div className="signal-icon amber">
                        <AlertTriangle size={16} />
                      </div>
                      <div>
                        <strong>Transparência de dados ausentes</strong>
                        <p>IV, Delta, Gamma, Theta e Vega ficam bloqueados no acesso público e são marcados como NÃO DISP.</p>
                        <small>use Imprimir ou CSV para documentar estudos</small>
                      </div>
                    </div>
                  </div>
                  <button className="full-link" onClick={() => handleNavChange("Fontes")}>
                    Abrir painel de fontes <ArrowUpRight size={15} />
                  </button>
                </div>
              </section>

              {renderOptionsPanel(visibleDashboardOptions.length > 0 ? 40 : undefined)}
            </>
          ) : active === "Fontes" ? (
            <SourcesView
              selectedUnderlying={selectedUnderlying}
              marketData={marketQuery.data}
              opcoesData={opcoesNetQuery.data}
              onRefreshOpcoes={() => opcoesNetQuery.refetch()}
              onRefreshMarket={() => marketQuery.refetch()}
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
              stocks={displayedStocks}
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
  onRefreshOpcoes,
  onRefreshMarket,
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
  onRefreshOpcoes: () => void;
  onRefreshMarket: () => void;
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
              <a
                href={opcoesData.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="outline-button no-underline"
              >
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
            <h3>BRAPI (Ações e Macro)</h3>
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
          <p><strong>Origem separada</strong> — cotações de ações vêm da BRAPI; a cadeia completa de opções (strikes, prêmios, volume, negócios e vencimentos) vem do opcoes.net.br.</p>
        </div>
        <div className="method">
          <span>02</span>
          <p><strong>Proteção contra dados ausentes</strong> — IV e gregas ofuscadas na fonte pública nunca são estimadas nem inventadas; aparecem explicitamente como NÃO DISP.</p>
        </div>
        <div className="method">
          <span>03</span>
          <p><strong>Cache e controle de taxa</strong> — o backend aplica fila de espaçamento e cache de 5 minutos para não sobrecarregar o opcoes.net.br nem a BRAPI.</p>
        </div>
      </div>
    </>
  );
}

function ModuleView({
  active,
  stocks,
  selectedUnderlying,
  onSelectStock,
}: {
  active: string;
  stocks: Stock[];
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
          <strong>{active} — Leitura multiativo</strong>
          <p>Clique em qualquer ativo abaixo para abrir sua cadeia real de opções no opcoes.net.br.</p>
        </div>
        <Pill tone="cyan">Somente leitura</Pill>
      </div>
      <section className="module-grid">
        <div className="panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">UNIVERSO MONITORADO</span>
              <h2>Ativos B3</h2>
            </div>
            <button className="outline-button" onClick={() => window.print()}>
              <Printer size={15} /> Imprimir
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ativo</th>
                  <th>Direção</th>
                  <th>Preço</th>
                  <th>Variação</th>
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
                    <td className="mono">{item.price}</td>
                    <td className={`mono ${item.tone === "up" ? "text-up" : "text-down"}`}>{item.change}</td>
                    <td className="mono">{item.isLive ? "BRAPI" : "Fallback"}</td>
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
            <p><strong>Fato</strong> — valor, negócios, volume e data informados pela fonte.</p>
          </div>
          <div className="method">
            <span>02</span>
            <p><strong>Leitura</strong> — distância do strike, moneyness (ITM/ATM/OTM) e prêmio %.</p>
          </div>
          <div className="method">
            <span>03</span>
            <p><strong>Cenário</strong> — hipótese educacional sujeita a mudança.</p>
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
