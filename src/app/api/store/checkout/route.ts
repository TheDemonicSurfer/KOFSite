import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { storeOrders } from "@/db/schema";
import { ORDER_ID, PRINT } from "@/lib/store/catalog";
import { BUYER_COOKIE, catalogPrice, checkoutMode, digest, ownedOrder, storeOrigin, storeReady, stripeClient } from "@/lib/store/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const mode = checkoutMode();
  let origin: string;
  try { origin = storeOrigin(req); } catch { return NextResponse.json({ error: "Please start checkout from this store." }, { status: 403 }); }
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 }); }
  if (!input || typeof input !== "object" || input.sku !== PRINT.sku || input.quantity !== 1 ||
    typeof input.requestId !== "string" || !ORDER_ID.test(input.requestId) ||
    Object.keys(input).some(k => !["sku", "quantity", "requestId", "mode"].includes(k))) {
    return NextResponse.json({ error: "Choose one digital edition from the catalog." }, { status: 400 });
  }
  if (mode === "unavailable") return NextResponse.json({ error: "Checkout needs a valid Stripe test key. Live payments are disabled." }, { status: 503 });
  if (input.mode !== mode) return NextResponse.json({ error: "Checkout settings changed. Refresh the store and try again." }, { status: 409 });
  const id = input.requestId;
  const existingToken = req.cookies.get(BUYER_COOKIE)?.value;
  const token = existingToken && /^[a-f0-9]{64}$/.test(existingToken) ? existingToken : randomBytes(32).toString("hex");
  function respond(body: Record<string, unknown>, status = 200) {
    const res = NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
    res.cookies.set(BUYER_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), path: "/", maxAge: 60 * 60 * 24 * 30 });
    return res;
  }
  try {
    await storeReady();
    await db.insert(storeOrders).values({ id, ownerHash: digest(token), sku: PRINT.sku, amount: PRINT.price, currency: PRINT.currency, provider: mode }).onConflictDoNothing({ target: storeOrders.id });
    const order = await ownedOrder(id, token);
    if (!order || order.provider !== mode) return respond({ error: "This checkout has changed. Open a new order.", restart: true }, 409);
    const receipt = `/store/receipt/${id}`;
    if (order.status === "complete") return respond({ url: receipt, mode });
    if (order.status !== "pending") return respond({ error: "This session has expired. Start a fresh checkout.", restart: true }, 409);
    if (mode === "demo") {
      // Only the explicitly labeled local demo can use this path. Stripe orders
      // cannot be completed here, even if the installation is reconfigured.
      await db.update(storeOrders).set({ status: "complete", completedAt: new Date() }).where(and(eq(storeOrders.id, id), eq(storeOrders.provider, "demo"), eq(storeOrders.status, "pending")));
      return respond({ url: receipt, mode }, 201);
    }
    const stripe = stripeClient();
    if (order.sessionId) {
      const existing = await stripe.checkout.sessions.retrieve(order.sessionId);
      if (existing.status === "open" && existing.url) return respond({ url: existing.url, mode });
      if (existing.status === "complete") return respond({ url: receipt, mode });
      return respond({ error: "This checkout expired. Try again to start a new one.", restart: true }, 409);
    }
    const priceId = order.priceId || await catalogPrice(stripe);
    await db.update(storeOrders).set({ priceId }).where(eq(storeOrders.id, id));
    const session = await stripe.checkout.sessions.create({
      mode: "payment", allowed_payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: id, metadata: { order_id: id, sku: PRINT.sku, store: "kof-archive" },
      success_url: `${origin}${receipt}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/store?checkout=cancelled`,
    }, { idempotencyKey: `kof-archive:checkout:${id}` });
    if (session.livemode || !session.url) throw new Error("Invalid test Checkout Session");
    await db.update(storeOrders).set({ sessionId: session.id }).where(eq(storeOrders.id, id));
    return respond({ url: session.url, mode }, 201);
  } catch (err) {
    // Do not send SQL, credentials, buyer tokens, or raw Stripe errors to clients.
    console.error("[store/checkout] could not start order", id, err instanceof Error ? err.name : "Error");
    return respond({ error: "Checkout could not start. Your bag is saved; please try again." }, 503);
  }
}
