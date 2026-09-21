import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { APP_NAME } from "@texleaf/shared";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Free, collaborative LaTeX editor",
};

const donateUrl = process.env.NEXT_PUBLIC_DONATE_URL;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="flex items-center justify-between border-b border-black/10 px-6 py-3 dark:border-white/15">
          <span className="font-semibold tracking-tight">{APP_NAME}</span>
          {donateUrl && (
            <a href={donateUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline">
              Donate
            </a>
          )}
        </header>
        {children}
      </body>
    </html>
  );
}
