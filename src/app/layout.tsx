import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { themeInitScript } from "@/features/appearance/theme";
import { AppearanceProvider } from "@/features/appearance/appearance-provider";
import { account } from "@/features/auth/account";
import { SkipLink } from "@/components/layout/skip-link";
import "./globals.css";
import { headers } from "next/headers";

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  display: "swap",
  weight: "100 900",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: { default: "AnyGift — Make giving effortless.", template: "%s | AnyGift" },
  description: "A little less organising, a little more joy. A first look at AnyGift, a year-round gift exchange app for friends, family and colleagues.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const publicPreview = (await headers()).get("x-anygift-invitation-preview") === "1";
  const state = publicPreview ? null : await account();
  const appearance = state?.kind === "active" ? { id: state.user.id, theme: state.profile.theme_preference } : null;
  return (
    <html lang="en" className={inter.variable} data-account-appearance={appearance?.theme} data-appearance={appearance?.theme} data-theme={appearance?.theme === "system" ? undefined : appearance?.theme} suppressHydrationWarning>
      <head>
        {/* Trusted, static bootstrap runs before paint to restore appearance. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <AppearanceProvider account={appearance}>
        <SkipLink />
        <SiteHeader />
        <main id="main-content" tabIndex={-1}>{children}</main>
        <SiteFooter appearance={appearance?.theme} />
        </AppearanceProvider>
      </body>
    </html>
  );
}
