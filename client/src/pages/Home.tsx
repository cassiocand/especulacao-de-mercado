import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Bell, BookOpen, CircleHelp,
  Clock3, Database, FileText, Gauge, Layers3, Menu, Search, ShieldCheck, SlidersHorizontal,
  TrendingDown, TrendingUp, X,
} from "lucide-react";

const stocks = [
  { ticker: "VALE3", name: "Vale ON", sector: "Mineração", direction: "Alta", price: "R$ 67,89", change: "+2,84%", rsi: 61, vol: "34,8%", score: 82, tone: "up" },
  { ticker: "PETR4", name: "Petrobras PN", sector: "Petróleo", direction: "Alta", price: "R$ 38,42", change: "+1,92%", rsi: 57, vol: "29,1%", score: 76, tone: "up" },
  { ticker: "B3SA3", name: "B3 ON", sector: "Financeiro", direction: "Baixa", price: "R$ 12,18", change: "-2,17%", rsi: 42, vol: "25,6%", score: 71, tone: "down" },
  { ticker: "MGLU3", name: "Magazine Luiza", sector: "Varejo", direction: "Baixa", price: "R$ 8,06", change: "-3,48%", rsi: 36, vol: "58,2%", score: 68, tone: "down" },
  { ticker: "ITUB4", name: "Itaú Unibanco", sector: "Bancos", direction: "Alta", price: "R$ 31,55", change: "+0,74%", rsi: 54, vol: "21,4%", score: 64, tone: "up" },
  { ticker: "SUZB3", name: "Suzano", sector: "Papel e celulose", direction: "Alta", price: "R$ 56,20", change: "+0,38%", rsi: 51, vol: "31,6%", score: 59, tone: "up" },
] as const;

const options = [
  { code: "VALEA690", asset: "VALE3", type: "CALL", strike: "67,89", expiry: "15/01/27", premium: "0,24", spread: "4,2%", volume: "8.500", iv: "31,6%", delta: "0,48", liquidity: "Alta" },
  { code: "PETRM390", asset: "PETR4", type: "CALL", strike: "39,00", expiry: "19/02/27", premium: "0,86", spread: "6,8%", volume: "5.240", iv: "28,4%", delta: "0,42", liquidity: "Média" },
  { code: "B3SAX120", asset: "B3SA3", type: "PUT", strike: "12,00", expiry: "16/01/27", premium: "0,31", spread: "8,9%", volume: "3.180", iv: "26,9%", delta: "-0,39", liquidity: "Média" },
  { code: "MGLUX805", asset: "MGLU3", type: "PUT", strike: "8,00", expiry: "20/02/27", premium: "0,44", spread: "12,4%", volume: "920", iv: "61,2%", delta: "-0,34", liquidity: "Baixa" },
] as const;

type Stock = { ticker: string; name: string; sector: string; direction: "Alta" | "Baixa"; price: string; change: string; rsi: number; vol: string; score: number; tone: "up" | "down" };
type Option = { code: string; asset: string; type: "CALL" | "PUT"; strike: string; expiry: string; premium: string; spread: string; volume: string; iv: string; delta: string; liquidity: "Alta" | "Média" | "Baixa" };

const nav = [
  ["Dashboard", Gauge], ["Scanner de ações", Activity], ["Scanner de opções", Layers3], ["Análise CALL", TrendingUp], ["Análise PUT", TrendingDown], ["Volatilidade", BarChart3], ["Ranking", ArrowUpRight], ["Posições simuladas", FileText], ["Alertas", Bell], ["Fontes", Database],
] as const;

function formatBRL(value: number | null | undefined) {
  return value == null ? "NÃO DISP." : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatNumber(value: number | null | undefined, suffix = "") {
  return value == null ? "NÃO DISP." : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}${suffix}`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "NÃO DISP.";
  return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function formatDateShort(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year.slice(2)}`;
}

function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "up" | "down" | "neutral" | "cyan" }) {
  const styles = { up: "pill-up", down: "pill-down", neutral: "pill-neutral", cyan: "pill-cyan" };
  return <span className={`pill ${styles[tone]}`}>{children}</span>;
}

function MiniLine({ values, tone = "cyan" }: { values: number[]; tone?: "cyan" | "green" | "red" }) {
  const min = Math.min(...values); const max = Math.max(...values);
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${38 - ((v - min) / (max - min || 1)) * 30}`).join(" ");
  return <svg viewBox="0 0 100 42" preserveAspectRatio="none" className={`mini-line ${tone}`}><polyline fill="none" stroke="currentColor" strokeWidth="2.2" points={points} /></svg>;
}

export default function Home() {
  const [active, setActive] = useState("Dashboard");
  const [filter, setFilter] = useState<"Todos" | "CALL" | "PUT">("Todos");
  const [query, setQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showDisclaimer, setShowDisclaimer] = useState(true);

  const marketQuery = trpc.market.snapshot.useQuery({ symbols: stocks.map(stock => stock.ticker) }, { retry: false, staleTime: 60_000 });
  const optionsQuery = trpc.market.options.useQuery({ underlying: "VALE3" }, { retry: false, staleTime: 300_000 });
  const hasLiveMarket = Boolean(marketQuery.data?.stocks.length);
  const displayedStocks = useMemo<Stock[]>(() => stocks.map(stock => {
    const live = marketQuery.data?.stocks.find(item => item.symbol === stock.ticker);
    if (!live) return stock;
    const change = live.changePercent ?? 0;
    return { ...stock, price: formatBRL(live.price), change: `${change >= 0 ? "+" : ""}${formatNumber(change, "%")}`, direction: change >= 0 ? "Alta" : "Baixa", tone: change >= 0 ? "up" : "down" };
  }), [marketQuery.data]);
  const displayedOptions = useMemo<Option[]>(() => {
    const liveSeries = optionsQuery.data?.series ?? [];
    if (liveSeries.length === 0) return [...options];
    return liveSeries.slice(0, 12).map(item => {
      const spread = item.bid != null && item.ask != null && item.bid + item.ask > 0 ? ((item.ask - item.bid) / ((item.ask + item.bid) / 2)) * 100 : null;
      return { code: item.symbol, asset: item.underlying, type: item.side === "put" ? "PUT" : "CALL", strike: formatNumber(item.strike), expiry: formatDateShort(item.expirationDate), premium: formatNumber(item.close), spread: formatNumber(spread, "%"), volume: formatNumber(item.volume), iv: "NÃO DISP.", delta: "NÃO DISP.", liquidity: item.volume != null && item.volume >= 1000 ? "Alta" : item.volume != null && item.volume > 0 ? "Média" : "Baixa" };
    });
  }, [optionsQuery.data]);
  const filteredOptions = useMemo(() => displayedOptions.filter(option => (filter === "Todos" || option.type === filter) && `${option.code} ${option.asset}`.toLowerCase().includes(query.toLowerCase())), [displayedOptions, filter, query]);
  const timestamp = marketQuery.data?.stocks[0]?.asOf ? formatDate(marketQuery.data.stocks[0].asOf) : "NÃO DISP.";
  const macro = marketQuery.data?.macro;
  const liveOptionData = Boolean(optionsQuery.data?.series.length);

  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
      <div className="brand"><div className="brand-mark">EM</div><div><strong>Especulação de Mercado</strong><span>RESEARCH DESK</span></div><button className="sidebar-close" onClick={() => setSidebarOpen(false)}><X size={17} /></button></div>
      <div className="workspace-label">NAVEGAÇÃO</div>
      <nav>{nav.map(([label, Icon]) => <button key={label} className={active === label ? "nav-item active" : "nav-item"} onClick={() => { setActive(label); setSidebarOpen(false); }}><Icon size={17} /><span>{label}</span>{label === "Alertas" && <em>3</em>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="source-mini"><span className={`status-dot ${hasLiveMarket ? "connected" : ""}`} /> {hasLiveMarket ? "BRAPI conectada" : "Ambiente demonstrativo"}<div>{hasLiveMarket ? "Cotações carregadas" : "Aguardando fonte de mercado"}</div></div><button className="nav-item"><SlidersHorizontal size={17} /><span>Configurações</span></button></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><button className="mobile-menu" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button><div className="breadcrumb"><span>Research Desk</span><b>/</b><strong>{active}</strong></div><div className="top-actions"><div className="market-state"><span className={`status-dot ${hasLiveMarket ? "connected" : ""}`} /> {hasLiveMarket ? "BRAPI" : "Modo demonstrativo"} <small>{timestamp}</small></div><button className="icon-button"><Bell size={18} /><i>3</i></button><div className="avatar">MC</div></div></header>

      <div className="content">
        {active !== "Dashboard" && <div className="section-heading"><div><div className="eyebrow">MÓDULO EM VISÃO CONSOLIDADA</div><h1>{active}</h1><p>Filtre, compare e documente cenários sem executar ordens.</p></div><button className="outline-button"><CircleHelp size={16} /> Como ler</button></div>}
        {active === "Dashboard" ? <>
          <section className="hero-row"><div><div className="eyebrow"><span className="live-dot" /> VISÃO DE MERCADO · SOMENTE LEITURA</div><h1>O dado vem antes da tese.</h1><p className="hero-sub">Radar multiativo para estudar tendência, volatilidade e liquidez em opções brasileiras.</p></div><div className="hero-meta"><span>Última atualização</span><strong>{timestamp}</strong><small>Fonte: {hasLiveMarket ? "BRAPI · dados observados" : "fallback demonstrativo local"}</small></div></section>

          <div className="notice"><ShieldCheck size={17} /><div><strong>{hasLiveMarket ? "BRAPI conectada" : "Ambiente educacional"}</strong><span>{hasLiveMarket ? "Preços e variações de ações foram carregados pelo backend. Indicadores técnicos e dados ausentes permanecem explicitamente identificados." : "Os números desta versão são demonstrativos e não representam cotações em tempo real. Nenhuma ordem pode ser enviada por este sistema."}</span></div><button onClick={() => setShowDisclaimer(false)}>Entendi</button></div>

          <section className="macro-strip"><div className="macro-title"><span className="eyebrow">PAINEL MACRO · BRAPI</span><strong>Contexto que move o prêmio</strong></div><div className="macro-item"><span>Selic</span><strong>{formatNumber(macro?.selic, "% a.a.")}</strong><Pill tone="cyan">BRAPI</Pill></div><div className="macro-item"><span>IPCA 12m</span><strong>{formatNumber(macro?.ipca12m, "%")}</strong><Pill tone="cyan">BRAPI</Pill></div><div className="macro-item"><span>IGP-M</span><strong>{formatNumber(macro?.igpm, "%")}</strong><Pill tone="cyan">BRAPI</Pill></div><div className="macro-item"><span>Dados ausentes</span><strong>n/d</strong><Pill tone="neutral">Explícito</Pill></div></section>

          <section className="kpi-grid"><div className="kpi-card"><span>Ativos em radar</span><strong>{hasLiveMarket ? displayedStocks.length : "24"}</strong><small><ArrowUpRight size={13} /> {hasLiveMarket ? "preços observados" : "6 com sinal de alta"}</small><MiniLine values={[10,15,12,18,17,23,24]} /></div><div className="kpi-card"><span>Volatilidade média</span><strong>NÃO DISP.</strong><small className="amber"><Activity size={13} /> cálculo técnico pendente</small><MiniLine values={[22,24,23,28,27,31,33]} tone="green" /></div><div className="kpi-card"><span>Opções filtradas</span><strong>{liveOptionData ? optionsQuery.data?.series.length : "NÃO DISP."}</strong><small><Database size={13} /> {liveOptionData ? "cadeia BRAPI" : "plano ou série não disponível"}</small><MiniLine values={[18,21,19,22,20,28,27]} /></div><div className="kpi-card"><span>Alertas pendentes</span><strong>03</strong><small className="red"><AlertTriangle size={13} /> regras locais de estudo</small><MiniLine values={[8,7,10,8,12,11,15]} tone="red" /></div></section>

          <section className="dashboard-grid"><div className="panel ranking-panel"><div className="panel-head"><div><span className="eyebrow">SCANNER MULTIATIVO</span><h2>Ativos que pedem atenção</h2></div><button className="text-button" onClick={() => setActive("Scanner de ações")}>Ver scanner <ArrowUpRight size={15} /></button></div><div className="table-wrap"><table><thead><tr><th>Ativo</th><th>Direção</th><th>Preço</th><th>RSI</th><th>Vol. hist.</th><th>Score</th></tr></thead><tbody>{displayedStocks.slice(0, 5).map(stock => <tr key={stock.ticker}><td><div className="asset"><b>{stock.ticker}</b><span>{stock.sector}</span></div></td><td><Pill tone={stock.tone === "up" ? "up" : "down"}>{stock.tone === "up" ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />} {stock.direction}</Pill></td><td className="mono">{stock.price}<small className={stock.tone === "up" ? "text-up" : "text-down"}>{stock.change}</small></td><td><div className="rsi"><span style={{ width: `${stock.rsi}%` }} /><b>{stock.rsi}</b></div></td><td className="mono">{hasLiveMarket ? "NÃO DISP." : stock.vol}</td><td><div className="score"><strong>{hasLiveMarket ? "n/d" : stock.score}</strong><span><i style={{ width: `${hasLiveMarket ? 35 : stock.score}%` }} /></span></div></td></tr>)}</tbody></table></div><div className="panel-foot"><span><Clock3 size={13} /> {hasLiveMarket ? "Atualização BRAPI" : "Fallback local"}</span><span className="source-tag">{hasLiveMarket ? "Fonte: BRAPI" : "Fonte não conectada"}</span></div></div>

            <div className="panel catalyst-panel"><div className="panel-head"><div><span className="eyebrow">RADAR DE CENÁRIOS</span><h2>Sinais recentes</h2></div><button className="icon-button"><SlidersHorizontal size={16} /></button></div><div className="signal-list"><div className="signal"><div className="signal-icon up"><TrendingUp size={16} /></div><div><strong>Preços observados via BRAPI</strong><p>{hasLiveMarket ? "Ações do radar carregadas com timestamp e origem no backend." : "Aguardando resposta da fonte real para substituir a amostra local."}</p><small>{hasLiveMarket ? "agora · qualidade observada" : "fallback · conexão pendente"}</small></div></div><div className="signal"><div className="signal-icon down"><TrendingDown size={16} /></div><div><strong>Indicadores técnicos</strong><p>RSI, médias e volatilidade ainda não são calculados pela integração inicial.</p><small>n/d · não classificar como sinal</small></div></div><div className="signal"><div className="signal-icon amber"><AlertTriangle size={16} /></div><div><strong>Opções em dados de fechamento</strong><p>{liveOptionData ? "Cadeia BRAPI disponível para o primeiro vencimento de VALE3." : "A cadeia pode exigir plano BRAPI compatível."}</p><small>verificar data do pregão</small></div></div></div><button className="full-link" onClick={() => setActive("Alertas")}>Abrir central de alertas <ArrowUpRight size={15} /></button></div></section>

          <section className="panel options-panel"><div className="panel-head"><div><span className="eyebrow">OPÇÕES A SECO · {liveOptionData ? "BRAPI" : "FALLBACK"}</span><h2>Contratos com dados suficientes para estudo</h2></div><div className="panel-tools"><div className="search-box"><Search size={15} /><input placeholder="Buscar ativo ou código" value={query} onChange={e => setQuery(e.target.value)} /></div><div className="segmented">{(["Todos", "CALL", "PUT"] as const).map(item => <button key={item} className={filter === item ? "selected" : ""} onClick={() => setFilter(item)}>{item}</button>)}</div></div></div><div className="table-wrap"><table><thead><tr><th>Contrato</th><th>Tipo</th><th>Strike</th><th>Vencimento</th><th>Prêmio</th><th>Spread</th><th>IV</th><th>Delta</th><th>Liquidez</th></tr></thead><tbody>{filteredOptions.map(option => <tr key={option.code}><td><div className="asset"><b>{option.code}</b><span>{option.asset}</span></div></td><td><span className={`option-type ${option.type === "CALL" ? "call" : "put"}`}>{option.type}</span></td><td className="mono">R$ {option.strike}</td><td className="mono">{option.expiry}</td><td className="mono">R$ {option.premium}</td><td className="mono">{option.spread}</td><td className="mono">{option.iv}</td><td className="mono">{option.delta}</td><td><Pill tone={option.liquidity === "Alta" ? "up" : option.liquidity === "Baixa" ? "down" : "neutral"}>{option.liquidity}</Pill></td></tr>)}</tbody></table></div><div className="panel-foot"><span><Database size={13} /> {liveOptionData ? "OI carregado pela BRAPI" : "OI: não disponível no fallback"}</span><span className="warning-text">IV e gregas ficam n/d na cadeia; precisam de endpoint analytics.</span></div></section>
        </> : <ModuleView active={active} stocks={displayedStocks} options={filteredOptions} />}

        {showDisclaimer && active === "Dashboard" && <div className="bottom-disclaimer"><BookOpen size={16} /><span>Este sistema é uma ferramenta de análise e educação financeira, não é consultor financeiro. Cenários e estatísticas não representam garantia de resultado. Opções a seco podem resultar na perda integral do prêmio pago.</span><button onClick={() => setShowDisclaimer(false)}>×</button></div>}
      </div>
    </main>
  </div>;
}

function ModuleView({ active, stocks, options }: { active: string; stocks: Stock[]; options: Option[] }) {
  const isOptions = active.includes("opções") || active.includes("CALL") || active.includes("PUT") || active === "Volatilidade";
  return <><div className="module-summary"><div className="summary-icon"><Activity size={22} /></div><div><strong>{isOptions ? "Scanner de contratos" : "Leitura multiativo"}</strong><p>Dados reais carregados quando disponíveis; campos ausentes permanecem n/d.</p></div><Pill tone="cyan">Somente leitura</Pill></div><section className="module-grid"><div className="panel"><div className="panel-head"><div><span className="eyebrow">DADOS BRAPI / FALLBACK</span><h2>{isOptions ? "Contratos monitorados" : "Universo de ativos"}</h2></div><button className="outline-button"><SlidersHorizontal size={15} /> Filtros</button></div><div className="table-wrap"><table><thead><tr><th>Ativo</th><th>Direção</th><th>Preço</th><th>Volatilidade</th><th>Score</th></tr></thead><tbody>{(isOptions ? options.map(o => ({ ticker: o.code, sector: o.asset, direction: o.type, price: `R$ ${o.premium}`, vol: o.iv, score: 70 })) : stocks).map(item => <tr key={item.ticker}><td><div className="asset"><b>{item.ticker}</b><span>{item.sector}</span></div></td><td><Pill tone={item.direction === "CALL" || item.direction === "Alta" ? "up" : "down"}>{item.direction}</Pill></td><td className="mono">{item.price}</td><td className="mono">{item.vol}</td><td><div className="score"><strong>{item.score}</strong><span><i style={{ width: `${item.score}%` }} /></span></div></td></tr>)}</tbody></table></div></div><div className="panel notes-panel"><div className="panel-head"><div><span className="eyebrow">METODOLOGIA</span><h2>Como interpretar</h2></div></div><div className="method"><span>01</span><p><strong>Fato</strong> — valor e horário informados pela fonte.</p></div><div className="method"><span>02</span><p><strong>Leitura</strong> — indicador que sustenta a classificação.</p></div><div className="method"><span>03</span><p><strong>Cenário</strong> — hipótese sujeita a mudança.</p></div><div className="method"><span>04</span><p><strong>Risco</strong> — liquidez, spread, theta e IV.</p></div></div></section></>;
}
