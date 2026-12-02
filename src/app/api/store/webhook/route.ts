import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { checkoutMode, reconcileSession, stripeClient } from "@/lib/store/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const signingSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!signingSecret || checkoutMode() !== "stripe") return NextResponse.json({ error: "Test webhook not configured." }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  let event: Stripe.Event;
  try {
    // Signature verification requires the original bytes, not re-stringified JSON.
    event = stripeClient().webhooks.constructEvent(await request.text(), signature, signingSecret);
  } catch { return NextResponse.json({ error: "Invalid event signature." }, { status: 400 }); }
  if (event.livemode) return NextResponse.json({ error: "Live events are not accepted." }, { status: 400 });
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded" || event.type === "checkout.session.expired") {
    const session = event.data.object;
    if (session.metadata?.store === "kof-archive") {
      try { await reconcileSession(session.id); }
      catch { return NextResponse.json({ error: "Please retry this event." }, { status: 503 }); }
    }
  }
  return NextResponse.json({ received: true });
}
