import "server-only";
import Stripe from "stripe";
import { createHash } from "node:crypto";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { storeOrders, type StoreOrder } from "@/db/schema";
import { ensureSchema } from "@/db/ensure-schema";
import { ORDER_ID, PRINT, type CheckoutMode } from "./catalog";

export const BUYER_COOKIE = "kof_print_buyer";
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function checkoutMode(): CheckoutMode {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return "demo";
  // Never convert a misconfigured or live Stripe account to a fake success.
  return /^(sk|rk)_test_.+/.test(key) ? "stripe" : "unavailable";
}

let sdk: Stripe | undefined;
export function stripeClient(): Stripe {
  if (checkoutMode() !== "stripe") throw new Error("A Stripe test secret key is required.");
  return (sdk ??= new Stripe(process.env.STRIPE_SECRET_KEY!.trim(), {
    maxNetworkRetries: 1, timeout: 12000,
    appInfo: { name: "KOF Archive Store", version: "1.0.0" },
  }));
}

/** Stable lookup key + Stripe idempotency protects against double provisioning
 * across processes. The Product and its one-time Price persist in test mode. */
export async function catalogPrice(client = stripeClient()) {
  const list = await client.prices.list({ lookup_keys: [PRINT.lookupKey], active: true, limit: 1 });
  const price = list.data[0] ?? await client.prices.create({
    currency: PRINT.currency,
    unit_amount: PRINT.price,
    lookup_key: PRINT.lookupKey,
    metadata: { sku: PRINT.sku, application: "kof-archive-store" },
    product_data: { name: `${PRINT.name} — Digital Art Print`, metadata: { sku: PRINT.sku } },
  }, { idempotencyKey: `catalog:${PRINT.lookupKey}` });
  if (price.livemode || !price.active || price.type !== "one_time" || price.unit_amount !== PRINT.price || price.currency !== PRINT.currency || price.metadata.sku !== PRINT.sku) {
    throw new Error("The configured test catalog does not match this edition.");
  }
  return price.id;
}

export async function storeReady() {
  const state = await ensureSchema();
  if (!state.ok) throw new Error("Order storage is temporarily unavailable.");
}

export async function ownedOrder(id: string, token?: string): Promise<StoreOrder | null> {
  if (!ORDER_ID.test(id) || !token || !/^[a-f0-9]{64}$/.test(token)) return null;
  await storeReady();
  const [order] = await db.select().from(storeOrders)
    .where(and(eq(storeOrders.id, id), eq(storeOrders.ownerHash, digest(token)))).limit(1);
  return order ?? null;
}

/** Called by a signed webhook or by a returning buyer. Reading the Checkout
 * Session from Stripe (not URL parameters) is the payment authority. The single
 * conditional UPDATE makes fulfillment safe to repeat, even concurrently. */
export async function reconcileSession(sessionId: string, expectedOrder?: string, client = stripeClient()): Promise<boolean> {
  if (!/^cs_test_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  const session = await client.checkout.sessions.retrieve(sessionId, { expand: ["line_items"] });
  const id = session.metadata?.order_id;
  if (!id || !ORDER_ID.test(id) || (expectedOrder && expectedOrder !== id) || session.livemode ||
      session.metadata?.store !== "kof-archive" || session.metadata?.sku !== PRINT.sku || session.client_reference_id !== id || session.mode !== "payment") return false;
  await storeReady();
  const [order] = await db.select().from(storeOrders).where(eq(storeOrders.id, id)).limit(1);
  if (!order || order.provider !== "stripe" || order.sku !== PRINT.sku || (order.sessionId && order.sessionId !== session.id)) return false;
  const match = and(eq(storeOrders.id, id), eq(storeOrders.provider, "stripe"), eq(storeOrders.status, "pending"), or(isNull(storeOrders.sessionId), eq(storeOrders.sessionId, session.id)));
  if (session.status === "expired") {
    await db.update(storeOrders).set({ status: "expired", sessionId: session.id }).where(match);
    return false;
  }
  const line = session.line_items?.data[0];
  if (session.status !== "complete" || session.payment_status !== "paid" || session.currency !== order.currency ||
      session.amount_total !== order.amount || session.line_items?.data.length !== 1 || session.line_items.has_more ||
      line?.quantity !== 1 || !order.priceId || line.price?.id !== order.priceId) return false;
  if (order.status === "complete") return true;
  const updated = await db.update(storeOrders).set({ status: "complete", sessionId: session.id, completedAt: new Date() }).where(match).returning({ id: storeOrders.id });
  if (updated.length) return true;
  const [current] = await db.select({ status: storeOrders.status }).from(storeOrders).where(eq(storeOrders.id, id));
  return current?.status === "complete";
}

/** No caller-supplied redirect targets. Set STORE_BASE_URL behind custom proxies. */
export function storeOrigin(request: Request) {
  const configured = process.env.STORE_BASE_URL?.trim();
  const raw = request.headers.get("origin");
  const fallback = new URL(request.url);
  const origin = new URL(configured || raw || fallback.origin);
  if (!/^https?:$/.test(origin.protocol) || origin.username || origin.password) throw new Error("Invalid store origin");
  if (raw && new URL(raw).origin !== origin.origin) throw new Error("Unexpected checkout origin");
  if (!configured) {
    const hosts = [request.headers.get("host"), request.headers.get("x-forwarded-host")?.split(",")[0]?.trim(), fallback.host];
    if (!hosts.includes(origin.host)) throw new Error("Unexpected checkout host");
  }
  return origin.origin;
}
