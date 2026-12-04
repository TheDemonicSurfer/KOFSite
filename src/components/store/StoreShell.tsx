"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Check, Download, Loader2, LockKeyhole, Menu, ShoppingBag, Trash2, X } from "lucide-react";
import { BAG_KEY, ORDER_ID, PRINT, type CheckoutMode } from "@/lib/store/catalog";

type Bag = { id: string; sku: string };
type Shop = { bag: Bag | null; add: () => void; open: () => void; clearOrder: (id: string) => void; mode: CheckoutMode | null };
const ShopContext = createContext<Shop | null>(null);
export const useShop = () => {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error("Missing StoreShell");
  return shop;
};
function newId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const hex = Array.from(b, n => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
let memoryOnly = false;
let memoryBag: string | null = null;
function bagId(): string | null {
  if (memoryOnly) return memoryBag;
  try { const b = JSON.parse(localStorage.getItem(BAG_KEY) || "null"); return b?.sku === PRINT.sku && ORDER_ID.test(b.id) ? b.id : null; } catch { return memoryBag; }
}
function subscribeBag(update: () => void) {
  window.addEventListener("storage", update); window.addEventListener("kof:bag", update); window.addEventListener("pageshow", update);
  return () => { window.removeEventListener("storage", update); window.removeEventListener("kof:bag", update); window.removeEventListener("pageshow", update); };
}
const emptyBag = () => null;
function watchHash(notify: () => void) { window.addEventListener("hashchange", notify); return () => window.removeEventListener("hashchange", notify); }
const currentHash = () => window.location.hash;
const emptyHash = () => "";
export function Brand() {
  return <Link href="/" aria-label="KOF Archive home" className="edition-brand"><span className="edition-wordmark" aria-hidden="true">KOF<span className="speed-mark" /></span><span className="brand-divider"/><span className="edition-brand-name">FAN<br/>ARCHIVE</span></Link>;
}
const LINKS = [["Archive", "/#sagas"], ["Fighters", "/#roster"], ["Timeline", "/#games"], ["Team Builder", "/#builder"], ["Store", "/store"]] as const;

export function StoreShell({ children }: { children: ReactNode }) {
  const savedId = useSyncExternalStore(subscribeBag, bagId, emptyBag);
  const bag: Bag | null = savedId ? { id: savedId, sku: PRINT.sku } : null;
  const [opened, setOpened] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mode, setMode] = useState<CheckoutMode | null>(null);
  const [modeError, setModeError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname() ?? "/";
  const hash = useSyncExternalStore(watchHash, currentHash, emptyHash);
  const [modeAttempt, setModeAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/store/catalog", { cache: "no-store", signal: controller.signal })
      .then(async r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(d => {
        if (!["stripe", "demo", "unavailable"].includes(d.mode)) throw new Error();
        setMode(d.mode); setModeError(false);
      }).catch(() => { if (!controller.signal.aborted) { setMode(null); setModeError(true); } });
    const restore = () => { setBusy(false); setError(""); };
    window.addEventListener("pageshow", restore);
    return () => { controller.abort(); window.removeEventListener("pageshow", restore); };
  }, [modeAttempt]);
  const remember = useCallback((v: Bag | null) => {
    memoryBag = v?.id ?? null;
    try { if (v) localStorage.setItem(BAG_KEY, JSON.stringify(v)); else localStorage.removeItem(BAG_KEY); memoryOnly = false; } catch { memoryOnly = true; }
    window.dispatchEvent(new Event("kof:bag"));
  }, []);
  const open = () => { setMenu(false); setError(""); setOpened(true); };
  const add = () => { if (!bag) remember({ sku: PRINT.sku, id: newId() }); open(); };
  const clearOrder = useCallback((id: string) => { if (bagId() === id) remember(null); }, [remember]);
  useEffect(() => {
    const el = dialog.current; if (!el || !opened) return;
    el.showModal();
    const overflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { el.close(); document.body.style.overflow = overflow; };
  }, [opened]);
  async function checkout() {
    if (!bag || busy || !mode || mode === "unavailable") return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/store/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId: bag.id, sku: PRINT.sku, quantity: 1, mode }) });
      const d = await r.json();
      if (!r.ok) { if (d.restart) remember({ id: newId(), sku: PRINT.sku }); throw new Error(d.error || "Checkout could not start. Please try again."); }
      const target = new URL(d.url, window.location.origin);
      if (target.origin !== window.location.origin && (target.protocol !== "https:" || target.hostname !== "checkout.stripe.com")) throw new Error("Checkout returned an unexpected destination.");
      window.location.assign(target.toString());
    } catch (e) { setError(e instanceof Error ? e.message : "Check your connection and try again."); setBusy(false); }
  }
  const showStoreActive = pathname.startsWith("/store");
  return <ShopContext.Provider value={{ bag, add, open, clearOrder, mode }}>
    <header className="edition-nav">
      <div className="edition-wrap nav-body">
        <Brand />
        <nav aria-label="Main navigation" className="edition-links">{LINKS.map(([label,href]) => {
          const active = label === "Store" ? showStoreActive : pathname === "/" && (href === `/${hash}` || (label === "Archive" && (!hash || hash === "#top")));
          return <Link key={href} href={href} className={active ? "chosen" : ""} aria-current={active ? "page" : undefined}>{label}{label === "Store" && <i className="store-nav-dot" />}</Link>;
        })}</nav>
        <div className="store-nav-actions"><span className="archive-online"><i/> ARCHIVE ONLINE</span><button className="bag-trigger" onClick={open} aria-label={`Open shopping bag, ${bag ? "1 item" : "empty"}`}><ShoppingBag size={17} strokeWidth={1.6}/><span>Bag</span><b>{bag ? 1 : 0}</b></button><button className="edition-menu" aria-label="Toggle navigation" aria-expanded={menu} onClick={() => setMenu(v=>!v)}>{menu ? <X size={22}/> : <Menu size={22}/>}</button></div>
      </div>
      {menu && <nav className="edition-menu-links" aria-label="Mobile navigation">{LINKS.map(([label,href])=><Link key={href} onClick={()=>setMenu(false)} href={href}>{label}<ArrowUpRight size={14}/></Link>)}</nav>}
    </header>
    {children}
    <dialog ref={dialog} className="bag-drawer" aria-labelledby="bag-title" onCancel={(e)=>{e.preventDefault(); if (!busy) setOpened(false);}} onClick={e=>{if(e.target===dialog.current && !busy) {const r=dialog.current!.getBoundingClientRect();if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)setOpened(false);}}}>
      <div className="bag-inner">
        <div className="bag-topline"><span className="edition-kicker"><i/> ARCHIVE STORE</span><button className="square-control" aria-label="Close bag" onClick={()=>setOpened(false)} disabled={busy}><X size={20}/></button></div>
        <div className="bag-heading"><h2 id="bag-title">YOUR BAG</h2><span className="edition-mono">{bag ? "01 ITEM" : "00 ITEMS"}</span></div>
        {bag ? <>
          <div className="bag-line-item"><Image src={PRINT.preview} width={78} height={104} alt="Eternal Rivals digital print"/><div><span className="edition-mono ink-muted">PRINT SERIES / 001</span><h3>{PRINT.name}</h3><p>Digital art print · Qty 1</p><strong>{PRINT.priceLabel}</strong></div><button className="item-remove" aria-label="Remove Eternal Rivals from bag" onClick={()=>{remember(null);setError("");}} disabled={busy}><Trash2 size={15}/></button></div>
          <p className="bag-delivery"><Download size={15}/> Instant download after checkout</p>
          <div className="bag-bottom"><div className="bag-total"><span>Subtotal</span><strong>{PRINT.priceLabel} <small>USD</small></strong></div>
            <div className="checkout-notice"><span className="test-marker"/>
              <div><strong>{mode === "demo" ? "Local demo checkout" : mode === "stripe" ? "Stripe test checkout" : mode === "unavailable" ? "Test key required" : modeError ? "Checkout status unavailable" : "Checking checkout settings…"}</strong><p>{mode === "demo" ? "Preview a purchase without a card. No money moves and no Stripe payment is created." : mode === "stripe" ? "You’ll continue to Stripe’s hosted test checkout. Use a test card, not a real card." : mode === "unavailable" ? "This mock store accepts test keys only. Live charges are disabled." : "Your print stays in your bag."}</p></div>
            </div>
            {mode === "stripe" && <details className="test-card-tip"><summary>Test card details</summary><p>4242 4242 4242 4242 · Any future expiry and any three-digit CVC.</p></details>}
            {modeError && <button className="text-action" onClick={()=>setModeAttempt(n=>n+1)}>Retry connection</button>}
            {error && <p className="store-error" role="alert">{error}</p>}
            <button className="store-primary full-button" disabled={busy || !mode || mode === "unavailable"} onClick={checkout}>{busy ? <><Loader2 className="spin" size={16}/> Preparing checkout…</> : <>{mode === "demo" ? "Complete demo order" : "Checkout with Stripe"}<ArrowRight size={17}/></>}</button>
            <span className="secure-note"><LockKeyhole size={12}/> Test store · No real charges</span>
          </div>
        </> : <div className="bag-empty"><ShoppingBag size={45} strokeWidth={1}/><h3>An empty lineup.</h3><p>Your bag is ready for its first archive edition.</p><Link href="/store#featured" onClick={()=>setOpened(false)} className="store-primary">Explore the print <ArrowRight size={15}/></Link></div>}
      </div>
    </dialog>
  </ShopContext.Provider>;
}

export function StoreFooter() {
  return <footer className="edition-footer"><div className="edition-wrap footer-content"><div><Brand/><p>Independent fan archive. Not affiliated with SNK.</p></div><div className="footer-directory"><Link href="/#roster">Fighter roster <ArrowUpRight size={13}/></Link><Link href="/store">Archive Store <ArrowUpRight size={13}/></Link><Link href="/#sources">Sources <ArrowUpRight size={13}/></Link></div><span className="edition-mono">KOF FAN ARCHIVE<br/>DIGITAL EDITIONS / VOL. 01</span></div></footer>;
}

export function CompleteBag({ id }: { id: string }) {
  const { clearOrder } = useShop();
  useEffect(()=>{clearOrder(id);},[clearOrder,id]);
  return null;
}
