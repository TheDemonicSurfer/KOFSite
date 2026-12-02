import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, RefreshCw } from "lucide-react";
import { BUYER_COOKIE, checkoutMode, ownedOrder, reconcileSession } from "@/lib/store/payments";
import { PRINT } from "@/lib/store/catalog";
import { CompleteBag, StoreFooter } from "@/components/store/StoreShell";
import type { StoreOrder } from "@/db/schema";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your print order", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Receipt({params,searchParams}: {params: Promise<{id:string}>; searchParams: Promise<{session_id?:string}>}) {
  const [{id},query,jar] = await Promise.all([params,searchParams,cookies()]);
  const owner = jar.get(BUYER_COOKIE)?.value;
  let order: StoreOrder | null = null;
  let unavailable = false;
  try {
    order = await ownedOrder(id, owner);
    if (order?.provider === "stripe" && order.status === "pending" && checkoutMode() === "stripe") {
      // The query string is never proof of payment, and it must match this
      // buyer's own stored session. The webhook works even without this visit.
      const sessionId = order.sessionId;
      if (sessionId && (!query.session_id || query.session_id === sessionId)) {
        await reconcileSession(sessionId, id);
        order = await ownedOrder(id, owner);
      }
    }
  } catch { unavailable = true; }
  if (!order && !unavailable) notFound();
  const ready = order?.status === "complete";
  const expired = order?.status === "expired";
  const demo = order?.provider === "demo";
  return <div className="edition-store"><main className="receipt-area"><div className="edition-wrap"><article className="receipt-card">
    <div className="receipt-art"><Image src={PRINT.preview} alt="Eternal Rivals archive edition" width={300} height={400}/></div>
    <div className="receipt-content"><p className="edition-kicker"><i/> {demo ? "LOCAL DEMO RECEIPT" : "STRIPE TEST ORDER"}</p>
      <h1>{ready ? "PRINT UNLOCKED." : unavailable ? "CHECK BACK SOON." : expired ? "SESSION EXPIRED." : "AWAITING CONFIRMATION."}</h1>
      <p>{ready ? demo ? "Your demo order is complete. No card was used and no payment was processed by Stripe. Your print is ready below." : "Your test payment has been verified with Stripe. No real money was charged. Your print is ready below." : unavailable ? "We couldn’t verify the order just now. Keep this page and try again in a moment." : expired ? "This checkout session is no longer active. Return to the store to start again." : "This order is not marked as paid. If you just finished Checkout, refresh the status in a moment."}</p>
      {order && <dl className="receipt-facts"><div><dt>Edition</dt><dd>{PRINT.name} / 001</dd></div><div><dt>{demo ? "Simulated total" : "Test order total"}</dt><dd>{PRINT.priceLabel} USD</dd></div><div><dt>Real charge</dt><dd>$0.00</dd></div><div><dt>Order reference</dt><dd>{id.slice(0,8).toUpperCase()}</dd></div></dl>}
      <div className="receipt-actions">{ready ? <><CompleteBag id={id}/><a href={`/api/store/download/${id}`} className="store-primary" download>Download your print <Download size={16}/></a><span className="edition-mono">JPG · 300 DPI · {PRINT.dimensions}</span></>
        : !expired && <a className="store-primary" href={`/store/receipt/${id}`}>Refresh order status <RefreshCw size={15}/></a>}
        <Link href="/store" className="notes-link"><ArrowLeft size={14}/> Back to the store</Link>
      </div>
    </div>
  </article></div></main><StoreFooter/></div>;
}
