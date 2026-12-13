import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "RoomBazar Leads", template: "%s | RoomBazar Leads" },
  description: "Restaurant lead tracking for field agents.",
  icons: { icon: [{ url: "/favicon.png", type: "image/png" }, { url: "/favicon.ico" }] },
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#d13421",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={inter.variable}>
      <body className={`${inter.className} bg-surface-muted`}>{children}</body>
    </html>
  );
}
