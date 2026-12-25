import type { Metadata } from "next";
import { Antonio, Inter } from "next/font/google";
import "./globals.css";

const antonio = Antonio({
  variable: "--font-antonio",
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "DRIMIT | Studio Multi-Agent 3D Cutaway",
  description:
    "Studio produksi konten otomatisasi semi-auto 3D cutaway Bahasa Indonesia untuk TikTok, Instagram Reels, dan YouTube Shorts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${antonio.variable} ${inter.variable} antialiased`}
    >
      <body className="min-h-dvh flex flex-col bg-paper-white text-carbon">
        <a href="#main-content" className="skip-link">
          Lewati ke konten utama
        </a>
        {children}
      </body>
    </html>
  );
}
