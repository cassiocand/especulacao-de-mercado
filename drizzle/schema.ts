import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  /** Current Manus team role, separate from this site's role. */
  teamRole: varchar("teamRole", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// Relational tables prepared for Paper Trading persistence (MySQL / PostgreSQL via Drizzle ORM)
export const paperPortfolios = mysqlTable("paper_portfolios", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: int("userId"),
  name: varchar("name", { length: 120 }).notNull(),
  initialCapitalCents: int("initialCapitalCents").notNull(),
  maxExposurePct: int("maxExposurePct").default(35).notNull(),
  mode: mysqlEnum("mode", ["PAPER_TRADING"]).default("PAPER_TRADING").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const paperPositions = mysqlTable("paper_positions", {
  id: varchar("id", { length: 64 }).primaryKey(),
  portfolioId: varchar("portfolioId", { length: 64 }).notNull(),
  userId: int("userId"),
  symbol: varchar("symbol", { length: 24 }).notNull(),
  underlyingSymbol: varchar("underlyingSymbol", { length: 16 }).notNull(),
  sector: varchar("sector", { length: 80 }),
  optionType: mysqlEnum("optionType", ["CALL", "PUT"]).notNull(),
  strikeCents: int("strikeCents").notNull(),
  expirationDate: varchar("expirationDate", { length: 16 }).notNull(),
  side: mysqlEnum("side", ["COMPRA", "VENDA"]).notNull(),
  quantity: int("quantity").notNull(),
  initialQuantity: int("initialQuantity").notNull(),
  averageEntryPriceCents: int("averageEntryPriceCents").notNull(),
  totalEntryCostsCents: int("totalEntryCostsCents").notNull(),
  realizedPnlCents: int("realizedPnlCents").default(0).notNull(),
  status: mysqlEnum("status", ["ABERTA", "ENCERRADA", "CANCELADA", "EXPIRADA"]).default("ABERTA").notNull(),
  thesis: text("thesis"),
  closeReason: text("closeReason"),
  openedAt: timestamp("openedAt").defaultNow().notNull(),
  closedAt: timestamp("closedAt"),
});

export const paperOrders = mysqlTable("paper_orders", {
  id: varchar("id", { length: 64 }).primaryKey(),
  portfolioId: varchar("portfolioId", { length: 64 }).notNull(),
  userId: int("userId"),
  symbol: varchar("symbol", { length: 24 }).notNull(),
  underlyingSymbol: varchar("underlyingSymbol", { length: 16 }).notNull(),
  optionType: mysqlEnum("optionType", ["CALL", "PUT"]).notNull(),
  side: mysqlEnum("side", ["COMPRA", "VENDA"]).notNull(),
  actionType: varchar("actionType", { length: 32 }).notNull(),
  quantity: int("quantity").notNull(),
  requestedPriceCents: int("requestedPriceCents").notNull(),
  effectivePriceCents: int("effectivePriceCents").notNull(),
  priceSource: varchar("priceSource", { length: 16 }).notNull(),
  totalCostsCents: int("totalCostsCents").notNull(),
  quoteSource: varchar("quoteSource", { length: 64 }).notNull(),
  quoteStatus: varchar("quoteStatus", { length: 24 }).notNull(),
  mode: mysqlEnum("mode", ["PAPER_TRADING"]).default("PAPER_TRADING").notNull(),
  simulatedAt: timestamp("simulatedAt").defaultNow().notNull(),
});

export const optionQuoteSnapshots = mysqlTable("option_quote_snapshots", {
  id: int("id").autoincrement().primaryKey(),
  symbol: varchar("symbol", { length: 24 }).notNull(),
  underlyingSymbol: varchar("underlyingSymbol", { length: 16 }).notNull(),
  lastPriceCents: int("lastPriceCents"),
  bidPriceCents: int("bidPriceCents"),
  askPriceCents: int("askPriceCents"),
  financialVolumeCents: int("financialVolumeCents"),
  tradesCount: int("tradesCount"),
  openInterest: int("openInterest"),
  source: varchar("source", { length: 64 }).notNull(),
  dataStatus: varchar("dataStatus", { length: 24 }).notNull(),
  capturedAt: timestamp("capturedAt").defaultNow().notNull(),
});

export const paperRiskAlerts = mysqlTable("paper_risk_alerts", {
  id: varchar("id", { length: 64 }).primaryKey(),
  portfolioId: varchar("portfolioId", { length: 64 }).notNull(),
  code: varchar("code", { length: 48 }).notNull(),
  severity: mysqlEnum("severity", ["info", "warning", "critical"]).notNull(),
  symbol: varchar("symbol", { length: 24 }),
  title: varchar("title", { length: 160 }).notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const paperAuditLogs = mysqlTable("paper_audit_logs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  eventType: varchar("eventType", { length: 48 }).notNull(),
  actor: varchar("actor", { length: 120 }).notNull(),
  symbol: varchar("symbol", { length: 24 }),
  details: text("details").notNull(),
  mode: mysqlEnum("mode", ["PAPER_TRADING"]).default("PAPER_TRADING").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

