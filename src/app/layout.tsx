import type { Metadata } from "next";
import "@fontsource-variable/dm-sans";
import "./globals.css";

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
    <html lang="id" className="antialiased">
      <body className="min-h-dvh flex flex-col bg-paper text-graphite">
        <a href="#main-content" className="skip-link">
          Lewati ke konten utama
        </a>
        {children}
      </body>
    </html>
  );
}
