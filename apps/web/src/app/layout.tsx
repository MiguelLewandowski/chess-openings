import type { Metadata } from "next";
import localFont from "next/font/local";
import { siteMetadata } from "@/lib/site-metadata";
import { getI18n, getPathname } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";
import { LOCALE_TAG } from "@/i18n/locales";
import { VisitBeacon } from "@/components/metrics/VisitBeacon";
import "./globals.css";

// Fonts are served from the repo (src/fonts, OFL) instead of next/font/google: fetching them
// from Google during `next build` failed intermittently in CI. Each file is the official
// Google Fonts variable font, cut down to latin (Latin-1 with the PT/ES accents, punctuation,
// symbols and every OpenType feature): the latin-ext letters (ą, ł, ő...) were half of each file
// and no text here uses them. Cut with fontTools' subsetter, dropping U+0100–024F (but ı, Œ, œ),
// U+1E00–1EFF and the other latin-ext blocks; an absent letter falls back to the next font.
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

// Small capitals for labels and chapter numerals (identity 6). Cormorant SC has no variable cut:
// only the 600 weight is shipped, cut to latin like the others (15 KB). Not preloaded: the only
// labels on the landing's first screen are the small lines on the covers, inside boxes of fixed
// size, so swapping them in moves nothing; the hero text keeps the request queue to itself.
const cormorantSc = localFont({
  src: "../fonts/cormorant-sc/CormorantSC-latin-600.woff2",
  weight: "600",
  style: "normal",
  variable: "--font-cormorant-sc",
  display: "swap",
  preload: false,
});

// The sans of the previous identity. Everything is set in Garamond now; it stays declared for the
// few places that ask for `font-sans` and is never preloaded (a browser fetches it only if used).
const publicSans = localFont({
  src: "../fonts/public-sans/PublicSans-latin-wght.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-public-sans",
  display: "swap",
  preload: false,
});

const jetbrainsMono = localFont({
  src: "../fonts/jetbrains-mono/JetBrainsMono-latin-wght.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-jetbrains-mono",
  display: "swap",
  // Code and figures deep in the app, never on the first screen: not worth a preload there.
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const [{ locale, t }, pathname] = await Promise.all([getI18n(), getPathname()]);
  return siteMetadata({ locale, pathname, meta: t.common.meta });
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { locale, t } = await getI18n();
  return (
    <html
      lang={LOCALE_TAG[locale]}
      className={`h-full ${ebGaramond.variable} ${cormorantSc.variable} ${publicSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-full flex flex-col bg-surface-app text-ink-900 antialiased font-body">
        <I18nProvider locale={locale} messages={t}>
          {children}
        </I18nProvider>
        <VisitBeacon />
      </body>
    </html>
  );
}
