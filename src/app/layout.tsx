import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Anton, Archivo, JetBrains_Mono } from "next/font/google";
import { FIGHTERS, GAMES, SOURCES, STAGES, TEAMS } from "@/lib/data";
import "./globals.css";
import "./store.css";
import { StoreShell } from "@/components/store/StoreShell";

const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-anton", display: "swap" });
const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

/* Derived from the data file so the document can never describe a roster size
 * it no longer has. */
const DESCRIPTION = [
  `A fan-made King of Fighters archive: ${FIGHTERS.length} fighters,`,
  `${TEAMS.length} teams, all ${GAMES.length} mainline games from`,
  `${GAMES[0].year} to ${GAMES[GAMES.length - 1].year}, plus the ${STAGES.length} venues of`,
  `KOF '94. Facts cross-checked against ${SOURCES.length} references.`,
].join(" ") + " Built with Next.js, TypeScript and PostgreSQL.";

function siteOrigin(): URL {
  const configured = process.env.STORE_BASE_URL?.trim() || process.env.APP_URL?.trim();
  try {
    return new URL(configured || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: siteOrigin(),
  title: {
    default: "The King of Fighters — Fan Archive 1994–XV",
    template: "%s · KOF Fan Archive",
  },
  description: DESCRIPTION,
  applicationName: "KOF Fan Archive",
  keywords: ["The King of Fighters", "KOF", "SNK", "Neo Geo", "fighting games", "KOF XV"],
  openGraph: {
    title: "The King of Fighters — Fan Archive 1994–XV",
    description: DESCRIPTION,
    type: "website",
    locale: "en_US",
    images: [{ url: "/images/hero-arena.jpg", width: 1600, height: 900, alt: "Fighting-game arena stage lit in red" }],
  },
  twitter: { card: "summary_large_image", description: DESCRIPTION },
  category: "gaming",
};

export const viewport: Viewport = { themeColor: "#08080c", colorScheme: "dark" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${anton.variable} ${archivo.variable} ${mono.variable}`}>
      <body className="bg-ink font-body text-bone antialiased">
        <StoreShell>{children}</StoreShell>
      </body>
    </html>
  );
}
