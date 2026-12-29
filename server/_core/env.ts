// Platform values are read at use time. See the Webdev service/authentication skills.
export const ENV = {
  get appId() { return process.env.MANUS_PROJECT_ID ?? ""; },
  get cookieSecret() { return process.env.MANUS_JWT_SECRET ?? ""; },
  get databaseUrl() { return process.env.DATABASE_URL ?? ""; },
  get oAuthServerUrl() { return process.env.MANUS_OAUTH_API_URL ?? ""; },
  // Preserve the legacy hint when supplied; otherwise roles remain application data.
  get ownerOpenId() { return process.env.OWNER_OPEN_ID ?? ""; },
  get isProduction() { return process.env.NODE_ENV === "production"; },
  get forgeApiUrl() { return process.env.MANUS_API_URL ?? ""; },
  get forgeApiKey() { return process.env.MANUS_API_KEY ?? ""; },
  get brapiApiKey() { return process.env.BRAPI_API_KEY ?? ""; },
  get paperTradingOnly() { return process.env.PAPER_TRADING_ONLY !== "false"; },
  get paperTradingInitialCapital() {
    const parsed = Number(process.env.PAPER_TRADING_INITIAL_CAPITAL ?? "100000");
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 100_000;
  },
  get paperTradingMaxExposurePct() {
    const parsed = Number(process.env.PAPER_TRADING_MAX_EXPOSURE_PCT ?? "35");
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : 35;
  },
};
