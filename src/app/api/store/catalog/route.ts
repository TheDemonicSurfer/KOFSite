import { checkoutMode } from "@/lib/store/payments";
import { PRINT } from "@/lib/store/catalog";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json({ product: { sku: PRINT.sku, name: PRINT.name, unitAmount: PRINT.price, currency: PRINT.currency }, mode: checkoutMode(), testOnly: true },
    { headers: { "Cache-Control": "private, no-store" } });
}
