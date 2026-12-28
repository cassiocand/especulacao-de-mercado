import { afterEach, describe, expect, it, vi } from "vitest";
import { clearOpcoesNetCache, getOpcoesNetSnapshot, normalizeB3Ticker } from "./opcoesNet";

describe("opcoes.net.br integration", () => {
  afterEach(() => {
    clearOpcoesNetCache();
    vi.restoreAllMocks();
  });

  it("validates B3 ticker format strictly", () => {
    expect(normalizeB3Ticker(" vale3 ")).toBe("VALE3");
    expect(normalizeB3Ticker("bova11")).toBe("BOVA11");
    expect(() => normalizeB3Ticker("https://evil.com")).toThrow("INVALID_TICKER");
    expect(() => normalizeB3Ticker("VALE3&foo=bar")).toThrow("INVALID_TICKER");
  });

  it("parses option chains safely and strips blurred HTML cells to null", async () => {
    const payload = {
      success: true,
      data: {
        vencimentos: [
          { value: "2027-01-15", text: "15/01/27", selected: true, disabled: false, dataAttributes: { du: "12", w: "" } },
          { value: "2027-01-22", text: "22/01/27", selected: false, disabled: false, dataAttributes: { du: "17", w: "W3" } },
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
          [
            "VALEM550_2027",
            "",
            "PUT",
            "A",
            "OTM",
            55.0,
            -0.0018,
            null,
            null,
            null,
            null,
            null,
            '<img src="/images/volblur.png">',
            '<img src="/images/volblur.png">',
            null,
            null,
            null,
            "VALE3",
          ],
        ],
      },
    };

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } })
    );

    const snapshot = await getOpcoesNetSnapshot("VALE3");

    expect(snapshot.status).toBe("live");
    expect(snapshot.provider).toBe("opcoes.net.br");
    expect(snapshot.expirationDate).toBe("2027-01-15");
    expect(snapshot.expirations).toHaveLength(2);
    expect(snapshot.spotPrice).toBeCloseTo(55.1, 1);
    expect(snapshot.totalContracts).toBe(2);
    expect(snapshot.tradedContracts).toBe(1);

    const first = snapshot.series[0];
    expect(first.symbol).toBe("VALEA562");
    expect(first.side).toBe("call");
    expect(first.style).toBe("Europeia");
    expect(first.moneyness).toBe("ATM");
    expect(first.marketMaker).toBe(true);
    expect(first.distancePercent).toBe(-1.29);
    expect(first.premiumPercent).toBe(3.5);
    expect(first.close).toBe(1.93);
    expect(first.trades).toBe(546);
    expect(first.volume).toBe(1023816);
    expect(first.iv).toBeNull();
    expect(first.delta).toBeNull();
  });

  it("handles upstream rate-limit plain text responses gracefully without throwing", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Resource not allowed to your IP address or too many requests. Sorry about that. :/", { status: 200 })
    );

    const snapshot = await getOpcoesNetSnapshot("PETR4");

    expect(snapshot.status).toBe("unavailable");
    expect(snapshot.series).toEqual([]);
    expect(snapshot.warnings[0]).toContain("limite temporário");
  });
});
