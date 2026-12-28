import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearEquitiesFeedCache,
  computeAnnualizedVolatility,
  computeRsi14,
  getEquitiesOverview,
} from "./equitiesFeed";

describe("equities & ADRs feed", () => {
  afterEach(() => {
    clearEquitiesFeedCache();
    vi.restoreAllMocks();
  });

  it("computes RSI(14) accurately and returns null for short series", () => {
    expect(computeRsi14([10, 11, 12])).toBeNull();
    const rising = Array.from({ length: 20 }, (_, i) => 10 + i);
    expect(computeRsi14(rising)).toBe(100);
    const alternating = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 50 : 51));
    const rsi = computeRsi14(alternating);
    expect(rsi).not.toBeNull();
    expect(rsi!).toBeGreaterThan(40);
    expect(rsi!).toBeLessThan(60);
  });

  it("computes annualized historical volatility and returns null for short series", () => {
    expect(computeAnnualizedVolatility([10, 11])).toBeNull();
    const flat = Array.from({ length: 20 }, () => 50);
    expect(computeAnnualizedVolatility(flat)).toBe(0);
    const volatile = [10, 11, 9.5, 11.5, 10, 12, 9.8, 11.2, 10.1, 11.8];
    const vol = computeAnnualizedVolatility(volatile);
    expect(vol).not.toBeNull();
    expect(vol!).toBeGreaterThan(0);
  });

  it("assembles B3 equities, Brazil ADRs with BRL parity, and BCB macro indicators", async () => {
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
        return new Response(
          JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: 5.5 } }] } }),
          { status: 200 }
        );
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
      const closes = Array.from({ length: 25 }, (_, i) => 10 + (i % 3) * 0.4 + i * 0.05);
      return new Response(
        JSON.stringify({
          chart: {
            result: [
              {
                meta: {
                  regularMarketPrice: 10,
                  regularMarketChangePercent: 1.5,
                  regularMarketVolume: 1_500_000,
                  regularMarketTime: 1798059957,
                  fiftyTwoWeekHigh: 14,
                  fiftyTwoWeekLow: 8,
                },
                indicators: { quote: [{ close: closes }] },
              },
            ],
          },
        }),
        { status: 200 }
      );
    });

    const overview = await getEquitiesOverview();

    expect(overview.status).toBe("live");
    expect(overview.usdBrl).toBe(5.5);
    expect(overview.ibovespa).toBe(166987.44);
    expect(overview.ibovespaChangePercent).toBe(0.63);
    expect(overview.macro.selic).toBe(13.75);
    expect(overview.macro.ipca12m).toBe(4.82);
    expect(overview.macro.igpm).toBe(1.24);

    const equitySymbols = overview.equities.map(e => e.symbol);
    for (const ticker of ["EMBJ3", "AXIA3", "EQTL3", "CPLE3", "ENEV3", "EGIE3", "ENGI11", "SBSP3"]) {
      expect(equitySymbols).toContain(ticker);
    }

    const valeAdr = overview.adrs.find(a => a.symbol === "VALE");
    const pbrAdr = overview.adrs.find(a => a.symbol === "PBR-A");
    const embjAdr = overview.adrs.find(a => a.symbol === "EMBJ");
    const elpcAdr = overview.adrs.find(a => a.symbol === "ELPC");
    const axiaAdr = overview.adrs.find(a => a.symbol === "AXIA");
    const sbsAdr = overview.adrs.find(a => a.symbol === "SBS");
    expect(valeAdr?.brlParityPrice).toBe(55); // $10 * 5.5 / 1
    expect(pbrAdr?.brlParityPrice).toBe(27.5); // $10 * 5.5 / 2
    expect(embjAdr?.b3Equivalent).toBe("EMBJ3");
    expect(embjAdr?.brlParityPrice).toBe(55); // $10 * 5.5 / 1
    expect(elpcAdr?.brlParityPrice).toBe(13.75); // $10 * 5.5 / 4
    expect(axiaAdr?.b3Equivalent).toBe("AXIA3");
    expect(sbsAdr?.b3Equivalent).toBe("SBSP3");
    expect(valeAdr?.rsi14).not.toBeNull();
    expect(valeAdr?.volatility20d).not.toBeNull();
  });
});
