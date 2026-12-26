import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AutoBackdrop } from "@/components/layout/AutoBackdrop";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { LaunchIntro } from "@/components/layout/LaunchIntro";
import { Sheen } from "@/components/layout/Sheen";
import { THEME_BOOT } from "@/components/layout/Preferences";

const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", axes: ["wdth"], display: "swap" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: { default: "AutoVision AI — Automotive component recognition", template: "%s · AutoVision AI" },
  description: "Deep-learning recognition of automobile components with Grad-CAM explanations. TensorFlow/Keras CNNs served by FastAPI.",
};

export const viewport: Viewport = { themeColor: "#0a0b0c" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${archivo.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-dvh">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-paper focus:px-3 focus:py-2 focus:text-ink-950">
          Skip to content
        </a>
        <AutoBackdrop />
        <LaunchIntro />
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <Sheen />
      </body>
    </html>
  );
}
