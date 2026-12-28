import { getMarketSnapshot, getOptionSnapshot } from "./brapi";
import { getEquitiesOverview } from "./equitiesFeed";
import { getOpcoesNetSnapshot } from "./opcoesNet";

export type SourceAuditItem = {
  id: string;
  name: string;
  scope: string;
  responding: boolean;
  status: "operacional" | "parcial" | "bloqueado" | "indisponivel";
  latencyMs: number;
  populatedFields: string[];
  missingFields: string[];
  effectiveAsOf: string | null;
  dataClassification: "Histórico oficial" | "Atrasado / Fechamento" | "Calculado sobre histórico" | "Bloqueado externamente";
  authorizationStatus: string;
  coverageSummary: string;
  warnings: string[];
};

export type ModuleAuditItem = {
  moduleName: string;
  purpose: string;
  primarySources: string[];
  fixedDataDependency: "Nenhuma (100% dinâmico)" | "Fallback apenas offline" | "Parcial (campos restritos como NÃO DISP.)";
  notes: string;
};

export type QualityAuditReport = {
  auditedAt: string;
  summary: {
    activeSources: number;
    totalSources: number;
    equitiesLive: number;
    equitiesTotal: number;
    adrsLive: number;
    adrsTotal: number;
    optionsLiveContracts: number;
    modulesWithoutFixedData: number;
    totalModules: number;
  };
  sources: SourceAuditItem[];
  modules: ModuleAuditItem[];
};

export async function runQualityAudit(sampleUnderlying = "VALE3"): Promise<QualityAuditReport> {
  const auditedAt = new Date().toISOString();

  const t0Overview = Date.now();
  const overviewPromise = getEquitiesOverview().then(data => ({ data, ms: Date.now() - t0Overview }));

  const t0Opcoes = Date.now();
  const opcoesPromise = getOpcoesNetSnapshot(sampleUnderlying).then(data => ({ data, ms: Date.now() - t0Opcoes }));

  const t0Brapi = Date.now();
  const brapiPromise = getMarketSnapshot(["VALE3", "PETR4"]).then(data => ({ data, ms: Date.now() - t0Brapi }));

  const t0BrapiOpts = Date.now();
  const brapiOptsPromise = getOptionSnapshot(sampleUnderlying).then(data => ({ data, ms: Date.now() - t0BrapiOpts }));

  const [overviewRes, opcoesRes, brapiRes, brapiOptsRes] = await Promise.all([
    overviewPromise,
    opcoesPromise,
    brapiPromise,
    brapiOptsPromise,
  ]);

  const overview = overviewRes.data;
  const opcoes = opcoesRes.data;
  const brapi = brapiRes.data;
  const brapiOpts = brapiOptsRes.data;

  const equitiesLive = overview.equities.filter(e => e.price != null).length;
  const equitiesTotal = overview.equities.length;
  const equitiesMissing = overview.equities.filter(e => e.price == null).map(e => e.symbol);
  const adrsLive = overview.adrs.filter(a => a.price != null).length;
  const adrsTotal = overview.adrs.length;
  const adrsMissing = overview.adrs.filter(a => a.price == null).map(a => a.symbol);
  const bcbFieldsCount = [overview.macro.selic, overview.macro.ipca12m, overview.macro.igpm].filter(v => v != null).length;
  const hasBrapiKey = Boolean(process.env.BRAPI_API_KEY?.trim());

  const sources: SourceAuditItem[] = [
    {
      id: "bcb-sgs",
      name: "Banco Central do Brasil (SGS)",
      scope: "Macro oficial (Selic, IPCA 12m, IGP-M)",
      responding: bcbFieldsCount > 0,
      status: bcbFieldsCount === 3 ? "operacional" : bcbFieldsCount > 0 ? "parcial" : "indisponivel",
      latencyMs: overviewRes.ms,
      populatedFields: [
        ...(overview.macro.selic != null ? ["Selic Meta (série 432)"] : []),
        ...(overview.macro.ipca12m != null ? ["IPCA 12m (série 13522)"] : []),
        ...(overview.macro.igpm != null ? ["IGP-M mensal (série 189)"] : []),
      ],
      missingFields: [
        ...(overview.macro.selic == null ? ["Selic"] : []),
        ...(overview.macro.ipca12m == null ? ["IPCA 12m"] : []),
        ...(overview.macro.igpm == null ? ["IGP-M"] : []),
      ],
      effectiveAsOf: [
        overview.macro.asOf.selic ? `Selic: ${overview.macro.asOf.selic}` : null,
        overview.macro.asOf.ipca12m ? `IPCA: ${overview.macro.asOf.ipca12m}` : null,
        overview.macro.asOf.igpm ? `IGP-M: ${overview.macro.asOf.igpm}` : null,
      ]
        .filter(Boolean)
        .join(" · ") || null,
      dataClassification: "Histórico oficial",
      authorizationStatus: "API pública oficial do Banco Central (uso livre e aberto)",
      coverageSummary: `${bcbFieldsCount}/3 séries macro oficiais preenchidas`,
      warnings: [],
    },
    {
      id: "yahoo-finance",
      name: "Yahoo Finance (Chart API)",
      scope: "Ibovespa, USD/BRL, 19 ações B3, 17 ADRs e séries históricas (RSI/Vol)",
      responding: equitiesLive > 0 || adrsLive > 0,
      status:
        equitiesLive === equitiesTotal && adrsLive === adrsTotal && overview.ibovespa != null
          ? "operacional"
          : equitiesLive > 0 || adrsLive > 0
            ? "parcial"
            : "indisponivel",
      latencyMs: overviewRes.ms,
      populatedFields: [
        "Ibovespa (^BVSP) e variação",
        "Câmbio USD/BRL",
        "Preço, variação %, volume e faixa 52s (B3 e ADRs)",
        "Fechamentos 3m → RSI(14) e Volatilidade 20d calculados",
        "Paridade cambial BRL das ADRs",
      ],
      missingFields: [
        ...(equitiesMissing.length ? [`Ações sem retorno: ${equitiesMissing.join(", ")}`] : []),
        ...(adrsMissing.length ? [`ADRs sem retorno: ${adrsMissing.join(", ")}`] : []),
        "Book de ofertas em tempo real (bid/ask)",
      ],
      effectiveAsOf:
        overview.equities.find(e => e.asOf)?.asOf ??
        overview.adrs.find(a => a.asOf)?.asOf ??
        overview.macro.asOf.ibovespa ??
        null,
      dataClassification: "Atrasado / Fechamento",
      authorizationStatus: "Endpoint público não oficial (sem SLA comercial; uso educacional com cache 3 min)",
      coverageSummary: `B3: ${equitiesLive}/${equitiesTotal} · ADRs: ${adrsLive}/${adrsTotal} · IBOV: ${overview.ibovespa != null ? "OK" : "N/D"}`,
      warnings: equitiesMissing.length || adrsMissing.length
        ? [`Ativos sem retorno: ${[...equitiesMissing, ...adrsMissing].join(", ")}`]
        : [],
    },
    {
      id: "opcoes-net",
      name: "opcoes.net.br",
      scope: `Cadeia de opções B3 (amostra auditada: ${opcoes.underlying})`,
      responding: opcoes.series.length > 0,
      status: opcoes.series.length > 0 ? "operacional" : "indisponivel",
      latencyMs: opcoesRes.ms,
      populatedFields: [
        "Código da série, Tipo (CALL/PUT), Modelo (A/E), Moneyness (ITM/ATM/OTM)",
        "Strike, Distância %, Último prêmio, Prêmio %",
        "Número de negócios, Volume negociado e Data do último negócio",
        "Lista completa de vencimentos e dias úteis (DU)",
      ],
      missingFields: [
        "Volatilidade Implícita (IV) — ofuscada no acesso público",
        "Gregas (Delta, Gamma, Theta, Vega) — restritas a assinantes",
        "Bid/Ask em tempo real e Open Interest",
      ],
      effectiveAsOf: opcoes.series.find(s => s.asOf)?.asOf ?? opcoes.requestedAt,
      dataClassification: "Atrasado / Fechamento",
      authorizationStatus: "Portal público de terceiros (sem contrato comercial; espaçamento e cache 5 min no servidor)",
      coverageSummary: `${opcoes.tradedContracts} negociadas / ${opcoes.totalContracts} séries (${opcoes.expirations.length} vencimentos)`,
      warnings: opcoes.warnings,
    },
    {
      id: "brapi",
      name: "BRAPI (API v2)",
      scope: "Cotações de ações B3 (macro e opções restritos ao plano)",
      responding: brapi.stocks.length > 0,
      status: brapi.stocks.length > 0 ? "parcial" : "indisponivel",
      latencyMs: brapiRes.ms,
      populatedFields: brapi.stocks.length > 0
        ? ["Preço de fechamento, variação %, volume e timestamp (ações liberadas no plano)"]
        : [],
      missingFields: [
        ...(Object.keys(brapi.macro).length === 0 ? ["Macro (/macro — HTTP 403 no plano atual)"] : []),
        ...(brapiOpts.series.length === 0 ? ["Opções (/options — HTTP 403 no plano atual)"] : []),
        "Lotes grandes de ações (limite de símbolos/taxa do plano)",
      ],
      effectiveAsOf: brapi.stocks[0]?.asOf ?? null,
      dataClassification: "Atrasado / Fechamento",
      authorizationStatus: hasBrapiKey
        ? "Chave oficial BRAPI_API_KEY configurada no servidor (cobertura limitada ao plano contratado)"
        : "BRAPI_API_KEY ausente no servidor",
      coverageSummary: `Amostra 2 ativos: ${brapi.stocks.length}/2 · Opções BRAPI: ${brapiOpts.series.length}`,
      warnings: [...brapi.warnings, ...brapiOpts.warnings].slice(0, 3),
    },
    {
      id: "investing-com",
      name: "br.investing.com",
      scope: "Referência externa (Ações Brasil & Brazil ADRs)",
      responding: false,
      status: "bloqueado",
      latencyMs: 0,
      populatedFields: [],
      missingFields: ["Leitura automatizada bloqueada por Cloudflare (HTTP 403)"],
      effectiveAsOf: null,
      dataClassification: "Bloqueado externamente",
      authorizationStatus: "Sem API oficial e sem login Google via servidor; disponível apenas via link direto no navegador",
      coverageSummary: "Substituído por Yahoo Finance (B3 + ADRs) + links diretos",
      warnings: ["Não adicionar scraping autenticado; manter apenas como link de referência manual."],
    },
  ];

  const modules: ModuleAuditItem[] = [
    {
      moduleName: "1. Dashboard",
      purpose: "Resumo de indicadores, fontes e atualização",
      primarySources: ["BCB SGS", "Yahoo Finance", "BRAPI", "opcoes.net.br"],
      fixedDataDependency: equitiesLive > 0 && opcoes.series.length > 0 ? "Nenhuma (100% dinâmico)" : "Fallback apenas offline",
      notes: "Macro, Ibovespa, ações, ADRs e opções vêm de fontes vivas; fallback só entra se todas falharem.",
    },
    {
      moduleName: "2. Scanner de ações",
      purpose: "Histórico, tendências e indicadores técnicos",
      primarySources: ["Yahoo Finance (3m)", "BRAPI"],
      fixedDataDependency: equitiesLive > 0 ? "Nenhuma (100% dinâmico)" : "Fallback apenas offline",
      notes: "19 ações B3 com preço, faixa 52s, RSI(14) e Volatilidade 20d calculados sobre fechamentos reais.",
    },
    {
      moduleName: "3. ADRs brasileiras",
      purpose: "Preços históricos, paridade cambial e comparação",
      primarySources: ["Yahoo Finance (NYSE/NASDAQ/OTC)", "USD/BRL"],
      fixedDataDependency: adrsLive > 0 ? "Nenhuma (100% dinâmico)" : "Fallback apenas offline",
      notes: "17 ADRs com paridade em BRL e comparação direta (spread %) contra o papel observado na B3.",
    },
    {
      moduleName: "4. Scanner de opções",
      purpose: "Cadastro e consulta histórica de contratos",
      primarySources: ["opcoes.net.br"],
      fixedDataDependency: "Parcial (campos restritos como NÃO DISP.)",
      notes: "Preços, strikes, negócios, volume e vencimentos reais; IV e gregas ficam explicitamente NÃO DISP.",
    },
    {
      moduleName: "5. Análise CALL",
      purpose: "Estudo histórico de contratos CALL",
      primarySources: ["opcoes.net.br"],
      fixedDataDependency: "Parcial (campos restritos como NÃO DISP.)",
      notes: "Filtra contratos CALL reais + simulador educacional de payoff no vencimento baseado no prêmio observado.",
    },
    {
      moduleName: "6. Análise PUT",
      purpose: "Estudo histórico de contratos PUT",
      primarySources: ["opcoes.net.br"],
      fixedDataDependency: "Parcial (campos restritos como NÃO DISP.)",
      notes: "Filtra contratos PUT reais + simulador educacional de payoff no vencimento baseado no prêmio observado.",
    },
    {
      moduleName: "7. Volatilidade",
      purpose: "Volatilidade histórica e comparação entre ativos",
      primarySources: ["Yahoo Finance (3m histórico)"],
      fixedDataDependency: equitiesLive > 0 ? "Nenhuma (100% dinâmico)" : "Fallback apenas offline",
      notes: "Volatilidade anualizada (20 pregões) calculada em tempo real para todas as ações B3 e ADRs.",
    },
    {
      moduleName: "8. Ranking",
      purpose: "Classificação estatística, com metodologia transparente",
      primarySources: ["Yahoo Finance (3m histórico)", "BRAPI"],
      fixedDataDependency: equitiesLive > 0 ? "Nenhuma (100% dinâmico)" : "Fallback apenas offline",
      notes: "Score 0–100 calculado em fórmula aberta (Momento 35% + RSI 30% + Faixa 52s 20% + Volume 15%), sem valores fixos.",
    },
  ];

  const activeSources = sources.filter(s => s.responding).length;
  const modulesWithoutFixedData = modules.filter(m => m.fixedDataDependency === "Nenhuma (100% dinâmico)").length;

  return {
    auditedAt,
    summary: {
      activeSources,
      totalSources: sources.length,
      equitiesLive,
      equitiesTotal,
      adrsLive,
      adrsTotal,
      optionsLiveContracts: opcoes.tradedContracts,
      modulesWithoutFixedData,
      totalModules: modules.length,
    },
    sources,
    modules,
  };
}
