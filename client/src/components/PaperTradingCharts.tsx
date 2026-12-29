import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { NormalizedOptionQuote } from "@shared/optionsSimulator";

export type EquityPoint = {
  timestamp: string;
  equityConservative: number;
  equityByMid: number;
  equityByLast: number;
  realizedPnl: number;
  unrealizedPnl: number;
  drawdownPercent: number;
  label: string;
};

export type OperationPnlItem = {
  id: string;
  symbol: string;
  underlyingSymbol: string;
  optionType: "CALL" | "PUT";
  side: "COMPRA" | "VENDA";
  status: string;
  netPnl: number;
};

const TOOLTIP_STYLE = {
  backgroundColor: "#0a1b27",
  border: "1px solid #1e3e4d",
  borderRadius: "6px",
  fontSize: "11px",
  color: "#e7f0f5",
};

function formatBrlShort(val: number) {
  return `R$ ${val.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

export function EquityAndDrawdownCharts({ history }: { history: EquityPoint[] }) {
  const data = history.map((point, i) => ({
    name: point.label || `#${i + 1}`,
    conservador: point.equityConservative,
    ultimo: point.equityByLast,
    pnlAcumulado: Number((point.realizedPnl + point.unrealizedPnl).toFixed(2)),
    drawdown: -Math.abs(point.drawdownPercent),
  }));

  return (
    <div className="sim-charts-grid">
      <div className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">PATRIMÔNIO SIMULADO</span>
            <h2>Evolução do capital (Conservador vs Último)</h2>
          </div>
        </div>
        <div className="sim-chart-box">
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="#15303d" strokeDasharray="3 3" />
              <XAxis dataKey="name" stroke="#6b8a94" fontSize={10} />
              <YAxis stroke="#6b8a94" fontSize={10} tickFormatter={formatBrlShort} width={72} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Line type="monotone" dataKey="conservador" name="Conservador (Bid/Ask)" stroke="#27d3c2" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="ultimo" name="Pelo Último (Last)" stroke="#e3a74a" strokeWidth={1.6} strokeDasharray="4 3" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">P&L ACUMULADO & DRAWDOWN</span>
            <h2>Resultado acumulado (R$) e queda máxima (%)</h2>
          </div>
        </div>
        <div className="sim-chart-box">
          <ResponsiveContainer width="100%" height={230}>
            <AreaChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="#15303d" strokeDasharray="3 3" />
              <XAxis dataKey="name" stroke="#6b8a94" fontSize={10} />
              <YAxis yAxisId="left" stroke="#6b8a94" fontSize={10} tickFormatter={formatBrlShort} width={68} />
              <YAxis yAxisId="right" orientation="right" stroke="#e28480" fontSize={10} tickFormatter={v => `${v}%`} width={44} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Area yAxisId="left" type="monotone" dataKey="pnlAcumulado" name="P&L Acumulado (R$)" stroke="#51d5a9" fill="#0d332f" />
              <Area yAxisId="right" type="monotone" dataKey="drawdown" name="Drawdown (%)" stroke="#e28480" fill="#3a232b" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export function PnlBreakdownCharts({
  pnlByOperation,
  pnlByAsset,
  pnlByType,
}: {
  pnlByOperation: OperationPnlItem[];
  pnlByAsset: Array<{ underlying: string; pnl: number }>;
  pnlByType: Array<{ type: string; pnl: number }>;
}) {
  const opData = pnlByOperation.slice(0, 12).map(o => ({
    name: o.symbol,
    pnl: o.netPnl,
  }));

  return (
    <div className="sim-charts-grid">
      <div className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">RESULTADO POR OPERAÇÃO</span>
            <h2>P&L líquido por contrato simulado</h2>
          </div>
        </div>
        <div className="sim-chart-box">
          {opData.length === 0 ? (
            <div className="empty-cell">Registre uma simulação para visualizar o P&L por operação.</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={opData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="#15303d" strokeDasharray="3 3" />
                <XAxis dataKey="name" stroke="#6b8a94" fontSize={10} />
                <YAxis stroke="#6b8a94" fontSize={10} tickFormatter={formatBrlShort} width={66} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="pnl" name="P&L Líquido (R$)" radius={[4, 4, 0, 0]}>
                  {opData.map((entry, idx) => (
                    <Cell key={`op-${idx}`} fill={entry.pnl >= 0 ? "#51d5a9" : "#e28480"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">P&L POR ATIVO & CALL/PUT</span>
            <h2>Distribuição por ativo-objeto e tipo</h2>
          </div>
        </div>
        <div className="sim-chart-box">
          {pnlByAsset.length === 0 ? (
            <div className="empty-cell">Sem operações registradas para comparação por ativo.</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={[...pnlByAsset.map(a => ({ name: a.underlying, pnl: a.pnl })), ...pnlByType.map(t => ({ name: t.type, pnl: t.pnl }))]} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="#15303d" strokeDasharray="3 3" />
                <XAxis dataKey="name" stroke="#6b8a94" fontSize={10} />
                <YAxis stroke="#6b8a94" fontSize={10} tickFormatter={formatBrlShort} width={66} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="pnl" name="P&L (R$)" radius={[4, 4, 0, 0]}>
                  {[...pnlByAsset, ...pnlByType].map((entry, idx) => (
                    <Cell key={`grp-${idx}`} fill={entry.pnl >= 0 ? "#27d3c2" : "#e28480"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

export function MostTradedVolumeChart({ options }: { options: NormalizedOptionQuote[] }) {
  const top = options
    .filter(o => o.financialVolume != null && o.financialVolume > 0)
    .slice(0, 10)
    .map(o => ({
      name: o.symbol,
      volume: o.financialVolume ?? 0,
      trades: o.tradesCount ?? 0,
      type: o.optionType,
    }));

  if (top.length === 0) return null;

  return (
    <div className="panel options-panel">
      <div className="panel-head">
        <div>
          <span className="eyebrow">TOP 10 VOLUME FINANCEIRO OBSERVADO (OPCOES.NET.BR)</span>
          <h2>Volume financeiro das opções mais negociadas</h2>
        </div>
      </div>
      <div className="sim-chart-box">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={top} margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
            <CartesianGrid stroke="#15303d" strokeDasharray="3 3" />
            <XAxis dataKey="name" stroke="#6b8a94" fontSize={10} />
            <YAxis stroke="#6b8a94" fontSize={10} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} width={58} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Bar dataKey="volume" name="Volume Financeiro (R$)" radius={[4, 4, 0, 0]}>
              {top.map((item, idx) => (
                <Cell key={`vol-${idx}`} fill={item.type === "CALL" ? "#27d3c2" : "#e3a74a"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function RiskAndThetaCharts({
  exposureByUnderlying,
  thetaProjection,
  selectedOption,
}: {
  exposureByUnderlying: Array<{ underlying: string; exposure: number; percent: number }>;
  thetaProjection: Array<{ day: string; cumulativeTheta: number; dailyTheta: number }>;
  selectedOption?: NormalizedOptionQuote | null;
}) {
  const quoteComparisonData = selectedOption
    ? [
        { label: "Bid", valor: selectedOption.bid ?? 0, disponivel: selectedOption.bid != null },
        { label: "Mid", valor: selectedOption.mid ?? 0, disponivel: selectedOption.mid != null },
        { label: "Ask", valor: selectedOption.ask ?? 0, disponivel: selectedOption.ask != null },
        { label: "Último (Last)", valor: selectedOption.last ?? 0, disponivel: selectedOption.last != null },
        { label: "Teórico BSM", valor: selectedOption.greeks.theoreticalPrice ?? 0, disponivel: selectedOption.greeks.theoreticalPrice != null },
      ].filter(d => d.disponivel)
    : [];

  return (
    <div className="sim-charts-grid">
      <div className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">EXPOSIÇÃO POR ATIVO-OBJETO</span>
            <h2>Capital alocado em posições abertas</h2>
          </div>
        </div>
        <div className="sim-chart-box">
          {exposureByUnderlying.length === 0 ? (
            <div className="empty-cell">Nenhuma posição aberta no momento.</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={exposureByUnderlying} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="#15303d" strokeDasharray="3 3" />
                <XAxis dataKey="underlying" stroke="#6b8a94" fontSize={10} />
                <YAxis stroke="#6b8a94" fontSize={10} tickFormatter={formatBrlShort} width={68} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="exposure" name="Exposição (R$)" fill="#27d3c2" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">DECAIMENTO DE THETA (10 DIAS)</span>
            <h2>Impacto teórico acumulado do tempo nas posições abertas</h2>
          </div>
        </div>
        <div className="sim-chart-box">
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={thetaProjection} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="#15303d" strokeDasharray="3 3" />
              <XAxis dataKey="day" stroke="#6b8a94" fontSize={10} />
              <YAxis stroke="#6b8a94" fontSize={10} tickFormatter={formatBrlShort} width={68} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Area type="monotone" dataKey="cumulativeTheta" name="Theta Acumulado (R$)" stroke="#e3a74a" fill="#3b3020" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {quoteComparisonData.length > 0 && selectedOption && (
        <div className="panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">REFERÊNCIA DE PREÇO · {selectedOption.symbol}</span>
              <h2>Comparação Bid / Mid / Ask / Last vs Teórico BSM</h2>
            </div>
          </div>
          <div className="sim-chart-box">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={quoteComparisonData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="#15303d" strokeDasharray="3 3" />
                <XAxis dataKey="label" stroke="#6b8a94" fontSize={10} />
                <YAxis stroke="#6b8a94" fontSize={10} tickFormatter={v => `R$ ${Number(v).toFixed(2)}`} width={64} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="valor" name="Preço (R$)" fill="#54ddd0" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
