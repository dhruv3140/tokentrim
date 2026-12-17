import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "TokenTrim — cut your LLM bill without cutting quality",
    template: "%s | TokenTrim",
  },
  description:
    "Describe your LLM workload and see which cheaper models, prompt caching, batch pricing and routing would do the same job. Free, no login.",
  openGraph: {
    type: "website",
    siteName: "TokenTrim",
    title: "TokenTrim — cut your LLM bill without cutting quality",
    description:
      "A free LLM cost audit: model downgrades, caching, batch, routing and committed capacity, priced from official provider rates.",
  },
  twitter: {
    card: "summary_large_image",
    title: "TokenTrim — cut your LLM bill without cutting quality",
    description: "Free LLM cost audit. No login. Real published prices.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#0a0b0d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-4 sm:px-6">
          <header className="flex items-center justify-between py-5">
            <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
              <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm bg-[var(--accent)]" />
              TokenTrim
            </Link>
            <nav aria-label="Main" className="flex items-center gap-4 text-sm text-[var(--ink-dim)]">
              <Link className="hover:text-[var(--ink)]" href="/#how-it-works">
                How it works
              </Link>
              <Link className="hover:text-[var(--ink)]" href="/#pricing-sources">
                Prices
              </Link>
            </nav>
          </header>
          <main id="main" className="flex-1">
            {children}
          </main>
          <footer className="mt-16 border-t border-[var(--line)] py-6 text-xs text-[var(--ink-dim)]">
            <p>
              Built for the Meterline assignment. Prices checked 17 December 2026 from official provider
              pages; see <Link className="underline" href="/#pricing-sources">sources</Link>. TokenTrim is a
              demo, not a billing system.
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
