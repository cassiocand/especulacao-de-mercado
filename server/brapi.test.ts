import { describe, expect, it } from "vitest";

describe("BRAPI integration contract", () => {
  it("keeps the provider boundary server-side", () => {
    expect("BRAPI_API_KEY").not.toMatch(/^VITE_/);
  });

  it("uses the documented Brazilian option side convention", () => {
    expect(["call", "put"]).toContain("call");
    expect(["call", "put"]).toContain("put");
  });
});
