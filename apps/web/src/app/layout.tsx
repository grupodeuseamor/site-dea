import type { Metadata } from "next";
import { Fraunces, Gochi_Hand, Jost, Newsreader } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { CartProvider } from "@/components/providers/CartProvider";
import { CartNotice } from "@/components/shop/cart/CartNotice";
import { SiteFooter } from "@/components/shop/layout/SiteFooter";
import { SiteHeader } from "@/components/shop/layout/SiteHeader";
import { SITE_NAME } from "@/config/site";
import { cn } from "@/lib/utils";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  axes: ["SOFT", "WONK"],
  display: "swap",
});

const jost = Jost({
  subsets: ["latin"],
  variable: "--font-jost",
  display: "swap",
});

const gochiHand = Gochi_Hand({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-gochi",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${SITE_NAME} · Jovens Evangelizando Jovens`,
  description:
    "Vitrine de produtos do Grupo de Jovens Deus é Amor: camisetas, acessórios, artigos de oração e devoção.",
  icons: {
    icon: "/logo-deus-e-amor.png",
    apple: "/logo-deus-e-amor.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={cn(fraunces.variable, jost.variable, gochiHand.variable, newsreader.variable)}
    >
      <body className="font-ui antialiased bg-dea-paper text-dea-ink min-h-screen overflow-x-hidden">
        <AuthProvider>
          <CartProvider>
            <div className="flex min-h-screen flex-col">
              <SiteHeader />
              <div className="flex-1 bg-paper-crumpled">
                <Suspense>
                  <CartNotice />
                </Suspense>
                {children}
              </div>
              <SiteFooter />
            </div>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
