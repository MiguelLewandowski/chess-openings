import type { Metadata } from "next";
import localFont from "next/font/local";
import { siteMetadata } from "@/lib/site-metadata";
import "./globals.css";

// Fonts are served from the repo (src/fonts, OFL) instead of next/font/google: fetching them
// from Google during `next build` failed intermittently in CI. Each file is the official
// Google Fonts variable font subset to latin + latin-ext (PT/ES accents).
const archivo = localFont({
  src: "../fonts/archivo/Archivo-latin-wght.woff2",
  weight: "400 900",
  style: "normal",
  variable: "--font-archivo",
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
      className={`h-full ${archivo.variable} ${publicSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-full flex flex-col bg-surface-app text-ink-900 antialiased font-body">
        {children}
      </body>
    </html>
  );
}
