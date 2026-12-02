import Link from "next/link";
import { ArrowLeft } from "lucide-react";
export default function NotFound() {
  return <main className="receipt-area"><div className="edition-wrap"><div className="receipt-content"><p className="edition-kicker"><i/> PRIVATE RECEIPT</p><h1>ORDER NOT FOUND.</h1><p>Open your receipt in the browser you used at checkout. This link does not grant access to another buyer’s order.</p><Link className="notes-link" href="/store"><ArrowLeft size={14}/> Return to the store</Link></div></div></main>;
}
