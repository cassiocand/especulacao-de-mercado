import { afterEach, describe, expect, it, vi } from "vitest";
import { clearBrapiCache } from "./brapi";
import { clearEquitiesFeedCache } from "./equitiesFeed";
import { clearOpcoesNetCache } from "./opcoesNet";
import { runQualityAudit } from "./qualityAudit";

describe("qualityAudit (Point 6)", () => {
  afterEach(() => {
    clearEquitiesFeedCache();
    clearOpcoesNetCache();
    clearBrapiCache();
    vi.restoreAllMocks();
  });

  it("audits all 5 sources and all 8 modules with live status, fields, timestamps, and authorization", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("bcdata.sgs.432")) {
        return new Response(JSON.stringify([{ data: "27/01/2027", valor: "13.75" }]), { status: 200 });
      }
      if (url.includes("bcdata.sgs.13522")) {
        return new Response(JSON.stringify([{ data: "01/11/2026", valor: "4.82" }]), { status: 200 });
      }
      if (url.includes("bcdata.sgs.189")) {
        return new Response(JSON.stringify([{ data: "01/11/2026", valor: "1.24" }]), { status: 200 });
      }
      if (url.includes("USDBRL%3DX")) {
        return new Response(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: 5.65 } }] } }), {
          status: 200,
        });
      }
      if (url.includes("%5EBVSP")) {
        return new Response(
          JSON.stringify({
            chart: {
              result: [{ meta: { regularMarketPrice: 166987.44, regularMarketChangePercent: 0.63, regularMarketTime: 1798059957 } }],
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes("opcoes.net.br/listaopcoes/completa")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              vencimentos: [
                { value: "2027-01-15", text: "15/01/27", selected: true, disabled: false, dataAttributes: { du: "12", w: "" } },
              ],
              cotacoesOpcoes: [
                [
                  "VALEA562_2027",
                  "S",
                  "CALL",
                  "E",
                  "ATM",
                  54.39,
                  -0.0129,
                  0.035,
                  1.93,
                  546,
                  1023816,
                  "2026-12-23",
                  '<img src="/images/volblur.png">',
                  '<img src="/images/volblur.png">',
                  '<img src="/images/volblur.png">',
                  '<img src="/images/volblur.png">',
                  '<img src="/images/volblur.png">',
                  "VALE3",
                ],
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("brapi.dev")) {
        return new Response(JSON.stringify({ error: true, message: "Forbidden" }), { status: 403 });
      }

      const closes = Array.from({ length: 25 }, (_, i) => 20 + (i % 3) * 0.5 + i * 0.1);
      return new Response(
        JSON.stringify({
          chart: {
            result: [
              {
                meta: {
                  regularMarketPrice: 25,
                  regularMarketChangePercent: 1.2,
                  regularMarketVolume: 2_000_000,
                  regularMarketTime: 1798059957,
                  fiftyTwoWeekHigh: 30,
                  fiftyTwoWeekLow: 18,
                },
                indicators: { quote: [{ close: closes }] },
              },
            ],
          },
        }),
        { status: 200 }
      );
    });

    const report = await runQualityAudit("VALE3");

    expect(report.sources).toHaveLength(5);
    expect(report.modules).toHaveLength(8);
    expect(report.summary.totalModules).toBe(8);
    expect(report.summary.equitiesLive).toBe(19);
    expect(report.summary.equitiesTotal).toBe(19);
    expect(report.summary.adrsLive).toBe(17);
    expect(report.summary.adrsTotal).toBe(17);
    expect(report.summary.optionsLiveContracts).toBe(1);

    const bcb = report.sources.find(s => s.id === "bcb-sgs");
    const yahoo = report.sources.find(s => s.id === "yahoo-finance");
    const opcoes = report.sources.find(s => s.id === "opcoes-net");
    const investing = report.sources.find(s => s.id === "investing-com");

    expect(bcb?.status).toBe("operacional");
    expect(yahoo?.status).toBe("operacional");
    expect(opcoes?.status).toBe("operacional");
    expect(investing?.status).toBe("bloqueado");
    expect(report.modules.map(m => m.moduleName)).toEqual([
      "1. Dashboard",
      "2. Scanner de ações",
      "3. ADRs brasileiras",
      "4. Scanner de opções",
      "5. Análise CALL",
      "6. Análise PUT",
      "7. Volatilidade",
      "8. Ranking",
    ]);
  });
});
