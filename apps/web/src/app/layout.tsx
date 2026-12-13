import type { Metadata } from "next";
import localFont from "next/font/local";
import { siteMetadata } from "@/lib/site-metadata";
import "./globals.css";

// Fonts are served from the repo (src/fonts, OFL) instead of next/font/google: fetching them
// from Google during `next build` failed intermittently in CI. Each file is the official
// Google Fonts variable font subset to latin + latin-ext (PT/ES accents).
// Titles: EB Garamond, the face of the Casa Philidor wordmark (variable 400–800). The italic is
// a real cut, not a slanted roman, and both keep the old-style figures (`onum`) for move numbers.
const ebGaramond = localFont({
  src: [
    { path: "../fonts/eb-garamond/EBGaramond-latin-wght.woff2", weight: "400 800", style: "normal" },
    { path: "../fonts/eb-garamond/EBGaramond-Italic-latin-wght.woff2", weight: "400 800", style: "italic" },
  ],
  variable: "--font-eb-garamond",
  display: "swap",
});

const publicSans = localFont({
  src: "../fonts/public-sans/PublicSans-latin-wght.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-public-sans",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "../fonts/jetbrains-mono/JetBrainsMono-latin-wght.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = siteMetadata;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`h-full ${ebGaramond.variable} ${publicSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-full flex flex-col bg-surface-app text-ink-900 antialiased font-body">
        {children}
      </body>
    </html>
  );
}
