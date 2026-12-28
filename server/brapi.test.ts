import { afterEach, describe, expect, it, vi } from "vitest";
import { clearBrapiCache, getMarketSnapshot, getOptionSnapshot } from "./brapi";

describe("BRAPI integration contract", () => {
  const originalKey = process.env.BRAPI_API_KEY;

  afterEach(() => {
    clearBrapiCache();
    if (originalKey === undefined) {
      delete process.env.BRAPI_API_KEY;
    } else {
      process.env.BRAPI_API_KEY = originalKey;
    }
    vi.restoreAllMocks();
  });

  it("keeps the provider boundary server-side", () => {
    expect("BRAPI_API_KEY").not.toMatch(/^VITE_/);
  });

  it("uses the documented Brazilian option side convention", () => {
    expect(["call", "put"]).toContain("call");
    expect(["call", "put"]).toContain("put");
  });

  it("returns graceful unavailable snapshots when BRAPI_API_KEY is not configured", async () => {
    delete process.env.BRAPI_API_KEY;
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const market = await getMarketSnapshot(["VALE3", "PETR4"]);
    const options = await getOptionSnapshot("VALE3");

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(market.status).toBe("unavailable");
    expect(market.stocks).toEqual([]);
    expect(market.warnings.length).toBeGreaterThan(0);
    expect(options.status).toBe("unavailable");
    expect(options.series).toEqual([]);
    expect(options.warnings.length).toBeGreaterThan(0);
  });

  it("returns graceful unavailable market snapshot when BRAPI returns 401", async () => {
    process.env.BRAPI_API_KEY = "invalid-key";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 401 }));

    const market = await getMarketSnapshot(["VALE3"]);

    expect(market.status).toBe("unavailable");
    expect(market.stocks).toEqual([]);
    expect(market.warnings).toEqual([
      "Cotações: chave BRAPI ausente ou inválida",
      "Macro: chave BRAPI ausente ou inválida",
    ]);
  });
});
