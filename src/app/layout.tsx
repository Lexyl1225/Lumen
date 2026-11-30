import type { Metadata, Viewport } from "next";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/site/ServiceWorkerRegister";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { THEME_BOOT_SCRIPT, prefsToStyle } from "@/components/site/theme";
import { ScriptureWidgetMount } from "@/components/widget/ScriptureWidgetMount";
import { aiEnabled } from "@/server/ai/client";
import { getSessionUser } from "@/server/auth";
import "./globals.css";

const scripture = Source_Serif_4({
  subsets: ["latin", "latin-ext"],
  variable: "--font-scripture",
  display: "swap",
  style: ["normal", "italic"],
});

const ui = Source_Sans_3({
  subsets: ["latin", "latin-ext"],
  variable: "--font-ui",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  title: { default: "24x7 Lumenous — read the Bible", template: "%s" },
  description:
    "Read the King James, World English, American Standard, and Douay-Rheims Bibles — public-domain texts with a careful study aid that explains the verses you select.",
  applicationName: "24x7 Lumenous",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
    { media: "(prefers-color-scheme: dark)", color: "#13120f" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const prefs = user?.prefs ?? null;

  return (
    <html
      lang="en"
      data-theme={prefs?.theme ?? "paper"}
      data-server-prefs={prefs ? "1" : undefined}
      style={prefsToStyle(prefs)}
      className={`${scripture.variable} ${ui.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-surface focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <SiteHeader user={user} />
        <div id="main">{children}</div>
        <SiteFooter />
        <ScriptureWidgetMount
          signedIn={Boolean(user)}
          aiEnabled={aiEnabled()}
          tradition={user?.tradition ?? null}
        />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
