import type { Metadata } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import { siteMetadata } from "@/lib/site-metadata";
import { getI18n, getLocale, getPathname } from "@/i18n/server";
import { ClientMessages } from "@/i18n/ClientMessages";
import { LOCALE_TAG } from "@/i18n/locales";
import { VisitBeacon } from "@/components/metrics/VisitBeacon";
import { SharedParts } from "@/components/layout/SharedParts";
import { ThemeProvider } from "@/components/ThemeSwitcher";
import { THEME_COOKIE, parseTheme, themeAttribute } from "@/lib/theme-preference";
import "./globals.css";

// Fonts are served from the repo (src/fonts, OFL) instead of next/font/google: fetching them
// from Google during `next build` failed intermittently in CI. Each file is the official
// Google Fonts variable font, cut down to what the site writes: Latin-1 with the PT/ES accents,
// typographic punctuation, the euro and the up/down arrows, with every OpenType feature. An absent
// letter (latin-ext, phonetics, other currencies) falls back to the next font. Cut with fontTools'
// subsetter: pyftsubset --layout-features='*' --unicodes=U+20-7E,U+A0-FF,U+131,U+152-153,U+2C6,
// U+2DA,U+2DC,U+2000-2015,U+2018-201E,U+2020-2022,U+2026,U+202F,U+2030,U+2032-2033,U+2039-203A,
// U+2044,U+205F-2060,U+20AC,U+2122,U+2191,U+2193,U+2212,U+FEFF,U+FFFD.
// Titles and text: EB Garamond, the face of the Casa Philidor wordmark (variable 400–800). While it
// travels the text is set in the device's serif at Garamond's width (the "Garamond ..." faces of
// globals.css), so nothing moves when it lands.
const ebGaramond = localFont({
  src: "../fonts/eb-garamond/EBGaramond-latin-wght.woff2",
  weight: "400 800",
  style: "normal",
  declarations: [{ prop: "font-family", value: "ebGaramond" }],
  variable: "--font-eb-garamond",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Garamond Times", "Garamond Noto"],
});

// The italic is a real cut, not a slanted roman, of the same family: `declarations` gives both faces
// the name Next puts in `variable` (the constant's). In a call of its own because `preload` is per
// call: a first screen has a word or two in italic, and its 44 KB raced the CSS and the HTML for a
// phone's connection.
const ebGaramondItalic = localFont({
  src: "../fonts/eb-garamond/EBGaramond-Italic-latin-wght.woff2",
  weight: "400 800",
  style: "italic",
  declarations: [{ prop: "font-family", value: "ebGaramond" }],
  display: "swap",
  adjustFontFallback: false,
  preload: false,
});
// Only its @font-face is wanted, which the build emits; nobody reads the constant.
void ebGaramondItalic;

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
  const [locale, cookieStore] = await Promise.all([getLocale(), cookies()]);
  // The reader's light/dark choice is on <html> in the very first HTML, so the page never paints
  // in the wrong colours first. With "system" there is no attribute and the CSS follows the device.
  const theme = parseTheme(cookieStore.get(THEME_COOKIE)?.value);
  return (
    <html
      lang={LOCALE_TAG[locale]}
      data-theme={themeAttribute(theme)}
      className={`h-full ${ebGaramond.variable} ${publicSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-full flex flex-col bg-surface-app text-ink-900 antialiased font-body">
        <ClientMessages areas={["common", "errors"]}>
          <ThemeProvider initial={theme}>{children}</ThemeProvider>
        </ClientMessages>
        <VisitBeacon />
        <SharedParts />
      </body>
    </html>
  );
}
