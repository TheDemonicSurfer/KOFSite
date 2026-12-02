import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { BUYER_COOKIE, ownedOrder } from "@/lib/store/payments";
import { PRINT } from "@/lib/store/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const order = await ownedOrder(id, req.cookies.get(BUYER_COOKIE)?.value);
    if (!order || order.status !== "complete" || order.sku !== PRINT.sku) {
      return NextResponse.json({ error: "No completed order in this browser." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const file = await readFile(join(process.cwd(), "store-assets", PRINT.file));
    return new Response(new Uint8Array(file), { headers: {
      "Content-Type": "image/jpeg", "Content-Length": String(file.byteLength),
      "Content-Disposition": `attachment; filename="${PRINT.file}"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch { return NextResponse.json({ error: "The download is temporarily unavailable. Try again from your receipt." }, { status: 503 }); }
}
