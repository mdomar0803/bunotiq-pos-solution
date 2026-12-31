import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Instrument_Sans, IBM_Plex_Mono, Newsreader } from "next/font/google";
import { MessageProvider } from "@/components/i18n/message-provider";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  display: "swap",
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: {
    default: "BunotiQ — Pharmacy POS",
    template: "%s — BunotiQ",
  },
  description:
    "Pharmacy inventory, sales and prescriptions management dashboard.",
  applicationName: "BunotiQ",
  icons: {
    icon: "/favicon.svg",
  },
  referrer: "strict-origin-when-cross-origin",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1116" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${instrumentSans.variable} ${newsreader.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        {/* Inline bootstrap; keeps the theme flash out before first paint. */}
        <Script id="theme-init" strategy="beforeInteractive">
          {`(function(){try{var s=localStorage.getItem("bunotiq-theme");var d=s?s==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch{document.documentElement.classList.remove("dark")}})();`}
        </Script>
      </head>
      <body
        suppressHydrationWarning
        className="min-h-full bg-background text-foreground font-sans"
      >
        <MessageProvider>{children}</MessageProvider>
      </body>
    </html>
  );
}