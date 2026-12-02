import type { Metadata } from "next";
import { EditionHero, ProductEdition, ShopNotes } from "@/components/store/EditionShop";
import { StoreFooter } from "@/components/store/StoreShell";
import { PRINT } from "@/lib/store/catalog";
export const metadata: Metadata = {
  title: "Archive Store — Eternal Rivals",
  description: `Explore ${PRINT.name}, an original digital fan-art print. A mock store with Stripe test checkout.`,
};
export default async function StorePage({ searchParams }: {searchParams: Promise<{checkout?: string}>}) {
  const {checkout} = await searchParams;
  return <div className="edition-store" id="top"><main><EditionHero/><ProductEdition cancelled={checkout === "cancelled"}/><ShopNotes/></main><StoreFooter/></div>;
}
