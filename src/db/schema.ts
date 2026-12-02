import { pgTable, serial, text, integer, boolean, timestamp, uuid } from "drizzle-orm/pg-core";

/** Store orders are never affected by reference-data sync. Only an authenticated
 * Stripe response/webhook can move a Stripe order from pending to complete. */
export const storeOrders = pgTable("store_orders", {
  id: uuid("id").primaryKey(),
  ownerHash: text("owner_hash").notNull(),
  sku: text("sku").notNull(),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull(),
  provider: text("provider").notNull(),
  status: text("status").notNull().default("pending"),
  priceId: text("price_id"),
  sessionId: text("session_id").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});
export type StoreOrder = typeof storeOrders.$inferSelect;

export const fighters = pgTable("fighters", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  team: text("team").notNull(),
  origin: text("origin").notNull(),
  fightingStyle: text("fighting_style").notNull(),
  power: integer("power").notNull().default(80),
  speed: integer("speed").notNull().default(80),
  technique: integer("technique").notNull().default(80),
  stamina: integer("stamina").notNull().default(80),
  description: text("description").notNull(),
  color: text("color").notNull().default("#dc2626"),
  debut: text("debut").notNull(),
  isBoss: boolean("is_boss").default(false),
  votes: integer("votes").default(0),
});

export const teams = pgTable("teams", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  members: text("members").notNull(),
  description: text("description").notNull(),
  color: text("color").notNull().default("#dc2626"),
  wins: integer("wins").default(0),
});

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  year: integer("year").notNull(),
  description: text("description").notNull(),
  platform: text("platform").notNull(),
});

export const stages = pgTable("stages", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  location: text("location").notNull(),
  description: text("description").notNull(),
  year: text("year").notNull(),
});

export const teamBuilds = pgTable("team_builds", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  fighter1: text("fighter1").notNull(),
  fighter2: text("fighter2").notNull(),
  fighter3: text("fighter3").notNull(),
  totalPower: integer("total_power").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const votes = pgTable("votes", {
  id: serial("id").primaryKey(),
  fighterId: integer("fighter_id").notNull(),
  fighterName: text("fighter_name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
/** Key/value bookkeeping, currently used to remember which revision of the
 *  reference data (src/lib/data.ts) is loaded into the database. */
export const appMeta = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
