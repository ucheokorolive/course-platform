import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { env } from "@/lib/env";
import { UserNav } from "@/components/user-nav";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: env.siteName, template: `%s · ${env.siteName}` },
  description: "Online courses",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      {/* Browser extensions (e.g. ColorZilla, Grammarly) add attributes to <body> before React loads. */}
      <body className="flex min-h-full flex-col font-sans" suppressHydrationWarning>
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
            <Link href="/" className="font-semibold tracking-tight">
              {env.siteName}
            </Link>
            <Suspense fallback={<div className="h-8 w-40" />}>
              <UserNav />
            </Suspense>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
          © {env.siteName}
        </footer>
      </body>
    </html>
  );
}
