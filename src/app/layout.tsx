import type { Metadata, Viewport } from "next";
import { siteUrl } from "@/lib/site-url";
import localFont from "next/font/local";
import { Cormorant_Garamond, Fragment_Mono, Playfair_Display } from "next/font/google";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import AppLoader from "@/components/layout/AppLoader";
import AuthHandler from "@/components/auth/AuthHandler";
import RouteProgress from "@/components/layout/RouteProgress";
import { Suspense } from "react";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});

const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

// Font editoriali self-hosted da next/font (nessuna richiesta a fonts.googleapis.com: compatibile con la CSP)
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const fragmentMono = Fragment_Mono({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-fragment-mono",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  // URL assoluti di Open Graph (immagini comprese): NEXT_PUBLIC_SITE_URL, poi il dominio di produzione Vercel
  metadataBase: new URL(siteUrl()),
  title: {
    default: "NoZapp",
    template: "%s · NoZapp",
  },
  description: "NoZapp: cinema curato dalla redazione, una sfera di film costruita sui tuoi gusti.",
  openGraph: {
    siteName: "NoZapp",
    locale: "it_IT",
    type: "website",
  },
  // Immagine: src/app/opengraph-image.tsx (vale per tutte le pagine senza un'immagine propria)
  twitter: {
    card: "summary_large_image",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "NoZapp",
  },
  manifest: "/manifest.json",
  icons: {
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      { url: "/apple-touch-icon-120x120.png", sizes: "120x120", type: "image/png" },
    ],
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#F2EDE3",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

import BottomNav from "@/components/layout/BottomNav";
import ProfileHost from "@/components/profile/ProfileHost";
import { NavHistoryTracker } from "@/components/navigation/useBack";
import PageTransitions from "@/components/navigation/PageTransitions";
import StatusBarScrim from "@/components/layout/StatusBarScrim";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Variabili dei font su <html>: le variabili in :root che le richiamano (--ob-serif
    // dell'onboarding, --font-serif del login…) erano vuote quando stavano su <body>
    <html
      lang="it"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${cormorant.variable} ${fragmentMono.variable} ${playfair.variable}`}
    >
      <body className="antialiased">
        <AppLoader />
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <AuthHandler />
        <NavHistoryTracker />
        <PageTransitions />
        <StatusBarScrim />
        <BottomNav />
        <ProfileHost />
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
