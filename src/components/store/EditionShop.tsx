"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, Download, Expand, FileImage, Fingerprint, Frame, Layers2, LockKeyhole, ShoppingBag, X } from "lucide-react";
import { PRINT } from "@/lib/store/catalog";
import { useShop } from "./StoreShell";

export function EditionHero({ archive = false }: { archive?: boolean } = {}) {
  return <section className="edition-hero" aria-labelledby="store-title">
    <Image width={2172} height={724} unoptimized className="hero-key-art" src="/images/store/rivalry-banner.jpg" alt="Illustration of Kyo Kusanagi and Iori Yagami" preload/>
    <div className="hero-shade" aria-hidden="true"/>
    <div className="edition-wrap hero-content">
      <p className="hero-edition-label"><i/><span>KOF FAN ARCHIVE</span><b>/</b> {archive ? "COLLECTOR SERIES" : "MERCHANDISE DIVISION"}</p>
      <h1 id="store-title">{archive ? "KOF " : "ARCHIVE "}<em>{archive ? "ARCHIVE" : "STORE"}</em><span>.</span></h1>
      <p className="hero-tagline">Arcade heritage. Collectible editions.</p>
      <p className="hero-subcopy">{archive ? "The fighters, stories, and art of The King of Fighters." : "Fan-made artwork from the world of The King of Fighters."}</p>
      <a href={archive ? "/store" : "#featured"} className="hero-shop-link">{archive ? "Visit the store" : "Explore the drop"} {archive ? <ArrowUpRight size={14}/> : <ArrowDown size={14}/>}</a>
    </div>
    <div className="hero-art-note"><span/> KUSANAGI & YAGAMI <b> / </b> SERIES 01</div>
  </section>;
}

const VIEWS = ["Studio view", "Flat artwork", "Ink detail"];
function PrintDisplay({ view, lightbox = false }: {view: number; lightbox?: boolean}) {
  return <div className={`print-display view-${view}${lightbox ? " is-enlarged" : ""}`}>
    <span className="gallery-cross cross-one" aria-hidden="true">+</span><span className="gallery-cross cross-two" aria-hidden="true">+</span>
    <span className="gallery-spec edition-mono">FIG. 01 — {view === 0 ? "STUDIO" : view === 1 ? "ARTWORK" : "DETAIL"}</span>
    {view === 0 ? <div className="print-studio"><div className="print-sheet-under"/><Image unoptimized className="print-sheet" src={PRINT.preview} width={800} height={1067} alt="Eternal Rivals, a vermilion and black fan-art print featuring Kyo and Iori"/><i className="print-tape" aria-hidden="true"/></div>
    : <Image unoptimized width={800} height={view === 1 ? 1067 : 800} className="alternate-image" src={view === 1 ? PRINT.preview : "/images/store/ink-detail.webp"} alt={view === 1 ? "Full flat view of the Eternal Rivals art print" : "Close-up of the ink and paper texture in Kyo’s portrait"}/>}
    <span className="gallery-registration edition-mono" aria-hidden="true">KFA / ER—001 <i/><i/><i/></span>
    <span className="gallery-side edition-mono" aria-hidden="true">ARCHIVE EDITIONS — PRINT STUDY</span>
  </div>;
}

export function ProductEdition({ cancelled = false }: { cancelled?: boolean }) {
  const [view,setView] = useState(0);
  const [expanded,setExpanded] = useState(false);
  const [notice,setNotice] = useState(cancelled);
  const ref = useRef<HTMLDialogElement>(null);
  const { add, bag, mode } = useShop();
  const change = (d: number) => setView(v=>(v+d+VIEWS.length)%VIEWS.length);
  useEffect(()=>{
    if (!expanded || !ref.current) return;
    const el=ref.current; el.showModal(); const overflow=document.body.style.overflow;document.body.style.overflow="hidden";
    return ()=>{el.close();document.body.style.overflow=overflow;};
  },[expanded]);
  return <section id="featured" className="edition-product-section">
    <div className="edition-wrap">
      {notice && <div className="cancel-note" role="status">Checkout cancelled. No payment was made; your print is still in your bag.<button onClick={()=>setNotice(false)} aria-label="Dismiss cancellation notice"><X size={16}/></button></div>}
      <div className="drop-section-heading"><div><p className="edition-kicker"><i/> THE COLLECTION</p><h2>FEATURED DROP</h2></div><span className="drop-count edition-mono"><b>01</b> / 01 <i/> PRINT SERIES</span></div>
      <div className="product-layout">
        <div className="product-gallery">
          <div className="print-stage"><PrintDisplay view={view}/><button onClick={()=>setExpanded(true)} className="expand-control" aria-label="Enlarge artwork"><Expand size={16}/></button></div>
          <div className="gallery-controls"><div className="gallery-dots">{VIEWS.map((v,i)=><button key={v} aria-label={`Show ${v.toLowerCase()}`} aria-pressed={view===i} className={view === i ? "active" : ""} onClick={()=>setView(i)}/>)}</div><span className="gallery-counter edition-mono" aria-live="polite">0{view+1} / 03 <i/> {VIEWS[view]}</span><div className="gallery-arrows"><button aria-label="Previous artwork view" onClick={()=>change(-1)}><ArrowLeft size={15}/></button><button aria-label="Next artwork view" onClick={()=>change(1)}><ArrowRight size={15}/></button></div></div>
        </div>
        <article className="product-info">
          <div className="product-labels"><span className="release-badge">NEW RELEASE</span><span className="edition-mono">EDITION NO. 001</span></div>
          <h3>ETERNAL RIVALS</h3>
          <p className="product-subtitle">The Rivalry Collection <span>/</span> Digital art print</p>
          <p className="product-price">{PRINT.priceLabel} <span>USD</span></p>
          <p className="product-description">Two bloodlines. One enduring rivalry. Kyo Kusanagi and Iori Yagami in a bold, ink-drawn tribute to the arcade, finished in vermilion and warm paper tones.</p>
          <dl className="product-specs"><div><dt><FileImage size={15}/> Format</dt><dd>High-resolution JPG</dd></div><div><dt><Frame size={15}/> Dimensions</dt><dd>{PRINT.dimensions} <b>·</b> 300 DPI</dd></div><div><dt><Download size={15}/> Delivery</dt><dd>Instant digital download</dd></div></dl>
          <button className="store-primary add-to-bag" onClick={add}><span>{bag ? <Check size={17}/> : <ShoppingBag size={17}/>} {bag ? "View in bag" : "Add to bag"}</span><ArrowRight size={18}/></button>
          <p className="secure-note"><LockKeyhole size={12}/>{mode === "stripe" ? "Stripe test checkout" : mode === "demo" ? "Demo checkout" : "Test-mode store"}<i/> No real charges</p>
        </article>
      </div>
    </div>
    <dialog ref={ref} aria-label="Artwork viewer" className="art-lightbox" onCancel={e=>{e.preventDefault();setExpanded(false);}} onClick={e=>{if(e.target===ref.current)setExpanded(false);}}>
      <div className="lightbox-toolbar"><span className="edition-mono">ER—001 / ARTWORK VIEWER</span><button className="square-control" aria-label="Close artwork viewer" onClick={()=>setExpanded(false)}><X size={20}/></button></div>
      <PrintDisplay view={view} lightbox/>
      <div className="lightbox-nav"><button aria-label="Previous enlarged view" onClick={()=>change(-1)}><ArrowLeft size={18}/></button><span className="edition-mono">0{view+1} / 03 — {VIEWS[view]}</span><button aria-label="Next enlarged view" onClick={()=>change(1)}><ArrowRight size={18}/></button></div>
    </dialog>
  </section>;
}

export function ShopNotes() {
  return <div className="edition-notes"><div className="edition-wrap">
    <div className="edition-benefits"><div><Fingerprint/><span><strong>Archive original</strong><small>Independent, fan-made artwork.</small></span></div><div><Layers2/><span><strong>Print-ready edition</strong><small>High-resolution art for personal use.</small></span></div><div><Download/><span><strong>Yours to download</strong><small>No shipping, no waiting.</small></span></div></div>
    <div className="notes-layout"><div><p className="edition-kicker"><i/> EDITION NOTES</p><h2>BEHIND THE PRINT</h2><p>The rivalry that started in KOF ’95, reinterpreted as a collectible digital edition. Explore the fighters behind the artwork.</p><Link className="notes-link" href="/#roster">Enter the fighter archive <ArrowUpRight size={15}/></Link></div>
      <div className="store-accordions">{[
        ["What’s included?", "One 3000 × 4000 pixel JPEG with 300 DPI metadata. The image includes the artwork, cream border, edition title, and archive catalog number. No physical item is shipped."],
        ["How do I receive my print?", "After checkout, your private order page unlocks a download button. Keep the receipt URL and return with the same browser to download the file again."],
        ["Is this a real purchase?", "No. This is a mock store. With a Stripe test key it uses Stripe-hosted test Checkout; without a key it offers a clearly labeled local demo. Neither mode takes real money."],
        ["Can I print or share the artwork?", "You may use this fan edition as a personal wallpaper or print it for your own space. The download is not for resale or redistribution. This is an unofficial fan project, not official SNK merchandise."],
      ].map(([title,body])=><details key={title}><summary>{title}<ChevronDown size={16}/></summary><p>{body}</p></details>)}</div>
    </div>
  </div></div>;
}
