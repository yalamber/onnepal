import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { NavigationProgress } from "@/components/progress-bar";
import { Toaster } from "sonner";

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#fbfaf7',
};

export const metadata: Metadata = {
  title: {
    default: "OnNepal — Nepal, in Numbers.",
    template: '%s | OnNepal',
  },
  description: "Nepal's open data portal — today's NRB exchange rates, gold price, Kalimati vegetable prices, earthquakes, Kathmandu air quality, the festival calendar, and the embassy directory. Live, attributed, open.",
  keywords: ['Nepal', 'open data', 'NPR exchange rate', 'gold price Nepal', 'Kalimati vegetable prices', 'earthquakes Nepal', 'Kathmandu AQI', 'Nepali festivals', 'Nepal embassies'],
  authors: [{ name: 'OnNepal' }],
  creator: 'OnNepal',
  // SVG for modern browsers (sharp at any DPI), .ico fallback for legacy /
  // taskbar integrations, apple-touch for iOS home-screen pin.
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
    ],
    shortcut: '/favicon.ico',
    // Must be an array. vinext's metadata processor iterates `apple` with
    // `for...of` whenever it isn't a string or URL, so a single object form
    // (which Next.js technically allows) throws "apples is not iterable"
    // during RSC render and the whole page falls through to error.tsx.
    // See dist/server/index.js around the `const apples = ...` branch.
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  metadataBase: new URL('https://onnepal.com'),
  // No title, description or address for shared links here either: a page that set none of its own
  // would be shared under the homepage's. Without them a link preview falls back to the page's own
  // title and description.
  openGraph: {
    siteName: 'OnNepal',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  // No canonical address here: a page that sets none would inherit it and claim to be the homepage.
  // Each page names its own (tests/canonical.test.ts).
  manifest: '/manifest.webmanifest',
  other: {
    'geo.region': 'NP',
    'geo.placename': 'Nepal',
    'geo.position': '27.7172;85.3240',
    'ICBM': '27.7172, 85.3240',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/*
         * Favicons are also declared on `metadata.icons` below, but vinext's
         * Next-metadata translation only emits the first `icon` entry as a
         * `<link rel="icon">`. Declaring them explicitly here guarantees
         * every browser sees what it expects:
         *   - SVG: modern browsers; sharp at any DPI
         *   - .ico: legacy IE/Edge, Windows pinned-taskbar
         *   - apple-touch: iOS home-screen icon
         */}
        {/* Google AdSense: site verification and the ad script. In the head itself, not `metadata.other`, which a page's own `other` would replace. */}
        <meta name="google-adsense-account" content="ca-pub-1607890165811292" />
        <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1607890165811292" crossOrigin="anonymous" />
        <link rel="icon" type="image/svg+xml" href="/icon.svg" />
        <link rel="icon" type="image/x-icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400;1,9..144,500&family=Inter+Tight:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Tiro+Devanagari+Sanskrit&display=swap"
        />
      </head>
      <body className="antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([
              {
                '@context': 'https://schema.org',
                '@type': 'WebSite',
                name: 'OnNepal',
                url: 'https://onnepal.com',
                description: "Nepal's open data portal — exchange rates, gold, vegetable prices, earthquakes, air quality, festivals, embassies.",
                potentialAction: {
                  '@type': 'SearchAction',
                  target: 'https://onnepal.com/search?q={search_term_string}',
                  'query-input': 'required name=search_term_string',
                },
              },
              {
                '@context': 'https://schema.org',
                '@type': 'Organization',
                name: 'OnNepal',
                url: 'https://onnepal.com',
                logo: 'https://onnepal.com/icon.svg',
                description: "Nepal's open data portal — live datasets, the festival calendar, the embassy directory, and practical guides.",
              },
            ]),
          }}
        />
        <NavigationProgress>
          <SiteHeader />
          {children}
          <SiteFooter />
        </NavigationProgress>
        <Toaster position="bottom-right" toastOptions={{ style: { fontSize: '14px' } }} />
      </body>
    </html>
  );
}
